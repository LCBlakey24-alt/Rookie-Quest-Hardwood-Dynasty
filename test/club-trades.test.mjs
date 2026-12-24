import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (file) => vite.ssrLoadModule('/src/game/' + file + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { tradePreview, submitClubTrade, confirmClubTrade, tradeEmail, replyIsVisible, requestTradeScout, requestTradeMedical, tradeMedicalBlock } = await mod('clubTrades');
const { lockRosterContracts, getPlayerContract, getTeamAnnualWages } = await mod('contracts');
const { applyRivalRosters } = await mod('rivalMarket');
const { availableMarket } = await mod('freeAgentMarket');
const { rollRivalClubsForward } = await mod('rivalRollover');
const { archiveCompletedSeason } = await mod('careerRollover');
const { simulateGame } = await mod('simulateGame');
const { createSeededRng } = await mod('rng');
const { profileGameLog } = await mod('playerProfile');
const team = lockRosterContracts(teams[0]);
const rival = teams.find(({ name }) => name === 'Glasgow Giants');
const other = teams.find(({ id }) => id !== rival.id && id !== team.id);
const terms = { outgoingId: 'bristol-1', incomingId: 'glasgow-8', rivalId: rival.id };
const clock = { season: 1, clubGamesPlayed: 0, day: 0 };
const open = { team, clubs: teams, history: createEmptyCareerHistory(), clock, round: 1 };
const tuesday = { ...clock, day: 1 };

test('an offer waits a simulated day, a counter names an alternative, and no agreement moves players by itself', () => {
  const counter = submitClubTrade(open, { ...terms, outgoingId: 'bristol-2' });
  assert.equal(counter.clubTradeOffer.reply.kind, 'counter');
  assert.equal(counter.clubTradeOffer.reply.outgoingId, terms.outgoingId);
  assert.equal(tradeEmail(counter, clock), undefined);
  assert.equal(replyIsVisible(counter.clubTradeOffer, tuesday), true);
  assert.match(tradeEmail(counter, tuesday).body, /Kai Mercer/);
  const pending = { ...open, history: counter };
  assert.equal(submitClubTrade(pending, terms), null);
  assert.equal(confirmClubTrade({ ...pending, clock: tuesday }), null);
  const revise = submitClubTrade({ ...pending, clock: tuesday }, terms);
  assert.equal(revise.clubTradeOffer.reply.kind, 'accept');
  assert.match(tradeEmail(revise, { ...tuesday, clubGamesPlayed: 1, day: 0 }).subject, /accepted in principle/);
  assert.equal(revise.completedClubTrades, undefined);
  const lowValue = { ...team, roster: team.roster.map((p) => ({ ...p, overall: 45, potential: 45 })) };
  const rejected = submitClubTrade({ ...open, team: lowValue }, terms);
  assert.equal(rejected.clubTradeOffer.reply.kind, 'reject');
  assert.equal(confirmClubTrade({ ...open, team: lowValue, history: rejected, clock: tuesday }), null);
});

test('confirming a saved agreement moves both active contracts once, without cloning players or market listings', () => {
  const preview = tradePreview(open, terms);
  assert.ok(preview.ok);
  const oldWage = getPlayerContract(preview.outgoing, team);
  const oldRivalWage = getPlayerContract(preview.incoming, rival);
  const offered = submitClubTrade(open, terms);
  assert.equal(confirmClubTrade({ ...open, history: offered }), null);
  const agreed = { ...open, history: JSON.parse(JSON.stringify(offered)), clock: tuesday };
  const done = confirmClubTrade(agreed);
  const restored = JSON.parse(JSON.stringify(done));
  const clubs = applyRivalRosters(teams.map((club) => club.id === team.id ? restored.team : club), restored.history, 1, team.id);
  const playedFor = (id) => clubs.filter((club) => club.roster.some((player) => player.id === id)).map(({ id }) => id);
  assert.deepEqual(playedFor(terms.outgoingId), [rival.id]);
  assert.deepEqual(playedFor(terms.incomingId), [team.id]);
  assert.deepEqual(restored.team.roster.find(({ id }) => id === terms.incomingId).contract, oldRivalWage);
  assert.deepEqual(clubs.find(({ id }) => id === rival.id).roster.find(({ id }) => id === terms.outgoingId).contract, oldWage);
  assert.equal(getTeamAnnualWages(restored.team), preview.homeWages);
  assert.equal(getTeamAnnualWages(clubs.find(({ id }) => id === rival.id)), preview.awayWages);
  assert.equal(availableMarket(restored.history, restored.team).some(({ player }) => [terms.outgoingId, terms.incomingId].includes(player.id)), false);
  assert.equal(confirmClubTrade({ ...agreed, ...restored }), null);
  assert.equal(restored.history.completedClubTrades.length, 1);
  assert.equal(tradeEmail(restored.history, tuesday).subject, 'Player swap confirmed');

  const before = simulateGame(rival, other, { rng: createSeededRng(23) });
  const away = clubs.find(({ id }) => id === rival.id);
  const game = simulateGame(restored.team, away, { rng: createSeededRng(23) });
  assert.ok(game.homeBoxScore.some(({ playerId, minutes }) => playerId === terms.incomingId && minutes > 0));
  assert.ok(game.awayBoxScore.some(({ playerId, minutes }) => playerId === terms.outgoingId && minutes > 0));
  const log = profileGameLog([before, game], restored.team, terms.incomingId, new Map(clubs.map((club) => [club.id, club.name])));
  assert.deepEqual(log.map(({ line }) => line.teamId), [team.id, rival.id]);
  assert.equal(log[1].clubName, rival.name);
  const archive = archiveCompletedSeason({ currentSeason: 1, history: restored.history, championRecord: null,
    standings: [], regularSeasonResults: [before, game], playoffResults: [], selectedTeamId: team.id });
  const priorStint = archive.resultArchive[0].otherTradeStints.league.find((row) => row.playerId === terms.incomingId);
  assert.equal(priorStint.clubName, rival.name);
  assert.equal(priorStint.points, log[1].line.points);
  assert.equal(archive.resultArchive[0].managedClubPlayers.league.find((row) => row.playerId === terms.incomingId).points, log[0].line.points);

  const rolled = rollRivalClubsForward(restored.history, teams, restored.team, 2);
  assert.equal(rolled.rivalRosters[rival.id].filter(({ id }) => id === terms.outgoingId).length, 1);
  assert.ok(rolled.rivalRosters[rival.id].every(({ id }) => id !== terms.incomingId));
});

test('registration, wage room, existing deals and the live match/deadline block illegal swaps', () => {
  assert.equal(tradePreview({ ...open, round: 17 }, terms).ok, false);
  assert.equal(tradePreview({ ...open, busy: true }, terms).ok, false);
  assert.equal(tradePreview({ ...open, round: undefined }, terms).ok, false);
  const history = submitClubTrade(open, terms);
  assert.equal(confirmClubTrade({ ...open, history, clock: tuesday, round: 17 }), null);
  assert.equal(confirmClubTrade({ ...open, history, clock: { ...tuesday, season: 2 } }), null);
  const duplicated = { ...team, roster: [...team.roster, rival.roster.find(({ id }) => id === terms.incomingId)] };
  assert.match(tradePreview({ ...open, team: duplicated }, terms).reason, /not unique/);
  const committed = { ...team, roster: team.roster.map((p) => p.id === terms.outgoingId ? { ...p, nextSeasonContract: p.contract } : p) };
  assert.match(tradePreview({ ...open, team: committed }, terms).reason, /future contract/);
  const wealthy = { ...rival, roster: rival.roster.map((p) => p.id === terms.incomingId ? { ...p, contract: {
    ...getPlayerContract(p, rival), annualWage: 10000000,
  } } : p) };
  assert.match(tradePreview({ ...open, clubs: teams.map((club) => club.id === rival.id ? wealthy : club) }, terms).reason, /wage limit/);
});

const reviewers = { scout: { name: 'Jalen Reece', ability: 90 }, medic: { name: 'Elsie Medical', ability: 80 } };
const hiddenInjury = { type: 'Private knee test', severity: 'Minor', gamesRemaining: 3 };

function medicalFixture(desired) {
  // Use real offer/interest and medical rules to find candidate terms in the stock roster.
  for (const club of teams.filter(({ id }) => id !== team.id)) for (const incoming of club.roster) for (const outgoing of team.roster) {
    const offer = submitClubTrade(open, { rivalId: club.id, incomingId: incoming.id, outgoingId: outgoing.id });
    if (offer?.clubTradeOffer?.reply.kind !== 'accept') continue;
    const context = { ...open, history: offer, clock: tuesday, reviewers,
      currentInjury: () => desired === 'failed' ? hiddenInjury : null };
    const reviewed = requestTradeMedical(context);
    if (reviewed?.clubTradeOffer.medical?.kind === desired) return { context, reviewed };
  }
  assert.fail('no eligible seeded medical case for ' + desired);
}

test('a seller claim is named and does not expose or depend on private medical evidence; a scout gives an independent qualitative opinion', () => {
  const hidden = submitClubTrade({ ...open, currentInjury: () => hiddenInjury }, terms);
  const healthy = submitClubTrade({ ...open, currentInjury: () => null }, terms);
  assert.deepEqual(hidden, healthy);
  assert.match(tradeEmail(hidden, tuesday).body, /not independently verified/);
  assert.equal(tradeEmail(hidden, clock), undefined);
  assert.notEqual(hidden.clubTradeOffer.claim, undefined);
  const agreed = { ...open, history: hidden, clock: tuesday, reviewers };
  assert.equal(requestTradeScout({ ...agreed, reviewers: { scout: { name: 'Unqualified', ability: 30 } } }), null);
  const review = requestTradeScout(agreed);
  assert.equal(review.clubTradeOffer.scout.by, 'Jalen Reece');
  assert.match(review.clubTradeOffer.scout.read, /not a medical clearance/);
  assert.doesNotMatch(JSON.stringify(review), /Private knee test|gamesRemaining/);
  assert.equal(requestTradeScout({ ...agreed, history: review }), null);
  assert.equal(review.completedClubTrades, undefined);
});

test('a failed or refused medical never transfers players; private injury moves only on an uninspected agreement', () => {
  const failed = medicalFixture('failed');
  const refusal = medicalFixture('refused');
  for (const { context, reviewed } of [failed, refusal]) {
    assert.equal(confirmClubTrade({ ...context, history: JSON.parse(JSON.stringify(reviewed)) }), null);
    assert.equal(reviewed.completedClubTrades, undefined);
    assert.deepEqual(reviewed.rivalRosters, context.history.rivalRosters);
    assert.equal(context.team.roster.some(({ id }) => id === context.history.clubTradeOffer.incomingId), false);
    assert.doesNotMatch(JSON.stringify(reviewed), /Private knee test|gamesRemaining/);
  }
  assert.equal(refusal.reviewed.clubTradeOffer.closed, 'rival-withdrew');
  assert.match(tradeEmail(refusal.reviewed, tuesday).body, /refused.*withdrew/);
  assert.match(tradeEmail(failed.reviewed, tuesday).body, /Not cleared.*No players have moved/);
  const moved = confirmClubTrade(failed.context);
  assert.ok(moved);
  const player = moved.team.roster.find(({ id }) => id === failed.context.history.clubTradeOffer.incomingId);
  assert.deepEqual(player.injury, hiddenInjury);
  assert.equal(player.contract.yearsRemaining > 0, true);
});

test('a saved clean medical permits one trade and stale results require an updated exam', () => {
  const { context, reviewed } = medicalFixture('cleared');
  assert.equal(reviewed.clubTradeOffer.medical.by, 'Elsie Medical');
  const saved = { ...context, history: JSON.parse(JSON.stringify(reviewed)) };
  assert.ok(confirmClubTrade(saved));
  const nextRound = { ...saved, round: 2, clock: { ...tuesday, clubGamesPlayed: 1 } };
  assert.match(tradeMedicalBlock(reviewed.clubTradeOffer, nextRound.clock), /out of date/);
  assert.equal(confirmClubTrade(nextRound), null);
  assert.ok(confirmClubTrade({ ...nextRound, history: requestTradeMedical(nextRound) }));
  assert.equal(requestTradeMedical({ ...context, reviewers: {} }), null);
});

test('a swap excludes both directions of a loan, including the wage reserve on a returning contract', () => {
  const loan = (parent, borrower) => ({ parentId: parent.id, parentName: parent.name,
    borrowerId: borrower.id, borrowerName: borrower.name, season: 1 });
  const toGM = { ...team, roster: team.roster.map(p => p.id === terms.outgoingId ? { ...p, loan: loan(other, team) } : p) };
  assert.match(tradePreview({ ...open, team: toGM }, terms).reason, /on loan/);
  const toRival = { ...rival, roster: rival.roster.map(p => p.id === terms.incomingId ? { ...p, loan: loan(team, rival) } : p) };
  const clubs = teams.map(c => c.id === rival.id ? toRival : c);
  assert.match(tradePreview({ ...open, clubs }, terms).reason, /on loan/);
  const accepted = submitClubTrade(open, terms);
  assert.equal(confirmClubTrade({ ...open, clubs, history: accepted, clock: tuesday }), null);
  const spare = { ...other.roster[0], contract: { annualWage: 500000, yearsRemaining: 2, status: 'Secure' } };
  const parent = { ...team, loanedOut: [spare] };
  assert.match(tradePreview({ ...open, team: parent }, terms).reason, /wage room for returning loans/);
  const borrower = { ...team, roster: [...team.roster, { ...spare, loan: loan(rival, team), contract: {
    annualWage: 500000, yearsRemaining: 2, status: 'Secure' } }] };
  const baseline = { ...open.history, replacementWageLimit: 4000000 };
  assert.match(tradePreview({ ...open, team: borrower, history: baseline }, terms).reason, /wage room for returning loans/);
});

test('the swap partner must belong to the current league, including promotion and relegation', async () => {
  const { competitions } = await vite.ssrLoadModule('/src/data/competitions.ts');
  const { iberianMembership } = await mod('iberianPyramid');
  const membership = iberianMembership();
  const [former, managed] = competitions.IBL.teams;
  const promoted = competitions.IB2.teams[0];
  membership.IBL[0] = promoted.id;
  membership.IB2[0] = former.id;
  const context = { ...open, team: lockRosterContracts(managed), clubs: [...competitions.IBL.teams, promoted],
    history: { ...open.history, competitionRulesId: competitions.IBL.id, replacementWageLimit: 4000000, iberianPyramid: membership } };
  const proposal = club => ({ rivalId: club.id, incomingId: club.roster[0].id, outgoingId: managed.roster[0].id });
  assert.match(tradePreview(context, proposal(former)).reason, /same league/);
  assert.ok(submitClubTrade(context, proposal(promoted)));
});

test('NABL requires adult draft eligibility and supports the longer 240-minute team rotation', async () => {
  const { competitions } = await vite.ssrLoadModule('/src/data/competitions.ts');
  const { teams: clubs, id } = competitions.NABL;
  const [managed, rival] = clubs.map(lockRosterContracts);
  const context = { ...open, team: managed, clubs, history: { ...open.history, competitionRulesId: id, replacementWageLimit: 4000000 } };
  const deal = { rivalId: rival.id, incomingId: rival.roster[0].id, outgoingId: managed.roster[0].id };
  const withAge = { ...managed, roster: managed.roster.map((p, i) => i ? p : { ...p, age: 18 }) };
  assert.match(tradePreview({ ...context, team: withAge }, deal).reason, /at least 19/);
  const withMinutes = minutes => ({ ...managed, roster: managed.roster.map(p =>
    ({ ...p, contract: { ...p.contract, promisedMinutes: minutes } })) });
  // The eleven remaining players have 220 minutes committed after the swap.
  assert.ok(tradePreview({ ...context, team: withMinutes(20) }, deal).ok);
  assert.match(tradePreview({ ...context, team: withMinutes(22) }, deal).reason, /playing time/);
});
