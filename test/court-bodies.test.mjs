import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

// The bodies on the 3D court, measured as they are drawn. No graphics card is needed: the points of the finished figure are
// moved by its joints here exactly as they are on screen.
const vite = await createServer({ configFile: false, appType: 'custom', base: 'http://models.test/',
  optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
const download = globalThis.fetch;
globalThis.fetch = async address => new Response(readFileSync(new URL('../public/models/' + String(address).split('/').at(-1), import.meta.url)));
after(() => { globalThis.fetch = download; return vite.close(); });
const THREE = await vite.ssrLoadModule('three');
const { bodyModel } = await vite.ssrLoadModule('/src/court3d/athleteModel.ts');
const { Athlete } = await vite.ssrLoadModule('/src/court3d/body.ts');
const { physiqueOf } = await vite.ssrLoadModule('/src/court3d/physique.ts');
const { measurementsOf, playerLook } = await vite.ssrLoadModule('/src/court3d/looks.ts');
const { physicalProfile } = await vite.ssrLoadModule('/src/game/physicalProfile.ts');
const { playerSkills } = await vite.ssrLoadModule('/src/game/playerSkills.ts');
const { coreProfileRatings } = await vite.ssrLoadModule('/src/game/profileRatings.ts');
const { competitions } = await vite.ssrLoadModule('/src/data/competitions.ts');

const model = await bodyModel();
const squads = Object.values(competitions).flatMap(({ teams }) => teams);
const players = squads.flatMap(team => team.roster.map(player => ({ player, team, size: measurementsOf(player) })));
const paint = { skin: { dark: new THREE.Material(), light: new THREE.Material() }, hair: { strands: new THREE.Material(), curls: new THREE.Material(), rows: new THREE.Material() }, cloth: () => new THREE.Material() };
const drawn = ({ player, team, size }) => new Athlete(model, playerLook(player, team, 'home'), size, new THREE.Texture(), paint);
const still = { id: '', side: 'home', x: 0, z: 0, lift: 0, heading: 0, speed: 0, travel: 0, gait: 0, drive: 0, crouch: 0, lean: 0, look: [0, 1.8, 9], reach: { weight: 0 } };
/** Every point of the bare body where the joints put it, in metres. */
function points(athlete, actor) {
  athlete.pose(actor, 0);
  athlete.root.updateMatrixWorld(true);
  athlete.skeleton.update();
  const mesh = athlete.root.children.find(child => child.isSkinnedMesh), spot = new THREE.Vector3();
  return Array.from({ length: model.part.length }, (_, i) => mesh.getVertexPosition(i, spot).applyMatrix4(mesh.matrixWorld).toArray());
}
const most = (rows, axis) => rows.reduce((best, row) => Math.max(best, row[axis]), -Infinity);
const least = (rows, axis) => rows.reduce((best, row) => Math.min(best, row[axis]), Infinity);
const extremes = ['height', 'wingspan', 'reach', 'weight', 'handSpan', 'strength'].flatMap(name => {
  const sorted = [...players].sort((a, b) => a.size[name] - b.size[name] || a.player.id.localeCompare(b.player.id));
  return [sorted[0], sorted.at(-1)];
}).concat([...players].sort((a, b) => (a.size.wingspan - a.size.height) - (b.size.wingspan - b.size.height)).filter((_, i, all) => !i || i === all.length - 1));

test('the 3D court reads the same measurements as the player profile', () => {
  for (const { player, size } of players) {
    const page = physicalProfile(player, coreProfileRatings(player, playerSkills(player)));
    for (const name of ['height', 'wingspan', 'reach', 'weight', 'handSpan']) assert.equal(size[name], page[name], `${player.id} ${name}`);
  }
});

test('the drawn body has the player\'s own height, arm span and standing reach, to the centimetre', () => {
  for (const each of new Set(extremes)) {
    const athlete = drawn(each), { size, player } = each, tall = size.height / 100, name = `${player.name} ${JSON.stringify(size)}`;
    const up = [0, 1].map(i => [(i ? -1 : 1) * .2, 9, 0]), actor = { ...still, stature: tall };
    const reaching = points(athlete, { ...actor, reach: { left: up[0], right: up[1], weight: 1 } }), sole = model.figure.sole * athlete.body.scale;
    assert.ok(Math.abs(least(reaching, 1)) < .012, `${name} stands on the floor, not ${least(reaching, 1)}`);
    assert.ok(Math.abs(most(reaching, 1) - sole - size.reach / 100) < .015, `${name} reaches ${most(reaching, 1) - sole}`);
    const standing = points(athlete, actor), skin = standing.filter((_, i) => model.part[i] === 0);
    assert.ok(Math.abs(most(skin, 1) - sole - tall) < .01, `${name} stands ${most(skin, 1) - sole}`);
    // Arms straight out to the sides, as a tape measure is held.
    for (const [end, side] of [['L', 1], ['R', -1]]) {
      const level = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * Math.PI / 2);
      for (const joint of ['clavicle', 'elbow', 'olecranon', 'twist', 'cuff', 'wrist', 'fingers', 'tips']) athlete.bone[joint + end].quaternion.identity();
      for (const joint of ['shoulder', 'humerus', 'deltoid']) athlete.bone[joint + end].quaternion.copy(level);
    }
    athlete.root.updateMatrixWorld(true);
    athlete.skeleton.update();
    const mesh = athlete.root.children.find(child => child.isSkinnedMesh), wide = Array.from({ length: model.part.length }, (_, i) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).x);
    const span = Math.max(...wide) - Math.min(...wide);
    assert.ok(Math.abs(span - size.wingspan / 100) < .012, `${name} spans ${span}`);
    athlete.dispose();
  }
});

test('longer arms, larger hands and more weight show, and every body stays a believable one', () => {
  const frame = { height: 200, wingspan: 207, reach: 253, weight: 97, handSpan: 22, strength: 70 }, of = more => physiqueOf({ ...frame, ...more }, model.figure);
  assert.ok(of({ wingspan: 216 }).fore > of({}).fore + .02 && of({ wingspan: 216 }).upper > of({}).upper + .02);
  assert.ok(of({ handSpan: 24 }).hand > of({}).hand + .02 && of({ height: 185 }).head > of({ height: 215 }).head);
  const litres = ({ build, scale }) => Object.entries(build).reduce((sum, [name, share]) => sum + (name === 'defined' ? 0 : share * (model.figure.litres[name] - model.figure.litres.base)), model.figure.litres.base) * scale ** 3;
  for (const { player, size } of players) {
    const body = physiqueOf(size, model.figure), name = `${player.id} ${JSON.stringify(size)} ${JSON.stringify(body)}`;
    assert.ok(Math.abs(litres(body) * 1.04 - size.weight) < .5, `${name} weighs ${litres(body) * 1.04}`);
    for (const part of ['shoulder', 'upper', 'fore', 'hand', 'trunk', 'leg', 'head']) assert.ok(body[part] > .85 && body[part] < 1.18, `${part}: ${name}`);
    assert.ok(body.raise > .05 && body.raise < .8, name);
  }
});
