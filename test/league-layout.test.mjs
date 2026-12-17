import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { leagueTableGroups, tableZone } = await vite.ssrLoadModule('/src/game/leagueTable.ts');
const { bsblPlayoffView, plannedStages, seriesPlayoffView, tableQualifiers } = await vite.ssrLoadModule('/src/game/playoffView.ts');

// Fictional clubs, ranked by the order given.
const row = (id, wins) => ({ teamId: id, teamName: `Club ${id}`, shortName: id.slice(0, 3).toUpperCase(), nation: 'England', primaryColor: '#123456',
  played: 20, wins, losses: 20 - wins, pointsFor: 1600 + wins, pointsAgainst: 1600, pointDifference: wins, winPercentage: wins / 20 });
const table = (n) => Array.from({ length: n }, (_, i) => row(`club-${String(i + 1).padStart(2, '0')}`, 20 - i));
const zones = (league, rows) => rows.map((_, i) => tableZone(league, rows, i, rows));

test('every league marks the same kinds of table zone from its own rules', () => {
  assert.deepEqual(zones('BSBL', table(12)).slice(7, 9), ['Playoffs', 'Outside']);
  assert.deepEqual(zones('NABL', table(15)).slice(5, 11), ['Playoffs', 'Play-In', 'Play-In', 'Play-In', 'Play-In', 'Outside']);
  const ibl = zones('IBL', table(18));
  assert.deepEqual([ibl[7], ibl[8], ibl[16], ibl[17]], ['Playoffs', 'Outside', 'Relegation', 'Relegation']);
  const ib2 = zones('IB2', table(18));
  assert.deepEqual([ib2[0], ib2[8], ib2[9]], ['Promotion', 'Promotion playoffs', 'Outside']);
  assert.deepEqual(zones('FPL', table(16)).slice(5, 11), ['Playoffs', 'Play-In', 'Play-In', 'Play-In', 'Play-In', 'Outside']);
});

test('the League page shows one table, or one per NABL conference or JPL division', () => {
  assert.equal(leagueTableGroups('BSBL', table(12)).length, 1);
  const east = table(15), west = table(15).map((r) => ({ ...r, teamId: `w-${r.teamId}` }));
  assert.deepEqual(leagueTableGroups('NABL', [], { East: east, West: west }).map((g) => g.name), ['East Conference', 'West Conference']);
  assert.deepEqual(leagueTableGroups('JPL', table(4)).map((g) => g.name), ['East Division', 'West Division']);
});

test('the BSBL bracket lists all three stages before any game is played', () => {
  const view = bsblPlayoffView(table(12), []);
  assert.deepEqual(view.stages.map((s) => [s.title, s.ties.length]), [['Quarter-Finals', 4], ['Semi-Finals', 0], ['Final', 0]]);
  assert.equal(view.next, 'Quarter-Finals');
  assert.equal(view.seeds.length, 8);
  assert.equal(view.champion, null);
});

test('a series bracket shows later stages as locked and counts clubs that enter after the Play-In', () => {
  const rows = table(16);
  const seed = (i) => ({ seed: i + 1, standing: rows[i] });
  const post = { round: 'Play-In · Opening games', champion: null, runnerUp: null, next: [{ id: 'g1', round: 31, homeTeamId: rows[6].teamId, awayTeamId: rows[7].teamId }],
    series: [{ id: 'pi-upper', label: 'Play-In · Opening games', home: seed(6), away: seed(7), wins: [0, 0], bestOf: 1 },
      { id: 'pi-lower', label: 'Play-In · Opening games', home: seed(8), away: seed(9), wins: [1, 0], bestOf: 1, winner: seed(8) }] };
  const view = seriesPlayoffView(post, plannedStages('FPL'), tableQualifiers('FPL', [{ rows }], rows));
  assert.deepEqual(view.stages.map((s) => s.title), ['Play-In · Opening games', 'Play-In · Final seed', 'Quarterfinals', 'Semifinals', 'FPL Finals']);
  assert.deepEqual(view.stages.slice(1).map((s) => s.ties.length), [0, 0, 0, 0]);
  assert.equal(view.seeds.length, 10);
  assert.equal(view.seeds[0].seed, 1);
  assert.ok(view.eliminated.has(rows[9].teamId));
  assert.equal(view.stages[0].ties[0].nextHost, rows[6].shortName);
  assert.equal(view.next, 'Play-In · Opening games');
});
