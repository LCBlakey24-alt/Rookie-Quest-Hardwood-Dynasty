import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const load = path => server.ssrLoadModule('/src/' + path);
const [officials, signals, { timedFrames }, { courtFrames, foulOn }, motion, { toFloor }, live, sim, rng, { competitions }, rules, { defaultTactics }, clock, national] = await Promise.all(
  ['game/officials.ts', 'game/officialSignals.ts', 'game/matchClock.ts', 'game/courtTape.ts', 'game/courtMotion.ts', 'game/courtStage.ts', 'game/liveCoaching.ts', 'game/simulateGame.ts', 'game/rng.ts', 'data/competitions.ts', 'game/competitionRules.ts', 'game/tactics.ts', 'game/courtClock.ts', 'data/nationalFormats.ts'].map(load));
const { armsFor, callText, fingers, numberSteps } = signals;
const { crewFor, followed, officialsAt, planCrew, rotate, changeEnds, switchOut } = officials;

/** Whole matches, each play planned after the one before it, the way a court does while someone watches. */
function watch(league, seed, minutes) {
  const [home, away] = competitions[league].teams, rulesId = league === 'NABL' ? rules.NABL_RULES.id : rules.BSBL_RULES.id;
  const match = sim.startMatch(home, away, { competitionRulesId: rulesId, tipOffOnly: true, homeTactics: defaultTactics, awayTactics: defaultTactics }), draw = rng.createSeededRng(seed * 131);
  let state = live.startLiveCoaching(match, 'home');
  for (let i = 0; i < minutes; i++) state = live.tickLiveCoaching(match, state, draw);
  const frames = timedFrames(state.court, courtFrames(state.court, state.feed), state.feed, rulesId);
  const fixture = { seed: `${home.id}:${away.id}`, rules: rulesId, number: (side, id) => String((side === 'home' ? home : away).roster.findIndex(player => player.id === id) * 7 % 100) };
  const half = rules.regulationPeriods(rulesId) / 2, plays = [];
  let previous = -1;
  frames.forEach((frame, position) => {
    const move = motion.transition(frames, position, previous, frames[0], half);
    plays.push({ frame, move, before: frames[previous], plan: planCrew(fixture, { frames, position, previous, move, follows: followed(frames, position) }) });
    previous = position;
  });
  return { fixture, frames, plays, half };
}
const matches = [watch('BSBL', 4, 20), watch('NABL', 5, 14)];
/** Every referee at every tenth of a second of a match, through each play and the wait after it. */
function* moments({ plays }) {
  for (const play of plays) {
    const end = play.plan.seconds + (play.frame.beat?.whistle ?? .9);
    for (let s = 0; s <= end; s += .1) yield { ...play, s, crew: officialsAt(play.plan, s) };
  }
}
/** Where the ten players are, in metres, at a share of a play's progress. */
const playersAt = ({ from, scene }, t) => scene.tokens.map(token => {
  const route = motion.playerPath(token, from, scene), p = t * route.length, k = Math.min(route.length - 2, Math.floor(p)), one = route[k].at, two = route[Math.min(route.length - 1, k + 1)].at, u = Math.min(1, p - k);
  const [x, , z] = toFloor([one[0] + (two[0] - one[0]) * u, one[1] + (two[1] - one[1]) * u]);
  return [x, z];
});

test('every league gets the crew its real counterpart uses, with that rule book\'s titles', () => {
  const ids = [rules.BSBL_RULES, rules.IBL_RULES, rules.IB2_RULES, rules.ECL_RULES].map(({ id }) => id).concat(national.nationalKeys.map(key => national.nationalRulesId(key)), undefined);
  assert.ok(ids.length > 6);
  for (const id of ids) assert.deepEqual(crewFor(id), { code: 'world', titles: ['Crew chief', 'Umpire 1', 'Umpire 2'] }, String(id));
  assert.deepEqual(crewFor(rules.NABL_RULES.id), { code: 'pro', titles: ['Crew chief', 'Referee', 'Umpire'] });
  assert.deepEqual(crewFor(rules.COLLEGE_RULES.id), { code: 'college', titles: ['Referee', 'Umpire 1', 'Umpire 2'] });
  for (const match of matches) for (const { crew } of moments(match)) {
    assert.equal(crew.length, 3);
    assert.deepEqual(crew.map(({ duty }) => duty).sort(), ['centre', 'lead', 'trail']);
  }
});

