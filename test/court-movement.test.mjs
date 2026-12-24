import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType:'custom',
  optimizeDeps:{ noDiscovery:true, include:[] }, server:{ middlewareMode:true, watch:null, ws:false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { courtPlans, parts } = await load('courtActions');
const { ballPath, orient, playScene, playerPath, releaseAt, rim, sceneAt, setupScene, shot, shotSpots, tipScene, transition } = await load('courtMotion');
const { deedAt, deeds, drawnScript, scriptClock, scriptPoint } = await load('courtScript');
const { naturalClock } = await load('courtClock');
const { planStage, stageAt, toFloor } = await load('courtStage');
const { courtFrames } = await load('courtTape');
const { startLiveCoaching, tickLiveCoaching } = await load('liveCoaching');
const { startMatch } = await load('simulateGame');
const { createSeededRng } = await load('rng');
const { competitions } = await vite.ssrLoadModule('/src/data/competitions.ts');

const metre = 28 / 928, metres = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * metre;
const five = [...'abcde'], guards = [...'pqrst'], base = { period: 0, homeScore: 0, awayScore: 0, index: 0, home: five, away: guards };
/** One recorded shot from a play in the library, taken by the player the play is for. */
function recorded(id, option, spot, zone, more = {}, play = {}) {
  const way = courtPlans[id].options[option], by = five[parts.indexOf(way.by)];
  return { side: 'home', kind: 'miss', playerId: by, ...(way.from && { assistId: five[parts.indexOf(way.from)] }), defenderId: guards[parts.indexOf(way.by)], zone, spot, defence: 'Man-to-Man',
    ...more, play: { id, five, guards, when: 'set', option, look: way.beats[0] ?? 'drop', seen: true, good: true, cover: 'in time', ...play } };
}
const scene = (action, board) => playScene({ ...base, action, ...(board && { board }) }, 2);
const cut = to => { const from = setupScene(to); return { from, to, script: drawnScript(from, to) }; };
const spotsOf = { rim: ['rimLeft', 'rimCentre'], paint: ['paintLeftBlock', 'paintCentre'], mid: ['midLeftElbow', 'midRightBaseline'], corner: ['threeLeftCorner', 'threeRightCorner'], above: ['threeTop', 'threeLeftWing'] };
const every = Object.entries(courtPlans).flatMap(([id, plan]) => plan.options.flatMap((way, option) => Object.keys(way.zones).flatMap(zone => spotsOf[zone].map(spot => ({ id, option, spot, zone, against: plan.against })))));

/** Three recorded games, watched one event after another with the time a match clock would give each. */
const styles = ['Man-to-Man', 'Zone', 'Press'], games = styles.map((defensiveStyle, g) => {
  const { teams } = competitions.BSBL, match = startMatch(teams[g], teams[g + 4], { tipOffOnly: true, competitionRulesId: 'BSBL', awayTactics: { pace: 'Balanced', offensiveFocus: 'Balanced', defensiveStyle, reboundingFocus: 'Balanced', usageFocus: 'Balanced' } });
  const rng = createSeededRng(300 + g), dice = createSeededRng(17 + g);
  let live = startLiveCoaching(match, 'home');
  for (let minute = 0; minute < 6; minute++) live = tickLiveCoaching(match, live, rng);
  return courtFrames(live.court, live.feed).map(frame => {
    const { kind, play } = frame.action, seconds = play ? play.id === 'putback' ? 3 : play.when === 'break' ? 6 + dice() * 4 : 12 + dice() * 10 : kind === 'rebound' ? 1.3 : 0;
    return { ...frame, beat: { from: 60, to: 60 - seconds, whistle: 0 } };
  });
});
const trips = games.flatMap(frames => frames.map((frame, i) => ({ frame, frames, i, ...transition(frames, i, i - 1, frames[0], 2) }))).map(row => ({ ...row, script: drawnScript(row.from, row.scene) }));
const drawn = trips.filter(row => row.script);
const keysOf = ({ scene: { attack }, script }) => { const all = [...script.paths.keys()]; return [all.filter(key => key.startsWith(attack)), all.filter(key => !key.startsWith(attack))]; };

test('every play in the library can be played from every kind of place it is for, and the shot goes from exactly there', () => {
  for (const { id, option, spot, zone, against } of every) {
    const action = recorded(id, option, spot, zone, against && { defence: against[0] }), to = scene(action), { from, script } = cut(to), name = `${id} ${courtPlans[id].options[option].id} from ${spot}`;
    assert.ok(script, name);
    assert.equal(script.paths.size, 10, name);
    assert.ok(script.launch > .7 && script.launch < 8.5, `${name}: released after ${script.launch.toFixed(1)} s`);
    assert.ok(script.seconds > script.arrival + .5 && script.seconds < 10.5, `${name}: ${script.seconds}`);
    const last = script.touches.at(-1);
    assert.equal(last.id, action.playerId, name);
    if (action.assistId) assert.equal(script.throws.at(-1)?.by, action.assistId, `${name}: the pass that made the shot`);
    const place = orient(shotSpots[spot], true);
    assert.ok(metres(scriptPoint(script, 'home' + action.playerId, script.launch), place) < .02, name);
    assert.deepEqual(to.tokens.find(t => t.id === action.playerId).at, place, name);
    for (const t of from.tokens) assert.ok(metres(scriptPoint(script, t.side + t.id, 0), t.at) < .12, `${name}: ${t.id} starts elsewhere`);
    for (const t of to.tokens) assert.ok(metres(scriptPoint(script, t.side + t.id, script.seconds), t.at) < 1e-3, `${name}: ${t.id} ends elsewhere`);
  }
});

test('a play fills exactly the time it is given, and takes no less than people can manage', () => {
  let filled = 0;
  assert.ok(drawn.length > 60);
  for (const { scene: to, script, frame, cut } of drawn) {
    const name = `${frame.action.play.id} ${frame.action.kind} asked for ${to.seconds}`;
    assert.ok(script.seconds > to.seconds - .11, `${name}: ${script.seconds}`);
    assert.equal(naturalClock(drawn.find(row => row.scene === to).from, to).seconds, script.seconds, name);
    if (script.seconds < to.seconds + .11) filled++;
    // Too short a time only ever costs what the ball needs to come up the floor.
    else assert.ok(script.begin < 8.5, `${name}: ${script.begin} before the play began, ${cut}`);
  }
  assert.ok(filled / drawn.length > .8, `${filled} of ${drawn.length}`);
  // A long trip is more basketball, not slower basketball.
  const { from, scene: plain } = drawn.find(({ cut, frame }) => !cut && frame.action.play.when === 'set' && shot(frame.action));
  const speeds = [14, 23].map(seconds => {
    const script = drawnScript(from, { ...plain, seconds });
    assert.ok(Math.abs(script.seconds - seconds) < .11, `${script.seconds} for ${seconds}`);
    let far = 0;
    for (const key of script.paths.keys()) for (let s = .1; s <= script.seconds; s += .1) far += metres(scriptPoint(script, key, s), scriptPoint(script, key, s - .1));
    return far / 10 / script.seconds;
  });
  assert.ok(speeds.every(speed => speed > .95 && speed < 3), String(speeds));
});

test('ten players keep moving, keep their distance and run no faster than people do', () => {
  let close = 0, pairs = 0, still = 0, moments = 0, behind = 0, guarded = 0, width = 0, sets = 0, distance = 0;
  for (const row of drawn) {
    const { script, scene: { right }, frame } = row, [attack, defence] = keysOf(row), all = [...attack, ...defence], hoop = orient(rim, right), quiet = new Map(all.map(key => [key, 0]));
    let was;
    for (let s = 0; s <= script.seconds; s += .1) {
      const at = Object.fromEntries(all.map(key => [key, scriptPoint(script, key, s)]));
      if (was) for (const key of all) {
        const speed = metres(at[key], was[key]) / .1;
        assert.ok(speed < 8.7, `${frame.action.play.id}: ${key} at ${speed.toFixed(1)} m/s, ${s.toFixed(1)} s in`);
        moments++; distance += speed;
        if (speed < .15) still++;
        quiet.set(key, speed < .1 ? quiet.get(key) + .1 : 0);
        if (s < script.launch - .4) assert.ok(quiet.get(key) < 3, `${frame.action.play.id}: ${key} stood still for three seconds`);
      }
      was = at;
      if (s >= script.launch) continue;
      for (const [i, p] of all.entries()) for (const q of all.slice(i + 1)) { pairs++; if (metres(at[p], at[q]) < .6) close++; }
      if (s < script.begin) continue;
      for (const key of attack) {
        const far = metres(at[key], hoop);
        guarded++;
        if (!defence.some(other => metres(at[other], hoop) < far + .2 && metres(at[other], at[key]) < 5.5)) behind++;
      }
      const ys = attack.map(key => at[key][1]);
      width += (Math.max(...ys) - Math.min(...ys)) * metre; sets++;
    }
  }
  assert.ok(close / pairs < .001, `${close} of ${pairs} pairs were on top of each other`);
  assert.ok(still / moments < .12, `standing still ${(100 * still / moments).toFixed(1)}% of the time`);
  assert.ok(distance / moments > 1.2, `${(distance / moments).toFixed(2)} m/s on average`);
  assert.ok(behind / guarded < .12, `nobody between ${behind} of ${guarded} attackers and the ring`);
  assert.ok(width / sets > 9, `the attack was ${(width / sets).toFixed(1)} m wide`);
});

test('every trip starts where the last one ended, and the ball changes ends the way it does in a real game', () => {
  let nets = 0, boards = 0, steals = 0;
  for (const row of trips) {
    const { from, scene: to, script, i, frames, cut: jumped } = row;
    if (jumped) continue;
    if (i && frames[i - 1].action.kind !== 'substitution') {
      const before = sceneAt(frames, i - 1, 2);
      for (const t of from.tokens) assert.ok(metres(before.tokens.find(o => o.id === t.id && o.side === t.side).at, t.at) < 1e-6, `${t.id} jumped`);
    }
    if (to.action.kind === 'rebound' && to.step) {
      boards++;
      assert.ok(naturalClock(from, to).seconds < 2.7, `a rebound took ${naturalClock(from, to).seconds} s`);
      assert.ok(metres(to.tokens.find(t => t.id === to.action.playerId && t.side === to.action.side).at, from.ball) < .6, 'the ball comes down where the rebounder is');
    }
    if (!script) continue;
    const [first] = script.touches, last = from.action?.kind, before = from.action;
    if (last === 'make' && from.right !== to.right) {
      nets++;
      // Somebody takes it out of the net, steps over the line and throws it in.
      assert.equal(script.throws[0].by, first.id);
      const [x] = orient(scriptPoint(script, to.attack + first.id, script.throws[0].from), !!to.right);
      assert.ok(x < 40, `thrown in from ${x}`);
      assert.ok(first.from > .3 && script.begin > 2.5);
    } else if ((last === 'rebound' || last === 'steal') && to.attack === before.side) {
      steals += last === 'steal'; assert.equal(first.id, before.playerId, `${last} by ${before.playerId}`); assert.equal(first.from, 0);
    }
  }
  assert.ok(nets > 8 && boards > 8 && steals > 0, `${nets} ${boards} ${steals}`);
});

test('a court that is only given the plays shown so far draws the same picture as one that has them all', () => {
  const [frames] = games, fives = frames[0], fresh = frames.map(frame => ({ ...frame, beat: undefined })), again = frames.map(frame => ({ ...frame, beat: undefined }));
  let boards = 0;
  for (let i = 0; i < 30; i++) {
    const whole = transition(fresh, i, i - 1, fives, 2), shown = transition(again.slice(0, i + 1), i, i - 1, fives, 2);
    assert.deepEqual(shown.scene, whole.scene); assert.deepEqual(shown.from, whole.from);
    if (i && !shown.cut) assert.deepEqual(shown.from.tokens, transition(again.slice(0, i), i - 1, i - 2, fives, 2).scene.tokens, 'a play starts from the picture the last one left');
    boards += !!frames[i].board;
  }
  assert.ok(boards > 3);
});

test('the ball is always held, dribbled, in the air to a team-mate or on its way as the match recorded', () => {
  for (const { from, scene: to, script, frame } of drawn) {
    const path = ballPath(from, to), { of } = scriptClock(script), name = `${frame.action.play.id} ${frame.action.kind}`;
    assert.deepEqual(path[0].at, from.ball); assert.equal(releaseAt(from, to), of(script.launch));
    assert.ok(path.every((step, i) => step.offset >= 0 && step.offset <= 1 && (!i || step.offset > path[i - 1].offset)), name);
    assert.ok(script.touches.every((touch, i) => touch.to > touch.from && (!i || touch.from >= script.touches[i - 1].to)), name);
    for (const [i, touch] of script.touches.entries()) if (i) {
      const pass = script.throws.find(row => row.to === touch.id && Math.abs(row.until - touch.from) < .06);
      assert.ok(pass && pass.by === script.touches[i - 1].id, `${name}: ${touch.id} got the ball from nobody`);
      const far = metres(scriptPoint(script, to.attack + pass.by, pass.from), scriptPoint(script, to.attack + pass.to, pass.until));
      assert.ok(far / (pass.until - pass.from) < 16, `${name}: a pass of ${far.toFixed(1)} m in ${(pass.until - pass.from).toFixed(2)} s`);
    }
    const end = path.at(-1);
    if (['make', 'miss', 'turnover'].includes(frame.action.kind)) assert.ok(metres(end.at, to.ball) < .05, `${name}: the ball ends ${metres(end.at, to.ball).toFixed(2)} m away`);
    for (const token of to.tokens) {
      const route = playerPath(token, from, to);
      assert.ok(metres(route[0].at, from.tokens.find(t => t.id === token.id && t.side === token.side).at) < .12 && metres(route.at(-1).at, token.at) < 1e-6, name);
    }
  }
});

test('nothing in the picture says whether a shot goes in, or who gets the rebound, before the ball reaches the ring', () => {
  for (const { id, option, spot, zone, against } of every.filter((_, i) => i % 5 === 0)) {
    const action = recorded(id, option, spot, zone, against && { defence: against[0] }), board = id => ({ side: guards.includes(id) ? 'away' : 'home', id });
    const views = [scene({ ...action, kind: 'make', points: 2 }), scene(action), scene(action, board('s')), scene(action, board('c'))].map(cut);
    const [{ script }] = views;
    for (const other of views.slice(1)) {
      assert.deepEqual([other.script.launch, other.script.arrival, other.script.seconds], [script.launch, script.arrival, script.seconds]);
      for (let s = 0; s < script.arrival - .1; s += .1) for (const key of script.paths.keys()) assert.equal(deedAt(script, key, s), deedAt(other.script, key, s), `${id} ${key} at ${s.toFixed(1)}`);
      for (let s = 0; s < script.arrival - .1; s += .1) for (const key of script.paths.keys()) assert.ok(metres(scriptPoint(script, key, s), scriptPoint(other.script, key, s)) < 1e-6, `${id} ${key} at ${s.toFixed(1)}`);
    }
  }
});

test('the picture shows what the match says the defence did', () => {
  let late = 0, close = 0, seen = 0;
  for (const { id, option, spot, zone, against } of every) {
    const way = courtPlans[id].options[option];
    if (!way.from || !['corner', 'above'].includes(zone)) continue;
    const gap = cover => { const action = recorded(id, option, spot, zone, against && { defence: against[0] }, { cover }), { script } = cut(scene(action)); return metres(scriptPoint(script, 'away' + action.defenderId, script.launch), scriptPoint(script, 'home' + action.playerId, script.launch)); };
    late += gap('late'); close += gap('in time'); seen++;
  }
  assert.ok(late / seen > close / seen + .15, `late ${(late / seen).toFixed(2)} m, in time ${(close / seen).toFixed(2)} m`);
  assert.ok(close / seen < 2.1, `${(close / seen).toFixed(2)} m`);
  // A block needs a blocker within reach.
  for (const { id, option, spot, zone, against } of every) if (zone === 'rim' || zone === 'paint') for (const by of [0, 2]) {
    const action = recorded(id, option, spot, zone, against && { defence: against[0] }), blocker = guards[(five.indexOf(action.playerId) + by) % 5];
    const { script } = cut(scene({ ...action, kind: 'block', side: 'away', playerId: blocker, secondaryId: action.playerId, defenderId: undefined }));
    assert.ok(metres(scriptPoint(script, 'away' + blocker, script.launch), scriptPoint(script, 'home' + action.playerId, script.launch)) < 1.9, `${id} ${option} ${spot}: blocked from too far away`);
  }
  // On a switch each of the two defenders finishes on the other's player.
  const { script } = cut(scene(recorded('highPickAndRoll', 0, 'midLeftElbow', 'mid', {}, { look: 'switch' }))), at = key => scriptPoint(script, key, script.launch);
  assert.ok(metres(at('awayq'), at('homea')) < metres(at('awayp'), at('homea')), 'the big took the ball handler');
});

test('the script says what every player is doing, from the first second to the last', () => {
  const seen = new Set();
  for (const { scene: to, script, frame } of drawn) {
    const name = `${frame.action.play.id} ${frame.action.kind}`, attack = to.attack;
    assert.equal(script.deeds.size, 10);
    for (const [key, rows] of script.deeds) {
      assert.equal(rows[0].from, 0, name); assert.equal(rows.at(-1).until, script.seconds, name);
      for (const [i, row] of rows.entries()) { assert.ok(deeds.includes(row.what) && row.until > row.from, name); if (i) assert.ok(Math.abs(row.from - rows[i - 1].until) < 1e-6 && row.what !== rows[i - 1].what, name); seen.add((key.startsWith(attack) ? 'attack ' : 'defence ') + row.what); }
    }
    for (const { id, from, to: until } of script.touches) if (until - from > .5) assert.ok(['ball', 'post', 'shoot', 'inbound', 'screen'].includes(deedAt(script, attack + id, (from + until) / 2)), `${name}: ${id} had the ball and was told to ${deedAt(script, attack + id, (from + until) / 2)}`);
    if (shot(frame.action)) assert.equal(deedAt(script, attack + script.touches.at(-1).id, script.launch), 'shoot', name);
    for (const { id, from, until } of script.screens) if (until < script.launch && until - from > .4) assert.equal(deedAt(script, attack + id, (from + until) / 2), 'screen', name);
  }
  for (const what of ['run', 'space', 'cut', 'screen', 'roll', 'ball', 'shoot', 'crash', 'back', 'inbound']) assert.ok(seen.has('attack ' + what), what);
  for (const what of ['run', 'onBall', 'deny', 'help', 'closeOut', 'zone', 'guard', 'boxOut']) assert.ok(seen.has('defence ' + what), what);
});

test('a break that comes to nothing is drawn from wherever the last play left everybody', () => {
  // Straight after a steal whoever brings the ball up may already be a long way down the floor.
  const lost = [['turnover', 'home', 'a'], ['steal', 'away', 'p'], ['foul', 'away', 'p']], plays = Object.keys(courtPlans).filter(id => !courtPlans[id].against && id !== 'putback');
  let drawn = 0;
  for (const id of plays) for (const kind of ['steal', 'make']) {
    const [option] = every.filter(row => row.id === id), mine = recorded(id, option.option, option.spot, option.zone), away = { ...mine.play, five: guards, guards: five };
    const before = scene(kind === 'make' ? { ...mine, kind, points: 2, side: 'away', playerId: guards[five.indexOf(mine.playerId)], assistId: undefined, defenderId: five[guards.indexOf(mine.defenderId)], play: away }
      : { kind, side: 'home', playerId: 'a', secondaryId: 'p', defence: 'Man-to-Man', play: { ...away, option: undefined } });
    for (const name of ['fastBreak', 'pressBreak']) for (let lead = 0; lead < 5; lead++) {
      const [end, side, who] = lost[drawn % 3], order = [...five.slice(lead), ...five.slice(0, lead)];
      const script = drawnScript(before, scene({ kind: end, side, playerId: who, ...(side === 'away' && { secondaryId: order[0] }), defence: 'Press', play: { id: name, five: order, guards, when: 'early' } }));
      assert.ok(script && script.seconds > 1 && script.seconds < 12 && script.launch < script.seconds, `${name} ${end} after ${id} ${kind}: ${script?.seconds}`);
      drawn++;
    }
  }
  assert.ok(drawn >= 200, `${drawn} breaks drawn`);
});

test('a play the court cannot draw, or an old recording, falls back to the routes it always had', () => {
  const action = recorded('highPickAndRoll', 0, 'rimLeft', 'rim'), { play, ...plain } = action, old = playScene({ ...base, action: plain }, 2);
  for (const broken of [{ ...play, option: 40 }, { ...play, five: [...'abcdz'] }, { ...play, guards: ['p'] }, { ...play, id: 'fourCorners' }]) {
    const to = playScene({ ...base, action: { ...action, play: broken } }, 2);
    assert.deepEqual([to.tokens, to.ball], [old.tokens, old.ball]); assert.equal(drawnScript(setupScene(to), to), undefined);
  }
  assert.equal(drawnScript(tipScene(base), tipScene(base)), undefined);
  const seconds = naturalClock(setupScene(old), old).seconds, longer = naturalClock(setupScene(old), { ...old, seconds: 14 });
  assert.ok(seconds < 6); assert.ok(Math.abs(longer.seconds - 14) < .05, `${longer.seconds}`);
});

test('in three dimensions recorded plays join up, nobody skates or spins, and the ball is in a hand whenever it is held', () => {
  let held = 0, stretched = 0, planted = 0;
  for (const frames of games) {
    let last;
    for (let i = 0; i < 16; i++) {
      const { from, scene: to, cut: jumped } = transition(frames, i, i - 1, frames[0], 2), plan = planStage(from, to, new Map(), jumped ? undefined : last), { seconds, of } = plan.clock, steps = Math.round(seconds * 100), dt = seconds / steps, name = `${frames[i].action.play?.id ?? ''} ${frames[i].action.kind}`;
      let was = stageAt(plan, 0), taken = 0;
      if (last && !jumped) for (const actor of was.actors) { const before = last.actors.find(a => a.id === actor.id && a.side === actor.side); if (before) assert.ok(Math.hypot(before.x - actor.x, before.z - actor.z) < .12, `${name}: ${actor.id} jumped`); }
      for (let k = 1; k <= steps; k++) {
        const now = stageAt(plan, of(k * dt)), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        assert.ok(far(now.ball, was.ball) / dt < 24.5, `${name}: the ball moved at ${(far(now.ball, was.ball) / dt).toFixed(1)} m/s after ${(k * dt).toFixed(2)} s`);
        if (now.held !== was.held) taken = k * dt;
        // Hands take a moment to close on a ball that has just arrived.
        if (now.held && k * dt > Math.max(.3, taken + .1)) {
          held++;
          const { reach } = now.actors.find(a => a.side + a.id === now.held), hand = Math.min(...[reach.left, reach.right].filter(Boolean).map(point => far(point, now.ball)));
          assert.ok(hand < .32 || now.ball[1] < .85, `${name}: the ball was ${hand.toFixed(2)} m from the hand after ${(k * dt).toFixed(2)} s`);
        }
        for (const [n, actor] of now.actors.entries()) {
          const before = was.actors[n], turn = Math.abs(Math.atan2(Math.sin(actor.heading - before.heading), Math.cos(actor.heading - before.heading))) / dt;
          assert.ok(turn < 8.5, `${name}: ${actor.id} spun`);
          assert.ok(Math.hypot(actor.x - before.x, actor.z - before.z) / dt < 9.8, `${name}: ${actor.id} ran at ${(Math.hypot(actor.x - before.x, actor.z - before.z) / dt).toFixed(1)} m/s after ${(k * dt).toFixed(2)} of ${seconds.toFixed(2)} s`);
          for (const side of ['left', 'right']) if (actor.feet[side].load === 1) {
            const foot = actor.feet[side], prior = before.feet[side], leg = actor.stature * .5;
            planted++;
            if (Math.hypot(foot.x - actor.x, foot.z - actor.z) - leg * .14 * Math.max(0, foot.pitch) > leg * .87) stretched++;
            if (prior.load === 1 && prior.up === 0 && foot.up === 0) { const slid = Math.hypot(foot.x - prior.x, foot.z - prior.z); assert.ok(slid < 1e-9 || slid > .02, `${name}: ${actor.id} slid`); }
          }
        }
        was = now;
      }
      for (const t of to.tokens) { const actor = was.actors.find(a => a.id === t.id && a.side === t.side), [x, , z] = toFloor(t.at); assert.ok(Math.hypot(actor.x - x, actor.z - z) < .001, `${name}: ${t.id} ended elsewhere`); }
      last = { ball: was.ball, actors: was.actors };
    }
  }
  assert.ok(held > 20000); assert.ok(stretched / planted < .0002, `${stretched} of ${planted} planted feet were out of reach`);
});

test('the ball only changes hands with a pass, even when a second chance restarts from a throw-in', () => {
  const handed = (script, name) => script.touches.forEach((touch, i) => {
    const next = script.touches[i + 1];
    if (next && next.id !== touch.id) assert.ok(script.throws.some(t => t.by === touch.id && t.to === next.id && t.from >= touch.to - .1 && t.until <= next.from + .1), `${name}: ${touch.id} to ${next.id}`);
  });
  for (const { frame, script } of drawn) handed(script, `${frame.action.play.id} ${frame.index}`);
  // The second try is fouled before the shot, so the same trip carries on from the side.
  const put = recorded('putback', 0, 'rimCentre', 'rim', { kind: 'make', points: 2 }, { when: 'again' });
  const foul = { side: 'away', kind: 'foul', playerId: guards[0], secondaryId: put.playerId, play: { id: 'putback', five, guards, when: 'again' } };
  for (const seconds of [7, 9, 12]) {
    const frames = [{ ...base, action: foul, beat: { from: 60, to: 57, whistle: 0 } }, { ...base, index: 1, homeScore: 2, action: put, beat: { from: 57, to: 57 - seconds, whistle: 0 } }];
    const { from, scene: to } = transition(frames, 1, 0, frames[0], 2), script = drawnScript(from, to);
    assert.notEqual(script.touches[0].id, put.playerId);
    assert.equal(script.touches.at(-1).id, put.playerId);
    handed(script, `after a throw-in, ${seconds} s`);
  }
});

test('a trip to the line ends in the net only when the last throw goes in', () => {
  const line = made => scene({ side: 'home', kind: 'freeThrows', playerId: 'a', attempts: made.length, points: made.filter(Boolean).length, made });
  for (const made of [[true], [false, true], [true, true]]) assert.deepEqual(line(made).ball, orient(rim, true));
  for (const made of [[false], [true, false], [true, true, false]]) assert.notDeepEqual(line(made).ball, orient(rim, true), made.join());
});
