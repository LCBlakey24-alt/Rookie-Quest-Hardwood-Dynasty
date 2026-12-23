import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = path => vite.ssrLoadModule(path);
const THREE = await load('three');
const { hallKit } = await load('/src/court3d/parts.ts');
const { buildSeating } = await load('/src/court3d/stands.ts');
const { buildCourtside } = await load('/src/court3d/courtside.ts');
const { boardsAllRound } = await load('/src/game/arenaFittings.ts');
const { ballFor } = await load('/src/game/matchBall.ts');
const { competitions } = await load('/src/data/competitions.ts');

const colours = { body: '#102a5c', motif: '#1d4ea8', trim: '#ffd166', away: '#050608', awayTrim: '#f4f4f4' };
const picture = () => new THREE.Texture();
const prints = { ribbon: picture(), table: picture(), screen: picture(), clock: picture(), banner: picture(), wall: picture(), apron: picture(), signs: { baskets: [], banners: [] } };
/** Repeatable chance, as the hall itself uses. */
const chance = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
function hall({ grade = 1, level = 3, filled = .7, cameras = 3, ring = true } = {}) {
  const owned = [], kit = hallKit(item => { owned.push(item); return item; }, chance(77 + grade));
  const seating = buildSeating(kit, { level, small: grade < 2, filled, colours, ribbon: prints.ribbon });
  const before = kit.group.children.length, courtside = buildCourtside(kit, { grade, cameras, ring, colours, prints, seating });
  return { kit, seating, courtside, boards: kit.shiny[0], built: kit.group.children.slice(before), owned };
}
const meshes = root => { const found = []; root.updateMatrixWorld(true); root.traverse(part => part.isMesh && found.push(part)); return found; };
/** Every advert: a flat face with the long reel of pictures on it. */
const faces = ({ boards }) => meshes(boards).filter(({ material }) => material.isMeshBasicMaterial).flatMap(({ geometry }) => {
  const { position, uv } = geometry.attributes, all = [];
  for (let i = 0; i < position.count; i += 6) {
    const box = new THREE.Box3(), across = [];
    for (let k = i; k < i + 6; k++) { box.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, k)); across.push(uv.getX(k)); }
    all.push({ box, from: Math.min(...across), to: Math.max(...across), middle: box.getCenter(new THREE.Vector3()) });
  }
  return all;
});

test('the British league has lit boards on all four sides, two metres clear of the court, with whole adverts on them', () => {
  assert.deepEqual(Object.keys(competitions).filter(boardsAllRound), ['BSBL']);
  const all = faces(hall()), sides = { far: [], near: [], left: [], right: [] };
  for (const face of all) sides[Math.abs(face.middle.z) > 9.2 ? face.middle.z < 0 ? 'far' : 'near' : face.middle.x < 0 ? 'left' : 'right'].push(face);
  assert.deepEqual(Object.values(sides).map(({ length }) => length), [6, 8, 4, 4]);
  for (const { box, from, to } of all) {
    assert.ok(Math.min(Math.abs(box.min.x), Math.abs(box.max.x)) > 16 || Math.min(Math.abs(box.min.z), Math.abs(box.max.z)) > 9.2, 'clear of the lines');
    assert.ok(Math.abs(to - from - .125) < .001 && Math.abs(from * 8 - Math.round(from * 8)) < .001, `one whole advert from ${from}`);
  }
  // The stands stand well clear of the basket, and substitutes have a way through beside the table.
  assert.ok([...sides.left, ...sides.right].every(({ box }) => box.min.z > 1.4 || box.max.z < -1.4));
  assert.ok(sides.far.every(({ box }) => box.min.x > 4 || box.max.x < -4));
});

test('the adverts hold still, then move on together by whole pictures', () => {
  const { boards, courtside } = hall(), map = meshes(boards).find(({ material }) => material.isMeshBasicMaterial).material.map;
  const at = time => { courtside.update(time); return map.offset.x; };
  assert.equal(at(2), at(7.9));
  assert.ok(Math.abs((at(10) - at(2) + 1) % 1 - .25) < 1e-9);
  const plain = hall({ ring: false }), still = meshes(plain.boards).find(({ material }) => material.isMeshBasicMaterial).material.map;
  plain.courtside.update(2); const first = still.offset.x; plain.courtside.update(30);
  assert.equal(still.offset.x, first, 'boards in other leagues do not move');
});

