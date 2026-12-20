import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = path => vite.ssrLoadModule('/src/' + path + '.ts');
const { allStockClubs, competitions, leagueKeys } = await load('data/competitions');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await load('game/localSave');
const { rivalCoreRoster, rivalWageBudget, rollRivalClubsForward } = await load('game/rivalRollover');
const { getPlayerContract, getTeamAnnualWages } = await load('game/contracts');
const { transferWorld } = await load('game/transferWorld');
const { transferBook } = await load('game/transferBook');
const { openingClubBudget } = await load('game/clubBudgets');

const [home, former] = competitions.BSBL.teams;
const history = { ...createEmptyCareerHistory(), competitionRulesId: competitions.BSBL.id, talentSeed: 420 };
const club = (world, id) => world.find(entry => entry.club.id === id);
const registrations = (world, id) => world.filter(entry => entry.club.roster.some(p => p.id === id)).map(entry => entry.club.id);

test('a club retains its wage backing when a transfer drops out of the three-year log', () => {
  const buyer = competitions.IBL.teams.find(c => c.id === 'ibl-bct');
  const player = home.roster[0];
  const move = { season: 1, game: 0, kind: 'permanent', from: home.id, to: buyer.id, fromName: home.name,
    toName: buyer.name, fee: 60000, annualWage: 105000, minutes: 18, playerName: player.name, playerId: player.id };
  const prior = { ...history, clubBudgetVersion: 1, transferMarket: { version: 1, season: 3, clubId: home.id, serial: 12, moves: [move] } };
  const next = { ...prior, transferMarket: transferBook({ team: home, history: prior, clock: { season: 4, day: 0, clubGamesPlayed: 0 } }) };
  assert.deepEqual(next.transferMarket.moves, []);
  const backing = openingClubBudget(buyer, competitions.IBL.id).limit;
  assert.ok(backing > rivalWageBudget(buyer, history));
  for (const state of [prior, next]) assert.equal(rivalWageBudget(buyer, state), backing);
});

test('every division sees each active registration once, including custom names and active signings', () => {
  const ids = new Set(allStockClubs.map(c => c.id));
  const players = allStockClubs.flatMap(c => c.roster.map(p => p.id));
  assert.equal(new Set(players).size, players.length);
  for (const league of leagueKeys) {
    const [first, second] = competitions[league].teams;
    const team = { ...first, name: 'Custom managed club' };
    const deal = (id, startsIn, endsAfter) => ({
      teamId: second.id, player: { ...second.roster[0], id }, startsIn, endsAfter, source: 'draft',
    });
    const save = { ...history, competitionRulesId: competitions[league].id,
      rivalSignings: [deal('active', 1, 1), deal('future', 2, 3), deal('expired', 0, 0)] };
    const world = transferWorld(team, save, 1, competitions[league].teams);
    assert.deepEqual(new Set(world.map(entry => entry.club.id)), ids);
    assert.equal(world.length, ids.size);
    assert.deepEqual([...new Set(world.map(entry => entry.league))], leagueKeys);
    assert.equal(club(world, team.id).club, team);
    assert.equal(club(world, second.id).base.roster.length, second.roster.length);
    const registered = world.flatMap(entry => entry.club.roster.map(p => p.id));
    assert.equal(registered.length, players.length + 1);
    assert.equal(new Set(registered).size, registered.length);
    assert.deepEqual(registrations(world, 'active'), [second.id]);
    assert.equal(save.rivalRosters, undefined);
  }
  const renamed = { ...former, name: 'Old office' };
  const world = transferWorld(home, { ...history, formerManagedClubs: { [former.id]: renamed } }, 1);
  assert.equal(club(world, former.id).club.name, renamed.name);
});

test('Iberian movement changes division without duplicating either club', () => {
  const IBL = competitions.IBL.teams.map(c => c.id), IB2 = competitions.IB2.teams.map(c => c.id);
  [IBL[0], IB2[0]] = [IB2[0], IBL[0]];
  const season = 2;
  const managed = competitions.IB2.teams[0];
  const world = transferWorld(managed, { ...history, iberianPyramid: { IBL, IB2, season }, competitionRulesId: competitions.IBL.id }, season);
  assert.equal(club(world, managed.id).league, 'IBL');
  assert.equal(club(world, IB2[0]).league, 'IB2');
  assert.equal(new Set(world.map(entry => entry.club.id)).size, allStockClubs.length);
});

