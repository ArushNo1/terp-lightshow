// Show compiler with no Node imports: plan + venue -> validated payload v2. The CLI
// (build-show.mjs), the coordinator bundle and the compile service (compiler/) all call it.
import { colByCol } from '../patterns/colByCol.js';
import { frames } from '../patterns/frames.js';
import { morse } from '../patterns/morse.js';
import { ripple } from '../patterns/ripple.js';
import { rowByRow } from '../patterns/rowByRow.js';
import { snake } from '../patterns/snake.js';
import { strobe } from '../patterns/strobe.js';
import { seatcode, seatcodes } from '../runtime/seatcode.js';
import { MIN_ON_GAP_MS, validatePayload } from './check-payload.mjs';
import { validatePlan } from './check-plan.mjs';

const patterns = { ripple, rowByRow, colByCol, snake, strobe, morse, frames };

// Merge a seat's [on, off] pulses into one valid timeline and emit explicit v2 events.
// Overlapping or touching pulses OR together (union of ON intervals), however far apart their ON
// times are. A pulse that would turn ON less than MIN_ON_GAP_MS after the previous ON is also
// coalesced into it (the gap is bridged), so the result alternates by construction and never
// violates the flash rule.
export function mergePulses(pulses) {
  const sorted = pulses.map(([on, off]) => [on, off]).sort((first, second) => first[0] - second[0]);
  const merged = [];
  for (const [on, off] of sorted) {
    const last = merged.at(-1);
    if (last && (on <= last[1] || on - last[0] < MIN_ON_GAP_MS)) {
      last[1] = Math.max(last[1], off);
    } else {
      merged.push([on, off]);
    }
  }
  return merged.flatMap(([on, off]) => [{ time: on, action: 'on' }, { time: off, action: 'off' }]);
}

// Gap filling for phones without a usable seat (#83): nearest-cell. Returns a copy of the
// nonempty timeline of the cell nearest (centerRow, centerCol), ties broken by `cells` order
// (row-major), or undefined when no cell has events. Rejected alternative (a section-wide union
// of every cell's pulses): see "Show payload" in docs/DESIGN.md.
function nearestTimeline(seats, cells, centerRow, centerCol) {
  let best;
  for (const { code, row, col } of cells) {
    if (!seats[code]?.length) continue;
    const distance = Math.hypot(row - centerRow, col - centerCol);
    if (!best || distance < best.distance) best = { distance, events: seats[code] };
  }
  return best && structuredClone(best.events);
}

// Each section's fallback is its timeline nearest the section centre. The global default is the
// timeline nearest the centre of the shared layout grid or, without a layout (sections then have
// no shared geometry), a copy of the first section fallback.
function addFallbacks(payload, layout) {
  const cells = [];
  for (const [section, grid] of Object.entries(payload.sections)) {
    const sectionCells = [];
    for (let row = 0; row < grid.rows; row += 1) {
      for (let col = 0; col < grid.cols; col += 1) sectionCells.push({ code: seatcode(section, row, col), row, col });
    }
    const fallback = nearestTimeline(payload.seats, sectionCells, (grid.rows - 1) / 2, (grid.cols - 1) / 2);
    if (fallback) grid.fallback = fallback;
    if (layout) {
      const offset = layout[section];
      for (const cell of sectionCells) cells.push({ ...cell, row: offset.row + cell.row, col: offset.col + cell.col });
    }
  }

  let fallback;
  if (layout) {
    const center = values => (Math.min(...values) + Math.max(...values)) / 2;
    fallback = nearestTimeline(payload.seats, cells, center(cells.map(({ row }) => row)), center(cells.map(({ col }) => col)));
  } else {
    const first = Object.values(payload.sections).find(grid => grid.fallback);
    fallback = first && structuredClone(first.fallback);
  }
  if (fallback) payload.fallback = fallback;
}

export function buildPayload(plan, venue) {
  validatePlan(plan);
  const { showId, startUtc, endUtc, layout, steps } = plan;

  // A layout declares the participating sections; the others are excluded from the show.
  const participating = layout ? Object.keys(layout) : Object.keys(venue.sections);
  for (const code of participating) {
    if (!Object.hasOwn(venue.sections, code)) throw new Error(`layout names unknown section ${JSON.stringify(code)}`);
  }
  const sections = Object.fromEntries(participating.map(code => {
    const { rows, cols } = venue.sections[code];
    return [code, { rows, cols }];
  }));
  const planVenue = {
    ...venue,
    sections: Object.fromEntries(participating.map(code => [code, venue.sections[code]])),
    layout,
  };

  const pulsesBySeat = {};

  for (const [index, step] of steps.entries()) {
    try {
      const generated = patterns[step.pattern]({ ...step.params, venue: planVenue, startMs: step.offsetMs });
      for (const [code, events] of Object.entries(generated)) {
        const pulses = (pulsesBySeat[code] ??= []);
        for (let i = 0; i < events.length; i += 2) pulses.push([events[i].time, events[i + 1].time]);
      }
    } catch (error) {
      throw new Error(`step ${index + 1}: ${error.message}`, { cause: error });
    }
  }

  // Every emitted seatcode must be one the phone can reach by tapping a participating section.
  const known = new Set(seatcodes({ sections }));
  const seats = {};
  for (const code of Object.keys(pulsesBySeat)) {
    if (!known.has(code)) throw new Error(`pattern produced seat ${JSON.stringify(code)} outside the participating sections`);
    seats[code] = mergePulses(pulsesBySeat[code]);
  }

  const payload = { version: 2, showId, startUtc, endUtc, sections, seats };
  addFallbacks(payload, layout);
  validatePayload(payload);
  return payload;
}
