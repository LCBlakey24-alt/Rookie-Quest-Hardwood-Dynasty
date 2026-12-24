import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

// Engine 9: who has the ball when a period starts, live rebounds after free throws, baskets that count with a foul and fouls
// by the side with the ball.
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { competitions } = await vite.ssrLoadModule('/src/data/competitions.ts');
const { collegeTeams } = await vite.ssrLoadModule('/src/data/collegeTeams.ts');
const { startMatch } = await mod('simulateGame');
const { BSBL_RULES, NABL_RULES, COLLEGE_RULES, regulationPeriods } = await mod('competitionRules');
const { createSeededRng } = await mod('rng');
const { startLiveCoaching, tickLiveCoaching, liveTime, finishLiveCoaching, selectLiveFive, validLiveCoaching } = await mod('liveCoaching');
const { courtFrames, foulOn, throwsMade } = await mod('courtTape');
const { gameSoFar } = await mod('courtSummary');
const { playPossessionPeriod } = await mod('possessionEngine');

const sides = { BSBL: competitions.BSBL.teams, NABL: competitions.NABL.teams, college: collegeTeams(1, 77) };
const books = { BSBL: BSBL_RULES, NABL: NABL_RULES, college: COLLEGE_RULES };
const other = side => side === 'home' ? 'away' : 'home';
const attackOf = a => ['block', 'steal', 'foul'].includes(a.kind) || (a.kind === 'rebound' && !a.offensive) ? other(a.side) : a.side;
const paused = a => a.kind === 'substitution' || a.kind === 'timeout';

function play(league, seed, tweak = {}) {
  const teams = sides[league], match = startMatch(teams[seed % 7], teams[seed % 7 + 2], { tipOffOnly: true, competitionRulesId: books[league].id, onCourtFatigue: true }), rng = createSeededRng(seed);
  let live = startLiveCoaching(match, 'home');
  const states = [live];
  while (!liveTime(live).finished) {
    live = tickLiveCoaching(match, live, rng);
    if (tweak.reload) live = JSON.parse(JSON.stringify(live));
    states.push(live);
  }
  const frames = courtFrames(live.court, live.feed);
  return { league, match, live, states, frames, result: finishLiveCoaching(match, live), rules: books[league].id };
}
const games = ['BSBL', 'NABL', 'college'].flatMap(league => Array.from({ length: 14 }, (_, i) => play(league, 300 + i)));
/** The recording cut into trips: everything one side does before the other has the ball. */
const trips = frames => {
  const rows = [];
  for (const { action, period } of frames) {
    if (paused(action)) continue;
    const attack = attackOf(action), now = rows.at(-1), over = action.kind === 'rebound' && !action.offensive;
    if (over) { now.actions.push(action); now.done = true; continue; }
    if (!now || now.done || now.period !== period || now.attack !== attack) rows.push({ period, attack, actions: [action] });
    else now.actions.push(action);
    const { whistle } = action, last = rows.at(-1);
    last.done = action.kind === 'steal' || action.kind === 'turnover' || (action.kind === 'make' && !whistle) || (action.kind === 'freeThrows' && throwsMade(action).at(-1));
  }
  return rows;
};

test('the tip and then the league’s own rule decide who starts each period', () => {
  const tips = { home: 0, away: 0 };
  for (const { league, frames, live, rules } of games) {
    const first = [], count = regulationPeriods(rules);
    for (const trip of trips(frames)) first[trip.period] ??= trip.attack;
    tips[first[0]]++;
    const [tip] = first, lost = other(tip);
    assert.deepEqual(first.slice(0, count), league === 'college' ? [tip, lost] : league === 'NABL' ? [tip, lost, lost, tip] : [tip, lost, tip, lost]);
    // The world game goes on taking turns in overtime. The American games jump again.
    if (first.length > count && league === 'BSBL') assert.equal(first[count], tip);
    const jumps = live.feed.filter(line => / win the (tip-off|jump ball)\.$/.test(line));
    assert.equal(jumps.length, league === 'BSBL' ? 1 : 1 + first.length - count);
  }
  assert.ok(tips.home > 8 && tips.away > 8, JSON.stringify(tips));
});

