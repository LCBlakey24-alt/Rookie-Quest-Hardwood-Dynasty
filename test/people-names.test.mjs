import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/' + name + '.ts');
const names = await mod('game/peopleNames');
const { allStockClubs, competitions, leagueKeys, showOpeningNames, firstOpeningName } = await mod('data/competitions');
const { freeAgents } = await mod('data/freeAgents');
const { collegeTeams } = await mod('data/collegeTeams');
const { nablInternationalProspects } = await mod('data/nablInternationalProspects');
const { generateProspectClass } = await mod('game/careerPipeline');
const { rivalManager } = await mod('game/clubTrades');
const { academyFor, academyNamesFor } = await mod('game/britishAcademy');
const { resumePortraitCohort } = await mod('game/portraitCohorts');
const { rollRivalClubsForward } = await mod('game/rivalRollover');
const { createEmptyCareerHistory } = await mod('types/careerSave');

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
const seed = 4427;
/** A career begun before the shared lists: it has a portrait cohort but no `namesFrom`. */
const earlier = { version: 1, seed, firstSeason: 1, faces: 3, worldBankFrom: 1 };
/** A career begun with them. It has no `openingNames`, so both see the same rosters; test/opening-names.test.mjs covers that marker. */
const fresh = { ...earlier, namesFrom: 1 };
const people = roster => roster.map(p => [p.id, p.name, p.age, p.overall, p.potential, p.position]);
const departures = [{ playerId: 'col-1-1-p1-e1', season: 1 }, { playerId: 'col-3-2-p4-e-2', season: 1 }, { playerId: 'col-9-5-p7-e2', season: 3 }];
const academy = (league, season, cohort, careerSeed = seed) => {
  // The first academies borrow name parts from the league's rosters, so each career must see its own.
  showOpeningNames(cohort?.openingNames);
  return academyFor(undefined, competitions[league].teams[0], season, careerSeed, cohort,
    academyNamesFor(league, competitions[league].teams)).prospects.map(p => p.player);
};
const stockNames = new Set([...allStockClubs.flatMap(club => club.roster.flatMap(p => [p.name, firstOpeningName(p)])), ...freeAgents.map(p => p.name)]);
const firstNames = new Set([...names.legacyGiven.flatMap(a => names.legacyFamily.map(b => `${a} ${b}`)),
  ...names.legacyCollegeGiven.flatMap(a => names.legacyCollegeFamily.map(b => `${a} ${b}`))]);
const parts = name => [name.slice(0, name.indexOf(' ')), name.slice(name.indexOf(' ') + 1)];

test('the lists are pinned, repeat nothing, and hold no name a stock roster or the first generators can produce', () => {
  const { lists, seasons, generations, leftOut, unformed } = names.nameLists(seed);
  // Pinned on purpose. College rosters, draft boards and academy intakes are recomputed from these lists,
  // so a change here renames people in existing careers. See src/game/peopleNames.ts before touching them.
  assert.deepEqual(Object.fromEntries(Object.entries(lists).map(([key, list]) => [key, [list.length, digest([...list].sort())]])), {
    general: [2948, '27cc5eb4cbc30def'], college: [13725, '9f72f19655b77fd7'],
    'local:NABL': [438, '9d1d45aec7852c93'], 'local:IBL': [212, '80ed70b06334bcd6'], 'local:IB2': [258, '49822795f0a5ccbf'],
    'local:ECL': [190, 'a3289125b7cc0bbb'], 'local:FPL': [106, '996db6545edcb9c0'], 'local:GBL': [120, '9aff287019b98389'],
    'local:IPL': [102, '94e9bc428f388288'], 'local:TSL': [109, '9baf7cd3386b8f3c'], 'local:LPL': [183, '8600cd5896bfb7db'],
    'local:HBL': [130, 'ba2897b462244f95'], 'local:BPL': [113, 'c075d69bf7c68a4a'], 'local:APL': [118, '75403b415313bcef'],
    'local:OPS': [145, 'a1a1e084b261f064'], 'local:KPL': [167, '32931d4ba1285645'], 'local:CPL': [131, '2113ac970b0d6ec7'],
    'local:JPL': [140, 'cd7eddc9442e1ed3'],
  });
  // One career's order is part of the contract too.
  assert.deepEqual([digest(lists.general), digest(lists.college), digest(lists['local:JPL'])],
    ['16324d991a355982', '8dc5c46e12f34b07', 'd1607d799b5a1482']);
  assert.equal(seasons, 89);
  assert.equal(generations, 14);
  // The names screened out: each is spelt as a list would form it, none is listed twice, and none is handed out.
  assert.equal(leftOut.length, 560);
  assert.equal(new Set(leftOut).size, leftOut.length);
  assert.deepEqual(unformed, []);
  const handedOut = new Set(Object.values(lists).flat());
  assert.deepEqual(leftOut.filter(name => handedOut.has(name)), []);
  assert.deepEqual([...handedOut].filter(name => parts(name)[0] === parts(name)[1]), []);
  assert.deepEqual(Object.keys(lists).filter(key => key.startsWith('local:')).map(key => key.slice(6)), leagueKeys.filter(key => key !== 'BSBL'));

  const owner = new Map();
  for (const [key, list] of Object.entries(lists)) for (const name of list) {
    assert.match(name, /^\S+ \S+( \S+)?$/, name);
    assert.ok(!stockNames.has(name), `${name} in ${key} is a stock name`);
    assert.ok(!firstNames.has(name), `${name} in ${key} can be drawn by a first generator`);
    assert.ok(!owner.has(name), `${name} is in ${owner.get(name)} and ${key}`);
    owner.set(name, key);
  }
  // Another career walks the same names in a different order.
  const other = names.nameLists(seed + 1).lists;
  for (const key of Object.keys(lists)) {
    assert.deepEqual([...other[key]].sort(), [...lists[key]].sort(), key);
    assert.notDeepEqual(other[key], lists[key], key);
  }
  // People who arrive together sit next to each other, and neighbours in the two big lists share no name part.
  for (const key of ['general', 'college']) for (const [side, width] of [[0, 24], [1, 24]]) {
    const last = new Map();
    lists[key].forEach((name, index) => {
      const part = parts(name)[side];
      assert.ok(!last.has(part) || index - last.get(part) >= width, `${part} repeats within ${width} places of ${key}`);
      last.set(part, index);
    });
  }
});

