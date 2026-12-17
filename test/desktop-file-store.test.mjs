import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createFileStore, isSaveKey, keyToFileName, fileNameToKey, failure } = require('../desktop/fileStore.cjs');

function tempRoot(label = 'store') {
  // Non-ASCII on purpose: Windows profiles often contain accented or CJK names.
  return fs.mkdtempSync(path.join(os.tmpdir(), `hardwood-${label}-Zoë-測試-`));
}

const row = (id, revision = 1, latest = 'packed-save') => ({
  id, revision, name: 'Fictional Test Career', teamId: 'bristol-breakers', club: 'Bristol', season: 1,
  phase: 'Regular Season', savedAt: '2026-12-13T09:00:00.000Z', latest,
});

test('save keys map to reversible lowercase file names', () => {
  for (const key of ['hoop-dynasty-manager-save-v1', 'hardwood-solo-v1:AbC-123', 'hardwood-solo-v1:ünïcødé']) {
    const name = keyToFileName(key);
    assert.match(name, /^[a-z0-9._~-]+$/);
    assert.equal(fileNameToKey(name), key);
  }
  assert.notEqual(keyToFileName('hardwood-solo-v1:A'), keyToFileName('hardwood-solo-v1:a'));
  assert.equal(isSaveKey('hoop-dynasty-manager-save-v1-backup'), true);
  assert.equal(isSaveKey('hoop-dynasty-motion-mode'), false);
});

test('values persist across a restart, saves as files and preferences in settings.json', () => {
  const root = tempRoot();
  const first = createFileStore(root);
  assert.deepEqual(first.loadKeyValues().entries, {});
  assert.deepEqual(first.setValue('hoop-dynasty-manager-save-v1', 'career-v1'), { ok: true });
  assert.deepEqual(first.setValue('hoop-dynasty-motion-mode', 'Reduced'), { ok: true });
  assert.deepEqual(first.setValue('hardwood-solo-v1:p1', '{"id":"p1"}'), { ok: true });

  assert.ok(fs.existsSync(path.join(root, 'Saves', 'slots', 'hoop-dynasty-manager-save-v1.hdsave')));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'settings.json'), 'utf8')), { 'hoop-dynasty-motion-mode': 'Reduced' });

  const reopened = createFileStore(root).loadKeyValues();
  assert.deepEqual(reopened.entries, {
    'hoop-dynasty-motion-mode': 'Reduced',
    'hoop-dynasty-manager-save-v1': 'career-v1',
    'hardwood-solo-v1:p1': '{"id":"p1"}',
  });
  assert.deepEqual(reopened.problems, []);
});

test('overwrites keep the previous version and leave no temporary files', () => {
  const root = tempRoot();
  const store = createFileStore(root);
  store.loadKeyValues();
  store.setValue('hoop-dynasty-manager-save-v1', 'week-1');
  store.setValue('hoop-dynasty-manager-save-v1', 'week-2');
  const file = path.join(root, 'Saves', 'slots', 'hoop-dynasty-manager-save-v1.hdsave');
  assert.equal(fs.readFileSync(file, 'utf8'), 'week-2');
  assert.equal(fs.readFileSync(file + '.prev', 'utf8'), 'week-1');
  assert.deepEqual(fs.readdirSync(path.dirname(file)).filter(n => n.endsWith('.tmp')), []);
});

test('a crash mid-write leaves the old save readable and the leftover is swept on start-up', () => {
  const root = tempRoot();
  const store = createFileStore(root);
  store.loadKeyValues();
  store.setValue('hoop-dynasty-manager-save-v1', 'good-save');
  const slots = path.join(root, 'Saves', 'slots');
  fs.writeFileSync(path.join(slots, 'hoop-dynasty-manager-save-v1.hdsave.999-1.tmp'), 'half-writ');
  const reopened = createFileStore(root).loadKeyValues();
  assert.equal(reopened.entries['hoop-dynasty-manager-save-v1'], 'good-save');
  assert.deepEqual(fs.readdirSync(slots).filter(n => n.endsWith('.tmp')), []);
});

test('a failed write reports a clear reason and never replaces the existing file', () => {
  const root = tempRoot();
  const store = createFileStore(root);
  store.loadKeyValues();
  store.setValue('hoop-dynasty-manager-save-v1', 'safe');
  const full = { ...fs, writeFileSync: () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); } };
  const failing = createFileStore(root, full);
  const result = failing.setValue('hoop-dynasty-manager-save-v1', 'lost');
  assert.equal(result.ok, false);
  assert.equal(result.name, 'QuotaExceededError');
  assert.match(result.message, /disk is full/i);
  assert.equal(fs.readFileSync(path.join(root, 'Saves', 'slots', 'hoop-dynasty-manager-save-v1.hdsave'), 'utf8'), 'safe');
  assert.deepEqual(fs.readdirSync(path.join(root, 'Saves', 'slots')).filter(n => n.endsWith('.tmp')), []);
  assert.equal(failure(Object.assign(new Error('x'), { code: 'EACCES' })).name, 'InvalidStateError');
});

