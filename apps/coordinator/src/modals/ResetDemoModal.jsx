import { Button, Modal } from "../components.jsx";

export default function ResetDemoModal({ onClose, onConfirm }) {
  return (
    <Modal title="Reset the demo?" onClose={onClose}>
      <p>
        This replaces the event, shows, presets, and seat coverage in this
        browser with the shared classroom game. Your current demo changes will be
        lost.
      </p>
      <div className="modal-actions">
        <Button onClick={onClose}>Keep current event</Button>
        <Button variant="primary" onClick={onConfirm}>
          Reset demo
        </Button>
      </div>
    </Modal>
  );
}
