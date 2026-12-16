import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const { createProblemLog, MAX_ENTRY, MAX_FILE } = createRequire(import.meta.url)('../desktop/problemLog.cjs');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-problems-Zoë-測試-'));
const at = iso => () => new Date(iso);

test('a problem is appended with its time, kind and build details', () => {
  const root = temp();
  const log = createProblemLog(root, { now: at('2026-12-16T09:00:00Z'), details: { Version: '0.1.0', Platform: 'win32' } });
  assert.deepEqual(log.record('screen', 'Error: first\n    at one'), { ok: true, file: path.join(root, 'Logs', 'problems.log') });
  log.record('screen', 'Error: second');
  const text = fs.readFileSync(log.file, 'utf8');
  assert.match(text, /^==== 2026-12-16T09:00:00\.000Z \| screen\nVersion: 0\.1\.0\nPlatform: win32\nError: first\n {4}at one\n\n/);
  assert.equal(text.match(/^====/gm).length, 2, 'the second problem is added, not written over the first');
  assert.ok(text.indexOf('first') < text.indexOf('second'));
});

test('control characters, Windows line endings and oversized entries are tidied', () => {
  const log = createProblemLog(temp());
  log.record('bad\nkind ==== <script>', 'one\r\ntwo\u0000\u0007\u001b[31m\tend' + 'x'.repeat(MAX_ENTRY * 2));
  const text = fs.readFileSync(log.file, 'utf8');
  assert.match(text.split('\n')[0], /\| badkind  script$/);
  assert.ok(text.includes('one\ntwo[31m\tend'));
  assert.ok(text.length < MAX_ENTRY + 200);
});

test('the log is rolled over once, so it cannot fill the disk', () => {
  const log = createProblemLog(temp());
  fs.mkdirSync(log.dir, { recursive: true });
  fs.writeFileSync(log.file, 'a'.repeat(MAX_FILE + 1));
  fs.writeFileSync(path.join(log.dir, 'problems.old.log'), 'stale');
  log.record('screen', 'after rollover');
  assert.equal(fs.statSync(path.join(log.dir, 'problems.old.log')).size, MAX_FILE + 1);
  assert.match(fs.readFileSync(log.file, 'utf8'), /after rollover/);
  assert.ok(fs.statSync(log.file).size < 500);
});

test('a log that cannot be written reports it instead of throwing', () => {
  const root = temp();
  const failing = { ...fs, appendFileSync() { throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); } };
  const result = createProblemLog(root, { fsImpl: failing }).record('screen', 'x');
  assert.equal(result.ok, false);
  assert.equal(result.code, 'ENOSPC');
  assert.match(result.message, /could not be saved/);
});
