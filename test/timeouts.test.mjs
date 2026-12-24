import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { startMatch } = await mod('simulateGame');
const { BSBL_RULES, COLLEGE_RULES, NABL_RULES } = await mod('competitionRules');
const { createSeededRng } = await mod('rng');
const { callTimeout, dueTimeouts, liveTime, finishLiveCoaching, previewLiveAdjustment, setLiveFive, setTimeoutCaller, startLiveCoaching, tickLiveCoaching, validLiveCoaching } = await mod('liveCoaching');
const { afterMinute, canCallTimeout, coachesTimeout, momentumLift, newTimeouts, timeoutsLeft, validTimeouts } = await mod('timeouts');
const { courtFrames } = await mod('courtTape');
const { transition, huddle } = await mod('courtMotion');
const { planStage, stageAt, talking, toFloor } = await mod('courtStage');
const { directorTake } = await mod('courtDirector');

const begin = (rules = BSBL_RULES, extra = {}) => {
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true, competitionRulesId: rules.id, onCourtFatigue: true, ...extra });
  return { match, live: startLiveCoaching(match, 'home') };
};
const kept = value => JSON.parse(JSON.stringify(value));

test('each rule book gives its own number of timeouts', () => {
  const at = (rules, index, remaining, total, used = []) => timeoutsLeft(used, { rules, index, remaining, total });
  // International: two in the first half, three in the second, one in each overtime, and nothing carried over.
  assert.equal(at(BSBL_RULES.id, 0, 8, 2), 2);
  assert.equal(at(BSBL_RULES.id, 1, 3, 17, [4]), 1);
  assert.equal(at(BSBL_RULES.id, 2, 8, 22), 3, 'unused ones from the first half are lost');
  assert.equal(at(BSBL_RULES.id, 3, 2, 38), 2, 'only two of the three can be kept for the last two minutes');
  assert.equal(at(BSBL_RULES.id, 3, 1, 39, [38]), 1);
  assert.equal(at(BSBL_RULES.id, 3, 5, 35, [21, 25, 30]), 0);
  assert.equal(at(BSBL_RULES.id, 4, 4, 41, [38, 39]), 1);
  assert.equal(at(BSBL_RULES.id, 5, 4, 46, [41]), 1);
  // North American professional: seven, four of them in the last quarter and two in its last three minutes, two in overtime.
  assert.equal(at(NABL_RULES.id, 0, 9, 3), 7);
  assert.equal(at(NABL_RULES.id, 2, 6, 30, [3, 9, 15, 20, 27]), 2);
  assert.equal(at(NABL_RULES.id, 3, 10, 38), 4);
  assert.equal(at(NABL_RULES.id, 3, 3, 45), 2);
  assert.equal(at(NABL_RULES.id, 3, 2, 46, [45]), 1);
  assert.equal(at(NABL_RULES.id, 4, 3, 50, [45, 46]), 2);
  // College: four, three at most after half-time, one more in each overtime, unused ones kept.
  assert.equal(at(COLLEGE_RULES.id, 0, 12, 8), 4);
  assert.equal(at(COLLEGE_RULES.id, 1, 12, 28), 3);
  assert.equal(at(COLLEGE_RULES.id, 1, 12, 28, [5, 11]), 2);
  assert.equal(at(COLLEGE_RULES.id, 2, 4, 41, [30]), 3);
});

test('nobody can stop a game that is not being played, or without a timeout left', () => {
  const book = newTimeouts(), now = { rules: BSBL_RULES.id, index: 0, remaining: 5, total: 5 };
  assert.ok(canCallTimeout(book, 'home', now, 5));
  assert.equal(canCallTimeout(book, 'home', { ...now, remaining: 10, total: 0 }, 0), false, 'before the tip');
  assert.equal(canCallTimeout(book, 'home', { ...now, remaining: 0, total: 10 }, 10), false, 'at a break');
  assert.equal(canCallTimeout({ ...book, used: { home: [2, 4], away: [] } }, 'home', now, 5), false);
  assert.ok(canCallTimeout({ ...book, used: { home: [2, 4], away: [] } }, 'away', now, 5));
});

