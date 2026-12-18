import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = path => vite.ssrLoadModule('/src/' + path + '.ts');
const { competitions } = await load('data/competitions');
const { rollRivalClubsForward, rivalWageBudget } = await load('game/rivalRollover');
const { getTeamAnnualWages } = await load('game/contracts');
const { availableMarket } = await load('game/freeAgentMarket');
const { applyRivalRosters, decideMarketOffer, getRivalBid } = await load('game/rivalMarket');
const { placeRivalRookies } = await load('game/nablDraftRoster');
const { applyPostGameDevelopment } = await load('game/playerDevelopment');
const { createDefaultRotation } = await load('game/rotation');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await load('game/localSave');

const [managed, base, other] = competitions.BSBL.teams;
const before = { ...createEmptyCareerHistory(), talentSeed: 101, competitionRulesId: competitions.BSBL.id };
const deal = (annualWage = 80000, yearsRemaining = 2) => ({ annualWage, yearsRemaining, status: 'Secure' });
const vacancy = club => ({ ...club, roster: club.roster.map((p, i) => ({ ...p,
  age: i === 0 ? 45 : 26, contract: deal(), form: 70, morale: 70 })) });
const rival = vacancy(base);
const candidate = (id, age, annualWage = 60000) => ({
  player: { ...base.roster[0], id, age, contract: undefined },
  departure: { clubId: 'prior', club: 'Previous club', kind: 'Expired', annualWage },
});
const rebuild = { teamId: rival.id, played: 20, wins: 5 };
const contend = { teamId: rival.id, played: 20, wins: 17 };
const roll = (market, standing, games = []) => rollRivalClubsForward({ ...before, freeAgentMarket: market },
  [managed, rival], managed, 2, { standings: [standing], games });
const box = (teamId, player, minutes, points) => ({
  teamId, playerId: player.id, minutes, points, rebounds: 2, assists: 3,
});

test('completed results change rival priorities without reading hidden attributes or accepting unaffordable deals', () => {
  const youth = candidate('academy-ready', 20), veteran = candidate('proven-guard', 29);
  const market = [youth, veteran, candidate('too-expensive', 24, 900000)];
  const young = roll(market, rebuild);
  const experienced = roll(market, contend);
  assert.equal(young.rivalRosters[rival.id].at(-1).id, youth.player.id);
  assert.equal(experienced.rivalRosters[rival.id].at(-1).id, veteran.player.id);
  assert.equal(young.rivalRollover.rebuilding, 1);
  assert.equal(experienced.rivalRollover.contending, 1);
  assert.equal(young.rivalRollover.marketSignings, 1);
  assert.equal(young.rivalRollover.coverSignings, 0);
  const hidden = { ...youth, player: { ...youth.player, overall: 98, potential: 99, injury: { gamesRemaining: 4 } } };
  assert.equal(roll([hidden, veteran], contend).rivalRosters[rival.id].at(-1).id, veteran.player.id);
  assert.ok(availableMarket(young, managed).every(entry => entry.player.id !== youth.player.id));
  assert.equal(rollRivalClubsForward(young, [managed, rival], managed, 2), young);
});

test('a sustained public box-score sample affects a bid, and simultaneous offers produce one registration regardless of club order', () => {
  const market = [candidate('lead-guard', 26), candidate('second-guard', 26)];
  const picked = roll(market, contend).rivalRosters[rival.id].at(-1).id;
  const alternative = market.find(entry => entry.player.id !== picked);
  const games = Array.from({ length: 12 }, (_, i) => ({ fixtureId: 'prior-' + i, homeTeamId: 'prior',
    awayTeamId: managed.id, homeBoxScore: [box('prior', alternative.player, 34, 24)] }));
  assert.equal(roll(market, contend, games).rivalRosters[rival.id].at(-1).id, alternative.player.id);
  const clubs = [managed, rival, vacancy(other)];
  const run = list => rollRivalClubsForward({ ...before, freeAgentMarket: market }, list, managed, 2, { standings: [], games });
  const a = run(clubs);
  assert.deepEqual(run([...clubs].reverse()), a);
  const ids = Object.values(a.rivalRosters).flat().map(p => p.id);
  for (const entry of market) assert.equal(ids.filter(id => id === entry.player.id).length, 1);
  assert.equal(a.rivalRollover.marketSignings, 2);
});

