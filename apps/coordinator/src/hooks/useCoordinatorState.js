import { useCallback, useEffect, useRef, useState } from "react";
import {
  STORAGE_KEY,
  loadState,
  readStoredState,
  createGameState,
  defaultSettings,
  getCurrentShow,
  getShowCoverage,
  recordSeatCheckIn,
  createDraft,
  uid,
  utcInput,
  validateShow,
  publishLocally,
} from "../model.js";

function activity(title, detail) {
  return { id: uid(), at: Date.now(), title, detail };
}

export function useCoordinatorState({ game, notify, navigate, setPage }) {
  const [state, setState] = useState(() => loadState(createGameState(game)));
  const [editing, setEditing] = useState(
    () => getCurrentShow(state) || createDraft(),
  );
  const [modal, setModal] = useState(null);
  const [review, setReview] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [failure, setFailure] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [storageError, setStorageError] = useState(false);
  const stateRef = useRef(state);
  const publishTimer = useRef();
  stateRef.current = state;
  const closeModal = useCallback(() => {
    if (!publishing) {
      setModal(null);
      setReview(null);
    }
  }, [publishing]);

  useEffect(() => {
    return () => clearTimeout(publishTimer.current);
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
            `${s.event.rows * s.event.cols} seat timelines · local demo publication`,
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
    const settings = Object.fromEntries(
      Object.keys(defaultSettings).map((key) => [key, show[key]]),
    );
    const draft = createDraft(Date.now(), settings);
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
    const { cols } = state.event;
    notify(
      `Seat ${String.fromCharCode(65 + Math.floor(index / cols))}${(index % cols) + 1} checked in for ${show.name}.`,
    );
    return true;
  }
  function createEvent(name, leadTime) {
    const { venue, section, rows, cols } = state.event;
    const event = {
      venue,
      section,
      rows,
      cols,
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
  function requestDeleteShow(show) {
    setDeleting(show);
    setModal("deleteShow");
  }
  function confirmDeleteShow() {
    setState((s) => {
      const { [deleting.id]: removed, ...coverageByShow } =
        s.coverageByShow || {};
      return {
        ...s,
        shows: s.shows.filter((show) => show.id !== deleting.id),
        coverageByShow,
        currentShowId: s.currentShowId === deleting.id ? null : s.currentShowId,
      };
    });
    setEditing(createDraft());
    setDeleting(null);
    setModal(null);
    notify("Show deleted from this browser.");
  }
  function resetDemo() {
    const demo = createGameState(game);
    setState(demo);
    setEditing(getCurrentShow(demo) || createDraft());
    setModal(null);
    navigate("dashboard");
    notify("Shared demo game restored in this browser.");
  }

  return {
    state,
    editing,
    modal,
    setModal,
    review,
    deleting,
    setDeleting,
    failure,
    setFailure,
    publishing,
    publishError,
    storageError,
    closeModal,
    newShow,
    openShow,
    saveShow,
    requestPublish,
    publish,
    duplicate,
    checkIn,
    createEvent,
    activate,
    savePreset,
    requestDeleteShow,
    confirmDeleteShow,
    resetDemo,
  };
}
