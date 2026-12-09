// Headless fake-phone harness (#140). Runs a show payload across N fake phones on one virtual clock.
// Each phone uses the real runtime: seat from seatcode.js, clock offset from createPlaybackClock and
// getClockOffsetMs (fed a fake HEAD response whose Date header the "server" stamps) or, with `timeSync`, syncClock
// (fed a fake /api/time), createPlayback,
// and createLight over a fake torch that records every ON/OFF at true time. Nothing waits in real time.
// Usage: node scripts/fake-phones.mjs [payload.json] [--no-offset] [skewMs]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createLight } from '../lib/runtime/light.js';
import { createPlayback } from '../lib/runtime/playback.js';
import { createPlaybackClock } from '../lib/runtime/playbackClock.js';
import { getClockOffsetMs, syncClock } from '../lib/runtime/clock.js';
import { getTimeline } from '../lib/runtime/timeline.js';
import { parseSeatcode, seatcodes, tapToSeatcode } from '../lib/runtime/seatcode.js';
import { mulberry32 } from './demo-robustness.mjs';

export const TICK_MS = 10; // createPlayback's real recheck interval.

/**
 * Default seat lookup, matching the phone today: a located phone plays its seat's timeline and a phone
 * with no seat (or no section) gets null and stays dark. #83's fallback replaces this via the `locate`
 * option, e.g. `(payload, phone) => phone.seat ? getTimeline(payload, phone.seat) : <fallback events>`.
 */
export function locateSeat(payload, phone) {
  return phone.seat ? getTimeline(payload, phone.seat) : null;
}

/** Resolve a phone spec's location: `tap: { section, x, y }` through tapToSeatcode, `seat` through parseSeatcode, else unlocated. */
function resolveSeat(payload, spec) {
  if (spec.tap) return { section: spec.tap.section, seat: tapToSeatcode(payload, spec.tap.section, spec.tap.x, spec.tap.y) };
  if (spec.seat) return { section: parseSeatcode(spec.seat).section, seat: spec.seat };
  return { section: spec.section ?? null, seat: null };
}

/**
 * One phone spec per seat (`perSeat` each), tapping the cell center, with seeded clock error:
 * skew uniform in [-skewMs, skewMs], drift in [-driftPpm, driftPpm], one-way Date-header latency in [min, max] ms.
 */
export function classroomPhones(payload, { perSeat = 1, seed = 1, skewMs = 3000, driftPpm = 50, latencyMs = [20, 120] } = {}) {
  const random = mulberry32(seed), between = (low, high) => low + random() * (high - low);
  const phones = [];
  for (const code of seatcodes(payload)) {
    const { section, row, col } = parseSeatcode(code);
    const { rows, cols } = payload.sections[section];
    for (let copy = 0; copy < perSeat; copy++) {
      phones.push({ id: `${code}#${copy}`, tap: { section, x: (col + 0.5) / cols, y: (row + 0.5) / rows },
        skewMs: Math.round(between(-skewMs, skewMs)), driftPpm: between(-driftPpm, driftPpm),
        latencyMs: [Math.round(between(...latencyMs)), Math.round(between(...latencyMs))] });
    }
  }
  return phones;
}

/** Light transitions from raw device commands (the device starts OFF; repeated states are not transitions). */
function transitions(records) {
  let state = false;
  return records.filter(({ on }) => on !== state && ((state = on), true));
}

/**
 * Load every phone (`loadLeadMs` before the show), run the show to the end on a virtual clock, and measure.
 * Phone spec: `{ id, tap | seat | section, skewMs, driftPpm, latencyMs: [up, down] }`.
 * Returns `{ phones, metrics }`. Firing error = true time of a transition minus its scheduled time;
 * `spreadMs` is max minus min firing error over every located phone and event.
 */
