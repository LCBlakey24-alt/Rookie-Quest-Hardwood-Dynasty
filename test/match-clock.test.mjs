import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const load = path => server.ssrLoadModule('/src/' + path);
const [{ minuteClock, runningClock, timedFrames, timedLines }, { courtFrames }, { attackOf }, live, sim, rng, { competitions }, rules, { defaultTactics }] = await Promise.all(
  ['game/matchClock.ts', 'game/courtTape.ts', 'game/courtMotion.ts', 'game/liveCoaching.ts', 'game/simulateGame.ts', 'game/rng.ts', 'data/competitions.ts', 'game/competitionRules.ts', 'game/tactics.ts'].map(load));

/** Every minute of whole recorded matches at each pace. */
const minutes = [], matches = [];
for (const [league, pace] of [['BSBL', 'Balanced'], ['BSBL', 'Slow'], ['NABL', 'Fast'], ['NABL', 'Balanced']]) for (let seed = 1; seed <= 3; seed++) {
  const [home, away] = competitions[league].teams, tactics = { ...defaultTactics, pace };
  const match = sim.startMatch(home, away, { competitionRulesId: rules.rulesForLeague?.(league) ?? (league === 'NABL' ? rules.NABL_RULES.id : rules.BSBL_RULES.id), tipOffOnly: true, homeTactics: tactics, awayTactics: tactics });
  const draw = rng.createSeededRng(seed * 131);
  let state = live.startLiveCoaching(match, 'home');
  for (let i = 0; i < (league === 'NABL' ? 48 : 40); i++) state = live.tickLiveCoaching(match, state, draw);
  const frames = courtFrames(state.court, state.feed);
  matches.push({ pace, state, frames, length: league === 'NABL' ? 12 : 10 });
  for (const { plays } of state.court.minutes) if (plays.length) minutes.push({ pace, salt: plays[0].index, actions: plays.map(({ action }) => action) });
  assert.ok(frames.length > 120);
}

test('every recorded minute fills its sixty seconds, in order, with nothing added or left out', () => {
  assert.ok(minutes.length > 480);
  for (const { actions, salt } of minutes) {
    const beats = minuteClock(actions, salt);
    assert.equal(beats.length, actions.length);
    assert.equal(beats[0].from, 60);
    assert.equal(beats.at(-1).to, 0);
    beats.forEach(({ from, to }, i) => {
      assert.ok(to <= from && to >= 0);
      if (i) assert.equal(from, beats[i - 1].to);
      if (['freeThrows', 'substitution'].includes(actions[i].kind) && i < beats.length - 1) assert.equal(from, to, 'the clock stops');
    });
    assert.deepEqual(minuteClock(actions, salt), beats, 'the same recording runs to the same clock');
  }
});

test('a trip up the floor takes about as long as a real one', () => {
  const trips = [], once = [], spread = {};
  for (const { state, frames, pace } of matches) {
    let trip = 0, side, period, again = false;
    const done = () => { trips.push(trip); (spread[pace] ??= []).push(trip); if (!again) once.push(trip); trip = 0; again = false; };
    for (const { action, beat, period: now } of timedFrames(state.court, frames, state.feed, state.rules)) {
      if (['substitution', 'freeThrows'].includes(action.kind)) continue;
      const attack = action.kind === 'rebound' && !action.offensive ? side : attackOf(action);
      if (side && (attack !== side || now !== period)) done();
      // A board under the other ring, or a foul, starts the shot clock again.
      again ||= (action.kind === 'rebound' && action.offensive) || action.kind === 'foul';
      side = attack; period = now; trip += beat.from - beat.to;
    }
    done();
  }
  const mean = list => list.reduce((sum, n) => sum + n, 0) / list.length, share = (list, test) => list.filter(test).length / list.length;
  assert.ok(trips.length > 1800);
  assert.ok(mean(trips) > 13 && mean(trips) < 16, String(mean(trips)));
  assert.ok(share(trips, n => n < 5.9) < .06, `${share(trips, n => n < 5.9)} are too quick to be true`);
  // Four seconds or so go on bringing the ball in, before the shot clock starts.
  assert.ok(share(once, n => n > 28) < .03, `${share(once, n => n > 28)} run out the shot clock`);
  assert.ok(mean(spread.Slow) > mean(spread.Fast) + 4, 'a slow team really does play slower');
});

test('the clock reads like the one in the arena', () => {
  assert.deepEqual([600, 599.2, 61, 60, 59.4, 10, 9.94, 4.31, .04, 0, -1].map(runningClock), ['10:00', '10:00', '1:01', '1:00', '1:00', '0:10', '10.0', '4.4', '0.1', '0.0', '0.0']);
});

test('a whole match runs from tip-off to the buzzer without the clock ever going back', () => {
  for (const { state, frames, length } of matches) {
    const timed = timedFrames(state.court, frames, state.feed, state.rules), told = timedLines(state.feed, timed);
    assert.deepEqual(timed.map(({ beat, ...frame }) => frame), frames.map(({ beat, ...frame }) => frame), 'only the times are new');
    assert.equal(told.length, state.feed.length);
    let round = 0;
    for (let period = 0; period < 4; period++) {
      const beats = timed.filter(frame => frame.period === period).map(({ beat }) => beat);
      assert.equal(beats[0].from, length * 60);
      assert.equal(beats.at(-1).to, 0);
      beats.forEach(({ from, to }, i) => { assert.ok(from >= to); if (i) assert.equal(from, beats[i - 1].to); });
      round += beats.filter(({ from, to }) => from > to && to % 60 === 0).length;
    }
    assert.ok(round < 12, 'plays do not end on the minute');
    const seconds = line => { const [, m, s] = /\u00b7 (?:(\d+):)?([\d.]+) \u00b7/.exec(line) ?? []; return s && Number(m ?? 0) * 60 + Number(s); };
    for (const name of ['Q1', 'Q2', 'Q3', 'Q4']) {
      const times = told.filter(line => line.startsWith(`${name} \u00b7 `)).map(seconds).filter(time => time !== undefined);
      times.forEach((time, i) => { if (i) assert.ok(time <= times[i - 1] + 1, `${name}: ${times[i - 1]} then ${time}`); });
    }
    told.forEach((line, i) => assert.equal(line.replace(/ \u00b7 [\d:.]+ \u00b7 /, ''), state.feed[i].replace(/ \u00b7 [\d:.]+ \u00b7 /, ''), 'only the time in it changes'));
  }
});
