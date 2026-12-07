import { useEffect, useState } from "react";
import { Check, Smartphone, Square, WifiOff } from "lucide-react";
import { Button, Notice, SeatGrid } from "./components.jsx";
import { parseUtc, shortTime, getCheckInShow } from "./model.js";

export default function ParticipantPreview({
  state,
  now,
  checkIn,
  standalone = false,
}) {
  const [seat, setSeat] = useState(null);
  const [consent, setConsent] = useState(false);
  const [joinedShowId, setJoinedShowId] = useState(null);
  const [stopped, setStopped] = useState(false);
  const upcoming = state.shows
    .filter((s) => s.state === "published" && parseUtc(s.end) > now)
    .sort((a, b) => parseUtc(a.start) - parseUtc(b.start))
    .slice(0, 2);
  const next = upcoming[0];
  const targetShow = getCheckInShow(state, now);
  const targetId = targetShow?.id;
  const joined = Boolean(targetId && joinedShowId === targetId);
  useEffect(() => {
    setJoinedShowId(null);
    setSeat(null);
    setConsent(false);
    setStopped(false);
  }, [targetId]);
  const label =
    seat === null
      ? "Choose a seat"
      : `${String.fromCharCode(65 + Math.floor(seat / 6))}${(seat % 6) + 1}`;
  const seconds = next
    ? Math.max(0, Math.ceil((parseUtc(next.start) - now) / 1000))
    : 0;
  return (
    <div className={`participant-preview ${standalone ? "standalone" : ""}`}>
      <div className="participant-brand">
        <Smartphone size={20} />
        <strong>TERP LIGHT SHOW</strong>
        <span>PARTICIPANT PREVIEW</span>
      </div>
      <Notice>
        This is a front-end demo. No timeline is downloaded and no physical or
        screen flashing is enabled.
      </Notice>
      {!joined ? (
        <>
          <h2>{state.event.name}</h2>
          <p>
            {targetShow ? (
              <>
                Checking in for <strong>{targetShow.name}</strong>. Select your
                seat.
              </>
            ) : state.shows.length ? (
              "No upcoming show is available. Wait for the coordinator to create one."
            ) : (
              "A show must be created before you can check in."
            )}
          </p>
          <SeatGrid selected={seat} onSeat={setSeat} />
          <div className="selected-seat">
            Your seat <strong>{label}</strong>
          </div>
          <label className="consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              <strong>Photosensitivity warning</strong> This show uses flashing
              lights, which may trigger seizures or cause discomfort. I
              understand the risk and choose to participate.
            </span>
          </label>
          <Button
            variant="primary"
            disabled={
              !targetShow ||
              seat === null ||
              !consent ||
              state.event.state !== "active"
            }
            onClick={() => {
              if (checkIn(seat, targetShow.id) !== false)
                setJoinedShowId(targetShow.id);
            }}
          >
            Join preview
          </Button>
          {state.event.state !== "active" && (
            <p className="error-text">The event has not been activated.</p>
          )}
        </>
      ) : (
        <>
          <div className="participant-state">
            <span className="check-icon">
              <Check size={24} />
            </span>
            <h2>
              {stopped
                ? "Stopped on this phone"
                : next
                  ? seconds > 0
                    ? "Your seat is ready for the demo"
                    : "Show in progress · preview"
                  : "Waiting for this show to be published"}
            </h2>
            <p>
              Seat {label} · {targetShow.name}
            </p>
            {next && !stopped && (
              <>
                <strong className="countdown">
                  {seconds > 0
                    ? `${Math.floor(seconds / 60)
                        .toString()
                        .padStart(
                          2,
                          "0",
                        )}:${(seconds % 60).toString().padStart(2, "0")}`
                    : "PLAYING"}
                </strong>
                <p>
                  {next.name} · {shortTime(`${next.start}Z`)} UTC
                </p>
              </>
            )}
          </div>
          <div className="participant-steps">
            <h3>What happens on a connected phone</h3>
            <p>
              <Check size={16} /> Cache this seat's next two available
              timelines.
            </p>
            <p>
              <Smartphone size={16} /> Keep the screen visible and the device
              awake.
            </p>
            <p>
              <WifiOff size={16} /> After downloading, playback works offline.
            </p>
            <p>
              <Square size={16} /> Output turns off at the scheduled end or
              local Stop.
            </p>
          </div>
          {upcoming.length > 0 && (
            <div className="next-shows">
              <h3>Next shows · UTC</h3>
              {upcoming.map((s) => (
                <div key={s.id}>
                  <span>{s.name}</span>
                  <span className="mono">{shortTime(`${s.start}Z`)}</span>
                </div>
              ))}
            </div>
          )}
          <Button
            variant="primary"
            icon={Square}
            disabled={stopped}
            onClick={() => setStopped(true)}
          >
            {stopped ? "Output stopped" : "Stop on this phone"}
          </Button>
          <button
            className="text-button"
            onClick={() => {
              setJoinedShowId(null);
              setStopped(false);
              setConsent(false);
              setSeat(null);
            }}
          >
            Change seat
          </button>
          <p className="field-help">
            Local Stop works offline in the planned phone flow. There is no
            coordinator-wide emergency Stop in this workflow.
          </p>
        </>
      )}
    </div>
  );
}
