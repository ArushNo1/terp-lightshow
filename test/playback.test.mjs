import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlashGuard } from '../lib/runtime/safety.js';
import { createPlayback } from '../lib/runtime/playback.js';
function setup(initial = 0, torch, options = {}) {
  let now = initial, wall = initial, id = 0;
  const jobs = new Map(), events = [];
  const clock = { now: () => now, wall: () => wall, schedule: fn => { jobs.set(++id, fn); return id; }, cancel: key => jobs.delete(key) };
  const player = createPlayback({ startUtc: new Date(1000).toISOString(), endUtc: new Date(4000).toISOString(),
    timeline: [0, 100, 500, 600], safety: { accepted: true }, flashGuard: createFlashGuard(), ...options, clock, setTorch: torch || (on => events.push([now, on])) });
  const advance = target => { while (now < target) { now = Math.min(now + 10, target); const batch = [...jobs.values()]; jobs.clear(); batch.forEach(fn => fn()); } };
  return { player, events, advance, jobs, jumpWall: value => { wall = value; } };
}
test('toggles on schedule within 50ms and stays anchored through wall-clock changes', () => {
  const s = setup(); s.player.start(); s.jumpWall(999999); s.advance(4000);
  assert.deepEqual(s.events, [[0,false],[1000,true],[1100,false],[1500,true],[1600,false]]);
  assert.equal(s.jobs.size,0);
});
test('late join immediately applies current state and skips past toggles', () => {
  const s=setup(1050); s.player.start(); assert.deepEqual(s.events,[[1050,true]]);
  s.advance(1100); assert.deepEqual(s.events.at(-1),[1100,false]);
});
test('stop cancels callbacks and turns OFF', () => {
  const s=setup(); s.player.start(); s.advance(1050); s.player.stop(); const count=s.events.length;
  s.advance(5000); assert.equal(s.events.length,count); assert.equal(s.events.at(-1)[1],false); assert.equal(s.jobs.size,0);
});
test('slow ON completes before final OFF when stopped', async () => {
  let resolve; const events=[];
  const s=setup(1000,on=>{events.push(on); if(on) return new Promise(r=>{resolve=r;});});
  s.player.start(); s.player.stop(); assert.deepEqual(events,[true]); resolve();
  await Promise.resolve(); await Promise.resolve(); assert.deepEqual(events,[true,false]);
});
test('malformed timeline rejected', () => {
  assert.throws(()=>createPlayback({startUtc:new Date(0).toISOString(),endUtc:new Date(2000).toISOString(),timeline:[0,10,10,110],setTorch:()=>{}}));
});

test('failed device commands do not recurse when error handler stops playback', () => {
  let player, calls=0, errors=0;
  player=createPlayback({startUtc:new Date(0).toISOString(),endUtc:new Date(2000).toISOString(),timeline:[],
    safety: { accepted: true },
    setTorch(){calls++;throw new Error('device failed');},onError(){errors++;player.stop();}});
  player.start(); assert.equal(calls,2); assert.equal(errors,2);
});

test('clock correction anchors absolute timing between scheduler ticks', () => {
  const session = setup(0, undefined, { clockOffset: () => 237 });
  session.player.start();
  session.advance(4000);
  const expectedTimes = [763, 863, 1263, 1363];
  const transitions = session.events.slice(1);
  assert.deepEqual(transitions.map(([, on]) => on), [true, false, true, false]);
  transitions.forEach(([at], index) => {
    assert.ok(at >= expectedTimes[index] && at - expectedTimes[index] <= 50);
  });
  assert.equal(session.jobs.size, 0);
});

test('late start cannot compress two ON commands within the flash cap', () => {
  const session = setup(1390, undefined, { timeline: [0, 400, 500, 800] });
  session.player.start();
  session.advance(1800);
  assert.deepEqual(session.events, [[1390, true], [1400, false], [1730, true], [1800, false]]);
  session.player.stop();
});


test('10 flashes per second are clamped to at most 3 in every rolling second', () => {
  const timeline = Array.from({ length: 60 }, (_, i) => i * 50);
  const s = setup(0, undefined, { timeline });
  s.player.start(); s.advance(4100);
  const ons = s.events.filter(([, on]) => on).map(([at]) => at);
  assert.ok(ons.length > 0 && ons.length < 30);
  for (const at of ons) assert.ok(ons.filter(t => t >= at && t < at + 1000).length <= 3);
  for (let i = 1; i < ons.length; i++) assert.ok(ons[i] - ons[i - 1] >= 334);
  assert.equal(s.events.at(-1)[1], false);
});

test('warning blocks output and scheduling until accepted', () => {
  const safety = { accepted: false };
  const s = setup(1000, undefined, { safety });
  assert.throws(() => s.player.start(), /warning/);
  assert.deepEqual(s.events, []); assert.equal(s.jobs.size, 0);
  safety.accepted = true; s.player.start(); assert.deepEqual(s.events, [[1000, true]]);
});