test('a career without the marker keeps every generated name, with or without a portrait cohort', () => {
  for (const cohort of [undefined, earlier]) {
    assert.equal(digest([1, 2, 7].flatMap(season => [1, 4427, 99173].map(careerSeed =>
      collegeTeams(season, careerSeed, season > 1 ? departures : [], cohort).map(team => people(team.roster))))), 'dfc923b34fbdfb4e');
    assert.equal(digest([1, 2, 3, 9].map(season => nablInternationalProspects(season, seed, cohort).map(row =>
      [row.player.id, row.player.name, row.player.age, row.player.overall, row.player.potential, row.origin, row.declaredDaysBefore, row.withdrew]))),
    'ef26492a7923521c');
    assert.equal(digest([2, 3, 4, 5, 12].map(season => people(generateProspectClass(season, seed, cohort)))), '1114fdd3a4cda7ed');
    assert.equal(digest(['BSBL', 'FPL', 'JPL', 'NABL', 'IBL'].map(league => [1, 2, 3].map(season => people(academy(league, season, cohort))))),
      '4ae87bae2d8b1c43');
    assert.equal(digest(allStockClubs.map(club => [club.id, rivalManager(club.id, cohort)])), '4dff51c17be40ed2');
  }
});

test('a career begun with the lists differs from an earlier one in names alone', () => {
  const unnamed = player => ({ ...player, name: '' });
  const { lists } = names.nameLists(seed);
  const general = new Set(lists.general), college = new Set(lists.college);
  for (const season of [1, 2, 7]) {
    const was = collegeTeams(season, seed, season > 1 ? departures : [], earlier), now = collegeTeams(season, seed, season > 1 ? departures : [], fresh);
    assert.deepEqual(now.map(team => ({ ...team, roster: team.roster.map(unnamed) })), was.map(team => ({ ...team, roster: team.roster.map(unnamed) })));
    for (const team of now) {
      for (const player of team.roster) assert.ok(college.has(player.name), player.name);
      // An opening roster arrives together: ten team-mates, ten given names and ten family names.
      // Later arrivals are only guaranteed a full name of their own.
      if (season === 1) for (const side of [0, 1]) assert.equal(new Set(team.roster.map(p => parts(p.name)[side])).size, 10, team.name);
    }
    assert.equal(new Set(now.flatMap(team => team.roster.map(p => p.name))).size, 960);
  }
  for (const season of [1, 2, 9]) {
    const was = nablInternationalProspects(season, seed, earlier), now = nablInternationalProspects(season, seed, fresh);
    assert.deepEqual(now.map(row => ({ ...row, player: unnamed(row.player) })), was.map(row => ({ ...row, player: unnamed(row.player) })));
    assert.equal(new Set(now.map(row => row.player.name)).size, 40);
    // Each origin borrows the name parts of its own league.
    const origins = ['IB2', 'FPL', 'GBL', 'LPL', 'HBL', 'TSL', 'JPL', 'OPS', 'BPL', 'APL'];
    now.forEach((row, index) => assert.ok(lists['local:' + origins[index % 10]].includes(row.player.name), `${row.origin}: ${row.player.name}`));
  }
  for (const season of [2, 5, 12]) {
    const was = generateProspectClass(season, seed, earlier), now = generateProspectClass(season, seed, fresh);
    assert.deepEqual(now.map(unnamed), was.map(unnamed));
    assert.ok(now.every(p => general.has(p.name)));
    assert.equal(new Set(now.flatMap(p => parts(p.name))).size, 20);
  }
  for (const league of ['BSBL', 'FPL', 'JPL', 'NABL', 'IBL', 'CPL']) for (const season of [1, 2, 3]) {
    const was = academy(league, season, earlier), now = academy(league, season, fresh);
    assert.deepEqual(now.map(unnamed), was.map(unnamed));
    const list = league === 'BSBL' ? general : new Set(lists['local:' + league]);
    assert.ok(now.every(p => list.has(p.name)), `${league}: ${now.map(p => p.name)}`);
  }
  // Japan's stock rosters use every combination of their own name parts, so its academy used to add initials.
  assert.ok(academy('JPL', 1, earlier).some(p => /\.$/.test(p.name)));
  assert.ok(!academy('JPL', 1, fresh).some(p => /\.$/.test(p.name)));
  const managers = allStockClubs.map(club => rivalManager(club.id, fresh));
  assert.equal(new Set(managers).size, allStockClubs.length);
  assert.ok(managers.every(name => general.has(name)));
  assert.ok(allStockClubs.length > new Set(allStockClubs.map(club => rivalManager(club.id))).size, 'the first generator repeated manager names');
});

