import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const folder = new URL('../public/models/', import.meta.url);
const types = { int16: Int16Array, int8: Int8Array, uint16: Uint16Array, uint8: Uint8Array };
const model = name => {
  const header = JSON.parse(readFileSync(new URL(name + '.json', folder), 'utf8')), data = readFileSync(new URL(name + '.bin', folder));
  const bytes = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  return { header, size: data.length, array: part => { const { at, count, type } = header.arrays[part]; return new types[type](bytes, at, count); } };
};
const { header, array } = model('athlete');
const points = header.arrays.position.count / 3;
const source = name => readFileSync(new URL('../src/court3d/' + name, import.meta.url), 'utf8');

test('the 3D people are one complete set of files, and every one of them is used', () => {
  assert.deepEqual(readdirSync(folder).sort(), ['athlete-dark.webp', 'athlete-hair.webp', 'athlete-light.webp', 'athlete.bin', 'athlete.json', 'crowd.bin', 'crowd.json',
    'official-college.webp', 'official-folds.webp', 'official-pro.webp', 'official-world.webp', 'official.bin', 'official.json']);
  for (const { header, size } of [model('athlete'), model('crowd'), model('official')]) {
    let end = 0;
    for (const [name, { at, count, type }] of Object.entries(header.arrays)) {
      assert.equal(at, end, name + ' starts where the last array stopped');
      end = at + Math.ceil(count * types[type].BYTES_PER_ELEMENT / 4) * 4;
    }
    assert.equal(end, size);
  }
  for (const file of ['athlete-dark', 'athlete-light', 'athlete-hair', 'official-world', 'official-college', 'official-pro', 'official-folds']) {
    const picture = readFileSync(new URL(file + '.webp', folder));
    assert.equal(picture.toString('latin1', 0, 4) + picture.toString('latin1', 8, 12), 'RIFFWEBP');
  }
});

test('every point of the 3D player has a place, a direction, a joint and a part', () => {
  const each = { position: 3, normal: 3, uv: 2, bone: 4, weight: 4, part: 1, scalp: 1, beard: 1, shade: 1, under: 1 };
  for (const [name, size] of Object.entries(each)) assert.equal(header.arrays[name].count, points * size, name);
  assert.ok(array('index').every(i => i < points));
  assert.equal(header.arrays.index.count % 3, 0);
  assert.ok(array('bone').every(bone => bone < header.bones.length));
  assert.ok(array('part').every(part => part < header.parts.length));
  const weight = array('weight');
  for (let i = 0; i < points; i++) assert.equal(weight[i * 4] + weight[i * 4 + 1] + weight[i * 4 + 2] + weight[i * 4 + 3], 255, 'point ' + i);
});

test('the 3D player is two metres tall, stands on the floor and has the joints the game moves', () => {
  const { scale } = header.arrays.position, height = array('position').filter((_, i) => i % 3 === 1).map(Number);
  const [low, high] = height.reduce(([a, b], n) => [Math.min(a, n), Math.max(b, n)], [Infinity, -Infinity]);
  assert.ok(Math.abs(low * scale) < .002 && Math.abs(high * scale - 2) < .05, `${low * scale} to ${high * scale}`);
  const names = header.bones.map(({ name }) => name), limbs = source('athleteModel.ts').match(/type Limb = ([^;]+);/)[1].match(/\w+/g), trunk = source('athleteModel.ts').match(/type Trunk = ([^;]+);/)[1].match(/\w+/g);
  assert.deepEqual([...names].sort(), [...trunk, ...limbs.flatMap(limb => [limb + 'L', limb + 'R'])].sort());
  // Left is +x, and both sides match.
  for (const limb of limbs) {
    const [left, right] = ['L', 'R'].map(end => header.bones.find(({ name }) => name === limb + end).at);
    assert.ok(left[0] > 0 && Math.abs(left[0] + right[0]) < .01 && Math.abs(left[1] - right[1]) < .01, limb);
  }
});

