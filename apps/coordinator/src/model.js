// Pure coordinator helpers: show drafts, plans, in-browser compile and preview state. No React,
// no network, so test/coordinator-model.test.mjs runs them in Node. Server state comes from the
// Coordinator API (api.js); see docs/DESIGN.md "Coordinator API".
import { buildPayload } from "../../../lib/compiler/compile.mjs";
import { seatcode } from "../../../lib/runtime/seatcode.js";
import { blankFrame, sharedGrid } from "./frames-model.js";
import defaults from "../../../shows/presets.json" with { type: "json" };

export const patterns = [
  { id: "rowByRow", name: "Row sweep", description: "One row at a time, front to back or back to front." },
  { id: "colByCol", name: "Column sweep", description: "One column at a time, across the room." },
  { id: "ripple", name: "Ripple", description: "A ring of light growing out from one seat." },
  { id: "snake", name: "Snake", description: "A band of lit seats weaving through the rows." },
  { id: "strobe", name: "Strobe", description: "Every seat flashes together. Good for testing one phone." },
  { id: "morse", name: "Morse code", description: "Every seat blinks a message in Morse code." },
  { id: "frames", name: "Custom frames", description: "A painted flipbook: each frame lights the seats you drew." },
];
export const patternName = (id) => patterns.find((p) => p.id === id)?.name ?? id;

// Editable fields per pattern, in the order the step editor shows them. `type: "text"` fields are
// stored as strings. `scale` converts between the plan value and the value shown: times are integer
// ms in the plan and seconds here (0.001), ripple speed is cells per ms in the plan, cells per
// second here. `min` is in plan units.
export const stepFields = {
  rowByRow: [
    { key: "direction", label: "Direction", choices: [["down", "Back to front"], ["up", "Front to back"]] },
    { key: "stepMs", label: "Time between rows (s)", min: 1, scale: 0.001, step: 0.1 },
    { key: "onMs", label: "Each row lit for (s)", min: 1, scale: 0.001, step: 0.1 },
  ],
  colByCol: [
    { key: "direction", label: "Direction", choices: [["right", "Left to right"], ["left", "Right to left"]] },
    { key: "stepMs", label: "Time between columns (s)", min: 1, scale: 0.001, step: 0.1 },
    { key: "onMs", label: "Each column lit for (s)", min: 1, scale: 0.001, step: 0.1 },
  ],
  ripple: [
    { key: "originSection", label: "Origin section", choices: "sections" },
    { key: "originRow", label: "Origin row", choices: "rows" },
    { key: "originCol", label: "Origin column", choices: "cols" },
    { key: "speed", label: "Speed (seats per second)", min: 0.001, step: "any", scale: 1000 },
    { key: "ringWidth", label: "Ring width (seats)", min: 0.1, step: "any" },
    { key: "durationMs", label: "Duration (s)", min: 1, scale: 0.001, step: 0.1 },
  ],
  snake: [
    { key: "length", label: "Band length (seats)", min: 1 },
    { key: "stepMs", label: "Time per move (s)", min: 1, scale: 0.001, step: 0.1 },
    { key: "durationMs", label: "Duration (s)", min: 1, scale: 0.001, step: 0.1 },
    { key: "path", label: "Path", choices: [["serpentine", "Back and forth"], ["row-major", "Row by row"]] },
    { key: "loops", label: "Loops", min: 1 },
  ],
  strobe: [
    { key: "periodMs", label: "Time between flashes (s)", min: 334, scale: 0.001, step: "any" },
    { key: "onMs", label: "Each flash lit for (s)", min: 1, scale: 0.001, step: 0.1 },
    { key: "durationMs", label: "Duration (s)", min: 1, scale: 0.001, step: 0.1 },
  ],
  morse: [
    { key: "text", label: "Message", type: "text" },
    { key: "unitMs", label: "Dot length (s)", min: 167, scale: 0.001, step: "any" },
    { key: "loops", label: "Loops", min: 1 },
  ],
  frames: [
    { key: "frameMs", label: "Frame length (s)", min: 1, scale: 0.001, step: "any" },
    { key: "loops", label: "Loops", min: 1 },
  ],
};

