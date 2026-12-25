import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { releaseNotes } from '../src/data/releaseNotes.ts';

test('release notes match the web and desktop version and have bounded pages', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
  const desktop = JSON.parse(readFileSync(new URL('../desktop/package.json', import.meta.url)));
  assert.equal(releaseNotes[0].version, pkg.version);
  assert.equal(desktop.version, pkg.version);
  for (const path of ['../package-lock.json', '../desktop/package-lock.json']) {
    const lock = JSON.parse(readFileSync(new URL(path, import.meta.url)));
    assert.equal(lock.version, pkg.version);
    assert.equal(lock.packages[''].version, pkg.version);
  }
  const versions = new Set();
  for (const release of releaseNotes) {
    assert.match(release.version, /^\d+\.\d+\.\d+$/);
    assert.ok(!versions.has(release.version));
    versions.add(release.version);
    assert.match(release.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(release.title && release.pages.length);
    for (const page of release.pages) {
      assert.ok(page.title && page.changes.length >= 1 && page.changes.length <= 5);
      assert.ok(page.changes.every(item => item.trim().length > 0));
    }
  }
});
