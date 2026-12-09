import { useEffect, useState } from "react";
import Dashboard from "./Dashboard.jsx";
import ShowEditor from "./ShowEditor.jsx";
import EventSetup from "./EventSetup.jsx";
import QrPage from "./QrPage.jsx";
import AppShell from "./AppShell.jsx";
import Toast from "./Toast.jsx";
import TokenGate from "./TokenGate.jsx";
import { Button, Notice } from "./components.jsx";
import { useNow } from "./hooks/useNow.js";
import { useToast } from "./hooks/useToast.js";
import { useHashRoute } from "./hooks/useHashRoute.js";
import { useCoordinator } from "./hooks/useCoordinator.js";
import DeleteShowModal from "./modals/DeleteShowModal.jsx";
import PublishReviewModal from "./modals/PublishReviewModal.jsx";
import { defaultStep, parseLocal, toDraft, localInput } from "./model.js";

export default function App() {
  const { toast, notify, dismissToast } = useToast();
  const route = useHashRoute();
  const { page, contentPage, navigate } = route;
  const c = useCoordinator({ notify });
  const now = useNow();
  const [editing, setEditingState] = useState(null);
  const [editKey, setEditKey] = useState(0);
  // A new key remounts the editor with a fresh draft; edits inside it never change the key.
  const setEditing = (draft) => {
    setEditingState(draft);
    setEditKey((key) => key + 1);
  };
  const [reviewing, setReviewing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (contentPage === "editor" && !editing && c.session)
      setEditing(toDraft(null, Date.now(), [defaultStep("rowByRow", 0, c.session.sections)]));
  }, [contentPage, editing, c.session]);

  if (!c.token) return <TokenGate error={c.authError} onSubmit={c.setToken} />;
  if (c.loading && !c.sessions.length)
    return (
      <main className="participant-page">
        <p role="status">Loading…</p>
      </main>
    );
  if (c.loadError)
    return (
      <main className="participant-page">
        <Notice error>{c.loadError}</Notice>
        <Button onClick={c.refresh}>Try again</Button>
      </main>
    );

  const session = c.session;
  function newShow(preset) {
    const steps = preset ? structuredClone(preset.steps) : [defaultStep("rowByRow", 0, session?.sections)];
    setEditing({ ...toDraft(null, Date.now(), steps), name: preset?.name ?? "" });
    navigate("editor");
  }
  function openShow(show) {
    setEditing(toDraft(show));
    navigate("editor");
  }
  function duplicate(draft) {
    const start = Date.now() + 10 * 60000;
    const length = Math.max(1000, parseLocal(draft.end) - parseLocal(draft.start));
    setEditing({
      ...toDraft(null, Date.now(), structuredClone(draft.steps)),
      name: `${draft.name} (copy)`.slice(0, 80),
      start: localInput(start),
      end: localInput(start + length),
    });
  }
  async function confirm(action, done) {
    setBusy(true);
    try {
      await action();
      done?.();
    } catch {
      /* Reported by the hook. */
    } finally {
      setBusy(false);
    }
  }

  const overlays = (
    <>
      <Toast message={toast} onDismiss={dismissToast} />
      {reviewing && session && (
        <PublishReviewModal
          session={session}
          show={reviewing}
          now={now}
          publishing={busy}
          onClose={() => !busy && setReviewing(null)}
          onPublish={() =>
            confirm(
              async () => {
                const published = await c.publish(reviewing.id);
                setEditing(toDraft(published));
              },
              () => {
                setReviewing(null);
                notify("Show published. Fans can download it now.");
                navigate("dashboard");
              },
            )
          }
        />
      )}
      {deleting && (
        <DeleteShowModal
          show={deleting}
          busy={busy}
          onClose={() => setDeleting(null)}
          onConfirm={() =>
            confirm(
              () => c.deleteShow(deleting.id),
              () => {
                setDeleting(null);
                notify("Show deleted.");
              },
            )
          }
        />
      )}
    </>
  );

  return (
    <>
      {page === "qr" && session && <QrPage session={session} onBack={route.closeQr} />}
      <AppShell
        hidden={page === "qr"}
        eventName={session?.name ?? "No event yet"}
        contentPage={contentPage}
        showName={editing?.name}
        navigate={navigate}
        mobileOpen={route.mobileOpen}
        setMobileOpen={route.setMobileOpen}
        onShowQr={session ? route.openQr : undefined}
        onSignOut={() => c.setToken(null)}
        overlays={overlays}
      >
        {contentPage === "dashboard" && (
          <Dashboard
            session={session}
            shows={c.shows}
            presets={c.presets}
            now={now}
            navigate={navigate}
            openShow={openShow}
            newShow={newShow}
            deleteShow={setDeleting}
          />
        )}
        {contentPage === "editor" &&
          (session && editing ? (
            <ShowEditor
              key={editKey}
              initial={editing}
              session={session}
              shows={c.shows}
              presets={c.presets}
              now={now}
              onBack={() => navigate("dashboard")}
              save={async (id, body) => {
                const saved = await c.saveShow(id, body);
                notify(id ? "Show saved." : "Show created.");
                return saved;
              }}
              publish={setReviewing}
              duplicate={duplicate}
              unpublish={async (id) => {
                const draft = await c.unpublish(id);
                notify("Show unpublished. Phones stop it within about 20 seconds.");
                return draft;
              }}
              savePreset={async (id, body) => {
                const saved = await c.savePreset(id, body);
                notify("Template saved. Existing shows keep their steps.");
                return saved;
              }}
            />
          ) : !session ? (
            <Notice>
              Create an event in{" "}
              <button className="inline-link" onClick={() => navigate("setup")}>
                Settings
              </button>{" "}
              first.
            </Notice>
          ) : null)}
        {contentPage === "setup" && (
          <EventSetup
            session={session}
            sessions={c.sessions}
            venues={c.venues}
            selectSession={c.selectSession}
            createSession={async (body) => {
              const created = await c.createSession(body);
              notify("Event created. Activate it before publishing.");
              return created;
            }}
            activate={async () => {
              await c.activate();
              notify("Event activated.");
            }}
          />
        )}
      </AppShell>
    </>
  );
}
