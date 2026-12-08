import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createLight } from '../../../lib/runtime/light.js';
import { lightHelp } from '../../../lib/runtime/lightHelp.js';
import { createPlayback } from '../../../lib/runtime/playback.js';
import { createPlaybackClock } from '../../../lib/runtime/playbackClock.js';
import { createScreenFlash } from '../../../lib/runtime/screenFlash.js';
import { formatCountdown, queueState, staleKeys, upcomingShows } from '../../../lib/runtime/showQueue.js';
import { resolveTimeline } from '../../../lib/runtime/timeline.js';
import torch from '../../../lib/runtime/torch.js';
import './styles.css';

// Fan app (docs/DESIGN.md "Fan flow"): the event QR opens ?session=<id>. The schedule and each
// show's payload are downloaded before the show; playback then needs no network.
const sessionId = new URLSearchParams(location.search).get('session');
const clock = createPlaybackClock();
const SCHEDULE_REFRESH_MS = 20000;

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}
const loadSchedule = () => getJson(`/api/sessions/${encodeURIComponent(sessionId)}/schedule`);

function seatLabel(row, col) {
  return `Row ${row + 1}, seat ${col + 1}`;
}
function readSeat() {
  try {
    return JSON.parse(localStorage.getItem(`terp-seat-${sessionId}`));
  } catch {
    return null;
  }
}
function saveSeat(seat) {
  try {
    localStorage.setItem(`terp-seat-${sessionId}`, JSON.stringify(seat));
  } catch {
    /* The seat lasts for this page. */
  }
}

