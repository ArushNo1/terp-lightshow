import { Button, Modal } from "../components.jsx";

export default function DeleteShowModal({
  shows,
  deleting,
  setDeleting,
  onClose,
  onConfirm,
}) {
  return (
    <Modal title="Delete this show?" onClose={onClose}>
      <label className="field">
        <span>Show to delete</span>
        <select
          value={deleting.id}
          onChange={(e) =>
            setDeleting(shows.find((show) => show.id === e.target.value))
          }
        >
          {shows.map((show) => (
            <option key={show.id} value={show.id}>
              {show.name}
            </option>
          ))}
        </select>
      </label>
      <p>Delete {deleting.name} and its check-ins from this browser?</p>
      <div className="modal-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={onConfirm}>
          Delete show
        </Button>
      </div>
    </Modal>
  );
}
