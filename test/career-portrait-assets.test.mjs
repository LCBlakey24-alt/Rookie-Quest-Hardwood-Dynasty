import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

const base = new URL('../public/art/portraits/reserve/', import.meta.url);
const geometry = JSON.parse(readFileSync(new URL('../src/data/studioGeometry.json', import.meta.url), 'utf8'));
const controls = JSON.parse(readFileSync(new URL('../scripts/portrait-landmarks.json', import.meta.url), 'utf8'));

function webp(path) {
  const bytes = readFileSync(new URL(path, base));
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', path);
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', path);
  assert.equal(bytes.toString('ascii', 12, 16), 'VP8X', path);
  assert.ok(bytes[20] & 0x10, path + ' is missing alpha');
  return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1,
    hash: createHash('sha256').update(bytes).digest('hex') };
}

test('every version-one studio template ships with full and compact transparent art and registered feature patches', () => {
  assert.equal(geometry.length, 24);
  const hashes = new Set();
  for (const [i, g] of geometry.entries()) {
    const key = String(i + 1).padStart(2,'0');
    const source = webp(key+'.webp');
    const thumb = webp('compact/'+key+'.webp');
    assert.deepEqual([source.width,source.height],[g.width,660]);
    assert.deepEqual([thumb.width,thumb.height],[Math.round(g.width*144/660),144]);
    assert.ok(!hashes.has(source.hash), 'Duplicate master '+key);
    hashes.add(source.hash);
    const p = controls[key];
    assert.ok(p.leftEye[0] < p.rightEye[0] && g.eyeY < g.noseY && g.noseY < g.mouthY && g.mouthY < g.chinY);
    for (const [x,y,w,h] of [g.eyes,g.nose,g.mouth]) {
      assert.ok(w>0 && h>0 && x>=0 && y>=0 && x+w<=g.width && y+h<=g.height, key);
    }
    const atlas = webp(key+'-features.webp');
    const small = webp('compact/'+key+'-features.webp');
    assert.equal(atlas.width, Math.max(g.eyes[2],g.nose[2],g.mouth[2]));
    assert.equal(atlas.height,2*(g.eyes[3]+g.nose[3]+g.mouth[3]));
    assert.ok(Math.abs(small.width-atlas.width*144/660)<=.51 && Math.abs(small.height-atlas.height*144/660)<=.51);
    // The third-donor atlas holds one extra variant of each feature.
    const extra = webp(key+'-features2.webp');
    const extraSmall = webp('compact/'+key+'-features2.webp');
    assert.equal(extra.width, atlas.width);
    assert.equal(extra.height, g.eyes[3]+g.nose[3]+g.mouth[3]);
    assert.ok(Math.abs(extraSmall.width-extra.width*144/660)<=.51 && Math.abs(extraSmall.height-extra.height*144/660)<=.51);
  }
});