test('shared guard preserves cooldown across playback instances', () => {
  const flashGuard = createFlashGuard();
  const first = setup(1000, undefined, { flashGuard });
  first.player.start(); first.player.stop();
  const second = setup(1000, undefined, { flashGuard });
  second.player.start(); assert.deepEqual(second.events, []);
  second.advance(1100); assert.deepEqual(second.events, [[1100, false]]);
});

test('a throwing then getter attempts final OFF and releases the guard', () => {
  const flashGuard = createFlashGuard(), events = [];
  const s = setup(1000, on => {
    events.push(on);
    if (on) return { get then() { throw new Error('broken thenable'); } };
  }, { flashGuard });
  s.player.start(); assert.deepEqual(events, [true, false]);
  assert.equal(flashGuard.reserve(2000), true);
});

test('guard holds pending ON reservations and starts cooldown at completion', () => {
  const guard = createFlashGuard();
  assert.equal(guard.reserve(1000), true);
  assert.equal(guard.reserve(3000), false);
  guard.complete(3000);
  assert.equal(guard.reserve(3333), false);
  assert.equal(guard.reserve(3334), true);
});

const v1Show = { version: 1, showId: 'v2-port', startUtc: new Date(1000).toISOString(), endUtc: new Date(4000).toISOString(),
  sections: { A: { rows: 1, cols: 2, cells: { '0,1': [0, 100, 500, 600] } } } };
const v2Show = { version: 2, showId: 'v2-port', startUtc: v1Show.startUtc, endUtc: v1Show.endUtc,
  sections: { A: { rows: 1, cols: 2 } },
  seats: { 'A-0-1': [{ time: 0, action: 'on' }, { time: 100, action: 'off' }, { time: 500, action: 'on' }, { time: 600, action: 'off' }] } };
function playPayload(payload, seat, initial = 0) {
  const s = setup(initial, undefined, { payload, seat });
  s.player.start(); s.advance(4100); return s.events;
}

test('v1 and v2 payloads of the same show produce identical schedules', () => {
  const expected = [[0,false],[1000,true],[1100,false],[1500,true],[1600,false]];
  assert.deepEqual(playPayload(v1Show, 'A-0-1'), expected);
  assert.deepEqual(playPayload(v2Show, 'A-0-1'), expected);
  assert.deepEqual(playPayload(v2Show, { section: 'A', row: 0, col: 1 }), expected);
  assert.deepEqual(playPayload(v1Show, 'A-0-1', 1050), playPayload(v2Show, 'A-0-1', 1050));
});

test('a seat missing from the payload stays OFF in both versions', () => {
  assert.deepEqual(playPayload(v1Show, 'A-0-0'), [[0,false]]);
  assert.deepEqual(playPayload(v2Show, 'A-0-0'), [[0,false]]);
});

test('explicit events play like the equivalent v1 timeline', () => {
  const s = setup(0, undefined, { events: v2Show.seats['A-0-1'] });
  s.player.start(); s.advance(4000);
  assert.deepEqual(s.events, [[0,false],[1000,true],[1100,false],[1500,true],[1600,false]]);
});

test('v2 flash clamp still spaces ON commands by 334 ms', () => {
  const events = Array.from({ length: 60 }, (_, i) => ({ time: i * 50, action: i % 2 ? 'off' : 'on' }));
  const s = setup(0, undefined, { events });
  s.player.start(); s.advance(4100);
  const ons = s.events.filter(([, on]) => on).map(([at]) => at);
  assert.ok(ons.length > 0);
  for (let i = 1; i < ons.length; i++) assert.ok(ons[i] - ons[i - 1] >= 334);
  for (const at of ons) assert.ok(ons.filter(t => t >= at && t < at + 1000).length <= 3);
  assert.equal(s.events.at(-1)[1], false);
});

test('malformed v2 timelines and unknown payload versions are rejected', () => {
  const base = { startUtc: new Date(0).toISOString(), endUtc: new Date(2000).toISOString(), setTorch: () => {} };
  const bad = [
    [{ time: 0, action: 'off' }, { time: 10, action: 'on' }],
    [{ time: 0, action: 'on' }, { time: 10, action: 'on' }],
    [{ time: 0, action: 'on' }],
    [{ time: 10, action: 'on' }, { time: 10, action: 'off' }],
    [{ time: 0, action: 'on' }, { time: 2000, action: 'off' }],
    [{ time: 0.5, action: 'on' }, { time: 10, action: 'off' }],
  ];
  for (const events of bad) assert.throws(() => createPlayback({ ...base, events }), /Timeline/);
  assert.throws(() => createPlayback({ payload: { ...v2Show, version: 3 }, seat: 'A-0-1', setTorch: () => {} }), /version/);
});
