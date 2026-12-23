import * as THREE from 'three';
import type { Actor, Vec } from '../game/courtStage';
import { parentBone, stemOf, type Bone, type End, type Model } from './athleteModel';
import { physiqueOf, type Measured, type Physique } from './physique';

// One player: the shared figure in this player's own proportions, face and colours, wearing their club's kit. The model is
// two metres tall, faces +z and its right hand is on the -x side. At rest every limb hangs straight down.

/** Hair and beards are their own small mesh, so one body serves every player. */
export type HairCut = 'bald' | 'buzz' | 'short' | 'crop' | 'curls' | 'afro' | 'long' | 'locs' | 'braids' | 'bun';
export type Beard = 'none' | 'light' | 'moustache' | 'full';
export type Look = {
  skin: string; hair: string; beardColour: string; cut: HairCut; beard: Beard; under: string; shoe: string; sole: string; sock: string;
  /** Arm sleeves and knee pads, each worn or left as bare skin. */
  sleeveL?: string; sleeveR?: string; kneeL?: string; kneeR?: string;
  /** Shares of the other faces, by name. */
  face: Record<string, number>;
};

type Weight = [Bone, number][];
type Vertex = { x: number; y: number; z: number; u: number; v: number; w: Weight };
const { lerp, clamp, smoothstep } = THREE.MathUtils;

/** The way each point of a surface faces. Points in one place face one way, so a seam in the picture never shows. */
function facing(position: ArrayLike<number>, index: ArrayLike<number>, weld: Uint32Array) {
  const sum = new Float32Array(position.length), out = new Float32Array(position.length);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [index[t], index[t + 1], index[t + 2]]) { const w = weld[i] * 3; sum[w] += nx; sum[w + 1] += ny; sum[w + 2] += nz; }
  }
  for (let i = 0; i < weld.length; i++) {
    const w = weld[i] * 3, length = Math.hypot(sum[w], sum[w + 1], sum[w + 2]) || 1;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = sum[w + k] / length;
  }
  return out;
}

type Joints = Model['joints'];
/** The figure's joints moved to one player's proportions, and a way to carry skin, hair or cloth along with them. */
function proportioned(model: Model, { shoulder, upper, fore, hand, trunk, leg, head }: Physique) {
  const neck = (1 + head) / 2, sides: Vec = [1, trunk, 1], arm: Vec = [1, upper, 1], forearm: Vec = [1, fore, 1], palm: Vec = [hand, hand, hand], limb: Vec = [1, leg, 1], foot: Vec = [1, 1, 1];
  // How much longer, wider and deeper each part is, measured along the limb it belongs to.
  const size: Record<ReturnType<typeof stemOf>[0], Vec> = {
    hips: sides, spine: sides, chest: sides, neck: [neck, trunk, neck], head: [head, head, head], clavicle: [shoulder, trunk, 1],
    deltoid: arm, humerus: arm, shoulder: arm, olecranon: [1, (upper + fore) / 2, 1], elbow: forearm, twist: forearm, cuff: forearm,
    wrist: palm, fingers: palm, tips: palm, seat: limb, thigh: limb, patella: limb, knee: limb, ankle: foot, toe: foot,
  };
  const joints: Joints = new Map(), moves = new Map<Bone, THREE.Matrix4>();
  for (const name of model.chain) {
    const { at, turn } = model.joints.get(name)!, above = parentBone(name), place = above ? at.clone().applyMatrix4(moves.get(above)!) : at.clone();
    joints.set(name, { at: place, turn });
    const [x, y, z] = size[stemOf(name)[0]];
    moves.set(name, new THREE.Matrix4().makeTranslation(place).multiply(turn).multiply(new THREE.Matrix4().makeScale(x, y, z))
      .multiply(turn.clone().transpose()).multiply(new THREE.Matrix4().makeTranslation(at.clone().negate())));
  }
  const flat = model.order.map(name => moves.get(name)!.elements);
  const carry = (points: ArrayLike<number>, bone: ArrayLike<number>, weight: ArrayLike<number>) => {
    const out = new Float32Array(points.length);
    for (let i = 0; i * 3 < points.length; i++) {
      const x = points[i * 3], y = points[i * 3 + 1], z = points[i * 3 + 2];
      for (let k = 0; k < 4; k++) {
        const share = weight[i * 4 + k];
        if (!share) continue;
        const m = flat[bone[i * 4 + k]];
        for (let axis = 0; axis < 3; axis++) out[i * 3 + axis] += share * (m[axis] * x + m[4 + axis] * y + m[8 + axis] * z + m[12 + axis]);
      }
    }
    return out;
  };
  return { joints, carry };
}
type Carry = ReturnType<typeof proportioned>['carry'];
/** Move a garment or a head of hair, sewn on the shared figure, to where it sits on this player. */
function refit(geometry: THREE.BufferGeometry, carry: Carry) {
  const place = geometry.getAttribute('position');
  place.array.set(carry(place.array, geometry.getAttribute('skinIndex').array, geometry.getAttribute('skinWeight').array));
  return geometry;
}

/** Vertices that share a place share a direction, so a seam in the picture never shows as a crease. */
function smooth(geometry: THREE.BufferGeometry) {
  geometry.computeVertexNormals();
  const at = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), sums = new Map<string, THREE.Vector3>();
  const key = (i: number) => [at.getX(i), at.getY(i), at.getZ(i)].map(n => Math.round(n * 1e4)).join();
  for (let i = 0; i < at.count; i++) {
    const sum = sums.get(key(i)) ?? new THREE.Vector3();
    sums.set(key(i), sum.add(new THREE.Vector3().fromBufferAttribute(normal, i)));
  }
  for (let i = 0; i < at.count; i++) {
    const { x, y, z } = sums.get(key(i))!.clone().normalize();
    normal.setXYZ(i, x, y, z);
  }
  return geometry;
}

