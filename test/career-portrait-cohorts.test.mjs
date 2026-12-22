import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { collegeTeams } = await mod('data/collegeTeams');
const { nablInternationalProspects } = await mod('data/nablInternationalProspects');
const { freeAgents } = await mod('data/freeAgents');
const { teams } = await mod('data/teams');
const { academyFor } = await mod('game/britishAcademy');
const { generateProspectClass } = await mod('game/careerPipeline');
const { openingFreeAgentMarket, prepareProspectMarket, availableMarket } = await mod('game/freeAgentMarket');
const { resumePortraitCohort } = await mod('game/portraitCohorts');
const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await mod('game/localSave');
const { makeAppearance } = await mod('game/clubVisuals');
const { studioRecipe } = await mod('game/careerPortraits');
const { transferClubOffice } = await mod('game/clubAppointment');
const { startBoardEmployment } = await mod('game/boardEmployment');
const { rollRivalClubsForward } = await mod('game/rivalRollover');
const { createEmptyCareerHistory } = await mod('types/careerSave');

const seed = 722678;
const cohort = { version: 1, seed, firstSeason: 1 };
const bristol = teams[0];

test('ten named opening free agents own distinct originals across new careers and retain their saved faces', () => {
  const pool = openingFreeAgentMarket(cohort);
  const another = openingFreeAgentMarket({ ...cohort, seed: seed + 7 });
  assert.equal(pool.length, 10);
  assert.deepEqual(pool.map(entry => entry.player.appearance), another.map(entry => entry.player.appearance));
  assert.ok(freeAgents.every(p => !p.appearance));
  assert.deepEqual(pool.map(p => p.player.name), another.map(p => p.player.name));
  assert.deepEqual(pool.map(p => p.player.appearance.reserve), another.map(p => p.player.appearance.reserve));
  assert.equal(new Set(pool.map(p => p.player.appearance.reserve)).size, pool.length);
  const started = decodeLocalSeasonSave(JSON.stringify({ version: 12, currentSeason: 1, selectedTeamId: bristol.id,
    selectedTeamState: bristol, results: [], tactics: {}, rngSeed: seed, careerPhase: 'Regular Season',
    careerHistory: { ...createEmptyCareerHistory(), freeAgentMarket: pool, portraitCohort: cohort } }));
  const resumed = resumePortraitCohort(decodeLocalSeasonSave(encodeLocalSeasonSave(started)));
  assert.deepEqual(availableMarket(resumed.careerHistory, bristol), pool);
  // Resuming marks the first season whose arrivals the career has not yet shown, for faces and for names.
  assert.deepEqual(resumed.careerHistory.portraitCohort, { ...cohort, worldBankFrom: 2, namesFrom: 2 });
});

test('45 annual intakes keep returning college and overseas faces and never assign one original to different players', () => {
  const byPlayer = new Map();
  const generated = new Set();
  const originals = new Set();
  function track(player) {
    const appearance = player.appearance;
    assert.equal(appearance?.version, 2);
    const key = JSON.stringify(appearance);
    if (byPlayer.has(player.id)) {
      assert.equal(key, byPlayer.get(player.id), player.id);
      return;
    }
    byPlayer.set(player.id, key);
    if (appearance.reserve !== undefined) {
      assert.ok(!originals.has(appearance.reserve), 'Reused original for ' + player.id);
      originals.add(appearance.reserve);
    } else {
      const recipe = JSON.stringify(studioRecipe(appearance));
      assert.ok(!generated.has(recipe), 'Repeated generated face for ' + player.id);
      generated.add(recipe);
    }
  }
  openingFreeAgentMarket(cohort).forEach(({ player }) => track(player));
  let academy;
  for (let year = 1; year <= 45; year++) {
    const schools = collegeTeams(year, seed, [], cohort);
    for (const school of schools) school.roster.forEach(track);
    nablInternationalProspects(year, seed, cohort).forEach(({ player }) => track(player));
    if (year > 1) generateProspectClass(year, seed, cohort).forEach(track);
    academy = academyFor(academy, bristol, year, seed, cohort);
    academy.prospects.forEach(({ player }) => track(player));
  }
  assert.ok(byPlayer.size > 12000);
  assert.equal(originals.size, 24);
  assert.equal(generated.size + originals.size, byPlayer.size);
});

