import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { worldNews, worldScoreboard } = await vite.ssrLoadModule('/src/game/worldNews.ts');
const { GMWorldNews } = await vite.ssrLoadModule('/src/components/GMNews.tsx');
const { competitions, fixturesForLeague } = await vite.ssrLoadModule('/src/data/competitions.ts');
const { collegeTeams } = await vite.ssrLoadModule('/src/data/collegeTeams.ts');
const { collegeScheduleFor, simulateCollegeFixture } = await vite.ssrLoadModule('/src/game/collegeCompetition.ts');
const { availableMarket } = await vite.ssrLoadModule('/src/game/freeAgentMarket.ts');

const bristol = competitions.BSBL.teams[0];
const nabl = competitions.NABL.teams[0];

test('empty or untracked career does not manufacture off-screen news or playable leagues', () => {
  const news = worldNews({ history: {}, team: bristol, season: 1, league: 'BSBL' });
  assert.deepEqual(news, { scoreboard: [], movements: [], marketLeads: [], collegeLeads: [], stories: [] });
  assert.match(renderToStaticMarkup(createElement(GMWorldNews, { news })), /No international reports or recorded scouting leads yet/);
});

test('confirmed Iberian movements require a saved effective membership and preserve the active club identity', () => {
  const down = competitions.IBL.teams[0], up = competitions.IB2.teams[0], unrelated = competitions.IB2.teams[1];
  const iberianLastMovement = { season: 1, moves: [
    { clubId: down.id, from: 'IBL', to: 'IB2' },
    { clubId: up.id, from: 'IB2', to: 'IBL' },
    { clubId: unrelated.id, from: 'IB2', to: 'IBL' },
  ] };
  const team = { ...up, name: 'Custom scout town' };
  assert.deepEqual(worldNews({ team, history: { iberianLastMovement }, season: 2, league: 'IBL' }).movements, []);
  const iberianPyramid = { season: 2, IBL: [...competitions.IBL.teams.slice(1).map(({ id }) => id), up.id],
    IB2: [...competitions.IB2.teams.slice(1).map(({ id }) => id), down.id] };
  const loaded = JSON.parse(JSON.stringify({ iberianLastMovement, iberianPyramid }));
  assert.deepEqual(worldNews({ history: loaded, team, season: 2, league: 'IBL' }).movements.map(row => [row.club, row.direction, row.season]),
    [[down.name, 'Relegated', 2], ['Custom scout town', 'Promoted', 2]]);
});

test('foreign leads consist only of the eligible pool and show newer dated departures first, not hidden ratings', () => {
  const origin = competitions.IB2.teams[0];
  const entry = (id, name, rivalDepartureSeason, club = origin) => ({
    player: { ...bristol.roster[0], id, name, overall: 96, potential: 99, injury: { label: 'PRIVATE' } },
    rivalDepartureSeason,
    departure: { club: club.name, clubId: club.id, annualWage: 12345, kind: 'Expired' },
  });
  const alreadySigned = entry('signed-fake', 'Signed Only', 2);
  const domestic = entry('domestic-fake', 'Domestic Only', 2, bristol);
  const eligible = [entry('old-fake', 'A Older', 1), entry('fresh-fake', 'Z Newer', 2)];
  const history = { freeAgentMarket: [alreadySigned, domestic, ...eligible],
    rivalSignings: [{ teamId: 'example', player: alreadySigned.player, startsIn: 1, endsAfter: 3 }] };
  const news = worldNews({ history, team: bristol, season: 2, league: 'BSBL', eligibleMarket: availableMarket(history, bristol) });
  assert.deepEqual(news.marketLeads.map(row => row.name), ['Z Newer', 'A Older']);
  assert.deepEqual(Object.keys(news.marketLeads[0]).sort(), ['departure', 'formerClub', 'id', 'location', 'name', 'season']);
  const markup = renderToStaticMarkup(createElement(GMWorldNews, { news, onOpenRecruitment() {} }));
  assert.match(markup, /Find Z Newer in Free Agents/);
  assert.match(markup, /Offers still need to meet your club and league rules/);
  assert.doesNotMatch(markup, /PRIVATE|Signed Only|Domestic Only|12345/);
});

