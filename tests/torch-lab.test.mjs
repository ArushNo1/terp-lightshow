import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createTorch } from '../src/lib/torch.js';
import { createPlayback as realPlayback } from '../src/lib/playback.js';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/torch-lab/app.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
const fixture=JSON.parse(readFileSync(new URL('../examples/tiny.json',import.meta.url)));
function harness(real = false) {
 let mono = 0, timerId = 0; const timers = new Map();
 const elements=new Map();
 for(const id of ['payload','show','section','row','col','offset','consent','start','status','camera','load','enable','stop','testNow','plan']) elements.set(id,{value:'',checked:false,disabled:false,play:async()=>{}});
 for(const [id,value] of Object.entries({payload:'../../examples/tiny.json',show:'tiny',section:'109',row:'0',col:'0',offset:'0'})) elements.get(id).value=value;
 const players=[],requests=[]; let body=fixture;
 const context={performance:{now:()=>mono},setTimeout:(fn,delay=10)=>{timers.set(++timerId,{fn,due:mono+delay});return timerId;},clearTimeout:id=>timers.delete(id),Date: class extends Date { static now() { return Date.parse(fixture.startUtc) - 1000 + mono; } },URL,URLSearchParams,console,location:{href:'https://test/apps/torch-lab/',origin:'https://test',search:''},isSecureContext:true,
 document:{hidden:false,getElementById:id=>elements.get(id),addEventListener(){},removeEventListener(){}},window:{addEventListener(){},removeEventListener(){}},
 fetch:async()=>({ok:true,json:async()=>body}),navigator:{mediaDevices:{getUserMedia:()=>new Promise(resolve=>requests.push(resolve))}},
 createPlayback:options=>{const player=real ? realPlayback({...options,clock:{wall:()=>context.Date.now(),now:()=>mono,schedule:context.setTimeout,cancel:context.clearTimeout}}) : {start(){},stop(){}};player.options=options;players.push(player);return player;}};
 context.createTorch = () => createTorch({ mediaDevices: context.navigator.mediaDevices, secureContext: true, document: context.document, window: context.window, now:()=>mono });
 vm.runInNewContext(source,context);
 const device=()=>{const commands=[];let stopped=false;return {commands, readyState:'live', getTracks(){return [this];},getVideoTracks(){return [this];},getCapabilities(){return {torch:true};},applyConstraints:async c=>{commands.push(c.advanced[0].torch);},stop(){stopped=true;},get stopped(){return stopped;},addEventListener(){},removeEventListener(){}};};
 return {el:id=>elements.get(id),players,requests,device,setBody:value=>{body=value;}, async advance(target) { while(mono < target) { mono += 10; const batch=[...timers.entries()].filter(([,t])=>t.due<=mono); for(const [id,t] of batch) { timers.delete(id);t.fn(); } for(let i=0;i<12;i++) await Promise.resolve(); } }};
}
test('warning gates camera; valid payload and initialized camera permit playback',async()=>{
 const h=harness(); await h.el('enable').onclick(); assert.equal(h.requests.length,0);
 await h.el('load').onclick();h.el('consent').checked=true;
 const work=h.el('enable').onclick();const device=h.device();h.requests[0](device);await work;
 assert.equal(h.el('start').disabled,false);h.el('start').onclick();assert.equal(h.el('start').disabled,true);
 h.el('stop').onclick();assert.equal(device.stopped,true);
});
test('stop while camera permission pending releases late capture',async()=>{
 const h=harness();h.el('consent').checked=true;const work=h.el('enable').onclick();h.el('stop').onclick();
 const device=h.device();h.requests[0](device);await work;assert.equal(device.stopped,true);assert.deepEqual(device.commands,[]);
});
test('old playback failure cannot stop new camera session',async()=>{
 const h=harness();await h.el('load').onclick();h.el('consent').checked=true;
 let work=h.el('enable').onclick();h.requests[0](h.device());await work;h.el('start').onclick();const old=h.players.at(-1);
 h.el('stop').onclick();work=h.el('enable').onclick();const current=h.device();h.requests[1](current);await work;
 old.options.onError(new Error('old error'));assert.equal(current.stopped,false);assert.equal(h.el('start').disabled,false);
});
test('null payload shows validation error and cannot start',async()=>{
 const h=harness();h.setBody(null);await h.el('load').onclick();assert.match(h.el('status').textContent,/Invalid show/);assert.equal(h.el('start').disabled,true);
});

