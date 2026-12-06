import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { medicalAction, medicalBalance, newKneeCase } = await vite.ssrLoadModule('/src/game/medicalRoom.ts');
const { applyPostGameCondition, getFitnessLabel } = await vite.ssrLoadModule('/src/game/playerCondition.ts');
const { recommendLineup } = await vite.ssrLoadModule('/src/game/managerRoutine.ts');
const { createDefaultRotation } = await vite.ssrLoadModule('/src/game/rotation.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const team = teams.find(({ id }) => id === 'bristol-breakers');
const playerId = 'bristol-2';
const p = (club) => club.roster.find(({ id }) => id === playerId);
const seededInjury = newKneeCase(.02);
const history = createEmptyCareerHistory();
const withInjury = (injury) => ({ ...team, roster: team.roster.map((player) => player.id === playerId ? { ...player, injury } : player) });
const injured = withInjury(seededInjury);
const department = { hires: ['staff-elin-morgan', 'staff-asha-singh'] };
const act = (action, staffId, club = injured, past = history, changes) => medicalAction(past, club,
  { action, staffId, playerId, department, season: 1, gamesPlayed: 3, ...changes });
const settle = (club, minutes = 0) => applyPostGameCondition(club, minutes === 0 ? recommendLineup(club) : createDefaultRotation(club)
  .map((row) => row.playerId === playerId ? { ...row, minutes } : row), 'Balanced', new Map([[playerId, minutes]]));

test('named assessments change precision, not the injury or available cash', () => {
  const physio = act('assess', 'staff-elin-morgan');
  const conditioning = act('assess', 'staff-asha-singh');
  assert.deepEqual(p(physio.team).injury.medical.assessment, {
    author: 'Elin Morgan', low: 4, high: 5, season: 1, gameNumber: 3, programme: 'Rest',
  });
  assert.deepEqual(p(conditioning.team).injury.medical.assessment, {
    author: 'Asha Singh', low: 3, high: 6, season: 1, gameNumber: 3, programme: 'Rest',
  });
  assert.equal(p(physio.team).injury.gamesRemaining, p(conditioning.team).injury.gamesRemaining);
  assert.equal(getFitnessLabel(p(injured)).includes('4'), false);
  assert.equal(physio.history, history);
  assert.equal(conditioning.history, history);
  assert.equal(act('assess', 'staff-elin-morgan', injured, history, { department: undefined }), null);
});

test('the same four-unit case needs four protected games at rest or two with booked physio rehab', () => {
  const booked = act('rehab', 'staff-elin-morgan');
  assert.equal(medicalBalance(booked.history, 1), 4000);
  assert.equal(medicalBalance(booked.history, 2), 6000);
  const loaded = JSON.parse(JSON.stringify(booked));
  assert.equal(act('rehab', 'staff-elin-morgan', loaded.team, loaded.history), null);
  let rest = injured, rehab = loaded.team;
  for (let i = 0; i < 4; i++) {
    rest = settle(rest).team;
    if (i < 2) rehab = settle(rehab).team;
    assert.equal(Boolean(p(rest).injury), i < 3);
    assert.equal(Boolean(p(rehab).injury), i < 1);
  }
  assert.equal(act('rehab', 'staff-elin-morgan', injured, { ...history, medicalFund: { season: 1, balance: 1999 } }), null);
});

test('playing more than eight minutes stalls both routes; standard rehab takes three protected games', () => {
  const booked = act('rehab', 'staff-asha-singh');
  const heavy = settle(booked.team, 12);
  assert.equal(p(heavy.team).injury.gamesRemaining, seededInjury.gamesRemaining);
  assert.match(heavy.changes.find((row) => row.playerId === playerId).note, /no recovery progress/);
  // The live box score, not the original starter's rotation, controls progress.
  const first = applyPostGameCondition(heavy.team, createDefaultRotation(heavy.team), 'Balanced', new Map([[playerId, 8]])).team;
  const second = settle(first, 8).team;
  assert.equal(p(second).injury.gamesRemaining, 1);
  assert.equal(p(settle(second, 8).team).injury, null);
});

test('legacy injuries keep the original countdown; workload can create a new knee case', () => {
  const old = withInjury({ type: 'Sore knee', severity: 'Minor', gamesRemaining: 2 });
  assert.equal(act('rehab', 'staff-elin-morgan', old), null);
  assert.equal(p(settle(old).team).injury.gamesRemaining, 1);
  let created = false;
  findCase: for (let form = 50; form < 95; form++) {
    for (let morale = 45; morale < 99; morale++) {
      const hot = { ...team, roster: team.roster.map((player) => player.id === playerId ? { ...player, fatigue: 78, form, morale } : player) };
      const injury = p(settle(hot, 32).team).injury;
      if (injury?.medical) { created = true; break findCase; }
    }
  }
  assert.ok(created);
});