test('coaches stop a run against them, keep their timeouts when things go well, and set up a late play', () => {
  const now = { rules: BSBL_RULES.id, index: 2, remaining: 6, total: 24 }, running = momentum => ({ ...newTimeouts(), momentum });
  assert.equal(coachesTimeout(running(-6), 'home', now, 4, 3), 'defend');
  assert.equal(coachesTimeout(running(-6), 'home', now, 4, -5), 'steady');
  assert.equal(coachesTimeout(running(-6), 'home', now, 4, -15), 'attack');
  assert.equal(coachesTimeout(running(-6), 'away', now, 4, 5), undefined, 'the side on the run plays on');
  assert.equal(coachesTimeout(running(-6), 'home', { ...now, remaining: 1 }, 9, -5), undefined, 'the break is about to do it for them');
  assert.equal(coachesTimeout({ ...running(-6), talks: { home: { talk: 'steady', left: 1 } } }, 'home', now, 4, -5), undefined, 'they have only just had one');
  const late = { rules: BSBL_RULES.id, index: 3, remaining: 1, total: 39 };
  assert.equal(coachesTimeout(running(0), 'home', late, 9, -2), 'attack');
  assert.equal(coachesTimeout(running(0), 'home', late, 9, 4), undefined);
  assert.equal(coachesTimeout(running(0), 'home', late, 9, -14), undefined, 'the game has gone');
});

test('a run lifts shooting a little, wears off, and ends when somebody stops the game', () => {
  let book = afterMinute(newTimeouts(), [], true, 0, 5);
  assert.equal(book.momentum, 5);
  book = afterMinute(book, [], false, 1, 4);
  assert.equal(book.momentum, 7);
  assert.ok(momentumLift(book, 'home') > 0 && momentumLift(book, 'home') <= .03);
  assert.equal(momentumLift(book, 'away'), -momentumLift(book, 'home'));
  assert.equal(momentumLift({ ...book, momentum: 400 }, 'home'), .03, 'never more than that');
  assert.equal(afterMinute(book, [], false, 2, 0).momentum, 4.2);
  const stopped = afterMinute(book, [{ side: 'away', talk: 'defend' }], false, 2, 0);
  assert.equal(stopped.momentum, 0);
  assert.deepEqual([stopped.used.away, stopped.talks.away], [[2], { talk: 'defend', left: 1 }]);
  assert.equal(afterMinute(stopped, [], false, 3, 0).talks.away, undefined, 'a talk helps for two minutes');
});

test('the manager calls one timeout, it is spent once, both sides rest and new instructions bed in', () => {
  const { match, live: opening } = begin(), rng = createSeededRng(12);
  let live = setTimeoutCaller(opening, false);
  assert.equal(callTimeout(match, live, 'steady'), live, 'not before the tip');
  for (let i = 0; i < 3; i++) live = tickLiveCoaching(match, live, rng);
  live = { ...live, timeouts: { ...live.timeouts, momentum: 0 } };
  const changed = { ...live, tactics: { ...live.tactics, pace: live.tactics.pace === 'Fast' ? 'Slow' : 'Fast' } };
  assert.ok(previewLiveAdjustment(match, changed).attack > 0, 'a new plan costs something while play goes on');
  const called = callTimeout(match, changed, 'attack');
  assert.deepEqual(dueTimeouts(match, called), [{ side: 'home', talk: 'attack' }]);
  assert.equal(previewLiveAdjustment(match, called).attack, 0, 'explained at the bench, it costs nothing');
  assert.equal(callTimeout(match, called, null).timeouts.called, undefined, 'and it can be taken back');
  const next = tickLiveCoaching(match, called, rng);
  assert.deepEqual(next.timeouts.used, { home: [3], away: [] });
  assert.equal(next.timeouts.called, undefined);
  assert.deepEqual(next.timeouts.talks.home, { talk: 'attack', left: 1 });
  const lines = next.lastMinute.events.map(({ line }) => line);
  assert.match(lines[0], new RegExp(`^Q1 · 7:00 · Timeout, ${teams[0].name}\\. The coach draws up a play\\.$`));
  assert.equal(lines.filter(line => line.includes('Timeout')).length, 1);
  // Everybody loses some strain, whichever side asked. The same minute without the timeout leaves them more tired.
  const tired = side => Object.values(side).reduce((sum, value) => sum + value, 0), on = tickLiveCoaching(kept(match), kept(changed), createSeededRng(3)), off = tickLiveCoaching(kept(match), kept(called), createSeededRng(3));
  for (const end of ['home', 'away']) assert.ok(tired(off.strain[end]) < tired(on.strain[end]), end);
  let again = next;
  while (!liveTime(again).finished) again = tickLiveCoaching(match, again, rng);
  assert.deepEqual(again.timeouts.used.home, [3], 'the staff do not call any while the manager does');
});