test('unplayed clubs age and replace players deterministically on the same payroll without storing 290 rosters', () => {
  const season = 40;
  const before = JSON.stringify(history);
  const world = transferWorld(home, history, season);
  const foreign = world.filter(entry => entry.league !== 'BSBL');
  for (const { base, club } of foreign) {
    const original = allStockClubs.find(c => c.id === club.id);
    assert.equal(rivalWageBudget(base), rivalWageBudget(original));
    assert.equal(getTeamAnnualWages(club), getTeamAnnualWages(original));
    assert.ok(club.roster.every(p => p.age < 43 && p.contract.yearsRemaining >= 1 && !original.roster.some(old => old.id === p.id)));
  }
  const ids = foreign.flatMap(entry => entry.club.roster.map(p => p.id));
  assert.equal(ids.length, new Set(ids).size);
  const otherSlot = transferWorld(home, { ...history, talentSeed: 421 }, season);
  assert.notEqual(club(world, 'nabl-bos').club.roster[0].name, club(otherSlot, 'nabl-bos').club.roster[0].name);
  const reopened = transferWorld(home, JSON.parse(before), season);
  assert.deepEqual(club(reopened, 'nabl-bos').club, club(world, 'nabl-bos').club);
  assert.equal(JSON.stringify(history), before);
});

test('foreign cores persist through rollover and export without recreating the purchased player or losing a sale', () => {
  const season = 11;
  const first = transferWorld(home, history, season);
  const seller = club(first, competitions.JPL.teams[0].id);
  const buyer = club(first, competitions.OPS.teams[0].id);
  const core = rivalCoreRoster(history, seller.base);
  const incoming = core.find(p => p.age < 30 && p.contract.yearsRemaining > 1);
  const outgoing = home.roster.find(p => p.age < 30 && getPlayerContract(p, home).yearsRemaining > 1
    && getPlayerContract(p, home).annualWage < 90000);
  const team = { ...home, roster: home.roster.map(p => p.id === outgoing.id ? incoming : p) };
  const prior = { ...history, rivalRosters: {
    [seller.club.id]: core.filter(p => p.id !== incoming.id),
    [buyer.club.id]: [...buyer.club.roster, { ...outgoing, contract: getPlayerContract(outgoing, home) }],
  } };
  const rolled = rollRivalClubsForward(prior, competitions.BSBL.teams, team, season + 1, {
    standings: [], games: [], draft: c => { assert.ok(competitions.BSBL.teams.includes(c)); return []; },
  });
  const snapshot = decodeLocalSeasonSave(JSON.stringify({ version: 12, selectedTeamId: team.id, selectedTeamState: team,
    currentSeason: season + 1, tactics: {}, careerHistory: rolled, results: [] }));
  const loaded = decodeLocalSeasonSave(encodeLocalSeasonSave(snapshot));
  const world = transferWorld(loaded.selectedTeamState, loaded.careerHistory, season + 1);
  assert.equal(Object.keys(loaded.careerHistory.rivalRosters).length, competitions.BSBL.teams.length - 1 + 2);
  assert.deepEqual(registrations(world, incoming.id), [team.id]);
  assert.deepEqual(registrations(world, outgoing.id), [buyer.club.id]);
  const signed = club(world, buyer.club.id).club.roster.find(p => p.id === outgoing.id);
  assert.equal(signed.age, outgoing.age + 1);
  assert.equal(signed.contract.annualWage, getPlayerContract(outgoing, home).annualWage);
  for (const rival of [seller, buyer]) {
    const next = club(world, rival.club.id).club;
    assert.ok(getTeamAnnualWages(next) <= rivalWageBudget(rival.base));
  }
  assert.equal(rollRivalClubsForward(rolled, competitions.BSBL.teams, team, season + 1), rolled);
});

test('a foreign North American club cannot avoid draft clearance through the British offseason pool', () => {
  const north = competitions.NABL.teams[0];
  const core = north.roster.slice(0, 8).map(p => ({ ...p, age: 24,
    contract: { yearsRemaining: 2, annualWage: 40000, status: 'Secure' } }));
  const player = { ...north.roster[8], id: 'intake-2-1', age: 19, overall: 60, potential: 68, role: 'Depth' };
  const roll = entry => rollRivalClubsForward({ ...history, rivalRosters: { [north.id]: core },
    freeAgentMarket: [entry] }, [home], home, 2, { games: [], standings: [] });
  const signed = h => h.rivalRosters[north.id].some(p => p.id === player.id);
  assert.equal(signed(roll({ player, intakeSeason: 2 })), false);
  assert.equal(signed(roll({ player: { ...player, age: 18 }, intakeSeason: 2, draftClearanceSeason: 1 })), false);
  assert.equal(signed(roll({ player, intakeSeason: 2, draftClearanceSeason: 1 })), true);
});