/** Whole-ms plan value to the seconds shown in the editor, without float noise (1100 -> 1.1). */
export const msToSec = (ms) => +(ms / 1000).toFixed(3);
/** Seconds typed in the editor to whole ms (0.334 -> 334). */
export const secToMs = (sec) => Math.round(+sec * 1000 + 1e-9);

/** Plan value of a step field as the number its input shows. */
export const fieldToInput = ({ scale = 1 }, value) => +(value * scale).toFixed(4);
/** The `min` attribute of a field's input (plan-unit minimum converted for time fields; other scales keep it as is). */
export const fieldMinInput = (field) => (field.min === undefined ? undefined : field.scale < 1 ? fieldToInput(field, field.min) : field.min);
/** Number typed in a step field's input back to the plan value (integer unless step is "any"). */
export function inputToField({ scale = 1, step = 1 }, input) {
  const value = scale === 0.001 ? secToMs(input) : +input / scale;
  return step === "any" && scale !== 0.001 ? value : Math.round(value);
}

/** A new step of `pattern` with the default preset's parameters (shows/presets.json). */
export function defaultStep(pattern, offsetMs = 0, sections = {}, layout) {
  if (pattern === "frames") {
    const grid = sharedGrid({ sections: Object.keys(sections).length ? sections : { P: { rows: 5, cols: 5 } }, layout });
    return { pattern, offsetMs, params: { frameMs: 500, loops: 1, frames: [blankFrame(grid)] } };
  }
  const preset = defaults.presets.find((p) => p.steps[0].pattern === pattern);
  const step = structuredClone(preset.steps[0]);
  if (pattern === "ripple") {
    // Centre of the first section, so a default ripple fits any session grid.
    const [code, grid] = Object.entries(sections)[0] ?? ["P", { rows: 5, cols: 5 }];
    Object.assign(step.params, {
      originSection: code,
      originRow: Math.floor((grid.rows - 1) / 2),
      originCol: Math.floor((grid.cols - 1) / 2),
    });
  }
  return { ...step, offsetMs };
}

// Times: the editor uses datetime-local inputs in the browser's zone ("YYYY-MM-DDTHH:MM:SS"); the API uses UTC RFC 3339.
const pad = (n, width = 2) => String(n).padStart(width, "0");
export const localInput = (ms) => {
  const d = new Date(ms);
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
/** Local wall time from an input value as epoch ms; NaN when empty or invalid. */
export const parseLocal = (value) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(value ?? ""));
  if (!m) return NaN;
  const [y, mo, d, h, mi, sec] = m.slice(1).map((v) => Number(v ?? 0));
  const date = new Date(y, mo - 1, d, h, mi, sec);
  date.setFullYear(y); // years 0-99 would otherwise map to 19xx
  return date.getTime();
};
export const toApiUtc = (value) => new Date(parseLocal(value)).toISOString();
export const fromApiUtc = (value) => localInput(Date.parse(value));
/** Time of day in the browser zone; `zone` appends the abbreviation (for example "7:42:10 PM EST"). */
export const shortTime = (value, zone = true) =>
  new Date(value).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    ...(zone ? { timeZoneName: "short" } : {}),
  });
export const dateLabel = (value) =>
  new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
/** The browser zone abbreviation at `ms` (for example "EST"). */
export const zoneName = (ms = Date.now()) =>
  new Intl.DateTimeFormat("en-US", { timeZoneName: "short" }).formatToParts(new Date(ms)).find((p) => p.type === "timeZoneName")?.value ?? "";
/** UTC date and time, only for the publish review cross-check. */
export const utcLabel = (value) => `${new Date(value).toISOString().slice(0, 19).replace("T", " ")} UTC`;

