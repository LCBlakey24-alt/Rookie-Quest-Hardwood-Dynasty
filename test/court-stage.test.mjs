import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType:'custom',
  optimizeDeps:{ noDiscovery:true, include:[] }, server:{ middlewareMode:true, watch:null, ws:false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { playScene, setupScene, tipScene, atLine, lineLayout, throwsLand, ballPath, serveSpot } = await load('courtMotion');
const { courtSpots } = await load('courtSkills');
const { naturalClock } = await load('courtClock');
const { techniques } = await load('courtMoves');
const { planStage, stageAt, served, toFloor, averageBuild, bounce, rimHeight, ballRadius } = await load('courtStage');

const base = { period:0, homeScore:3, awayScore:0, index:2, home:['a','b','c','d','e'], away:['p','q','r','s','t'] };
const shot = { side:'home', kind:'make', playerId:'b', points:3, handlerId:'a', defenderId:'t', assistId:'a', zone:'above', spot:'threeLeftWing' };
const builds = new Map([...'abcde'].map(id => ['home' + id, { stature: 1.98, reach: 2.51, jump: .74 }]).concat([...'pqrst'].map(id => ['away' + id, { stature: 2.02, reach: 2.57, jump: .8 }])));
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const finishes = ['standingDunk','drivingDunk','contactDunk','standingLayup','drivingLayup','contactLayup', undefined];
const actions = [
  ...courtSpots.flatMap(({ id, zone }) => ['make','miss','block'].filter(kind => kind !== 'block' || zone === 'rim' || zone === 'paint').map(kind =>
    kind === 'block' ? { kind, side:'away', playerId:'t', secondaryId:'b', handlerId:'a', zone, spot:id }
      : { ...shot, kind, zone, spot:id, points: kind === 'make' ? 2 : undefined })),
  ...finishes.flatMap(finish => ['make','miss'].map(kind => ({ ...shot, kind, zone:'rim', spot:'rimLeft', finish, points: kind === 'make' ? 2 : undefined }))),
  { ...shot, handlerId:'b', assistId:undefined },
  { kind:'steal', side:'away', playerId:'p', secondaryId:'a' }, { kind:'turnover', side:'home', playerId:'a' },
  { kind:'foul', side:'away', playerId:'p', secondaryId:'a' }, { kind:'freeThrows', side:'home', playerId:'b', attempts:2, points:2 },
  { kind:'freeThrows', side:'home', playerId:'b', attempts:2, points:0 }, { kind:'rebound', side:'away', playerId:'r', offensive:false },
  { kind:'rebound', side:'home', playerId:'c', offensive:true }, { kind:'substitution', side:'home', playerId:'a', secondaryId:'c' },
].map(action => JSON.parse(JSON.stringify(action)));
const plays = actions.flatMap(action => [0, 3].map(period => {
  const scene = playScene({ ...base, period, action }, 2);
  return { name: [action.kind, action.spot, action.finish, period].join(' '), action, scene, from: setupScene(scene), plan: planStage(setupScene(scene), scene, builds) };
}));

/** The ball changes hands and all ten run to the other basket. */
const breaks = actions.slice(0, 24).filter(action => ['make', 'miss'].includes(action.kind)).map((action, i) => {
  const from = playScene({ ...base, action: { ...shot, side:'away', playerId:'q', handlerId:'p', assistId:'p', defenderId:'a', spot:courtSpots[i % courtSpots.length].id, zone:courtSpots[i % courtSpots.length].zone } }, 2);
  return { name: `break to ${action.spot} ${action.kind}`, from, scene: playScene({ ...base, action }, 2) };
});

test('all ten players start and finish exactly where the recorded play puts them, and stay in the hall throughout', () => {
  for (const { name, scene, from, plan } of plays) {
    assert.equal(plan.tracks.length, 10, name);
    for (const [moment, source] of [[0, from], [1, scene]]) for (const actor of stageAt(plan, moment).actors) {
      const [x, , z] = toFloor(source.tokens.find(t => t.id === actor.id && t.side === actor.side).at);
      assert.ok(Math.hypot(actor.x - x, actor.z - z) < .001, `${name}: ${actor.id} at ${moment}`);
    }
    for (let i = 0; i <= 60; i++) {
      const stage = stageAt(plan, Math.min(1, i / 40), Math.max(0, i - 40) * .1);
      const numbers = [stage.spin, stage.net, ...stage.ball, ...stage.actors.flatMap(a => [a.x, a.z, a.lift, a.heading, a.speed, a.travel, a.crouch, a.lean, a.tilt, a.snap, ...Object.values(a.feet.left), ...Object.values(a.feet.right),
        a.stature, a.reach.weight, ...a.look, ...a.reach.left ?? [], ...a.reach.right ?? []])];
      assert.ok(numbers.every(Number.isFinite), name);
      assert.ok(stage.ball[1] >= ballRadius - .001 && stage.ball[1] < 9, `${name}: ball height ${stage.ball[1]}`);
      assert.ok(Math.abs(stage.ball[0]) < 15.6 && Math.abs(stage.ball[2]) < 8.6, `${name}: ball out of the hall`);
      for (const a of stage.actors) assert.ok(Math.abs(a.x) < 14.6 && Math.abs(a.z) < 8 && a.lift >= 0 && a.lift < 1.1, `${name}: ${a.id}`);
    }
  }
});

test('nothing jumps: the ball, every player and every foot move smoothly from the first moment to the last', () => {
  for (const { name, plan } of plays) {
    const { seconds, of } = plan.clock, steps = Math.round(seconds * 200), dt = seconds / steps;
    let last = stageAt(plan, 0);
    for (let i = 1; i <= steps; i++) {
      const next = stageAt(plan, of(i * dt));
      assert.ok(near(next.ball, last.ball) / dt < 24, `${name}: ball at ${i * dt}s moved ${(near(next.ball, last.ball) / dt).toFixed(1)} m/s`);
      next.actors.forEach((actor, n) => {
        const was = last.actors[n], turn = Math.abs(Math.atan2(Math.sin(actor.heading - was.heading), Math.cos(actor.heading - was.heading)));
        assert.ok(turn / dt < 8.5, `${name}: ${actor.id} spun`);
        assert.ok(Math.hypot(actor.x - was.x, actor.z - was.z) / dt < 9.5, `${name}: ${actor.id} ran ${(Math.hypot(actor.x - was.x, actor.z - was.z) / dt).toFixed(1)} m/s`);
        for (const side of ['left', 'right']) {
          const [a, b] = [actor.feet[side], was.feet[side]], moved = Math.hypot(a.x - b.x, a.up - b.up, a.z - b.z) / dt;
          assert.ok(moved < 21, `${name}: ${actor.id}'s ${side} foot at ${(i * dt).toFixed(2)}s moved ${moved.toFixed(1)} m/s`);
        }
      });
      last = next;
    }
  }
});

test('nobody skates: a foot on the floor stays where it is, under its player, and both leave the floor only in a run or a jump', () => {
  let steps = 0;
  for (const { name, from, scene } of [...plays, ...breaks]) {
    const plan = planStage(from, scene, builds), { seconds, of } = plan.clock, count = Math.round(seconds * 60);
    let last;
    for (let i = 0; i <= count; i++) {
      const next = stageAt(plan, of(i / 60)).actors;
      next.forEach((actor, n) => {
        const feet = [actor.feet.left, actor.feet.right], leg = actor.stature * .5;
        for (const [k, foot] of feet.entries()) {
          assert.ok(foot.up >= 0, `${name}: ${actor.id} through the floor`);
          if (foot.load < 1) continue;
          assert.equal(foot.up, 0, `${name}: ${actor.id} carried by a foot in the air`);
          // A rising heel brings the ankle up and towards the body, so the leg reaches that much further.
          const far = Math.hypot(foot.x - actor.x, foot.z - actor.z) - leg * .14 * Math.max(0, foot.pitch);
          assert.ok(far < leg * .87, `${name}: ${actor.id}'s leg would have to reach ${far.toFixed(2)} m to a foot at ${(i / 60).toFixed(2)}s, ${actor.speed.toFixed(1)} m/s`);
          const was = last && [last[n].feet.left, last[n].feet.right][k];
          if (was?.load === 1 && was.up === 0) { if (was.x === foot.x && was.z === foot.z && was.yaw === foot.yaw) continue; assert.ok(Math.hypot(was.x - foot.x, was.z - foot.z) > .02, `${name}: ${actor.id} slid`); }
          steps++;
        }
        if (feet.every(foot => foot.up > .02)) assert.ok(actor.lift > 0 || actor.speed > 1.8 || plan.tracks[n].air, `${name}: ${actor.id} floats at ${(i / 60).toFixed(2)}s, ${actor.speed.toFixed(1)} m/s`);
      });
      last = next;
    }
  }
  assert.ok(steps > 2000);
});

test('a change of ends takes as long as real legs need, and the clock for it runs evenly forwards', () => {
  for (const { name, from, scene } of breaks) {
    const plan = planStage(from, scene, builds), { seconds, at, of, easing } = naturalClock(from, scene);
    assert.ok(seconds > 4.2 && seconds < 8.5, `${name}: ${seconds}`);
    assert.equal(plan.clock, naturalClock(from, scene));
    assert.deepEqual([at(0), at(1), of(0), of(seconds)], [0, seconds, 0, 1]);
    for (let i = 1; i <= 100; i++) {
      assert.ok(at(i / 100) > at((i - 1) / 100), name);
      assert.ok(Math.abs(of(at(i / 100)) - i / 100) < 1e-9, name);
    }
    const stops = easing.slice(7, -1).split(', ').map(Number);
    assert.ok(easing.startsWith('linear(0, ') && stops.at(-1) === 1 && stops.every((stop, i) => !i || stop > stops[i - 1]));
    let top = 0;
    for (const track of plan.tracks) for (const speed of track.speed) top = Math.max(top, speed);
    assert.ok(top > 4.5 && top < 8.8, `${name}: ${top.toFixed(1)} m/s`);
  }
  for (const { plan, name, action } of plays) {
    if (action.kind !== 'freeThrows') { assert.ok(plan.clock.seconds > 1 && plan.clock.seconds < 6, `${name}: ${plan.clock.seconds}`); continue; }
    // A trip to the line is a walk to it and a turn for every throw.
    const turns = atLine.turn * (action.attempts - 1) + atLine.last;
    assert.ok(plan.clock.seconds >= atLine.walk + turns - 1e-9 && plan.clock.seconds <= 5.5 + turns, `${name}: ${plan.clock.seconds}`);
  }
});

test('every throw of a trip to the line is taken, each with its own result, and the referee bounces the ball back between them', () => {
  const orders = [[true], [false], [true, false], [false, true], [false, false], [true, true, false], [false, true, true], [true, false, true]];
  for (const made of orders) for (const period of [0, 3]) {
    const action = { kind: 'freeThrows', side: 'home', playerId: 'b', attempts: made.length, points: made.filter(Boolean).length, made };
    const scene = playScene({ ...base, period, action }, 2), from = setupScene(scene), plan = planStage(from, scene, builds), name = `${made.join(' ')} in period ${period}`;
    const { clock, when, hoop } = plan, { starts, launches } = lineLayout(made.length), lands = throwsLand(action), last = made.at(-1), ring = [hoop[0], rimHeight, hoop[2]];
    assert.ok(Math.abs(clock.seconds - (atLine.walk + atLine.turn * (made.length - 1) + atLine.last)) < 1e-9, name);
    // The last throw is the one the play ends on.
    assert.deepEqual([plan.scored, plan.missed], [last, !last], name);
    assert.ok(Math.abs(when.launch - clock.at(launches.at(-1))) < 1e-9 && when.arrival > when.launch + .7 && when.arrival < when.launch + 1.1, name);
    assert.equal(lands.length, made.length - 1);
    const at = s => stageAt(plan, clock.of(s)), shooter = stage => stage.actors.find(actor => actor.side === 'home' && actor.id === 'b');
    const spot = shooter(at(clock.at(starts[0])));
    made.forEach((good, k) => {
      const start = clock.at(starts[k]), launch = clock.at(launches[k]), land = k < lands.length ? clock.at(lands[k]) : when.arrival;
      // Everybody is in their place before the first routine, and nobody leaves it until the last ball is up.
      for (const moment of [start, launch]) for (const actor of at(moment).actors) {
        const [x, , z] = toFloor(scene.tokens.find(token => token.id === actor.id && token.side === actor.side).at);
        assert.ok(Math.hypot(actor.x - x, actor.z - z) < .05 && actor.speed < .3, `${name}: ${actor.id} is standing for throw ${k + 1}`);
      }
      // In the shooter's hands for the routine, and never through the ring before it has been thrown.
      assert.equal(at(launch - .3).held, 'homeb', name);
      assert.equal(at(launch + .15).held, undefined, name);
      let top = 0, near = Infinity, low = Infinity;
      for (let s = launch; s <= land + .25; s += 1 / 120) {
        const { ball } = at(s);
        top = Math.max(top, ball[1]);
        if (s > land - .1) { near = Math.min(near, Math.hypot(ball[0] - ring[0], ball[2] - ring[2])); low = Math.min(low, ball[1]); }
      }
      assert.ok(top > rimHeight + .5 && top < 5.2, `${name}: throw ${k + 1} peaks at ${top}`);
      // A make drops through the ring. A miss comes off the iron and is never seen below it inside the ring.
      if (good) assert.ok(near < .12 && low < rimHeight, `${name}: throw ${k + 1} goes in (${near.toFixed(2)})`);
      const shake = Math.max(...[.1, .16, .22, .3].map(after => Math.abs(at(land + after).net)));
      assert.ok(good ? shake > .3 : shake < .3, `${name}: net after throw ${k + 1} moved ${shake}`);
    });
    // Between two throws the ball is in the referee's hands under the board, and then back in the shooter's.
    const windows = served(plan), [sx, , sz] = toFloor(serveSpot(!!scene.right));
    assert.equal(windows.length, made.length - 1);
    windows.forEach(({ from: took, to: gave }, k) => {
      assert.ok(took > clock.at(lands[k]) && gave > took && gave < clock.at(starts[k + 1]), name);
      for (const s of [took + .01, (took + gave) / 2, gave - .01]) {
        const { ball, held } = at(s);
        assert.ok(Math.hypot(ball[0] - sx, ball[2] - sz) < .01 && ball[1] > 1 && ball[1] < 1.5 && !held, `${name}: served from ${ball}`);
      }
      const back = at(clock.at(starts[k + 1]) - .05);
      assert.equal(back.held, 'homeb', name);
      assert.ok(Math.hypot(back.ball[0] - spot.x, back.ball[2] - spot.z) < .6, name);
    });
    // The ball never jumps, and stays in play all the way through.
    let before = at(0).ball;
    for (let s = 1 / 60; s <= clock.seconds; s += 1 / 60) {
      const { ball } = at(s), speed = near(ball, before) * 60;
      assert.ok(speed < 16, `${name}: the ball moves ${speed.toFixed(1)} m/s at ${s.toFixed(2)}`);
      assert.ok(ball[1] >= ballRadius - .001, name);
      before = ball;
    }
    // The flat court draws the same throws at the same moments.
    const path = ballPath(from, scene), shots = path.filter((step, i) => step.phase === 'shot' && path[i + 1]?.phase !== 'shot');
    assert.equal(shots.length, made.length, name);
    assert.ok(path.every((step, i) => !i || step.offset >= path[i - 1].offset) && path.at(-1).offset <= 1, name);
    shots.slice(0, -1).forEach((step, k) => assert.ok(Math.abs(step.offset - lands[k]) < 1e-9, name));
  }
});

test('a jump is as long as gravity makes it, off both feet for a shot and off one for a lay-up', () => {
  for (const { name, plan } of plays) for (const track of plan.tracks) {
    if (!track.air) continue;
    const { up, down, single, foot = 0 } = track.air, free = down - up - (track.hang ? track.hang.until - track.apex : 0);
    assert.ok(free > .4 && free < .85 && up > .1, `${name}: ${down - up}`);
    if (track.role === 'shooter') assert.equal(single, techniques[plan.shot.style].feet === 1, name);
    const feet = s => stageAt(plan, plan.clock.of(s)).actors[plan.tracks.indexOf(track)].feet;
    const before = feet(up - .03), above = feet((up + down) / 2);
    const [last, other] = foot ? [before.right, before.left] : [before.left, before.right];
    assert.ok(last.up === 0 && (single || other.up === 0), `${name}: ${track.id} was not ready to jump`);
    if (single) assert.ok(other.up > .05, `${name}: ${track.id} left the floor from both feet`);
    assert.ok(above.left.up > .2 && above.right.up > .2, name);
  }
});

test('a held ball is in the hands of the player holding it', () => {
  let held = 0;
  for (const { name, plan } of plays) for (let i = 0; i <= 120; i++) {
    const stage = stageAt(plan, i / 120);
    if (!stage.held) continue;
    const { reach } = stage.actors.find(a => a.side + a.id === stage.held);
    const hand = Math.min(...[reach.left, reach.right].filter(Boolean).map(point => near(point, stage.ball)));
    // On a dribble the hand waits at the top of the bounce.
    const above = Math.min(...[reach.left, reach.right].filter(Boolean).map(point => Math.hypot(point[0] - stage.ball[0], point[2] - stage.ball[2])));
    assert.ok(reach.weight > .75 && (hand < .3 || above < .12), `${name} at ${i / 120}: ${hand}`);
    held++;
  }
  assert.ok(held > 1000);
});

test('a shot that will drop and one that will not look the same until the ball is on its way', () => {
  for (const { id, zone } of courtSpots) for (const finish of zone === 'rim' ? finishes : [undefined]) {
    const [make, miss] = ['make','miss'].map(kind => {
      const scene = playScene({ ...base, action:{ ...shot, kind, zone, spot:id, finish, points: kind === 'make' ? 2 : undefined } }, 2);
      return planStage(setupScene(scene), scene, builds);
    });
    assert.equal(make.cues.launch, miss.cues.launch);
    assert.equal(make.cues.arrival, miss.cues.arrival);
    for (let i = 0; i < 100; i++) {
      const t = i / 100 * make.cues.arrival, a = stageAt(make, t), b = stageAt(miss, t);
      assert.ok(near(a.ball, b.ball) < (t < make.cues.launch ? .0001 : .24), `${id} ${finish} at ${t}`);
      assert.equal(a.net, 0);
      assert.equal(b.net, 0);
      if (t < make.cues.launch) for (const [n, actor] of a.actors.entries()) {
        assert.deepEqual([actor.reach, actor.crouch, actor.lift, actor.feet], [b.actors[n].reach, b.actors[n].crouch, b.actors[n].lift, b.actors[n].feet]);
      }
    }
  }
});

test('a recorded dunk puts the ball over the ring by hand; a lay-up and a jumper let it fly', () => {
  for (const { name, action, plan } of plays) {
    if (action.kind !== 'make') continue;
    const { launch, arrival } = plan.cues;
    const top = stageAt(plan, launch - .0001), shooter = top.actors.find(a => a.id === action.playerId);
    const flat = Math.hypot(top.ball[0] - plan.hoop[0], top.ball[2] - plan.hoop[2]);
    assert.equal(plan.finish, action.zone !== 'rim' ? undefined : action.finish?.endsWith('Dunk') ? 'dunk' : 'layup', name);
    assert.ok(shooter.lift > .3, name);
    if (plan.finish === 'dunk') {
      assert.ok(top.ball[1] > rimHeight && flat < .1, name);
      assert.ok(shooter.lift + builds.get('homeb').reach > rimHeight + .1, name);
    } else assert.ok(flat > .45 && stageAt(plan, (launch + arrival) / 2).ball[1] > rimHeight, name);
    // It is through the net on time, and on the floor soon afterwards.
    assert.ok(near(stageAt(plan, arrival).ball, plan.hoop) < .1, name);
    assert.ok(stageAt(plan, 1, 3).ball[1] < 1.2, name);
    assert.ok(arrival <= .96, name);
  }
});

test('a dunker makes room, and a guard is never standing inside the shooter', () => {
  for (const { name, plan } of plays) {
    if (!plan.finish) continue;
    const target = plan.tracks.findIndex(track => track.role === 'shooter');
    const { actors } = stageAt(plan, plan.cues.launch);
    actors.forEach((actor, n) => n === target || assert.ok(Math.hypot(actor.x - actors[target].x, actor.z - actors[target].z) > .55, `${name}: ${actor.id}`));
  }
});

test('the opening tip and a handover between plays keep the ball and faces where they were', () => {
  const tip = planStage(tipScene(base), tipScene(base), builds);
  assert.equal(stageAt(tip, 1).ball[1], 1.45);
  const [first, second] = plays, end = stageAt(first.plan, 1, .8);
  const next = planStage(first.scene, second.scene, builds, end);
  const start = stageAt(next, 0);
  assert.ok(near(start.ball, end.ball) < .001);
  start.actors.forEach(actor => {
    const was = end.actors.find(a => a.id === actor.id);
    assert.ok(Math.abs(actor.heading - was.heading) < .25);
    for (const part of ['crouch', 'lean', 'tilt']) assert.ok(Math.abs(actor[part] - was[part]) < 1e-9, part);
    assert.ok(near(actor.look, was.look) < 1e-9);
    for (const side of ['left', 'right']) assert.ok(Math.hypot(actor.feet[side].x - was.feet[side].x, actor.feet[side].z - was.feet[side].z) < .001, `${actor.id} stepped between plays`);
  });
});

test('longer arms release the ball higher and stronger legs jump higher, but no body changes when anything happens', () => {
  const play = plays.find(({ action }) => action.kind === 'make' && action.zone === 'above'), of = build => planStage(play.from, play.scene, new Map([['homeb', build]]));
  const [plain, long, spring] = [averageBuild, { ...averageBuild, reach: averageBuild.reach + .12 }, { ...averageBuild, jump: averageBuild.jump + .2 }].map(of);
  const release = plan => stageAt(plan, plan.cues.launch - .0001).ball[1];
  assert.ok(release(long) > release(plain) + .08 && release(spring) > release(plain) + .02);
  for (const plan of [long, spring]) {
    assert.deepEqual(plan.cues, plain.cues);
    assert.deepEqual(stageAt(plan, 1, 2).ball, stageAt(plain, 1, 2).ball);
  }
});

test('a dropped ball comes to rest', () => {
  assert.equal(bounce(3, 0, 60), ballRadius);
  for (let i = 0; i < 400; i++) assert.ok(bounce(3, 1, i * .02) >= ballRadius);
});

test('between plays people wait in their own way, without a step, a jerk or an impossible reach', () => {
  const poses = new Set();
  for (const { name, plan, action } of plays.filter(({ action }) => ['foul', 'turnover', 'make', 'miss'].includes(action.kind))) {
    const moments = Array.from({ length: 101 }, (_, i) => stageAt(plan, 1, i * .05)), first = moments[0];
    for (const [i, stage] of moments.entries()) for (const [n, actor] of stage.actors.entries()) {
      const was = moments[Math.max(0, i - 1)].actors[n];
      assert.ok(Math.hypot(actor.x - first.actors[n].x, actor.z - first.actors[n].z) < 1e-9, `${name}: ${actor.id} walked off`);
      assert.ok(Math.abs(actor.lean - was.lean) < .12 && Math.abs(actor.crouch - was.crouch) < .12, `${name}: ${actor.id} jerked at ${i * .05}`);
      if (i > 12 && actor.reach.weight > .9) for (const hand of ['left', 'right']) {
        const [x, y, z] = actor.reach[hand];
        assert.ok(Math.hypot(x - actor.x, y - actor.stature * .8, z - actor.z) < actor.stature * .62, `${name}: ${actor.id}'s ${hand} hand is out of reach`);
      }
    }
    if (action.kind === 'foul') for (const { reach, lean } of moments[70].actors) poses.add([reach.weight.toFixed(1), (reach.left?.[1] ?? 0).toFixed(1), lean.toFixed(1)].join());
  }
  assert.ok(poses.size >= 4, `only ${poses.size} different postures at a foul`);
});