test('removing a slot keeps a recoverable copy without resurrecting it on start-up', () => {
  const root = tempRoot();
  const store = createFileStore(root);
  store.loadKeyValues();
  store.setValue('hoop-dynasty-manager-save-v1-backup', 'one');
  store.setValue('hoop-dynasty-manager-save-v1-backup', 'two');
  assert.deepEqual(store.removeValue('hoop-dynasty-manager-save-v1-backup'), { ok: true });
  const file = path.join(root, 'Saves', 'slots', 'hoop-dynasty-manager-save-v1-backup.hdsave');
  assert.equal(fs.readFileSync(file + '.deleted', 'utf8'), 'two');
  assert.equal(createFileStore(root).loadKeyValues().entries['hoop-dynasty-manager-save-v1-backup'], undefined);
});

test('unreadable settings are kept aside and the previous good copy is used', () => {
  const root = tempRoot();
  const store = createFileStore(root);
  store.loadKeyValues();
  store.setValue('hoop-dynasty-focus-mode', 'League');
  store.setValue('hoop-dynasty-focus-mode', 'My Team');
  fs.writeFileSync(path.join(root, 'settings.json'), '{not json');
  const reopened = createFileStore(root).loadKeyValues();
  assert.equal(reopened.entries['hoop-dynasty-focus-mode'], 'League');
  assert.equal(reopened.problems.length, 1);
  assert.ok(fs.readdirSync(root).some(n => n.startsWith('settings.json.unreadable-')));
});

test('named careers: add, list, checkpoint, select and delete', () => {
  const root = tempRoot();
  const { careers } = createFileStore(root);
  assert.deepEqual(careers.list(), { ok: true, value: [] });
  assert.deepEqual(careers.add(row('c-1')), { ok: true, value: undefined });
  assert.equal(careers.add(row('c-1')).name, 'ConstraintError');
  careers.add({ ...row('c-2'), savedAt: '2026-12-14T09:00:00.000Z' });
  assert.deepEqual(careers.list().value.map(c => c.id), ['c-2', 'c-1']);
  assert.equal('latest' in careers.list().value[0], false, 'the menu list does not carry save data');

  careers.put(row('c-1', 2, 'packed-week-2'));
  assert.equal(careers.get('c-1').value.latest, 'packed-week-2');
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'Saves', 'careers', 'c-1.hdcareer.prev'), 'utf8')).revision, 1);

  assert.deepEqual(careers.getCurrent(), { ok: true, value: null });
  careers.setCurrent('c-1');
  assert.equal(createFileStore(root).careers.getCurrent().value, 'c-1');
  careers.setCurrent(null);
  assert.equal(careers.getCurrent().value, null);

  careers.remove('c-2');
  assert.deepEqual(careers.list().value.map(c => c.id), ['c-1']);
  assert.ok(fs.existsSync(path.join(root, 'Saves', 'careers', 'c-2.hdcareer.deleted')));
  assert.equal(careers.get('c-2').value, null);
});

test('career ids cannot escape the save folder and damaged files are reported', () => {
  const root = tempRoot();
  const { careers } = createFileStore(root);
  for (const id of ['../escape', 'a/b', '', 'x'.repeat(65)]) {
    assert.equal(careers.get(id).ok, false);
    assert.equal(careers.put({ ...row('ok'), id }).ok, false);
  }
  careers.add(row('c-3'));
  fs.writeFileSync(path.join(root, 'Saves', 'careers', 'c-3.hdcareer'), '{"broken"');
  const read = careers.get('c-3');
  assert.equal(read.ok, false);
  assert.match(read.message, /previous copy/);
  const [card] = careers.list().value;
  assert.equal(card.damaged, true);
  assert.equal(card.backupAt, undefined);
  assert.equal(careers.previous('../escape').ok, false);
});

test('damaged and missing desktop careers expose only their own retained copy without writing to either file', () => {
  const root = tempRoot();
  const { careers } = createFileStore(root);
  const file = path.join(root, 'Saves', 'careers', 'c-4.hdcareer');
  careers.add(row('c-4'));
  careers.put(row('c-4', 2, 'second'));
  careers.add(row('healthy'));
  fs.writeFileSync(file, '{');
  const cards = careers.list().value;
  assert.equal(cards.length, 2);
  const broken = cards.find(c => c.id === 'c-4');
  assert.ok(broken.damaged && !('latest' in broken));
  assert.equal(broken.backupAt, row('c-4').savedAt);
  assert.deepEqual(careers.previous('c-4').value, row('c-4'));
  assert.equal(fs.readFileSync(file, 'utf8'), '{');
  fs.unlinkSync(file);
  assert.equal(careers.list().value.filter(c => c.damaged).length, 1);
  fs.writeFileSync(file + '.prev', JSON.stringify(row('healthy')));
  assert.equal(careers.previous('c-4').value, null);
  assert.equal(careers.list().value.find(c => c.damaged).backupAt, undefined);
});
