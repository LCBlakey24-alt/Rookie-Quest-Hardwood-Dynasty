import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { trainingPrepDays, runDatedPrepStep, prepareDatedMatch, runTrainingDays } = await server.ssrLoadModule('/src/game/teamTrainingTimeline.ts');
const { scheduledRoundDay } = await server.ssrLoadModule('/src/game/fixtureCalendar.ts');
const { defaultRoutine, prepareForMatch } = await server.ssrLoadModule('/src/game/managerRoutine.ts');
const { runTeamTraining } = await server.ssrLoadModule('/src/game/teamTrainingEffects.ts');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');

const team = { ...teams[0], roster: teams[0].roster.map((player) => ({ ...player, fatigue: 44 })) };
const drill = (session, intensity = 'Normal', coachId) => ({ session, intensity, ...(coachId ? { coachId } : {}) });
const makePlan = (days) => ({ enabled: true, days });

test('dated preparation excludes match days and preserves every clear date across league cadences', () => {
  assert.deepEqual(trainingPrepDays(109), [103, 104, 105, 106, 107, 108]);
  assert.deepEqual(trainingPrepDays(109, 107), [108]);
  assert.deepEqual(trainingPrepDays(109, 108), []);
  assert.deepEqual(trainingPrepDays(undefined, 108), []);
  assert.deepEqual(trainingPrepDays(109, 109), []);
  for (const league of ['BSBL', 'NABL', 'IBL', 'ECL', 'FPL', 'GBL', 'IPL', 'TSL', 'LPL', 'HBL', 'BPL', 'APL', 'OPS', 'KPL', 'CPL', 'JPL']) {
    for (let round = 2; round < 60; round++) {
      const prior = scheduledRoundDay(league, 1, round - 1);
      const fixture = scheduledRoundDay(league, 1, round);
      assert.deepEqual(trainingPrepDays(fixture, prior), Array.from({ length: fixture - prior - 1 }, (_, i) => prior + i + 1));
    }
  }
});

test('manual day steps, partial reload and quick preparation consume the same dates once', () => {
  const dates = trainingPrepDays(110, 100); // Nine real days, six UI steps.
  const plan = makePlan({
    100: { morning: drill('finishing') }, // Previous fixture, never executed.
    101: { morning: drill('finishing'), evening: drill('spotShooting', 'Light') },
    103: { morning: drill('rest') },
    106: { afternoon: drill('strength', 'Hard') },
    109: { morning: drill('playmaking') },
    110: { morning: drill('playmaking') }, // Current fixture, never executed.
  });
  const input = { team, routine: defaultRoutine, manualFocus: 'Offense', dates, plan };
  const direct = prepareDatedMatch(input);
  let staged = { team, routine: defaultRoutine, log: [] };
  for (let i = 0; i < 3; i++) staged = runDatedPrepStep({ ...input, ...staged });
  assert.equal(staged.routine.day, 3);
  assert.equal(staged.log.some(({ day }) => day > 105), false);
  const completed = prepareDatedMatch({ ...input, ...JSON.parse(JSON.stringify(staged)) });
  assert.deepEqual(completed, direct);
  assert.deepEqual(direct.log.map(({ day, period }) => [day, period]), [[101,'morning'], [101,'evening'], [103,'morning'], [106,'afternoon'], [109,'morning']]);
  assert.equal(direct.routine.completed.length, 0);
  assert.deepEqual(runDatedPrepStep({ ...input, ...completed }), completed);
});

test('an empty dated plan uses natural rest only, and a zero-day turnaround does nothing', () => {
  const input = { team, routine: defaultRoutine, manualFocus: 'Offense', plan: makePlan({}) };
  const zero = prepareDatedMatch({ ...input, dates: [] });
  assert.equal(zero.team, team);
  assert.equal(zero.routine.day, 6);
  assert.deepEqual(zero.log, []);
  const some = prepareDatedMatch({ ...input, dates: [201, 202] });
  assert.equal(some.team.roster[0].fatigue, 40);
  assert.equal(some.team.roster[0].form, team.roster[0].form);
  assert.deepEqual(some.log, []);
  const playoff = prepareDatedMatch({ ...input, dates: undefined });
  assert.deepEqual(playoff, { ...prepareForMatch(team, defaultRoutine, 'Offense'), log: [] });
});

