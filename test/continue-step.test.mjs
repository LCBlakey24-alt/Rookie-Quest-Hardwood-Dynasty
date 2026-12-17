import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { nextContinueStep } = await vite.ssrLoadModule('/src/game/continueStep.ts');

const base = { outOfWork: false, matchPending: false, hasFixture: true, hasPlayoffFixture: false,
  matchDay: false, regularGamesLeft: 40, championDecided: false, view: 'Roster' };

test('Continue advances preparation days, then takes you to the game', () => {
  assert.equal(nextContinueStep(base), 'advance');
  assert.equal(nextContinueStep({ ...base, matchDay: true }), 'match-day');
  assert.equal(nextContinueStep({ ...base, matchDay: true, view: 'Dashboard' }), 'match-day');
  const playoff = { ...base, hasFixture: false, hasPlayoffFixture: true, regularGamesLeft: 0 };
  assert.equal(nextContinueStep(playoff), 'advance');
  assert.equal(nextContinueStep({ ...playoff, matchDay: true }), 'playoff-game');
  assert.equal(nextContinueStep({ ...playoff, matchDay: true, view: 'Playoffs' }), null);
});

test('after your games, Continue leads through the rest of the season without repeating the open page', () => {
  const done = { ...base, hasFixture: false };
  assert.equal(nextContinueStep(done), 'finish-league');
  assert.equal(nextContinueStep({ ...done, regularGamesLeft: 0 }), 'playoffs');
  assert.equal(nextContinueStep({ ...done, regularGamesLeft: 0, view: 'Playoffs' }), null);
  assert.equal(nextContinueStep({ ...done, regularGamesLeft: 0, championDecided: true }), 'summary');
  assert.equal(nextContinueStep({ ...done, regularGamesLeft: 0, championDecided: true, view: 'Summary' }), null);
});

test('a match in progress or a dismissed GM leaves the main action to that screen', () => {
  assert.equal(nextContinueStep({ ...base, matchPending: true }), null);
  assert.equal(nextContinueStep({ ...base, outOfWork: true }), null);
});