export async function runFakePhones(payload, specs, { useTimeOffset = true, loadLeadMs = 30000, locate = locateSeat,
  timeSync = false, jitterMs = null, seed = 1, samples = 8 } = {}) {
  const showStart = Date.parse(payload.startUtc), showEnd = Date.parse(payload.endUtc);
  let trueNow = showStart - loadLeadMs;
  const queue = []; // Every job is due TICK_MS after it was queued and time never goes back, so FIFO is time order.
  const phones = [];
  let commanded = false;
  const loadStart = trueNow;
  for (const [index, spec] of specs.entries()) {
    const { skewMs = 0, driftPpm = 0, latencyMs: [up, down] = [0, 0] } = spec;
    const random = mulberry32(seed * 1009 + index);
    trueNow = loadStart + Math.floor(random() * 1000); // Phones open the page at random points within a second.
    const epoch = trueNow, rate = 1 + driftPpm / 1e6;
    const wall = () => epoch + skewMs + (trueNow - epoch) * rate;
    const mono = () => (trueNow - epoch) * rate;
    // With `jitterMs: [min, max]` every request draws its own one-way delays, so up and down differ per request.
    const delay = fixed => jitterMs ? jitterMs[0] + random() * (jitterMs[1] - jitterMs[0]) : fixed;
    // The server stamps Date (1 s resolution, static host HEAD) or exact epoch ms (/api/time) when the request arrives.
    const fetchImpl = async url => {
      trueNow += delay(up);
      const stamp = trueNow;
      trueNow += delay(down);
      if (String(url).endsWith('/api/time')) return new Response(JSON.stringify({ serverMs: Math.floor(stamp) }));
      return new Response(null, { headers: { Date: new Date(stamp).toUTCString() } });
    };
    const clock = createPlaybackClock({ useTimeOffset, fetchImpl, resyncMs: 0, samples, ...(timeSync && { timeUrl: '/api/time' }),
      sync: options => syncClock({ ...options, wall, mono }),
      readOffset: (url, deps) => getClockOffsetMs(url, { ...deps, now: wall }) });
    await clock.ready;
    trueNow = loadStart; // Phones load concurrently, each within the lead time; the shared clock rewinds for the next one.
    const phone = { id: spec.id, ...resolveSeat(payload, spec), skewMs, offsetMs: clock.clockOffset(), records: [], errors: [] };
    phone.expected = locate(payload, phone);
    phones.push(phone);
    if (!phone.expected) continue; // Unlocated: the phone never starts playback and stays dark.
    const torch = { start: async () => {}, stop: async () => {}, isSupported: () => true,
      set: async on => { commanded = true; phone.records.push({ time: trueNow - showStart, on }); } };
    const light = createLight({ torchDriver: torch, screenDriver: { ...torch, isActive: false } });
    await light.start();
    const player = createPlayback({ startUtc: payload.startUtc, endUtc: payload.endUtc, events: phone.expected,
      clockOffset: clock.clockOffset, setTorch: on => light.set(on), onError: error => phone.errors.push(error),
      clock: { wall, now: mono, schedule: fn => { const job = { at: trueNow + TICK_MS, fn }; queue.push(job); return job; },
        cancel: job => { if (job) job.cancelled = true; } } });
    player.start();
  }
  const limit = showEnd + 60000 + Math.max(0, ...specs.map(spec => -(spec.skewMs ?? 0)));
  while (queue.length) {
    const job = queue.shift();
    if (job.cancelled) continue;
    trueNow = job.at;
    if (trueNow > limit) throw new Error('Playback did not stop after the show end.');
    commanded = false;
    job.fn();
    // A device command resolves through light.set and playback's completion; let those settle at this instant.
    if (commanded) await new Promise(resolve => setImmediate(resolve));
  }
  return { phones, metrics: measure(phones) };
}

function measure(phones) {
  let expectedEvents = 0, firedEvents = 0, incomplete = 0, minOnGapMs = Infinity, errors = 0;
  let low = Infinity, high = -Infinity;
  for (const phone of phones) {
    phone.transitions = transitions(phone.records);
    if (!phone.expected) continue;
    expectedEvents += phone.expected.length;
    firedEvents += phone.transitions.length;
    errors += phone.errors.length;
    const complete = phone.transitions.length === phone.expected.length &&
      phone.transitions.every(({ on }, i) => on === (phone.expected[i].action === 'on'));
    if (!complete) incomplete++;
    phone.transitions.forEach(({ time }, i) => {
      if (!complete) return;
      const error = time - phone.expected[i].time;
      low = Math.min(low, error); high = Math.max(high, error);
    });
    const ons = phone.transitions.filter(({ on }) => on).map(({ time }) => time);
    for (let i = 1; i < ons.length; i++) minOnGapMs = Math.min(minOnGapMs, ons[i] - ons[i - 1]);
  }
  const located = phones.filter(phone => phone.expected).length;
  return { phones: phones.length, located, unlocated: phones.length - located,
    litUnlocated: phones.filter(phone => !phone.expected && phone.transitions.length).length,
    expectedEvents, firedEvents, incomplete, deviceErrors: errors,
    spreadMs: Math.round(high - low), minErrorMs: Math.round(low), maxErrorMs: Math.round(high), minOnGapMs: Math.round(minOnGapMs) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const path = args.find(arg => !arg.startsWith('--') && !/^\d+$/.test(arg)) ?? 'shows/payloads/physics-demo.json';
  const skewMs = Number(args.find(arg => /^\d+$/.test(arg)) ?? 3000);
  const payload = JSON.parse(readFileSync(path, 'utf8'));
  const { metrics } = await runFakePhones(payload, classroomPhones(payload, { perSeat: 2, skewMs }), { useTimeOffset: !args.includes('--no-offset') });
  console.log(JSON.stringify(metrics));
}
