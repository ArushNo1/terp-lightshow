import { getTimeline } from './timeline.js';

function seatEvents(payload, seat) {
  return { startUtc: payload?.startUtc, endUtc: payload?.endUtc, events: getTimeline(payload, seat) };
}

/**
 * Validate one seat's explicit `{ time, action }` events: nonnegative integer times, strictly
 * increasing and before `durationMs`; actions alternate starting with `on` and end `off`.
 */
export function checkEvents(events, durationMs) {
  if (!Array.isArray(events)) throw new Error('Timeline must be an array of events.');
  const copy = events.map(event => Object.freeze({ time: event?.time, action: event?.action }));
  if (copy.length % 2 || copy.some(({ time, action }, i) => !Number.isInteger(time) || time < 0 ||
      time >= durationMs || (i > 0 && time <= copy[i - 1].time) || action !== (i % 2 ? 'off' : 'on')))
    throw new Error('Timeline must increase, alternate ON/OFF from ON, end OFF, and fit the show duration.');
  return Object.freeze(copy);
}

/**
 * Browser/Node ES module. Clock and scheduler are injectable for deterministic tests.
 * Pass `payload` (v2) with `seat` (seatcode or `{ section, row, col }`), or explicit
 * `events` with `startUtc`/`endUtc`.
 */
export function createPlayback({ payload, seat, events, startUtc, endUtc, clockOffset = () => 0,
  setTorch, onError = () => {}, clock = { wall: () => Date.now(), now: () => performance.now(),
    schedule: fn => setTimeout(fn, 10), cancel: id => clearTimeout(id) } }) {
  if (payload !== undefined) ({ startUtc, endUtc, events } = seatEvents(payload, seat));
  const start = Date.parse(startUtc), end = Date.parse(endUtc);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || typeof setTorch !== 'function')
    throw new Error('Valid startUtc, endUtc and setTorch are required.');
  const schedule = checkEvents(events, end - start);
  let active = false, used = false, timer, pending = false, applied;
  let anchor, mono, failed = false;
  const elapsed = () => anchor + clock.now() - mono - start;
  function desired() {
    const time = elapsed();
    if (!active || time < 0 || time >= end - start) return false;
    let low = 0, high = schedule.length;
    while (low < high) { const mid = (low + high) >>> 1; if (schedule[mid].time <= time) low = mid + 1; else high = mid; }
    return low > 0 && schedule[low - 1].action === 'on';
  }
  // One request in flight. After completion recompute, so stale ONs cannot follow final OFF.
  function drive() {
    if (pending || failed) return;
    const target = desired();
    if (target === applied) return;
    pending = true;
    let result, asynchronous;
    try { result = setTorch(target); asynchronous = result && typeof result.then === 'function'; }
    catch (error) { fail(error); return; }
    if (asynchronous) {
      Promise.resolve(result).then(() => complete(target), fail);
    } else complete(target);
  }
  function complete(target) {
    pending = false; applied = target;
    drive();
  }
  function fail(error) {
    pending = false; active = false; failed = true; clock.cancel(timer);
    // Attempt one final OFF; never retry an endlessly failing device.
    try { Promise.resolve(setTorch(false)).catch(onError); } catch (offError) { onError(offError); }
    onError(error);
  }
  // Until the show starts, re-read the wall clock and offset every tick, so a resync or a monotonic
  // clock that paused or drifted while waiting is picked up. From the first show millisecond the anchor
  // is frozen, so nothing jumps mid-show.
  function reanchor() {
    const offset = clockOffset();
    if (!Number.isFinite(offset)) return false;
    mono = clock.now(); anchor = clock.wall() + offset;
    return true;
  }
  function tick() {
    if (!active) return;
    if (elapsed() < 0) reanchor(); // a non-finite offset mid-wait keeps the previous anchor
    if (elapsed() >= end - start) { stop(); return; }
    drive();
    if (active) timer = clock.schedule(tick);
  }
  function stop() { active = false; clock.cancel(timer); drive(); }
  return {
    start() {
      if (used) throw new Error('Create a new playback instance to restart.');
      if (!reanchor()) throw new Error('Clock offset must be finite.');
      used = true; active = true; tick();
    },
    stop
  };
}