// The kit pictures are 280 × 640 with the vest above the shorts. The front fills the left half of the sheet.
const sheet = (u: number, v: number, back: boolean): [number, number] => [(back ? .5 : 0) + u * .5, 1 - v];
// Where the cloth ends in the artwork, as [row, half-width] in pixels. Every club's kit is cut to this one outline.
const profile = (points: [number, number][]) => (row: number) => {
  const next = points.findIndex(([y]) => y >= row);
  if (next <= 0) return points[next ? points.length - 1 : 0][1];
  const [y0, a] = points[next - 1], [y1, b] = points[next];
  return a + (b - a) * (row - y0) / (y1 - y0);
};
const vestEdge = profile([[128, 95.5], [160, 90], [192, 87], [224, 86], [256, 90], [288, 93], [326, 95]]);
const shortsEdge = profile([[368, 87], [384, 93], [400, 97.5], [432, 104], [464, 109], [496, 114], [528, 118], [560, 121.5], [592, 124], [612, 126]]);
const insideLeg = profile([[510, 0], [528, 4], [560, 8], [592, 12.5], [612, 15]]);
// The shoulder seam in the artwork, as [half-width, row].
const seam = profile([[0, 17], [20, 15], [40, 10], [45, 9.5], [50, 12], [60, 16.5], [70, 19.5], [75, 21], [100, 23]]);
const vestHem = 1.07, waist = 1.155, hem = .648;

