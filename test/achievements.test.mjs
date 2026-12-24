import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createServer } from 'vite';

let server, rules, store, empty, storeSource = 0;
const memory = new Map();
let full = false;
before(async () => {
  globalThis.window = {};
  window.localStorage = globalThis.localStorage = { getItem: key => memory.get(key) ?? null, removeItem: key => memory.delete(key),
    setItem: (key, value) => { if (full) throw new Error('full'); memory.set(key, String(value)); } };
  server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  rules = await server.ssrLoadModule('/src/game/achievements.ts');
  empty = (await server.ssrLoadModule('/src/types/careerSave.ts')).createEmptyCareerHistory;
});
after(async () => { await server.close(); delete globalThis.localStorage; delete globalThis.window; });
// A fresh copy of the store is a restart of the game.
const restart = async () => { store = await server.ssrLoadModule('/src/game/achievementStore.ts?restart=' + ++storeSource); };
beforeEach(async () => { memory.clear(); full = false; await restart(); });

const game = (homeScore, awayScore, extra = {}) => ({ homeTeamId: 'us', awayTeamId: 'them', homeScore, awayScore,
  winnerTeamId: homeScore > awayScore ? 'us' : 'them', matchupLabel: '', topPerformers: [], summary: '', ...extra });
const facts = (extra = {}, history = {}) => ({ clubId: 'us', season: 1, results: [], playoffResults: [], ...extra, history: { ...empty(), ...history } });
const earned = (extra, history) => rules.careerAchievements(facts(extra, history));
const line = (points, rebounds = 0, assists = 0) => ({ playerId: 'p', playerName: 'P', teamId: 'us', teamName: 'Us', minutes: 30, points, rebounds, assists });

test('ids are unique, plain and unchanged, and every goal is written for a player', () => {
  assert.deepEqual(rules.achievements.map(item => item.id), ['FIRST_WIN', 'COACHED_WIN', 'ONE_POINT_WIN', 'OVERTIME_WIN', 'COMEBACK_WIN', 'BIG_WIN', 'TEN_STRAIGHT',
    'THIRTY_POINTS', 'TRIPLE_DOUBLE', 'FIRST_DEAL', 'ACADEMY_GRADUATE', 'ARENA_UPGRADE', 'TOP_OF_TABLE', 'PLAYOFF_WIN', 'CHAMPIONS', 'BACK_TO_BACK', 'FIVE_TITLES',
    'PROMOTED', 'SECOND_CLUB', 'HUNDRED_WINS', 'TEN_SEASONS', 'SOLO_DEBUT', 'SOLO_THIRTY']);
  for (const { id, name, goal } of rules.achievements) assert.ok(/^[A-Z_]+$/.test(id) && name && goal.endsWith('.'), id);
});

test('a new career has earned nothing, and a defeat earns nothing', () => {
  assert.deepEqual(earned(), []);
  assert.deepEqual(earned({ results: [game(60, 90, { firstHalf: { homeScore: 20, awayScore: 45 }, awayBoxScore: [line(44, 12, 12)] })] }), []);
});

test('match feats are read from the managed club’s side of the result', () => {
  assert.deepEqual(earned({ results: [game(81, 80)] }), ['FIRST_WIN', 'ONE_POINT_WIN']);
  assert.deepEqual(earned({ results: [game(90, 65, { liveReplay: { periods: 4, lines: [] } })] }), ['FIRST_WIN', 'COACHED_WIN', 'BIG_WIN']);
  assert.deepEqual(earned({ results: [game(90, 66)] }), ['FIRST_WIN']);
  assert.deepEqual(earned({ results: [game(88, 84, { overtimePeriods: [{ homeScore: 9, awayScore: 5 }], firstHalf: { homeScore: 30, awayScore: 40 } })] }), ['FIRST_WIN', 'OVERTIME_WIN', 'COMEBACK_WIN']);
  assert.deepEqual(earned({ results: [game(88, 84, { quarterScores: [[10, 20], [20, 19], [30, 25], [28, 20]].map(([homeScore, awayScore]) => ({ homeScore, awayScore })) })] }), ['FIRST_WIN'], 'nine behind is not ten');
  const away = { homeTeamId: 'them', awayTeamId: 'us', homeScore: 70, awayScore: 82, winnerTeamId: 'us', firstHalf: { homeScore: 44, awayScore: 30 } };
  assert.deepEqual(earned({ results: [game(0, 0, { ...away, homeBoxScore: [line(40)], awayBoxScore: [line(30), line(10, 10, 10)] })] }), ['FIRST_WIN', 'COMEBACK_WIN', 'THIRTY_POINTS', 'TRIPLE_DOUBLE']);
  // Other clubs' games never count.
  assert.deepEqual(earned({ results: [game(90, 50, { homeTeamId: 'x', winnerTeamId: 'x', homeBoxScore: [line(50, 20, 20)] })] }), []);
});

