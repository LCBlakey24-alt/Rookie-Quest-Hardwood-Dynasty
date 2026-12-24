import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const load = path => server.ssrLoadModule('/src/' + path + '.ts');
const { teams } = await load('data/teams');
const { competitions } = await load('data/competitions');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { BSBL_RULES, NABL_RULES } = await load('game/competitionRules');
const contracts = await load('game/contracts');
const market = await load('game/freeAgentMarket');
const rivals = await load('game/rivalMarket');
const { transferClubOffice } = await load('game/clubAppointment');
const { startBoardEmployment } = await load('game/boardEmployment');
const workload = await load('game/rivalWorkload');
const { ageCareerPlayer } = await load('game/careerPipeline');
const { canSubmitFreeAgentOffer } = await load('game/freeAgents');
const academy = await load('game/britishAcademy');
const { tradePreview } = await load('game/clubTrades');
const deals = await load('game/sponsorDeals');
const { seasonForecast } = await load('game/clubForecast');
const { openingArena, readArena } = await load('game/arenaOperations');

const open = (team, rules = BSBL_RULES) => market.establishMarketBaseline(
  { ...createEmptyCareerHistory(), competitionRulesId: rules.id, clubBudgetVersion: 1 }, team);
const knock = { type: 'Ankle', severity: 'Minor', gamesRemaining: 3 };
const hurt = (team, id, injury = knock) => ({ ...team, roster: team.roster.map(p => p.id === id ? { ...p, injury } : p) });
const bristol = contracts.lockRosterContracts(teams.find(t => t.id === 'bristol-breakers'));
const glasgow = contracts.lockRosterContracts(teams.find(t => t.id === 'glasgow-giants'));
const moveTo = (history, from, to) => transferClubOffice(history, from, to, startBoardEmployment(to, 2, 22));

test('a player released after a change of club can still be found, signed again or picked up by a rival', () => {
  for (const stale of [false, true]) {
    let history = moveTo(open(bristol), bristol, glasgow);
    assert.equal(history.rivalRosters[glasgow.id], undefined, 'the managed squad has one record only');
    assert.equal(history.rivalRosters[bristol.id].length, bristol.roster.length);
    // Careers saved before the fix still hold the squad as it was on the first day.
    if (stale) history = { ...history, rivalRosters: { ...history.rivalRosters, [glasgow.id]: glasgow.roster } };
    const player = glasgow.roster.find(p => contracts.canReleasePlayer(glasgow, p.id).approved);
    const released = market.releaseToMarket(glasgow, history, player.id);
    assert.ok(market.availableMarket(released.history, released.team).some(row => row.player.id === player.id));
    assert.ok(market.signFromMarket(released.team, released.history, player.id, false)?.team.roster.some(p => p.id === player.id));
  }
});

test('changing clubs hands injuries over both ways, and every one of them can heal', () => {
  const mine = bristol.roster[1], theirs = glasgow.roster[2];
  const record = { season: 2, clubs: { [glasgow.id]: { lastDay: 40, fatigue: {} } },
    injuries: { [theirs.id]: { clubId: glasgow.id, lastDay: 40, injury: { ...knock, gamesRemaining: 4 } } } };
  const move = workload.handOverInjuries(record, 2, 41, hurt(bristol, mine.id), glasgow);
  assert.equal(move.former.roster.find(p => p.id === mine.id).injury, null);
  assert.deepEqual(move.record.injuries, { [mine.id]: { clubId: bristol.id, lastDay: 41, injury: knock } });
  assert.deepEqual(move.next.roster.find(p => p.id === theirs.id).injury, { ...knock, gamesRemaining: 4 });
  // The old club sits its player out, then has the player back when the clear days have passed.
  const plays = day => workload.prepareRival(move.former, move.record, 2, day, { injuries: true }).team.roster.some(p => p.id === mine.id);
  assert.equal(plays(42), false);
  assert.equal(plays(60), true);
  // With nobody hurt nothing is invented.
  const quiet = workload.handOverInjuries(undefined, 2, 41, bristol, glasgow);
  assert.equal(quiet.record, undefined);
  assert.deepEqual(quiet.next.roster, glasgow.roster);
});

test('an injured player is not swapped, and no rival signs one from the market', () => {
  const [out] = bristol.roster, [incoming] = glasgow.roster;
  const context = team => ({ team, clubs: teams, history: open(team), clock: { season: 1, clubGamesPlayed: 0, day: 1 }, round: 1 });
  const terms = { rivalId: glasgow.id, outgoingId: out.id, incomingId: incoming.id };
  assert.match(tradePreview(context(hurt(bristol, out.id)), terms).reason, /medical clearance/);
  const entry = { player: { ...bristol.roster[4], injury: null }, departure: { club: 'Elsewhere', clubId: 'elsewhere', kind: 'Released', annualWage: 30000 } };
  const thin = teams.map(t => ({ ...t, roster: t.roster.slice(0, 9) }));
  const bid = injury => rivals.getRivalBid({ ...entry, player: { ...entry.player, id: 'someone-new', injury } }, thin, thin[0], open(bristol), 1);
  assert.ok(bid(null));
  assert.equal(bid(knock), undefined);
});

