import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createDemo,
  createGameState,
  createDraft,
  validateShow,
  publishLocally,
  utcInput,
  frozen,
  seatLit,
  defaultSettings,
  readStoredState,
  createInitialState,
  getCurrentShow,
  getShowCoverage,
  recordSeatCheckIn,
  getCheckInShow,
} from "../apps/coordinator/src/model.js";

import { validatePayload } from "../lib/compiler/validate-payload.mjs";

const now = Date.parse("2026-12-09T17:00:00Z");
const draft = () => ({ ...createDraft(now), name: "Test show" });

test("coordinator publish allows the exact cutoff, rejects one millisecond after it", () => {
  for (const leadTime of [15, 120]) {
    const state = createDemo(now);
    state.event.leadTime = leadTime;
    const show = {
      ...draft(),
      start: utcInput(now + leadTime * 1000),
      end: utcInput(now + 180000),
    };
    assert.equal(publishLocally(show, state, now).published.state, "published");
    assert.match(publishLocally(show, state, now + 1).error, /cutoff/);
  }
});

test("published shows cannot change; moving a locked draft start cannot unlock it", () => {
  const state = createDemo(now);
  const original = { ...draft(), start: utcInput(now + 10000) };
  assert.equal(frozen(original, 15, now), true);
  assert.match(
    validateShow(draft(), state.event, [], now, original).join(" "),
    /original draft is locked/,
  );
  assert.match(
    validateShow(state.shows[0], state.event, state.shows, now).join(" "),
    /Published shows cannot be edited/,
  );
});

test("published time overlaps are rejected while adjacent shows are allowed", () => {
  const state = createDemo(now);
  const existing = state.shows[0];
  const overlap = { ...draft(), start: existing.start, end: existing.end };
  assert.match(publishLocally(overlap, state, now).error, /overlaps/);
  const adjacent = {
    ...draft(),
    start: existing.end,
    end: utcInput(Date.parse(`${existing.end}Z`) + 30000),
  };
  assert.ok(publishLocally(adjacent, state, now).published);
});

test("failed publication leaves the input state and schedule unchanged", () => {
  const state = createDemo(now);
  const before = structuredClone(state);
  const show = draft();
  assert.match(publishLocally(show, state, now, true).error, /still a draft/);
  assert.deepEqual(state, before);
  assert.equal(show.state, "draft");
});

test("inactive events and invalid timing block publication", () => {
  const state = createDemo(now);
  const show = draft();
  state.event.state = "draft";
  assert.match(publishLocally(show, state, now).error, /Activate/);
  state.event.state = "active";
  assert.match(
    publishLocally({ ...show, stepMs: 0 }, state, now).error,
    /Step interval/,
  );
  assert.match(
    publishLocally({ ...show, pulseMs: show.stepMs + 1 }, state, now).error,
    /Pulse duration/,
  );
  assert.ok(
    publishLocally({ ...show, stepMs: 100, pulseMs: 50 }, state, now).published,
  );
  assert.ok(
    publishLocally({ ...show, output: "screenColor", pulseMs: 200 }, state, now)
      .published,
  );
});

test("invalid bounds and empty names block publication", () => {
  const state = createDemo(now);
  assert.match(
    publishLocally({ ...draft(), name: " " }, state, now).error,
    /show name/,
  );
  assert.match(
    publishLocally({ ...draft(), end: "invalid" }, state, now).error,
    /valid UTC/,
  );
  const show = draft();
  assert.match(
    publishLocally({ ...show, end: show.start }, state, now).error,
    /after start/,
  );
});

test("published settings are snapshots, independent of subsequent preset edits", () => {
  const state = createDemo(now);
  const preset = state.presets[0];
  const show = {
    ...draft(),
    ...Object.fromEntries(
      Object.keys(defaultSettings).map((key) => [key, preset[key]]),
    ),
  };
  const published = publishLocally(show, state, now).published;
  preset.stepMs = 5000;
  show.stepMs = 9000;
  assert.equal(published.stepMs, 800);
});

