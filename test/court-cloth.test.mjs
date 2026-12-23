import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { Cloth } = await vite.ssrLoadModule('/src/court3d/cloth.ts');

// One leg of a pair of shorts and nothing else: three tubes of cloth round an upright limb, all carried by one joint.
const shape = { nets: 3, rings: 8, round: 24 }, count = shape.nets * shape.rings * shape.round, limb = .1, gap = .02;
const at = new Float32Array(count * 3), weight = new Float32Array(count * 4), bone = new Uint8Array(count * 4), room = new Float32Array(count).fill(gap);
for (let i = 0; i < count; i++) {
  const net = Math.floor(i / shape.rings / shape.round), ring = Math.floor(i / shape.round) % shape.rings, turn = i % shape.round / shape.round * Math.PI * 2;
  // The right leg is drawn the other way round.
  at.set([Math.cos(turn) * (limb + gap) * (net === 2 ? 1 : -1), 1 - ring * .045, Math.sin(turn) * (limb + gap)], i * 3);
  weight[i * 4] = 1;
}
const joint = (x = 0, y = 0, z = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const fresh = () => new Cloth({ shape, at, weight, bone, room }, 1);
/** Where the cloth is drawn, as moves from where the joint alone would put it. */
const moves = cloth => Array.from({ length: count }, (_, i) => {
  const net = Math.floor(i / shape.rings / shape.round), ring = Math.floor(i / shape.round) % shape.rings, spot = ((net * (shape.rings + 2) + ring + 1) * cloth.width + i % shape.round) * 4;
  return { net, ring, i, move: [...cloth.picture.subarray(spot, spot + 3)] };
});
const far = ({ move }) => Math.hypot(...move);

test('cloth hangs still, held at the waist and never through the skin', () => {
  const cloth = fresh();
  for (let n = 0; n < 120; n++) cloth.step(joint(), 1 / 60, 0);
  const before = moves(cloth);
  cloth.step(joint(), 1 / 60, 0);
  moves(cloth).forEach((now, i) => {
    assert.ok(Math.hypot(...now.move.map((n, k) => n - before[i].move[k])) < .0005, 'it has settled');
    if (!now.ring) assert.equal(far(now), 0);
  });
});

test('cloth trails behind a runner, follows them, and stays outside the leg and within its cut', () => {
  const cloth = fresh();
  let behind = 0;
  for (let n = 0; n < 90; n++) {
    cloth.step(joint(0, 0, n * 6 / 60), 1 / 60, 0);
    for (const point of moves(cloth)) {
      const { i, ring, move } = point, spot = [0, 2].map((k, axis) => at[i * 3 + k] + move[axis ? 2 : 0]);
      assert.ok(move.every(Number.isFinite) && far(point) < .096, 'within its cut');
      assert.ok(Math.hypot(...spot) > limb - .002, `outside the leg, not ${Math.hypot(...spot)}`);
      if (n === 89 && ring === 7) behind += move[2];
    }
  }
  assert.ok(behind / 72 < -.005, `the hem trails by ${behind / 72}`);
});

test('the same movement always gives the same cloth, turning the player turns the cloth, and a cut starts afresh', () => {
  const path = n => joint(Math.sin(n / 9) * .4, Math.max(0, Math.sin(n / 14)) * .5, n / 30), [a, b, turned] = [fresh(), fresh(), fresh()];
  for (let n = 0; n < 60; n++) { a.step(path(n), 1 / 60, 0); b.step(path(n), 1 / 60, 0); turned.step(path(n), 1 / 60, Math.PI / 2); }
  assert.deepEqual(a.picture, b.picture);
  moves(a).forEach(({ move: [x, y, z] }, i) => { const [p, q, r] = moves(turned)[i].move; assert.ok(Math.abs(p + z) + Math.abs(q - y) + Math.abs(r - x) < 1e-5); });
  a.step(joint(9, 0, 9), 1 / 60, 0);
  const cut = fresh();
  cut.step(joint(9, 0, 9), 1 / 60, 0);
  moves(a).forEach(({ move }, i) => { const other = moves(cut)[i].move; assert.ok(move.every((n, k) => Math.abs(n - other[k]) < 1e-4), 'nothing is left of the play before'); });
  a.rest();
  assert.ok(a.picture.every(n => n === 0));
});

test('a slow frame, a paused one or a racing replay never tears the cloth', () => {
  const cloth = fresh();
  for (const [n, dt] of [.1, 0, .1, 1 / 240, .5, 0, .016, .1].entries()) {
    cloth.step(joint(n * .5, n % 2 * .5, -n * .4), dt, n);
    assert.ok(moves(cloth).every(point => far(point) < .096 && point.move.every(Number.isFinite)));
  }
});
