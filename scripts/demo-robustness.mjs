// Robustness of a compiled show to missing phones. For each segment, find the moment (50 ms scan)
// with the most seats lit in the full room, then count how many of the remaining seats are lit at that
// moment after removing a seeded random fraction of seats. Usage:
//   node scripts/demo-robustness.mjs [payload.json] [fraction] [seed]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Segment boundaries of shows/plans/physics-demo.plan.json (ms from show start); see its storyboard.
export const PHYSICS_DEMO_SEGMENTS = [
  { name: 'Ripples', from: 1500, to: 12700 },
  { name: 'Sweeps', from: 15500, to: 34400 },
  { name: 'Snake', from: 35500, to: 49900 },
  { name: 'Finale', from: 53000, to: 58003 },
];

export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const isLit = (events, time) => {
  let lit = false;
  for (const event of events) {
    if (event.time > time) break;
    lit = event.action === 'on';
  }
  return lit;
};

// Deterministic Fisher-Yates; the first round(fraction * n) seats are the missing ones.
export function missingSeats(codes, fraction, seed) {
  const order = [...codes];
  const random = mulberry32(seed);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return new Set(order.slice(0, Math.round(fraction * order.length)));
}

export function robustness(payload, segments, fraction, seed) {
  const codes = Object.keys(payload.seats);
  const missing = missingSeats(codes, fraction, seed);
  return segments.map(({ name, from, to }) => {
    let peak = from;
    let peakLit = -1;
    for (let time = from; time <= to; time += 50) {
      const lit = codes.filter(code => isLit(payload.seats[code], time)).length;
      if (lit > peakLit) { peakLit = lit; peak = time; }
    }
    const present = codes.filter(code => !missing.has(code));
    const remaining = present.filter(code => isLit(payload.seats[code], peak)).length;
    return { name, peak, full: peakLit, remaining, present: present.length };
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [path = 'shows/payloads/physics-demo.json', fraction = '0.3', seed = '1'] = process.argv.slice(2);
  const payload = JSON.parse(readFileSync(path, 'utf8'));
  for (const row of robustness(payload, PHYSICS_DEMO_SEGMENTS, Number(fraction), Number(seed))) {
    console.log(`${row.name.padEnd(8)} peak ${row.peak} ms: ${row.full}/${Object.keys(payload.seats).length} lit in full room, ${row.remaining}/${row.present} of the remaining seats lit`);
  }
}