test("preview sweeps light seats in the configured direction", () => {
  const show = draft();
  assert.equal(seatLit(show, 0, 100), true);
  assert.equal(seatLit(show, 5, 100), false);
  assert.equal(seatLit(show, 5, 900), true);
  assert.equal(seatLit({ ...show, direction: "Back to front" }, 20, 100), true);
  assert.equal(
    seatLit({ ...show, pattern: "column", direction: "Right to left" }, 4, 100),
    true,
  );
});

test("snake preview maintains the selected segment and every preview ends dark", () => {
  const show = {
    ...draft(),
    pattern: "snake",
    direction: "Forward",
    segment: 3,
  };
  const lit = (elapsed) =>
    Array.from({ length: 42 }, (_, index) => index).filter((index) =>
      seatLit(show, index, elapsed),
    );
  assert.deepEqual(lit(1600), [0, 1, 2]);
  assert.deepEqual(lit(2400), [1, 2, 3]);
  assert.deepEqual(lit(60000), []);
  for (const pattern of ["row", "column", "ripple", "snake"]) {
    assert.equal(
      Array.from({ length: 42 }, (_, i) =>
        seatLit({ ...show, pattern }, i, 60000),
      ).some(Boolean),
      false,
    );
  }
});

test("browser synchronization accepts intact snapshots and rejects malformed state", () => {
  const state = createDemo(now);
  assert.deepEqual(readStoredState(JSON.stringify(state)), {
    ...state,
    coverageByShow: {},
  });
  assert.equal(readStoredState("{bad json"), null);
  assert.equal(
    readStoredState(
      JSON.stringify({ ...state, shows: [{ ...draft(), pattern: "unknown" }] }),
    ),
    null,
  );
  assert.equal(
    readStoredState(JSON.stringify({ ...state, coverage: [-1, 42] })),
    null,
  );
});

test("a fresh event has presets but no show or seat check-ins", () => {
  const state = createInitialState(now);
  assert.equal(getCurrentShow(state, now), null);
  assert.equal(state.presets.length, 4);
  assert.deepEqual(state.coverageByShow, {});
  assert.deepEqual(state.shows, []);
});

test("current show follows the saved selection and a running published show takes precedence", () => {
  const state = createDemo(now);
  state.currentShowId = state.shows[2].id;
  assert.equal(getCurrentShow(state, now).id, state.shows[2].id);
  assert.equal(getCurrentShow(state, now + 30 * 60000).id, state.shows[0].id);
  assert.equal(
    getCurrentShow(state, now + 30 * 60000 + 30000).id,
    state.shows[2].id,
  );
  state.currentShowId = "missing";
  assert.equal(getCurrentShow(state, now).id, state.shows[2].id);
});

test("check-ins stay distinct within a show and never carry into another show", () => {
  let state = createDemo(now);
  const first = state.shows[0];
  const second = state.shows[1];
  state = recordSeatCheckIn(state, first.id, 5);
  assert.deepEqual(getShowCoverage(state, first), [5]);
  assert.deepEqual(getShowCoverage(state, second), []);
  assert.equal(recordSeatCheckIn(state, first.id, 5), state);
  state = recordSeatCheckIn(state, second.id, 5);
  assert.deepEqual(getShowCoverage(state, second), [5]);
  assert.deepEqual(getShowCoverage(state, first), [5]);
});

test("participants join the named upcoming publication or draft, never an ended show", () => {
  const state = createDemo(now);
  state.currentShowId = state.shows[2].id;
  assert.equal(getCheckInShow(state, now).id, state.shows[0].id);
  state.shows = [state.shows[0]];
  assert.equal(getCheckInShow(state, now + 30 * 60000).id, state.shows[0].id);
  assert.equal(getCheckInShow(state, now + 30 * 60000 + 30000), null);
  const fresh = createInitialState(now);
  assert.equal(getCheckInShow(fresh, now), null);
  fresh.shows.push(draft());
  fresh.currentShowId = fresh.shows[0].id;
  assert.equal(getCheckInShow(fresh, now).id, fresh.shows[0].id);
});

