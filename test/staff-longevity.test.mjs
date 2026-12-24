import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = path => vite.ssrLoadModule('/src/' + path + '.ts');
const { teams } = await load('data/teams');
const { staffCandidates, hiringRoles, staffRetirementAge, advanceStaffPipeline,
  candidatesForDepartment, hireStaff, normaliseDepartment } = await load('game/staffDepartment');
const { staffMarketRows } = await load('game/staffMarket');
const { submitStaffOffer, confirmStaffOffer } = await load('game/staffOffers');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { defaultTactics } = await load('game/tactics');
const { defaultRoutine } = await load('game/managerRoutine');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await load('game/localSave');

function marketAt(year, seed = 417) {
  let department;
  for (let season = 2; season <= year; season++)
    department = advanceStaffPipeline(department, [], season, seed).department;
  return department;
}

test('founding candidates have stable ages and retire naturally by year 40', () => {
  const base = candidatesForDepartment(undefined, 1);
  const later = candidatesForDepartment(undefined, 20);
  const initial = base.find(row => row.id === 'staff-callum-shaw');
  const old = later.find(row => row.id === initial.id);
  assert.ok(initial.age >= 29 && initial.age <= 50);
  if (old) assert.equal(old.age, initial.age + 19);
  assert.equal(candidatesForDepartment(undefined, 40).length, 0);
  assert.equal(candidatesForDepartment(undefined, 60).length, 0);
  // Year-one appearance identifiers, names and original qualifications are not modified.
  assert.equal(staffCandidates.find(row => row.id === initial.id).age, undefined);
});

test('all fourteen specialist roles replenish, and sixty seasons do not inflate the staff market', () => {
  let department;
  for (let year = 2; year <= 60; year++) {
    department = advanceStaffPipeline(department, [], year, 417).department;
    assert.ok(department);
    assert.ok(department.pipeline.length <= 32, 'bounded cohort market at Season ' + year);
    const market = candidatesForDepartment(department, year);
    assert.equal(new Set(market.map(row => row.id)).size, market.length);
    assert.ok(market.every(row => row.age < staffRetirementAge));
    if (year >= 3) {
      const roles = new Set(market.map(row => row.role));
      assert.deepEqual([...hiringRoles].sort(), [...roles].sort(), 'missing specialist at Season ' + year);
    }
  }
  const saved = normaliseDepartment(JSON.parse(JSON.stringify(department)));
  assert.deepEqual(saved, JSON.parse(JSON.stringify(department)), 'portable save structure');
  assert.ok(candidatesForDepartment(saved, 60).every(row => row.id.startsWith('staff-intake-')));
});

test('the original two rookies in an intake retain deterministic IDs and likeness keys', () => {
  const cohort = () => advanceStaffPipeline(undefined, [], 43, 417).department;
  assert.deepEqual(cohort(), cohort());
  const original = cohort().pipeline.slice(0, 2);
  assert.deepEqual(original.map(row => row.id), ['staff-intake-43-0', 'staff-intake-43-1']);
  const additions = cohort().pipeline.slice(2);
  assert.equal(additions.length, 8);
  assert.equal(new Set(additions.map(row => row.role)).size, 8);
  assert.ok(additions.every(row => row.age >= 27 && row.age <= 52));
});

test('legacy long-term staff hires retire once and release their department posts', () => {
  let department = hireStaff(teams[0], undefined, 'staff-callum-shaw');
  assert.ok(department.hires.includes('staff-callum-shaw'));
  const departures = [];
  for (let year = 2; year <= 50; year++) {
    const next = advanceStaffPipeline(department, [], year, 417);
    department = next.department;
    departures.push(...next.retiredStaff);
  }
  assert.deepEqual(departures.filter(name => name === 'Callum Shaw'), ['Callum Shaw']);
  assert.ok(!department.hires.includes('staff-callum-shaw'));
  assert.ok(!staffMarketRows(teams[0], department, { season: 50 }).some(row => row.candidate.id === 'staff-callum-shaw'));
});

test('a specialist signed in year 40 survives normalisation and the portable career save', () => {
  const department = marketAt(40);
  const row = staffMarketRows(teams[0], department, { season: 40, role: 'Physio', hireableOnly: true })
    .find(({ candidate }) => candidate.id.startsWith('staff-intake-'));
  assert.ok(row);
  const candidate = row.candidate;
  const hired = hireStaff(teams[0], department, candidate.id, undefined, 40);
  assert.ok(hired.hires.includes(candidate.id));
  const snapshot = makeLocalSeasonSave([], defaultTactics, [], teams[0].id, 'Balanced',
    null, teams[0], [], [], 47, 0, { currentSeason: 40, careerPhase: 'Regular Season',
      careerHistory: createEmptyCareerHistory() }, { ...defaultRoutine, department: hired });
  const resumed = decodeLocalSeasonSave(encodeLocalSeasonSave(snapshot));
  assert.ok(resumed);
  assert.ok(resumed.managerRoutine.department.hires.includes(candidate.id));
  assert.equal(candidatesForDepartment(resumed.managerRoutine.department, 40).find(row => row.id === candidate.id).role, 'Physio');
  const terms = { role: 'Physio', salary: candidate.salary, years: 1 };
  const offer = submitStaffOffer({team:teams[0], department, season:40}, candidate.id, terms);
  assert.equal(offer?.offer?.reply, 'Accepted');
  const signed = confirmStaffOffer({team:teams[0],department:offer,season:40},offer.offer);
  assert.ok(signed.hires.includes(candidate.id));
});
