import Dashboard from "./Dashboard.jsx";
import ShowEditor from "./ShowEditor.jsx";
import EventSetup from "./EventSetup.jsx";
import QrPage from "./QrPage.jsx";
import ParticipantPreview from "./ParticipantPreview.jsx";
import AppShell from "./AppShell.jsx";
import Toast from "./Toast.jsx";
import { Notice } from "./components.jsx";
import { useNow } from "./hooks/useNow.js";
import { useToast } from "./hooks/useToast.js";
import { useHashRoute } from "./hooks/useHashRoute.js";
import { useCoordinatorState } from "./hooks/useCoordinatorState.js";
import ParticipantModal from "./modals/ParticipantModal.jsx";
import DeleteShowModal from "./modals/DeleteShowModal.jsx";
import ResetDemoModal from "./modals/ResetDemoModal.jsx";
import WorkflowGuideModal from "./modals/WorkflowGuideModal.jsx";
import PublishReviewModal from "./modals/PublishReviewModal.jsx";
import { createInitialState } from "./model.js";

export default function App({ game }) {
  const participantOnly = new URLSearchParams(location.search).has(
    "participant",
  );
  const { toast, notify, dismissToast } = useToast();
  const route = useHashRoute({ participantOnly });
  const { page, contentPage, navigate } = route;
  const coordinator = useCoordinatorState({
    game,
    notify,
    navigate,
    setPage: route.setPage,
  });
  const { state, modal, setModal, closeModal } = coordinator;
  const now = useNow();
  const eventMatchesLink =
    new URLSearchParams(location.search).get("participant") === state.event.id;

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
          checkIn={eventMatchesLink ? coordinator.checkIn : () => {}}
          standalone
        />
        <a className="text-button" href={location.pathname}>
          Open coordinator demo
        </a>
      </main>
    );

  const overlays = (
    <>
      <Toast message={toast} onDismiss={dismissToast} />
      {modal === "participant" && (
        <ParticipantModal
          state={state}
          now={now}
          checkIn={coordinator.checkIn}
          onClose={closeModal}
        />
      )}
      {modal === "deleteShow" && coordinator.deleting && (
        <DeleteShowModal
          shows={state.shows}
          deleting={coordinator.deleting}
          setDeleting={coordinator.setDeleting}
          onClose={closeModal}
          onConfirm={coordinator.confirmDeleteShow}
        />
      )}
      {modal === "reset" && (
        <ResetDemoModal
          onClose={closeModal}
          onConfirm={coordinator.resetDemo}
        />
      )}
      {modal === "guide" && (
        <WorkflowGuideModal
          onClose={closeModal}
          onPreviewParticipant={() => setModal("participant")}
        />
      )}
      {modal === "publish" && coordinator.review && (
        <PublishReviewModal
          state={state}
          review={coordinator.review}
          now={now}
          failure={coordinator.failure}
          setFailure={coordinator.setFailure}
          publishing={coordinator.publishing}
          publishError={coordinator.publishError}
          onClose={closeModal}
          onPublish={coordinator.publish}
        />
      )}
    </>
  );

  return (
    <>
      {page === "qr" && <QrPage event={state.event} onBack={route.closeQr} />}
      <AppShell
        hidden={page === "qr"}
        eventName={state.event.name}
        contentPage={contentPage}
        navigate={navigate}
        mobileOpen={route.mobileOpen}
        setMobileOpen={route.setMobileOpen}
        storageError={coordinator.storageError}
        onShowQr={route.openQr}
        onOpenGuide={() => setModal("guide")}
        onOpenReset={() => setModal("reset")}
        overlays={overlays}
      >
        {contentPage === "dashboard" && (
          <Dashboard
            state={state}
            now={now}
            navigate={navigate}
            openShow={coordinator.openShow}
            deleteShow={coordinator.requestDeleteShow}
            newShow={coordinator.newShow}
          />
        )}{" "}
        {contentPage === "editor" && (
          <ShowEditor
            key={coordinator.editing.id}
            initial={coordinator.editing}
            state={state}
            now={now}
            save={coordinator.saveShow}
            publish={coordinator.requestPublish}
            duplicate={coordinator.duplicate}
            savePreset={coordinator.savePreset}
          />
        )}{" "}
        {contentPage === "setup" && (
          <EventSetup
            state={state}
            createEvent={coordinator.createEvent}
            activate={coordinator.activate}
          />
        )}
      </AppShell>
    </>
  );
}
