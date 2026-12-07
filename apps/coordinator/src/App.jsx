import { useCallback, useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  SlidersHorizontal,
  QrCode,
  Settings2,
  HelpCircle,
  RotateCcw,
  Menu,
  X,
  Check,
} from "lucide-react";
import Dashboard from "./Dashboard.jsx";
import ShowEditor from "./ShowEditor.jsx";
import EventSetup from "./EventSetup.jsx";
import QrPage from "./QrPage.jsx";
import ParticipantPreview from "./ParticipantPreview.jsx";
import { Button, Modal, Notice } from "./components.jsx";
import {
  STORAGE_KEY,
  loadState,
  readStoredState,
  createInitialState,
  defaultSettings,
  getCurrentShow,
  getShowCoverage,
  recordSeatCheckIn,
  createDraft,
  uid,
  parseUtc,
  utcInput,
  shortTime,
  dateLabel,
  validateShow,
  publishLocally,
} from "./model.js";

const pages = [
  { id: "dashboard", label: "Event", icon: LayoutDashboard },
  { id: "editor", label: "Show editor", icon: SlidersHorizontal },
  { id: "setup", label: "Event setup", icon: Settings2 },
];

export default function App() {
  const [state, setState] = useState(loadState);
  const [page, setPage] = useState(() =>
    location.hash === "#qr" ||
    pages.some((p) => p.id === location.hash.slice(1))
      ? location.hash.slice(1)
      : "dashboard",
  );
  const [editing, setEditing] = useState(
    () => getCurrentShow(state) || createDraft(),
  );
  const [now, setNow] = useState(Date.now());
  const [toast, setToast] = useState("");
  const [modal, setModal] = useState(null);
  const [review, setReview] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [failure, setFailure] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const stateRef = useRef(state);
  const publishTimer = useRef();
  const qrReturnPage = useRef("dashboard");
  const qrWasOpen = useRef(false);
  const contentPage = page === "qr" ? qrReturnPage.current : page;
  stateRef.current = state;
  const participantOnly = new URLSearchParams(location.search).has(
    "participant",
  );
  const eventMatchesLink =
    new URLSearchParams(location.search).get("participant") === state.event.id;
  const notify = useCallback((message) => setToast(message), []);
  const closeModal = useCallback(() => {
    if (!publishing) {
      setModal(null);
      setReview(null);
    }
  }, [publishing]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      clearTimeout(publishTimer.current);
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [state]);
  useEffect(() => {
    const sync = (event) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      const incoming = readStoredState(event.newValue);
      if (incoming) {
        if (incoming.event.id !== stateRef.current.event.id) {
          clearTimeout(publishTimer.current);
          setPublishing(false);
          setModal(null);
          setReview(null);
          setEditing(getCurrentShow(incoming) || createDraft());
          setPage("dashboard");
          location.hash = "dashboard";
          notify(
            "The demo event changed in another tab. Showing the current event.",
          );
        }
        stateRef.current = incoming;
        setState(incoming);
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const change = () => {
      const hash = location.hash.slice(1);
      if (!hash) setPage("dashboard");
      else if (hash === "schedule") {
        setPage("dashboard");
        location.hash = "dashboard";
      } else if (hash === "qr" || pages.some((p) => p.id === hash))
        setPage(hash);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.title = `${participantOnly ? "Participant preview" : page === "qr" ? "Event QR code" : pages.find((p) => p.id === page)?.label} · Terp Light Show`;
  }, [page, participantOnly]);

  useEffect(() => {
    if (page === "qr") qrWasOpen.current = true;
    else if (qrWasOpen.current) {
      document.getElementById("event-qr-button")?.focus();
      qrWasOpen.current = false;
    }
  }, [page]);

  function navigate(id) {
    setPage(id);
    location.hash = id;
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function newShow(preset) {
    const settings = preset?.pattern
      ? Object.fromEntries(
          Object.keys(defaultSettings).map((key) => [key, preset[key]]),
        )
      : defaultSettings;
    setEditing({
      ...createDraft(Date.now(), settings),
      name: preset?.pattern ? preset.name : "",
    });
    navigate("editor");
  }
  function openShow(show) {
    setEditing({ ...show });
    navigate("editor");
  }
  function activity(title, detail) {
    return { id: uid(), at: Date.now(), title, detail };
  }
  function saveShow(show, silent = false) {
    const original = state.shows.find((s) => s.id === show.id);
    const errors = validateShow(
      show,
      state.event,
      state.shows,
      Date.now(),
      original,
    );
    if (errors.length) {
      notify(errors.join(" "));
      return false;
    }
    const cleaned = {
      ...show,
      name: show.name.trim(),
      eventId: state.event.id,
    };
    setEditing(cleaned);
    setState((s) => ({
      ...s,
      currentShowId: cleaned.id,
      shows: s.shows.some((item) => item.id === show.id)
        ? s.shows.map((item) => (item.id === show.id ? cleaned : item))
        : [...s.shows, cleaned],
    }));
    if (!silent) {
      notify("Show saved in this browser.");
      navigate("dashboard");
    }
    return true;
  }
  function requestPublish(show) {
    if (!saveShow(show, true)) return;
    setReview({ ...show, name: show.name.trim(), eventId: state.event.id });
    setFailure(false);
    setPublishError("");
    setModal("publish");
  }
  function publish() {
    setPublishing(true);
    setPublishError("");
    publishTimer.current = setTimeout(() => {
      const result = publishLocally(
        review,
        stateRef.current,
        Date.now(),
        failure,
      );
      setPublishing(false);
      if (result.error) {
        setPublishError(result.error);
        return;
      }
      const published = result.published;
      setEditing(published);
      if (result.alreadyPublished) {
        setModal(null);
        setReview(null);
        notify(
          "This show was already published. Its original settings are unchanged.",
        );
        navigate("dashboard");
        return;
      }
      setState((s) => ({
        ...s,
        currentShowId: published.id,
        shows: s.shows.map((item) =>
          item.id === published.id ? published : item,
        ),
        activity: [
          activity(
            `${published.name} published`,
            "42 seat timelines · local demo publication",
          ),
          ...s.activity,
        ].slice(0, 50),
      }));
      setModal(null);
      setReview(null);
      notify("Show published in the demo. Settings are now locked.");
      navigate("dashboard");
    }, 900);
  }
  function duplicate(show) {
    const draft = createDraft(Date.now(), show);
    setEditing({
      ...draft,
      id: uid(),
      name: `${show.name} (copy)`.slice(0, 80),
      start: utcInput(Date.now() + 10 * 60000),
      end: utcInput(Date.now() + 11 * 60000),
      state: "draft",
      publishedAt: null,
      publicationId: null,
    });
    navigate("editor");
  }
  function checkIn(index, showId) {
    const show = state.shows.find((item) => item.id === showId);
    if (!show) {
      notify("Create a show before checking in seats.");
      return false;
    }
    if (state.event.state !== "active") {
      notify("Activate this event before checking in seats.");
      return false;
    }
    if (getShowCoverage(state, show).includes(index)) {
      notify("This seat is already checked in for this show.");
      return true;
    }
    setState((s) => recordSeatCheckIn(s, show.id, index));
    notify(
      `Seat ${String.fromCharCode(65 + Math.floor(index / 6))}${(index % 6) + 1} checked in for ${show.name}.`,
    );
    return true;
  }
  function createEvent(name, leadTime) {
    const event = {
      ...state.event,
      id: uid(),
      name,
      leadTime,
      state: "draft",
      createdAt: Date.now(),
    };
    setState((s) => ({
      ...s,
      event,
      shows: [],
      currentShowId: null,
      coverageByShow: {},
      coverage: [],
      activity: [activity("Event created", name)],
    }));
    setEditing(createDraft());
    notify("Event created. Activate it to open joins.");
  }
  function activate() {
    setState((s) => ({
      ...s,
      event: { ...s.event, state: "active" },
      activity: [
        activity("Event activated", "Classroom joins opened"),
        ...s.activity,
      ],
    }));
    notify("Event activated in this browser.");
  }
  function savePreset(preset) {
    setState((s) => ({
      ...s,
      presets: s.presets.some((p) => p.id === preset.id)
        ? s.presets.map((p) => (p.id === preset.id ? preset : p))
        : [...s.presets, preset],
    }));
    notify("Pattern preset saved. Existing shows keep their settings.");
  }

  if (participantOnly)
    return (
      <main className="participant-page">
        {!eventMatchesLink && (
          <Notice>
            This event is not stored in this browser. You are viewing a sample
            participant flow; the coordinator's browser data is not shared.
          </Notice>
        )}
        <ParticipantPreview
          key={state.event.id}
          state={
            eventMatchesLink
              ? state
              : {
                  ...createInitialState(),
                  event: {
                    ...state.event,
                    state: "draft",
                    name: "Event participant preview",
                  },
                }
          }
          now={now}
          checkIn={eventMatchesLink ? checkIn : () => {}}
          standalone
        />
        <a className="text-button" href={location.pathname}>
          Open coordinator demo
        </a>
      </main>
    );

  return (
    <>
      {page === "qr" && (
        <QrPage
          event={state.event}
          onBack={() => navigate(qrReturnPage.current)}
        />
      )}
      <div className="app-shell" hidden={page === "qr"} inert={page === "qr"}>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`}>
          <a
            href="#dashboard"
            className="brand"
            onClick={() => navigate("dashboard")}
          >
            <span className="brand-mark">T</span>
            <span>
              TERP<span>LIGHT SHOW</span>
            </span>
          </a>
          <div className="sidebar-context">
            <strong>{state.event.name}</strong>
            <span>Classroom demo</span>
          </div>
          <nav aria-label="Coordinator navigation">
            {pages.map(({ id, label, icon: Icon }) => (
              <a
                href={`#${id}`}
                key={id}
                aria-current={contentPage === id ? "page" : undefined}
                className={contentPage === id ? "current" : ""}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(id);
                }}
              >
                <Icon size={19} strokeWidth={1.7} />
                {label}
              </a>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <button onClick={() => setModal("guide")}>
              <HelpCircle size={18} />
              Workflow guide
            </button>
            <button onClick={() => setModal("reset")}>
              <RotateCcw size={17} />
              Reset demo
            </button>
            <div className="sidebar-footer">
              <span className="umd-mark">M</span>
              <div>UNIVERSITY OF MARYLAND</div>
            </div>
          </div>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div className="topbar-left">
              <button
                className="icon-button mobile-toggle"
                aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(!mobileOpen)}
              >
                {mobileOpen ? <X size={21} /> : <Menu size={21} />}
              </button>
              <strong>{pages.find((p) => p.id === contentPage)?.label}</strong>
            </div>
            <div className="topbar-right">
              <Button
                id="event-qr-button"
                icon={QrCode}
                onClick={() => {
                  qrReturnPage.current = page;
                  navigate("qr");
                }}
              >
                Show QR code
              </Button>
            </div>
          </header>
          <main id="main-content" className="main-content" tabIndex="-1">
            {storageError && (
              <Notice error>
                Browser storage is unavailable. Your changes will last for this
                open page only.
              </Notice>
            )}
            {contentPage === "dashboard" && (
              <Dashboard
                state={state}
                now={now}
                navigate={navigate}
                openShow={openShow}
                deleteShow={(show) => {
                  setDeleting(show);
                  setModal("deleteShow");
                }}
                newShow={newShow}
              />
            )}{" "}
            {contentPage === "editor" && (
              <ShowEditor
                key={editing.id}
                initial={editing}
                state={state}
                now={now}
                save={saveShow}
                publish={requestPublish}
                duplicate={duplicate}
                savePreset={savePreset}
              />
            )}{" "}
            {contentPage === "setup" && (
              <EventSetup
                state={state}
                createEvent={createEvent}
                activate={activate}
              />
            )}
          </main>
          <footer className="workspace-footer">
            <span>TERP LIGHT SHOW</span>
            <span>
              {storageError
                ? "Browser storage unavailable"
                : "Front-end demo · Saved in this browser"}
            </span>
          </footer>
        </div>
        {toast && (
          <div className="toast" role="status">
            <Check size={17} />
            {toast}
            <button
              className="icon-button"
              onClick={() => setToast("")}
              aria-label="Dismiss notification"
            >
              <X size={16} />
            </button>
          </div>
        )}
        {modal === "participant" && (
          <Modal title="Participant flow" onClose={closeModal}>
            <ParticipantPreview state={state} now={now} checkIn={checkIn} />
          </Modal>
        )}
        {modal === "deleteShow" && deleting && (
          <Modal title="Delete this show?" onClose={closeModal}>
            <label className="field">
              <span>Show to delete</span>
              <select
                value={deleting.id}
                onChange={(e) =>
                  setDeleting(
                    state.shows.find((show) => show.id === e.target.value),
                  )
                }
              >
                {state.shows.map((show) => (
                  <option key={show.id} value={show.id}>
                    {show.name}
                  </option>
                ))}
              </select>
            </label>
            <p>Delete {deleting.name} and its check-ins from this browser?</p>
            <div className="modal-actions">
              <Button onClick={closeModal}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  setState((s) => {
                    const { [deleting.id]: removed, ...coverageByShow } =
                      s.coverageByShow || {};
                    return {
                      ...s,
                      shows: s.shows.filter((show) => show.id !== deleting.id),
                      coverageByShow,
                      currentShowId:
                        s.currentShowId === deleting.id
                          ? null
                          : s.currentShowId,
                    };
                  });
                  setEditing(createDraft());
                  setDeleting(null);
                  setModal(null);
                  notify("Show deleted from this browser.");
                }}
              >
                Delete show
              </Button>
            </div>
          </Modal>
        )}
        {modal === "reset" && (
          <Modal title="Reset the demo?" onClose={closeModal}>
            <p>
              This replaces the event, shows, presets, and seat coverage in this
              browser with an empty classroom event. Your current demo changes
              will be lost.
            </p>
            <div className="modal-actions">
              <Button onClick={closeModal}>Keep current event</Button>
              <Button
                variant="primary"
                onClick={() => {
                  const demo = createInitialState();
                  setState(demo);
                  setEditing(createDraft());
                  setModal(null);
                  navigate("dashboard");
                  notify("Demo reset. Create a show to get started.");
                }}
              >
                Reset demo
              </Button>
            </div>
          </Modal>
        )}
        {modal === "guide" && (
          <Modal title="Coordinator workflow" onClose={closeModal} wide>
            <div className="guide-list">
              {[
                {
                  title: "Create and activate an event",
                  text: "Select the 7 × 6 classroom, enter the event name, then activate it. Use the single event QR to invite the room.",
                },
                {
                  title: "Build and preview a show",
                  text: "Name a show and choose row sweep, column sweep, ripple, or snake. Use one output: flashlight or screen color. Adjust direction, step interval, pulse duration, and relevant color or origin settings.",
                },
                {
                  title: "Set fixed UTC bounds",
                  text: "Publish at least 2 minutes before start for standard events, or 15 seconds before start for the classroom demo. A noon classroom show must be published by 11:59:45 UTC.",
                },
                {
                  title: "Publish the complete show",
                  text: "All 42 timelines must be ready before publication enters the schedule. Published shows cannot be edited. Overlaps are rejected. A failed or late publish remains unpublished; create a new show if the draft is locked.",
                },
                {
                  title: "Monitor participation",
                  text: "Check how many seats have joined. Seat check-ins do not confirm phones are currently connected.",
                },
                {
                  title: "Participant playback",
                  text: "Participants select a seat and acknowledge photosensitivity. Phones cache the next two available seat timelines, keep the screen visible and device awake, start on UTC time, and turn off at the end. Downloaded shows can run offline; local Stop always belongs to the participant.",
                },
              ].map((item, i) => (
                <div key={item.title}>
                  <span>{i + 1}</span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </div>
                </div>
              ))}
            </div>
            <Notice>
              The current page is a browser-only mockup. Backend compilation,
              static seat files, caching, device output, and live participation
              are not connected. Audio and coordinator-wide emergency Stop
              remain future work.
            </Notice>
            <Button onClick={() => setModal("participant")}>
              Preview participant flow
            </Button>
            <div className="reference-links">
              <a
                href="https://github.com/ArushNo1/terp-lightshow/blob/docs/coordinator-api-plan/docs/coordinator-api.md"
                target="_blank"
                rel="noreferrer"
              >
                Coordinator API proposal
              </a>
              <a
                href="https://github.com/ArushNo1/terp-lightshow/blob/docs/coordinator-api-plan/docs/DESIGN.md"
                target="_blank"
                rel="noreferrer"
              >
                Product direction
              </a>
            </div>
          </Modal>
        )}
        {modal === "publish" && review && (
          <Modal title="Publish this show?" onClose={closeModal}>
            <h3 className="review-title">{review.name}</h3>
            <dl className="detail-list">
              <div>
                <dt>Event</dt>
                <dd>{state.event.name}</dd>
              </div>
              <div>
                <dt>Output</dt>
                <dd>
                  {review.output === "torch" ? "Flashlight" : "Screen color"}
                </dd>
              </div>
              <div>
                <dt>Starts · UTC</dt>
                <dd>
                  {dateLabel(`${review.start}Z`)} ·{" "}
                  {shortTime(`${review.start}Z`)}
                </dd>
              </div>
              <div>
                <dt>Ends · UTC</dt>
                <dd>
                  {dateLabel(`${review.end}Z`)} · {shortTime(`${review.end}Z`)}
                </dd>
              </div>
              <div>
                <dt>Publish by · UTC</dt>
                <dd className="mono">
                  {shortTime(
                    parseUtc(review.start) - state.event.leadTime * 1000,
                  )}
                </dd>
              </div>
              <div>
                <dt>Seat timelines</dt>
                <dd>42 seats</dd>
              </div>
            </dl>
            <Notice>
              Published shows are locked. To change one later, duplicate it.
            </Notice>
            {publishError && <Notice error>{publishError}</Notice>}
            <details className="demo-controls">
              <summary>Demo controls</summary>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={failure}
                  disabled={publishing}
                  onChange={(e) => setFailure(e.target.checked)}
                />
                Simulate a failed publication
              </label>
            </details>
            <div className="modal-actions">
              <Button disabled={publishing} onClick={closeModal}>
                Keep as draft
              </Button>
              <Button
                variant="primary"
                disabled={
                  publishing ||
                  now > parseUtc(review.start) - state.event.leadTime * 1000
                }
                onClick={publish}
              >
                {publishing ? "Publishing…" : "Publish show"}
              </Button>
            </div>
            {now > parseUtc(review.start) - state.event.leadTime * 1000 && (
              <p className="error-text">
                The cutoff has passed. This show stays unpublished.
              </p>
            )}
          </Modal>
        )}
      </div>
    </>
  );
}
