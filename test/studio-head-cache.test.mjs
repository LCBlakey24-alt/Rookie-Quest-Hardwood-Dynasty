import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { createServer } from 'vite';

// A minimal canvas so the real renderer runs in Node. It records what the
// renderer draws and counts every encoded head.
const stats = { encodes: 0, revoked: [], gradients: [], draws: [], sources: [] };
globalThis.ImageData = class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } };
globalThis.Image = class { width = 400; height = 704; decode() { return Promise.resolve(); }
  set src(value) { this.path = value; stats.sources.push(value); } get src() { return this.path; } };
globalThis.document = { createElement: () => {
  const canvas = { width: 0, height: 0, toBlob(done) { stats.encodes++; done(new Blob([String(stats.encodes)])); } };
  canvas.getContext = () => ({ canvas, globalCompositeOperation: '', fillStyle: '', imageSmoothingQuality: '',
    drawImage(...args) { stats.draws.push({ height: canvas.height, args: args.length, layer: !(args[0] instanceof Image), src: args[0].path }); },
    getImageData: (x, y, w, h) => new ImageData(w, h), putImageData() {}, fillRect() {},
    createLinearGradient(...line) { stats.gradients.push(line); return { addColorStop() {} }; } });
  return canvas;
} };
const revoke = URL.revokeObjectURL;
URL.revokeObjectURL = url => { stats.revoked.push(url); revoke(url); };

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { holdStudioHead, releaseStudioHead, peekStudioHead, PROFILE_HEAD_LIMIT, BROW_CLEARANCE, LID_TOP } = await vite.ssrLoadModule('/src/game/studioRenderer.ts');
const { studioRecipe } = await vite.ssrLoadModule('/src/game/careerPortraits.ts');
const geometry = (await vite.ssrLoadModule('/src/data/studioGeometry.json')).default;

let next = 1000;
const face = () => ({ version: 2, seed: next++, detailSeed: 37 });
beforeEach(() => { stats.encodes = 0; stats.revoked = []; stats.gradients = []; stats.draws = []; stats.sources = []; });

test('browsing ten dossiers forward and back renders each face once and reuses one ready URL', async () => {
  const squad = Array.from({ length: 10 }, face);
  const first = [];
  for (const player of squad) {
    const head = holdStudioHead(player, false);
    first.push(await head.promise);
    releaseStudioHead(head);
  }
  for (const [i, player] of [...squad.entries()].reverse()) {
    // A remounted dossier finds the face before its first frame.
    assert.equal(peekStudioHead(player, false), first[i]);
    const head = holdStudioHead(player, false);
    assert.equal(await head.promise, first[i]);
    releaseStudioHead(head);
  }
  assert.equal(stats.encodes, 10);
  assert.deepEqual(stats.revoked, []);
  assert.ok(PROFILE_HEAD_LIMIT >= 24);
});

test('a face on screen is never revoked, and evicted faces nobody shows are released', async () => {
  const shown = holdStudioHead(face(), false);
  const url = await shown.promise;
  const others = [];
  for (let i = 0; i < PROFILE_HEAD_LIMIT + 2; i++) {
    const head = holdStudioHead(face(), false);
    await head.promise;
    releaseStudioHead(head);
    others.push(head);
  }
  assert.ok(!shown.cached && !stats.revoked.includes(url), 'The visible portrait kept its image after eviction');
  const evicted = others.filter(head => !head.cached);
  assert.equal(evicted.length, 2, 'Only the oldest unused faces left the cache');
  assert.ok(evicted.every(head => !head.url) && stats.revoked.length >= 2, 'Evicted faces nobody shows were released');
  assert.ok(others.slice(2).every(head => head.cached && head.url && !stats.revoked.includes(head.url)));
  releaseStudioHead(shown);
  assert.ok(stats.revoked.includes(url), 'Evicted and no longer shown');
});