const OFFSET_UNITS = { h: 3600000, m: 60000, s: 1000 };
/** Offset text to ms: "90s", "5m", "1h30m", "1h 5m 10s"; a bare number is minutes. Null for empty, zero or junk. */
export function parseOffset(text) {
  const t = String(text ?? "").trim().toLowerCase();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t) > 0 ? Math.round(Number(t) * 60000) : null;
  if (!/^(\d+\s*[hms]\s*)+$/.test(t)) return null;
  let ms = 0;
  const seen = new Set();
  for (const [, n, unit] of t.matchAll(/(\d+)\s*([hms])/g)) {
    if (seen.has(unit)) return null;
    seen.add(unit);
    ms += Number(n) * OFFSET_UNITS[unit];
  }
  return ms > 0 ? ms : null;
}

/** Margin on top of the lead time so a pick stays valid for the few seconds it takes to publish. */
export const PICK_MARGIN_MS = 5000;
const AFTER_GAP_MS = 5000;
const PICK_MINUTES = [1, 2, 3, 5, 10, 30];
/**
 * Start quick picks: `{ label, ms, disabled, reason }`. The four shortest offsets that clear the
 * cutoff (+1/+2/+3/+5m at a 15 s lead, +3/+5/+10/+30m at 120 s), then "After last show" when another
 * show has yet to end, disabled if it falls inside the cutoff.
 */
export function startPicks(now, session, shows, draftId) {
  const lead = session.leadTimeS * 1000 + PICK_MARGIN_MS;
  const pick = (label, ms) => {
    const disabled = ms < now + lead;
    return { label, ms, disabled, reason: disabled ? `Inside the ${session.leadTimeS} s publish cutoff` : "" };
  };
  const minutes = PICK_MINUTES.filter((m) => m * 60000 >= lead).slice(0, 4);
  const picks = minutes.map((m) => pick(`+${m}m`, Math.ceil((now + m * 60000) / 1000) * 1000));
  // Only shows still to come: once every other show has ended, there is no "after" to offer.
  const ends = shows.filter((s) => s.id !== draftId).map((s) => Date.parse(s.endUtc)).filter((t) => t > now);
  if (ends.length) picks.push(pick("After last show", Math.ceil(Math.max(...ends) / 1000) * 1000 + AFTER_GAP_MS));
  return picks;
}

/** Editor draft from an API show (or a new one starting in ten minutes). */
export function toDraft(show, now = Date.now(), steps = [defaultStep("rowByRow")]) {
  if (show) return { ...show, start: fromApiUtc(show.startUtc), end: fromApiUtc(show.endUtc) };
  return { id: null, name: "", start: localInput(now + 10 * 60000), end: localInput(now + 10 * 60000 + 30000), steps, state: "draft" };
}

/** API body for creating or updating a draft. */
export const toShowBody = (draft) => ({
  name: draft.name.trim(),
  startUtc: toApiUtc(draft.start),
  endUtc: toApiUtc(draft.end),
  steps: draft.steps,
});

export const durationMs = (draft) => Math.max(0, parseLocal(draft.end) - parseLocal(draft.start));

/** Published, or past the cutoff (startUtc - leadTimeS): no more edits. Deleting a draft is never frozen. */
export function frozen(draft, session, now = Date.now()) {
  return draft.state === "published" || now > parseLocal(draft.start) - session.leadTimeS * 1000;
}

// Long enough for any step offset to compile; only used to measure the content length.
const PROVISIONAL_MS = 24 * 3600 * 1000;

/** Content length in ms: the last OFF across all seats of all steps, or null if the steps do not compile. */
export function contentLengthMs(steps, session, start) {
  const begin = parseLocal(start);
  if (!Number.isFinite(begin)) return null;
  const probe = { id: null, start, end: localInput(begin + PROVISIONAL_MS), steps };
  const { payload } = compile(probe, session);
  if (!payload) return null;
  let last = 0;
  for (const events of Object.values(payload.seats)) for (const e of events) last = Math.max(last, e.time);
  return last;
}

/** End time input value: start + last OFF + 1 s, rounded up to a whole second. Null if steps do not compile. */
export function deriveEnd(steps, session, start) {
  const last = contentLengthMs(steps, session, start);
  return last === null ? null : localInput(parseLocal(start) + Math.ceil((last + 1000) / 1000) * 1000);
}

/** The draft with `end` derived from its start and steps; unchanged if they do not compile. */
export function withEnd(draft, session) {
  const end = deriveEnd(draft.steps, session, draft.start);
  return end === null ? draft : { ...draft, end };
}

