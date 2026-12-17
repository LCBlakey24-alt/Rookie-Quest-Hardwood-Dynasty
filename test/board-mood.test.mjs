import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { describeBoardMood } = await vite.ssrLoadModule('/src/game/boardConfidence.ts');

test('board mood follows the confidence level, so a high figure never reads as a worry', () => {
  assert.deepEqual(describeBoardMood(80), { label: 'Secure', tone: 'positive' });
  assert.deepEqual(describeBoardMood(90), { label: 'Delighted', tone: 'positive' });
  assert.deepEqual(describeBoardMood(55), { label: 'Stable', tone: 'positive' });
  assert.deepEqual(describeBoardMood(40), { label: 'Watching closely', tone: 'warning' });
  assert.deepEqual(describeBoardMood(20), { label: 'Under pressure', tone: 'warning' });
});

test('a formal board review overrides the level', () => {
  assert.deepEqual(describeBoardMood(80, 'Warning'), { label: 'Board warning', tone: 'warning' });
  assert.deepEqual(describeBoardMood(80, 'Review'), { label: 'Under review', tone: 'warning' });
  assert.deepEqual(describeBoardMood(30, 'Praised'), { label: 'Delighted', tone: 'positive' });
  assert.deepEqual(describeBoardMood(30, 'Settling in'), { label: 'Settling in', tone: 'positive' });
  assert.deepEqual(describeBoardMood(70, 'Secure'), { label: 'Secure', tone: 'positive' });
});