test('with the staff in charge Quick Sim and Coach Live play the same match, and stay within the rules', () => {
  let called = 0;
  for (const [rules, seed] of [[BSBL_RULES, 1], [NABL_RULES, 2], [BSBL_RULES, 3], [NABL_RULES, 4]]) {
    const run = silent => {
      const { match, live: opening } = begin(rules), rng = createSeededRng(seed);
      let live = opening;
      while (!liveTime(live).finished) {
        const time = liveTime(live);
        for (const { side } of dueTimeouts(match, live)) assert.ok(timeoutsLeft(live.timeouts.used[side], { rules: live.rules, ...time }) > 0);
        live = tickLiveCoaching(match, live, rng, silent);
      }
      return { live, result: finishLiveCoaching(match, live) };
    };
    const shown = run(false), quick = run(true);
    assert.deepEqual([quick.result.homeScore, quick.result.awayScore, quick.live.timeouts], [shown.result.homeScore, shown.result.awayScore, shown.live.timeouts]);
    const { home, away } = shown.live.timeouts.used, stops = new Set([...home, ...away]);
    called += home.length + away.length;
    const frames = courtFrames(shown.live.court, shown.live.feed);
    assert.ok(frames.length, 'the recording can be drawn');
    assert.equal(frames.filter(({ action }) => action.kind === 'timeout').length, stops.size, 'one picture for each stoppage');
  }
  assert.ok(called >= 4 && called <= 40, `${called} timeouts in four matches`);
});

test('a match saved in the middle goes on the same way, and a made-up book of timeouts is refused', () => {
  const run = reload => {
    let { match, live } = begin();
    live = setTimeoutCaller(live, false);
    const rng = createSeededRng(41);
    for (let i = 0; i < 24; i++) {
      if (i === 5 || i === 23) live = callTimeout(match, live, 'defend');
      if (reload) ({ match, live } = kept({ match, live }));
      assert.ok(validLiveCoaching(live, match, teams[0].id));
      live = tickLiveCoaching(match, live, rng);
    }
    return { match, live };
  };
  const { match, live } = run(false);
  assert.deepEqual(kept(run(true).live), kept(live));
  assert.deepEqual(live.timeouts.used.home, [5, 23]);
  const book = live.timeouts;
  for (const wrong of [null, {}, { ...book, momentum: NaN }, { ...book, called: 'shout' }, { ...book, staff: 'yes' }, { ...book, used: { home: [5, 5], away: [] } },
    { ...book, used: { home: [90], away: [] } }, { ...book, talks: { home: { talk: 'defend', left: 9 } } }]) {
    assert.equal(validTimeouts(wrong, 24), false, JSON.stringify(wrong));
    assert.equal(validLiveCoaching({ ...live, timeouts: wrong }, match, teams[0].id), false);
  }
});

test('a match begun on an older engine has no timeouts and is still a good save', () => {
  const { match, live } = begin(BSBL_RULES, { engineVersion: 7 });
  assert.equal(live.timeouts, undefined);
  assert.deepEqual(dueTimeouts(match, live), []);
  assert.equal(callTimeout(match, live, 'attack'), live);
  assert.equal(setTimeoutCaller(live, false), live);
  const next = tickLiveCoaching(match, live, createSeededRng(2));
  assert.ok(validLiveCoaching(next, match, teams[0].id));
  assert.equal(validLiveCoaching({ ...next, timeouts: newTimeouts() }, match, teams[0].id), false);
});

/** A match in which the manager stops the game and changes the five, recorded for the court. */
const recorded = () => {
  const { match, live: opening } = begin(), rng = createSeededRng(12);
  let live = setTimeoutCaller(opening, false);
  for (let i = 0; i < 14; i++) {
    if (i === 3) {
      const bench = match.home.rotation.map(row => row.playerId).filter(id => !live.onCourt.home.includes(id)).slice(0, 2);
      live = callTimeout(match, setLiveFive(match, live, [...live.onCourt.home.slice(0, 3), ...bench]), 'steady');
    }
    if (i === 5) live = setLiveFive(match, live, null);
    live = tickLiveCoaching(match, live, rng);
  }
  return { live, frames: courtFrames(live.court, live.feed) };
};