test('sixty seasons of college, draft and academy arrivals never put one name on two people', () => {
  const home = competitions.NABL.teams[0], homeNames = academyNamesFor('NABL', competitions.NABL.teams);
  for (const careerSeed of [1, seed, 99173]) {
    const cohort = { ...fresh, seed: careerSeed };
    const left = [];
    const named = new Map();
    const lastHeld = new Map();
    for (let season = 1; season <= 60; season++) {
      const present = new Map();
      const meet = (id, name) => {
        if (named.has(id)) assert.equal(name, named.get(id), `${id} was renamed in season ${season}`);
        named.set(id, name);
        assert.ok(!present.has(name) || present.get(name) === id, `${name}: ${present.get(name)} and ${id} in season ${season}`);
        present.set(name, id);
        const before = lastHeld.get(name);
        // A name comes round again only once its last holder has been out of sight for a playing career's best years.
        assert.ok(!before || before.id === id || season - before.season >= 12, `${name} returned after ${before && season - before.season} seasons`);
        lastHeld.set(name, { id, season });
        assert.ok(!stockNames.has(name) && !firstNames.has(name), name);
      };
      const schools = collegeTeams(season, careerSeed, left, cohort);
      for (const school of schools) for (const player of school.roster) meet(player.id, player.name);
      for (const { player } of nablInternationalProspects(season, careerSeed, cohort)) meet(player.id, player.name);
      for (const { player } of academyFor(undefined, home, season, careerSeed, cohort, homeNames).prospects) meet(player.id, player.name);
      // Heavy early entry: three players leave a third of the schools every year, so places turn over fast.
      schools.forEach((school, index) => {
        if ((index + season) % 3 === 0) for (const player of school.roster.slice(0, 3)) left.push({ playerId: player.id, season });
      });
    }
    assert.ok(named.size > 9000, String(named.size));
  }
});

test('sixty seasons of prospect classes, British academy intakes, stand-ins, cover signings and managers share no name', () => {
  const cohort = { ...fresh, seed: 99173 };
  const held = new Set(allStockClubs.map(club => rivalManager(club.id, cohort)));
  const take = name => { assert.ok(!held.has(name), name); assert.ok(!stockNames.has(name) && !firstNames.has(name), name); held.add(name); };
  for (let season = 1; season <= 60; season++) {
    generateProspectClass(season, 99173, cohort).forEach(p => take(p.name));
    academy('BSBL', season, cohort, 99173).forEach(p => take(p.name));
    for (let index = 0; index < 8; index++) take(names.caretakerName(cohort, season, index));
    for (let ordinal = 0; ordinal < 6; ordinal++) take(names.coverName(cohort, season, ordinal, held));
  }
  assert.equal(held.size, allStockClubs.length + 60 * (10 + 4 + 8 + 6));
  // A cover signing steps past a name someone already holds.
  const first = names.coverName(cohort, 70, 0, new Set()), second = names.coverName(cohort, 70, 1, new Set());
  assert.notEqual(first, second);
  assert.equal(names.coverName(cohort, 70, 0, new Set([first])), second);
});

