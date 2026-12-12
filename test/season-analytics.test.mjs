import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { simulateGame } = await mod('simulateGame');
const { teamGameLines, teamSeasonProfile, leagueSeasonProfiles, rankAmong, squadImpactBoard, seasonShotProfile } = await mod('seasonAnalytics');
const { BSBL_RULES } = await mod('competitionRules');
const { createSeededRng } = await mod('rng');

const bristol = teams.find((t) => t.id === 'bristol-breakers');
const london = teams.find((t) => t.id === 'london-lionsgate');

const zones = (rim, corner) => ({ rim: [rim, rim + 2], paint: [2, 5], mid: [1, 4], corner: [corner, corner + 1], above: [1, 3] });
const line = (overrides = {}) => ({ zones: zones(3, 2), ft: [4, 6], used: 20, turnovers: 3, oreb: 2, ...overrides });
const row = (teamId, playerId, shooting, rebounds = 6, points = 10) => ({
  playerId, playerName: playerId, teamId, teamName: teamId, minutes: 20, points, rebounds, assists: 2, shooting });
const syntheticGame = (homeScore, awayScore) => ({
  homeTeamId: 'alpha', awayTeamId: 'beta', homeScore, awayScore,
  winnerTeamId: homeScore > awayScore ? 'alpha' : 'beta', matchupLabel: 'x', summary: 'x', topPerformers: [],
  homeBoxScore: [row('alpha', 'a1', line()), row('alpha', 'a2', line({ turnovers: 1 }))],
  awayBoxScore: [row('beta', 'b1', line({ zones: zones(5, 0), oreb: 1 }))],
});

test('team game lines aggregate box shooting without touching the stored results', () => {
  const game = syntheticGame(90, 80);
  const frozen = JSON.stringify(game);
  const [gameLine] = teamGameLines([game], 'alpha');
  assert.equal(JSON.stringify(game), frozen, 'stored result must not be mutated');
  assert.equal(gameLine.win, true);
  assert.equal(gameLine.margin, 10);
  // Two identical home rows except one turnover: zones double, turnovers 3+1.
  assert.deepEqual(gameLine.us.zones.rim, [6, 10]);
  assert.equal(gameLine.us.turnovers, 4);
  assert.equal(gameLine.us.used, 40);
  assert.equal(gameLine.us.oreb, 4);
  // Defensive boards: total rebounds 12 less 4 offensive.
  assert.equal(gameLine.usDreb, 8);
  assert.equal(gameLine.themDreb, 5);
  // A result with no box score (sampled outside score) is skipped, not guessed.
  assert.deepEqual(teamGameLines([{ ...game, homeBoxScore: undefined }], 'alpha'), []);
});

test('the season profile computes the four factors and the game-shape records', () => {
  const games = [syntheticGame(90, 80), syntheticGame(70, 95), syntheticGame(84, 82)];
  const profile = teamSeasonProfile(games, 'alpha');
  assert.equal(profile.games, 3);
  assert.equal(profile.wins, 2);
  assert.deepEqual(profile.margins, [10, -25, 2]);
  assert.deepEqual(profile.closeRecord, [1, 0]);
  assert.deepEqual(profile.blowoutRecord, [0, 1]);
  assert.deepEqual(profile.lastTen, [true, false, true]);
  assert.ok(Math.abs(profile.pointsFor - (90 + 70 + 84) / 3) < 1e-9);
  // Per game the two home rows combine to 18 makes of 40 attempts with 6 threes made.
  assert.ok(Math.abs(profile.attack.efg - 21 / 40) < 1e-9);
  assert.ok(Math.abs(profile.attack.turnoverRate - 4 / 40) < 1e-9);
  assert.ok(Math.abs(profile.attack.orebRate - 4 / (4 + 5)) < 1e-9);
  assert.ok(Math.abs(profile.attack.ftRate - 12 / 40) < 1e-9);
  // Defence mirrors the opponent's attack: 9 of 20 with one three made.
  assert.ok(Math.abs(profile.defence.efg - 9.5 / 20) < 1e-9);
  assert.equal(teamSeasonProfile(games, 'nobody'), null);
});

test('league profiles rank teams in both directions', () => {
  const games = [syntheticGame(90, 80)];
  const profiles = leagueSeasonProfiles(games, [{ id: 'alpha', roster: [] }, { id: 'beta', roster: [] }, { id: 'gamma', roster: [] }]);
  assert.equal(profiles.length, 2, 'a team with no boxed games is omitted');
  assert.equal(rankAmong(profiles, 'alpha', (p) => p.pointsFor), 1);
  assert.equal(rankAmong(profiles, 'beta', (p) => p.pointsFor), 2);
  assert.equal(rankAmong(profiles, 'alpha', (p) => p.pointsAgainst, true), 1);
  assert.equal(rankAmong(profiles, 'gamma', (p) => p.pointsFor), null);
});

test('real fixtures feed the impact board and the season shot profile', () => {
  const results = [];
  for (let i = 0; i < 3; i++) {
    results.push(simulateGame(bristol, london, { competitionRulesId: BSBL_RULES.id, onCourtFatigue: true,
      homeWorkload: {}, awayWorkload: {}, collectImpact: true, collectSpots: true, collectPlaybook: true,
      enablePlaybook: true, rng: createSeededRng(7000 + i) }));
  }
  const frozen = JSON.stringify(results);
  const board = squadImpactBoard(results, bristol);
  assert.ok(board.length >= 5, 'most of the rotation appears');
  assert.ok(board.every((row) => row.tracked === 3));
  assert.ok(board.every((row) => row.createdPerGame >= 0 && row.costPerGame >= 0));
  const sorted = [...board].sort((a, b) => b.netPerGame - a.netPerGame);
  assert.deepEqual(board, sorted, 'rows arrive sorted by net swing');
  const shots = seasonShotProfile(results, bristol.id);
  assert.equal(shots.gamesWithSpots, 3);
  const attempts = Object.values(shots.line.spots ?? {}).reduce((sum, [, taken]) => sum + taken, 0);
  assert.ok(attempts > 100, 'season spots accumulate across fixtures');
  const zoneAttempts = Object.values(shots.line.zones).reduce((sum, [, taken]) => sum + taken, 0);
  assert.ok(zoneAttempts >= attempts, 'every located shot also lives in a zone');
  // An uncoached fixture (no spots, no impact) still adds its zones but no spots.
  const plain = simulateGame(bristol, london, { competitionRulesId: BSBL_RULES.id, onCourtFatigue: true,
    homeWorkload: {}, awayWorkload: {}, rng: createSeededRng(7100) });
  const wider = seasonShotProfile([...results, plain], bristol.id);
  assert.equal(wider.gamesWithSpots, 3);
  assert.ok(Object.values(wider.line.zones).reduce((sum, [, taken]) => sum + taken, 0) > zoneAttempts);
  assert.equal(JSON.stringify(results), frozen, 'analytics never mutate stored results');
});
