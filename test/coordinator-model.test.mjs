import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createDemo,
  createDraft,
  validateShow,
  publishLocally,
  utcInput,
  frozen,
  seatLit,
  defaultSettings,
  readStoredState,
} from "../apps/coordinator/src/model.js";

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

test("inactive events and unsafe torch or color timing block publication", () => {
  const state = createDemo(now);
  const show = draft();
  state.event.state = "draft";
  assert.match(publishLocally(show, state, now).error, /Activate/);
  state.event.state = "active";
  assert.match(
    publishLocally({ ...show, stepMs: 100 }, state, now).error,
    /334 ms/,
  );
  assert.match(
    publishLocally({ ...show, output: "screenColor", pulseMs: 200 }, state, now)
      .error,
    /Screen color/,
  );
  assert.match(
    publishLocally(
      { ...show, output: "screenColor", stepMs: 600, pulseMs: 350 },
      state,
      now,
    ).error,
    /Screen color/,
  );
  assert.ok(
    publishLocally({ ...show, output: "screenColor" }, state, now).published,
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
  assert.equal(seatLit(show, 6, 100), false);
  assert.equal(seatLit(show, 6, 900), true);
  assert.equal(seatLit({ ...show, direction: "Back to front" }, 36, 100), true);
  assert.equal(
    seatLit({ ...show, pattern: "column", direction: "Right to left" }, 5, 100),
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
  assert.deepEqual(readStoredState(JSON.stringify(state)), state);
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