test('ten straight needs ten in a row, through the end of the league and into the playoffs', () => {
  const win = game(80, 70), loss = game(70, 80);
  assert.ok(!earned({ results: [...Array(9).fill(win), loss, ...Array(9).fill(win)] }).includes('TEN_STRAIGHT'));
  assert.ok(earned({ results: [loss, ...Array(8).fill(win)], playoffResults: [win, win] }).includes('TEN_STRAIGHT'));
});

test('titles count once per season and only for the club managed at the time', () => {
  const champion = (seasonNumber, championTeamId) => ({ seasonNumber, championTeamId, championTeamName: championTeamId });
  const archive = (seasonNumber, managedClubId) => ({ seasonNumber, managedClubId, regularSeasonResults: [], playoffResults: [] });
  assert.deepEqual(earned({ championId: 'them' }), []);
  assert.deepEqual(earned({ championId: 'us' }), ['CHAMPIONS']);
  const past = { champions: [champion(1, 'old'), champion(2, 'us')], resultArchive: [archive(1, 'old'), archive(2, 'old')] };
  assert.deepEqual(earned({ season: 3 }, past), ['CHAMPIONS'], 'the new club’s earlier title was not ours');
  const running = { champions: [champion(1, 'old')], resultArchive: [archive(1, 'old')] };
  assert.deepEqual(earned({ season: 2, championId: 'us' }, running), ['CHAMPIONS', 'BACK_TO_BACK'], 'in a row at two clubs still counts');
  assert.deepEqual(earned({ season: 3, championId: 'us' }, running), ['CHAMPIONS'], 'a year apart does not');
  const five = [1, 3, 5, 7, 9];
  assert.ok(earned({ season: 10 }, { champions: five.map(s => champion(s, 'us')), resultArchive: five.map(s => archive(s, 'us')) }).includes('FIVE_TITLES'));
});

test('career totals do not count the season twice around the rollover', () => {
  const record = { ...empty().managerRecord, regularSeasonWins: 90, playoffWins: 4, playInWins: 1, seasonsCompleted: 9, bestRegularSeasonFinish: 2 };
  const wins = n => Array(n).fill(game(80, 70));
  assert.ok(!earned({ season: 10, results: wins(4) }, { managerRecord: record }).includes('HUNDRED_WINS'));
  assert.ok(earned({ season: 10, results: wins(5) }, { managerRecord: record }).includes('HUNDRED_WINS'));
  const archived = { managerRecord: record, standingsArchive: [{ seasonNumber: 10, standings: [] }] };
  assert.ok(!earned({ season: 10, results: wins(5) }, archived).includes('HUNDRED_WINS'));
  assert.ok(!earned({}, { managerRecord: record }).includes('TEN_SEASONS'));
  assert.ok(earned({}, { managerRecord: { ...record, seasonsCompleted: 10, bestRegularSeasonFinish: 1 } }).includes('TEN_SEASONS'));
});

