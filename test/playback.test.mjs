import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayback, checkEvents } from '../lib/runtime/playback.js';
function setup(initial = 0, torch, options = {}) {
  let now = initial, wall = initial, id = 0;
  const jobs = new Map(), events = [];
  const clock = { now: () => now, wall: () => wall, schedule: fn => { jobs.set(++id, fn); return id; }, cancel: key => jobs.delete(key) };
  const player = createPlayback({ startUtc: new Date(1000).toISOString(), endUtc: new Date(4000).toISOString(),
    events: [{ time: 0, action: 'on' }, { time: 100, action: 'off' }, { time: 500, action: 'on' }, { time: 600, action: 'off' }], ...options, clock, setTorch: torch || (on => events.push([now, on])) });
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
test('malformed events rejected', () => {
  assert.throws(()=>createPlayback({startUtc:new Date(0).toISOString(),endUtc:new Date(2000).toISOString(),events:[{ time: 0, action: 'on' }, { time: 10, action: 'off' }, { time: 10, action: 'on' }, { time: 110, action: 'off' }],setTorch:()=>{}}));
});

test('failed device commands do not recurse when error handler stops playback', () => {
  let player, calls=0, errors=0;
  player=createPlayback({startUtc:new Date(0).toISOString(),endUtc:new Date(2000).toISOString(),events:[],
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

test('a throwing then getter attempts final OFF', () => {
  const events = [];
  const s = setup(1000, on => {
    events.push(on);
    if (on) return { get then() { throw new Error('broken thenable'); } };
  });
  s.player.start(); assert.deepEqual(events, [true, false]);
});

const v2Show = { version: 2, showId: 'v2-port', startUtc: new Date(1000).toISOString(), endUtc: new Date(4000).toISOString(),
  sections: { A: { rows: 1, cols: 2 } },
  seats: { 'A-0-1': [{ time: 0, action: 'on' }, { time: 100, action: 'off' }, { time: 500, action: 'on' }, { time: 600, action: 'off' }] } };
function playPayload(payload, seat, initial = 0) {
  const s = setup(initial, undefined, { payload, seat });
  s.player.start(); s.advance(4100); return s.events;
}

test('a v2 payload plays by seatcode or by section, row and col', () => {
  const expected = [[0,false],[1000,true],[1100,false],[1500,true],[1600,false]];
  assert.deepEqual(playPayload(v2Show, 'A-0-1'), expected);
  assert.deepEqual(playPayload(v2Show, { section: 'A', row: 0, col: 1 }), expected);
  assert.deepEqual(playPayload(v2Show, 'A-0-1', 1050).slice(0, 2), [[1050,true],[1100,false]]);
});

test('a seat missing from the payload stays OFF', () => {
  assert.deepEqual(playPayload(v2Show, 'A-0-0'), [[0,false]]);
});

test('a v1 payload is rejected', () => {
  const v1 = { version: 1, showId: 'old', startUtc: v2Show.startUtc, endUtc: v2Show.endUtc,
    sections: { A: { rows: 1, cols: 2, cells: { '0,1': [0, 100] } } } };
  assert.throws(() => createPlayback({ payload: v1, seat: 'A-0-1', setTorch: () => {} }), /version 2/);
});

test('explicit events play like the payload events', () => {
  const s = setup(0, undefined, { events: v2Show.seats['A-0-1'] });
  s.player.start(); s.advance(4000);
  assert.deepEqual(s.events, [[0,false],[1000,true],[1100,false],[1500,true],[1600,false]]);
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

test('checkEvents accepts explicit alternating events and rejects malformed ones', () => {
  const ok = [{ time: 0, action: 'on' }, { time: 100, action: 'off' }];
  assert.deepEqual(checkEvents(ok, 1000), ok);
  assert.deepEqual(checkEvents([], 1000), []);
  assert.throws(() => checkEvents([{ time: 0, action: 'off' }, { time: 100, action: 'on' }], 1000));
  assert.throws(() => checkEvents([{ time: 0, action: 'on' }], 1000));
  assert.throws(() => checkEvents([{ time: 0, action: 'on' }, { time: 1000, action: 'off' }], 1000));
  assert.throws(() => checkEvents([{ time: -1, action: 'on' }, { time: 10, action: 'off' }], 1000));
  assert.throws(() => checkEvents('0,100', 1000));
});
