import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { nextContinueStep } = await vite.ssrLoadModule('/src/game/continueStep.ts');

const base = { outOfWork: false, matchPending: false, hasFixture: true, hasPlayoffFixture: false,
  matchDay: false, meetingDue: false, regularGamesLeft: 40, championDecided: false, view: 'Roster' };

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

test('when the demo is over, Continue leads to its report and nothing moves the career on', () => {
  for (const state of [base, { ...base, matchDay: true }, { ...base, meetingDue: true }, { ...base, hasFixture: false }]) {
    assert.equal(nextContinueStep({ ...state, demoOver: true }), 'demo-report');
    assert.equal(nextContinueStep({ ...state, demoOver: true, view: 'Dashboard' }), null);
    assert.equal(nextContinueStep({ ...state, demoOver: false }), nextContinueStep(state));
  }
  // The last demo game is finished first if it is still being played.
  assert.equal(nextContinueStep({ ...base, demoOver: true, matchPending: true }), null);
});

test('a match in progress or a dismissed GM leaves the main action to that screen', () => {
  assert.equal(nextContinueStep({ ...base, matchPending: true }), null);
  assert.equal(nextContinueStep({ ...base, outOfWork: true }), null);
});

test('Continue opens a booked meeting that is due instead of advancing past it', () => {
  const due = { ...base, meetingDue: true };
  assert.equal(nextContinueStep(due), 'meeting');
  assert.equal(nextContinueStep({ ...due, view: 'Dashboard' }), 'meeting');
  // On the meeting's own page the decision belongs to its buttons: attend, delegate, cancel or skip.
  assert.equal(nextContinueStep({ ...due, view: 'Board & Finance' }), null);
  const playoff = { ...due, hasFixture: false, hasPlayoffFixture: true, regularGamesLeft: 0 };
  assert.equal(nextContinueStep(playoff), 'meeting');
  // Once the slots are used up the game comes first, and nothing is offered while out of work or mid-match.
  assert.equal(nextContinueStep({ ...due, matchDay: true }), 'match-day');
  assert.equal(nextContinueStep({ ...due, outOfWork: true }), null);
  assert.equal(nextContinueStep({ ...due, matchPending: true }), null);
  assert.equal(nextContinueStep({ ...due, hasFixture: false }), 'finish-league');
});
