import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType:'custom',
  optimizeDeps:{ noDiscovery:true, include:[] }, server:{ middlewareMode:true, watch:null, ws:false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { lastPlay, playMeaning } = await load('playMeaning');
const { courtPlans } = await load('courtActions');
const { courtFrames, foulOn } = await load('courtTape');
const { startLiveCoaching, tickLiveCoaching } = await load('liveCoaching');
const { startMatch } = await load('simulateGame');
const { createSeededRng } = await load('rng');
const { BSBL_RULES, NABL_RULES } = await load('competitionRules');
const { competitions } = await vite.ssrLoadModule('/src/data/competitions.ts');

const home = ['Ada Ash', 'Bo Birch', 'Cy Cole', 'Di Dunn', 'Ed Elm'], away = ['Pat Pike', 'Quin Quay', 'Ray Reed', 'Sam Shaw', 'Tay Tarn'];
const about = { club: side => side === 'home' ? 'Breakers' : 'Titans', nameOf: id => id };
/** Plays in order, with the score kept for them. */
function game(...plays) {
  let h = 0, a = 0;
  return plays.flat().map(({ period = 0, ...action }, index) => { const points = action.points ?? 0; if (action.side === 'home') h += points; else a += points; return { index, period, home, away, homeScore: h, awayScore: a, action }; });
}
const two = (side = 'home', who = 0, more = {}) => ({ kind: 'make', side, playerId: (side === 'home' ? home : away)[who], defenderId: (side === 'home' ? away : home)[who], zone: 'paint', points: 2, ...more });
const three = (side, who, more) => two(side, who, { points: 3, zone: 'above', ...more }), miss = (side, who, more) => two(side, who, { kind: 'miss', points: undefined, ...more });
const last = (frames, more = {}) => playMeaning(frames, frames.length - 1, { ...about, ...more }), why = (...plays) => last(game(...plays)).why;
const many = (n, play) => Array.from({ length: n }, () => play), pick = courtPlans.highPickAndRoll;
const play = (id, option, more = {}) => ({ id, five: home, guards: away, when: 'set', option, ...more });

test('it says what was called, what the defence did and whether it was read', () => {
  const option = pick.options.findIndex(way => way.id === 'pullUp'), roll = pick.options.findIndex(way => way.id === 'roll');
  const said = (n, more) => last(game(two('home', 0, { playerId: home[['lead', 'big', 'wing', 'corner', 'link'].indexOf(pick.options[n].by)], play: play('highPickAndRoll', n, more) }))).call;
  assert.equal(said(option, { look: 'drop', seen: true, good: true }), 'High pick-and-roll. The big dropped back to the ring. Ash read it and pulled up off the dribble.');
  assert.equal(said(option, { look: 'switch', seen: false, good: false }), 'High pick-and-roll. The defenders switched. Ash did not see it and pulled up off the dribble.');
  assert.match(said(roll, { look: 'hedge', seen: true, good: true }), /^High pick-and-roll\. The big jumped out at the ball\. Ash read it and hit the big rolling to the ring\.$/);
  assert.equal(said(option, {}), 'High pick-and-roll. Ash pulled up off the dribble.');
  assert.equal(last(game({ kind: 'steal', side: 'away', playerId: away[0], secondaryId: home[0], play: play('highPickAndRoll', undefined) })).call, 'High pick-and-roll, broken up before a shot.');
  assert.equal(last(game({ kind: 'foul', side: 'away', playerId: away[0], secondaryId: home[0], play: play('highPickAndRoll', undefined) })).call, 'High pick-and-roll, stopped by a foul.');
  // An older recording has no play, and a spoilt one is left out.
  assert.equal(last(game(two())).call, undefined); assert.equal(last(game(two('home', 0, { play: play('nothing', 0) }))).call, undefined);
});

test('it notices leads, runs, comebacks and margins, and only those', () => {
  assert.equal(why(two()), undefined); assert.equal(why(two(), two('away'), two()), undefined);
  assert.equal(why(two(), two('away'), many(4, two())), 'Breakers have scored the last 8 points.');
  assert.equal(why(many(4, two('away')), many(3, two('home', 1)), three('home', 0)), 'Breakers are back in front after trailing by 8.');
  assert.equal(why(many(4, two('away')), many(3, two('home', 1)), two('home')), 'Level again. Breakers had trailed by 8.');
  assert.equal(why(two('away', 0, { period: 3 }), three('home', 0, { period: 3 })), 'Breakers take the lead. It has changed hands once.');
  assert.equal(why(two('away', 0, { period: 3 }), two('home', 0, { period: 3 }), two('home', 0, { period: 3 })), 'Breakers break the tie.');
  assert.equal(why(many(2, three('home', 1)), two('away'), three('home', 0), two('away'), many(2, three('home', 1))), 'Breakers lead by ten or more for the first time.');
  // Not a word about a run once the other side has scored.
  assert.equal(why(many(4, two()), two('away')), undefined);
});

test('hints go to the side the reader manages and name something they can change', () => {
  const run = game(two(), many(4, two('away')));
  assert.equal(last(run).why, 'Titans have scored the last 8 points.');
  assert.equal(last(run, { mine: 'home' }).why, 'Titans have scored the last 8 points. You can change the defence or the five on the floor.');
  assert.equal(last(run, { mine: 'away' }).why, 'Titans have scored the last 8 points.');
  const option = pick.options.findIndex(way => way.id === 'pullUp'), called = { defence: 'Zone', play: play('highPickAndRoll', option) }, trade = [two('away', 1), two('home', 0, called)];
  const often = game(trade, trade, trade, trade);
  assert.equal(last(often, { mine: 'away' }).why, 'High pick-and-roll has worked 4 times out of 4 for Breakers. Your defence was Zone.');
  assert.equal(last(often, { mine: 'home' }).why, 'High pick-and-roll has worked 4 times out of 4 for Breakers.');
  const never = game(many(4, miss('home', 0, called)));
  assert.equal(last(never, { mine: 'home' }).why, 'High pick-and-roll has given Breakers nothing from 4 shots. A different attacking focus calls other plays.');
});

test('fouls, stops and shooters are counted the way the box score counts them', () => {
  const foul = (more = {}) => ({ kind: 'foul', side: 'away', playerId: away[0], secondaryId: home[0], ...more });
  assert.equal(why(many(2, foul())), undefined);
  assert.equal(why(many(3, foul())), 'Pike has three fouls before half-time.');
  assert.equal(why(many(2, foul()), foul({ period: 3 })), undefined);
  assert.equal(why(many(4, foul({ period: 3 }))), 'That is Pike’s fourth foul. One more is the limit.');
  assert.equal(why(many(5, foul({ period: 3 }))), 'That is Pike’s fifth foul, which is the limit.');
  assert.equal(last(game(many(5, foul({ period: 3 }))), { rules: NABL_RULES.id }).why, 'That is Pike’s fifth foul. One more is the limit.');
  const steal = { kind: 'steal', side: 'away', playerId: away[1], secondaryId: home[0] };
  assert.equal(why(many(3, steal)), 'Quay’s third steal of the game.');
  const lost = { kind: 'turnover', side: 'home', playerId: home[0] };
  assert.equal(last(game(lost, two('away'), lost, miss('away', 0), lost), { mine: 'home' }).why, 'Breakers have lost the ball 3 times running. A slower pace or another ball handler might help.');
  assert.equal(why(lost, miss('home', 0), lost, lost), undefined);
  assert.equal(why([1, 2, 3].flatMap(() => [two('away', 1), three('home', 2)])), 'Cole has 3 threes from 3.');
  assert.equal(why(many(6, miss('home', 3))), 'Dunn is 0 from 6 so far.');
});

test('a recording with a gap gets no counts', () => {
  const frames = game(two(), two('away'), many(4, two()));
  assert.ok(last(frames).why);
  assert.equal(last(frames.slice(2)).why, undefined); assert.deepEqual(playMeaning([], 0, about), {});
  assert.deepEqual(last(game({ kind: 'substitution', side: 'home', playerId: home[0], secondaryId: 'x' })), {});
});

test('while the next trip starts, the last play stays: the shot, not the rebound it led to', () => {
  const board = { kind: 'rebound', side: 'away', playerId: away[2] }, swap = { kind: 'substitution', side: 'home', playerId: home[0], secondaryId: 'x' };
  const frames = game(two(), miss('home', 1), board, swap, two('away'), two('home', 0, { period: 1 }));
  assert.equal(lastPlay(frames, 0, about), undefined);
  for (const [position, back] of [[1, 0], [2, 1], [3, 1], [4, 1]]) assert.equal(lastPlay(frames, position, about).position, back);
  assert.equal(lastPlay(frames, 5, about), undefined, 'a new period starts afresh');
  const many = game([1, 2, 3, 4, 5, 6].map(() => ({ kind: 'rebound', side: 'home', offensive: true, playerId: home[1] })), two());
  assert.deepEqual(lastPlay(many, 6, about).meaning, { why: 'Breakers have 6 offensive rebounds.' });
  assert.equal(lastPlay(many, 5, about), undefined);
});

test('over real matches it speaks now and then, in whole sentences, and never from what comes later', () => {
  for (const [key, rules, minutes] of [['BSBL', BSBL_RULES.id, 40], ['NABL', NABL_RULES.id, 48]]) {
    const [H, , , A] = competitions[key].teams, tactics = { pace: 'Balanced', offensiveFocus: 'Balanced', defensiveStyle: 'Man-to-Man', reboundingFocus: 'Balanced', usageFocus: 'Balanced' };
    const match = startMatch(H, A, { tipOffOnly: true, competitionRulesId: rules, awayTactics: tactics }), rng = createSeededRng(4242);
    let live = startLiveCoaching(match, 'home');
    for (let minute = 0; minute < minutes; minute++) live = tickLiveCoaching(match, live, rng);
    const frames = courtFrames(live.court, live.feed), told = { rules, club: side => (side === 'home' ? H : A).name, nameOf: (id, side) => (side === 'home' ? H : A).roster.find(p => p.id === id).name, mine: 'home' };
    let said = 0, calls = 0;
    frames.forEach((frame, i) => {
      const meaning = playMeaning(frames, i, told);
      if (i % 7 === 0) assert.deepEqual(playMeaning(frames.slice(0, i + 1), i, told), meaning);
      for (const text of Object.values(meaning)) assert.match(text, /^[A-Z][^]*[^.]\.$/, text);
      for (const text of Object.values(meaning)) assert.ok(!/undefined|NaN|\.\.| {2}/.test(text), text);
      said += meaning.why ? 1 : 0; calls += meaning.call ? 1 : 0;
    });
    assert.ok(said / frames.length > .05 && said / frames.length < .22, `${key}: ${said} of ${frames.length}`); assert.ok(calls > frames.length * .5);
    // The match's own foul count, which is what sends a player off.
    const fouls = {}; for (const { action } of frames) { const foul = foulOn(action); if (foul) fouls[foul.side + foul.id] = (fouls[foul.side + foul.id] ?? 0) + 1; }
    for (const side of ['home', 'away']) for (const [id, n] of Object.entries(live.personalFouls[side])) assert.equal(fouls[side + id] ?? 0, n, id);
  }
});
