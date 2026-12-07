// Pure simulator model: no DOM. Lays out every seat on a shared grid and drives one
// createPlayback instance per seat from a fake clock, so play, pause and scrub are deterministic.
import { createPlayback } from '../../lib/runtime/playback.js';
import { createFlashGuard } from '../../lib/runtime/safety.js';

export const STEP_MS = 10; // Matches the engine's real tick interval.

/**
 * Place sections left to right in payload key order on one shared grid, top-aligned,
 * with no gap (the same layout `fixtures/ripple-small.json` was generated on).
 * Returns grid coordinates: x = column, y = row.
 */
export function layoutSeats(payload) {
  const sections = [], seats = [];
  let x = 0, height = 0;
  for (const [code, section] of Object.entries(payload.sections)) {
    const { rows, cols, cells = {} } = section;
    sections.push({ code, x, y: 0, rows, cols });
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const key = `${row},${col}`;
        seats.push({ id: `${code}:${key}`, section: code, row, col, x: x + col, y: row,
          timeline: cells[key] ?? [] });
      }
    }
    x += cols;
    height = Math.max(height, rows);
  }
  return { sections, seats, width: x, height };
}

/** Clock for createPlayback where elapsed show time is exactly `time`. */
function createFakeClock(startMs) {
  let time = 0, queue = [];
  return {
    wall: () => startMs + time,
    now: () => time,
    schedule(fn) { const id = { fn }; queue.push(id); return id; },
    cancel(id) { queue = queue.filter(entry => entry !== id); },
    set(value) { time = value; },
    get time() { return time; },
    runDue() { const due = queue; queue = []; for (const entry of due) entry.fn(); }
  };
}

/**
 * createSimulator(payload) -> { layout, durationMs, time, playing, play, pause, seek, advance, isOn, onSeats }
 * Each seat gets its own playback and flash guard, as each phone would. The preview never
 * accepts the fan-facing warning for real: it injects an accepted safety session.
 */
export function createSimulator(payload) {
  const layout = layoutSeats(payload);
  const startMs = Date.parse(payload.startUtc);
  const durationMs = Date.parse(payload.endUtc) - startMs;
  if (!Number.isFinite(durationMs) || durationMs <= 0) throw new Error('Payload needs valid startUtc and endUtc.');
  const safety = { accepted: true };
  const on = new Set();
  let clock, players = [], playing = false;

  function seek(time) {
    const target = Math.min(durationMs, Math.max(0, Number(time) || 0));
    for (const player of players) player.stop();
    on.clear();
    // Fresh instances: an engine cannot restart, and a flash guard must not remember the future.
    clock = createFakeClock(startMs);
    clock.set(target);
    players = layout.seats.map(seat => {
      const player = createPlayback({
        startUtc: payload.startUtc, endUtc: payload.endUtc, timeline: seat.timeline,
        safety, flashGuard: createFlashGuard(), clock,
        setTorch: value => { if (value) on.add(seat.id); else on.delete(seat.id); }
      });
      player.start();
      return player;
    });
    if (target >= durationMs) playing = false;
  }

  function advance(ms) {
    if (!playing) return;
    let left = Math.max(0, ms);
    while (left > 0 && playing) {
      const step = Math.min(STEP_MS, left);
      left -= step;
      clock.set(Math.min(durationMs, clock.time + step));
      clock.runDue();
      if (clock.time >= durationMs) playing = false;
    }
  }

  seek(0);
  return {
    layout, durationMs,
    get time() { return clock.time; },
    get playing() { return playing; },
    play() { if (clock.time >= durationMs) seek(0); playing = true; },
    pause() { playing = false; },
    seek, advance,
    isOn: id => on.has(id),
    onSeats: () => [...on].sort()
  };
}

/** Seat ids that are on at `time` ms after the show start (late-join state, as a phone would compute). */
export function seatsOnAt(payload, time) {
  const sim = createSimulator(payload);
  sim.seek(time);
  return sim.onSeats();
}
