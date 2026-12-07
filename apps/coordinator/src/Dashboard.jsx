import { Plus } from "lucide-react";
import { Badge, Button, Notice, SeatGrid, SectionHead } from "./components.jsx";
import { patternName } from "./model.js";

export default function Dashboard({
  state,
  navigate,
  openShow,
  newShow,
  simulateCheckIn,
}) {
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{state.event.name}</h1>
          <p>{state.event.venue} · 42 seats</p>
        </div>
        <Button variant="primary" icon={Plus} onClick={newShow}>
          Add show
        </Button>
      </div>
      {state.event.state !== "active" && (
        <Notice>
          Activate the event in{" "}
          <button className="inline-link" onClick={() => navigate("setup")}>
            Event setup
          </button>{" "}
          before participants join.
        </Notice>
      )}
      <div className="event-overview">
        <section className="panel your-shows">
          <SectionHead title="Your shows">
            <Badge kind={state.event.state === "active" ? "active" : "draft"}>
              {state.event.state === "active" ? "Event active" : "Event draft"}
            </Badge>
          </SectionHead>
          {state.shows.length ? (
            <ul className="simple-show-list">
              {state.shows.map((show) => (
                <li key={show.id}>
                  <button onClick={() => openShow(show)}>
                    <span>
                      <strong>{show.name}</strong>
                      <small>
                        {patternName(show.pattern)} ·{" "}
                        {show.output === "torch"
                          ? "Flashlight"
                          : "Screen color"}
                      </small>
                    </span>
                    <Badge kind={show.state}>
                      {show.state === "published" ? "Published" : "Draft"}
                    </Badge>
                    <span className="show-open-label">
                      {show.state === "published" ? "View" : "Edit"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty-state">
              No shows yet. Choose Add show to get started.
            </div>
          )}
          <p className="panel-note">
            Choose a show to edit its pattern or start time.
          </p>
        </section>
        <section className="panel coverage-panel">
          <SectionHead title="Seat check-ins">
            <span className="coverage-count">{state.coverage.length} / 42</span>
          </SectionHead>
          <SeatGrid occupied={state.coverage} />
          <div className="coverage-foot">
            <span>{state.coverage.length} seats checked in</span>
            <button
              className="text-button"
              onClick={simulateCheckIn}
              disabled={state.coverage.length === 42}
            >
              Try a check-in
            </button>
          </div>
          <p className="panel-note">
            An estimate of participation, not a live connection count.
          </p>
        </section>
      </div>
    </>
  );
}