/** The kit, cut to hang just outside one build. */
function tailor(model: Model, build: Physique['build'], skin: Float32Array) {
  const vertices: Vertex[] = [], index: number[] = [];
  const others = Object.entries(build).filter(([name]) => name !== 'defined'), own = 1 - others.reduce((sum, [, share]) => sum + share, 0);
  const girth = (leg: boolean, y: number, angle: number) => others.reduce((sum, [name, share]) => sum + share * model.girth(name, leg, y, angle), own * model.girth('base', leg, y, angle));
  const { armpit } = model;
  /** A sheet of cloth: `rows` of `columns` points, joined to their neighbours. Front and back are separate pictures, so each is its own sheet. */
  const sew = (rows: Vertex[][], back: boolean) => {
    const first = vertices.length, wide = rows[0].length;
    vertices.push(...rows.flat());
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < wide - 1; i++) {
      const a = first + r * wide + i, b = a + wide;
      index.push(...back ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1]);
    }
  };
  const span = (count: number, from = 0, to = 1) => Array.from({ length: count + 1 }, (_, i) => lerp(from, to, i / count));
  /** Walks round part of the body at one height, from one angle to another, by the length of cloth used. */
  const walk = (radius: (angle: number) => number, from: number, to: number, middle = 0) => {
    const path = span(20, from, to).map(angle => { const r = radius(angle); return [middle + Math.cos(angle) * r, .01 + Math.sin(angle) * r]; }), gone = [0];
    for (let i = 1; i < path.length; i++) gone.push(gone[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const length = gone[gone.length - 1];
    return { length, at: (share: number) => {
      const far = clamp(share, 0, 1) * length, next = Math.max(1, gone.findIndex(n => n >= far - 1e-9)), t = (far - gone[next - 1]) / (gone[next] - gone[next - 1]);
      return [lerp(path[next - 1][0], path[next][0], t), lerp(path[next - 1][1], path[next][1], t)];
    } };
  };
  /** Print keeps its true width across the front of the body. The plain panel at the side takes up the rest. */
  const spread = (px: number, edge: number, length: number, dot: number) => px * dot / length + (1 - edge * dot / length) * (px / edge) ** 5;
  const mix = (y: number, stops: [number, Bone][]): Weight => {
    const next = stops.findIndex(([height]) => height <= y);
    if (next <= 0) return [[stops[next ? stops.length - 1 : 0][1], 1]];
    const [high, a] = stops[next - 1], [low, b] = stops[next], t = (high - y) / (high - low);
    return [[a, 1 - t], [b, t]];
  };
  /** Loose cloth never lies perfectly flat: soft creases that deepen towards the hem. */
  const crease = (angle: number, y: number, seed: number) => Math.sin(angle * 5 + y * 13 + seed) * .45 + Math.sin(angle * 9 - y * 21 + seed * 2.3) * .33 + Math.sin(angle * 14 + y * 9 + seed * 3.1) * .22;
  const ellipse = (rx: number, rz: number, angle: number) => rx * rz / Math.hypot(rz * Math.cos(angle), rx * Math.sin(angle));

  // Cloth over the shoulders lies on the skin nearest to it, and moves with that skin.
  const trunk = Array.from({ length: skin.length / 3 }, (_, i) => i).filter(i => skin[i * 3 + 1] > 1.24 && skin[i * 3 + 1] < 1.72);
  const nearest = (vertex: Vertex): Weight => {
    const { x, y, z, w } = vertex;
    if (y < 1.3) return w;
    let best = Infinity, found = 0;
    for (const i of trunk) {
      const away = (skin[i * 3] - x) ** 2 + (skin[i * 3 + 1] - y) ** 2 + (skin[i * 3 + 2] - z) ** 2;
      if (away < best) { best = away; found = i; }
    }
    const { normal } = model, n = [0, 1, 2].map(k => normal[found * 3 + k]);
    const clear = (x - skin[found * 3]) * n[0] + (y - skin[found * 3 + 1]) * n[1] + (z - skin[found * 3 + 2]) * n[2], lift = Math.max(0, .0085 - clear);
    vertex.x += n[0] * lift; vertex.y += n[1] * lift; vertex.z += n[2] * lift;
    const pull: Weight = [0, 1, 2, 3].map(k => [model.order[model.bone[found * 4 + k]], model.weight[found * 4 + k]]);
    const arm = pull.reduce((sum, [name, share]) => sum + (/^(deltoid|humerus|shoulder|elbow)/.test(name) ? share : 0), 0), keep = Math.min(arm, .45);
    const near: Weight = pull.map(([name, share]) => [name, /^(deltoid|humerus|shoulder|elbow)/.test(name) ? share / Math.max(arm, .001) * keep : share / Math.max(.001, 1 - arm) * (1 - keep)]);
    const blend = smoothstep(y, 1.3, 1.37);
    return [...near.map(([name, share]): [Bone, number] => [name, share * blend]), ...w.map(([name, share]): [Bone, number] => [name, share * (1 - blend)])]
      .sort((a, b) => b[1] - a[1]).slice(0, 4);
  };
  const chestAt = Array.from({ length: 65 }, (_, i) => girth(false, 1.5, i / 64 * Math.PI * 2));
  const vest = (y: number, angle: number) => {
    const body = girth(false, y - .008, angle) + .007;
    // From the chest the cloth falls almost straight, then gathers into the waistband.
    const turn = ((angle / (Math.PI * 2)) % 1 + 1) % 1 * 64, fall = chestAt[Math.round(turn)] * lerp(1, .93, smoothstep(armpit - y, 0, .3));
    const drop = smoothstep(armpit - y, .02, .3), gathered = smoothstep(y, waist - .02, waist + .09);
    return Math.max(body, lerp(body, fall, gathered)) + crease(angle, y, 1) * .0065 * drop * gathered;
  };
  // Above the arms the picture lies flat against the chest and over the shoulder, so its own armholes and collar cut the vest.
  // Below them it reaches round to the side seams.
  const half = .199, dot = half / 95, columns = span(28, -1, 1);
  const over = (x: number, back: boolean, up: number) => {
    const of = (name: string) => model.drape(name, back, x, up), [y0, z0] = of('base').map(n => n * own);
    return others.reduce(([y, z], [name, amount]) => { const [a, b] = of(name); return [y + a * amount, z + b * amount]; }, [y0, z0]);
  };
  for (const back of [false, true]) {
    const side = back ? -1 : 1, paint = (px: number, row: number) => sheet(.5 + side * px / 280, row / 640, back);
    const upper = span(13, 1, 0).map(up => columns.map(t => {
      const px = t * 95, [y, z] = over(t * half, back, up), [crest] = over(t * half, back, 1), [u, v] = paint(px, lerp(128, seam(Math.abs(px)), clamp((y - armpit) / (crest - armpit), 0, 1)));
      return { x: t * half, y, z, u, v, w: [['chest', 1]] as Weight };
    }));
    const start = upper[upper.length - 1];
    const lower = span(16, armpit, vestHem).slice(1).map(y => {
      const drop = (armpit - y) / (armpit - vestHem), edge = lerp(95, vestEdge(128 + drop * 197) - 2, smoothstep(drop, 0, .1)), round = smoothstep(armpit - y, 0, .1);
      const ends = [1, -1].map(s => walk(angle => vest(y, angle), side * Math.PI / 2, s > 0 ? 0 : side * Math.PI));
      return columns.map((t, i) => {
        const px = Math.abs(t) * edge, end = ends[t < 0 ? 1 : 0], [x, z] = end.at(spread(px, edge, end.length, dot)), [u, v] = paint(t * edge, 128 + drop * (197 + (1 - t * t) * 19));
        return { x: lerp(start[i].x, x, round), y, z: lerp(start[i].z, z, round), u, v, w: mix(y, [[1.42, 'chest'], [1.27, 'spine'], [1.13, 'hips']]) };
      });
    });
    const cloth = [...upper, ...lower];
    for (const vertex of cloth.flat()) vertex.w = nearest(vertex);
    sew(cloth, back);
  }

  // The shorts start as one ring round the hips and part into two legs at the crotch.
  const rowOf = (y: number) => 353 + (waist - y) / (waist - hem) * 257, crotch = .94;
  const { at: hip } = model.joints.get('thighL')!, { at: knee } = model.joints.get('kneeL')!;
  const seat = (y: number, angle: number) => Math.max(vest(Math.max(y, 1.03), angle) + .007, girth(false, Math.max(y, 1), angle) + .012, ellipse(.178, .135, angle)) + crease(angle, y, 4) * .004 * smoothstep(waist - y, .05, .15);
  for (const back of [false, true]) for (const s of [1, -1]) {
    const side = back ? -1 : 1, name: Bone = s > 0 ? 'thighL' : 'thighR', shin: Bone = s > 0 ? 'kneeL' : 'kneeR', other: Bone = s > 0 ? 'thighR' : 'thighL';
    const rows = span(20, waist, hem).map(y => {
      const row = rowOf(y), outer = shortsEdge(row) - 3, inner = Math.max(0, insideLeg(row) + 2 * smoothstep(row, 470, 500)), low = smoothstep(1.02 - y, 0, .37);
      const parted = smoothstep(1.05 - y, 0, 1.05 - crotch), middle = s * lerp(hip.x, knee.x, (hip.y - y) / (hip.y - knee.y));
      const hips = walk(angle => seat(y, angle), side * Math.PI / 2, s > 0 ? 0 : side * Math.PI);
      const leg = walk(angle => {
        const flat = s > 0 ? angle : side * Math.PI - angle;
        return Math.max(girth(true, y, flat) + .011, ellipse(lerp(.1, .118, low), lerp(.128, .142, low), flat)) + crease(flat, y, 7 + s) * lerp(.002, .009, low);
      }, s > 0 ? side * Math.PI : 0, s > 0 ? 0 : side * Math.PI, middle);
      const [seam, depth] = leg.at(0), closed = 1 - smoothstep(crotch - y, 0, .07);
      return span(15).map(t => {
        const px = inner + (outer - inner) * t, [hx, hz] = hips.at(spread(outer * t, outer, hips.length, .0021)), [lx, lz] = leg.at(t), inside = (1 - t) ** 3;
        // Both legs meet at one line under the body, so there is never a gap to see through.
        const x = lerp(hx, lx - seam * inside * closed, parted), z = lerp(hz, lz - depth * inside, parted);
        const [u, v] = sheet(.5 + side * s * px / 280, (y < hem + .02 ? row + 4 * (1 - Math.abs(t * 2 - 1)) : row) / 640, back);
        const swing = smoothstep(1.06 - y, 0, .13), own = lerp(1, .5, (1 - smoothstep(t, 0, .4)) * closed), bend = smoothstep(.72 - y, 0, .2);
        return { x, y, z, u, v, w: [['hips', 1 - swing], [name, swing * own * (1 - bend)], [other, swing * (1 - own)], [shin, swing * own * bend]] as Weight };
      });
    });
    sew(rows.map(row => s > 0 ? row : row.reverse()), back);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flatMap(({ x, y, z }) => [x, y, z]), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(vertices.flatMap(({ u, v }) => [u, v]), 2));
  const four = vertices.map(({ w }) => [...w, ...Array.from({ length: 4 }, (): [Bone, number] => ['hips', 0])].slice(0, 4) as Weight);
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(four.flatMap(w => w.map(([name]) => model.order.indexOf(name))), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(four.flatMap(w => { const all = w.reduce((sum, [, share]) => sum + share, 0); return w.map(([, share]) => share / all); }), 4));
  geometry.setIndex(index);
  return geometry;
}

type HairStyle = { weave: Weave; grow: number; layers: number; sides: number; dense: number; painted: number };
/** The hair patterns: fine strands, tight curls, and rows running back over the head. */
export type Weave = 'strands' | 'curls' | 'rows';
// How far each cut stands off the head, how much of that it keeps at the sides, and how solid its paint is underneath.
const styles: Record<Exclude<HairCut, 'bald'>, HairStyle> = {
  buzz: { weave: 'strands', grow: 0, layers: 0, sides: 1, dense: 1, painted: .88 },
  short: { weave: 'strands', grow: .015, layers: 6, sides: .3, dense: 1.1, painted: .95 },
  crop: { weave: 'curls', grow: .02, layers: 8, sides: .14, dense: .95, painted: .96 },
  curls: { weave: 'curls', grow: .027, layers: 9, sides: .5, dense: .9, painted: .97 },
  afro: { weave: 'curls', grow: .052, layers: 12, sides: .85, dense: 1, painted: 1 },
  long: { weave: 'strands', grow: .024, layers: 8, sides: .8, dense: 1.15, painted: 1 },
  locs: { weave: 'curls', grow: .014, layers: 5, sides: .8, dense: 1, painted: 1 },
  braids: { weave: 'rows', grow: .0075, layers: 6, sides: 1, dense: 1, painted: .72 },
  bun: { weave: 'strands', grow: .009, layers: 5, sides: .8, dense: 1.15, painted: 1 },
};

const fullBeard: HairStyle = { weave: 'strands', grow: .0065, layers: 4, sides: 1, dense: 1, painted: .93 };
/** Hair in thin layers over the scalp or the jaw. Each layer out keeps fewer strands, so its edge is soft. */
function hairpiece(model: Model, look: Look, shaped: Float32Array, beard = false) {
  const style = beard ? look.beard === 'full' && fullBeard : look.cut !== 'bald' && styles[look.cut];
  if (!style || !style.layers) return;
  const { weave, grow, layers, sides, dense } = style, { position, normal, uv, index, part, bone, weight, order } = model, scalp = beard ? model.beard : model.scalp;
  const at: number[] = [], out: number[] = [], map: number[] = [], colour: number[] = [], bones: number[] = [], weights: number[] = [], faces: number[] = [];
  const base = new THREE.Color(beard ? look.beardColour : look.hair), root = lerp(.5, .82, base.getHSL({ h: 0, s: 0, l: 0 }).l), points = new Map<number, number>(), triangles: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const three = [index[i], index[i + 1], index[i + 2]];
    if (three.some(n => scalp[n] > .02 && part[n] === 0)) { triangles.push(...three); three.forEach(n => { if (!points.has(n)) points.set(n, points.size); }); }
  }
  const ids = [...points.keys()];
  for (let layer = 1; layer <= layers; layer++) {
    const t = layer / layers, first = at.length / 3, shade = base.clone().multiplyScalar(lerp(root, 1.12, t));
    for (const i of ids) {
      const y = position[i * 3 + 1], z = position[i * 3 + 2], high = smoothstep(y, 1.925, 1.985), full = smoothstep(scalp[i], .1, .7);
      const tall = grow * lerp(sides, 1, high) * full * t;
      for (let k = 0; k < 3; k++) { at.push(shaped[i * 3 + k] + normal[i * 3 + k] * tall); out.push(normal[i * 3 + k]); }
      if (weave === 'rows') map.push(Math.asin(clamp(position[i * 3] / .081, -1, 1)) * 2.1, Math.atan2(y - 1.92, z - .05) * 1.4);
      else { const fine = weave === 'curls' ? 17 : 5.5; map.push(uv[i * 2] * fine, uv[i * 2 + 1] * fine); }
      colour.push(...shade.toArray(), full > .02 ? dense * lerp(1, .5, t) * lerp(.55, 1, full) : 0);
      for (let k = 0; k < 4; k++) { bones.push(bone[i * 4 + k]); weights.push(weight[i * 4 + k]); }
    }
    for (const i of triangles) faces.push(first + points.get(i)!);
  }
  // Locs and a bun hang off the scalp as shapes of their own.
  const lump = (centre: Vec, size: Vec, tilt = 0) => {
    const ball = new THREE.SphereGeometry(1, 7, 6).rotateX(tilt), first = at.length / 3, spots = ball.getAttribute('position');
    for (let i = 0; i < spots.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(spots, i);
      at.push(centre[0] + p.x * size[0], centre[1] + p.y * size[1], centre[2] + p.z * size[2]);
      out.push(...new THREE.Vector3(p.x / size[0], p.y / size[1], p.z / size[2]).normalize().toArray());
      map.push(p.x, p.y); colour.push(...base.clone().multiplyScalar(lerp(.55, 1.05, (p.y + 1) / 2)).toArray(), 9);
      bones.push(order.indexOf('head'), 0, 0, 0); weights.push(1, 0, 0, 0);
    }
    faces.push(...Array.from(ball.index!.array, n => n + first));
    ball.dispose();
  };
  if (!beard && look.cut === 'locs') for (let i = 0; i < 30; i++) {
    const a = Math.PI * (.98 + i / 29 * 1.04), low = i % 3;
    lump([Math.cos(a) * .083, 1.888 - low * .016, .048 + Math.sin(a) * .092], [.0095, .062 + low * .006, .0095]);
  }
  if (!beard && look.cut === 'long') for (let i = 0; i < 17; i++) {
    const a = Math.PI * (1.04 + i / 16 * .92), low = Math.sin(i * 2.4) * .008;
    lump([Math.cos(a) * .076, 1.872 + low, .048 + Math.sin(a) * .088], [.021, .074 + low, .014]);
  }
  if (!beard && look.cut === 'bun') lump([0, 2.008, -.028], [.036, .032, .036]);
  const geometry = new THREE.BufferGeometry();
  const set = (name: string, values: number[], size: number) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  set('position', at, 3); set('normal', out, 3); set('uv', map, 2); set('color', colour, 4); set('skinWeight', weights, 4);
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
  geometry.setIndex(faces);
  return { geometry, weave };
}