test('actual college box scores yield named public stat lines, never a claim they can be signed', () => {
  const seed = 42, season = 1;
  const teams = collegeTeams(season, seed);
  const schedule = collegeScheduleFor(teams, season);
  const game = simulateCollegeFixture(new Map(teams.map(team => [team.id, team])), schedule[0], seed, season);
  const inputs = { history: { collegeBasketball: { season, games: [game], watch: [], reports: [] } },
    team: nabl, league: 'NABL', season, collegeSeed: seed };
  const news = worldNews(inputs);
  assert.equal(news.collegeLeads.length, 3);
  assert.equal(news.marketLeads.length, 0);
  assert.equal(news.collegeLeads[0].points, Math.max(...[...game.homeBox, ...game.awayBox].map(line => line[2])));
  assert.deepEqual(Object.keys(news.collegeLeads[0]).sort(), ['assists', 'id', 'name', 'points', 'rebounds', 'school', 'season']);
  assert.deepEqual(worldNews({ ...inputs, league: 'BSBL' }).collegeLeads, []);
  const markup = renderToStaticMarkup(createElement(GMWorldNews, { news, onOpenCollege() {} }));
  assert.match(markup, /not free agents or draft clearance/);
  assert.match(markup, /Open College Basketball/);
  assert.doesNotMatch(markup, /Negotiate|Find in Free Agents/);
});

test('sampled world scores start after play, belong to scheduled outside fixtures, and do not overlap Iberian or managed results', () => {
  assert.deepEqual(worldScoreboard('BSBL', 1, 72, 0), []);
  assert.deepEqual(worldScoreboard('BSBL', 1, undefined, 1), []);
  const boards = worldScoreboard('BSBL', 1, 72, .2);
  assert.equal(boards.length, 4);
  for (const row of boards) {
    assert.ok(!['BSBL', 'IBL', 'IB2'].includes(row.league));
    assert.notEqual(row.homeScore, row.awayScore);
    const fixture = fixturesForLeague(row.league, 1).find(match => match.id === row.id && match.round === row.round);
    assert.ok(fixture);
    assert.equal(row.home, competitions[row.league].teams.find(team => team.id === fixture.homeTeamId)?.name);
    assert.equal(row.away, competitions[row.league].teams.find(team => team.id === fixture.awayTeamId)?.name);
  }
  for (const managed of ['IBL', 'IB2', 'OPS', 'NABL']) {
    const other = worldScoreboard(managed, 1, 72, .2);
    assert.ok(other.length >= 3);
    assert.ok(other.every(row => !['IBL', 'IB2', managed].includes(row.league)));
  }
  assert.ok(worldScoreboard('BSBL', 1, 72, .1).every(row => row.round <
    boards.find(newer => newer.league === row.league).round));
});

test('sample scores are deterministic after reload, do not depend on stepping order, and change with career seeds', () => {
  const input = { history: {}, team: bristol, league: 'BSBL', season: 2, worldSeed: 42, worldProgress: .53 };
  const latest = worldNews(input);
  for (const progress of [.02, .28, .41, .52]) worldNews({ ...input, worldProgress: progress });
  assert.deepEqual(latest, worldNews(JSON.parse(JSON.stringify(input))));
  assert.notDeepEqual(latest.scoreboard, worldNews({ ...input, worldSeed: 43 }).scoreboard);
  const markup = renderToStaticMarkup(createElement(GMWorldNews, { news: latest }));
  assert.match(markup, /Selected results from other leagues/);
  assert.match(markup, /do not change saved league tables or career records/);
  assert.doesNotMatch(markup, /signed with|hidden ratings/);
});

test('international news only publishes confirmed moves and keeps negotiation and health details private', () => {
  const move = { season: 1, game: 1, from: bristol.id, to: nabl.id, fromName: bristol.name, toName: nabl.name,
    kind: 'loan', playerName: 'Test player', playerId: 'fictional', minutes: 13, annualWage: 87500, fee: 25000 };
  const history = { transferMarket: { version: 1, clubId: bristol.id, season: 1, moves: [move, move, null, { ...move, season: 2 }],
    bids: [{ reason: 'private minutes' }], offer: { medical: { by: 'private staff' } } } };
  const news = worldNews({ history, team: bristol, season: 1, league: 'BSBL' });
  assert.deepEqual(news.transfers, [{ id: move.playerId, season: 1, player: move.playerName, from: bristol.name, to: nabl.name, loan: true }]);
  const html = renderToStaticMarkup(createElement(GMWorldNews, { news }));
  assert.match(html, /Confirmed transfers/);
  assert.match(html, /Season loan/);
  assert.doesNotMatch(html, /private |87500|25000/);
});
