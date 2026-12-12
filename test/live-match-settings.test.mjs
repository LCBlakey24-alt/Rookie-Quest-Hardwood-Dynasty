import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { playbackSpeed, playbackSpeeds, displayMatchClock, nextPlanAdjustment, recoverPlanAdjustment, noAdjustment } =
  await server.ssrLoadModule('/src/game/liveMatchSettings.ts');
const { startLiveCoaching, tickLiveCoaching, previewLiveAdjustment, validLiveCoaching } = await server.ssrLoadModule('/src/game/liveCoaching.ts');
const { startMatch } = await server.ssrLoadModule('/src/game/simulateGame.ts');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { defaultTactics } = await server.ssrLoadModule('/src/game/tactics.ts');
const { createSeededRng } = await server.ssrLoadModule('/src/game/rng.ts');

test('playback tiers keep events in order and the displayed clock descends within each match minute', () => {
  assert.equal(playbackSpeed('Normal'), 'Medium');
  assert.equal(playbackSpeed('Fast'), 'Fast');
  for (const key of ['event', 'gap', 'grouped']) {
    assert.ok(playbackSpeeds.Fast[key] < playbackSpeeds.Medium[key] && playbackSpeeds.Medium[key] < playbackSpeeds.Slow[key]);
  }
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => displayMatchClock(9, n, 4)), ['10:00','9:45','9:30','9:15','9:00']);
  assert.equal(displayMatchClock(0, 0, 0), '0:00');
});

test('unfamiliar changes stack only when applied and settle; returning to the original plan is free', () => {
  const a = { ...defaultTactics, offensiveFocus: 'Inside', setPlay: 'High Pick-and-Roll', defensiveStyle: 'Zone' };
  const b = { ...defaultTactics, offensiveFocus: 'Three-Point Heavy', setPlay: 'Corner Kickout', defensiveStyle: 'Press' };
  const first = nextPlanAdjustment(defaultTactics, defaultTactics, a, noAdjustment, 'High Pick-and-Roll');
  assert.deepEqual(first, { attack: 2, defence: 2 });
  const second = nextPlanAdjustment(defaultTactics, a, b, recoverPlanAdjustment(first), 'High Pick-and-Roll');
  assert.deepEqual(second, { attack: 5, defence: 3 });
  assert.deepEqual(nextPlanAdjustment(defaultTactics, b, defaultTactics, second), noAdjustment);
  assert.deepEqual(nextPlanAdjustment(defaultTactics, b, b, noAdjustment), noAdjustment);
});

test('quarter adjustments take effect when play resumes, survive a save, and expire', () => {
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true });
  const rng = createSeededRng(672);
  let live = startLiveCoaching(match, 'home');
  for (let i = 0; i < 10; i++) live = tickLiveCoaching(match, live, rng);
  const changed = { ...live, tactics: { ...live.tactics, defensiveStyle: 'Press', setPlay: 'Corner Kickout' } };
  assert.equal(changed.periods.length, 1);
  assert.deepEqual(previewLiveAdjustment(match, changed), { attack: 2, defence: 2 });
  const next = tickLiveCoaching(match, changed, rng);
  assert.equal(next.periods.length, 2);
  assert.deepEqual(next.periods[0], live.periods[0]);
  assert.ok(next.lastMinute.events.some(({ line }) => line.startsWith('Q2') && line.includes('unfamiliar')));
  const restored = JSON.parse(JSON.stringify(next));
  assert.equal(validLiveCoaching(restored, match, match.home.team.id), true);
  assert.deepEqual(previewLiveAdjustment(match, restored), { attack: 1, defence: 1 });
  assert.deepEqual(tickLiveCoaching(match, restored, rng).adjustment, noAdjustment);
  assert.equal(match.home.tactics.setPlay, undefined);
  delete restored.adjustment;
  assert.equal(validLiveCoaching(restored, match, match.home.team.id), true);
  assert.equal(tickLiveCoaching(match, restored, rng).adjustment, undefined);
});

test('unfamiliar attack reduces actual shot quality against the same defence and RNG', () => {
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true });
  const base = startLiveCoaching(match, 'home');
  const tactics = { ...base.tactics, offensiveFocus: 'Inside', setPlay: 'High Pick-and-Roll' };
  let lower = 0;
  for (let seed = 1; seed < 12; seed++) {
    const first = tickLiveCoaching(match, { ...base, tactics }, createSeededRng(seed)).periods[0];
    const familiar = tickLiveCoaching(match, { ...base, tactics, adjustment: undefined }, createSeededRng(seed)).periods[0];
    const expected = (p) => p.homeBoxScore.flatMap((row) => Object.values(row.shooting.quality ?? {})).reduce((sum, zone) => sum + zone.expectedMakes, 0);
    if (expected(first) < expected(familiar)) lower++;
  }
  assert.ok(lower > 5, `lower shot quality in ${lower} seeds`);
});