test('eye donors fade in below the base photograph’s own brows; nose and mouth stamp directly', async () => {
  let player;
  do player = face(); while (studioRecipe(player).eyes === 0 || studioRecipe(player).nose === 0);
  const g = geometry[studioRecipe(player).plate];
  const head = holdStudioHead(player, false);
  await head.promise;
  releaseStudioHead(head);
  assert.equal(stats.gradients.length, 1);
  const [, clear, , full] = stats.gradients[0];
  const top = g.eyes[1];
  assert.ok(Math.abs(clear - (g.eyeY - BROW_CLEARANCE * g.eyeDistance - top)) < 1e-6);
  assert.ok(Math.abs(full - (g.eyeY - LID_TOP * g.eyeDistance - top)) < 1e-6);
  // The donor is fully transparent at the brows and fully opaque by the upper lid.
  assert.ok(clear > 0 && clear < full && full < g.eyeY - top);
  const full660 = stats.draws.filter(draw => draw.height === 660);
  assert.equal(full660.filter(draw => draw.layer && draw.args === 3).length, 1, 'One masked eye layer');
  const recipe = studioRecipe(player);
  assert.equal(full660.filter(draw => !draw.layer && draw.args === 9).length, (recipe.nose > 0) + (recipe.mouth > 0),
    'Nose and mouth stamped directly');
});

test('third-donor faces stamp from the -features2 atlas; established faces never fetch it', async () => {
  let legacy;
  do legacy = face(); while (studioRecipe(legacy).eyes === 0);
  const before = holdStudioHead(legacy, false);
  await before.promise;
  releaseStudioHead(before);
  assert.ok(!stats.sources.some(path => path.includes('-features2')), 'A saved face loads only its own donors');
  stats.draws = [];
  stats.gradients = [];

  let player;
  let recipe;
  do {
    player = { ...face(), faces: 3 };
    recipe = studioRecipe(player);
  } while (recipe.eyes !== 3 || !(recipe.nose >= 1 && recipe.nose <= 2) || recipe.mouth !== 3);
  const head = holdStudioHead(player, false);
  await head.promise;
  releaseStudioHead(head);
  assert.ok(stats.sources.some(path => path.includes('-features2.webp')), 'The third-donor atlas was fetched');
  const stamps = stats.draws.filter(draw => draw.height === 660 && !draw.layer && draw.args === 9);
  // The mouth comes from the new atlas, the nose from the two-variant one.
  const plate = String(recipe.plate + 1).padStart(2, '0');
  assert.deepEqual(stamps.map(draw => draw.src.split('/').pop()),
    [plate + '-features.webp', plate + '-features2.webp']);
  assert.equal(stats.gradients.length, 1, 'Third-donor eyes still fade in below the base brows');
});

test('a squad list quietly prepares every dossier head once during idle time', async () => {
  globalThis.window = { requestIdleCallback: run => setTimeout(run, 0), cancelIdleCallback: clearTimeout };
  const { startSquadWarmup } = await vite.ssrLoadModule('/src/components/useStudioPortrait.ts');
  const squad = Array.from({ length: 8 }, () => ({ appearance: face() }));
  const skipped = [{ appearance: { version: 1, seed: 5 } }, {}, { appearance: { ...face(), reserve: 3 } }];
  const stop = startSquadWarmup([...squad, ...skipped]);
  for (let waited = 0; stats.encodes < 8 && waited < 5000; waited += 20) await new Promise(r => setTimeout(r, 20));
  await new Promise(r => setTimeout(r, 40));
  assert.equal(stats.encodes, 8, 'One render per squad member with a generated face');
  for (const { appearance } of squad) {
    assert.ok(peekStudioHead(appearance, false), 'Warm face ready for a first frame');
    const head = holdStudioHead(appearance, false);
    assert.equal(await head.promise, peekStudioHead(appearance, false));
    releaseStudioHead(head);
  }
  assert.equal(stats.encodes, 8, 'Opening a warmed dossier re-renders nothing');
  stop();

  // Leaving the roster stops the quiet work before the next face begins.
  const cancelled = startSquadWarmup(Array.from({ length: 4 }, () => ({ appearance: face() })));
  cancelled();
  await new Promise(r => setTimeout(r, 60));
  assert.equal(stats.encodes, 8, 'A cancelled warmup renders nothing');
  delete globalThis.window;
});
