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
  assert.deepEqual(readdirSync(folder).sort(), ['athlete-dark.webp', 'athlete-hair.webp', 'athlete-light.webp', 'athlete.bin', 'athlete.json', 'crowd.bin', 'crowd.json']);
  for (const { header, size } of [model('athlete'), model('crowd')]) {
    let end = 0;
    for (const [name, { at, count, type }] of Object.entries(header.arrays)) {
      assert.equal(at, end, name + ' starts where the last array stopped');
      end = at + Math.ceil(count * types[type].BYTES_PER_ELEMENT / 4) * 4;
    }
    assert.equal(end, size);
  }
  for (const file of ['dark', 'light', 'hair']) {
    const picture = readFileSync(new URL(`athlete-${file}.webp`, folder));
    assert.equal(picture.toString('latin1', 0, 4) + picture.toString('latin1', 8, 12), 'RIFFWEBP');
  }
});

test('every point of the 3D player has a place, a direction, a joint and a part', () => {
  const each = { position: 3, normal: 3, uv: 2, bone: 4, weight: 4, part: 1, scalp: 1, beard: 1 };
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
  assert.deepEqual(header.girth.builds, ['base', 'power', 'thin', 'soft', 'cut', 'mass']);
  const { rows, turns, builds } = header.girth, { columns, climb } = header.drape;
  assert.equal(header.arrays.girth.count, builds.length * 2 * rows * turns);
  assert.equal(header.arrays.drape.count, builds.length * 2 * columns * 2 * climb);
});

test('every spectator can sit, lean in and stand up to cheer, and is light enough to fill an arena', () => {
  const { header, array } = model('crowd'), figures = source('crowd.ts').match(/const figures = \[([^\]]+)\]/)[1].match(/\w+/g);
  assert.deepEqual(header.people, figures);
  for (const figure of figures) for (const [level, most] of [['far', 650], ['near', 1800]]) {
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
});
