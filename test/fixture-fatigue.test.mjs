import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { clubFixtureTurnarounds } = await server.ssrLoadModule('/src/game/fixtureCalendar.ts');
const { advancePreparationDay, defaultRoutine, MATCH_DAY, prepareForMatch, recommendLineup, resolveLineup } = await server.ssrLoadModule('/src/game/managerRoutine.ts');
const { createDefaultRotation, getTotalRotationMinutes } = await server.ssrLoadModule('/src/game/rotation.ts');
const { competitions, fixturesForLeague } = await server.ssrLoadModule('/src/data/competitions.ts');
const base = competitions.NABL.teams[0];
const tiredTeam = { ...base, roster: base.roster.map((p) => ({ ...p, fatigue: 55, injury: null })) };

test('only actual regular-season fixture IDs receive a gap, including skipped club rounds', () => {
  const season = fixturesForLeague('NABL', 1).filter((f) => [f.homeTeamId, f.awayTeamId].includes(base.id));
  const gaps = clubFixtureTurnarounds('NABL', 1, season);
  assert.equal(gaps.get(season[0].id), undefined);
  assert.equal(gaps.get(season[2].id), 0);
  assert.equal(gaps.get('nabl-playoffs-s1-r3'), undefined);
  const twoGames = clubFixtureTurnarounds('NABL', 1, [season[0], season[2]]);
  assert.equal(twoGames.get(season[2].id), 2);
});

test('shorter turnaround retains more fatigue and conditioning still helps', () => {
  const fatigue = (days, focus = 'Balanced') => prepareForMatch(tiredTeam, defaultRoutine, focus, days).team.roster[0].fatigue;
  assert.deepEqual([0,1,2,3,6,undefined].map((days) => fatigue(days)), [57,53,51,49,49,49]);
  assert.equal(fatigue(0, 'Conditioning'), 51);
  assert.equal(fatigue(3, 'Conditioning'), 37);
  assert.equal(tiredTeam.roster[0].fatigue, 55);
});

test('manually completed slots and a resumed partial prep match the one-click projection', () => {
  for (const gap of [undefined, 0, 1, 2, 6]) {
    const full = prepareForMatch(tiredTeam, defaultRoutine, 'Defense', gap);
    let part = { team: tiredTeam, routine: defaultRoutine };
    for (let i = 0; i < 3; i++) part = advancePreparationDay(part.team, part.routine, 'Defense', gap);
    const restored = JSON.parse(JSON.stringify(part));
    const finish = prepareForMatch(restored.team, restored.routine, 'Defense', gap);
    assert.deepEqual(full, finish);
    assert.equal(finish.routine.day, MATCH_DAY);
  }
});

test('a close same-position choice tips toward the rested player, but the GM can keep their plan', () => {
  const pos = base.roster.find((p) => base.roster.filter((entry) => entry.position === p.position).length >= 2).position;
  const [starter, bench] = base.roster.filter((p) => p.position === pos);
  const team = { ...base, roster: base.roster.map((p) => ({ ...p, injury: null, fatigue: p.id === starter.id ? 80 : 30,
    overall: p.id === starter.id ? 90 : p.id === bench.id ? 82 : p.position === pos ? 60 : p.overall })) };
  const plenty = recommendLineup(team, undefined, 6);
  const rushed = recommendLineup(team, undefined, 0);
  assert.ok(plenty.find((entry) => entry.playerId === starter.id).isStarter);
  assert.ok(rushed.find((entry) => entry.playerId === bench.id).isStarter);
  assert.equal(getTotalRotationMinutes(rushed), 240);
  const planned = createDefaultRotation(team);
  assert.deepEqual(resolveLineup(team, planned, defaultRoutine, 0), planned);
  assert.deepEqual(resolveLineup(team, planned, { ...defaultRoutine, lineup: 'staff' }, 0), rushed);
  assert.deepEqual(resolveLineup(team, planned, { ...defaultRoutine, lineup: 'staff', overrides: { lineup: true } }, 0), planned);
});