test('legacy careers preserve prepared classes, existing overseas cohorts and reconstructed college players through a club move', () => {
  const original = decodeLocalSeasonSave(JSON.stringify({ version: 12, currentSeason: 7, selectedTeamId: bristol.id,
    selectedTeamState: bristol, results: [], tactics: {}, rngSeed: seed, careerPhase: 'Regular Season',
    careerHistory: createEmptyCareerHistory() }));
  const regular = resumePortraitCohort(original);
  assert.equal(regular.careerHistory.portraitCohort.firstSeason, 8);
  const prepared = prepareProspectMarket(original.careerHistory, bristol, 8, seed);
  const offline = { ...original, careerPhase: 'Offseason', careerHistory: prepared };
  // The old build might only have previewed the class or already saved a signing from it.
  assert.equal(resumePortraitCohort({ ...original, careerPhase: 'Offseason' }).careerHistory.portraitCohort.firstSeason, 9);
  const restored = resumePortraitCohort(decodeLocalSeasonSave(encodeLocalSeasonSave(offline)));
  const legacy = restored.careerHistory.portraitCohort;
  assert.equal(legacy.firstSeason, 9);
  const destination = teams[1];
  const switched = transferClubOffice(restored.careerHistory, bristol, destination, startBoardEmployment(destination, 8, 22));
  assert.deepEqual(switched.portraitCohort, legacy);
  assert.deepEqual(prepareProspectMarket(switched, destination, 8, seed).freeAgentMarket, prepared.freeAgentMarket);
  const newPool = prepareProspectMarket(switched, destination, 9, seed).freeAgentMarket;
  assert.ok(newPool.filter(row => row.intakeSeason === 9).every(row => row.player.appearance.version === 2));
  for (const school of collegeTeams(9, seed, [], legacy)) {
    assert.ok(school.roster.some(p => p.entrySeason < 9));
    assert.ok(school.roster.some(p => p.entrySeason === 9));
    for (const p of school.roster) assert.equal(p.appearance?.version, p.entrySeason >= 9 ? 2 : undefined);
  }
  // An overseas player enters the universe at 19 and can return at 20, 21 and 22.
  for (const { player } of nablInternationalProspects(10, seed, legacy)) {
    assert.equal(player.appearance?.version, 10 - (player.age - 19) >= 9 ? 2 : undefined);
  }
  const oldAcademy = academyFor(undefined, bristol, 8, seed);
  oldAcademy.prospects[0].player.appearance = makeAppearance('previously-saved-custom-face');
  const next = academyFor(oldAcademy, bristol, 9, seed, legacy);
  assert.deepEqual(next.prospects.find(p => p.player.id === oldAcademy.prospects[0].player.id).player.appearance,
    oldAcademy.prospects[0].player.appearance);
  assert.ok(next.prospects.filter(p => p.intakeSeason === 9).every(p => p.player.appearance.version === 2));
});

test('adding portraits preserves the generated players’ names, ratings, declarations and contracts', () => {
  const plain = p => { const { appearance, ...person } = p; return person; };
  assert.deepEqual(generateProspectClass(7, seed, cohort).map(plain), generateProspectClass(7, seed).map(plain));
  const entrants = cfg => nablInternationalProspects(7, seed, cfg).map(({ player, ...row }) => ({ ...row, player: plain(player) }));
  assert.deepEqual(entrants(cohort), entrants(undefined));
  const history = { ...createEmptyCareerHistory(), talentSeed: seed };
  const old = rollRivalClubsForward(history, teams, bristol, 2);
  const next = rollRivalClubsForward({ ...history, portraitCohort: cohort }, teams, bristol, 2);
  const newRivals = Object.values(next.rivalRosters).flat().filter(p => p.id.startsWith('rival-'));
  assert.ok(newRivals.length > 0);
  assert.ok(newRivals.every(p => p.appearance.version === 2));
  for (const clubId of Object.keys(old.rivalRosters)) {
    assert.deepEqual(next.rivalRosters[clubId].map(plain), old.rivalRosters[clubId].map(plain));
  }
});

test('new careers use world faces for entering players across academy, market, college and international draft routes', () => {
  const modern = {...cohort,faces:3,worldBankFrom:1};
  const draft = nablInternationalProspects(11,seed,modern).map(p=>p.player);
  const all = [...draft,...collegeTeams(11,seed,[],modern).flatMap(t=>t.roster),
    ...generateProspectClass(11,seed,modern),...academyFor(undefined,bristol,11,seed,modern).prospects.map(p=>p.player)];
  assert.ok(all.length>1000);
  const originals = all.filter(p => p.appearance.reserve !== undefined);
  assert.deepEqual(originals.map(p => p.id), ['nabl-overseas-2015-0']);
  assert.ok(all.filter(p => p.appearance.reserve === undefined).every(p => p.appearance.bank === 2));
  assert.equal(new Set(all.map(p=>JSON.stringify(studioRecipe(p.appearance)))).size,all.length);
  const returning=nablInternationalProspects(12,seed,modern).map(p=>p.player).find(p=>draft.some(d=>d.id===p.id));
  assert.deepEqual(returning.appearance,draft.find(d=>d.id===returning.id).appearance);
});
