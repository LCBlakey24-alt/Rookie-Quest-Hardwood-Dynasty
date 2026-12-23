import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { playoffRun, finalsMvp } = await mod('game/trophyNight');
const { bsblPlayoffView, seriesPlayoffView } = await mod('game/playoffView');
const { europePostseason } = await mod('game/europePostseason');
const { nextPlayoffStage } = await mod('game/seasonProgress');
const { calculateStandings } = await mod('game/calculateStandings');
const { competitions, fixturesForLeague } = await mod('data/competitions');
const { startBoardEmployment, reviewBoardEmployment, normaliseBoardEmployment } = await mod('game/boardEmployment');

const teams = competitions.BSBL.teams;
const line = (playerId, teamId, points, rebounds = 0, assists = 0, minutes = 30) =>
  ({ playerId, playerName: playerId.toUpperCase(), teamId, teamName: teamId, minutes, points, rebounds, assists });
const game = (fixture, winnerTeamId, extra = {}) => {
  const home = winnerTeamId === fixture.homeTeamId;
  return { fixtureId: fixture.id, homeTeamId: fixture.homeTeamId, awayTeamId: fixture.awayTeamId, winnerTeamId, homeScore: home ? 100 : 90, awayScore: home ? 90 : 100, ...extra };
};
const table = (clubs) => calculateStandings(clubs, clubs.flatMap((home, i) => clubs.slice(i + 1).map((away) =>
  game({ id: `league-${home.id}-${away.id}`, homeTeamId: home.id, awayTeamId: away.id }, home.id))));

test('a single-game bracket gives the champions every round in order with their own score first', () => {
  const standings = table(teams);
  const champion = standings[3].teamId;
  const results = [];
  assert.deepEqual(playoffRun(bsblPlayoffView(standings, results), champion), []);
  for (let stage = nextPlayoffStage(standings, results); stage.length; stage = nextPlayoffStage(standings, results)) {
    for (const fixture of stage) results.push(game(fixture, fixture.awayTeamId === champion ? champion : fixture.homeTeamId === champion ? champion : fixture.homeTeamId));
  }
  const view = bsblPlayoffView(standings, results);
  assert.equal(view.champion.standing.teamId, champion);
  const run = playoffRun(view, champion);
  assert.deepEqual(run.map((step) => step.round), ['Quarter-Finals', 'Semi-Finals', 'Final']);
  assert.ok(run.every((step) => step.won && !step.series && step.score[0] === 100 && step.score[1] === 90 && step.opponent.teamId !== champion));
  const beaten = playoffRun(view, run[1].opponent.teamId);
  assert.deepEqual(beaten.map((step) => step.won), [true, false]);
  assert.deepEqual(beaten.at(-1).score, [90, 100]);
  assert.deepEqual(playoffRun(view, standings.at(-1).teamId), []);
});

test('a series bracket gives games won, and an unfinished series is not part of the run', () => {
  const rules = competitions.IBL.id;
  const order = competitions.IBL.teams.map(({ id }) => id);
  const standings = calculateStandings(competitions.IBL.teams, fixturesForLeague('IBL', 1).map((fixture) =>
    game(fixture, order.indexOf(fixture.homeTeamId) < order.indexOf(fixture.awayTeamId) ? fixture.homeTeamId : fixture.awayTeamId)));
  const champion = standings[1].teamId;
  const results = [];
  let post = europePostseason(rules, standings, results);
  const [first] = post.next.filter((fixture) => [fixture.homeTeamId, fixture.awayTeamId].includes(champion));
  assert.ok(first);
  assert.deepEqual(playoffRun(seriesPlayoffView(europePostseason(rules, standings, [game(first, champion)])), champion), []);
  for (let guard = 0; !post.champion && guard < 60; guard++) {
    for (const fixture of post.next) results.push(game(fixture, [fixture.homeTeamId, fixture.awayTeamId].includes(champion) ? champion : fixture.homeTeamId));
    post = europePostseason(rules, standings, results);
  }
  assert.equal(post.champion.standing.teamId, champion);
  const run = playoffRun(seriesPlayoffView(post), champion);
  assert.equal(run.at(-1).round, 'IBL Finals');
  assert.ok(run.every((step) => step.won && step.series && step.score[0] > step.score[1]));
});

test('the finals MVP plays for the champions, is judged on the final alone and needs complete box scores', () => {
  const final = (id, us, extra = {}) => ({ fixtureId: id, homeTeamId: 'us', awayTeamId: 'them', winnerTeamId: 'us', homeScore: 90, awayScore: 80,
    homeBoxScore: us, awayBoxScore: [line('rival', 'them', 60, 20, 20)], ...extra });
  const results = [
    { ...final('semi', [line('ace', 'us', 70)]), awayTeamId: 'other' },
    final('g1', [line('ace', 'us', 20, 2, 2), line('big', 'us', 18, 14, 1), line('bench', 'us', 0, 0, 0, 0)]),
    { ...final('g2', undefined), homeTeamId: 'them', awayTeamId: 'us', homeBoxScore: [line('rival', 'them', 60)], awayBoxScore: [line('ace', 'us', 30, 1, 1), line('big', 'us', 10, 12, 3)] },
  ];
  const before = JSON.stringify(results);
  const mvp = finalsMvp(results, 'us', 'them');
  assert.deepEqual([mvp.line.playerId, mvp.games, mvp.points, mvp.rebounds, mvp.assists], ['big', 2, 28, 26, 4]);
  assert.equal(JSON.stringify(results), before);
  assert.equal(finalsMvp([...results, final('g3', undefined)], 'us', 'them'), undefined);
  assert.equal(finalsMvp(results, 'us', undefined), undefined);
  assert.equal(finalsMvp([], 'us', 'them'), undefined);
});

test('the board credits a title over a missed wins target, but not over a serious wage breach', () => {
  const team = { ...teams.find(({ id }) => id === 'bristol-breakers'), reputation: 86 };
  const rival = teams.find(({ id }) => id !== team.id);
  const games = (count, wins) => Array.from({ length: count }, (_, i) => ({ fixtureId: `g${i}`, homeTeamId: team.id, awayTeamId: rival.id, winnerTeamId: i < wins ? team.id : rival.id }));
  const brief = startBoardEmployment(team, 1, 22);
  const warned = reviewBoardEmployment(brief, team, games(12, 3));
  assert.equal(reviewBoardEmployment(warned, team, games(22, 7), true).review, 'Dismissed');
  const crowned = reviewBoardEmployment(warned, team, games(22, 7), true, { champion: true });
  assert.equal(crowned.review, 'Praised');
  assert.equal(crowned.outOfWork, undefined);
  assert.ok(crowned.confidence >= 85);
  assert.equal(crowned.ledger.filter((row) => /league title/.test(row.message)).length, 1);
  assert.deepEqual(normaliseBoardEmployment(JSON.parse(JSON.stringify(crowned))), crowned);
  assert.deepEqual(reviewBoardEmployment(crowned, team, games(22, 7), true, { champion: true }).ledger, crowned.ledger);
  const next = startBoardEmployment(team, 2, 22, crowned);
  assert.ok(next.wageBudget > next.payroll);
  assert.doesNotMatch(next.ledger[0].message, /kept you on/);
  const overspent = { ...brief, wageBudget: Math.round(brief.payroll * .8) };
  const missed = reviewBoardEmployment(reviewBoardEmployment(overspent, team, games(6, 6)), team, games(12, 12));
  assert.equal(missed.wageReview.status, 'Missed');
  assert.equal(reviewBoardEmployment(missed, team, games(22, 22), true, { champion: true }).review, 'Dismissed');
});
