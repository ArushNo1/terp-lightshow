import { Button, Notice, SeatGrid } from "./components.jsx";
import { getCurrentShow, getShowCoverage } from "./model.js";

export default function Dashboard({
  state,
  now,
  navigate,
  openShow,
  newShow,
  deleteShow,
}) {
  const { rows, cols } = state.event;
  const show = getCurrentShow(state, now);
  const seats = getShowCoverage(state, show);
  return (
    <div className="current-show-overview">
      {show ? (
        <section
          className="current-show-checkins"
          aria-labelledby="seat-checkins-title"
        >
          <div className="page-heading">
            <div>
              <h1 id="seat-checkins-title">Seat check-ins</h1>
              <p>
                Current show: <strong>{show.name}</strong>
              </p>
            </div>
            <div className="button-row">
              <Button onClick={() => deleteShow(show)}>Delete show</Button>
              <Button onClick={() => openShow(show)}>
                {show.state === "published" ? "View show" : "Edit show"}
              </Button>
            </div>
          </div>
          <div className="panel coverage-panel">
            <div className="current-coverage-count">
              <strong>
                {seats.length} <span>/ {rows * cols} seats checked in</span>
              </strong>
            </div>
            <SeatGrid rows={rows} cols={cols} occupied={seats} />
            <p className="panel-note">
              Check-ins for this show. An estimate of participation, not a live
              connection count.
            </p>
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
        </section>
      ) : (
        <section className="create-show-prompt">
          <h1>Create a show to get started</h1>
          <p>Seat check-ins will appear here once you create a show.</p>
          <Button variant="primary" onClick={() => newShow()}>
            Create show
          </Button>
        </section>
      )}
      <section className="show-presets" aria-label="Show presets">
        <h2>Presets</h2>
        <div className="preset-buttons">
          {state.presets.map((preset) => (
            <Button key={preset.id} onClick={() => newShow(preset)}>
              {preset.name}
            </Button>
          ))}
        </div>
      </section>
    </div>
  );
}
