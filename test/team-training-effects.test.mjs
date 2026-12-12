import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { teams } = await mod('data/teams');
const { runTeamTraining, teamTrainingCoachChoices, teamTrainingLoad } = await mod('game/teamTrainingEffects');
const { playerSkills } = await mod('game/playerSkills');
const { detailedSkills } = await mod('game/courtSkills');
const { physicalProfile } = await mod('game/physicalProfile');
const { ageCareerPlayer } = await mod('game/careerPipeline');
const { simulateGame } = await mod('game/simulateGame');
const { createSeededRng } = await mod('game/rng');
const { BSBL_RULES } = await mod('game/competitionRules');
const [base, opponent] = teams;
const young = { ...base.roster[0], age: 20, overall: 72, potential: 96, fatigue: 0 };
const setup = { ...base, roster: [young, ...base.roster.slice(1)] };
const farah = 'staff-farah-ali', callum = 'staff-callum-shaw', asha = 'staff-asha-singh';
const department = { hires: [farah, callum, asha] };
const drill = (options = {}) => runTeamTraining({ team: setup, session: 'spotShooting', department, ...options });

function repetition(team, session, count, coachId = farah) {
  let changed = team;
  for (let i = 0; i < count; i++) {
    changed = runTeamTraining({ team: changed, session, department, coachId }).team;
    changed = runTeamTraining({ team: changed, session: 'rest' }).team;
    changed = runTeamTraining({ team: changed, session: 'rest' }).team;
  }
  return changed;
}

test('named employed coaching and player headroom change earned progression', () => {
  const best = drill({coachId: farah}), poor = drill({coachId: callum}), unavailable = drill({coachId: asha, department: undefined});
  assert.equal(best.report.coachName, 'Farah Ali');
  assert.ok(best.report.coachFit > poor.report.coachFit);
  assert.ok(best.report.players[0].changes[0].progress > poor.report.players[0].changes[0].progress);
  assert.notEqual(unavailable.report.coachId, asha);
  assert.ok(teamTrainingCoachChoices(department, 'strength').some((coach) => coach.id === asha));
  const lowPotential = { ...setup, roster: [{ ...young, potential: young.overall }, ...setup.roster.slice(1)] };
  assert.ok(best.report.players[0].changes[0].progress > drill({team:lowPotential,coachId:farah}).report.players[0].changes[0].progress);
  assert.equal(best.report.gains, 0);
  assert.equal(best.report.skipped, 0);
});

test('saved fractional progression produces capped match skills without overwriting camp gains', () => {
  const initial = { ...young, campSkillGains: { corner: 2 }, age: 22 };
  const roster = { ...setup, roster: [initial, ...setup.roster.slice(1)] };
  const before = playerSkills(initial);
  const first = drill({team: roster}).team;
  const resumed = JSON.parse(JSON.stringify(first));
  assert.deepEqual(drill({team:first}), drill({team:resumed}));
  const done = repetition(resumed, 'spotShooting', 35);
  const after = playerSkills(done.roster[0]);
  assert.ok(after.corner > before.corner && after.corner <= 99);
  assert.equal(after.perimeter, before.perimeter);
  assert.equal(done.roster[0].campSkillGains.corner, 2);
  assert.ok(done.roster[0].teamTraining.gains.corner <= 8);
  assert.deepEqual(playerSkills(JSON.parse(JSON.stringify(done.roster[0]))), after);
  const common = { competitionRulesId: BSBL_RULES.id, collectSpots: true, homeRotation: undefined };
  const original = { ...roster, roster: roster.roster.map((p) => ({...p,fatigue: 0})) };
  const trained = { ...done, roster: done.roster.map((p) => ({...p,fatigue: 0})) };
  const game = (home, seed) => simulateGame(home, opponent, { ...common, rng: createSeededRng(seed) });
  assert.ok([1,2,3,4].some((seed) => JSON.stringify(game(original, seed).homeBoxScore) !== JSON.stringify(game(trained,seed).homeBoxScore)));
});

test('defence, playmaking and physical sessions target the live ratings they name', () => {
  const trained = (session, coach) => repetition(setup, session, 18, coach).roster[0];
  const baseline = playerSkills(young);
  const playmaking = playerSkills(trained('playmaking', farah));
  assert.ok(playmaking.pass > baseline.pass && playmaking.handle > baseline.handle);
  assert.equal(playmaking.corner, baseline.corner);
  const defender = playerSkills(trained('perimeterDefence', callum));
  assert.ok(defender.perimeter > baseline.perimeter);
  const athlete = trained('explosiveness', asha);
  const traits = detailedSkills(young, baseline), newTraits = detailedSkills(athlete, playerSkills(athlete));
  assert.ok(newTraits.acceleration > traits.acceleration && newTraits.vertical > traits.vertical);
  assert.ok(physicalProfile(athlete, newTraits).approachJump > physicalProfile(young, traits).approachJump);
  const veteran = { ...trained('playmaking', farah), age: 32 };
  const aged = ageCareerPlayer(veteran), neutralAged = ageCareerPlayer({...veteran, teamTraining:undefined});
  assert.deepEqual(aged.teamTraining, veteran.teamTraining);
  assert.equal(playerSkills(aged).handle - playerSkills(neutralAged).handle, veteran.teamTraining.gains.handle);
});

test('stacking trades more fatigue for less growth; injury screening and recovery are distinct', () => {
  const healthy = drill({intensity:'Hard',phase:'offseason'});
  const stacked = drill({intensity:'Hard',recentLoad:6,phase:'offseason'});
  assert.ok(stacked.report.averageFatigueChange > healthy.report.averageFatigueChange);
  assert.ok(stacked.report.players[0].changes[0].progress < healthy.report.players[0].changes[0].progress);
  assert.ok(teamTrainingLoad('explosiveness', 'Hard') > teamTrainingLoad('spotShooting', 'Hard'));
  const injured = {...young, fatigue: 45, injury:{type:'Sore knee', severity:'Minor',gamesRemaining:2}};
  const tired = { ...setup.roster[1], fatigue: 96 };
  const team = { ...setup, roster: [injured,tired] };
  const rest = drill({team,session:'rest'}), recovery = drill({team,session:'recovery'});
  const hard = drill({team,session:'strength',intensity:'Hard'});
  const technique = drill({team,session:'spotShooting',intensity:'Light'});
  assert.equal(rest.report.coachId, null);
  assert.equal(rest.report.averageFatigueChange, -6);
  assert.ok(recovery.report.coachName && recovery.report.averageFatigueChange < -6);
  assert.equal(recovery.team.roster[0].injury.gamesRemaining, 2);
  assert.deepEqual(hard.report.players.map((row) => row.skipped), ['Injury','Fatigue']);
  assert.ok(technique.report.players[0].changes[0].progress > 0);
  assert.equal(hard.team.roster[0].teamTraining, undefined);
  assert.equal(rest.report.gains, 0);
});
