import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { campBaseline, campPersonality, providerFocus, budgetForCamp, completeDevelopmentCamp, campCandidates } = await mod('developmentCamps');
const { playerSkills } = await mod('playerSkills');
const { handSkills } = await mod('courtSkills');
const { lockRosterContracts, renewPlayerContract } = await mod('contracts');
const { projectOffseasonRoster } = await mod('contractOffseason');
const { ageCareerPlayer } = await mod('careerPipeline');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const team = lockRosterContracts(teams[0]);
const retained = team.roster.reduce((club, p) => renewPlayerContract(club, p.id), team);
const returning = projectOffseasonRoster(retained).team;
const guard = returning.roster.find(({ id }) => id === 'bristol-2');
const empty = createEmptyCareerHistory();
function book(seed, provider, playerId = guard.id, focus, history = empty, club = retained, projection = returning) {
  return completeDevelopmentCamp({ team: club, returning: projection, plan: { season: 1, provider, playerId, focus }, history, seed, season: 1 });
}

test('provider scope is fixed, custom work is bounded, and assigning a coach changes the baseline', () => {
  assert.deepEqual(providerFocus('handle', ['corner']), ['weakHand']);
  assert.deepEqual(providerFocus('club', ['weakHand','handle','freeThrow','pass','corner','pass']), ['weakHand','freeThrow','pass']);
  assert.equal(campBaseline('handle'), 82);
  assert.notEqual(campBaseline('club', { hires: ['staff-nia-okafor'], training: 'staff-nia-okafor' }), campBaseline('club'));
});

test('private no-show wastes the exact fee, hurts morale for a reluctant player, and cannot be charged twice', () => {
  const fictional = { ...guard, id: Array.from({ length: 60 }, (_, i) => 'camp-guard-' + i)
    .find((id) => campPersonality({ id }) === 'Protects their time off') };
  const club = { ...retained, roster: [...retained.roster, fictional] };
  const projection = { ...returning, roster: [...returning.roster, fictional] };
  let found;
  for (let seed = 1; seed <= 100; seed++) {
    const outcome = book(seed, 'offense', fictional.id, undefined, empty, club, projection);
    if (outcome.history.campResults[0].status === 'no-show') { found = { outcome, seed }; break; }
  }
  assert.ok(found);
  const { outcome, seed } = found;
  const row = outcome.history.campResults[0];
  assert.deepEqual(row.changes, []);
  assert.equal(row.fatigue, 0);
  assert.equal(row.moraleChange, -5);
  assert.equal(outcome.history.developmentFund.balance, 8000);
  assert.equal(budgetForCamp(outcome.history, 2), 18000);
  assert.deepEqual(book(seed, 'offense', fictional.id, undefined, empty, club, projection), outcome);
  const duplicate = book(seed, 'offense', fictional.id, undefined, outcome.history, club, outcome.team);
  assert.equal(duplicate.history, outcome.history);
});

test('attendance and skill improvement roll separately; displayed changes match the game ratings', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 250; seed++) {
    const { team: next, history } = book(seed, 'club', guard.id, ['weakHand','freeThrow','pass']);
    const p = next.roster.find((p) => p.id === guard.id);
    const report = history.campResults[0];
    if (report.status === 'no-show') continue;
    const skills = playerSkills(p);
    const hands = handSkills(p, skills.handle);
    for (const row of report.changes) {
      const value = row.skill === 'weakHand' ? hands.left : skills[row.skill];
      assert.equal(row.after, value);
      assert.ok(row.after - row.before >= 0 && row.after - row.before <= 3);
      seen.add(row.after === row.before ? 'attended-no-gain' : 'gain');
    }
    assert.equal(report.fee, 0);
    assert.equal(history.developmentFund.balance, 30000);
    assert.equal(p.overall, guard.overall);
  }
  assert.deepEqual(seen, new Set(['attended-no-gain','gain']));
  const veteran = { ...guard, age: 36, campSkillGains: { perimeter: 4 } };
  assert.equal(playerSkills(ageCareerPlayer(veteran)).perimeter, playerSkills(veteran).perimeter - 2);
});

test('an ineligible or unaffordable booking cannot spend money', () => {
  const low = { ...empty, developmentFund: { season: 1, balance: 5000 } };
  assert.equal(book(1, 'offense', guard.id, undefined, low).history, low);
  const injured = { ...guard, injury: { type: 'Sprain', severity: 'Minor', gamesRemaining: 2 } };
  const club = { ...retained, roster: [...retained.roster.filter(({ id }) => id !== guard.id), injured] };
  assert.ok(!campCandidates(club).some(({ id }) => id === guard.id));
  assert.equal(book(1, 'handle', guard.id, undefined, empty, club, projectOffseasonRoster(club).team).history, empty);
});