test('the sides take turns with the ball, across minutes too', () => {
  for (const { frames } of games) {
    const rows = trips(frames);
    rows.forEach((row, i) => { if (i && rows[i - 1].period === row.period) assert.notEqual(row.attack, rows[i - 1].attack); });
    assert.ok(rows.every(row => row.done));
  }
});

test('a slow pair of teams has fewer trips than a fast pair', () => {
  const count = pace => {
    const [home, away] = sides.BSBL, tactics = { pace, offensiveFocus: 'Balanced', defensiveStyle: 'Man-to-Man', reboundingFocus: 'Balanced', usageFocus: 'Balanced' };
    const match = startMatch(home, away, { tipOffOnly: true, competitionRulesId: BSBL_RULES.id, homeTactics: tactics, awayTactics: tactics }), rng = createSeededRng(9);
    let live = startLiveCoaching(match, 'home');
    for (let i = 0; i < 40; i++) live = tickLiveCoaching(match, live, rng);
    return trips(courtFrames(live.court, live.feed)).length;
  };
  assert.ok(Math.abs(count('Slow') - 120) <= 4 && Math.abs(count('Balanced') - 160) <= 4 && Math.abs(count('Fast') - 200) <= 4);
});

test('a missed last free throw is a live ball and somebody gets it', () => {
  let missed = 0, back = 0;
  for (const { frames } of games) {
    const actions = frames.filter(({ action }) => action.kind !== 'substitution' && action.kind !== 'timeout');
    actions.forEach(({ action, period, board }, i) => {
      if (action.kind !== 'freeThrows') return;
      const next = actions[i + 1];
      if (throwsMade(action).at(-1)) return assert.notEqual(next?.period === period && next.action.kind, 'rebound');
      missed++;
      assert.equal(next.action.kind, 'rebound');
      assert.deepEqual(board, { side: next.action.side, id: next.action.playerId });
      if (next.action.offensive) { back++; assert.equal(next.action.side, action.side); }
    });
  }
  assert.ok(missed > 100, `${missed} missed`);
  assert.ok(back / missed > .05 && back / missed < .25, `the shooters got ${back} of ${missed} back`);
});

test('a basket can count with a foul: one throw follows, and the foul goes in the book', () => {
  let seen = 0;
  for (const { frames, live, result } of games) {
    const actions = frames.map(({ action }) => action).filter(a => a.kind !== 'substitution');
    actions.forEach((a, i) => {
      if (a.kind !== 'make' || !a.whistle) return;
      seen++;
      const throwing = actions[i + 1];
      assert.deepEqual([throwing.kind, throwing.side, throwing.playerId, throwing.attempts], ['freeThrows', a.side, a.playerId, 1]);
      assert.notEqual(a.whistle.by, a.playerId);
    });
    // Every personal foul in the report is one the court has shown, and the other way round.
    const shown = {};
    for (const a of actions) { const foul = foulOn(a); if (foul) shown[foul.id] = (shown[foul.id] ?? 0) + 1; }
    for (const line of [...result.homeBoxScore, ...result.awayBoxScore]) assert.equal(line.personalFouls ?? 0, shown[line.playerId] ?? 0);
    for (const side of ['home', 'away']) assert.equal(actions.reduce((n, a) => n + (a.side === side ? a.points ?? 0 : 0), 0), result[side + 'Score']);
    assert.ok(live.feed.some(line => / and is fouled\./.test(line)) === actions.some(a => a.kind === 'make' && a.whistle));
  }
  assert.ok(seen / games.length > 1.2 && seen / games.length < 7, `${seen} in ${games.length} games`);
});

test('an attacker can foul: nobody shoots, the ball goes over, and only the world game and college add it to the team', () => {
  let seen = 0;
  for (const { league, frames, live } of games) {
    const shown = frames.filter(({ action }) => action.kind === 'turnover' && action.whistle);
    seen += shown.length;
    for (const { action } of shown) assert.deepEqual(action.whistle, { by: action.playerId, team: league !== 'NABL' });
    const period = frames.at(-1).period, latest = gameSoFar(frames);
    if (league === 'college' || period !== live.teamFouls?.period) continue;
    // What the panel beside the court counts is what the match counted. An overtime carries on from the last period in the world game.
    if (period < regulationPeriods(books[league].id)) for (const side of ['home', 'away']) assert.equal(latest[side].fouls, live.teamFouls[side]);
  }
  assert.ok(seen / games.length > 1.5 && seen / games.length < 9, `${seen} in ${games.length} games`);
});

