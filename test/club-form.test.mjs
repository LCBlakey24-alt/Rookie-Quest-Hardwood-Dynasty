import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { clubForm } = await vite.ssrLoadModule('/src/game/clubForm.ts');

const game = (homeTeamId, awayTeamId, homeScore, awayScore) => ({
  homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId: homeScore > awayScore ? homeTeamId : awayTeamId,
});

test('the form panel has no made-up averages before the club plays', () => {
  assert.deepEqual(clubForm('a', [game('b','c',101,95)]),
    { games: [], wins: 0, losses: 0, scored: undefined, allowed: undefined });
});

test('form keeps the five latest actual matches, including reversed, neutral and repeat fixtures without IDs', () => {
  const games = Object.freeze([
    game('a','c',51,100), game('a','b',77,89), game('c','a',96,108), game('a','b',93,91),
    game('c','a',87,84), game('b','c',85,90), { ...game('b','a',89,96), neutralVenue: true },
  ]);
  const form = clubForm('a', games);
  assert.deepEqual(form.games.map(g => g.opponentId), ['b','c','b','c','b']);
  assert.equal(form.games[0].game, games[6]);
  assert.equal(form.games[4].game, games[1]);
  assert.deepEqual(form.games.map(g => g.venue), ['Neutral','Away','Home','Away','Home']);
  assert.deepEqual([form.wins, form.losses, form.scored, form.allowed], [3, 2, '91.6', '90.4']);
});