test("missing shows, inactive events, and invalid seats cannot record check-ins", () => {
  const state = createInitialState(now);
  assert.equal(recordSeatCheckIn(state, "missing", 0), state);
  state.shows.push(draft());
  for (const seat of [-1, 42, 0.5])
    assert.equal(recordSeatCheckIn(state, state.shows[0].id, seat), state);
  state.event.state = "draft";
  assert.equal(recordSeatCheckIn(state, state.shows[0].id, 0), state);
});

test("stored legacy event counts are not attributed to the current show", () => {
  const state = createDemo(now);
  const migrated = readStoredState(JSON.stringify(state));
  assert.deepEqual(
    getShowCoverage(migrated, getCurrentShow(migrated, now)),
    [],
  );
  assert.deepEqual(migrated.coverage, state.coverage);
  const first = state.shows[0];
  const restored = readStoredState(
    JSON.stringify({ ...state, coverageByShow: { [first.id]: [1, 1, 2] } }),
  );
  assert.deepEqual(getShowCoverage(restored, first), [1, 2]);
  assert.equal(
    readStoredState(
      JSON.stringify({ ...state, coverageByShow: { [first.id]: [42] } }),
    ),
    null,
  );
});

test("a stale review returns the original publication without replacing settings", () => {
  const state = createDemo(now);
  const canonical = state.shows[0];
  const staleReview = {
    ...canonical,
    name: "Changed in another tab",
    state: "draft",
    stepMs: 5000,
  };
  const result = publishLocally(staleReview, state, now);
  assert.equal(result.alreadyPublished, true);
  assert.equal(result.published, canonical);
  assert.equal(result.published.name, "Opening sweep");
  assert.equal(result.published.stepMs, 800);
});

test("publication reviews are bound to their event and original draft cutoff", () => {
  const state = createDemo(now);
  const review = { ...draft(), eventId: state.event.id };
  assert.match(publishLocally(review, state, now).error, /no longer exists/);
  state.shows.push({ ...review, start: utcInput(now + 10000) });
  assert.match(
    publishLocally(review, state, now).error,
    /original draft is locked/,
  );
  state.event.id = "replacement-event";
  assert.match(publishLocally(review, state, now).error, /different event/);
});

test("shared game seeds the coordinator with its venue and ordered show payloads", () => {
  const game = JSON.parse(readFileSync(new URL("../data/game.json", import.meta.url), "utf8"));
  const [section] = game.venue.sections;
  const state = createGameState(game);

  assert.equal(state.event.name, game.name);
  assert.equal(state.event.venue, section.name);
  assert.equal(state.event.section, section.id);
  assert.equal(state.event.rows, section.rows);
  assert.equal(state.event.cols, section.cols);
  assert.equal(state.event.startUtc, game.startUtc);
  assert.equal(state.event.endUtc, game.endUtc);
  assert.equal(state.currentShowId, game.shows[0].showId);
  assert.deepEqual(state.shows.map((show) => show.id), game.shows.map((show) => show.showId));
  assert.deepEqual(readStoredState(JSON.stringify(state)), state);

  let previousStart = "";
  for (const [index, payload] of game.shows.entries()) {
    validatePayload(payload);
    assert.ok(payload.startUtc > previousStart);
    assert.ok(payload.startUtc >= game.startUtc && payload.endUtc <= game.endUtc);
    const show = state.shows[index];
    assert.equal(`${show.start}Z`, payload.startUtc);
    assert.equal(`${show.end}Z`, payload.endUtc);
    assert.equal(show.state, "published");
    assert.deepEqual(
      Object.keys(show.cells).length,
      Object.keys(payload.seats).filter((code) => code.startsWith(`${section.id}-`)).length,
    );
    previousStart = payload.startUtc;
  }

  assert.equal(seatLit(state.shows[0], 0, 1000, state.event), true);
  assert.equal(seatLit(state.shows[0], 0, 1200, state.event), false);
  assert.equal(seatLit(state.shows[0], 1, 1000, state.event), false);
});