/** The top of the head in this player's face, which can be a longer or a rounder one than the figure's own. */
function crownOf({ position, part, shape }: Model, face: Look['face']) {
  const faces = Object.entries(face).map(([name, share]) => ({ share, moves: shape(name) }));
  let crown = 0;
  for (let i = 0; i < part.length; i++) if (!part[i] && position[i * 3 + 1] > 1.9) crown = Math.max(crown, faces.reduce((y, { share, moves }) => y + share * moves[i * 3 + 1], position[i * 3 + 1]));
  return crown;
}

/** The shared figure in one player's build, face and colours, with any sleeves and knee pads laid over the skin. */
function figure(model: Model, look: Look, build: Physique['build'], carry: Carry) {
  const { position, uv, bone, weight, index, part, order, room, plain, scalp, weld } = model, count = part.length;
  const shaped = Float32Array.from(position);
  for (const [name, share] of [...Object.entries(build), ...Object.entries(look.face)]) if (share) model.shape(name).forEach((move, i) => { shaped[i] += move * share; });
  const placed = carry(shaped, bone, weight), normal = facing(placed, index, weld);
  const tint = (value: string) => new THREE.Color(value).multiplyScalar(1 / room);
  const skin = tint(look.skin), shoe = tint(look.shoe), sock = tint(look.sock), eye = new THREE.Color(1, 1, 1).multiplyScalar(1 / (room * 1.4));
  const colour = new Float32Array(count * 3), fuzz = new Float32Array(count * 4);
  const hair = new THREE.Color(look.hair), stubble = new THREE.Color(look.beardColour), second = new THREE.Color(look.sole), brow = hair.clone().multiplyScalar(.7);
  const painted = look.cut === 'bald' ? 0 : styles[look.cut].painted;
  // Fair or grey stubble lets the skin through. Laid on solid it looks like paint.
  const faint = clamp(1 - (stubble.getHSL({ h: 0, s: 0, l: 0 }).l - .12) * 2.2, .42, 1);
  /** What the hair picture means at this point: a second colour, and how strongly it is laid on. */
  const inkAt = (i: number): [THREE.Color, number] => {
    const x = Math.abs(position[i * 3]), y = position[i * 3 + 1], z = position[i * 3 + 2];
    if (part[i]) return [second, part[i] === 2 ? 1 : 0];
    if (z > .1 && y > 1.893 && y < 1.944 && x < .066) return [brow, .82];
    if (y > 1.893 || z < .062 || scalp[i] > .3) return [hair, painted];
    if (look.beard === 'full') return [stubble, .93 * faint];
    if (look.beard === 'light') return [stubble, (z > .125 && x < .045 ? .6 : .3) * faint];
    return [stubble, look.beard === 'moustache' && y > 1.832 && x < .04 ? .85 * faint : 0];
  };
  for (let i = 0; i < count; i++) {
    [skin, eye, shoe, sock][part[i]].toArray(colour, i * 3);
    const [ink, strength] = inkAt(i);
    ink.toArray(fuzz, i * 4);
    fuzz[i * 4 + 3] = strength;
  }
  const worn = { at: [] as number[], normal: [] as number[], uv: [] as number[], bone: [] as number[], weight: [] as number[], colour: [] as number[], index: [] as number[] };
  /** How far along a limb a point lies: 0 at the upper joint, 1 at the lower one. */
  const along = (i: number, from: Bone, to: Bone) => {
    const a = model.joints.get(from)!.at, b = model.joints.get(to)!.at, line = b.clone().sub(a);
    return new THREE.Vector3().fromArray(position, i * 3).sub(a).dot(line) / line.lengthSq();
  };
  const wear = (value: string | undefined, bones: Bone[], covers: (i: number) => boolean) => {
    if (!value) return;
    const own = new Set(bones.map(name => order.indexOf(name))), copy = new Map<number, number>(), paint = tint(value);
    const on = (i: number) => part[i] === 0 && own.has(bone[i * 4]) && covers(i);
    for (let t = 0; t < index.length; t += 3) {
      const three = [index[t], index[t + 1], index[t + 2]];
      if (!three.every(on)) continue;
      for (const i of three) {
        if (!copy.has(i)) {
          copy.set(i, count + worn.at.length / 3);
          for (let k = 0; k < 3; k++) { worn.at.push(placed[i * 3 + k] + normal[i * 3 + k] * .0028); worn.normal.push(normal[i * 3 + k]); }
          worn.uv.push(...plain); worn.colour.push(...paint.toArray());
          for (let k = 0; k < 4; k++) { worn.bone.push(bone[i * 4 + k]); worn.weight.push(weight[i * 4 + k]); }
        }
        worn.index.push(copy.get(i)!);
      }
    }
  };
  for (const end of ['L', 'R'] as const) {
    wear(look[`sleeve${end}`], [`humerus${end}`, `shoulder${end}`, `olecranon${end}`, `elbow${end}`, `twist${end}`, `cuff${end}`], i => along(i, `elbow${end}`, `wrist${end}`) < .93 && along(i, `shoulder${end}`, `elbow${end}`) > .55);
    wear(look[`knee${end}`], [`thigh${end}`, `patella${end}`, `knee${end}`], i => Math.abs(position[i * 3 + 1] - .6) < .105);
  }
  const geometry = new THREE.BufferGeometry();
  const join = (a: ArrayLike<number>, b: number[]) => { const all = new Float32Array(a.length + b.length); all.set(a); all.set(b, a.length); return all; };
  geometry.setAttribute('position', new THREE.BufferAttribute(join(placed, worn.at), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(join(normal, worn.normal), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(join(uv, worn.uv), 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(join(colour, worn.colour), 3));
  geometry.setAttribute('fuzz', new THREE.BufferAttribute(join(fuzz, worn.at.flatMap((_, i) => i % 3 ? [] : [0, 0, 0, 0])), 4));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from([...bone, ...worn.bone]), 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(join(weight, worn.weight), 4));
  geometry.setIndex(new THREE.BufferAttribute(Uint16Array.from([...index, ...worn.index]), 1));
  return { geometry, shaped };
}

const down = new THREE.Vector3(0, -1, 0), upright = new THREE.Vector3(0, 1, 0);
const v = () => new THREE.Vector3();
const scratch = { target: v(), to: v(), pole: v(), elbow: v(), fore: v(), joint: v(), side: v(), ball: v(), idle: v(), aim: v(), upper: v(), lower: v(), q: new THREE.Quaternion(), r: new THREE.Quaternion(), e: new THREE.Euler() };
const turn = (x: number, y = 0, z = 0) => scratch.q.setFromEuler(scratch.e.set(x, y, z, 'YXZ'));

export class Athlete {
  readonly root = new THREE.Group();
  readonly bone: Record<Bone, THREE.Bone>;
  readonly skeleton: THREE.Skeleton;
  private readonly meshes: THREE.SkinnedMesh[];
  private readonly rest: Record<Bone, THREE.Vector3>;
  private readonly length: { upper: number; fore: number; thigh: number; shin: number; ankle: number };
  private readonly flex: Record<End, THREE.Vector3>;
  /** The way each elbow folds, as a turn about the hanging arm. */
  private readonly hinge: Record<End, number>;
  /** How a joint is bent where the figure was drawn. The joint halfway through a bend starts from here. */
  private readonly drawn = {} as Record<Bone, THREE.Quaternion>;
  readonly body: Physique;

  constructor(private readonly model: Model, look: Look, measured: Measured, kit: THREE.Texture, materials: { skin: Record<'dark' | 'light', THREE.Material>; hair: Record<Weave, THREE.Material>; cloth: (map: THREE.Texture) => THREE.Material }) {
    this.bone = {} as Record<Bone, THREE.Bone>;
    this.rest = {} as Record<Bone, THREE.Vector3>;
    this.body = physiqueOf(measured, { ...model.figure, crown: crownOf(model, look.face) });
    const { joints, carry } = proportioned(model, this.body);
    for (const name of model.chain) {
      const parent = parentBone(name), { at, turn: rest } = joints.get(name)!, bone = this.bone[name] = new THREE.Bone(), from = parent ? joints.get(parent) : undefined;
      // The library's figure stands with its arms out. Undoing each joint's turn makes "no rotation" mean "hanging down".
      this.rest[name] = from ? at.clone().sub(from.at).applyMatrix4(from.turn.clone().transpose()) : at.clone();
      bone.position.copy(this.rest[name]);
      if (parent) this.bone[parent].add(bone);
      this.drawn[name] = new THREE.Quaternion().setFromRotationMatrix(from ? from.turn.clone().transpose().multiply(rest) : rest);
    }
    this.root.add(this.bone.hips);
    this.skeleton = new THREE.Skeleton(model.order.map(name => this.bone[name]), model.order.map(name => joints.get(name)!.turn.clone().setPosition(joints.get(name)!.at).invert()));
    const { rest } = this;
    this.length = { upper: rest.elbowL.length(), fore: rest.cuffL.length() + rest.fingersL.length() * .62, thigh: rest.kneeL.length(), shin: rest.ankleL.length(), ankle: model.joints.get('ankleL')!.at.y };
    const folds = (end: End) => { const { x, z } = down.clone().applyQuaternion(this.drawn[`elbow${end}`]); return Math.atan2(x, z); };
    this.hinge = { L: folds('L'), R: folds('R') };
    this.flex = { L: down.clone().cross(model.palm.L), R: down.clone().cross(model.palm.R) };
    const { geometry, shaped } = figure(model, look, this.body.build, carry), light = new THREE.Color(look.skin).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).l > .52;
    this.meshes = [new THREE.SkinnedMesh(geometry, materials.skin[light ? 'light' : 'dark']), new THREE.SkinnedMesh(smooth(refit(tailor(model, this.body.build, shaped), carry)), materials.cloth(kit))];
    for (const crown of [hairpiece(model, look, shaped), hairpiece(model, look, shaped, true)]) if (crown) this.meshes.push(new THREE.SkinnedMesh(refit(crown.geometry, carry), materials.hair[crown.weave]));
    for (const mesh of this.meshes) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // The bones move the vertices, so the resting bounds say nothing about where the player is.
      mesh.frustumCulled = false;
      this.root.add(mesh);
      mesh.bind(this.skeleton, new THREE.Matrix4());
    }
  }

  dispose() {
    this.meshes.forEach(mesh => mesh.geometry.dispose());
    (this.meshes[1].material as THREE.Material).dispose();
    this.skeleton.dispose();
  }

  /** Stand the player where the stage says, in the pose it describes. `time` only drives breathing. */
  pose(actor: Actor, time: number) {
    const { bone, length } = this, scale = actor.stature / 2;
    const run = Math.min(1, actor.speed / 6.4), moving = Math.min(1, actor.speed / 1.1);
    const phase = actor.gait * Math.PI * 2, ahead = Math.cos(actor.travel), aside = Math.sin(actor.travel);
    const crouch = actor.crouch, air = Math.min(1, actor.lift / .2);
    this.root.position.set(actor.x, 0, actor.z);
    this.root.rotation.y = actor.heading;
    this.root.scale.setScalar(scale);

    let height = 0;
    for (const [end, s, shift] of [['L', 1, 0], ['R', -1, Math.PI]] as const) {
      const p = phase + shift;
      const swing = moving * (.2 + .62 * run) * Math.sin(p) * ahead * (1 - air);
      const bend = moving * (.16 + 1.25 * run) * Math.max(0, Math.cos(p + .25)) ** 1.4 * (1 - air) + .1 * run;
      const slide = moving * aside * (.1 + .16 * run) * Math.sin(p) * s * (1 - air);
      const hip = swing + crouch * .82 + moving * run * .12 + air * (end === 'R' ? .22 + actor.drive * 1.05 : .06);
      const knee = bend + crouch * 1.42 + .06 + air * (end === 'R' ? .5 + actor.drive * 1.1 : .24) + Math.abs(slide) * .3;
      const out = .045 + crouch * .2 + slide;
      bone[`thigh${end}`].quaternion.copy(turn(-hip, crouch * .16 * s, out * s));
      bone[`knee${end}`].quaternion.copy(turn(knee));
      this.halfway(`seat${end}`, `thigh${end}`);
      this.halfway(`patella${end}`, `knee${end}`);
      // Keep the sole level under load, and let the toe trail behind a lifted leg or a jump.
      const trail = Math.max(0, bend - .3) * .5 + air * .55;
      // Behind the body the heel rises first and the foot rolls onto its toes.
      const roll = Math.max(0, -hip - .1) * .9 * (1 - air);
      bone[`ankle${end}`].quaternion.copy(turn(hip - knee + trail + roll));
      bone[`toe${end}`].quaternion.copy(turn(-roll * .8 + air * .2));
      height = Math.max(height, (length.thigh * Math.cos(hip) + length.shin * Math.cos(hip - knee)) * Math.cos(out) + length.ankle + roll * .12);
    }
    const breath = Math.sin(time * 1.7 + actor.gait) * .006 * (1 - run);
    bone.hips.position.set(0, height + actor.lift / scale + breath, -crouch * .1);
    const sway = Math.sin(phase) * moving * (1 - air);
    bone.hips.quaternion.copy(turn(actor.lean * .45 + crouch * .12, -sway * .12 * run * ahead, sway * .03));
    bone.spine.quaternion.copy(turn(actor.lean * .35 + crouch * .22, sway * .1 * run, 0));
    bone.chest.quaternion.copy(turn(actor.lean * .2 + crouch * .12 - air * .06 + breath * 2, sway * .16 * run, 0));

    // Eyes on the ball, within the reach of a neck.
    const yaw = Math.atan2(actor.look[0] - actor.x, actor.look[2] - actor.z) - actor.heading;
    const far = Math.hypot(actor.look[0] - actor.x, actor.look[2] - actor.z);
    const seen = Math.max(-1.05, Math.min(1.05, Math.atan2(Math.sin(yaw), Math.cos(yaw)))) * (Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))) > 2.4 ? .3 : 1);
    const tilt = Math.max(-.55, Math.min(.5, Math.atan2(actor.look[1] - actor.stature * .93 - actor.lift, Math.max(.6, far))));
    const forward = actor.lean + crouch * .46;
    bone.neck.quaternion.copy(turn(-forward * .4 - tilt * .4, seen * .4));
    bone.head.quaternion.copy(turn(-forward * .45 - tilt * .6, seen * .6));

    // Hanging arms pull the collarbones down a little.
    for (const [end, s] of [['L', 1], ['R', -1]] as const) bone[`clavicle${end}`].quaternion.copy(turn(0, 0, -s * .1));
    this.root.updateMatrixWorld(true);
    for (const [end, s, shift, reach] of [['L', 1, Math.PI, actor.reach.left], ['R', -1, 0, actor.reach.right]] as const) {
      const swing = Math.sin(phase + shift) * moving * (.16 + .75 * run) * (ahead < -.3 ? -.6 : 1), { upper, lower } = scratch;
      // Where an idle arm hangs and swings, as the way its two halves point.
      const hang = turn(-swing - .08 + forward * .5, 0, s * (.24 + crouch * .12)), fold = .28 + 1.15 * run * moving + Math.max(0, swing) * .4;
      upper.copy(down).applyQuaternion(hang);
      lower.set(0, -Math.cos(fold), Math.sin(fold)).applyQuaternion(hang);
      const weight = reach ? actor.reach.weight : 0;
      for (const name of ['twist', 'cuff', 'wrist'] as const) bone[`${name}${end}`].quaternion.identity();
      if (weight > .001) this.stretch(end, reach!, actor.look, s, weight);
      else this.fold(end);
      // A resting hand hangs half closed; one on the ball opens around it.
      const close = lerp(.38 + run * .35, .16, weight);
      bone[`fingers${end}`].quaternion.setFromAxisAngle(this.flex[end], close);
      bone[`tips${end}`].quaternion.setFromAxisAngle(this.flex[end], close * 1.25);
    }
  }

  /** Give a joint half the bend of the one it sits on, so the skin turns the corner in two easy steps. */
  private halfway(name: Bone, joint: Bone) {
    this.bone[name].quaternion.slerpQuaternions(this.drawn[joint], this.bone[joint].quaternion, .5);
  }

  /** Point the two halves of an arm the ways held in `scratch`. An elbow is a hinge, so the whole arm rolls until it can fold that way. */
  private fold(end: End) {
    const { upper, lower, r, q } = scratch, { bone } = this;
    r.setFromUnitVectors(down, upper.normalize());
    lower.normalize().applyQuaternion(q.copy(r).invert());
    const turned = Math.atan2(lower.x, lower.z) - this.hinge[end], roll = Math.atan2(Math.sin(turned), Math.cos(turned)) * smoothstep(Math.hypot(lower.x, lower.z), .04, .25);
    bone[`shoulder${end}`].quaternion.copy(r);
    this.halfway(`deltoid${end}`, `shoulder${end}`);
    bone[`humerus${end}`].quaternion.copy(r).multiply(q.setFromAxisAngle(upright, roll * .35));
    bone[`shoulder${end}`].quaternion.multiply(q.setFromAxisAngle(upright, roll));
    bone[`elbow${end}`].quaternion.setFromUnitVectors(down, lower.applyAxisAngle(upright, -roll));
    this.halfway(`olecranon${end}`, `elbow${end}`);
    // A bent arm bunches its biceps.
    const bunch = 1 + .07 * smoothstep(lower.y, -.95, .4) ** 2;
    bone[`humerus${end}`].scale.set(bunch, 1, bunch);
  }

  /** Two-bone reach: put the palm on a point in the hall, facing the ball, with the elbow falling naturally. */
  private stretch(end: End, point: Vec, ball: Vec, side: number, weight: number) {
    const { target, to, pole, elbow: bend, fore, joint, upper, lower, q } = scratch, { bone, rest, length } = this;
    const clavicle = bone[`clavicle${end}`], elbow = bone[`elbow${end}`], wrist = bone[`wrist${end}`];
    bone.chest.worldToLocal(target.set(...point));
    // Reaching high or across starts from the collarbone, as it does on a real shoulder.
    to.copy(target).sub(joint.copy(rest[`clavicle${end}`]).add(rest[`shoulder${end}`])).normalize();
    clavicle.quaternion.setFromEuler(scratch.e.set(0, -side * Math.max(0, to.z) * .22 * weight, side * lerp(-.1, this.body.raise * smoothstep(to.y, -.2, 1) - .1 * (1 - smoothstep(to.y, -.6, .2)), weight), 'YXZ'));
    joint.copy(rest[`shoulder${end}`]).applyQuaternion(clavicle.quaternion).add(rest[`clavicle${end}`]);
    target.sub(joint);
    const far = Math.max(.12, Math.min(length.upper + length.fore - .004, target.length()));
    to.copy(target).normalize();
    const overhead = Math.max(0, to.y);
    pole.set(side * (.55 + overhead * .7), -1 + overhead * .9, -.45 + overhead * .9);
    pole.addScaledVector(to, -pole.dot(to)).normalize();
    const cos = (length.upper * length.upper + far * far - length.fore * length.fore) / (2 * length.upper * far);
    const along = clamp(cos, -1, 1), across = Math.sqrt(1 - along * along);
    bend.copy(to).multiplyScalar(along).addScaledVector(pole, across);
    fore.copy(to).multiplyScalar(far).addScaledVector(bend, -length.upper).normalize();
    q.copy(clavicle.quaternion).invert();
    upper.lerp(bend.normalize().applyQuaternion(q), weight);
    lower.lerp(fore.applyQuaternion(q), weight);
    this.fold(end);

    // Roll the forearm until the palm faces the ball. The two bones of a forearm cross as it turns, a little more with every
    // step from the elbow to the wrist, and the wrist itself only nods.
    clavicle.updateMatrixWorld(true);
    // Away from the ball the palms turn in and down; only a hand on it, or up in a shooter's face, turns to it.
    const eager = Math.max(1 - THREE.MathUtils.smoothstep(Math.hypot(point[0] - ball[0], point[1] - ball[1], point[2] - ball[2]), .22, .55), THREE.MathUtils.smoothstep(to.y, -.05, .3));
    const idle = scratch.idle.set(-side * .3, -.22, .06).transformDirection(bone.chest.matrixWorld).multiplyScalar(.4);
    const face = elbow.worldToLocal(scratch.ball.set(point[0] + idle.x, point[1] + idle.y, point[2] + idle.z).lerp(scratch.aim.set(...ball), eager)).sub(scratch.side.set(0, -length.fore, 0)), palm = this.model.palm[end];
    if (Math.hypot(face.x, face.z) > .02) {
      const wrap = Math.atan2(face.x, face.z) - Math.atan2(palm.x, palm.z);
      const roll = clamp(Math.atan2(Math.sin(wrap), Math.cos(wrap)), -1.5, 1.5) * weight;
      bone[`twist${end}`].quaternion.setFromAxisAngle(upright, roll * .5);
      bone[`cuff${end}`].quaternion.setFromAxisAngle(upright, roll);
      const tip = clamp(Math.atan2(-face.y, Math.hypot(face.x, face.z)), -.9, .7) * weight;
      wrist.quaternion.setFromAxisAngle(this.flex[end], tip * .8);
    }
  }
}
