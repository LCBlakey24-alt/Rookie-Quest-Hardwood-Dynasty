import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';

const require = createRequire(import.meta.url);
const { adoptEarlierFolder } = require('../desktop/earlierFolder.cjs');
const { createFileStore } = require('../desktop/fileStore.cjs');

let base, before, now;
beforeEach(() => { base = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-folder-')); before = path.join(base, 'Hardwood Dynasty'); now = path.join(base, 'Hardwood Champions'); });
afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const read = file => fs.readFileSync(file, 'utf8');
function earlierCareers() {
  write(path.join(before, 'Saves/careers/one.hdcareer'), '{"career":1}');
  write(path.join(before, 'Saves/careers/one.hdcareer.prev'), '{"career":0}');
  write(path.join(before, 'Saves/careers/selection.json'), '{"current":"one"}');
  write(path.join(before, 'Saves/slots/hoop.hdsave'), 'packed');
  write(path.join(before, 'settings.json'), '{"a":"1"}');
  write(path.join(before, 'window.json'), '{"fullscreen":true}');
  write(path.join(before, 'GPUCache/data_0'), 'cache');
}
const tree = dir => fs.readdirSync(dir, { recursive: true }).filter(name => fs.statSync(path.join(dir, name)).isFile()).map(name => name.split(path.sep).join('/')).sort();

test('a new player gets the new folder and nothing else', () => {
  assert.deepEqual(adoptEarlierFolder(now), { root: now });
  assert.equal(fs.existsSync(now), false);
});

test('careers and settings are copied once, and the earlier folder is left exactly as it was', () => {
  earlierCareers();
  const original = tree(before);
  assert.deepEqual(adoptEarlierFolder(now), { root: now, from: before });
  assert.deepEqual(tree(now), ['Saves/careers/one.hdcareer', 'Saves/careers/one.hdcareer.prev', 'Saves/careers/selection.json', 'Saves/slots/hoop.hdsave', 'settings.json', 'window.json']);
  assert.deepEqual(tree(before), original);
  // The store opens what arrived, and a later start leaves newer progress alone.
  createFileStore(now);
  write(path.join(now, 'Saves/careers/one.hdcareer'), '{"career":2}');
  assert.deepEqual(adoptEarlierFolder(now), { root: now });
  assert.equal(read(path.join(now, 'Saves/careers/one.hdcareer')), '{"career":2}');
});

test('a player with careers under the new name keeps them, whatever the earlier folder holds', () => {
  earlierCareers();
  write(path.join(now, 'Saves/careers/two.hdcareer'), 'mine');
  assert.deepEqual(adoptEarlierFolder(now), { root: now });
  assert.deepEqual(tree(now), ['Saves/careers/two.hdcareer']);
});

test('a failed or short copy keeps the earlier folder in use, leaves no half-copy, and works next time', () => {
  earlierCareers();
  for (const broken of [
    { ...fs, cpSync() { const e = new Error('no space left'); e.code = 'ENOSPC'; throw e; } },
    { ...fs, cpSync(from, to, options) { fs.cpSync(from, to, options); fs.writeFileSync(path.join(to, 'careers/one.hdcareer'), '{'); } },
    { ...fs, renameSync() { throw new Error('in use'); } },
  ]) {
    const result = adoptEarlierFolder(now, broken);
    assert.equal(result.root, before);
    assert.match(result.problem, /still using the first folder/);
    assert.equal(fs.existsSync(path.join(now, 'Saves')), false);
    assert.equal(fs.existsSync(path.join(now, 'Saves.incoming')), false);
    assert.equal(read(path.join(before, 'Saves/careers/one.hdcareer')), '{"career":1}');
  }
  // A start that was cut short leaves its half-copy behind; the next one begins again.
  write(path.join(now, 'Saves.incoming/careers/one.hdcareer'), '{');
  assert.deepEqual(adoptEarlierFolder(now), { root: now, from: before });
  assert.equal(read(path.join(now, 'Saves/careers/one.hdcareer')), '{"career":1}');
});
