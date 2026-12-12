import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { prepareRival, recordRivalWorkload } = await server.ssrLoadModule('/src/game/rivalWorkload.ts');
const { competitions } = await server.ssrLoadModule('/src/data/competitions.ts');
const { getTotalRotationMinutes } = await server.ssrLoadModule('/src/game/rotation.ts');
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
