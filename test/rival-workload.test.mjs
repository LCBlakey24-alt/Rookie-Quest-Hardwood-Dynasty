import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { prepareRival, recordRivalWorkload } = await server.ssrLoadModule('/src/game/rivalWorkload.ts');
const { competitions } = await server.ssrLoadModule('/src/data/competitions.ts');
const { getTotalRotationMinutes } = await server.ssrLoadModule('/src/game/rotation.ts');
const { applyPostGameCondition, postGameForm } = await server.ssrLoadModule('/src/game/playerCondition.ts');
const { createDefaultRotation } = await server.ssrLoadModule('/src/game/rotation.ts');
const { prepareForMatch, defaultRoutine } = await server.ssrLoadModule('/src/game/managerRoutine.ts');
const base = competitions.NABL.teams[0];
const [heavy, light, benched] = base.roster;
const club = { ...base, roster: base.roster.map((p) => ({...p, fatigue: 35, injury: null })) };
const fatigue = (team, id) => team.roster.find((p) => p.id === id).fatigue;

test('records actual minutes, not planned minutes; duplicate finals do not add fatigue twice', () => {
  const lines = [{playerId: heavy.id, minutes: 39}, {playerId: light.id, minutes: 13}];
  const state = recordRivalWorkload(undefined, 1, 100, club, lines);
  assert.equal(state.clubs[club.id].fatigue[heavy.id], 43);
  assert.equal(state.clubs[club.id].fatigue[light.id], 36);
  assert.equal(state.clubs[club.id].fatigue[benched.id], 32);
  assert.equal(recordRivalWorkload(state, 1, 100, club, lines), state);
  assert.equal(recordRivalWorkload(state, 1, 99, club, lines), state);
  assert.equal(fatigue(club, heavy.id), 35);
});

test('back-to-back opponents retain more fatigue than rested opponents after reload', () => {
  const state = recordRivalWorkload(undefined, 1, 100, club, [{playerId: heavy.id, minutes: 39}]);
  const restored = JSON.parse(JSON.stringify(state));
  const nextDay = prepareRival(club, restored, 1, 101);
  assert.deepEqual(nextDay, prepareRival(club, state, 1, 101));
  assert.equal(fatigue(nextDay.team, heavy.id), 45);
  assert.equal(fatigue(prepareRival(club, state, 1, 105).team, heavy.id), 37);
  assert.equal(getTotalRotationMinutes(nextDay.rotation), 240);
  assert.equal(nextDay.team.roster[0].form, club.roster[0].form);
  assert.equal(nextDay.team.roster[0].morale, club.roster[0].morale);
});

test('a big rest mismatch can change a starter without editing underlying player attributes', () => {
  const pos = base.roster.find(p => base.roster.filter(q => q.position === p.position).length >= 2).position;
  const [star, backup] = base.roster.filter(p => p.position === pos);
  const team = { ...club, roster: club.roster.map(p => ({ ...p, fatigue: 0,
    overall: p.id === star.id ? 90 : p.id === backup.id ? 82 : p.position === pos ? 60 : p.overall })) };
  const state = { season: 1, clubs: { [team.id]: {lastDay: 100, fatigue: {[star.id]: 80, [backup.id]: 30}} } };
  const rushed = prepareRival(team, state, 1, 101);
  const rested = prepareRival(team, state, 1, 105);
  assert.ok(rushed.rotation.find(p => p.playerId === backup.id).isStarter);
  assert.ok(rested.rotation.find(p => p.playerId === star.id).isStarter);
  assert.deepEqual(rushed.team.roster.map(p => p.overall), team.roster.map(p => p.overall));
});

test('a new season, undated games and a changed roster never inherit unrelated fatigue', () => {
  const state = { season: 1, clubs: { [club.id]: {lastDay: 100, fatigue: {[heavy.id]: 90}} } };
  const team = { ...club, roster: club.roster.map(p => p.id === heavy.id ? {...p, id: 'new-player', fatigue: 5} : p) };
  const ready = prepareRival(team, state, 1, 101);
  assert.equal(fatigue(ready.team, 'new-player'), 7);
  assert.equal(ready.team.roster.find(p => p.id === heavy.id), undefined);
  assert.deepEqual(prepareRival(club,state,2,101), prepareRival(club,undefined,2,101));
  assert.deepEqual(prepareRival(club,state,1), {team: club, rotation: null});
  const updated = recordRivalWorkload(state, 1, 101, ready.team, []);
  assert.equal(updated.clubs[club.id].fatigue[heavy.id], undefined);
});

const output = (points, minutes = 24) => ({ playerId: heavy.id, minutes, points, assists: 3, rebounds: 4, shooting: { used: 12 } });

test('form responds to recent play, wears off and ignores tiny samples', () => {
  const player = { ...heavy, form: 70, fatigue: 0 };
  const after = (form, line) => postGameForm({ ...player, form }, line.minutes, line);
  const hot = after(70, output(23));
  const cold = after(70, output(2));
  assert.ok(hot > 70 && cold < 70);
  assert.equal(after(70, output(4, 1)), after(70, output(0, 1)));
  assert.equal(after(70, output(24, 38)), hot - 3);
  for (let form of [40, cold, hot, 99]) {
    for (let i = 0; i < 10; i++) form = postGameForm({ ...player, form }, 0);
    assert.equal(form, 70);
  }
});

test('identical managed and rival finals produce identical form and survive one settlement and reload', () => {
  const box = [output(23)];
  const minutes = new Map(club.roster.map(p => [p.id, p.id === heavy.id ? 24 : 0]));
  const managed = applyPostGameCondition(club, createDefaultRotation(club), 'Balanced', minutes,
    { clearDays: 3, recoverySlots: 0, regulationMinutes: 48 }, box);
  const ledger = recordRivalWorkload(undefined, 1, 100, club, box);
  const saved = JSON.parse(JSON.stringify(ledger));
  assert.equal(recordRivalWorkload(saved, 1, 100, club, [output(0)]), saved);
  for (const p of managed.team.roster) assert.equal(p.form, saved.clubs[club.id].form[p.id]);
  const prepared = prepareRival(club, saved, 1, 104);
  const regular = prepareForMatch(managed.team, { ...defaultRoutine, training: 'staff' }, 'Balanced', 3);
  assert.deepEqual(prepared.team.roster.map(p => p.form), regular.team.roster.map(p => p.form));
  assert.deepEqual(prepareRival(club, saved, 2, 104), prepareRival(club, undefined, 2, 104));
  assert.deepEqual(ledger, saved);
});

test('a season of daily practice cannot lock the entire squad at 99 form', () => {
  let squad = { ...club, roster: club.roster.map(p => ({ ...p, form: 99, fatigue: 0 })) };
  for (let i = 0; i < 82; i++) {
    const prepared = prepareForMatch(squad, defaultRoutine, 'Offense', 3).team;
    const box = squad.roster.map(p => ({ ...output(24, 20), playerId: p.id }));
    const minutes = new Map(squad.roster.map(p => [p.id, 20]));
    squad = applyPostGameCondition(prepared, createDefaultRotation(prepared), 'Offense', minutes,
      { clearDays: 3, recoverySlots: 0, regulationMinutes: 48 }, box).team;
    if (i > 8) assert.ok(squad.roster.every(p => p.form < 92));
  }
});
