import { Button, Modal } from "../components.jsx";

export default function DeleteShowModal({ show, busy, onClose, onConfirm }) {
  return (
    <Modal title="Delete this show?" onClose={onClose}>
      <p>Delete the draft {show.name}? This cannot be undone.</p>
      <div className="modal-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={busy} onClick={onConfirm}>
          Delete show
        </Button>
      </div>
    </Modal>
  );
}
