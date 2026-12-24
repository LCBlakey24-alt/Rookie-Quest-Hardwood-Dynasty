import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType:'custom',
  optimizeDeps:{ noDiscovery:true, include:[] }, server:{ middlewareMode:true, watch:null, ws:false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { courtPlans, parts } = await load('courtActions');
const { playScene, setupScene } = await load('courtMotion');
const { handleFor, moment, partyFor, shotFor, stopFor, techniques } = await load('courtMoves');
const { hangs, ballRadius, planStage, rimHeight, stageAt } = await load('courtStage');

const five = [...'abcde'], guards = [...'pqrst'], base = { period: 0, homeScore: 0, awayScore: 0, index: 0, home: five, away: guards };
const spots = { rim: ['rimLeft', 'rimCentre', 'rimRight'], paint: ['paintLeftBlock', 'paintCentre'], mid: ['midLeftElbow', 'midRightBaseline'], corner: ['threeLeftCorner'], above: ['threeTop', 'threeLeftWing'] };
const finishes = ['standingDunk', 'drivingDunk', 'contactDunk', 'standingLayup', 'drivingLayup', 'contactLayup'];
/** Every way into a shot in the playbook, finished every way there is at the ring. */
const shots = Object.entries(courtPlans).flatMap(([id, plan]) => plan.options.flatMap((way, option) => Object.keys(way.zones).flatMap(zone => spots[zone].flatMap(spot => (zone === 'rim' ? finishes : [undefined]).map(finish => ({
  side: 'home', kind: 'make', points: zone === 'corner' || zone === 'above' ? 3 : 2, playerId: five[parts.indexOf(way.by)], ...(way.from && { assistId: five[parts.indexOf(way.from)] }), defenderId: guards[parts.indexOf(way.by)],
  zone, spot, ...(finish && { finish }), defence: plan.against?.[0] ?? 'Man-to-Man', play: { id, five, guards, when: 'set', option, look: way.beats[0] ?? 'drop', seen: true, good: true, cover: 'in time' },
}))))));
const [dunks, layups] = [['oneHand', 'twoHands', 'tomahawk', 'cradle', 'windmill', 'backwards'], ['overhand', 'fingerRoll', 'scoop', 'reverse', 'euroStep', 'doubleClutch', 'power']], fancy = ['tomahawk', 'cradle', 'windmill', 'backwards'];
const people = Array.from({ length: 40 }, (_, n) => `player-${n}`), at = finish => finish?.endsWith('Dunk') ? 'dunk' : finish ? 'layup' : undefined;
const setting = (action, more = {}) => ({ finish: at(action.finish), hand: 1, side: action.spot.includes('Left') ? -1 : action.spot.includes('Right') ? 1 : 0, spare: .3, ...more });
const builds = (hand = 1, jump = .92) => new Map([...five.map(id => ['home' + id, { stature: 2, reach: 2.6, jump, hand }]), ...guards.map(id => ['away' + id, { stature: 2.02, reach: 2.6, jump: .8, hand: 1 }])]);
const staged = (action, build = builds()) => { const scene = playScene({ ...base, action }, 2); return planStage(setupScene(scene), scene, build); };
/** The first play of each style, as the court draws it. */
function drawn(build) {
  const found = new Map();
  for (const action of shots) { const plan = staged(action, build), { style, hang } = plan.shot; if (!found.has(style)) found.set(style, { action, plan }); if (hang && !found.has('hang')) found.set('hang', { action, plan }); }
  return found;
}
const examples = drawn(), lefties = drawn(builds(-1)), at3 = (plan, s) => stageAt(plan, plan.clock.of(s)), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** How far a point is to a player's right. */
const right = (actor, [x, , z]) => -(x - actor.x) * Math.cos(actor.heading) + (z - actor.z) * Math.sin(actor.heading);

test('every move is used, by the shots it belongs to, and the plain ones most of all', () => {
  const count = {};
  for (const action of shots) for (const id of people) {
    const { style, hand, habit, hang } = shotFor(action, id, setting(action)), family = at(action.finish);
    assert.ok(techniques[style], style); assert.ok([1, -1].includes(hand)); assert.ok(Math.abs(habit) <= 1);
    assert.equal(dunks.includes(style), family === 'dunk', `${action.finish} ${style}`); assert.equal(layups.includes(style), family === 'layup', `${action.finish} ${style}`);
    if (family !== 'dunk') assert.equal(hang, 0); else assert.ok(hang === 0 || (hang > .3 && hang < .6));
    if (action.finish === 'standingDunk') assert.ok(!fancy.includes(style));
    if (action.zone === 'corner' || action.zone === 'above') assert.ok(!['hook', 'floater', 'turnaround'].includes(style), `${style} from ${action.spot}`);
    count[style] = (count[style] ?? 0) + 1;
  }
  assert.deepEqual(Object.keys(techniques).filter(style => style !== 'freeThrow' && !count[style]), []);
  assert.ok(count.oneHand + count.twoHands > count.tomahawk + count.cradle + count.windmill + count.backwards);
  assert.ok(count.overhand > count.reverse && count.overhand > count.doubleClutch);
  assert.equal(shotFor({ kind: 'freeThrows', side: 'home', playerId: 'a' }, 'a', { hand: 1, side: 0, spare: 0 }).style, 'freeThrow');
});

test('a player who can only just dunk keeps it simple', () => {
  for (const action of shots.filter(row => at(row.finish) === 'dunk')) for (const id of people) {
    assert.ok(!fancy.includes(shotFor(action, id, setting(action, { spare: -.05 })).style));
    assert.ok(!['windmill', 'backwards'].includes(shotFor(action, id, setting(action, { spare: .05 })).style));
  }
});

test('players have their own favourites, and the same play always looks the same', () => {
  const driving = shots.filter(row => row.finish === 'drivingLayup'), mix = id => driving.map(action => shotFor(action, id, setting(action)).style).join();
  assert.ok(new Set(people.map(mix)).size > people.length * .6);
  for (const id of people) assert.equal(mix(id), mix(id));
  assert.equal(new Set(shots.map(action => JSON.stringify(shotFor(action, 'player-1', setting(action))) === JSON.stringify(shotFor(structuredClone(action), 'player-1', setting(action))))).size, 1);
});

test('a make and a miss look the same until the ball has left the hand', () => {
  for (const { action } of examples.values()) {
    const [made, missed] = [action, { ...action, kind: 'miss', points: undefined }].map(row => shotFor(JSON.parse(JSON.stringify(row)), action.playerId, setting(action)));
    assert.deepEqual(missed, made);
    const [a, b] = [staged(action), staged(JSON.parse(JSON.stringify({ ...action, kind: 'miss', points: undefined })))];
    assert.ok(Math.abs(a.when.launch - b.when.launch) < 1e-6);
    for (let u = -1.2; u <= 0; u += .1) assert.ok(far(at3(a, a.when.launch + u).ball, at3(b, b.when.launch + u).ball) < .02, `${made.style} at ${u}`);
  }
});

test('the ball stays in the shooting hand through every kind of shot, and goes in over the ring on a dunk', () => {
  assert.deepEqual(Object.keys(techniques).filter(style => style !== 'freeThrow' && !examples.has(style)), []);
  for (const [style, { plan }] of [...examples, ...lefties]) {
    const { launch } = plan.when, { hand } = plan.shot, n = plan.tracks.findIndex(track => track.role === 'shooter');
    for (let u = -.4; u < -.005; u += .02) {
      const stage = at3(plan, launch + u), { reach } = stage.actors[n], palm = hand > 0 ? reach.right : reach.left;
      assert.equal(stage.held, `${plan.tracks[n].side}${plan.tracks[n].id}`); assert.ok(reach.weight > .95, `${style} ${u}`);
      assert.ok(far(palm, stage.ball) < .24, `${style} at ${u.toFixed(2)}: the ball is ${far(palm, stage.ball).toFixed(2)} m from the hand`);
    }
    const leaving = at3(plan, launch - .005), shooter = leaving.actors[n];
    if (plan.finish === 'dunk') {
      assert.ok(leaving.ball[1] > rimHeight + ballRadius, `${style}: ${leaving.ball[1]}`);
      assert.ok(Math.hypot(leaving.ball[0] - plan.hoop[0], leaving.ball[2] - plan.hoop[2]) < .16, style);
    } else if (!plan.finish) assert.ok(leaving.ball[1] > shooter.lift + 2.1, `${style}: let go at ${leaving.ball[1]}`);
  }
});

test('left-handers shoot with the left hand, and a lay-up from the far side can go to the other one', () => {
  for (const [style, { plan }] of lefties) if (['spotUp', 'pullUp', 'hook', 'floater', 'stepBack'].includes(style)) {
    const stage = at3(plan, plan.when.launch - .02), shooter = stage.actors[plan.tracks.findIndex(track => track.role === 'shooter')];
    assert.equal(plan.shot.hand, -1); assert.ok(right(shooter, stage.ball) < 0, `${style}: ${right(shooter, stage.ball)}`);
  }
  for (const style of ['spotUp', 'hook']) { const { plan } = examples.get(style), stage = at3(plan, plan.when.launch - .02); assert.ok(right(stage.actors[plan.tracks.findIndex(track => track.role === 'shooter')], stage.ball) > 0, style); }
  const swaps = side => shots.filter(row => row.finish === 'drivingLayup').flatMap(action => people.map(id => shotFor(action, id, setting(action, { side })).hand)).filter(hand => hand < 0).length;
  assert.equal(swaps(1), 0); assert.equal(swaps(0), 0); assert.ok(swaps(-1) > 200);
});

test('a dunker who holds on to the ring stays up there, lets go, and lands where the play says', () => {
  const { action, plan } = examples.get('hang'), n = plan.tracks.findIndex(track => track.role === 'shooter'), { launch } = plan.when, { until } = plan.tracks[n].hang;
  const up = s => at3(plan, s).actors[n].lift;
  assert.ok(until > launch + .2 && until <= plan.clock.seconds - .5);
  assert.ok(up(until - .04) > .25 && up(plan.clock.seconds) < .01);
  const grip = at3(plan, (launch + until) / 2).actors[n].reach, palm = plan.shot.hand > 0 ? grip.right : grip.left;
  assert.ok(Math.abs(Math.hypot(palm[0] - plan.hoop[0], palm[2] - plan.hoop[2]) - .24) < .05 && Math.abs(palm[1] - rimHeight) < .08 && grip.grip > .9);
  // Somebody whose dunk has been blocked has nothing to hang on.
  const blocked = staged(JSON.parse(JSON.stringify({ ...action, kind: 'block', side: 'away', playerId: action.defenderId, secondaryId: action.playerId, points: undefined, defenderId: undefined })));
  assert.equal(blocked.tracks.find(track => track.role === 'shooter').hang, undefined);
  // The ring gives way for a hanging player and for nobody else, not even a dunk that lets go at once.
  assert.ok(hangs(plan)); assert.ok(!hangs(blocked));
  const dunks = shots.map(action => staged(action)).filter(one => one.finish === 'dunk');
  assert.ok(dunks.some(hangs) && dunks.some(one => !hangs(one)));
  assert.ok(shots.map(action => staged(action)).every(one => one.finish === 'dunk' || !hangs(one)));
});

test('a stop is made the way it was recorded, with a hand on the ball', () => {
  const lost = kind => ({ kind, side: 'away', playerId: 'p', secondaryId: 'a' });
  assert.equal(stopFor(lost('steal'), { kept: true, gap: 4, dribbled: false }), 'intercept');
  assert.equal(stopFor(lost('steal'), { kept: true, gap: 1, dribbled: true }), 'poke');
  assert.equal(stopFor(lost('steal'), { kept: true, gap: 1, dribbled: false }), 'rip');
  assert.equal(stopFor(lost('block'), { kept: true, gap: 1, dribbled: false }), 'catch');
  const seen = new Set();
  for (const id of Object.keys(courtPlans).filter(id => !courtPlans[id].against && id !== 'putback')) for (const guard of guards) {
    const plan = staged({ kind: 'steal', side: 'away', playerId: guard, secondaryId: 'a', defence: 'Man-to-Man', play: { id, five, guards, when: 'set' } }), n = plan.tracks.findIndex(track => track.role === 'stopper');
    const { ball, actors } = at3(plan, plan.when.arrival), { left, right: other, weight } = actors[n].reach;
    seen.add(plan.stop); assert.ok(weight > .9 && Math.min(far(left, ball), far(other, ball)) < .25, `${id} ${plan.stop}: ${Math.min(far(left, ball), far(other, ball)).toFixed(2)} m away`);
  }
  assert.ok(seen.has('poke') && seen.has('intercept'), [...seen].join());
});

test('a dribble changes hands with a reason, mostly in front, and never while it is still coming up', () => {
  const ways = { front: 0, legs: 0, back: 0 };
  let beats = 0;
  for (const action of shots.slice(0, 160)) for (const id of people) {
    const drift = Array.from({ length: 8 }, (_, n) => 1.6 * Math.sin(n * .9 + id.length + action.spot.length)), handle = handleFor(action, id, 1, drift, 0);
    assert.deepEqual(handleFor(action, id, 1, drift, 0), handle); assert.equal(handle.hands.length, 9);
    let since = 9;
    for (let n = 1; n < handle.hands.length; n++) {
      const swapped = handle.hands[n] !== handle.hands[n - 1];
      assert.equal(swapped, !!handle.ways[n - 1]); since++; beats++;
      if (swapped) { assert.ok(since > 1); since = 0; ways[handle.ways[n - 1]]++; }
    }
  }
  assert.ok(ways.front > ways.legs && ways.legs > ways.back && ways.back > 0, JSON.stringify(ways));
  assert.ok(ways.front + ways.legs + ways.back < beats * .5);
});

test('a movement passes through each of its key moments without a jolt', () => {
  for (const [style, { ball, body }] of Object.entries(techniques)) for (const rows of [ball, body]) {
    for (const [when, ...numbers] of rows) assert.ok(moment(rows, when).every((n, i) => Math.abs(n - numbers[i]) < 1e-9), style);
    let last = moment(rows, rows[0][0] - .1);
    for (let u = rows[0][0] - .1; u < rows.at(-1)[0] + .1; u += .005) { const now = moment(rows, u); assert.ok(now.every((n, i) => Math.abs(n - last[i]) < .09), `${style} at ${u.toFixed(2)}`); last = now; }
  }
});

test('celebrations vary from one basket to the next', () => {
  const seen = new Set(shots.flatMap(action => people.slice(0, 8).map(id => partyFor(action, id, 'pump'))));
  assert.ok(seen.size >= 4, [...seen].join()); assert.equal(partyFor(shots[0], 'a', 'pump'), partyFor(shots[0], 'a', 'pump'));
});
