import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { advancePreparationDay, beginNextWeek, defaultRoutine, normaliseRoutine, planIndividualTraining, prepareForMatch } = await mod('managerRoutine');
const { dribbleDecision, handSkills, preferredHandShare } = await mod('courtSkills');
const { playerSkills } = await mod('playerSkills');
const { completeIndividualTraining } = await mod('weeklyHandTraining');
const team = teams.find(({ id }) => id === 'bristol-breakers');
const playerId = 'bristol-2';
const dante = ({ roster }) => roster.find(({ id }) => id === playerId);
const hands = (player) => handSkills(player, playerSkills(player).handle);
const restore = (value) => JSON.parse(JSON.stringify(value));

test('one Thursday booking survives reload, changes only the chosen player, and matches automatic match preparation', () => {
  const booked = planIndividualTraining(defaultRoutine, { playerId });
  const plan = normaliseRoutine(restore(booked));
  let progress = { team, routine: plan };
  for (let day = 0; day < 3; day++) progress = advancePreparationDay(progress.team, progress.routine, 'Balanced');
  assert.equal(hands(dante(progress.team)).left, 46);
  const noExtraThursday = advancePreparationDay(progress.team, { ...progress.routine, individual: undefined }, 'Balanced');
  progress = advancePreparationDay(progress.team, progress.routine, 'Balanced');
  progress = { team: restore(progress.team), routine: normaliseRoutine(restore(progress.routine)) };
  const trained = dante(progress.team);
  assert.deepEqual(trained.lastHandPractice, { hand: 'left', before: 46, after: 47, fatigue: 4 });
  assert.equal(progress.routine.completed[1].individual.status, 'completed');
  assert.equal(trained.fatigue - dante(noExtraThursday.team).fatigue, 4);
  assert.equal(trained.overall, dante(team).overall);
  assert.deepEqual(playerSkills(trained), playerSkills(dante(team)));
  assert.deepEqual(progress.team.roster.filter(({ id }) => id !== playerId), noExtraThursday.team.roster.filter(({ id }) => id !== playerId));
  const prepared = prepareForMatch(progress.team, progress.routine, 'Balanced');
  assert.deepEqual(prepared, prepareForMatch(team, plan, 'Balanced'));
  const nextWeek = beginNextWeek(prepared.routine);
  assert.equal(nextWeek.individual, undefined);
  assert.equal(dante(prepareForMatch(prepared.team, nextWeek, 'Balanced').team).weakHandTraining, 1);
});

test('the improved weak hand changes press decisions in an otherwise identical fixture model', () => {
  const baseline = dante(prepareForMatch(team, defaultRoutine, 'Balanced').team);
  const trained = dante(prepareForMatch(team, planIndividualTraining(defaultRoutine, { playerId }), 'Balanced').team);
  const before = hands(baseline), after = hands(trained);
  assert.equal(before.right, after.right);
  assert.equal(preferredHandShare(before), .89);
  assert.equal(preferredHandShare(after), .875);
  const sameRoll = .7;
  const b = dribbleDecision(before, 90, 'Press', sameRoll);
  const a = dribbleDecision(after, 90, 'Press', sameRoll);
  assert.ok(b.forcedWeak && a.forcedWeak);
  assert.equal(a.rating, b.rating + 1);
  assert.ok(a.predictabilityCost < b.predictabilityCost);
  const count = (ratings) => Array.from({ length: 10000 }, (_, i) => dribbleDecision(ratings, 90, 'Press', i / 10000))
    .filter((decision) => decision.forcedWeak).length;
  assert.ok(count(after) < count(before));
});

test('training cannot be added late or given to departed, injured, exhausted, capped, or ambidextrous players', () => {
  const late = normaliseRoutine({ ...defaultRoutine, day: 4, individual: { playerId } });
  assert.equal(late.individual, undefined);
  assert.equal(planIndividualTraining(late, { playerId }), late);
  for (const { player, reason, id = playerId } of [
    { player: { ...dante(team), injury: { type: 'Strain', severity: 'Minor', gamesRemaining: 1 } }, reason: 'Injured' },
    { player: { ...dante(team), fatigue: 65 }, reason: 'Too fatigued' },
    { player: { ...dante(team), weakHandTraining: 8 }, reason: 'No room to improve' },
    { player: { ...dante(team), id: 'newcastle-2' }, id: 'newcastle-2', reason: 'No room to improve' },
    { player: { ...dante(team), id: 'someone-else' }, reason: 'Player no longer at club' },
  ]) {
    const club = { ...team, roster: [player] };
    const outcome = completeIndividualTraining(club, { playerId: id }, 'Elsie Ward');
    assert.equal(outcome.team, club);
    assert.equal(outcome.result.status, 'skipped');
    assert.equal(outcome.result.reason, reason);
  }
});

test('delegation records the assigned training coach and selects an available player exactly once', () => {
  const routine = planIndividualTraining({ ...defaultRoutine,
    department: { hires: ['staff-nia-okafor'], training: 'staff-nia-okafor' } }, { delegate: true });
  const { team: next, routine: prepared } = prepareForMatch(team, routine, 'Balanced');
  const result = prepared.completed[1].individual;
  assert.equal(result.status, 'completed');
  assert.match(result.selectedBy, /Okafor/);
  assert.equal(next.roster.filter((p) => p.lastHandPractice).length, 1);
  assert.equal(prepared.individual, undefined);
});
