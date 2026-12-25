import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { createControllerSession } = await server.ssrLoadModule('/src/controllerSession.ts');
const pad = (index, id = 'Xbox controller') => ({ index, id, connected: true, mapping: 'standard', axes: [0,0,0,0], buttons: Array.from({length:17}, () => ({pressed:false})) });
const press = (p, i=0) => { p.buttons[i].pressed = true; };
const release = p => { p.buttons.forEach(b => b.pressed = false); p.axes = [0,0,0,0]; };

test('an idle first pad does not prevent a second pad claiming control; a second active pad cannot steal ownership', () => {
  const session = createControllerSession();
  const a = pad(0), b = pad(1);
  const sample = () => session.sample([a,b], true);
  assert.equal(sample().pad,null);
  a.axes[0] = .42; // ordinary drift cannot assert ownership
  press(b,13);
  assert.equal(sample().pad,b);
  press(a);
  release(b);
  assert.equal(sample().pad,b);
});

test('loss pauses the active owner even with another pad attached; held A cannot take control until released', () => {
  const session=createControllerSession();
  const a=pad(0), b=pad(1), sample=()=>session.sample([a,b], true);
  sample(); press(a); assert.equal(sample().pad,a);
  press(b); a.connected=false;
  assert.deepEqual(sample(),{pad:null,lost:true});
  assert.deepEqual(sample(),{pad:null,lost:false});
  release(b); assert.equal(sample().pad,null);
  press(b); assert.deepEqual(sample(),{pad:b,lost:false});
});

test('reconnection in the same slot and blur both require a neutral sample before a held control is accepted', () => {
  const session=createControllerSession(), original=pad(0);
  session.sample([original],true); press(original);
  assert.equal(session.sample([original],true).pad,original);
  session.disconnect(original);
  const replacement=pad(0); press(replacement,3);
  assert.deepEqual(session.sample([replacement],true),{pad:null,lost:true});
  assert.equal(session.sample([replacement],true).pad,null);
  release(replacement); assert.equal(session.sample([replacement],true).pad,null);
  press(replacement,3); assert.equal(session.sample([replacement],true).pad,replacement);
  assert.equal(session.sample([replacement],false).pad,null);
  assert.equal(session.sample([replacement],true).pad,null);
  release(replacement); assert.equal(session.sample([replacement],true).pad,replacement);
  press(replacement,3); assert.equal(session.sample([replacement],true).pad,replacement);
  session.blur(); // a blur and refocus between polling frames
  assert.equal(session.sample([replacement],true).pad,null);
  release(replacement); assert.equal(session.sample([replacement],true).pad,replacement);
});

test('unsupported pads and a newly observed held button are not treated as fresh deliberate input', () => {
  const session=createControllerSession(), standard=pad(2), other=pad(0); other.mapping='';
  press(other); press(standard);
  assert.equal(session.sample([other,null,standard],true).pad,null);
  release(standard); assert.equal(session.sample([other,null,standard],true).pad,null);
  press(standard); assert.equal(session.sample([other,null,standard],true).pad,standard);
});
