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
const paint = { skin: { dark: new THREE.Material(), light: new THREE.Material() }, hair: { strands: new THREE.Material(), curls: new THREE.Material(), rows: new THREE.Material() }, cloth: () => ({ look: new THREE.Material() }) };
const drawn = ({ player, team, size }) => new Athlete(model, playerLook(player, team, 'home'), size, new THREE.Texture(), paint);
const foot = side => ({ x: .115 * side, z: 0, up: 0, yaw: .1 * side, pitch: 0, load: 1 });
const still = { id: '', side: 'home', x: 0, z: 0, lift: 0, heading: 0, speed: 0, travel: 0, feet: { left: foot(1), right: foot(-1) }, crouch: 0, lean: 0, tilt: 0, snap: 0, look: [0, 1.8, 9], reach: { weight: 0 } };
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

/** The nearest point of the bare body to each place, found through a coarse grid. */
function nearest(skin) {
  const cell = .04, grid = new Map(), key = (x, y, z) => `${x},${y},${z}`, of = spot => spot.map(n => Math.floor(n / cell));
  skin.forEach((spot, i) => { const name = key(...of(spot)); grid.set(name, [...grid.get(name) ?? [], i]); });
  return spot => {
    const [x, y, z] = of(spot);
    let best = Infinity, found = -1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const i of grid.get(key(x + a, y + b, z + c)) ?? []) {
      const far = Math.hypot(skin[i][0] - spot[0], skin[i][1] - spot[1], skin[i][2] - spot[2]);
      if (far < best) { best = far; found = i; }
    }
    return found;
  };
}

test('the kit sits on top of every body, from the lightest to the heaviest', () => {
  for (const each of new Set(extremes)) {
    const athlete = drawn(each), skin = points(athlete, { ...still, stature: each.size.height / 100 }).map((spot, i) => model.part[i] ? [9, 9, 9] : spot);
    const worn = athlete.root.children.filter(child => child.isSkinnedMesh), body = worn[0], kit = worn.at(-1), facing = body.geometry.getAttribute('normal'), close = nearest(skin), at = new THREE.Vector3(), out = new THREE.Vector3();
    // A hanging arm rests against the side of a shirt, and a hand against the shorts, and presses them in. That is contact, not a bad fit.
    const arm = skin.map((_, i) => [0, 1, 2, 3].reduce((sum, k) => sum + (/^(deltoid|humerus|shoulder|olecranon|elbow|twist|cuff|wrist|fingers|tips)/.test(model.order[model.bone[i * 4 + k]]) ? model.weight[i * 4 + k] : 0), 0));
    const { layout, net } = model.kit, hems = new Set(net.filter((_, i) => i % (layout.rings * layout.round) >= (layout.rings - 1) * layout.round));
    let through = 0, count = 0;
    for (let i = 0; i < kit.geometry.getAttribute('position').count; i++) {
      kit.getVertexPosition(i, at).applyMatrix4(kit.matrixWorld);
      const near = close(at.toArray());
      // Skin that lies wholly behind the cloth is left out of the picture, so it cannot show through.
      if (near < 0 || model.under[near] || arm[near] > .5 || hems.has(i)) continue;
      // Where the legs of the shorts meet, the cloth runs in between the thighs.
      if (Math.abs(skin[near][0]) < .05 && skin[near][1] < each.size.height * .0046) continue;
      out.fromBufferAttribute(facing, near);
      const depth = out.dot(at.sub(new THREE.Vector3(...skin[near])));
      count++;
      if (depth < -.004) through++;
      assert.ok(depth > -.016, `${each.player.name} ${JSON.stringify(each.size)}: cloth is ${-depth} m inside the skin near ${skin[near]}`);
    }
    assert.ok(count > 1500 && through < count * .03, `${each.player.name}: ${through} of ${count} points of cloth are under the skin`);
  }
});

test('shortest and tallest athletes on the same court visibly differ by their exact listed height', () => {
  const ranked = [...players].sort((a,b)=>a.size.height-b.size.height);
  const [short,tall] = [ranked[0],ranked.at(-1)];
  const height = each => {
    const athlete = drawn(each), stature=each.size.height/100;
    const skin=points(athlete,{...still,stature}).filter((_,i)=>model.part[i]===0);
    const result=most(skin,1)-model.figure.sole*athlete.body.scale;
    athlete.dispose();
    return result;
  };
  const difference=height(tall)-height(short);
  assert.ok(difference>.25,'different players must not be drawn at an identical scale');
  assert.ok(Math.abs(difference-(tall.size.height-short.size.height)/100)<.02);
});
