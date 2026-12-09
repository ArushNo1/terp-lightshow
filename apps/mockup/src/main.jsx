import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createLight } from '../../../lib/runtime/light.js';
import { lightHelp } from '../../../lib/runtime/lightHelp.js';
import { createOfflineStore } from '../../../lib/runtime/offlineStore.js';
import { createPlayback } from '../../../lib/runtime/playback.js';
import { createPlaybackClock } from '../../../lib/runtime/playbackClock.js';
import { fanView } from '../../../lib/runtime/seat.js';
import { createScreenFlash } from '../../../lib/runtime/screenFlash.js';
import { formatCountdown, missingPayloadUrls, queueState, staleKeys, upcomingShows } from '../../../lib/runtime/showQueue.js';
import { resolveTimeline } from '../../../lib/runtime/timeline.js';
import torch from '../../../lib/runtime/torch.js';
import './styles.css';

// Fan app (docs/DESIGN.md "Fan flow"): the event QR opens ?session=<id>. The schedule and each
// show's payload are downloaded before the show; playback then needs no network.
const sessionId = new URLSearchParams(location.search).get('session');
// Show windows (corrected UTC ms) of playbacks that were started; the clock never resyncs inside one.
const runningShows = new Map();
const isPlaybackRunning = () => {
  const now = Date.now() + clock.clockOffset();
  return [...runningShows.values()].some(({ start, end }) => now >= start && now < end);
};
const clock = createPlaybackClock({ timeUrl: '/api/time', isBusy: isPlaybackRunning });
const syncTest = new URLSearchParams(location.search).has('sync-test');
const SCHEDULE_REFRESH_MS = 20000;
// Payloads (Cache API) and the last schedule (localStorage) survive a reload; both are best effort.
const store = createOfflineStore({
  cacheStorage: globalThis.caches,
  storage: (() => { try { return localStorage; } catch { return undefined; } })(),
  sessionId,
});

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}
// Only the first load asks for the payloads inline (one request to join); refreshes stay metadata-only.
const loadSchedule = ({ inline = false } = {}) =>
  getJson(`/api/sessions/${encodeURIComponent(sessionId)}/schedule${inline ? '?inline=1' : ''}`);

