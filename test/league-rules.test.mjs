import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const load = path => server.ssrLoadModule('/src/' + path + '.ts');
const { competitions, fixturesForLeague, leagueKeys } = await load('data/competitions');
const { leagueEdition } = await load('data/leagueEdition');
const { nationalCut } = await load('data/nationalFormats');
const { calculateStandings } = await load('game/calculateStandings');
const { nationalPostseason } = await load('game/nationalPostseason');
const { hasPlayIn } = await load('game/competitionRules');
const { tableZone } = await load('game/leagueTable');
const { plannedStages } = await load('game/playoffView');
const { startNextSeason } = await load('game/seasonTransition');
const { nextPlayoffStage } = await load('game/seasonProgress');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { defaultRoutine } = await load('game/managerRoutine');
const workload = await load('game/rivalWorkload');
const { collegeOverview, collegeScheduleFor } = await load('game/collegeCompetition');
const { collegeTeams } = await load('data/collegeTeams');

const ids = key => competitions[key].teams.map(({ id }) => id);
const pair = f => [f.homeTeamId, f.awayTeamId].sort().join('|');
const result = (home, away, homeScore, awayScore, fixtureId) => ({ fixtureId, homeTeamId: home, awayTeamId: away, homeScore, awayScore,
  winnerTeamId: homeScore > awayScore ? home : away, topPerformers: [] });
const longestRun = (fixtures, id) => {
  let run = 0, last, longest = 0;
  for (const f of fixtures.filter(f => f.homeTeamId === id || f.awayTeamId === id).sort((a, b) => a.round - b.round)) {
    const home = f.homeTeamId === id;
    run = home === last ? run + 1 : 1; last = home; longest = Math.max(longest, run);
  }
  return longest;
};

test('a season under way keeps its edition, and the next one takes the corrected rules', () => {
  assert.equal(leagueEdition({}, 4), 1);
  assert.equal(leagueEdition({ formatsFrom: 5 }, 4), 1);
  assert.equal(leagueEdition({ formatsFrom: 5 }, 5), 2);
  assert.equal(leagueEdition(createEmptyCareerHistory(), 1), 2);
  const teams = competitions.BSBL.teams, regularResults = fixturesForLeague('BSBL', 1).map(f => result(f.homeTeamId, f.awayTeamId, 90, 80, f.id));
  const standings = calculateStandings(teams, regularResults), playoffResults = [];
  for (let n = 0; n < 3; n++) for (const f of nextPlayoffStage(standings, playoffResults)) playoffResults.push(result(f.homeTeamId, f.awayTeamId, 90, 80, f.id));
  const { formatsFrom: _new, ...older } = createEmptyCareerHistory();
  for (const [history, expected] of [[older, 2], [createEmptyCareerHistory(), 1]]) {
    const next = startNextSeason({ season: 1, history: { ...history, competitionRulesId: competitions.BSBL.id }, team: teams[0], routine: defaultRoutine,
      standings, regularResults, playoffResults, remainingRegularGames: 0, matchInProgress: false, clubs: teams, talentSeed: 5 });
    assert.equal(next.history.formatsFrom, expected);
    assert.equal(leagueEdition(next.history, 2), 2);
  }
});

test('the fixtures of careers already in progress have not moved', () => {
  // The first and last game of each season as they stood before the corrections.
  const first = key => { const [f] = fixturesForLeague(key, 1, undefined, undefined, 1); return `${f.id} ${f.homeTeamId} ${f.awayTeamId}`; };
  for (const key of leagueKeys) for (const season of [1, 3]) {
    const before = fixturesForLeague(key, season, undefined, undefined, 1), now = fixturesForLeague(key, season);
    assert.equal(before.length, now.length, key);
    assert.ok(first(key).endsWith(`${before[0].homeTeamId} ${before[0].awayTeamId}`) || season > 1);
    if (!['BSBL', 'IB2', 'OPS', 'JPL'].includes(key)) assert.deepEqual(before, now, key);
  }
  assert.deepEqual(fixturesForLeague('BSBL', 3, undefined, undefined, 1), fixturesForLeague('BSBL', 1));
  assert.equal(Math.max(...fixturesForLeague('JPL', 1, undefined, undefined, 1).map(f => f.round)), 67);
});