test('every build and face the game asks for is in the file', () => {
  const asked = new Set([...source('looks.ts').matchAll(/\bface\d\b/g), ...source('physique.ts').match(/type Shape = ([^;]+);/)[1].matchAll(/\w+/g)].map(([name]) => name));
  assert.ok(asked.size >= 8, [...asked].join());
  for (const name of asked) assert.equal(header.arrays['shape:' + name]?.count, points * 3, name);
  assert.deepEqual(header.builds, ['base', 'power', 'thin', 'soft', 'cut', 'mass']);
});

test('the kit is whole, has been hung on every build, and carries a net for its loose cloth', () => {
  const cloth = header.arrays['kit:position'].count / 3, { nets, rings, round } = header.net;
  const each = { uv: 2, bone: 4, weight: 4, shade: 1, spot: 3 };
  for (const [name, size] of Object.entries(each)) assert.equal(header.arrays['kit:' + name].count, cloth * size, name);
  for (const build of header.builds.slice(1)) assert.equal(header.arrays['kit:shape:' + build].count, cloth * 3, build);
  assert.ok(array('kit:index').every(i => i < cloth) && header.arrays['kit:index'].count % 3 === 0);
  const weight = array('kit:weight'), bone = array('kit:bone'), names = header.bones.map(({ name }) => name);
  for (let i = 0; i < cloth; i++) {
    const four = [...weight.subarray(i * 4, i * 4 + 4)];
    assert.equal(four.reduce((sum, n) => sum + n, 0), 255, 'point ' + i);
    assert.ok(four.every((n, k) => n || four.slice(k).every(rest => !rest)), 'joints that do not pull come last');
    // A vest never follows an elbow, nor shorts a shin.
    for (let k = 0; k < 4; k++) if (four[k]) assert.match(names[bone[i * 4 + k]], /^(hips|spine|chest|neck|clavicle.|deltoid.|humerus.|shoulder.|seat.|thigh.|patella.)$/);
  }
  assert.equal(header.arrays['kit:net'].count, nets * rings * round);
  assert.equal(header.arrays['kit:room'].count, nets * rings * round);
  assert.ok(array('kit:net').every(i => i < cloth) && array('kit:room').every(n => n >= 3), 'the net starts clear of the skin');
  const spot = array('kit:spot');
  for (let i = 0; i < cloth; i++) assert.ok(spot[i * 3] <= 240 && spot[i * 3 + 1] <= (rings - 1) * 30 && spot[i * 3 + 2] < nets, 'point ' + i);
  // Skin that is never drawn lies behind cloth: not on the arms, the neck, the head or the lower legs.
  const under = array('under'), position = array('position'), { scale } = header.arrays.position;
  for (let i = 0; i < points; i++) if (under[i]) { const y = position[i * 3 + 1] * scale; assert.ok(y > .8 && y < 1.65 && Math.abs(position[i * 3] * scale) < .3, 'point ' + i); }
});

