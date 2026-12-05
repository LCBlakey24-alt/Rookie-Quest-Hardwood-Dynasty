import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: "custom", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());

const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { createDefaultRotation, resolveGameRotation } = await server.ssrLoadModule('/src/game/rotation.ts');
const { calculateWinProbability } = await server.ssrLoadModule('/src/game/winProbability.ts');
const { simulateGame } = await server.ssrLoadModule('/src/game/simulateGame.ts');
const { createSeededRng } = await server.ssrLoadModule('/src/game/rng.ts');
const get = (id) => teams.find((team) => team.id === id);
const bristol = get('bristol-breakers');
const london = get('london-lionsgate');
const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);
const customMinutes = [30, 28, 27, 28, 29, 18, 17, 13, 7, 3];
const plan = createDefaultRotation(bristol).map((entry, index) => ({ ...entry, minutes: customMinutes[index] }));
const swapped = plan.map((entry) => ({
  ...entry,
  minutes: entry.playerId === 'bristol-1' ? 14 : entry.playerId === 'bristol-6' ? 34 : entry.minutes,
}));

test('every stock rotation totals 200 and keeps five starters', () => {
  for (const team of teams) {
    const rotation = createDefaultRotation(team);
    assert.equal(total(rotation, 'minutes'), 200, team.id);
    assert.equal(rotation.filter((entry) => entry.isStarter).length, 5, team.id);
    assert.ok(rotation.every((entry) => Number.isInteger(entry.minutes) && entry.minutes >= 0 && entry.minutes <= 48), team.id);
  }
});

test('tip-off balances incomplete plans without mutating the saved rotation', () => {
  const under = plan.map((entry, i) => ({ ...entry, minutes: i === 9 ? 0 : entry.minutes - 3 }));
  const original = structuredClone(under);
  const actual = resolveGameRotation(bristol, under);
  assert.equal(total(actual, 'minutes'), 200);
  assert.deepEqual(under, original);
  assert.equal(actual.at(-1).minutes, 0);
  assert.deepEqual(resolveGameRotation(bristol, plan), plan);
  assert.equal(total(resolveGameRotation(bristol, plan.map((p) => ({ ...p, minutes: 0 }))), 'minutes'), 200);
  const short = plan.map((entry, i) => ({ ...entry, minutes: i < 4 ? 48 : 0 }));
  const emergency = resolveGameRotation(bristol, short);
  assert.equal(total(emergency, 'minutes'), 200);
  assert.ok(emergency.every(({ minutes }) => minutes <= 48));
});

test('moving Bristol minutes from Mercer to Voss changes odds and results across fixed seeds', () => {
  const homeOdds = (rotation) => calculateWinProbability(bristol, london, { homeRotation: rotation }).homeWinProbability;
  assert.ok(homeOdds(plan) > homeOdds(swapped));
  const outcome = (rotation, seed) => simulateGame(bristol, london, { homeRotation: rotation, rng: createSeededRng(seed) });
  let originalWins = 0;
  let swappedWins = 0;
  for (let seed = 1; seed <= 300; seed++) {
    originalWins += Number(outcome(plan, seed).winnerTeamId === bristol.id);
    swappedWins += Number(outcome(swapped, seed).winnerTeamId === bristol.id);
  }
  assert.ok(originalWins > swappedWins, `original ${originalWins}, changed ${swappedWins}`);
  const report = outcome(swapped, 22).homeBoxScore;
  const starter = report.find((player) => player.playerId === 'bristol-1');
  const bench = report.find((player) => player.playerId === 'bristol-6');
  assert.deepEqual([starter.minutes, starter.isStarter, bench.minutes, bench.isStarter], [14, true, 34, false]);
});

test('both box scores match the scoreboard and minutes for every pairing over multiple seeds', () => {
  for (const [i, home] of teams.entries()) {
    for (const away of teams.slice(i + 1)) {
      for (const seed of [1, 7, 22, 55, 99, 2048]) {
        const game = simulateGame(home, away, { rng: createSeededRng(seed) });
        for (const [score, rows] of [[game.homeScore, game.homeBoxScore], [game.awayScore, game.awayBoxScore]]) {
          assert.equal(total(rows, 'points'), score);
          assert.equal(total(rows, 'minutes'), 200);
          assert.equal(rows.filter((row) => row.isStarter).length, 5);
          assert.ok(rows.every((row) => Number.isInteger(row.points) && row.points >= 0));
        }
      }
    }
  }
});