test('everyone is fit again after a summer', () => {
  assert.equal(ageCareerPlayer({ ...bristol.roster[0], injury: knock }).injury, null);
  assert.equal(ageCareerPlayer({ ...bristol.roster[0], injury: undefined }).injury, undefined);
});

test('contracts can never promise more minutes than a match has', () => {
  const promised = (team, minutes) => ({ ...team, roster: team.roster.slice(0, 9).map((p, i) => ({ ...p, contract: { ...p.contract, promisedMinutes: minutes[i] } })) });
  const target = { ...glasgow.roster[8], id: 'free-agent-x' };
  const offer = (team, promisedMinutes) => canSubmitFreeAgentOffer(target, team, false,
    { replacementWageLimit: 1e9, negotiatedTerms: { annualWage: 20000, yearsRemaining: 1, promisedMinutes } });
  const full = promised(bristol, [28, 28, 28, 28, 28, 28, 28]);
  assert.equal(offer(full, 8).approved, false);
  assert.match(offer(full, 8).reason, /204 minutes a game\. A team has 200/);
  assert.equal(offer(promised(bristol, [28, 28, 28, 28, 28, 28, 18]), 8).approved, true);
  assert.equal(offer(promised(bristol, [28, 28, 28, 28, 28, 28]), 28).approved, true);
  // The North American game is longer.
  const [nabl] = competitions.NABL.teams.map(contracts.lockRosterContracts);
  assert.equal(offer(promised(nabl, [28, 28, 28, 28, 28, 28, 28]), 28).approved, true);
});

test('an academy graduate released by a North American club stays on the market', () => {
  let team = contracts.lockRosterContracts(competitions.NABL.teams[0]), history = open(team, NABL_RULES);
  while (team.roster.length > 12) ({ team, history } = market.releaseToMarket(team, history, team.roster.find(p => contracts.canReleasePlayer(team, p.id).approved).id));
  const youth = academy.academyFor(undefined, team, 1, 7229), graduate = youth.prospects.find(p => p.player.age === 18).player;
  const signed = academy.promoteAcademyProspect(youth, team, graduate.id, 1, 1e9);
  const released = market.releaseToMarket(signed.team, { ...history, britishAcademy: signed.academy }, graduate.id);
  assert.ok(market.availableMarket(released.history, released.team).some(row => row.player.id === graduate.id));
  // A teenager who never signed for a club still has to go through the draft.
  const unsigned = { ...released.history, freeAgentMarket: [{ player: { ...graduate, id: 'never-signed' } }] };
  assert.equal(market.availableMarket(unsigned, released.team).length, 0);
});

test('signing a sponsor and leaving at once never earns anything', () => {
  for (let seed = 0; seed < 200; seed++) {
    const place = { seed, season: 1, clubId: bristol.id, competition: 'BSBL', seats: 2000, reputation: 70, played: 0, total: 24 };
    const start = { ...openingArena(), balance: 100000 };
    for (const offer of deals.offersFor(undefined, place)) {
      const signed = deals.signOffer(start, place, offer.id), left = deals.endDeal(signed, place, offer.id);
      assert.ok(left.partners.deals[0].ended && left.balance <= start.balance, offer.id);
    }
  }
});

test('a club on budget in the middle of the table breaks even, and its place in the table moves the forecast', () => {
  for (const { teams: clubs } of Object.values(competitions)) for (const club of clubs) {
    const team = contracts.lockRosterContracts(club), wageBudget = contracts.getTeamAnnualWages(team);
    const profit = position => { const { revenue, costs } = seasonForecast(team, { wageBudget, position, clubs: clubs.length }); return revenue - costs; };
    assert.ok(Math.abs(profit(0)) < wageBudget * .15 + 40000, team.id);
    assert.ok(profit(1) > profit(0) && profit(0) > profit(clubs.length), team.id);
  }
});

test('one damaged part of an arena record never costs the club its other upgrades', () => {
  const sound = { ...openingArena(), balance: 5400, levels: { ...openingArena().levels, court: 6, seating: 4 } };
  assert.equal(readArena(sound), sound);
  const mended = readArena({ ...sound, levels: { ...sound.levels, baskets: 99 }, settled: 'broken', booking: { event: 'gone' } });
  assert.equal(mended.levels.court, 6);
  assert.equal(mended.levels.seating, 4);
  assert.equal(mended.levels.baskets, openingArena().levels.baskets);
  assert.equal(mended.balance, 5400);
  assert.deepEqual(mended.settled, []);
  assert.equal(mended.booking, undefined);
  assert.deepEqual(readArena(null), openingArena());
});
