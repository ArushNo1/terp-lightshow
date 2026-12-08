import { parseSeatcode } from "../../../lib/runtime/seatcode.js";

export const ROWS = 5;
export const COLS = 5;
export const STORAGE_KEY = "terp-coordinator-mockup-v1";
export const patterns = [
  {
    id: "row",
    name: "Row sweep",
    description: "One row at a time, across the room.",
    directions: ["Front to back", "Back to front"],
  },
  {
    id: "column",
    name: "Column sweep",
    description: "A sweep from one side to the other.",
    directions: ["Left to right", "Right to left"],
  },
  {
    id: "ripple",
    name: "Ripple",
    description: "An expanding wave from a chosen seat.",
    directions: ["Outward", "Inward"],
  },
  {
    id: "snake",
    name: "Snake",
    description: "A continuous path through every row.",
    directions: ["Forward", "Reverse"],
  },
];
export const uid = () => crypto.randomUUID();
export const utcInput = (ms) => new Date(ms).toISOString().slice(0, 19);
export const parseUtc = (value) => Date.parse(`${value.replace(/Z$/, "")}Z`);
export const shortTime = (value) =>
  new Date(value).toLocaleTimeString("en-GB", {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
export const dateLabel = (value) =>
  new Date(value).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export const patternName = (id) =>
  patterns.find((p) => p.id === id)?.name || "Row sweep";
export const duration = (show) =>
  Math.max(0, (parseUtc(show.end) - parseUtc(show.start)) / 1000);
export const frozen = (show, leadTime, now = Date.now()) =>
  show.state === "published" || parseUtc(show.start) - leadTime * 1000 < now;
export const defaultSettings = {
  pattern: "row",
  output: "torch",
  direction: "Front to back",
  stepMs: 800,
  pulseMs: 350,
  color: "#E21833",
  originRow: 3,
  originCol: 2,
  segment: 3,
};

export function createDraft(now = Date.now(), settings = defaultSettings) {
  return {
    id: uid(),
    name: "",
    ...settings,
    start: utcInput(now + 10 * 60000),
    end: utcInput(now + 11 * 60000),
    state: "draft",
  };
}

export function createDemo(now = Date.now()) {
  const event = {
    id: uid(),
    name: "Terps classroom light show",
    venue: "UMD Toll Physics Building",
    rows: ROWS,
    cols: COLS,
    section: "CLASSROOM",
    leadTime: 15,
    state: "active",
    createdAt: now,
  };
  const make = (name, offset, settings, state = "published") => ({
    ...createDraft(now, { ...defaultSettings, ...settings }),
    name,
    start: utcInput(now + offset * 60000),
    end: utcInput(now + offset * 60000 + 30000),
    state,
    publishedAt: state === "published" ? now : null,
  });
  return {
    event,
    shows: [
      make("Opening sweep", 30, {}),
      make("Maryland ripple", 45, {
        pattern: "ripple",
        direction: "Outward",
        output: "screenColor",
      }),
      make(
        "Closing snake",
        60,
        { pattern: "snake", direction: "Forward" },
        "draft",
      ),
    ],
    coverage: Array.from({ length: ROWS * COLS }, (_, i) => i).filter(
      (i) => ![4, 9, 11, 17, 22, 26, 28, 33, 37, 40, 41].includes(i),
    ),
    activity: [
      {
        id: uid(),
        at: now,
        title: "Maryland ripple published",
        detail: `${ROWS * COLS} seat timelines · screen color`,
      },
      {
        id: uid(),
        at: now - 60000,
        title: "Seat D3 checked in",
        detail: "31 distinct seats checked in",
      },
      {
        id: uid(),
        at: now - 120000,
        title: "Opening sweep published",
        detail: `${ROWS * COLS} seat timelines · flashlight`,
      },
      {
        id: uid(),
        at: now - 180000,
        title: "Event activated",
        detail: "Classroom joins opened",
      },
    ],
    presets: patterns.map((p) => ({
      ...defaultSettings,
      id: uid(),
      name: p.name,
      pattern: p.id,
      direction: p.directions[0],
    })),
  };
}

export function createInitialState(now = Date.now()) {
  return {
    ...createDemo(now),
    shows: [],
    coverage: [],
    coverageByShow: {},
    currentShowId: null,
    activity: [],
  };
}

// Preview cells keyed "row,col" with toggle times, from a v2 payload's seat events.
function cellsFromSeats(seats = {}, sectionId) {
  const cells = {};
  for (const [code, events] of Object.entries(seats)) {
    const { section, row, col } = parseSeatcode(code);
    if (section === sectionId) cells[`${row},${col}`] = events.map((event) => event.time);
  }
  return cells;
}

export function createGameState(game) {
  const state = createInitialState();
  const [section] = game.venue.sections;
  return {
    ...state,
    event: {
      ...state.event,
      name: game.name,
      venue: section.name,
      section: section.id,
      rows: section.rows,
      cols: section.cols,
      startUtc: game.startUtc,
      endUtc: game.endUtc,
    },
    shows: game.shows.map((show) => ({
      ...defaultSettings,
      id: show.showId,
      name: show.showId.replaceAll("-", " "),
      start: show.startUtc.replace(/Z$/, ""),
      end: show.endUtc.replace(/Z$/, ""),
      state: "published",
      cells: cellsFromSeats(show.seats, section.id),
    })),
    currentShowId: game.shows[0]?.showId ?? null,
  };
}

export function getCurrentShow(state, now = Date.now()) {
  const live = state.shows.find(
    (show) =>
      show.state === "published" &&
      parseUtc(show.start) <= now &&
      now < parseUtc(show.end),
  );
  if (live) return live;
  const selected = state.shows.find((show) => show.id === state.currentShowId);
  if (selected) return selected;
  return state.shows.at(-1) || null;
}

export function getShowCoverage(state, show) {
  if (!show) return [];
  return [...new Set(state.coverageByShow?.[show.id] || [])];
}

export function getCheckInShow(state, now = Date.now()) {
  const next = state.shows
    .filter((show) => show.state === "published" && parseUtc(show.end) > now)
    .sort((a, b) => parseUtc(a.start) - parseUtc(b.start))[0];
  if (next) return next;
  const current = getCurrentShow(state, now);
  return current?.state === "draft" ? current : null;
}

export function recordSeatCheckIn(state, showId, index) {
  if (
    state.event.state !== "active" ||
    !state.shows.some((show) => show.id === showId) ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= state.event.rows * state.event.cols
  )
    return state;
  const seats = state.coverageByShow?.[showId] || [];
  if (seats.includes(index)) return state;
  return {
    ...state,
    coverageByShow: { ...state.coverageByShow, [showId]: [...seats, index] },
  };
}

export function readStoredState(serialized) {
  try {
    const value = JSON.parse(serialized);
    const rows = value?.event?.rows ?? ROWS;
    const cols = value?.event?.cols ?? COLS;
    if (
      value?.event?.id &&
      typeof value.event.name === "string" &&
      ["active", "draft"].includes(value.event.state) &&
      [15, 120].includes(value.event.leadTime) &&
      ["shows", "coverage", "activity", "presets"].every((key) =>
        Array.isArray(value[key]),
      ) &&
      value.shows.every(
        (show) =>
          typeof show.name === "string" &&
          patterns.some((p) => p.id === show.pattern) &&
          Number.isFinite(parseUtc(show.start)) &&
          Number.isFinite(parseUtc(show.end)),
      ) &&
      Number.isInteger(rows) &&
      rows > 0 &&
      Number.isInteger(cols) &&
      cols > 0 &&
      value.coverage.every(
        (seat) => Number.isInteger(seat) && seat >= 0 && seat < rows * cols,
      )
    ) {
      if (!value.coverageByShow) {
        // Older counts belonged to the event; they cannot identify a show.
        value.coverageByShow = {};
      }
      if (
        typeof value.coverageByShow !== "object" ||
        Array.isArray(value.coverageByShow) ||
        !Object.values(value.coverageByShow).every(
          (seats) =>
            Array.isArray(seats) &&
            seats.every(
              (seat) =>
                Number.isInteger(seat) && seat >= 0 && seat < rows * cols,
            ),
        )
      )
        return null;
      value.coverageByShow = Object.fromEntries(
        Object.entries(value.coverageByShow).map(([id, seats]) => [
          id,
          [...new Set(seats)],
        ]),
      );
      return { ...value, event: { ...value.event, rows, cols } };
    }
  } catch {
    /* Ignore malformed or old browser data. */
  }
  return null;
}

export function loadState(initialState = createInitialState()) {
  try {
    const value = readStoredState(localStorage.getItem(STORAGE_KEY));
    if (value) return value;
  } catch {
    /* Storage may be unavailable. */
  }
  return initialState;
}

export function validateShow(show, event, shows, now = Date.now(), original) {
  const errors = [];
  const start = parseUtc(show.start);
  const end = parseUtc(show.end);
  if (!show.name.trim()) errors.push("Enter a show name.");
  if (!Number.isFinite(start) || !Number.isFinite(end))
    errors.push("Enter valid UTC start and end times.");
  else {
    if (end <= start) errors.push("End time must be after start time.");
    if (now > start - event.leadTime * 1000)
      errors.push(
        `Publish cutoff passed. Choose a start at least ${event.leadTime} seconds from now.`,
      );
    if (original && frozen(original, event.leadTime, now))
      errors.push(
        "The original draft is locked. Create a new show with a new time.",
      );
    if (
      shows.some(
        (s) =>
          s.id !== show.id &&
          s.state === "published" &&
          start < parseUtc(s.end) &&
          end > parseUtc(s.start),
      )
    )
      errors.push("This time overlaps a published show. Choose another time.");
  }
  if (show.state === "published")
    errors.push(
      "Published shows cannot be edited. Duplicate this show to make changes.",
    );
  if (!patterns.some((p) => p.id === show.pattern))
    errors.push("Choose a pattern.");
  if (!["torch", "screenColor"].includes(show.output))
    errors.push("Choose one output type.");
  if (!Number.isFinite(show.stepMs) || show.stepMs < 1)
    errors.push("Step interval must be a positive number of milliseconds.");
  if (
    !Number.isFinite(show.pulseMs) ||
    show.pulseMs < 1 ||
    show.pulseMs > show.stepMs
  )
    errors.push(
      "Pulse duration must be positive and no longer than the step interval.",
    );
  if (show.output === "screenColor" && !/^#[\da-f]{6}$/i.test(show.color))
    errors.push("Choose a valid screen color.");
  return errors;
}

// A small visual model only. This does not compile or deliver a phone payload.
export function seatLit(show, index, elapsed, { rows = ROWS, cols = COLS } = {}) {
  if (elapsed < 0 || elapsed >= duration(show) * 1000) return false;
  const row = Math.floor(index / cols);
  const col = index % cols;
  if (show.cells) {
    const toggles = show.cells[`${row},${col}`] ?? [];
    return toggles.filter((time) => time <= elapsed).length % 2 === 1;
  }
  let position;
  let length;
  if (show.pattern === "row") {
    length = rows;
    position = show.direction === "Back to front" ? rows - 1 - row : row;
  } else if (show.pattern === "column") {
    length = cols;
    position = show.direction === "Right to left" ? cols - 1 - col : col;
  } else if (show.pattern === "ripple") {
    length = Math.round(Math.hypot(rows - 1, cols - 1)) + 1;
    position = Math.round(
      Math.hypot(row - show.originRow, col - show.originCol),
    );
    if (show.direction === "Inward") position = length - 1 - position;
  } else {
    length = rows * cols;
    position = row * cols + (row % 2 ? cols - 1 - col : col);
    if (show.direction === "Reverse") position = length - 1 - position;
  }
  const step = Math.max(1, show.stepMs || 600);
  const phase =
    elapsed % ((length + (show.pattern === "snake" ? show.segment : 1)) * step);
  const time = phase - position * step;
  return (
    time >= 0 &&
    time <
      (show.pattern === "snake"
        ? step * show.segment
        : Math.min(show.pulseMs, step))
  );
}

export function publishLocally(show, state, now = Date.now(), fail = false) {
  if (show.eventId && show.eventId !== state.event.id)
    return {
      error: "This review belongs to a different event. Open a current draft.",
    };
  const original = state.shows.find((item) => item.id === show.id);
  if (show.eventId && !original)
    return { error: "This draft no longer exists in the current event." };
  if (original?.state === "published")
    return { published: original, alreadyPublished: true };
  if (state.event.state !== "active")
    return { error: "Activate the event before publishing." };
  const errors = validateShow(show, state.event, state.shows, now, original);
  if (errors.length) return { error: errors.join(" ") };
  if (fail)
    return {
      error:
        "Demo publication failed. The show is still a draft; nothing was added to the published schedule. Try again before the cutoff.",
    };
  const published = {
    ...show,
    state: "published",
    publishedAt: now,
    publicationId: uid(),
  };
  return { published };
}