test('at a timeout both sides walk to their own coach, and the score stands still', () => {
  const { live, frames } = recorded(), position = frames.findIndex(({ action }) => action.kind === 'timeout'), frame = frames[position];
  assert.ok(position > 0);
  assert.deepEqual([frame.homeScore, frame.awayScore], [frames[position - 1].homeScore, frames[position - 1].awayScore]);
  // The change is made in the same stoppage: it has a line of its own but no second picture.
  assert.ok(live.feed.some(line => /^Q1 · 7:00 · Coaching change: .+ in; .+ out\.$/.test(line)));
  assert.ok(!frames.some(({ action, index }) => action.kind === 'substitution' && live.feed[index].startsWith('Q1 · 7:00')));
  const { from, scene, cut } = transition(frames, position, position - 1, frames[0], 2);
  assert.equal(cut, false, 'nobody jumps to the bench');
  assert.equal(scene.leaving.length, 2);
  const plan = planStage(from, scene, new Map()), { seconds } = plan.clock;
  assert.ok(plan.gathered < seconds - 3, 'there is time to talk');
  const start = stageAt(plan, 0), end = stageAt(plan, 1);
  for (const side of ['home', 'away']) {
    const [x, , z] = toFloor(huddle(side)), five = end.actors.filter(actor => actor.side === side && frame[side].includes(actor.id));
    assert.equal(five.length, 5);
    for (const actor of five) assert.ok(Math.hypot(actor.x - x, actor.z - z) < 1.4, `${actor.id} is ${Math.hypot(actor.x - x, actor.z - z).toFixed(1)} m from the coach`);
    for (const [i, one] of five.entries()) for (const other of five.slice(i + 1)) assert.ok(Math.hypot(one.x - other.x, one.z - other.z) > .6, 'nobody stands in anybody else');
    assert.ok(Math.sign(x) === (side === 'home' ? -1 : 1), 'in front of their own bench');
  }
  // Those who were on set off from where they were, and nobody outruns a jog.
  for (const actor of start.actors) {
    const was = from.tokens.find(token => token.id === actor.id && token.side === actor.side);
    if (was) { const [x, , z] = toFloor(was.at); assert.ok(Math.hypot(actor.x - x, actor.z - z) < .05); }
  }
  for (let t = 0; t <= 1; t += .02) for (const actor of stageAt(plan, t).actors) assert.ok(actor.speed < 5.2, `${actor.id} runs at ${actor.speed.toFixed(1)} m/s`);
  // Coaches talk only once their players are there.
  assert.deepEqual(talking(plan, 0), [0, 0]);
  const heard = Array.from({ length: 40 }, (_, i) => talking(plan, plan.gathered / seconds + (1 - plan.gathered / seconds) * i / 40));
  for (const side of [0, 1]) assert.ok(heard.some(both => both[side] > .8));
  // Play starts again from a fresh picture, as after an advert break.
  assert.equal(transition(frames, position + 1, position, frames[0], 2).cut, true);
});

test('from engine 8 the bench’s own changes are recorded once a stoppage and walked through', () => {
  const { live, frames } = recorded(), changes = frames.flatMap((frame, position) => frame.action.kind === 'substitution' && frame.action.routine ? [position] : []);
  assert.ok(changes.length >= 2);
  for (const position of changes) {
    const frame = frames[position], before = frames[position - 1];
    assert.match(live.feed[frame.index], / · .+: .+ on for .+\.$/);
    const { from, scene, cut } = transition(frames, position, position - 1, frames[0], 2);
    assert.equal(cut, false);
    const off = ['home', 'away'].flatMap(side => before[side].filter(id => !frame[side].includes(id)));
    assert.ok(off.length, 'somebody really changes');
    assert.deepEqual(scene.leaving.map(token => token.id).sort(), [...off].sort());
    const plan = planStage(from, scene, new Map()), end = stageAt(plan, 1);
    for (const token of scene.leaving) assert.ok(end.actors.find(actor => actor.id === token.id).z < -8.5, 'they leave by the table');
    assert.equal(end.actors.length, 10 + off.length);
  }
});

test('the television camera goes in on the side that asked, once everybody is there', () => {
  const play = { running: true, replay: false, position: 3, kind: 'timeout', rim: false, launch: 9, seconds: 9, timeout: { side: 'away', gathered: 4.5 } };
  assert.deepEqual(directorTake({ ...play, gone: 1 }), { view: 'wide' });
  assert.deepEqual(directorTake({ ...play, gone: 5 }), { view: 'huddle', side: 'away' });
  assert.deepEqual(directorTake({ ...play, running: false, gone: 5 }), { view: 'huddle', side: 'away' });
});