test('the three jobs change hands the way three-person crews do it', () => {
  const start = { duties: ['lead', 'trail', 'centre'], strong: 1, end: 1 };
  assert.deepEqual(changeEnds(start), { duties: ['trail', 'lead', 'centre'], strong: 1, end: -1 });
  assert.deepEqual(rotate(start), { duties: ['lead', 'centre', 'trail'], strong: -1, end: 1 });
  // Whoever reports a foul goes to the far side from the table, which is the side nearest the camera.
  for (const strong of [1, -1]) for (const who of [0, 1, 2]) {
    const { duties, strong: side } = switchOut({ ...start, strong }, who);
    assert.equal(duties[who] === 'centre' ? -side : side, 1);
    assert.deepEqual([...duties].sort(), ['centre', 'lead', 'trail']);
  }
});

test('referees stay out of the way, move like people and never jump', () => {
  for (const match of matches) {
    let touches = 0, seen = 0, off = 0, standing = 0, before;
    for (const { move, plan, s, crew } of moments(match)) {
      const players = s <= plan.seconds ? playersAt(move, clock.naturalClock(move.from, move.scene).of(s)) : [];
      crew.forEach((one, i) => {
        assert.ok(Math.abs(one.x) < 16 && Math.abs(one.z) < 8.8, `${one.duty} at ${one.x},${one.z}`);
        assert.ok(one.speed < 7.5, `${one.speed} m/s`);
        for (const [x, z] of players) { seen++; if (Math.hypot(x - one.x, z - one.z) < .6) touches++; }
        for (const other of crew.slice(i + 1)) assert.ok(Math.hypot(other.x - one.x, other.z - one.z) > .5, 'two referees in one place');
        if (before && !(move.cut && s === 0)) assert.ok(Math.hypot(one.x - before[i].x, one.z - before[i].z) < .85, `${one.duty} moved ${Math.hypot(one.x - before[i].x, one.z - before[i].z)} m in a tenth of a second`);
        const { left, right } = one.feet, load = left.load + right.load;
        if (one.speed < .3 && load > .5) {
          standing++;
          if (Math.hypot((left.x * left.load + right.x * right.load) / load - one.x, (left.z * left.load + right.z * right.load) / load - one.z) > .3) off++;
        }
      });
      before = crew;
    }
    assert.ok(touches / seen < .0004, `${touches} of ${seen}`);
    // Someone standing still has their feet under them.
    assert.ok(standing > 500 && off / standing < .02, `${off} of ${standing}`);
  }
});

test('the Lead is behind the baseline and the others are outside for a shot', () => {
  const median = list => list.sort((a, b) => a - b)[list.length >> 1];
  for (const { plays } of matches) {
    const spots = { lead: [], trail: [], centre: [] };
    for (const { move, plan } of plays) if (motion.shot(move.scene.action)) {
      const end = move.scene.right === false ? -1 : 1, s = clock.naturalClock(move.from, move.scene).at(motion.releaseAt(move.from, move.scene));
      for (const { duty, x, z } of officialsAt(plan, s)) spots[duty].push([x * end, Math.abs(z)]);
    }
    assert.ok(median(spots.lead.map(([x]) => x)) > 14.2);
    assert.ok(median(spots.trail.map(([x]) => x)) < 6.8 && median(spots.trail.map(([, z]) => z)) > 5);
    assert.ok(median(spots.centre.map(([x]) => x)) > 6 && median(spots.centre.map(([x]) => x)) < 10 && median(spots.centre.map(([, z]) => z)) > 6);
  }
});