test('a foul-out never leaves four while somebody can still come on', () => {
  let out = 0;
  for (const { frames } of games) for (const { action, home, away } of frames) {
    for (const side of ['home', 'away']) assert.equal((side === 'home' ? home : away).length, 5);
    if (action.kind === 'substitution' && !action.routine) out++;
  }
  assert.ok(out > 0, 'nobody fouled out in the sample');
  // The reserve list is the last resort: it is used once the bench is empty, and never before.
  const [home] = sides.BSBL, ids = home.roster.map(p => p.id), away = sides.BSBL[1];
  const tactics = { pace: 'Balanced', offensiveFocus: 'Balanced', defensiveStyle: 'Man-to-Man', reboundingFocus: 'Balanced', usageFocus: 'Balanced' };
  const side = team => ({ team, tactics, rotation: team.roster.map((p, i) => ({ playerId: p.id, minutes: i < 5 ? 1 : 0, isStarter: i < 5, role: 'Starter' })) });
  const order = [];
  for (let seed = 1; seed < 400 && order.length < 40; seed++) {
    const brink = Object.fromEntries(ids.slice(0, 5).map(id => [id, 4]));
    playPossessionPeriod(side(home), side(away), createSeededRng(seed), false, 9, false, { trips: 12, first: 'away', neutralVenue: true, observe: (...[, , action]) => {
      if (action?.kind === 'substitution' && action.side === 'home') order.push({ seed, id: action.secondaryId });
    }, fouls: { home: 0, away: 0 }, personal: { counts: { home: brink, away: {} }, limit: 5, benchOrder: { home: [ids[5]], away: [] }, reserve: { home: [ids[6], ids[7]], away: [] } } }, undefined, false, false, true, true, true);
  }
  const bySeed = Object.values(order.reduce((all, row) => ({ ...all, [row.seed]: [...all[row.seed] ?? [], row] }), {}));
  assert.ok(bySeed.length > 5);
  for (const rows of bySeed) rows.forEach(({ id }, i) => assert.equal(id, [ids[5], ids[6], ids[7]][i]));
});

test('the bench is looked at again before a second overtime', () => {
  const { match, live } = play('BSBL', 303), five = (match, state) => [...selectLiveFive(match, state, 'home')].sort();
  // Two overtimes in, at the moment the first has just ended: five minutes, an odd number, and a new period all the same.
  const quarter = live.periods[0], long = { ...live, periods: [...live.periods.slice(0, 4), { ...quarter, minutes: 5 }], onCourt: { home: selectLiveFive(match, live, 'home'), away: selectLiveFive(match, live, 'away') } };
  const tired = Object.fromEntries(long.onCourt.home.map(id => [id, 95])), state = { ...long, strain: { home: tired, away: {} } };
  const before = five({ ...match, engineVersion: 8 }, state);
  assert.equal(liveTime(state).remaining, 0);
  assert.deepEqual(before, [...long.onCourt.home].sort(), 'engine 8 kept the same five on');
  assert.notDeepEqual(five(match, state), before);
});

test('a match saved every minute goes on with the same ball, and a made-up ball is refused', () => {
  const straight = play('BSBL', 311), saved = play('BSBL', 311, { reload: true });
  assert.deepEqual(saved.result, straight.result);
  const { match, states } = straight, state = states[13], id = match.home.team.id;
  assert.ok(['home', 'away'].includes(state.ball.next));
  assert.ok(validLiveCoaching(state, match, id));
  assert.ok(!validLiveCoaching({ ...state, ball: { tip: 'home', next: 'nobody' } }, match, id));
  assert.ok(!validLiveCoaching(state, { ...match, engineVersion: 8 }, id));
});
