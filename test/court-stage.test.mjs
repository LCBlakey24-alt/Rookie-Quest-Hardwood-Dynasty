import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType:'custom',
  optimizeDeps:{ noDiscovery:true, include:[] }, server:{ middlewareMode:true, watch:null, ws:false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { playScene, setupScene, tipScene } = await load('courtMotion');
const { courtSpots } = await load('courtSkills');
const { planStage, stageAt, toFloor, averageBuild, bounce, rimHeight, ballRadius } = await load('courtStage');

const base = { period:0, homeScore:3, awayScore:0, index:2, home:['a','b','c','d','e'], away:['p','q','r','s','t'] };
const shot = { side:'home', kind:'make', playerId:'b', points:3, handlerId:'a', defenderId:'t', assistId:'a', zone:'above', spot:'threeLeftWing' };
const builds = new Map([...'abcde'].map(id => ['home' + id, { stature: 1.98, reach: 2.51, jump: .74 }]).concat([...'pqrst'].map(id => ['away' + id, { stature: 2.02, reach: 2.57, jump: .8 }])));
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const seconds = 2.1;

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

test('all ten players start and finish exactly where the recorded play puts them, and stay in the hall throughout', () => {
  for (const { name, scene, from, plan } of plays) {
    assert.equal(plan.tracks.length, 10, name);
    for (const [moment, source] of [[0, from], [1, scene]]) for (const actor of stageAt(plan, moment, seconds).actors) {
      const [x, , z] = toFloor(source.tokens.find(t => t.id === actor.id && t.side === actor.side).at);
      assert.ok(Math.hypot(actor.x - x, actor.z - z) < .001, `${name}: ${actor.id} at ${moment}`);
    }
    for (let i = 0; i <= 60; i++) {
      const stage = stageAt(plan, Math.min(1, i / 40), seconds, Math.max(0, i - 40) * .1);
      const numbers = [stage.spin, stage.net, ...stage.ball, ...stage.actors.flatMap(a => [a.x, a.z, a.lift, a.heading, a.speed, a.travel, a.gait, a.crouch, a.lean, a.drive,
        a.stature, a.reach.weight, ...a.look, ...a.reach.left ?? [], ...a.reach.right ?? []])];
      assert.ok(numbers.every(Number.isFinite), name);
      assert.ok(stage.ball[1] >= ballRadius - .001 && stage.ball[1] < 9, `${name}: ball height ${stage.ball[1]}`);
      assert.ok(Math.abs(stage.ball[0]) < 15.6 && Math.abs(stage.ball[2]) < 8.6, `${name}: ball out of the hall`);
      for (const a of stage.actors) assert.ok(Math.abs(a.x) < 14.6 && Math.abs(a.z) < 8 && a.lift >= 0 && a.lift < 1.1, `${name}: ${a.id}`);
    }
  }
});

test('nothing jumps: the ball and every player move smoothly from the first moment to the last', () => {
  for (const { name, plan } of plays) {
    let last = stageAt(plan, 0, seconds);
    for (let i = 1; i <= 480; i++) {
      const next = stageAt(plan, i / 480, seconds), dt = seconds / 480;
      assert.ok(near(next.ball, last.ball) / dt < 34, `${name}: ball at ${i / 480} moved ${(near(next.ball, last.ball) / dt).toFixed(1)} m/s`);
      next.actors.forEach((actor, n) => {
        const turn = Math.abs(Math.atan2(Math.sin(actor.heading - last.actors[n].heading), Math.cos(actor.heading - last.actors[n].heading)));
        assert.ok(turn / dt < 10.5, `${name}: ${actor.id} spun`);
      });
      last = next;
    }
  }
});

test('a held ball is in the hands of the player holding it', () => {
  let held = 0;
  for (const { name, plan } of plays) for (let i = 0; i <= 120; i++) {
    const stage = stageAt(plan, i / 120, seconds);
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
      const t = i / 100 * make.cues.arrival, a = stageAt(make, t, seconds), b = stageAt(miss, t, seconds);
      assert.ok(near(a.ball, b.ball) < (t < make.cues.launch ? .0001 : .24), `${id} ${finish} at ${t}`);
      assert.equal(a.net, 0);
      assert.equal(b.net, 0);
      if (t < make.cues.launch) for (const [n, actor] of a.actors.entries()) {
        assert.deepEqual([actor.reach, actor.crouch, actor.lift, actor.drive], [b.actors[n].reach, b.actors[n].crouch, b.actors[n].lift, b.actors[n].drive]);
      }
    }
  }
});

