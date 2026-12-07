import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createPlaybackClock } from '../lib/runtime/playbackClock.js';
import { createFlashGuard } from '../lib/runtime/safety.js';
import { createLight } from '../lib/runtime/light.js';
import { createScreenFlash } from '../lib/runtime/screenFlash.js';
import { createTorch } from '../lib/runtime/torch.js';
import { createPlayback as realPlayback } from '../lib/runtime/playback.js';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/phone/app.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
const fixture=JSON.parse(readFileSync(new URL('../fixtures/tiny.json',import.meta.url)));
const validationPlayerCount=Object.values(fixture.sections).reduce((count,section)=>count+Object.keys(section.cells).length,0);
function harness(real = false, clockOptions = { useTimeOffset: false }) {
 let mono = 0, timerId = 0; const timers = new Map();
 const elements=new Map();
 for(const id of ['payload','show','section','row','col','offset','consent','start','status','camera','load','enable','stop','testNow','plan','screenOnly','deviceInfo']) elements.set(id,{value:'',checked:false,disabled:false,play:async()=>{}});
 for(const [id,value] of Object.entries({payload:'../../fixtures/tiny.json',show:'tiny',section:'101',row:'1',col:'1',offset:'0'})) elements.get(id).value=value;
 const guard=createFlashGuard();
 const players=[],requests=[],failures=[]; let body=fixture;
 const node = () => ({style:{},children:[],textContent:'',append(...items){this.children.push(...items);for(const item of items)item.parent=this;},remove(){if(this.parent)this.parent.children=this.parent.children.filter(item=>item!==this);},setAttribute(){}});
 const document={body:node(),hidden:false,getElementById:id=>elements.get(id),createElement:node,addEventListener(){},removeEventListener(){}};
 const context={performance:{now:()=>mono},setTimeout:(fn,delay=10)=>{timers.set(++timerId,{fn,due:mono+delay});return timerId;},clearTimeout:id=>timers.delete(id),Date: class extends Date { static now() { return Date.parse(fixture.startUtc) - 1000 + mono; } },URL,URLSearchParams,console,location:{href:'https://test/apps/torch-lab/',origin:'https://test',search:''},isSecureContext:true,
 document,window:{addEventListener(){},removeEventListener(){}},
 fetch:async()=>({ok:true,json:async()=>body}),navigator:{userAgent:'Mozilla/5.0 Version/26.5 Safari/605.1',mediaDevices:{getUserMedia:()=>new Promise((resolve,reject)=>{requests.push(resolve);failures.push(reject);})}},
 createPlayback:options=>{const player=real ? realPlayback({...options,flashGuard:guard,clock:{wall:()=>context.Date.now(),now:()=>mono,schedule:context.setTimeout,cancel:context.clearTimeout}}) : {start(){},stop(){}};player.options=options;players.push(player);return player;}};
 context.createTorch = () => createTorch({ mediaDevices: context.navigator.mediaDevices, secureContext: true, document: context.document, window: context.window, now:()=>mono });
 context.createPlaybackClock = () => createPlaybackClock(clockOptions);
 context.createScreenFlash = options => createScreenFlash({...options,document,window:context.window,now:()=>mono});
 context.createLight = options => createLight({...options,now:()=>mono});
 vm.runInNewContext(source,context);
 const device=()=>{const commands=[];let stopped=false;return {commands, readyState:'live', getTracks(){return [this];},getVideoTracks(){return [this];},getCapabilities(){return {torch:true};},applyConstraints:async c=>{commands.push(c.advanced[0].torch);},stop(){stopped=true;},get stopped(){return stopped;},addEventListener(){},removeEventListener(){}};};
 return {el:id=>elements.get(id),document,players,requests,failures,device,setUserAgent:value=>{context.navigator.userAgent=value;},setBody:value=>{body=value;}, async advance(target) { while(mono < target) { mono += 10; const batch=[...timers.entries()].filter(([,t])=>t.due<=mono); for(const [id,t] of batch) { timers.delete(id);t.fn(); } for(let i=0;i<12;i++) await Promise.resolve(); } }};
}
test('warning gates camera; valid payload and initialized camera permit playback',async()=>{
 const h=harness(); await h.el('enable').onclick(); assert.equal(h.requests.length,0);
 await h.el('load').onclick();h.el('consent').checked=true;
 const work=h.el('enable').onclick();const device=h.device();h.requests[0](device);await work;
 assert.equal(h.el('start').disabled,false);h.el('start').onclick();assert.equal(h.el('start').disabled,true);
 h.el('stop').onclick();assert.equal(device.stopped,true);
});
test('stop while camera permission pending releases late capture',async()=>{
 const h=harness();await h.el('load').onclick();h.el('consent').checked=true;const work=h.el('enable').onclick();h.el('stop').onclick();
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
 payload.sections['101'].unexpected = true;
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
 assert.equal(JSON.stringify(options.timeline), JSON.stringify(fixture.sections['101'].cells['1,1']));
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
 assert.match(h.el('plan').textContent,/pulse 1 at 3.0 s for 300 ms/);
 assert.match(h.el('plan').textContent,/pulse 2 at 6.0 s for 500 ms/);
 h.el('start').onclick(); await h.advance(6500);
 assert.deepEqual(device.commands, [false, true, false, true, false]);
 assert.equal(device.stopped,false);
 assert.match(h.el('status').textContent,/OFF command applied/);
 h.el('stop').onclick(); assert.equal(device.stopped,true);
});