// Seats are kept as grid cells (the audience view); fans see and number them from their own view.
function seatLabel(section, row, col) {
  const fan = fanView(section, row, col);
  return `Row ${fan.row + 1}, seat ${fan.col + 1}`;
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
        {Array.from({ length: section.rows }, (_, fanRow) => (
          <div className="row" key={fanRow}>
            <span className="row-label" aria-hidden="true">{fanRow + 1}</span>
            {Array.from({ length: section.cols }, (_, fanCol) => {
              const { row, col } = fanView(section, fanRow, fanCol);
              return (
                <button
                  className="seat"
                  key={fanCol}
                  aria-label={seatLabel(section, row, col)}
                  aria-pressed={seat?.row === row && seat?.col === col}
                  onClick={() => onSelect({ row, col })}
                >
                  {fanCol + 1}
                </button>
              );
            })}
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

function LightPage({ schedule, payloads, downloadFailed, section, seat, onChangeSeat }) {
  const now = useCorrectedNow();
  const [lightOn, setLightOn] = useState(false);
  const [mode, setMode] = useState(null);
  const [help, setHelp] = useState(null);
  const [message, setMessage] = useState('');
  const players = useRef(new Map());
  // The screen overlay covers the page, so fallback help renders into a panel on the overlay.
  const panel = useMemo(() => document.createElement('div'), []);
  const light = useMemo(
    () => createLight({ torchDriver: torch, screenDriver: createScreenFlash({ panel, onStop: () => setLightOn(false) }) }),
    [panel],
  );
  const state = queueState(schedule.shows, now);
  const seatRef = { section: section.code, row: seat.row, col: seat.col };

  // A show that left the schedule (unpublished) or came back at a new payloadUrl (republished)
  // stops now: player.stop() drives the light OFF, so it goes dark within one schedule refresh.
  useEffect(() => {
    for (const url of staleKeys(players.current.keys(), schedule.shows)) {
      players.current.get(url).stop();
      players.current.delete(url);
      runningShows.delete(url);
    }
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
    runningShows.set(show.payloadUrl, { start: Date.parse(payload.startUtc), end: Date.parse(payload.endUtc) });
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
    runningShows.clear();
    void light.stop();
    setLightOn(false);
  }
  useEffect(() => turnOff, []);

  return (
    <>
      <h1 tabIndex={-1}>{lightOn ? "You're in" : 'Ready'}</h1>
      <p className="description">
        {section.label} · {seatLabel(section, seat.row, seat.col)}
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
      {downloadFailed && <p className="selection" role="status">Could not download a show. Retrying when the schedule refreshes.</p>}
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

function App({ initialSchedule, initialPayloads, initialOffline }) {
  const [schedule, setSchedule] = useState(initialSchedule);
  const [offline, setOffline] = useState(initialOffline);
  const sections = Object.entries(schedule.sections).map(([code, s]) => ({ code, ...s }));
  const saved = readSeat();
  const savedSection = sections.find(s => s.code === saved?.section);
  const [page, setPage] = useState(savedSection ? 'light' : 'section');
  const [section, setSection] = useState(savedSection ?? (sections.length === 1 ? sections[0] : null));
  const [seat, setSeat] = useState(savedSection ? { row: saved.row, col: saved.col } : null);
  const heading = useRef(null);
  const [payloads, setPayloads] = useState(initialPayloads);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const inFlight = useRef(new Set(Object.keys(initialPayloads))); // payloadUrls fetched or being fetched; failures and stale ones leave it
  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;

  // Keep the schedule fresh so shows published later still reach this phone.
  useEffect(() => {
    const id = setInterval(() => loadSchedule().then(fresh => {
      setSchedule(fresh);
      setOffline(false);
      // Only a fresh network schedule may prune: it is the truth about what is still published.
      store.saveSchedule(fresh);
      void store.prune(fresh.shows, Date.now() + clock.clockOffset());
    }).catch(() => {}), SCHEDULE_REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  // Download every upcoming payload as soon as the schedule is known, before the fan picks a seat
  // or taps, so a congested network later does not matter. Payloads are immutable, so a cached
  // copy is always right (the stored copy is tried first); failures retry on the next schedule refresh.
  useEffect(() => {
    for (const url of missingPayloadUrls(schedule.shows, Date.now() + clock.clockOffset(), payloads, inFlight.current)) {
      inFlight.current.add(url);
      store.getPayload(url)
        .then(async stored => {
          if (stored) return stored;
          const fetched = await getJson(url);
          void store.putPayload(url, fetched);
          return fetched;
        })
        .then(payload => {
          setDownloadFailed(false);
          // A show unpublished while this was in flight must not come back.
          if (staleKeys([url], scheduleRef.current.shows).length === 0) setPayloads(current => ({ ...current, [url]: payload }));
          else inFlight.current.delete(url);
        })
        .catch(() => {
          inFlight.current.delete(url);
          setDownloadFailed(true);
        });
    }
  }, [schedule, payloads]);

  // Drop payloads whose show was unpublished or republished at a new payloadUrl.
  useEffect(() => {
    const stale = staleKeys(Object.keys(payloads), schedule.shows);
    for (const url of stale) inFlight.current.delete(url);
    if (stale.length) setPayloads(current => Object.fromEntries(Object.entries(current).filter(([url]) => !stale.includes(url))));
  }, [schedule]);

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
        {offline && <p className="selection" role="status">Offline: showing the last schedule</p>}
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
              {seat ? seatLabel(section, seat.row, seat.col) : 'Tap a seat to select it.'}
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
            payloads={payloads}
            downloadFailed={downloadFailed}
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

/** Sync-test page (?sync-test): every corrected-UTC whole second the light flashes for 200 ms. Film phones side by side. */
function SyncTest() {
  const [running, setRunning] = useState(false);
  const [lit, setLit] = useState(false);
  const [mode, setMode] = useState(null);
  const [message, setMessage] = useState('');
  const [info, setInfo] = useState(() => clock.info());
  const [syncing, setSyncing] = useState(false);
  const light = useMemo(
    () => createLight({ torchDriver: torch, screenDriver: createScreenFlash({ onStop: () => setLit(false) }) }),
    [],
  );
  const wakeLock = useRef(null);

  useEffect(() => {
    if (!running) return;
    let timer, off, lastSecond = Math.floor((Date.now() + clock.clockOffset()) / 1000);
    let stopped = false;
    const set = on => { setLit(on); light.set(on).catch(error => setMessage(error.message)); };
    function tick() {
      if (stopped) return;
      const now = Date.now() + clock.clockOffset();
      const second = Math.floor(now / 1000);
      if (second !== lastSecond) {
        lastSecond = second;
        set(true);
        clearTimeout(off);
        off = setTimeout(() => set(false), 200);
      }
      const untilNext = 1000 - (now % 1000);
      timer = setTimeout(tick, untilNext > 40 ? Math.min(untilNext - 30, 250) : 2);
    }
    tick();
    return () => { stopped = true; clearTimeout(timer); clearTimeout(off); };
  }, [running, light]);
  useEffect(() => () => { void light.stop(); wakeLock.current?.release?.().catch(() => {}); }, [light]);
  useEffect(() => {
    const id = setInterval(() => setInfo(clock.info()), 500);
    return () => clearInterval(id);
  }, []);

  async function start() {
    setMessage('');
    try {
      await clock.ready;
      await light.start();
      setMode(light.mode);
      try { wakeLock.current = await navigator.wakeLock?.request('screen'); } catch { /* Best effort. */ }
      setRunning(true);
    } catch (error) {
      setMessage(error.message);
    }
  }
  async function resync() {
    setSyncing(true);
    await clock.resync();
    setInfo(clock.info());
    setSyncing(false);
  }
  const rtt = info.rttMs == null ? 'n/a' : `${info.rttMs} ms`;
  return (
    <>
      <Header />
      <main className="sync-test">
        <h1 tabIndex={-1}>Sync test</h1>
        <div className="sync-light" data-testid="sync-light" data-on={lit} aria-hidden="true" />
        <dl className="sync-readout" aria-live="polite">
          <dt>Offset</dt><dd data-testid="sync-offset">{info.offsetMs} ms</dd>
          <dt>Round trip</dt><dd data-testid="sync-rtt">{rtt}</dd>
          <dt>Method</dt><dd data-testid="sync-method">{info.method}</dd>
        </dl>
        <div className="actions">
          <button onClick={resync} disabled={syncing}>Resync</button>
          {!running && <button className="primary" onClick={start}>Start sync test</button>}
        </div>
        {running && <p className="selection">{mode === 'torch' ? 'Flashing your flashlight' : 'Flashing your screen'} on every whole second. Keep this page open.</p>}
        {message && <p className="selection" role="status">{message}</p>}
      </main>
    </>
  );
}

async function render() {
  if (syncTest) {
    root.render(<SyncTest />);
    return;
  }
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
    const { schedule, payloads, offline } = await store.initialLoad(() => loadSchedule({ inline: true }));
    root.render(<App initialSchedule={schedule} initialPayloads={payloads} initialOffline={offline} />);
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