test('a recorded dunk puts the ball over the ring by hand; a lay-up and a jumper let it fly', () => {
  for (const { name, action, plan } of plays) {
    if (action.kind !== 'make') continue;
    const { launch, arrival } = plan.cues;
    const top = stageAt(plan, launch - .0001, seconds), shooter = top.actors.find(a => a.id === action.playerId);
    const flat = Math.hypot(top.ball[0] - plan.hoop[0], top.ball[2] - plan.hoop[2]);
    assert.equal(plan.finish, action.zone !== 'rim' ? undefined : action.finish?.endsWith('Dunk') ? 'dunk' : 'layup', name);
    assert.ok(shooter.lift > .3, name);
    if (plan.finish === 'dunk') {
      assert.ok(top.ball[1] > rimHeight && flat < .1, name);
      assert.ok(shooter.lift + builds.get('homeb').reach > rimHeight + .1, name);
    } else assert.ok(flat > .45 && stageAt(plan, (launch + arrival) / 2, seconds).ball[1] > rimHeight, name);
    // It is through the net on time, and on the floor soon afterwards.
    assert.ok(near(stageAt(plan, arrival, seconds).ball, plan.hoop) < .1, name);
    assert.ok(stageAt(plan, 1, seconds, 3).ball[1] < 1.2, name);
    assert.ok(arrival <= .96, name);
  }
});

test('a dunker makes room, and a guard is never standing inside the shooter', () => {
  for (const { name, plan } of plays) {
    if (!plan.finish) continue;
    const target = plan.tracks.findIndex(track => track.role === 'shooter');
    const { actors } = stageAt(plan, plan.cues.launch, seconds);
    actors.forEach((actor, n) => n === target || assert.ok(Math.hypot(actor.x - actors[target].x, actor.z - actors[target].z) > .55, `${name}: ${actor.id}`));
  }
});

test('the opening tip and a handover between plays keep the ball and faces where they were', () => {
  const tip = planStage(tipScene(base), tipScene(base), builds);
  assert.equal(stageAt(tip, 1).ball[1], 1.45);
  const [first, second] = plays, end = stageAt(first.plan, 1, seconds, .8);
  const next = planStage(first.scene, second.scene, builds, { ball:end.ball, headings:new Map(end.actors.map(a => [a.side + a.id, a.heading])) });
  const start = stageAt(next, 0, seconds);
  assert.ok(near(start.ball, end.ball) < .001);
  start.actors.forEach(actor => assert.ok(Math.abs(actor.heading - end.actors.find(a => a.id === actor.id).heading) < .25));
});

test('longer arms release the ball higher and stronger legs jump higher, but no body changes when anything happens', () => {
  const play = plays.find(({ action }) => action.kind === 'make' && action.zone === 'above'), of = build => planStage(play.from, play.scene, new Map([['homeb', build]]));
  const [plain, long, spring] = [averageBuild, { ...averageBuild, reach: averageBuild.reach + .12 }, { ...averageBuild, jump: averageBuild.jump + .2 }].map(of);
  const release = plan => stageAt(plan, plan.cues.launch - .0001, seconds).ball[1];
  assert.ok(release(long) > release(plain) + .08 && release(spring) > release(plain) + .02);
  for (const plan of [long, spring]) {
    assert.deepEqual(plan.cues, plain.cues);
    assert.deepEqual(stageAt(plan, 1, seconds, 2).ball, stageAt(plain, 1, seconds, 2).ball);
  }
});

test('a dropped ball comes to rest', () => {
  assert.equal(bounce(3, 0, 60), ballRadius);
  for (let i = 0; i < 400; i++) assert.ok(bounce(3, 1, i * .02) >= ballRadius);
});