function SeatChart({ section, seat, onSelect }) {
  return (
    <div className="chart" role="group" aria-label="Seating chart">
      <p className="screen">Front of room</p>
      <div className="rows">
        {Array.from({ length: section.rows }, (_, row) => (
          <div className="row" key={row}>
            <span className="row-label" aria-hidden="true">{row + 1}</span>
            {Array.from({ length: section.cols }, (_, col) => (
              <button
                className="seat"
                key={col}
                aria-label={seatLabel(row, col)}
                aria-pressed={seat?.row === row && seat?.col === col}
                onClick={() => onSelect({ row, col })}
              >
                {col + 1}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Corrected UTC (device clock plus the Date-header offset), refreshed four times a second. */
function useCorrectedNow() {
  const [now, setNow] = useState(() => Date.now() + clock.clockOffset());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + clock.clockOffset()), 250);
    return () => clearInterval(id);
  }, []);
  return now;
}

function LightPage({ schedule, setSchedule, section, seat, onChangeSeat }) {
  const now = useCorrectedNow();
  const [lightOn, setLightOn] = useState(false);
  const [mode, setMode] = useState(null);
  const [help, setHelp] = useState(null);
  const [message, setMessage] = useState('');
  const [payloads, setPayloads] = useState({});
  const players = useRef(new Map());
  // The screen overlay covers the page, so fallback help renders into a panel on the overlay.
  const panel = useMemo(() => document.createElement('div'), []);
  const light = useMemo(
    () => createLight({ torchDriver: torch, screenDriver: createScreenFlash({ panel, onStop: () => setLightOn(false) }) }),
    [panel],
  );
  const state = queueState(schedule.shows, now);
  const seatRef = { section: section.code, row: seat.row, col: seat.col };

  // Keep the schedule fresh so shows published later still reach this phone.
  useEffect(() => {
    const id = setInterval(() => loadSchedule().then(setSchedule).catch(() => {}), SCHEDULE_REFRESH_MS);
    return () => clearInterval(id);
  }, [setSchedule]);

  // Download every upcoming payload once while the light is on, so a dropped connection later
  // does not matter. Payloads are immutable, so a cached copy is always right.
  useEffect(() => {
    if (!lightOn) return;
    for (const show of upcomingShows(schedule.shows, Date.now() + clock.clockOffset())) {
      if (payloads[show.payloadUrl]) continue;
      getJson(show.payloadUrl)
        .then(payload => setPayloads(current => ({ ...current, [show.payloadUrl]: payload })))
        .catch(() => setMessage('Could not download a show. Retrying when the schedule refreshes.'));
    }
  }, [lightOn, schedule, payloads]);

  // A show that left the schedule (unpublished) or came back at a new payloadUrl (republished)
  // stops now: player.stop() drives the light OFF, so it goes dark within one schedule refresh.
  useEffect(() => {
    for (const url of staleKeys(players.current.keys(), schedule.shows)) {
      players.current.get(url).stop();
      players.current.delete(url);
    }
    const stale = staleKeys(Object.keys(payloads), schedule.shows);
    if (stale.length) setPayloads(current => Object.fromEntries(Object.entries(current).filter(([url]) => !stale.includes(url))));
  }, [schedule]);

  // One playback per show; createPlayback itself waits for the start time and ends OFF.
  useEffect(() => {
    const show = state.show;
    const payload = show && payloads[show.payloadUrl];
    if (!lightOn || !payload || players.current.has(show.payloadUrl)) return;
    const { events, source } = resolveTimeline(payload, seatRef);
    const player = createPlayback({
      events,
      startUtc: payload.startUtc,
      endUtc: payload.endUtc,
      clockOffset: clock.clockOffset,
      setTorch: on => light.set(on),
      onError: error => {
        setMessage(error.message);
        setLightOn(false);
      },
    });
    players.current.set(show.payloadUrl, player);
    player.start();
    if (source !== 'seat') setMessage('Your seat is not in this show; you will follow your section.');
  }, [lightOn, state.show?.payloadUrl, payloads]);

  async function turnOn() {
    setMessage('');
    try {
      // Start the light first: the camera request must stay inside this tap (torch.js).
      await light.start();
      await clock.ready;
      setMode(light.mode);
      setHelp(lightHelp({
        reason: light.fallbackReason,
        userAgent: navigator.userAgent,
        maxTouchPoints: navigator.maxTouchPoints,
        hasCameraApi: Boolean(navigator.mediaDevices?.getUserMedia),
      }));
      setLightOn(true);
    } catch (error) {
      setMessage(error.message);
    }
  }
  function retryFlashlight() {
    turnOff();
    void turnOn();
  }
  function turnOff() {
    for (const player of players.current.values()) player.stop();
    players.current.clear();
    void light.stop();
    setLightOn(false);
  }
  useEffect(() => turnOff, []);

  return (
    <>
      <h1 tabIndex={-1}>{lightOn ? "You're in" : 'Ready'}</h1>
      <p className="description">
        {section.label} · {seatLabel(seat.row, seat.col)}
      </p>
      <div className="status-card" aria-live="polite">
        {state.phase === 'idle' && <p>No shows are scheduled yet. Keep this page open.</p>}
        {state.phase === 'waiting' && (
          <>
            <p className="next-label">Next show</p>
            <p className="show-name">{state.show.name}</p>
            <p className="countdown">{formatCountdown(state.msUntilStart)}</p>
          </>
        )}
        {state.phase === 'playing' && (
          <>
            <p className="next-label">Now playing</p>
            <p className="show-name">{state.show.name}</p>
            <p className="countdown">{formatCountdown(state.msUntilEnd)} left</p>
          </>
        )}
      </div>
      {lightOn ? (
        <>
          <p className="selection">
            {mode === 'torch'
              ? 'Point your flashlight up and keep this page open.'
              : 'Turn your screen brightness up and keep this page open.'}
            {state.show && !payloads[state.show.payloadUrl] && ' Downloading the show…'}
          </p>
          <div className="actions">
            <button onClick={turnOff}>Stop</button>
          </div>
        </>
      ) : (
        <div className="actions">
          <button onClick={onChangeSeat}>Change seat</button>
          <button className="primary" onClick={turnOn}>
            Turn on my light
          </button>
        </div>
      )}
      {message && <p className="selection" role="status">{message}</p>}
      {lightOn && mode === 'screen' && help && createPortal(
        <section className="light-help" aria-live="polite">
          <p className="light-help-title">{help.title}</p>
          <p>{help.why}</p>
          {help.canRetry && <button onClick={retryFlashlight}>Try flashlight again</button>}
          <details>
            <summary>{help.canRetry ? 'How to turn on your flashlight' : 'What can I do?'}</summary>
            <ol>{help.steps.map(step => <li key={step}>{step}</li>)}</ol>
          </details>
        </section>,
        panel,
      )}
    </>
  );
}

function App({ initialSchedule }) {
  const [schedule, setSchedule] = useState(initialSchedule);
  const sections = Object.entries(schedule.sections).map(([code, s]) => ({ code, ...s }));
  const saved = readSeat();
  const savedSection = sections.find(s => s.code === saved?.section);
  const [page, setPage] = useState(savedSection ? 'light' : 'section');
  const [section, setSection] = useState(savedSection ?? (sections.length === 1 ? sections[0] : null));
  const [seat, setSeat] = useState(savedSection ? { row: saved.row, col: saved.col } : null);
  const heading = useRef(null);

  useEffect(() => {
    heading.current?.focus();
  }, [page]);

  function selectSection(next) {
    if (next.code !== section?.code) setSeat(null);
    setSection(next);
  }

  return (
    <>
      <Header />
      <main>
        <p className="context">{schedule.session.name}</p>
        {page === 'section' && (
          <>
            <h1 ref={heading} tabIndex={-1}>Choose your section</h1>
            <p className="description">Select the section where you’re sitting.</p>
            <div className="section-list" role="group" aria-label="Venue sections">
              {sections.map(option => (
                <button
                  className="section"
                  key={option.code}
                  aria-pressed={section?.code === option.code}
                  onClick={() => selectSection(option)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="actions">
              <button className="primary" disabled={!section} onClick={() => setPage('seat')}>
                Continue
              </button>
            </div>
          </>
        )}
        {page === 'seat' && (
          <>
            <h1 ref={heading} tabIndex={-1}>Choose your seat</h1>
            <p className="description">{section.label}</p>
            <SeatChart section={section} seat={seat} onSelect={setSeat} />
            <p className="selection" aria-live="polite">
              {seat ? seatLabel(seat.row, seat.col) : 'Tap a seat to select it.'}
            </p>
            <div className="actions">
              <button onClick={() => setPage('section')}>Back</button>
              <button
                className="primary"
                disabled={!seat}
                onClick={() => {
                  saveSeat({ section: section.code, ...seat });
                  setPage('light');
                }}
              >
                Choose
              </button>
            </div>
          </>
        )}
        {page === 'light' && (
          <LightPage
            schedule={schedule}
            setSchedule={setSchedule}
            section={section}
            seat={seat}
            onChangeSeat={() => setPage('seat')}
          />
        )}
      </main>
    </>
  );
}

function Header() {
  return <header className="header">Terrapin Light Show</header>;
}

const root = createRoot(document.getElementById('root'));

async function render() {
  if (!sessionId) {
    root.render(
      <>
        <Header />
        <main>
          <h1>Scan the event QR code</h1>
          <p className="description">Open this page from the QR code at your event to join its light show.</p>
        </main>
      </>,
    );
    return;
  }
  root.render(<><Header /><main><p role="status">Loading the show schedule…</p></main></>);
  try {
    root.render(<App initialSchedule={await loadSchedule()} />);
  } catch {
    root.render(
      <>
        <Header />
        <main>
          <h1>Event unavailable</h1>
          <p className="description">The show schedule could not be loaded.</p>
          <button onClick={render}>Try again</button>
        </main>
      </>,
    );
  }
}

render();