test('recovery priority substitutes one light recovery block per booked date without running the old routine', () => {
  const plan = makePlan({
    201: { morning: drill('strength', 'Hard'), afternoon: drill('playmaking'), evening: drill('finishing') },
    203: { evening: drill('spotShooting') },
  });
  const detailed = prepareDatedMatch({ team, routine: defaultRoutine, dates: [201, 202, 203], plan, recoveryFixture: true, manualFocus: 'Offense' });
  assert.deepEqual(detailed.log.map(({ day, period, title }) => [day, period, title]), [
    [201, 'morning', 'Guided recovery'], [203, 'evening', 'Guided recovery'],
  ]);
  assert.ok(detailed.log.every(({ detail, load }) => /Light.+Fixture recovery priority/.test(detail) && load === .25));
  assert.ok(detailed.team.roster[0].fatigue < 35);
  assert.equal(detailed.team.roster[0].teamTraining, undefined);
  assert.deepEqual(detailed.routine.completed, []);
});

test('named coach and earlier same-day load flow through and chronological cursor cannot replay completed training', () => {
  const day = 301;
  const coachId = 'staff-mara-owen';
  const plan = makePlan({ [day]: { morning: drill('spotShooting', 'Hard', coachId), afternoon: drill('finishing', 'Hard', coachId) } });
  const result = runTrainingDays({ team, days: [day, day], plan, phase: 'offseason' });
  assert.equal(result.log.length, 2);
  assert.ok(result.log.every(({ coach }) => coach === 'Mara Owen'));
  const first = runTeamTraining({ team, session: 'spotShooting', intensity: 'Hard', coachId, phase: 'offseason' }).team;
  const expected = runTeamTraining({ team: first, session: 'finishing', intensity: 'Hard', coachId, recentLoad: 1.65, phase: 'offseason' }).team;
  const noEarlierLoad = runTeamTraining({ team: first, session: 'finishing', intensity: 'Hard', coachId, phase: 'offseason' }).team;
  assert.deepEqual(result.team, expected);
  assert.ok(result.team.roster[0].fatigue > noEarlierLoad.roster[0].fatigue);
  assert.deepEqual(runTrainingDays({ ...result, days: [day - 1, day], plan, phase: 'offseason' }), result);
});

test('detailed prep consumes an old pending individual drill and team override but preserves lineup authority', () => {
  const routine = { ...defaultRoutine, day: 3, lineup: 'staff', training: 'staff',
    individual: { playerId: team.roster[0].id }, overrides: { practice: { thursday: 'Offense' }, lineup: true } };
  const result = runDatedPrepStep({ team, routine, manualFocus: 'Balanced', dates: [101, 102, 103, 104, 105, 106],
    plan: makePlan({ 104: { afternoon: drill('recovery') } }) });
  assert.equal(result.routine.day, 4);
  assert.equal(result.routine.individual, undefined);
  assert.equal(result.team.roster[0].weakHandTraining, team.roster[0].weakHandTraining);
  assert.deepEqual(result.routine.overrides, { lineup: true });
  assert.deepEqual(result.log.map(({ day, period, session }) => [day, period, session]), [[104, 'afternoon', 'recovery']]);
  assert.deepEqual(result.routine.completed, []);
});

test('a saved day cannot stack the benefit of multiple full rests or guided recovery slots', () => {
  const fullRest = runTrainingDays({team, days:[110], plan:makePlan({110:{morning:drill('rest'),afternoon:drill('rest'),evening:drill('strength')}})});
  assert.equal(fullRest.log.length,1);
  assert.equal(fullRest.log[0].session,'rest');
  const recovery = runTrainingDays({team, days:[110], plan:makePlan({110:{morning:drill('recovery'),afternoon:drill('recovery'),evening:drill('strength')}})});
  assert.deepEqual(recovery.log.map(report=>report.session),['recovery','strength']);
});
