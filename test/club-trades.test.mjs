import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (file) => vite.ssrLoadModule('/src/game/' + file + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { tradePreview, submitClubTrade, confirmClubTrade, tradeEmail, replyIsVisible } = await mod('clubTrades');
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