test('Britain draws a fresh calendar each season', () => {
  const calendars = [1, 2, 3, 4].map(season => fixturesForLeague('BSBL', season));
  assert.equal(new Set(calendars.map(fixtures => fixtures.slice(0, 6).map(pair).sort().join())).size, 4);
  for (const fixtures of calendars) {
    assert.deepEqual(fixtures.map(f => f.id), calendars[0].map(f => f.id));
    assert.equal(new Set(fixtures.map(f => `${f.homeTeamId}>${f.awayTeamId}`)).size, 132);
  }
});

test('no club is sent on a long run of home or away games', () => {
  // Spain's second tier used to reach eight in a row and Japan ten.
  for (const [key, most] of [['IB2', 3], ['JPL', 5], ['OPS', 5]]) for (let season = 1; season <= 12; season++) {
    const fixtures = fixturesForLeague(key, season);
    for (const id of ids(key)) assert.ok(longestRun(fixtures, id) <= most, `${key} season ${season} ${id} ${longestRun(fixtures, id)}`);
  }
});

test('Oceania rivals who meet four times host two each', () => {
  for (let season = 1; season <= 10; season++) {
    const fixtures = fixturesForLeague('OPS', season), hosted = new Map();
    for (const f of fixtures) hosted.set(`${f.homeTeamId}>${f.awayTeamId}`, (hosted.get(`${f.homeTeamId}>${f.awayTeamId}`) ?? 0) + 1);
    for (const a of ids('OPS')) for (const b of ids('OPS')) if (a < b) {
      const [x, y] = [hosted.get(`${a}>${b}`), hosted.get(`${b}>${a}`)];
      assert.ok(x + y === 4 ? x === 2 : x + y === 3, `${a} ${b} ${x}-${y}`);
    }
  }
});

test('Japan changes which cross-division rivals meet only once', () => {
  const once = season => {
    const count = new Map();
    for (const f of fixturesForLeague('JPL', season)) count.set(pair(f), (count.get(pair(f)) ?? 0) + 1);
    return [...count].filter(([, n]) => n === 1).map(([key]) => key).sort().join();
  };
  assert.equal(new Set([1, 2, 3, 4, 5].map(once)).size, 5);
});

test('during a season the table ranks by the share of games won, not by games played', () => {
  const [a, b, c, d] = competitions.BSBL.teams;
  const games = [result(a.id, c.id, 80, 70), result(a.id, d.id, 80, 70), result(a.id, c.id, 60, 70), result(b.id, d.id, 80, 79)];
  const table = calculateStandings([a, b, c, d], games);
  assert.deepEqual(table.slice(0, 2).map(row => row.teamId), [b.id, a.id]);
});

test('level clubs that met unequally often are compared per game', () => {
  // Three clubs finish with four wins from ten. x won four of six against the other two, z three of four.
  const clubs = competitions.CPL.teams.slice(0, 4), [x, y, z, w] = clubs.map(({ id }) => id);
  const won = (winner, loser, times) => Array.from({ length: times }, () => result(winner, loser, 80, 70));
  const games = [...won(x, y, 3), ...won(y, x, 1), ...won(x, z, 1), ...won(z, x, 1), ...won(z, y, 2),
    ...won(w, x, 4), ...won(w, z, 5), ...won(z, w, 1), ...won(w, y, 1), ...won(y, w, 3)];
  const order = rule => calculateStandings(clubs, games, { drawSeed: 'q', ...rule }).map(row => row.teamId);
  assert.deepEqual(order({}), [w, x, z, y]);
  assert.deepEqual(order({ byRate: true }), [w, z, x, y]);
});