test('a signal answers what the recording says and never comes before it', () => {
  const told = {};
  for (const { fixture, plays } of matches) for (const { frame, move, plan } of plays) {
    const a = frame.action, time = clock.naturalClock(move.from, move.scene), names = plan.signals.map(({ call }) => call.name);
    const launch = time.at(a.kind === 'rebound' ? motion.reboundCatch : a.kind === 'substitution' ? 1 : motion.releaseAt(move.from, move.scene));
    const of = name => plan.signals.find(({ call }) => call.name === name);
    for (const name of names) (told[a.kind] ??= new Set()).add(name);
    for (const signal of plan.signals) assert.ok(signal.to > signal.from && signal.from >= 0);
    if (motion.shot(a)) {
      const three = a.points === 3 || a.zone === 'corner' || a.zone === 'above';
      assert.equal(!!of('attempt'), three);
      assert.equal(!!of('three'), three && a.kind === 'make');
      assert.equal(!!of('two'), !three && a.kind === 'make' && plan.crew.code === 'world');
      if (of('attempt')) assert.ok(of('attempt').from >= launch);
      for (const made of ['three', 'two']) if (of(made)) assert.ok(of(made).from > launch + (a.finish?.endsWith('Dunk') ? .05 : .3), 'counted before the ball got there');
    }
    const called = foulOn(a);
    if (called) {
      // A foul on a shot that goes in is only shown once it has.
      assert.ok(of('foul').from >= launch + (a.kind !== 'make' ? 0 : a.finish?.endsWith('Dunk') ? .1 : .4));
      if (a.kind === 'make') assert.deepEqual(plan.signals.filter(({ call }) => call.name === 'award').map(({ call }) => call.count), [1, 1]);
      if (a.kind === 'turnover') {
        assert.ok(!of('stop') && !of('award') && plan.signals.some(({ call }) => call.name === 'contact' && call.kind === 'charging'));
        assert.ok(plan.signals.filter(({ call }) => call.name === 'direction').every(({ call }) => !call.kept && !!call.fist === (plan.crew.code === 'world')));
        assert.ok(move.scene.tokens.some(({ id, at }) => id === a.playerId && Math.hypot(at[0] - move.scene.ball[0], at[1] - move.scene.ball[1]) < 40), 'the ball stays with the player who fouled');
      }
      const steps = numberSteps(fixture.number(called.side, called.id), plan.crew.code), shown = plan.signals.filter(({ call }) => call.name === 'number');
      assert.deepEqual(shown.map(({ call }) => call), steps);
      // Whistle, then the number, then what kind of contact, all by one person.
      assert.equal(new Set(plan.signals.filter(({ call }) => call.name !== 'chop').map(({ who }) => who)).size, 1);
      assert.ok(of('foul').to <= shown[0].from && shown.at(-1).to <= plan.signals.findLast(({ call }) => call.name === 'contact').from);
      // The report fits into the time a full match gives a foul.
      assert.ok(Math.max(...plan.signals.map(({ to }) => to)) <= plan.seconds + frame.beat.whistle + .5);
    }
    if (a.kind === 'turnover' && !called) assert.ok(of('stop').from >= launch && of('direction').from > of('stop').to);
  }
  assert.deepEqual([...told.foul].filter(name => ['foul', 'number', 'contact'].includes(name)).sort(), ['contact', 'foul', 'number']);
  assert.ok(told.make.has('award') && told.turnover.has('contact'), 'the sample has both of the rarer fouls');
  assert.ok(told.freeThrows.has('throws') && told.make.has('three') && told.miss.has('attempt'));
});

test('between two free throws the Lead takes the ball under the board and bounces it back, and the count of throws left goes down', () => {
  let trips = 0;
  for (const match of matches) for (const { frame, move, plan } of match.plays) {
    const { action } = frame;
    if (action.kind !== 'freeThrows') continue;
    assert.equal(plan.serves.length, action.attempts - 1);
    if (action.attempts < 2) { assert.ok(officialsAt(plan, 1).every(one => !one.hold)); continue; }
    trips++;
    const [x, y, z] = toFloor(motion.serveSpot(move.scene.right !== false), 1.22), turns = motion.lineLayout(action.attempts).starts.map(start => clock.naturalClock(move.from, move.scene).at(start));
    plan.serves.forEach(({ from, to }, k) => {
      // Not under the ring while the ball is on its way, there with both hands on it while it is held, and gone again before the next throw.
      for (const s of [from + .05, (from + to) / 2, to - .05]) {
        const lead = officialsAt(plan, s).find(one => one.duty === 'lead');
        assert.ok(Math.hypot(lead.x - x, lead.z - z) < .75, `the Lead is ${Math.hypot(lead.x - x, lead.z - z).toFixed(2)} m from the ball`);
        assert.ok(lead.hold.weight > .9 && [lead.hold.left, lead.hold.right].every(palm => Math.hypot(palm[0] - x, palm[1] - y, palm[2] - z) < .14));
      }
      for (const s of [turns[k] + motion.atLine.routine, turns[k + 1] + motion.atLine.routine - .2]) {
        const lead = officialsAt(plan, s).find(one => one.duty === 'lead');
        assert.ok(!lead.hold && Math.abs(lead.x) > 13.9, `the Lead is off the floor for the throw (${lead.x.toFixed(2)})`);
      }
    });
    const shown = plan.signals.filter(({ call }) => call.name === 'throws').map(({ call }) => call.count);
    if (shown.length) assert.deepEqual(shown.slice(-(action.attempts)), Array.from({ length: action.attempts }, (_, i) => action.attempts - i).slice(-shown.length));
    for (const signal of plan.signals) assert.ok(signal.to > signal.from && signal.to <= plan.seconds + 6, signal.call.name);
  }
  assert.ok(trips > 3, String(trips));
});