test('decisions in the office count: deals, academy, arena, promotion and a second club', () => {
  assert.deepEqual(earned({}, { completedClubTrades: [{}] }), ['FIRST_DEAL']);
  assert.deepEqual(earned({}, { transferMarket: { moves: [{ from: 'x', to: 'y' }] } }), []);
  assert.deepEqual(earned({}, { transferMarket: { moves: [{ from: 'x', to: 'us' }] } }), ['FIRST_DEAL']);
  assert.deepEqual(earned({}, { britishAcademy: { promotions: [{}] } }), ['ACADEMY_GRADUATE']);
  assert.deepEqual(earned({}, { arenas: { us: { levels: { court: 1, seating: 1 } }, them: { levels: { court: 4 } } } }), []);
  assert.deepEqual(earned({}, { arenas: { us: { levels: { court: 2, seating: 1 } } } }), ['ARENA_UPGRADE']);
  const moves = { season: 1, moves: [{ clubId: 'us', from: 'IB2', to: 'IBL' }, { clubId: 'them', from: 'IBL', to: 'IB2' }] };
  assert.deepEqual(earned({ season: 2 }, { iberianLastMovement: moves }), ['PROMOTED']);
  assert.deepEqual(earned({ season: 2, clubId: 'them' }, { iberianLastMovement: moves }), []);
  assert.deepEqual(earned({}, { boardEmployment: { appointments: [{ clubId: 'us', season: 1 }] } }), []);
  assert.deepEqual(earned({}, { boardEmployment: { appointments: [{ clubId: 'x', season: 1 }, { clubId: 'us', season: 2, formerClubId: 'x' }] } }), ['SECOND_CLUB']);
});

test('a solo career earns its own two', () => {
  assert.deepEqual(rules.soloAchievements({ games: [] }), []);
  assert.deepEqual(rules.soloAchievements({ games: [{ points: 12 }] }), ['SOLO_DEBUT']);
  assert.deepEqual(rules.soloAchievements({ games: [], history: [{ games: [{ points: 31 }] }] }), ['SOLO_DEBUT', 'SOLO_THIRTY']);
});

test('each achievement is recorded once, told once, and outlasts a restart', async () => {
  const told = [];
  store.onAchievement(fresh => told.push(fresh.map(item => item.id)));
  assert.deepEqual(store.awardAchievements(['FIRST_WIN', 'BIG_WIN'], new Date('2026-12-23T10:00:00Z')).map(item => item.id), ['FIRST_WIN', 'BIG_WIN']);
  assert.deepEqual(store.awardAchievements(['FIRST_WIN', 'BIG_WIN'], new Date('2027-01-01T10:00:00Z')), []);
  await restart();
  assert.deepEqual(store.earnedAchievements(), { FIRST_WIN: '2026-12-23T10:00:00.000Z', BIG_WIN: '2026-12-23T10:00:00.000Z' });
  assert.deepEqual(store.awardAchievements(['FIRST_WIN']), []);
  assert.deepEqual(told, [['FIRST_WIN', 'BIG_WIN']]);
});

test('a second window, a newer version, a damaged file and a full disk lose nothing', async () => {
  const key = 'hardwood-achievements-v1';
  store.earnedAchievements();
  memory.set(key, JSON.stringify({ version: 1, earned: { CHAMPIONS: '2026-01-01T00:00:00.000Z', FROM_THE_FUTURE: '2026-01-02T00:00:00.000Z' } }));
  store.awardAchievements(['FIRST_WIN', 'CHAMPIONS'], new Date('2026-12-23T10:00:00Z'));
  assert.deepEqual(JSON.parse(memory.get(key)).earned, { CHAMPIONS: '2026-01-01T00:00:00.000Z', FROM_THE_FUTURE: '2026-01-02T00:00:00.000Z', FIRST_WIN: '2026-12-23T10:00:00.000Z' });
  memory.set(key, '{"earned": broken'); await restart();
  assert.deepEqual(store.earnedAchievements(), {});
  assert.equal(memory.get(key + '-unreadable'), '{"earned": broken');
  full = true;
  assert.equal(store.awardAchievements(['FIRST_WIN']).length, 1);
  assert.deepEqual(store.awardAchievements(['FIRST_WIN']), [], 'not repeated in the same session');
  full = false; await restart();
  assert.equal(store.awardAchievements(['FIRST_WIN']).length, 1, 'earned again once there is room');
});