test('Greece sends eight clubs straight through, and Brazil hosts one, two, then two', () => {
  assert.equal(hasPlayIn(competitions.HBL.id), false);
  assert.equal(hasPlayIn(competitions.HBL.id, 1), true);
  assert.deepEqual([nationalCut('HBL'), nationalCut('HBL', 1)], [8, 10]);
  assert.equal(plannedStages('HBL').length + 2, plannedStages('HBL', 1).length);
  const tableOf = key => calculateStandings(competitions[key].teams, fixturesForLeague(key, 1).map(f => {
    const strong = ids(key).indexOf(f.homeTeamId) < ids(key).indexOf(f.awayTeamId);
    return result(f.homeTeamId, f.awayTeamId, strong ? 90 : 80, strong ? 80 : 90, f.id);
  }), { drawSeed: 'a' });
  const greece = tableOf('HBL');
  assert.equal(tableZone('HBL', greece, 7, greece), 'Playoffs');
  assert.equal(tableZone('HBL', greece, 7, greece, 1), 'Play-In');
  assert.equal(nationalPostseason('HBL', greece, []).next.length, 4);
  assert.equal(nationalPostseason('HBL', greece, [], 1).next.length, 2);
  const brazil = tableOf('BPL'), hosts = edition => {
    const played = [], order = [];
    for (let i = 0; i < 5; i++) {
      const next = nationalPostseason('BPL', brazil, played, edition).next.find(f => f.id.includes(nationalPostseason('BPL', brazil, [], edition).next[0].id.replace(/-1$/, '')));
      order.push(next.homeTeamId === brazil[0].teamId);
      played.push(result(next.homeTeamId, next.awayTeamId, i % 2 === (next.homeTeamId === brazil[0].teamId ? 0 : 1) ? 90 : 80, i % 2 === (next.homeTeamId === brazil[0].teamId ? 0 : 1) ? 80 : 90, next.id));
    }
    return order;
  };
  assert.deepEqual(hosts(2), [true, false, false, true, true]);
  assert.deepEqual(hosts(1), [true, true, false, false, true]);
});

test('a rival with a one-game knock is back for the playoffs', () => {
  const [club] = competitions.BSBL.teams, hurt = club.roster[0].id, last = 200;
  const knock = gamesRemaining => ({ season: 1, clubs: { [club.id]: { lastDay: last, fatigue: {} } },
    injuries: { [hurt]: { clubId: club.id, lastDay: last, injury: { type: 'Heavy knock', severity: gamesRemaining > 1 ? 'Minor' : 'Knock', gamesRemaining } } } });
  const plays = (record, day) => workload.prepareRival(club, record, 1, day, { injuries: true }).team.roster.some(p => p.id === hurt);
  const day = workload.titleGameDay(knock(1), 1, [club.id], last);
  assert.equal(day, last + 4);
  assert.ok(plays(knock(1), day));
  assert.equal(plays(knock(4), day), false);
  // Every further title game moves the calendar on, so longer injuries end too.
  const box = club.roster.map(p => ({ playerId: p.id, minutes: 20, points: 5 }));
  let record = knock(4), today = day;
  record = workload.recordRivalWorkload(record, 1, today, club, box, { injuries: false });
  today = workload.titleGameDay(record, 1, [club.id], last);
  assert.equal(today, day + 4);
  assert.ok(plays(record, today));
  assert.equal(workload.titleGameDay(undefined, 1, [club.id], last), last + 4);
});

test('the best college teams can only meet in the final, and a semifinal already played stands', () => {
  const programs = collegeTeams(1, 91), schedule = collegeScheduleFor(programs, 1), rank = new Map(programs.map((team, i) => [team.id, i]));
  // The better club always wins: by quality until the national field is drawn, then by its seed there.
  let status = { field: [] };
  const better = (a, b) => status.field.includes(a) && status.field.includes(b) ? status.field.indexOf(a) < status.field.indexOf(b) : rank.get(a) < rank.get(b);
  const line = f => ({ id: f.id, stage: f.stage, home: f.homeTeamId, away: f.awayTeamId, neutral: Boolean(f.neutralVenue), boxes: [[], []],
    score: better(f.homeTeamId, f.awayTeamId) ? [80, 70] : [70, 80] });
  const games = schedule.map(line);
  status = collegeOverview(programs, schedule, games);
  for (let n = 0; n < 40 && !status.next.some(f => f.id === 'col-nat-4-0'); n++) { games.push(...status.next.map(line)); status = collegeOverview(programs, schedule, games); }
  const semis = status.next.filter(f => f.id.startsWith('col-nat-4-'));
  assert.equal(semis.length, 2);
  const four = status.field.slice(0, 4);
  assert.deepEqual(semis.map(f => [f.homeTeamId, f.awayTeamId].sort()).sort(), [[four[0], four[3]].sort(), [four[1], four[2]].sort()].sort());
  const old = { ...line(semis[0]), home: four[0], away: four[1], score: [80, 70] };
  const kept = collegeOverview(programs, schedule, [...games, old]);
  assert.deepEqual(kept.next.map(f => f.id), ['col-nat-4-1']);
  assert.deepEqual([kept.next[0].homeTeamId, kept.next[0].awayTeamId].sort(), [four[2], four[3]].sort());
});
