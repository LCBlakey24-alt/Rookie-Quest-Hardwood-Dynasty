import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = path => vite.ssrLoadModule(path);
const { Basket, cords, hinge, knotCount, loops, ring, glassFace } = await load('/src/court3d/net.ts');
const { fittedWith, fittingsOf } = await load('/src/game/arenaFittings.ts');
const { hallClock } = await load('/src/game/hallClock.ts');

const radius = .12, elsewhere = [6, 0, 0];
/** Plays `seconds` of a ball and a pull on the ring, and calls `see` after every frame. */
function play(basket, seconds, ball, { pull = () => 0, fps = 60, see = () => {} } = {}) {
  for (let frame = 0; frame <= seconds * fps; frame++) {
    const t = frame / fps;
    basket.update(1 / fps, ball(t), pull(t), radius);
    see(t);
  }
}
const bottom = ({ at }) => {
  let low = 0, wide = 0;
  for (let i = knotCount - loops; i < knotCount; i++) { low += at[i * 3 + 1] / loops; wide += Math.hypot(at[i * 3], at[i * 3 + 2]) / loops; }
  return { low, wide };
};
const longest = ({ at }, rest) => Math.max(...cords.map(([a, b], i) => Math.hypot(at[a * 3] - at[b * 3], at[a * 3 + 1] - at[b * 3 + 1], at[a * 3 + 2] - at[b * 3 + 2]) / rest[i]));
const lengthsOf = ({ at }) => cords.map(([a, b]) => Math.hypot(at[a * 3] - at[b * 3], at[a * 3 + 1] - at[b * 3 + 1], at[a * 3 + 2] - at[b * 3 + 2]));
/** In at an angle, checked by the net, then away to the floor. */
const swish = t => t < .1 ? [-3 * (.1 - t), .06 + 6 * (.1 - t), 0] : t < .26 ? [0, .06 - .48 * (t - .1) / .16, 0] : [-.34 * (t - .26), Math.max(-2.9, -.42 - 1.6 * (t - .26) - 4.9 * (t - .26) ** 2), 0];

test('the ring and net have the sizes the equipment rules give', () => {
  const { low } = bottom(new Basket());
  assert.equal(loops, 12);
  assert.ok(-low >= .4 && -low <= .45, `the net is ${-low} m long`);
  const inside = (ring.radius - ring.thick) * 2;
  assert.ok(inside >= .45 && inside <= .459, `the ring is ${inside} m across inside`);
  assert.ok(ring.thick * 2 >= .016 && ring.thick * 2 <= .02);
  assert.ok(Math.abs(glassFace - (ring.radius - ring.thick) - .151) <= .002, 'the ring is 151 mm from the glass');
});

test('a clean shot opens the net, makes it flick and leaves it as it was', () => {
  for (const fps of [15, 30, 60, 144]) {
    const basket = new Basket(), rest = lengthsOf(basket), still = bottom(basket);
    let widest = 0, highest = -1, stretch = 0;
    play(basket, 4, swish, { fps, see: () => {
      const { low, wide } = bottom(basket);
      widest = Math.max(widest, wide); highest = Math.max(highest, low); stretch = Math.max(stretch, longest(basket, rest));
    } });
    assert.ok(widest > still.wide + .04, `${fps} frames a second: opened to ${widest}`);
    assert.ok(highest > still.low + .02 && highest < -.15, `${fps} frames a second: flicked up to ${highest}`);
    assert.ok(stretch < 1.1, `${fps} frames a second: cord stretched to ${stretch}`);
    assert.equal(basket.awake, false, `${fps} frames a second: still moving after four seconds`);
    const settled = bottom(basket);
    assert.ok(Math.abs(settled.low - still.low) < .012 && Math.abs(settled.wide - still.wide) < .02);
  }
});

test('the ball never passes through the cord', () => {
  const basket = new Basket();
  play(basket, 1, swish, { see: t => {
    const [x, y, z] = swish(t);
    for (let i = loops; i < basket.at.length / 3; i++) {
      const away = Math.hypot(basket.at[i * 3] - x, basket.at[i * 3 + 1] - y, basket.at[i * 3 + 2] - z);
      assert.ok(away > radius - .012, `cord ${radius - away} m inside the ball at ${t.toFixed(2)} s`);
    }
  } });
});

test('a dunk tips the ring as far as the rules allow, and the stand is still within four seconds', () => {
  const basket = new Basket(), let_go = .6;
  let lowest = 0, lastTip = 0, lastRock = 0, above = -1;
  play(basket, 6, t => t < .05 ? [0, .2, 0] : [0, Math.max(-2.9, .1 - 3 * (t - .05)), 0], { pull: t => t > .05 && t < let_go ? 1 : 0, see: t => {
    lowest = Math.max(lowest, basket.tilt);
    assert.ok(basket.tilt >= 0, 'the ring never springs up past level');
    if (t > let_go && Math.abs(basket.tilt) > .01) lastTip = t - let_go;
    if (t > let_go && Math.abs(basket.sway) > .005) lastRock = t - let_go;
    for (let i = loops * 2; i < knotCount; i++) above = Math.max(above, basket.at[i * 3 + 1]);
  } });
  const degrees = lowest * 180 / Math.PI;
  assert.ok(degrees >= 10 && degrees <= 30, `the ring turned ${degrees} degrees`);
  assert.ok(lastTip < .6, `the ring took ${lastTip} s to come back`);
  assert.ok(lastRock < 4, `the stand rocked for ${lastRock} s`);
  assert.ok(above < .25, `the net flew ${above} m over the ring`);
  assert.equal(basket.awake, false);
  assert.ok(hinge[0] < glassFace);
});