test('every substitute has a chair, behind the boards in Britain and at the side of the court elsewhere', () => {
  for (const ring of [true, false]) {
    const { courtside, built } = hall({ ring }), chairs = built.filter(part => part.isInstancedMesh && part.count === 24);
    assert.equal(chairs.length, 3, 'seat, top and legs');
    const places = Array.from({ length: 24 }, (_, i) => { const m = new THREE.Matrix4(); chairs[0].getMatrixAt(i, m); return new THREE.Vector3().setFromMatrixPosition(m); });
    const bench = courtside.people.filter(person => person.kitted && !person.job);
    assert.equal(bench.length, 20);
    for (const { at, side } of bench) {
      assert.ok(places.some(place => place.distanceTo(at) < .05), 'on a chair');
      assert.equal(Math.sign(at.x), -side, 'on their own side of the table');
      assert.ok(at.z < (ring ? -10 : -9.5));
    }
    for (const [i, place] of places.entries()) for (const other of places.slice(i + 1)) assert.ok(place.distanceTo(other) > .6);
  }
  // Dark clubs get lighter warm-up tops, or their bench is a row of shadows.
  assert.ok(!hall().courtside.people.some(({ shirt }) => shirt === colours.away));
});

test('nobody at work stands on the court, in a basket or on somebody else', () => {
  for (const ring of [true, false]) for (const [grade, level, cameras] of [[0, 1, 1], [1, 4, 4], [2, 5, 7], [3, 8, 9], [4, 10, 10]]) {
    const { courtside: { people }, seating } = hall({ grade, level, cameras, ring }), name = JSON.stringify({ ring, grade });
    assert.ok(people.every(({ at: { x, z } }) => Math.abs(x) > 14.8 || Math.abs(z) > 8.5), name);
    assert.ok(people.every(({ at: { x, z } }) => Math.abs(x) < 14.4 || Math.abs(z) > 1.2), name + ' clear of the stand');
    for (const [i, { at }] of people.entries()) for (const other of people.slice(i + 1)) assert.ok(at.distanceTo(other.at) > .42, `${name} ${at.toArray()} / ${other.at.toArray()}`);
    for (const { at } of people) assert.ok(!seating.people.some(fan => fan.at.distanceTo(at) < .4), name + ' ' + at.toArray());
  }
});

test('stands grow with every level bought and hold the crowd that paid', () => {
  const crowd = (level, filled) => hall({ grade: level < 5 ? 1 : 3, level, filled }).seating.people.filter(({ job }) => !job).length;
  const full = Array.from({ length: 10 }, (_, i) => crowd(i + 1, 1));
  for (let i = 1; i < 10; i++) assert.ok(full[i] > full[i - 1], full.join());
  assert.equal(crowd(6, 0), 0);
  assert.ok(Math.abs(crowd(6, .4) / full[5] - .4) < .04);
  // From the bowl's first level the far corners are filled, with a way out beneath each.
  assert.equal(hall({ grade: 3, level: 6 }).seating.tunnels.length, 2);
  assert.equal(hall({ grade: 1 }).seating.tunnels.length, 0);
});

test('each league plays with a ball in the style of its real counterpart, marked with its own name', () => {
  const [british, american, college, european] = ['BSBL', 'NABL', 'college', 'ECL'].map(ballFor);
  assert.deepEqual([british.panels, american.panels, college.panels, european.panels], [12, 8, 8, 8]);
  assert.notEqual(british.band, british.hide, 'two colours');
  assert.equal(american.band, american.hide);
  for (const league of Object.keys(competitions)) assert.equal(ballFor(league).mark, league);
  assert.equal(college.mark, 'COLLEGE');
  assert.doesNotMatch(JSON.stringify([...Object.keys(competitions), 'college'].map(ballFor)), /molten|wilson|spalding|nba|fiba|ncaa/i);
});