test('only real appearances at the current club develop a rival once and keep the original salary through save/load', () => {
  const player = { ...rival.roster[1], age: 20, overall: 70, potential: 75, developmentProgress: 98 };
  const team = { ...rival, roster: rival.roster.map((p, i) => i === 1 ? player : p) };
  const rotation = createDefaultRotation(team);
  const minutes = rotation.find(r => r.playerId === player.id).minutes;
  const expected = applyPostGameDevelopment(team, rotation).team.roster[1];
  const row = box(team.id, player, minutes, 13);
  const game = { fixtureId: 'real', homeTeamId: team.id, awayTeamId: managed.id, homeBoxScore: [row, row] };
  const games = [game, game, { ...game, fixtureId: 'wrong', homeTeamId: 'other' },
    { ...game, fixtureId: 'dnp', homeBoxScore: [box(team.id, player, 0, 0)] }, { ...game, fixtureId: 'legacy', homeBoxScore: undefined }];
  const next = rollRivalClubsForward(before, [managed, team], managed, 2, { standings: [], games });
  const save = decodeLocalSeasonSave(JSON.stringify({ version: 12, selectedTeamId: managed.id, currentSeason: 2,
    tactics: {}, careerHistory: next, results: [] }));
  const restored = decodeLocalSeasonSave(encodeLocalSeasonSave(save)).careerHistory;
  const after = restored.rivalRosters[team.id].find(p => p.id === player.id);
  assert.equal(after.overall, expected.overall);
  assert.equal(after.developmentProgress, expected.developmentProgress);
  assert.equal(after.age, player.age + 1);
  assert.equal(after.contract.annualWage, player.contract.annualWage);
  assert.equal(after.contract.yearsRemaining, 1);
  assert.equal(restored.rivalRollover.developed, 1);
  assert.deepEqual(restored.rivalRollover, next.rivalRollover);
  assert.equal(player.overall, 70);
});

test('NABL reserves draft rights, respects agreed deals and leaves unaffordable or unqualified players unsigned', () => {
  const [user, club] = competitions.NABL.teams;
  const rookie = { ...candidate('col-drafted', 21).player, contract: deal(140000) };
  const signed = { ...candidate('signed-ahead', 29).player, contract: deal(50000) };
  const right = { season: 1, teamId: club.id, number: 1, player: rookie };
  const draft = { ...before, competitionRulesId: competitions.NABL.id, nablRookieRights: [right],
    rivalSignings: [{ teamId: club.id, player: signed, startsIn: 2, endsAfter: 3 }],
    freeAgentMarket: [{ player: rookie }, { player: signed }, { player: candidate('col-ineligible', 20).player, intakeSeason: 2 }] };
  const next = rollRivalClubsForward(draft, [user, club], user, 2, { standings: [], games: [], draft: () => [rookie] });
  const opening = placeRivalRookies(next, [user, club], user, 2);
  const active = applyRivalRosters([user, club], opening, 2, user.id)[1];
  assert.ok(getTeamAnnualWages(active) <= rivalWageBudget(club));
  assert.equal(active.roster.filter(p => p.id === signed.id).length, 1);
  assert.equal(active.roster.find(p => p.id === signed.id).age, signed.age);
  assert.equal(active.roster.filter(p => p.id === rookie.id).length + opening.nablRookieRights.length, 1);
  assert.ok(active.roster.every(p => p.id !== 'col-ineligible'));
  assert.equal(next.rivalRollover.marketSignings, 0);
});

test('a rival below its wage budget can honour an advertised bid after the manager passes', () => {
  const player = candidate('returning-starter', 28, 175000);
  const history = { ...before, freeAgentMarket: [player], rivalRosters: {
    [base.id]: base.roster.map(p => ({ ...p, contract: deal(85000) })),
  } };
  const clubs = [managed, base];
  const bid = getRivalBid(player, clubs, managed, history, 2);
  assert.equal(bid.annualWage, 175000);
  const accepted = decideMarketOffer(managed, history, player.player.id, clubs, 2, false, 'Pass');
  const signed = accepted.history.rivalSignings[0];
  assert.equal(signed.player.contract.annualWage, bid.annualWage);
  assert.equal(signed.teamId, bid.club.id);
  const active = applyRivalRosters(clubs, accepted.history, 2, managed.id)[1];
  assert.ok(getTeamAnnualWages(active) <= rivalWageBudget(base));
  assert.equal(getRivalBid(candidate('too-expensive', 28, 2000000), clubs, managed, history, 2), undefined);
});