test('test completion releases camera after the pulses, not after the first second', async () => {
 const h=harness(true); await h.el('load').onclick(); h.el('consent').checked=true;h.el('testNow').checked=true;
 const pending=h.el('enable').onclick(),device=h.device();h.requests[0](device);await pending;
 h.el('start').onclick(); await h.advance(1100); assert.equal(device.stopped,false);
 await h.advance(6500); assert.equal(device.commands.filter(Boolean).length,2); assert.equal(device.stopped,false);
 await h.advance(11000); assert.equal(device.stopped,true);assert.match(h.el('status').textContent,/Test complete/);
});

for (const reason of ['unsupported', 'denied', 'screenOnly']) test(`${reason} uses the actual screen fallback with brightness warning and both pulses`, async () => {
 const h=harness(true);await h.el('load').onclick();h.el('consent').checked=true;h.el('testNow').checked=true;
 h.el('screenOnly').checked=reason==='screenOnly';
 const work=h.el('enable').onclick();let device;
 if(reason==='denied')h.failures[0](Object.assign(new Error('Denied'),{name:'NotAllowedError'}));
 if(reason==='unsupported'){device=h.device();device.getCapabilities=()=>({torch:false});h.requests[0](device);}
 for(let i=0;i<30;i++)await Promise.resolve();
 const overlay=h.document.body.children[0];assert.ok(overlay,'fallback prompt is visible');
 const panel=overlay.children[0];assert.match(panel.children[0].textContent,/brightness to maximum/);
 assert.equal(h.players.length,validationPlayerCount,'only validation players exist before warning acknowledgment');
 if(device)assert.equal(device.stopped,true,'unsupported camera released');
 if(reason==='screenOnly')assert.equal(h.requests.length,0,'screen-only never asks for camera');
 panel.children[1].onclick();await work;
 assert.match(h.el('deviceInfo').textContent,/unavailable\/not measured/);
 await h.advance(3100);assert.equal(overlay.style.background,'white');
 await h.advance(3300);assert.equal(overlay.style.background,'black');
 await h.advance(6100);assert.equal(overlay.style.background,'white');
 await h.advance(6600);assert.equal(overlay.style.background,'black');
 await h.advance(11000);assert.equal(h.document.body.children.length,0);assert.match(h.el('status').textContent,/Test complete/);
});
test('cancel fallback warning does not start playback or leave an overlay',async()=>{
 const h=harness(true);await h.el('load').onclick();h.el('consent').checked=true;h.el('screenOnly').checked=true;
 const work=h.el('enable').onclick();for(let i=0;i<30;i++)await Promise.resolve();
 h.document.body.children[0].children[2].onclick();await work;
 assert.equal(h.players.length,validationPlayerCount);assert.equal(h.document.body.children.length,0);assert.equal(h.el('start').disabled,true);
});