test('every spectator can sit, lean in and stand up to cheer, and is light enough to fill an arena', () => {
  const { header, array } = model('crowd'), figures = source('crowd.ts').match(/const figures = \[([^\]]+)\]/)[1].match(/\w+/g);
  assert.deepEqual(header.people, figures);
  for (const figure of figures) for (const [level, most] of [['deep', 200], ['far', 650], ['near', 1800]]) {
    const name = `${figure}:${level}`, index = array(name + ':index'), points = header.arrays[name + ':cloth'].count / 2;
    assert.ok(index.length % 3 === 0 && index.length / 3 <= most, `${name} has ${index.length / 3} triangles`);
    assert.ok(index.every(i => i < points), name);
    assert.ok(array(name + ':cloth').every((n, i) => i % 2 || n % 40 === 0 && n / 40 < header.cloth.length), name);
    const top = Object.fromEntries(['sit', 'lean', 'cheer'].map(pose => {
      const { count, scale } = header.arrays[`${name}:${pose}`], height = array(`${name}:${pose}`).filter((_, i) => i % 3 === 1);
      assert.equal(count, points * 3, `${name} ${pose}`);
      assert.equal(header.arrays[`${name}:${pose}:normal`].count, points * 3, `${name} ${pose}`);
      assert.ok(Math.min(...height) === 0, `${name} ${pose} has feet on the floor`);
      return [pose, Math.max(...height) * scale];
    }));
    assert.ok(top.lean < top.sit && top.sit < 1.5 && top.cheer > 1.9, name + JSON.stringify(top));
  }
  // People at work round the court: on their feet, or kneeling with a camera.
  for (const figure of figures) {
    const cloth = array(figure + ':work:cloth'), points = cloth.length / 2, hands = {};
    for (const pose of ['stand', 'clasp', 'fold', 'hips', 'call', 'operate', 'kneel']) {
      const { count, scale } = header.arrays[`${figure}:work:${pose}`], at = array(`${figure}:work:${pose}`), height = at.filter((_, i) => i % 3 === 1), top = Math.max(...height) * scale;
      assert.equal(count, points * 3, `${figure} ${pose}`);
      assert.ok(Math.min(...height) === 0 && (pose === 'kneel' ? top < 1.45 : top > 1.5), `${figure} ${pose} ${top}`);
      // Bare skin below the chin is a hand: how far out to the side, how high and how far in front the two of them reach.
      if (pose === 'operate' || pose === 'kneel') continue;
      const skin = [...Array(points).keys()].filter(i => cloth[i * 2] === 40 && at[i * 3 + 1] * scale < top - .42), reach = k => skin.map(i => at[i * 3 + k] * scale);
      assert.ok(skin.length > 20, `${figure} ${pose} has hands`);
      hands[pose] = { wide: Math.max(...reach(0).map(Math.abs)), low: Math.min(...reach(1)), high: Math.max(...reach(1)), front: Math.min(...reach(2)), tall: top };
    }
    // A coach folds their arms, puts their hands on their hips and applauds. Nobody stands with their arms held out from their sides.
    const { stand, clasp, fold, hips, call } = hands, say = JSON.stringify(hands);
    for (const pose of [clasp, fold, call]) assert.ok(pose.wide < .25 && pose.front > .02, figure + say);
    assert.ok(clasp.high < .6 * clasp.tall && fold.low > .6 * fold.tall && fold.high < .82 * fold.tall && call.low > .64 * call.tall && call.front > fold.front, figure + say);
    assert.ok(hips.wide < .34 && hips.low > .48 * hips.tall && hips.high < .66 * hips.tall, figure + say);
    assert.ok(stand.wide < .36 && stand.high < .58 * stand.tall, figure + say);
  }
});

test('a referee is the same figure in a shirt and trousers, with fingers that move one by one', () => {
  const { header: file, array } = model('official'), worn = file.arrays.position.count / 3, joints = [...header.bones.map(({ name }) => name), ...file.bones.map(({ name }) => name)];
  assert.deepEqual(file.bones.map(({ name }) => name).sort(), ['L', 'R'].flatMap(end => ['thumb', 'index', 'middle', 'ring', 'little'].flatMap(finger => [finger + end, finger + 'Tip' + end])).sort());
  for (const [name, size] of Object.entries({ uv: 2, bone: 4, weight: 4, shade: 1 })) assert.equal(file.arrays[name].count, worn * size, name);
  for (const build of header.builds.slice(1)) assert.equal(file.arrays['shape:' + build].count, worn * 3, build);
  assert.ok(array('index').every(i => i < worn) && file.arrays.index.count % 3 === 0);
  // The skin that is left is part of the players' own, and only their hands follow different joints.
  assert.ok(array('bare').every(i => i < points) && file.arrays.bare.count % 3 === 0 && file.arrays.bare.count < header.arrays.index.count);
  const spots = array('hand:point');
  assert.ok(spots.length > 500 && spots.every(i => i < points));
  for (const [bones, weights, count] of [['bone', 'weight', worn], ['hand:bone', 'hand:weight', spots.length]]) {
    const bone = array(bones), weight = array(weights);
    for (let i = 0; i < count; i++) {
      assert.equal(weight[i * 4] + weight[i * 4 + 1] + weight[i * 4 + 2] + weight[i * 4 + 3], 255, `${bones} ${i}`);
      for (let k = 0; k < 4; k++) assert.ok(bone[i * 4 + k] < joints.length);
    }
  }
  // A number in the middle of the back lands on the shirt's picture.
  assert.ok(file.back[4] > 0 && file.back[4] < 1 && file.back[5] > 0 && file.back[5] < 1);
});
