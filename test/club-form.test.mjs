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
    { games: [], wins: 0, losses: 0, scored: undefined, allowed: undefined, leaders: [] });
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

test('the club leaders are the best averages over those games, of people who played in at least half of them', () => {
  const row = (playerId, minutes, points, rebounds, assists, more = {}) => ({ playerId, playerName: playerId.toUpperCase(), teamId: 'a', minutes, points, rebounds, assists, ...more });
  const one = { ...game('a','b',90,80), homeBoxScore: [row('p',30,20,4,9), row('q',28,12,11,2), row('r',0,0,0,0)], awayBoxScore: [row('x',35,40,20,15)] };
  // After one game the numbers are that game's own, and somebody who did not play leads nothing.
  assert.deepEqual(clubForm('a', [one]).leaders, [
    { stat: 'points', playerId: 'p', playerName: 'P', value: '20' }, { stat: 'rebounds', playerId: 'q', playerName: 'Q', value: '11' }, { stat: 'assists', playerId: 'p', playerName: 'P', value: '9' }]);
  // Away from home the club's rows are the visitors'. One big night in three games is not a lead.
  const two = { ...game('b','a',70,75), homeBoxScore: [row('x',35,50,20,15)], awayBoxScore: [row('p',30,10,2,3), row('q',28,14,9,4)] };
  const three = { ...game('a','c',88,82), homeBoxScore: [row('p',31,15,3,6), row('q',20,13,10,3), row('s',12,38,1,0), row('t',0,2,0,0,{ appeared: true })] };
  assert.deepEqual(clubForm('a', [one, two, three]).leaders, [
    { stat: 'points', playerId: 'p', playerName: 'P', value: '15.0' }, { stat: 'rebounds', playerId: 'q', playerName: 'Q', value: '10.0' }, { stat: 'assists', playerId: 'p', playerName: 'P', value: '6.0' }]);
  // In two games, one of them is half.
  assert.equal(clubForm('a', [two, three]).leaders[0].playerId, 's');
  // Older saves without a box score just have no leaders.
  assert.deepEqual(clubForm('a', [game('a','b',90,80)]).leaders, []);
});
