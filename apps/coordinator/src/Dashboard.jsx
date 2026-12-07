import {
  CalendarDays,
  Plus,
  Users,
  Radio,
  Clock3,
  ExternalLink,
} from "lucide-react";
import {
  Badge,
  Button,
  Notice,
  QrPanel,
  SeatGrid,
  SectionHead,
  ShowTable,
} from "./components.jsx";
import { parseUtc, shortTime, dateLabel } from "./model.js";

export default function Dashboard({
  state,
  now,
  navigate,
  openShow,
  newShow,
  participant,
  notify,
  simulateCheckIn,
}) {
  const published = state.shows
    .filter((s) => s.state === "published")
    .sort((a, b) => parseUtc(a.start) - parseUtc(b.start));
  const next = published.find((s) => parseUtc(s.end) > now);
  const percent = Math.round((state.coverage.length / 42) * 100);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">EVENT OVERVIEW</div>
          <h1>Event dashboard</h1>
          <p>Everything you need to keep the room in sync.</p>
        </div>
        <Button variant="primary" icon={Plus} onClick={newShow}>
          Add show
        </Button>
      </div>
      <div className="event-strip">
        <div>
          <span className="event-mark">
            <Radio size={21} />
          </span>
          <div>
            <strong>{state.event.name}</strong>
            <span>
              {state.event.venue} <b>·</b> 7 rows × 6 columns
            </span>
          </div>
        </div>
        <Badge kind={state.event.state === "active" ? "active" : "draft"}>
          {state.event.state === "active" ? "Active event" : "Event draft"}
        </Badge>
      </div>
      {state.event.state !== "active" && (
        <Notice>
          Activate this event in{" "}
          <button className="inline-link" onClick={() => navigate("setup")}>
            Event setup
          </button>{" "}
          to open joins and publish shows.
        </Notice>
      )}
      <div className="stats">
        <div>
          <span>
            <Users size={17} />
            Seat check-ins
          </span>
          <strong>
            {state.coverage.length}
            <small> / 42</small>
          </strong>
          <p>{percent}% of seats checked in</p>
          <div className="progress-track">
            <i style={{ width: `${percent}%` }} />
          </div>
        </div>
        <div>
          <span>
            <CalendarDays size={17} />
            Published shows
          </span>
          <strong>
            {published.length.toString().padStart(2, "0")}
            <small> shows</small>
          </strong>
          <p>
            {state.shows.filter((s) => s.state === "draft").length} draft
            waiting to be published
          </p>
        </div>
        <div>
          <span>
            <Clock3 size={17} />
            Next show · UTC
          </span>
          <strong className="time-stat">
            {next ? shortTime(`${next.start}Z`).slice(0, 5) : "—"}
          </strong>
          <p>
            {next
              ? `${next.name} · ${dateLabel(`${next.start}Z`)}`
              : "No upcoming published shows"}
          </p>
        </div>
      </div>
      <div className="dashboard-grid">
        <section className="panel coverage-panel">
          <SectionHead
            title="Seat coverage"
            subtitle="A check-in for each distinct seat."
          >
            <span className="small-label">CLASSROOM</span>
          </SectionHead>
          <SeatGrid occupied={state.coverage} />
          <div className="coverage-foot">
            <span>
              <strong>{state.coverage.length}</strong> checked in{" "}
              <span className="muted">of 42 seats</span>
            </span>
            <button
              className="text-button"
              onClick={simulateCheckIn}
              disabled={state.coverage.length === 42}
            >
              Simulate a check-in
            </button>
          </div>
          <div className="panel-note">
            Coverage estimates participation. It does not confirm that phones
            are connected or ready.
          </div>
        </section>
        <section className="panel join-panel">
          <SectionHead
            title="Invite the room"
            subtitle="The same QR for every participant."
          />
          <QrPanel
            event={state.event}
            onPreview={participant}
            notify={notify}
          />
        </section>
      </div>
      <div className="dashboard-bottom">
        <section className="panel">
          <SectionHead
            title="Event schedule"
            subtitle="Fixed start times. Automatic playback."
          >
            <button
              className="text-button"
              onClick={() => navigate("schedule")}
            >
              View schedule <ExternalLink size={14} />
            </button>
          </SectionHead>
          <ShowTable
            shows={state.shows
              .slice()
              .sort((a, b) => parseUtc(a.start) - parseUtc(b.start))
              .slice(0, 3)}
            onOpen={openShow}
            now={now}
          />
        </section>
        <section className="panel activity-panel">
          <SectionHead title="Recent activity">
            <span className="small-label">DEMO</span>
          </SectionHead>
          <ol className="activity-list">
            {state.activity.slice(0, 4).map((item) => (
              <li key={item.id}>
                <span className="activity-dot" />
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                  <time>{shortTime(item.at)} UTC</time>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