test('invalid correction is rejected before screen prompt and Stop screen cancels the player immediately',async()=>{
 const h=harness(true);await h.el('load').onclick();h.el('consent').checked=true;h.el('screenOnly').checked=true;
 h.el('offset').value='';await h.el('enable').onclick();assert.equal(h.document.body.children.length,0);assert.match(h.el('status').textContent,/finite clock/);
 h.el('offset').value='0';h.el('testNow').checked=true;const work=h.el('enable').onclick();for(let i=0;i<30;i++)await Promise.resolve();
 const overlay=h.document.body.children[0];overlay.children[0].children[1].onclick();await work;
 await h.advance(3100);assert.equal(overlay.style.background,'white');overlay.children.at(-1).onclick();
 assert.equal(h.document.body.children.length,0);assert.equal(h.el('start').disabled,true);assert.match(h.el('status').textContent,/Stopped/);
 await h.advance(11000);assert.match(h.el('status').textContent,/Stopped/);
});
test('scheduled screen playback removes overlay when original show ends',async()=>{
 const h=harness(true);await h.el('load').onclick();h.el('consent').checked=true;h.el('screenOnly').checked=true;
 const work=h.el('enable').onclick();for(let i=0;i<30;i++)await Promise.resolve();h.document.body.children[0].children[0].children[1].onclick();await work;
 await h.advance(11000);assert.equal(h.document.body.children.length,0);assert.match(h.el('status').textContent,/Show complete/);
});

test('loaded payload rejects rapid ON transitions before enabling output',async()=>{
 const h=harness(true),payload=structuredClone(fixture);payload.sections['101'].cells['1,1']=[0,100,200,300];
 h.setBody(payload);await h.el('load').onclick();assert.match(h.el('status').textContent,/334 ms/);
 h.el('consent').checked=true;await h.el('enable').onclick();assert.equal(h.requests.length,0);assert.equal(h.el('start').disabled,true);
});

test('app-load clock estimate shifts scheduled lab playback and expiry consistently',async()=>{
 let checks=0;
 const h=harness(true,{readOffset:async()=>{checks++;return 3000;}});
 await h.el('load').onclick();h.el('consent').checked=true;
 const work=h.el('enable').onclick(),device=h.device();h.requests[0](device);await work;
 h.el('start').onclick();await h.advance(100);
 assert.deepEqual(device.commands,[false,true], 'corrected clock joins inside second pulse');
 await h.advance(300);assert.deepEqual(device.commands,[false,true,false]);
 await h.advance(8000);assert.equal(device.stopped,true,'completion uses corrected UTC');
 assert.equal(checks,1,'only one clock estimate per app load');
});
test('failed clock estimate still permits manual test playback',async()=>{
 const h=harness(true,{readOffset:async()=>{throw new Error('offline');}});
 await h.el('load').onclick();h.el('consent').checked=true;h.el('testNow').checked=true;
 const work=h.el('enable').onclick(),device=h.device();h.requests[0](device);await work;
 h.el('start').onclick();await h.advance(6500);assert.deepEqual(device.commands,[false,true,false,true,false]);
 h.el('stop').onclick();
});

test('lab exposes Safari version and raw track torch capability for the device result',async()=>{
 const h=harness();await h.el('load').onclick();h.el('consent').checked=true;
 const work=h.el('enable').onclick(),device=h.device();h.requests[0](device);await work;
 assert.match(h.el('deviceInfo').textContent,/Safari 26\.5/);
 assert.match(h.el('deviceInfo').textContent,/track\.getCapabilities\(\)\.torch: true/);
});

test('non-Safari torch browsers are reported by their actual user agent',async()=>{
 const h=harness();h.setUserAgent('Mozilla/5.0 Chrome/131.0.0.0 Mobile');await h.el('load').onclick();h.el('consent').checked=true;
 const work=h.el('enable').onclick(),device=h.device();h.requests[0](device);await work;
 assert.match(h.el('deviceInfo').textContent,/Chrome\/131/);
 assert.doesNotMatch(h.el('deviceInfo').textContent,/Safari version unavailable/);
});
