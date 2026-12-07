import { seatcode, v1ToV2 } from './payloadV2.js';

/** Accept a v1 or v2 payload; v1 is converted once here so playback only sees explicit events. */
function seatEvents(payload, seat) {
  const v2 = payload?.version === 1 ? v1ToV2(payload) : payload;
  if (v2?.version !== 2 || !v2.seats || typeof v2.seats !== 'object') throw new Error('Payload must be version 1 or 2.');
  const code = typeof seat === 'string' ? seat : seatcode(seat?.section, seat?.row, seat?.col);
  return { startUtc: v2.startUtc, endUtc: v2.endUtc, events: Object.hasOwn(v2.seats, code) ? v2.seats[code] : [] };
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

/** Legacy single-seat v1 timeline: implied alternation starting ON. */
const timelineEvents = timeline => [...timeline].map((time, i) => ({ time, action: i % 2 ? 'off' : 'on' }));

/**
 * Browser/Node ES module. Clock and scheduler are injectable for deterministic tests.
 * Pass `payload` (v1 or v2) with `seat` (seatcode or `{ section, row, col }`), explicit
 * `events`, or a legacy v1 `timeline` array with `startUtc`/`endUtc`.
 */
export function createPlayback({ payload, seat, events, startUtc, endUtc, timeline, clockOffset = () => 0,
  setTorch, onError = () => {}, clock = { wall: () => Date.now(), now: () => performance.now(),
    schedule: fn => setTimeout(fn, 10), cancel: id => clearTimeout(id) } }) {
  if (payload !== undefined) ({ startUtc, endUtc, events } = seatEvents(payload, seat));
  else if (events === undefined) events = timelineEvents(timeline);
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
  function tick() {
    if (!active) return;
    if (elapsed() >= end - start) { stop(); return; }
    drive();
    if (active) timer = clock.schedule(tick);
  }
  function stop() { active = false; clock.cancel(timer); drive(); }
  return {
    start() {
      if (used) throw new Error('Create a new playback instance to restart.');
      const offset = clockOffset();
      if (!Number.isFinite(offset)) throw new Error('Clock offset must be finite.');
      used = true; mono = clock.now(); anchor = clock.wall() + offset; active = true; tick();
    },
    stop
  };
}
