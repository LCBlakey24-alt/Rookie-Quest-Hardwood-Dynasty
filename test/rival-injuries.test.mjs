import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { prepareRival, recordRivalWorkload, rivalInjuryForStaff } = await server.ssrLoadModule('/src/game/rivalWorkload.ts');
const { competitions } = await server.ssrLoadModule('/src/data/competitions.ts');
const team = { ...competitions.NABL.teams[0], roster: competitions.NABL.teams[0].roster.map((p) => ({ ...p, injury: null, fatigue: 65 })) };
const player = team.roster[0];
const caseInjury = { type: 'Sore knee', severity: 'Minor', gamesRemaining: 4, medical: { unmodifiedDuration: 4,
  rehab: { author: 'Club medical staff', pace: 'standard', sessions: 0 } } };
const stored = {
  season: 1,
  clubs: { [team.id]: { lastDay: 100, fatigue: { [player.id]: 90 } } },
  injuries: { [player.id]: { clubId: team.id, lastDay: 100, injury: caseInjury } },
};
const options = { injuries: true, roster: team.roster };
const rows = (minutes) => team.roster.map((p, i) => ({ playerId: p.id, minutes: i ? 0 : minutes }));

test('rival injuries are opt-in and do not change stock rosters or old fatigue-only saves', () => {
  assert.equal(prepareRival(team, stored, 1, 101).team.roster.length, team.roster.length);
  assert.equal(prepareRival(team, undefined, 1).team, team);
  assert.equal(prepareRival(team, stored, 2, 101, options).team.roster.length, team.roster.length);
  assert.equal(recordRivalWorkload(undefined, 1, 100, team, rows(48)).injuries, undefined);
  const next = prepareRival(team, stored, 1, 101, options).team;
  assert.equal(next.roster.some((p) => p.id === player.id), false);
  assert.equal(team.roster[0], player);
  assert.equal(player.injury, null);
});

test('playoff preparation enforces current availability and valid rotation without consuming an undated rehab session', () => {
  const prep = prepareRival(team, stored, 1, undefined, options);
  assert.equal(prep.team.roster.some((p) => p.id === player.id), false);
  assert.equal(prep.rotation.filter((row) => row.isStarter).length, 5);
  assert.equal(prep.rotation.reduce((sum, row) => sum + row.minutes, 0), 240);
  assert.deepEqual(rivalInjuryForStaff(stored, 1, team.id, player.id), caseInjury);
});

test('dated rehab progresses on clear days, not on a back-to-back or because the team has a final', () => {
  const prep = prepareRival(team, stored, 1, 101, options);
  let next = recordRivalWorkload(stored, 1, 101, prep.team, [], options);
  assert.equal(rivalInjuryForStaff(next, 1, team.id, player.id).medical.rehab.sessions, 0);
  assert.equal(recordRivalWorkload(next, 1, 101, prep.team, [], options), next);
  next = JSON.parse(JSON.stringify(next));
  assert.equal(rivalInjuryForStaff(next, 1, team.id, player.id, 103).gamesRemaining, 3);
  assert.equal(rivalInjuryForStaff(next, 1, team.id, player.id, 104).gamesRemaining, 1);
  assert.equal(rivalInjuryForStaff(next, 1, team.id, player.id, 105), null);
  assert.equal(rivalInjuryForStaff(next, 1, team.id, player.id, 99), null);
  const recovered = prepareRival(team, next, 1, 105, options);
  assert.ok(recovered.team.roster.some((p) => p.id === player.id));
  assert.equal(recordRivalWorkload(next, 1, 105, recovered.team, [], options).injuries, undefined);
  assert.equal(next.injuries[player.id].injury.medical.rehab.sessions, 0);
});

test('incidence rolls are deterministic, use actual played exposure and do not injure a zero-minute player', () => {
  const baseDay = 250;
  let cases = 0;
  for (let day = baseDay; day < baseDay + 200; day++) {
    assert.equal(recordRivalWorkload(undefined, 1, day, team, rows(0), options).injuries, undefined);
    const first = recordRivalWorkload(undefined, 1, day, team, rows(48), options);
    const second = recordRivalWorkload(undefined, 1, day, team, rows(48), options);
    assert.deepEqual(first, second);
    if (first.injuries) {
      cases++;
      assert.deepEqual(Object.keys(first.injuries), [player.id]);
    }
  }
  assert.ok(cases > 3 && cases < 50, `expected uncommon actual-exposure cases, got ${cases}`);
});

test('depleted rosters keep a legal five and do not expose medical details; traded cases follow the player', () => {
  const other = { ...team, id: 'nabl-test' };
  const short = { ...other, roster: team.roster.slice(0, 5) };
  const prep = prepareRival(short, stored, 1, 101, options);
  assert.equal(prep.team.roster.length, 5);
  assert.equal(prep.rotation.filter((row) => row.isStarter).length, 5);
  assert.equal(prep.team.roster[0].injury, null);
  assert.deepEqual(rivalInjuryForStaff(stored, 1, other.id, player.id), caseInjury);
  const without = { ...team, roster: team.roster.slice(1) };
  const still = recordRivalWorkload(stored, 1, 102, without, [], { injuries: true, roster: without.roster });
  assert.equal(still.injuries[player.id].lastDay, 100);
});