test('only people who arrive from the marked season on take the new names', () => {
  const later = { ...earlier, namesFrom: 5 };
  const { lists } = names.nameLists(seed);
  const college = new Set(lists.college), general = new Set(lists.general);
  for (const season of [3, 5, 8]) {
    const was = new Map(collegeTeams(season, seed, [], earlier).flatMap(team => team.roster.map(p => [p.id, p.name])));
    for (const team of collegeTeams(season, seed, [], later)) for (const player of team.roster) {
      if (player.entrySeason >= 5) assert.ok(college.has(player.name), `${player.id} ${player.name}`);
      else assert.equal(player.name, was.get(player.id), player.id);
    }
    const before = new Map(nablInternationalProspects(season, seed, earlier).map(row => [row.player.id, row.player.name]));
    for (const { player } of nablInternationalProspects(season, seed, later)) {
      const entry = season - (player.age - 19);
      if (entry >= 5) assert.notEqual(player.name, before.get(player.id), player.id);
      else assert.equal(player.name, before.get(player.id), player.id);
    }
    const prospects = generateProspectClass(season, seed, later), old = generateProspectClass(season, seed, earlier);
    if (season >= 5) assert.ok(prospects.every(p => general.has(p.name)));
    else assert.deepEqual(prospects, old);
    if (season >= 5) assert.ok(academy('BSBL', season, later).every(p => general.has(p.name)));
    else assert.deepEqual(academy('BSBL', season, later), academy('BSBL', season, earlier));
    // Other leagues' academies drew from the same combinations before, so a resumed career keeps that generator for good.
    for (const league of ['FPL', 'NABL', 'JPL']) assert.deepEqual(academy(league, season, later), academy(league, season, earlier));
  }
  // Managers are not arrivals: a resumed career keeps the ones it has shown.
  for (const club of allStockClubs.slice(0, 40)) assert.equal(rivalManager(club.id, later), rivalManager(club.id));
});

test('resuming an older save marks only what it has not shown, once', () => {
  const save = (history, extra = {}) => ({ currentSeason: 7, careerPhase: 'Regular Season', rngSeed: 11, careerHistory: { ...createEmptyCareerHistory(), ...history }, ...extra });
  assert.deepEqual(resumePortraitCohort(save({})).careerHistory.portraitCohort, { version: 1, seed: 11, firstSeason: 8, worldBankFrom: 8, namesFrom: 8 });
  // The next season's class may already be on screen in an offseason, or prepared and stored.
  assert.equal(resumePortraitCohort(save({}, { careerPhase: 'Offseason' })).careerHistory.portraitCohort.namesFrom, 9);
  assert.equal(resumePortraitCohort(save({ prospectIntakeSeason: 9 })).careerHistory.portraitCohort.namesFrom, 10);
  // A career that already has its portrait markers keeps them and gains only the names marker.
  const marked = { version: 1, seed: 5, firstSeason: 3, worldBankFrom: 4 };
  assert.deepEqual(resumePortraitCohort(save({ portraitCohort: marked })).careerHistory.portraitCohort, { ...marked, namesFrom: 8 });
  const settled = save({ portraitCohort: { ...marked, namesFrom: 8 } }, { currentSeason: 12 });
  assert.equal(resumePortraitCohort(settled), settled);
  const begun = save({ portraitCohort: fresh }, { currentSeason: 30 });
  assert.equal(resumePortraitCohort(begun), begun);
});

test('a rival short of players signs cover under a name nobody in the league holds', () => {
  const clubs = competitions.BSBL.teams, managed = clubs[0];
  // Every rival starts the offseason with five players, so each must add cover to reach a playing squad.
  const short = Object.fromEntries(clubs.slice(1).map(club => [club.id, club.roster.slice(0, 5).map(player => ({ ...player,
    contract: { annualWage: 30000, yearsRemaining: 3, status: 'Secure' } }))]));
  const base = { ...createEmptyCareerHistory(), talentSeed: seed, freeAgentMarket: [] };
  const run = cohort => rollRivalClubsForward({ ...base, portraitCohort: cohort, rivalRosters: undefined },
    clubs.map(club => club.id === managed.id ? club : { ...club, roster: short[club.id] }), managed, 2);
  const was = run(earlier), now = run(fresh);
  assert.ok(now.rivalRollover.coverSignings >= 11, JSON.stringify(now.rivalRollover));
  assert.equal(now.rivalRollover.coverSignings, was.rivalRollover.coverSignings);
  const covers = history => Object.values(history.rivalRosters).flat().filter(player => player.id.startsWith('rival-'));
  const general = new Set(names.nameLists(seed).lists.general);
  assert.ok(covers(now).every(player => general.has(player.name)));
  assert.equal(new Set(covers(now).map(player => player.name)).size, covers(now).length);
  // Nothing but the names differs.
  assert.deepEqual(covers(now).map(player => ({ ...player, name: '' })), covers(was).map(player => ({ ...player, name: '' })));
  const everyone = [...managed.roster, ...Object.values(now.rivalRosters).flat()].map(player => player.name);
  assert.equal(new Set(everyone).size, everyone.length);
});
