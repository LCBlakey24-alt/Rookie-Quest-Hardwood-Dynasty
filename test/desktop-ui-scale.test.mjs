import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const { autoScale, maxScale, normalise, scaleState } = createRequire(import.meta.url)('../desktop/uiScale.cjs');
const size = (width, height) => ({ width, height });

test('Auto leaves 1080p and smaller windows alone', () => {
  for (const window of [size(1920, 1080), size(1600, 900), size(1280, 800), size(1280, 720), size(1920, 1200)]) {
    assert.equal(autoScale(window), 1, JSON.stringify(window));
  }
});

test('Auto keeps the 1080p layout on larger screens', () => {
  assert.equal(autoScale(size(2560, 1440)), 1.33);
  assert.equal(autoScale(size(3840, 2160)), 2);
  // Ultrawide: the height decides, so the layout gains width rather than losing height.
  assert.equal(autoScale(size(3440, 1440)), 1.33);
  assert.equal(autoScale(size(2560, 1080)), 1);
  assert.equal(autoScale(size(7680, 4320)), 3, 'capped');
  assert.equal(autoScale(size(3840, 2159)), 2, 'a pixel short of 4K is still 200%');
  assert.equal(maxScale(size(2560, 1439)), 2);
  for (const window of [size(2560, 1440), size(3440, 1440), size(3840, 2160), size(2200, 1300)]) {
    const scale = autoScale(window);
    assert.ok(window.width / scale >= 1910 && window.height / scale >= 1074, 'as much room as 1080p, to within rounding');
  }
});

test('a chosen scale cannot leave less room than the smallest supported window', () => {
  assert.equal(maxScale(size(1920, 1080)), 1.5);
  assert.equal(maxScale(size(1280, 720)), 1);
  assert.equal(maxScale(size(1024, 768)), 1, 'a too-small screen still gets 100%');
  assert.deepEqual(scaleState(2, size(1920, 1080)), { setting: 2, applied: 1.5, max: 1.5, choices: [1, 1.1, 1.25, 1.5] });
  assert.deepEqual(scaleState(1.25, size(2560, 1440)), { setting: 1.25, applied: 1.25, max: 2, choices: [1, 1.1, 1.25, 1.5, 1.75, 2] });
  assert.deepEqual(scaleState('auto', size(2560, 1440)), { setting: 'auto', applied: 1.33, max: 2, choices: [1, 1.1, 1.25, 1.5, 1.75, 2] });
});

test('unknown, damaged or missing settings mean Auto', () => {
  for (const value of [undefined, null, 'auto', 'huge', 0, -1, 1.3, 99, NaN, {}, '']) assert.equal(normalise(value), 'auto', String(value));
  assert.equal(normalise(1.5), 1.5);
  assert.equal(normalise('1.25'), 1.25);
  assert.equal(scaleState('auto', null).applied, 1);
  assert.equal(scaleState('auto', size(0, 0)).applied, 1);
});
