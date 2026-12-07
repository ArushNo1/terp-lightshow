import { Button, Modal, Notice } from "../components.jsx";
import { parseUtc, shortTime, dateLabel } from "../model.js";

export default function PublishReviewModal({
  state,
  review,
  now,
  failure,
  setFailure,
  publishing,
  publishError,
  onClose,
  onPublish,
}) {
  return (
    <Modal title="Publish this show?" onClose={onClose}>
      <h3 className="review-title">{review.name}</h3>
      <dl className="detail-list">
        <div>
          <dt>Event</dt>
          <dd>{state.event.name}</dd>
        </div>
        <div>
          <dt>Output</dt>
          <dd>{review.output === "torch" ? "Flashlight" : "Screen color"}</dd>
        </div>
        <div>
          <dt>Starts · UTC</dt>
          <dd>
            {dateLabel(`${review.start}Z`)} · {shortTime(`${review.start}Z`)}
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
            {shortTime(parseUtc(review.start) - state.event.leadTime * 1000)}
          </dd>
        </div>
        <div>
          <dt>Seat timelines</dt>
          <dd>{state.event.rows * state.event.cols} seats</dd>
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
        <Button disabled={publishing} onClick={onClose}>
          Keep as draft
        </Button>
        <Button
          variant="primary"
          disabled={
            publishing ||
            now > parseUtc(review.start) - state.event.leadTime * 1000
          }
          onClick={onPublish}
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
  );
}
