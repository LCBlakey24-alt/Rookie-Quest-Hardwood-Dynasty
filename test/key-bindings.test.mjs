import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, watch: null, ws: false }, logLevel: 'error' });
after(() => vite.close());
const keys = await vite.ssrLoadModule('/src/game/keyBindings.ts');
const { standardKeys, assignKey, keyRefusal, readKeys, keyLabel } = keys;

test('a new key replaces the old one, and a key already in use swaps', () => {
  assert.deepEqual(assignKey(standardKeys, 'nextPage', 'x'), { bindings: { ...standardKeys, nextPage: 'x' }, swapped: undefined });
  assert.deepEqual(assignKey(standardKeys, 'nextPage', 'q'), { bindings: { ...standardKeys, nextPage: 'q', previousPage: 'e' }, swapped: 'previousPage' });
  assert.deepEqual(assignKey(standardKeys, 'mainAction', ' ').bindings, standardKeys);
  // Whatever is pressed, in any order, every action keeps exactly one key.
  let now = standardKeys;
  for (const key of ['q', 'e', ' ', 'p', '5', 'q', 'f3', 'o', ' ', '/', 'q']) for (const { id } of keys.keyActions) {
    now = assignKey(now, id, key).bindings;
    assert.equal(new Set(Object.values(now)).size, keys.keyActions.length);
  }
});

test('keys the game, Windows or Steam need are refused with a reason, and nothing changes', () => {
  for (const key of ['tab', 'enter', 'escape', 'arrowup', 'arrowleft', 'f5', 'f11', 'f12', 'dead', 'audiovolumeup', 'contextmenu']) {
    assert.match(keyRefusal(key), /\.$/, key);
    assert.deepEqual(assignKey(standardKeys, 'phone', key).bindings, standardKeys, key);
  }
  for (const key of ['a', 'é', 'ш', '1', ';', ' ', 'home', 'pagedown', 'f1', 'f10']) assert.equal(keyRefusal(key), undefined, key);
  assert.deepEqual([' ', 'q', 'pageup', 'f3', 'é'].map(keyLabel), ['Space', 'Q', 'Page Up', 'F3', 'É']);
});

test('saved keys are read back, and damaged ones go back to standard', () => {
  assert.deepEqual(readKeys(undefined), standardKeys);
  assert.deepEqual(readKeys({ nextPage: 'x', previousPage: 'z' }), { ...standardKeys, nextPage: 'x', previousPage: 'z' });
  assert.deepEqual(readKeys({ nextPage: 'tab', phone: 7, settings: 'O' }), standardKeys);
  assert.deepEqual(readKeys({ nextPage: 'q' }), standardKeys, 'one key for two actions');
  assert.deepEqual(readKeys('x'), standardKeys);
});

test('the pressed key finds its action whatever the shift state of caps lock', () => {
  keys.setActiveKeys({ ...standardKeys, nextPage: 'x' });
  assert.equal(keys.actionForKey('x'), 'nextPage');
  assert.equal(keys.actionForKey('X'), 'nextPage');
  assert.equal(keys.actionForKey('e'), undefined);
  assert.equal(keys.actionForKey(' '), 'mainAction');
});
