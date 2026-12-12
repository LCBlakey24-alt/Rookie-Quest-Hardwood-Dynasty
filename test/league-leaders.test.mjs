import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { aggregatePlayerSeasons, qualifyingGames, leagueLeaders, mvpRace } = await mod('leagueLeaders');

const zones = (rim = 3) => ({ rim: [rim, rim + 2], paint: [1, 2], mid: [0, 1], corner: [1, 2], above: [1, 3] });
const row = (playerId, teamId, { points = 10, rebounds = 4, assists = 3, minutes = 25, shooting = { zones: zones(), ft: [2, 3], used: 10, turnovers: 2, oreb: 1 } } = {}) =>
  ({ playerId, playerName: playerId, teamId, teamName: teamId.toUpperCase(), minutes, points, rebounds, assists, shooting });
const game = (homeRows, awayRows) => ({ homeTeamId: homeRows[0]?.teamId ?? 'h', awayTeamId: awayRows[0]?.teamId ?? 'a',
  homeScore: 90, awayScore: 85, winnerTeamId: homeRows[0]?.teamId ?? 'h', matchupLabel: 'x', summary: 'x', topPerformers: [],
  homeBoxScore: homeRows, awayBoxScore: awayRows });

test('player seasons aggregate across fixtures and follow a traded player to their newest club', () => {
  const results = [
    game([row('ace', 'alpha', { points: 20 })], [row('bob', 'beta')]),
    game([row('bob', 'beta')], [row('ace', 'gamma', { points: 30, rebounds: 8 })]),
  ];
  const lines = aggregatePlayerSeasons(results);
  const ace = lines.find((line) => line.playerId === 'ace');
  assert.equal(ace.games, 2);
  assert.equal(ace.points, 50);
  assert.equal(ace.rebounds, 12);
  assert.equal(ace.teamId, 'gamma', 'the row shows the club of the latest appearance');
  assert.equal(ace.teamName, 'GAMMA');
  // zones(): 6 makes of 13 attempts, 2 threes made, per game.
  assert.equal(ace.fgm, 12);
  assert.equal(ace.fga, 26);
  assert.equal(ace.threesMade, 4);
  // A zero-minute row without the explicit appearance flag does not count a game.
  const ghost = game([{ ...row('ghost', 'alpha', { points: 0, rebounds: 0, assists: 0, minutes: 0 }), shooting: undefined }], [row('bob', 'beta')]);
  assert.equal(aggregatePlayerSeasons([ghost]).some((line) => line.playerId === 'ghost'), false);
});

test('rate leaderboards require half the busiest schedule and sort by per-game value', () => {
  const results = [];
  for (let i = 0; i < 6; i++) results.push(game([row('iron', 'alpha', { points: 18 })], [row('star', 'beta', { points: 31 })]));
  results.push(game([row('cameo', 'alpha', { points: 40 })], [row('star', 'beta', { points: 31 })]));
  const lines = aggregatePlayerSeasons(results);
  assert.equal(qualifyingGames(lines), 4, 'half of the busiest 7-game schedule, rounded up');
  const { scoring, qualifyingGames: needed } = leagueLeaders(results);
  assert.equal(needed, 4);
  assert.ok(!scoring.some((line) => line.playerId === 'cameo'), 'a one-game 40-point cameo does not lead the league');
  assert.equal(scoring[0].playerId, 'star');
  assert.ok(Math.abs(scoring[0].value - 31) < 1e-9);
  assert.equal(scoring[1].playerId, 'iron');
});

test('the MVP race blends production with team success', () => {
  const results = [];
  for (let i = 0; i < 4; i++) {
    results.push(game(
      [row('winner', 'alpha', { points: 20, rebounds: 5, assists: 5 })],
      [row('loser', 'beta', { points: 24, rebounds: 5, assists: 5 })],
    ));
  }
  const standings = [
    { teamId: 'alpha', teamName: 'ALPHA', shortName: 'ALP', played: 4, wins: 4, losses: 0, pointsFor: 360, pointsAgainst: 340, pointDifference: 20 },
    { teamId: 'beta', teamName: 'BETA', shortName: 'BET', played: 4, wins: 0, losses: 4, pointsFor: 340, pointsAgainst: 360, pointDifference: -20 },
  ];
  const race = mvpRace(results, standings);
  assert.equal(race.length, 2);
  // Production: winner 20 + 6 + 8.5 = 34.5 at 100%; loser 38.5 at 0%.
  assert.ok(Math.abs(race.find((c) => c.playerId === 'winner').score - 34.5 * 1.3) < 1e-9);
  assert.ok(Math.abs(race.find((c) => c.playerId === 'loser').score - 38.5 * .7) < 1e-9);
  assert.equal(race[0].playerId, 'winner', 'the better team lifts the race despite fewer raw points');
});