test('expired show reports its status and releases the camera', async () => {
 const h = harness();
 await h.el('load').onclick();
 h.el('consent').checked = true;
 const setup = h.el('enable').onclick();
 const device = h.device();
 h.requests[0](device);
 await setup;
 const playersBeforeStart = h.players.length;
 h.el('offset').value = '20000';
 h.el('start').onclick();
 assert.match(h.el('status').textContent, /show has ended/);
 assert.equal(device.stopped, true);
 assert.equal(h.players.length, playersBeforeStart);
});

test('unknown section properties are rejected before playback', async () => {
 const h = harness();
 const payload = structuredClone(fixture);
 payload.sections['109'].unexpected = true;
 h.setBody(payload);
 await h.el('load').onclick();
 assert.match(h.el('status').textContent, /Invalid section/);
 assert.equal(h.el('start').disabled, true);
});

test('test-now mode rebases expired sample dates and preserves the seat timeline', async () => {
 const h = harness();
 await h.el('load').onclick(); h.el('consent').checked = true; h.el('testNow').checked = true;
 const setup = h.el('enable').onclick(); const device = h.device(); h.requests[0](device); await setup;
 h.el('offset').value = '20000'; // Scheduled fixture would have expired.
 h.el('start').onclick(); const options = h.players.at(-1).options;
 const correctedNow = Date.parse(fixture.startUtc) - 1000 + 20000;
 assert.equal(Date.parse(options.startUtc), correctedNow + 1000);
 assert.equal(Date.parse(options.endUtc) - Date.parse(options.startUtc), Date.parse(fixture.endUtc) - Date.parse(fixture.startUtc));
 assert.equal(JSON.stringify(options.timeline), JSON.stringify(fixture.sections['109'].cells['0,0']));
 assert.equal(device.stopped, false);
 assert.match(h.el('status').textContent, /Test playback starts/);
 await options.setTorch(true); await options.setTorch(false);
 assert.deepEqual(device.commands, [false, true, false]);
});

test('unrepresentable manual test dates report an error and release camera', async () => {
 const h = harness(); await h.el('load').onclick();
 h.el('consent').checked = true; h.el('testNow').checked = true;
 const setup = h.el('enable').onclick(); const device = h.device(); h.requests[0](device); await setup;
 h.el('offset').value = '1e20';
 assert.doesNotThrow(() => h.el('start').onclick());
 assert.equal(device.stopped, true);
 assert.match(h.el('status').textContent, /Invalid time/);
});

test('real playback and shared torch apply both loaded pulses without releasing camera', async () => {
 const h = harness(true); await h.el('load').onclick();
 h.el('consent').checked=true; h.el('testNow').checked=true;
 const pending=h.el('enable').onclick(), device=h.device(); h.requests[0](device); await pending;
 assert.match(h.el('status').textContent,/Camera ready/);
 assert.match(h.el('plan').textContent,/pulse 1 at 2.0 s for 200 ms/);
 assert.match(h.el('plan').textContent,/pulse 2 at 3.0 s for 200 ms/);
 h.el('start').onclick(); await h.advance(3500);
 assert.deepEqual(device.commands, [false, true, false, true, false]);
 assert.equal(device.stopped,false);
 assert.match(h.el('status').textContent,/OFF command applied/);
 h.el('stop').onclick(); assert.equal(device.stopped,true);
});

test('test completion releases camera after the pulses, not after the first second', async () => {
 const h=harness(true); await h.el('load').onclick(); h.el('consent').checked=true;h.el('testNow').checked=true;
 const pending=h.el('enable').onclick(),device=h.device();h.requests[0](device);await pending;
 h.el('start').onclick(); await h.advance(1100); assert.equal(device.stopped,false);
 await h.advance(3500); assert.equal(device.commands.filter(Boolean).length,2); assert.equal(device.stopped,false);
 await h.advance(11000); assert.equal(device.stopped,true);assert.match(h.el('status').textContent,/Test complete/);
});
