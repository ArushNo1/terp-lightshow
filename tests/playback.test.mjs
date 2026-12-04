import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayback } from '../src/lib/playback.js';
function setup(initial = 0, torch, options = {}) {
  let now = initial, wall = initial, id = 0;
  const jobs = new Map(), events = [];
  const clock = { now: () => now, wall: () => wall, schedule: fn => { jobs.set(++id, fn); return id; }, cancel: key => jobs.delete(key) };
  const player = createPlayback({ startUtc: new Date(1000).toISOString(), endUtc: new Date(4000).toISOString(),
    timeline: [0, 100, 500, 600], ...options, clock, setTorch: torch || (on => events.push([now, on])) });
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
test('invalid unsafe timeline rejected', () => {
  assert.throws(()=>createPlayback({startUtc:new Date(0).toISOString(),endUtc:new Date(2000).toISOString(),timeline:[0,10,100,110],setTorch:()=>{}}));
});

test('failed device commands do not recurse when error handler stops playback', () => {
  let player, calls=0, errors=0;
  player=createPlayback({startUtc:new Date(0).toISOString(),endUtc:new Date(2000).toISOString(),timeline:[],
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
