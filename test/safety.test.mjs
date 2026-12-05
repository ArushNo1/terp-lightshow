import test from 'node:test';
import assert from 'node:assert/strict';
import { createSafetySession } from '../src/lib/safety.js';
class Element extends EventTarget {
  children = []; style = {};
  append(...children) { this.children.push(...children); for (const child of children) child.parent = this; }
  remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
  setAttribute() {}
  focus() {}
}
function setup() {
  const document = new EventTarget(); document.body = new Element(); document.createElement = () => new Element();
  return { document, safety: createSafetySession({ document, window: new EventTarget() }) };
}
test('one warning per session, concurrent requests share acknowledgment', async () => {
  const { safety, document } = setup();
  const pending = safety.request(); assert.equal(safety.request(), pending);
  assert.equal(safety.accepted, false); assert.equal(document.body.children.length, 1);
  assert.match(document.body.children[0].children[0].textContent, /flashing lights/);
  document.body.children[0].children[1].onclick(); await pending;
  assert.equal(safety.accepted, true); await safety.request();
  assert.equal(document.body.children.length, 0);
  assert.equal(setup().safety.accepted, false);
});
test('cancelling or hiding the warning does not grant consent and permits retry', async () => {
  const { safety, document } = setup();
  let pending = safety.request(); const cancel = assert.rejects(pending);
  document.body.children[0].children[2].onclick(); await cancel;
  assert.equal(safety.accepted, false);
  pending = safety.request(); const hidden = assert.rejects(pending);
  document.hidden = true; document.dispatchEvent(new Event('visibilitychange')); await hidden;
  assert.equal(safety.accepted, false); assert.equal(document.body.children.length, 0);
});

test('acceptance is committed before restoring focus and dismissal is idempotent', async () => {
  const { safety, document } = setup();
  let reentrant;
  document.activeElement = { focus() { reentrant = safety.request(); } };
  const pending = safety.request();
  const [ , accept, cancel ] = document.body.children[0].children;
  accept.onclick(); await pending; await reentrant;
  cancel.onclick(); assert.equal(safety.accepted, true);
  assert.equal(document.body.children.length, 0);
});
