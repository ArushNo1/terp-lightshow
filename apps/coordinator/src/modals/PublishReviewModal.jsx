import { Button, Modal, Notice } from "../components.jsx";
import { dateLabel, shortTime, utcLabel } from "../model.js";

export default function PublishReviewModal({ session, show, now, publishing, onClose, onPublish }) {
  const cutoff = Date.parse(show.startUtc) - session.leadTimeS * 1000;
  const late = now > cutoff;
  return (
    <Modal title="Publish this show?" onClose={onClose}>
      <h3 className="review-title">{show.name}</h3>
      <dl className="detail-list">
        <div>
          <dt>Event</dt>
          <dd>{session.name}</dd>
        </div>
        <div>
          <dt>Starts</dt>
          <dd>
            {dateLabel(show.startUtc)} · {shortTime(show.startUtc)}
            <small className="mono utc-check">{utcLabel(show.startUtc)}</small>
          </dd>
        </div>
        <div>
          <dt>Ends</dt>
          <dd>{shortTime(show.endUtc)}</dd>
        </div>
        <div>
          <dt>Publish by</dt>
          <dd className="mono">{shortTime(cutoff)}</dd>
        </div>
      </dl>
      <Notice>The server compiles and validates the show, then fans can download it. Published shows are locked.</Notice>
      <div className="modal-actions">
        <Button disabled={publishing} onClick={onClose}>
          Keep as draft
        </Button>
        <Button variant="primary" disabled={publishing || late || session.state !== "active"} onClick={onPublish}>
          {publishing ? "Publishing…" : "Publish show"}
        </Button>
      </div>
      {late && <p className="error-text">The cutoff has passed. This show stays a draft.</p>}
      {session.state !== "active" && <p className="error-text">Activate the event before publishing.</p>}
    </Modal>
  );
}