/** Problems the API would reject, checked before calling it. Compile errors come from `compile`.
 *  `requireName: false` skips the empty-name check (a new show should not nag before the first save). */
export function validateDraft(draft, session, shows, now = Date.now(), { requireName = true } = {}) {
  const errors = [];
  const start = parseLocal(draft.start);
  const end = parseLocal(draft.end);
  if (requireName && !draft.name.trim()) errors.push("Enter a show name.");
  if (!Number.isFinite(start) || !Number.isFinite(end)) errors.push("Enter valid start and end times.");
  else {
    if (end <= start) errors.push("End time must be after start time.");
    if (now > start - session.leadTimeS * 1000)
      errors.push(`The cutoff has passed. Choose a start at least ${session.leadTimeS} seconds from now.`);
    const clash = shows.find(
      (s) => s.id !== draft.id && s.state === "published" && start < Date.parse(s.endUtc) && end > Date.parse(s.startUtc),
    );
    if (clash) errors.push(`This time overlaps the published show "${clash.name}".`);
  }
  if (!draft.steps.length) errors.push("Add at least one pattern step.");
  draft.steps.forEach((step, index) => {
    if (Number.isFinite(end - start) && step.offsetMs >= end - start)
      errors.push(`Step ${index + 1} starts after the show ends.`);
  });
  return errors;
}

/** The compiler's plan for a draft in a session: the same plan the API builds on publish. */
export function buildPlan(draft, session) {
  return {
    showId: draft.id || "draft",
    startUtc: toApiUtc(draft.start),
    endUtc: toApiUtc(draft.end),
    layout: session.layout,
    steps: draft.steps,
  };
}

/** Compile in the browser with the shared compiler. Returns `{ payload }` or `{ error }`. */
export function compile(draft, session) {
  try {
    return { payload: buildPayload(buildPlan(draft, session), { sections: session.sections }) };
  } catch (error) {
    return { error: error.message };
  }
}

/** Whether a seat is ON at `elapsed` ms into the show, from its compiled events. */
export function litAt(payload, section, row, col, elapsed) {
  let lit = false;
  for (const { time, action } of payload?.seats?.[seatcode(section, row, col)] ?? []) {
    if (time > elapsed) break;
    lit = action === "on";
  }
  return lit;
}

/** Join URL for the session QR. The fan app is /app/mockup/ on the deployed site. */
export function joinUrl(sessionId, location, dev = false) {
  const base = dev ? `${location.protocol}//${location.hostname}:5174/` : new URL("/app/mockup/", location.origin).href;
  const url = new URL(base);
  url.searchParams.set("session", sessionId);
  return url.href;
}

const spanCache = new WeakMap();
const SPAN_START = "2026-01-01T00:00:00";

/** How long one step lasts: its last OFF minus its offset, compiled on its own. 0 if it does not compile or has no events. Memoized per step object. */
export function stepSpanMs(step, session) {
  let bySession = spanCache.get(session);
  if (!bySession) spanCache.set(session, (bySession = new WeakMap()));
  if (bySession.has(step)) return bySession.get(step);
  const last = contentLengthMs([step], session, SPAN_START);
  const span = last === null ? 0 : Math.max(0, last - step.offsetMs);
  bySession.set(step, span);
  return span;
}

const TICK_STEPS_S = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
/** Ruler ticks for a show of `totalMs`: `{ ms, label }` from 0, spaced so there are at most ~12. */
export function timelineTicks(totalMs) {
  const stepS = TICK_STEPS_S.find((s) => totalMs / 1000 / s <= 12) ?? 1800;
  const label = (s) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
  const ticks = [];
  for (let s = 0; s * 1000 <= totalMs; s += stepS) ticks.push({ ms: s * 1000, label: label(s) });
  return ticks;
}

/** The draft with only step `index` (same timing), for previewing one step alone. The whole draft if the index is invalid. */
export const soloDraft = (draft, index) =>
  index === null || !draft.steps[index] ? draft : { ...draft, steps: [draft.steps[index]] };