test('only a hanging player moves the ring: a miss, a swish or a ball off the glass leaves it still', () => {
  const missed = new Basket(), rim = [...missed.at].slice(0, loops * 3);
  const iron = basket => { assert.deepEqual([basket.tilt, basket.sway], [0, 0]); for (let i = 0; i < rim.length; i++) assert.ok(Math.abs(basket.at[i] - rim[i]) < 1e-6); };
  play(missed, 3, t => t < .1 ? [-.2 - 2 * (.1 - t), .13 + 6 * (.1 - t), 0] : [-.2 - 2 * (t - .1), Math.max(-2.9, .13 + 3.4 * (t - .1) - 4.9 * (t - .1) ** 2), 0], { see: () => iron(missed) });
  assert.equal(missed.awake, false);
  const banked = new Basket();
  play(banked, 3, t => t < .1 ? [glassFace - radius - 2 * (.1 - t), .35 + (.1 - t), 0] : t < .3 ? [glassFace - radius - 1.3 * (t - .1), .35 - 1.45 * (t - .1), 0] : [0, Math.max(-2.9, .06 - 2 * (t - .3)), 0], { see: () => iron(banked) });
  const clean = new Basket();
  play(clean, 3, swish, { see: () => iron(clean) });
});

test('a new play does not throw the ball through the net', () => {
  const cut = new Basket(), before = [...cut.at];
  cut.update(1 / 60, [-20, -2, 3], 0, radius);
  cut.update(1 / 60, [.2, -2.9, -3], 0, radius);
  assert.deepEqual([...cut.at], before);
});

test('a paused or empty basket costs nothing and never moves', () => {
  const basket = new Basket(), before = [...basket.at];
  play(basket, 1, () => elsewhere);
  basket.update(0, [0, 0, 0], 1, radius);
  assert.deepEqual([...basket.at], before);
  assert.equal(basket.awake, false);
});

test('a hall shows what the club has bought, and never less than its class of venue', () => {
  const levels = { concessions: 9, seating: 1, cameras: 2, court: 4, baskets: 3, lighting: 1 };
  assert.deepEqual(fittingsOf(0, levels), { baskets: 3, lighting: 1, seating: 1, cameras: 2, court: 4, filled: .55 });
  assert.deepEqual(fittingsOf(3, levels), { baskets: 7, lighting: 7, seating: 7, cameras: 7, court: 7, filled: .86 });
  assert.deepEqual(fittingsOf(4, { ...levels, baskets: 10 }).baskets, 10);
  // Older recordings and rivals' halls carry no levels. Damaged ones are ignored.
  assert.deepEqual(fittingsOf(2), { baskets: 5, lighting: 5, seating: 5, cameras: 5, court: 5, filled: .8 });
  assert.deepEqual(fittingsOf(undefined, { baskets: 99, lighting: 'x', seating: NaN, filled: 7 }), { baskets: 10, lighting: 3, seating: 3, cameras: 3, court: 3, filled: .7 });
  assert.deepEqual(Object.keys(fittedWith(levels)), ['baskets', 'lighting', 'seating', 'cameras', 'court']);
  // On a night with a gate of its own, the stands hold the people who bought tickets.
  assert.equal(fittingsOf(1, fittedWith(levels, 612 / 2400)).filled, .255);
  assert.equal(fittingsOf(1, fittedWith(levels, 0)).filled, 0);
});

test('the clocks in the hall agree with the match clock and go dark when nobody knows', () => {
  const beat = { from: 312, to: 298, whistle: 0 };
  assert.deepEqual(hallClock(beat, 'world', 0, .9, false), { time: '5:12', shot: 24, over: false });
  assert.deepEqual(hallClock(beat, 'college', .5, .9, false), { time: '5:05', shot: 23, over: false });
  assert.deepEqual(hallClock(beat, 'pro', .5, .9, true), { time: '5:05', shot: 7, over: false });
  assert.equal(hallClock(beat, 'world', .95, .9, false).shot, undefined, 'dark once the ball has reached the ring');
  // A trip longer than the shot clock spends the rest bringing the ball in.
  const long = { from: 100, to: 72, whistle: 0 };
  assert.equal(hallClock(long, 'world', 0, .95, false).shot, 24);
  for (let gone = 0; gone < .95; gone += .01) assert.ok(hallClock(long, 'world', gone, .95, false).shot >= 1);
  // Nobody can have more time to shoot than there is left to play.
  assert.equal(hallClock({ from: 9, to: 0, whistle: 0 }, 'world', .1, .9, false).shot, undefined);
  assert.deepEqual(hallClock({ from: 9, to: 0, whistle: 0 }, 'world', 1, .9, false), { time: '0.0', shot: undefined, over: true });
  assert.deepEqual(hallClock({ from: 40, to: 40, whistle: 0 }, 'pro', .5, 1, false), { time: '0:40', shot: undefined, over: false });
  assert.deepEqual(hallClock(undefined, 'world', .5, 1, false, '7:00'), { time: '7:00', over: false });
});
