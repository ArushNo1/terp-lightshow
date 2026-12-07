import { Modal } from "../components.jsx";
import ParticipantPreview from "../ParticipantPreview.jsx";

export default function ParticipantModal({ state, now, checkIn, onClose }) {
  return (
    <Modal title="Participant flow" onClose={onClose}>
      <ParticipantPreview state={state} now={now} checkIn={checkIn} />
    </Modal>
  );
}