test('the same match is refereed the same way every time', () => {
  const [{ fixture, frames, plays }] = matches;
  for (const play of plays.slice(0, 12)) {
    const position = frames.indexOf(play.frame), previous = frames.indexOf(play.before);
    const again = planCrew(fixture, { frames, position, previous, move: play.move, follows: followed(frames, position) });
    assert.deepEqual(officialsAt(again, 1.3), officialsAt(play.plan, 1.3));
    assert.deepEqual(again.signals, play.plan.signals);
  }
});

test('fingers and numbers follow each rule book', () => {
  // [thumb, index, middle, ring, little]: international officials show three with the thumb, Americans without.
  const out = (count, code) => fingers(count, code).fold.map(fold => fold < .5 ? 1 : 0).join('');
  assert.deepEqual([1, 2, 3, 4, 5].map(n => out(n, 'world')), ['01000', '01100', '11100', '01111', '11111']);
  assert.deepEqual([1, 2, 3].map(n => out(n, 'pro')), ['01000', '01100', '01110']);
  const said = (number, code) => numberSteps(number, code).map(({ right, left, turned }) => [right, left ?? '-', turned ? 'turned' : ''].join(' ').trim());
  assert.deepEqual(['00', '4', '9', '13', '37'].map(n => said(n, 'world')), [['0 0'], ['4 -'], ['5 4'], ['fist 3'], ['3 - turned', '5 2']]);
  assert.deepEqual(['0', '9', '13', '37'].map(n => said(n, 'pro')), [['0 -'], ['5 4'], ['1 3'], ['3 -', '5 2']]);
  for (const code of ['world', 'college', 'pro']) for (let n = 0; n < 100; n++) assert.ok(numberSteps(String(n), code).length, `${n} ${code}`);
});

test('words name only what was recorded', () => {
  // The recording does not say what kind of contact a foul was, so the hands may mime one but no text claims it.
  assert.equal(callText({ name: 'contact', kind: 'charging' }), 'Offensive foul');
  for (const kind of ['hands', 'blocking', 'pushing', 'holding', 'checking']) assert.equal(callText({ name: 'contact', kind }), undefined);
  assert.equal(callText({ name: 'number', right: 5, left: 4, value: '9' }), 'Foul: number 9');
  assert.equal(callText({ name: 'direction', toward: 1 }), 'Other way');
  assert.equal(callText({ name: 'direction', toward: 1, kept: true }), 'Throw-in');
});

test('every signal has a pose in every rule book', () => {
  const calls = ['chop', 'stop', 'foul', 'attempt', 'three', 'two', 'spot', 'substitution', 'beckon', 'bonus', 'counts'].map(name => ({ name }))
    .concat(['award', 'throws', 'passive'].flatMap(name => [1, 2, 3].map(count => ({ name, count }))), ['hands', 'blocking', 'pushing', 'holding', 'checking', 'charging'].map(kind => ({ name: 'contact', kind })),
      [1, -1].flatMap(toward => [{ name: 'direction', toward }, { name: 'direction', toward, fist: true }]), numberSteps('58', 'world'), numberSteps('13', 'college'));
  for (const code of ['world', 'college', 'pro']) for (const call of calls) for (const gone of [0, .3, .7, 1.2]) {
    const { left, right } = armsFor(call, code, gone, [1, 0, 0]);
    assert.ok(left || right, `${code} ${call.name}`);
    for (const arm of [left, right]) if (arm) for (const way of [arm.upper, arm.lower, arm.palm]) { const long = Math.hypot(...way); assert.ok(long > .6 && long < 1.7, `${code} ${call.name} ${way}`); };
  }
});
