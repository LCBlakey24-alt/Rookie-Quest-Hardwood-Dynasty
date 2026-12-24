import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { gameSoFar } = await mod('courtSummary');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { startMatch } = await mod('simulateGame');
const { BSBL_RULES, NABL_RULES } = await mod('competitionRules');
const { createSeededRng } = await mod('rng');
const { courtFrames } = await mod('courtTape');
const { startLiveCoaching, tickLiveCoaching, liveTime, finishLiveCoaching } = await mod('liveCoaching');

const frames = (actions, period = 0) => actions.map((action, index) => ({ index, period: action.period ?? period, action, home: [], away: [], homeScore: 0, awayScore: 0 }));
const basket = (side, playerId, points = 2) => ({ kind: 'make', side, playerId, points, zone: points === 3 ? 'above' : 'paint' });

test('the match so far counts shots, throws, boards, turnovers and fouls for the right side', () => {
  const so = gameSoFar(frames([
    basket('home', 'a'), basket('home', 'b', 3), { kind: 'miss', side: 'home', playerId: 'a', zone: 'corner' }, { kind: 'miss', side: 'home', playerId: 'a', zone: 'mid' },
    // A block is a shot by the other side, and a steal is the other side's turnover.
    { kind: 'block', side: 'away', playerId: 'p', secondaryId: 'a', zone: 'rim' }, { kind: 'block', side: 'home', playerId: 'a', secondaryId: 'p', zone: 'above' },
    { kind: 'steal', side: 'away', playerId: 'p', secondaryId: 'a' }, { kind: 'turnover', side: 'away', playerId: 'q' },
    { kind: 'rebound', side: 'away', playerId: 'p', offensive: false }, { kind: 'rebound', side: 'home', playerId: 'c', offensive: true }, { kind: 'rebound', side: 'home', playerId: 'c', offensive: false },
    { kind: 'foul', side: 'away', playerId: 'p', secondaryId: 'a', period: 0 }, { kind: 'foul', side: 'away', playerId: 'q', secondaryId: 'a', period: 1 }, { kind: 'foul', side: 'home', playerId: 'a', secondaryId: 'p', period: 1 },
    { kind: 'freeThrows', side: 'away', playerId: 'p', attempts: 3, points: 2, made: [true, false, true], period: 1 },
    { kind: 'freeThrows', side: 'away', playerId: 'q', attempts: 2, points: 1, period: 1 }, { kind: 'substitution', side: 'home', playerId: 'a', secondaryId: 'e', period: 1 },
  ]));
  assert.deepEqual(so.home, { goals: [2, 5], threes: [1, 2], throws: [0, 0], rebounds: 2, turnovers: 1, fouls: 1, top: { id: 'b', points: 3 } });
  assert.deepEqual(so.away, { goals: [0, 1], threes: [0, 1], throws: [3, 5], rebounds: 1, turnovers: 1, fouls: 1, top: { id: 'p', points: 2 } });
  assert.equal(so.period, 1);
  assert.equal(so.run, undefined);
  assert.deepEqual(gameSoFar([]), { home: gameSoFar([]).home, away: gameSoFar([]).away, period: 0 });
  assert.equal(gameSoFar([]).home.top, undefined);
});

test('a run is said from six unanswered points and ends when the other side scores, and the first to a total keeps top scorer', () => {
  const run = actions => gameSoFar(frames(actions)).run;
  assert.equal(run([basket('home', 'a'), basket('home', 'a', 3)]), undefined);
  assert.deepEqual(run([basket('away', 'p'), basket('home', 'a'), basket('home', 'b', 3), { kind: 'miss', side: 'away', playerId: 'p', zone: 'mid' }, { kind: 'freeThrows', side: 'home', playerId: 'a', attempts: 2, points: 1, made: [false, true] }]), { side: 'home', points: 6 });
  assert.equal(run([basket('home', 'a', 3), basket('home', 'a', 3), basket('away', 'p')]), undefined);
  // A trip to the line with nothing made does not end the other side's run.
  assert.deepEqual(run([basket('home', 'a', 3), basket('home', 'a', 3), { kind: 'freeThrows', side: 'away', playerId: 'p', attempts: 2, points: 0, made: [false, false] }]), { side: 'home', points: 6 });
  assert.deepEqual(gameSoFar(frames([basket('home', 'a'), basket('home', 'b'), basket('home', 'b'), basket('home', 'a')])).home.top, { id: 'b', points: 4 });
});

test('counted over a whole recorded match it adds up to the final score and the box, and a part of the match never counts what comes after it', () => {
  for (const [rules, seed] of [[BSBL_RULES, 29], [NABL_RULES, 31]]) {
    const match = startMatch(teams[0], teams[1], { tipOffOnly: true, collectSpots: true, competitionRulesId: rules.id, engineVersion: 6 }), rng = createSeededRng(seed);
    let live = startLiveCoaching(match, 'home');
    while (!liveTime(live).finished) live = tickLiveCoaching(match, live, rng);
    const result = finishLiveCoaching(match, live), all = courtFrames(result.liveReplay.court, result.liveReplay.lines), so = gameSoFar(all);
    for (const [side, score, box] of [['home', result.homeScore, result.homeBoxScore], ['away', result.awayScore, result.awayBoxScore]]) {
      const { goals, threes, throws, rebounds, top } = so[side], sum = pick => box.reduce((total, row) => total + pick(row), 0);
      assert.equal(2 * goals[0] + threes[0] + throws[0], all.at(-1)[side + 'Score']);
      assert.ok(Math.abs(all.at(-1)[side + 'Score'] - score) <= 1, 'only a deciding basket made up after the recording can differ');
      assert.equal(rebounds, sum(row => row.rebounds));
      assert.deepEqual(throws, [sum(row => row.shooting.ft[0]), sum(row => row.shooting.ft[1])]);
      assert.equal(top.points, Math.max(...box.map(row => all.filter(frame => frame.action.playerId === row.playerId).reduce((total, frame) => total + (frame.action.points ?? 0), 0))));
      assert.ok(goals[1] >= goals[0] && threes[1] >= threes[0] && goals[1] > 50);
    }
    // Half the match knows nothing of the other half.
    const half = all.slice(0, all.length >> 1), early = gameSoFar(half), later = all.slice(half.length);
    assert.deepEqual(gameSoFar(half.map(frame => ({ ...frame }))), early);
    assert.equal(early.home.goals[0] + early.away.goals[0], half.filter(frame => frame.action.kind === 'make').length);
    assert.ok(later.some(frame => frame.action.kind === 'make'));
  }
});
