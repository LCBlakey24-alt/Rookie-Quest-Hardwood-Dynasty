import * as THREE from 'three';
import type { Actor, Vec } from '../game/courtStage';

// One athlete, built in code: rings of points around a skeleton, blended across the knees, elbows and waist so limbs
// bend instead of hinging like a doll. The model is two metres tall, faces +z and its right hand is on the -x side.

const bones = ['hips', 'spine', 'chest', 'neck', 'head',
  'shoulderL', 'elbowL', 'wristL', 'shoulderR', 'elbowR', 'wristR', 'thighL', 'kneeL', 'ankleL', 'thighR', 'kneeR', 'ankleR'] as const;
type Bone = typeof bones[number];
const joint: Record<Bone, [Bone | null, number, number, number]> = {
  hips: [null, 0, 1.02, 0], spine: ['hips', 0, 1.16, 0], chest: ['spine', 0, 1.38, -.005], neck: ['chest', 0, 1.66, -.01], head: ['neck', 0, 1.755, .005],
  shoulderL: ['chest', .205, 1.585, -.01], elbowL: ['shoulderL', .222, 1.265, -.01], wristL: ['elbowL', .222, .985, -.01],
  shoulderR: ['chest', -.205, 1.585, -.01], elbowR: ['shoulderR', -.222, 1.265, -.01], wristR: ['elbowR', -.222, .985, -.01],
  thighL: ['hips', .105, .99, 0], kneeL: ['thighL', .115, .53, .005], ankleL: ['kneeL', .115, .085, -.01],
  thighR: ['hips', -.105, .99, 0], kneeR: ['thighR', -.115, .53, .005], ankleR: ['kneeR', -.115, .085, -.01],
};
const upperArm = .32, foreArm = .375; // Shoulder to elbow, and elbow to the middle of the palm.
const thighLength = .46, shinLength = .445;

type Weight = [Bone, number][];
type Ring = { y: number; rx: number; rz: number; x?: number; z?: number; w: Weight; tint?: Tint };
type Part = { position: number[]; index: number[]; bone: number[]; weight: number[]; tint: number[]; uv: number[] };
/** Which of the player's own colours a surface takes. */
export const tints = { skin: 0, hair: 1, beard: 2, shoe: 3, sole: 4, sock: 5, eye: 6, lip: 7, sleeveL: 8, sleeveR: 9, kneeL: 10, kneeR: 11, under: 12, white: 13 } as const;
type Tint = keyof typeof tints;
const blank = (): Part => ({ position: [], index: [], bone: [], weight: [], tint: [], uv: [] });

function push(part: Part, x: number, y: number, z: number, w: Weight, tint: Tint, u = 0, v = 0) {
  part.position.push(x, y, z);
  const padded = [...w, ['hips', 0], ['hips', 0], ['hips', 0], ['hips', 0]].slice(0, 4) as Weight;
  part.bone.push(...padded.map(([name]) => bones.indexOf(name)));
  part.weight.push(...padded.map(([, amount]) => amount));
  part.tint.push(tints[tint]);
  part.uv.push(u, v);
}

function tube(part: Part, rings: Ring[], sides: number, tint: Tint, caps = true) {
  const first = part.position.length / 3;
  for (const ring of rings) {
    for (let i = 0; i <= sides; i++) {
      const angle = i / sides * Math.PI * 2;
      const x = (ring.x ?? 0) + Math.cos(angle) * ring.rx, z = (ring.z ?? 0) + Math.sin(angle) * ring.rz;
      push(part, x, ring.y, z, ring.w, ring.tint ?? tint);
    }
  }
  const across = sides + 1;
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < sides; i++) {
    const a = first + r * across + i, b = a + across;
    // Rings run downwards, so this order faces outwards.
    part.index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  if (!caps) return;
  for (const [ring, base, up] of [[rings[0], first, true], [rings.at(-1)!, first + (rings.length - 1) * across, false]] as const) {
    const centre = part.position.length / 3;
    push(part, ring.x ?? 0, ring.y + (up ? 1 : -1) * Math.min(ring.rx, ring.rz) * .35, ring.z ?? 0, ring.w, tint);
    for (let i = 0; i < sides; i++) part.index.push(centre, ...(up ? [base + i + 1, base + i] : [base + i, base + i + 1]));
  }
}

function blob(part: Part, [x, y, z]: Vec, [rx, ry, rz]: Vec, w: Weight, tint: Tint, shape?: (p: THREE.Vector3) => void, detail = 10) {
  const sphere = new THREE.SphereGeometry(1, detail, Math.max(6, Math.round(detail * .75)));
  const first = part.position.length / 3, points = sphere.getAttribute('position'), p = new THREE.Vector3();
  for (let i = 0; i < points.count; i++) {
    p.fromBufferAttribute(points, i);
    shape?.(p);
    push(part, x + p.x * rx, y + p.y * ry, z + p.z * rz, w, tint);
  }
  part.index.push(...Array.from(sphere.index!.array, i => i + first));
  sphere.dispose();
}

function finish(part: Part) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(part.uv, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(part.bone, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(part.weight, 4));
  geometry.setIndex(part.index);
  geometry.computeVertexNormals();
  return geometry;
}

const only = (bone: Bone): Weight => [[bone, 1]];
const between = (a: Bone, b: Bone, t: number): Weight => [[a, 1 - t], [b, t]];

function flesh() {
  const part = blank();
  // Torso under the vest: visible at the neck, the armholes and the shoulders.
  tube(part, [
    { y: 1.815, rx: .05, rz: .062, z: .002, w: only('head') },
    { y: 1.765, rx: .057, rz: .063, z: 0, w: between('neck', 'head', .7) },
    { y: 1.71, rx: .061, rz: .064, z: -.005, w: only('neck') },
    { y: 1.675, rx: .073, rz: .069, z: -.01, w: between('neck', 'chest', .5) },
    { y: 1.65, rx: .11, rz: .076, z: -.013, w: only('chest') },
    { y: 1.62, rx: .154, rz: .09, z: -.012, w: only('chest') },
    { y: 1.585, rx: .18, rz: .106, z: -.007, w: only('chest') },
    { y: 1.53, rx: .187, rz: .118, z: -.002, w: only('chest') },
    { y: 1.43, rx: .182, rz: .122, w: between('chest', 'spine', .1) },
    // From here down the vest covers the body, so any sliver that shows is cloth.
    { y: 1.43, rx: .182, rz: .122, w: between('chest', 'spine', .1), tint: 'under' },
    { y: 1.34, rx: .165, rz: .112, w: between('chest', 'spine', .45), tint: 'under' },
    { y: 1.2, rx: .15, rz: .104, w: between('spine', 'hips', .3), tint: 'under' },
    { y: 1.06, rx: .162, rz: .114, w: only('hips'), tint: 'under' },
    { y: .97, rx: .155, rz: .112, w: only('hips'), tint: 'under' },
  ], 20, 'skin');
  for (const [end, s] of [['L', 1], ['R', -1]] as const) {
    const shoulder = `shoulder${end}` as Bone, elbow = `elbow${end}` as Bone, wrist = `wrist${end}` as Bone;
    const thigh = `thigh${end}` as Bone, knee = `knee${end}` as Bone, ankle = `ankle${end}` as Bone;
    const arm = (y: number, rx: number, rz: number, w: Weight, out = 0): Ring => ({ y, rx, rz, x: s * (.216 + out), z: -.01, w });
    // Two rings at one height give a sleeve a clean edge instead of a fade.
    const sleeve = `sleeve${end}` as Tint, pad = `knee${end}` as Tint;
    const on = (tint: Tint, ...rings: Ring[]) => rings.map(ring => ({ ...ring, rx: ring.rx + .0025, rz: ring.rz + .0025, tint }));
    tube(part, [
      arm(1.64, .03, .034, between(shoulder, 'chest', .35), -.024), arm(1.626, .05, .054, between(shoulder, 'chest', .2), -.016), arm(1.598, .062, .066, only(shoulder), -.009),
      arm(1.55, .066, .07, only(shoulder), -.003), arm(1.49, .061, .066, only(shoulder), .003), arm(1.44, .055, .06, only(shoulder), .006), arm(1.39, .052, .056, only(shoulder), .006),
      ...on(sleeve, arm(1.39, .052, .056, only(shoulder), .006),
        arm(1.31, .045, .048, between(shoulder, elbow, .22), .006), arm(1.265, .043, .045, between(shoulder, elbow, .5), .006),
        arm(1.22, .046, .047, between(shoulder, elbow, .8), .006), arm(1.16, .046, .045, only(elbow), .006), arm(1.07, .035, .034, only(elbow), .006),
        arm(1.01, .028, .026, between(elbow, wrist, .2), .006)),
      arm(1.01, .028, .026, between(elbow, wrist, .2), .006), arm(.97, .028, .023, only(wrist), .006),
    ], 12, 'skin', true);
    // A hand: a flat palm and fingers in one piece, and a thumb.
    blob(part, [s * .222, .915, -.006], [.02, .068, .044], only(wrist), 'skin', p => { if (p.y < 0) p.x += .35 * s * -p.y * p.y; });
    blob(part, [s * .216, .935, .034], [.014, .036, .014], only(wrist), 'skin', undefined, 6);
    const leg = (y: number, rx: number, rz: number, w: Weight, z = 0): Ring => ({ y, rx, rz, x: s * .112, z, w });
    tube(part, [
      // Kept slim: the shorts are the outline here, and a full thigh would push through them in a stride.
      ...[leg(1.0, .05, .07, between('hips', thigh, .7)), leg(.92, .068, .085, only(thigh)), leg(.8, .073, .086, only(thigh)), leg(.7, .075, .083, only(thigh))]
        .map(ring => ({ ...ring, tint: 'under' as const })), leg(.7, .075, .083, only(thigh)),
      leg(.635, .067, .074, between(thigh, knee, .06), .001),
      ...on(pad, leg(.635, .067, .074, between(thigh, knee, .06), .001), leg(.6, .062, .068, between(thigh, knee, .15), .002),
        leg(.545, .058, .064, between(thigh, knee, .42), .006), leg(.5, .056, .061, between(thigh, knee, .7), .004), leg(.44, .057, .062, only(knee), -.006)),
      leg(.44, .057, .062, only(knee), -.006), leg(.36, .058, .066, only(knee), -.016), leg(.26, .046, .052, only(knee), -.013), leg(.215, .041, .045, only(knee), -.011),
    ], 14, 'skin', false);
    tube(part, [leg(.232, .046, .05, only(knee), -.012), leg(.2, .044, .048, only(knee), -.011), leg(.13, .041, .044, between(knee, ankle, .25), -.01), leg(.085, .042, .05, only(ankle), -.008)], 12, 'sock', false);
    // Shoe: a high collar over a long, slightly turned-up sole.
    tube(part, [leg(.128, .05, .056, between(knee, ankle, .6), -.008), leg(.09, .052, .066, only(ankle), 0), leg(.055, .054, .09, only(ankle), .022)], 12, 'shoe', false);
    blob(part, [s * .115, .047, .062], [.053, .046, .145], only(ankle), 'shoe', p => { if (p.y < 0) p.y *= .5; if (p.z > 0) p.y -= p.z * p.z * .25; });
    blob(part, [s * .115, .018, .062], [.058, .02, .155], only(ankle), 'sole', p => { p.y = Math.max(-.9, Math.min(.9, p.y * 2)); });
  }
  // Head: an egg with a jaw, a nose, ears, and simple dark eyes that read at a distance without pretending to be a portrait.
  const head = only('head');
  blob(part, skullAt, skull, head, 'skin', faceShape, 20);
  blob(part, [0, 1.858, .101], [.013, .026, .017], head, 'skin', p => { if (p.y > 0) p.z *= 1 - p.y * .7; }, 8);
  for (const s of [1, -1]) {
    blob(part, [s * .078, 1.862, .002], [.012, .028, .019], head, 'skin', undefined, 8);
    blob(part, [s * .03, 1.8795, .0855], [.0125, .0066, .008], head, 'white', undefined, 8);
    blob(part, [s * .03, 1.88, .0885], [.0062, .0062, .0072], head, 'eye', undefined, 8);
    blob(part, [s * .03, 1.8845, .087], [.0135, .0032, .008], head, 'eye', undefined, 6);
    blob(part, [s * .031, 1.9, .089], [.0165, .0038, .007], head, 'eye', undefined, 6);
  }
  blob(part, [0, 1.812, .089], [.021, .005, .008], head, 'lip', undefined, 8);
  return part;
}

const skullAt: Vec = [0, 1.868, .012], skull: Vec = [.077, .118, .096];
/** Turns a ball into a head: a narrower jaw that carries forward, and a flatter face. */
function faceShape(p: THREE.Vector3) {
  if (p.y < 0) { p.x *= 1 + p.y * .17 - p.y * p.y * .05; p.z = p.z * (1 + p.y * .1) + (p.z > 0 ? -p.y * .1 : 0); }
  if (p.y < -.84) p.y = -.84 + (p.y + .84) * .55;
  if (p.z > .75) p.z = .75 + (p.z - .75) * .55;
}

/** Hair and beards are their own small mesh, so one body serves every player. */
export type HairCut = 'bald' | 'buzz' | 'short' | 'crop' | 'curls' | 'afro' | 'long' | 'locs' | 'braids' | 'bun';
export type Beard = 'none' | 'light' | 'moustache' | 'full';
function hair(cut: HairCut, beard: Beard) {
  const part = blank(), head = only('head');
  /** A shell over the skull that ends at the hairline: high at the brow, lower in front of the ears, lowest at the nape. */
  const cap = (grow: number, crown = 0, nape = -.3, brow = .46) =>
    blob(part, skullAt, [skull[0] + grow, skull[1] + grow + crown, skull[2] + grow], head, 'hair', p => {
      const side = Math.abs(p.x), line = p.z > 0 ? brow - side * side * .45 : nape + (brow - .45 - nape) * Math.max(0, 1 + p.z * 1.6);
      const below = p.y < line;
      faceShape(p);
      if (below) p.multiplyScalar(.86);
    }, 28);
  const tufts = (count: number, size: number, out: number, low: number, tall = 1) => {
    for (let i = 0; i < count; i++) {
      const a = i * 2.399963, y = 1 - (i + .5) / count * (1 - low), r = Math.sqrt(Math.max(0, 1 - y * y));
      const px = Math.cos(a) * r, pz = Math.sin(a) * r;
      if (pz > .35 && y < .5) continue; // Leave the face clear.
      blob(part, [px * (skull[0] + out), skullAt[1] + y * (skull[1] + out * tall), skullAt[2] - .004 + pz * (skull[2] + out)], [size, size * tall, size], head, 'hair', undefined, 6);
    }
  };
  if (cut === 'buzz') cap(.002);
  if (cut === 'short') cap(.006, .004);
  if (cut === 'crop') { cap(.007, .008); tufts(30, .024, .008, .35, .8); }
  if (cut === 'curls') { cap(.006, .008); tufts(58, .0185, .012, .3); }
  if (cut === 'afro') { cap(.022, .02); tufts(90, .025, .032, -.15); }
  if (cut === 'long') { cap(.009, .008, -.55); tufts(24, .026, .006, .4, .8); blob(part, [0, 1.805, -.078], [.066, .085, .034], head, 'hair'); }
  if (cut === 'braids') {
    cap(.0025);
    for (let row = -3; row <= 3; row++) for (let i = 0; i < 13; i++) {
      const a = .95 + i / 12 * 2.2, x = row * .29, r = Math.sqrt(Math.max(.1, 1 - x * x));
      blob(part, [x * (skull[0] + .002), skullAt[1] + Math.sin(a) * r * (skull[1] + .003), skullAt[2] + Math.cos(a) * r * (skull[2] + .003)], [.0085, .009, .0115], head, 'hair', undefined, 5);
    }
  }
  if (cut === 'locs' || cut === 'bun') { cap(.007, .004, -.4); tufts(34, .017, .01, .35); }
  if (cut === 'locs') for (let i = 0; i < 28; i++) {
    const a = Math.PI * (.9 + i / 27 * 1.2), low = i % 3;
    blob(part, [Math.cos(a) * .087, 1.842 - low * .017, .004 + Math.sin(a) * .1], [.011, .068, .011], head, 'hair', undefined, 6);
  }
  if (cut === 'bun') blob(part, [0, 1.985, -.05], [.045, .036, .043], head, 'hair', p => p.multiplyScalar(1 + Math.sin(p.x * 9) * Math.cos(p.z * 9) * .1), 12);
  if (beard === 'full') blob(part, skullAt, [skull[0] + .004, skull[1] + .006, skull[2] + .0045], head, 'beard', p => {
    const mouth = p.z > .6 && Math.abs(p.x) < .27 && p.y > -.6 && p.y < -.4;
    const bare = mouth || p.y > (p.z > .55 ? -.3 : .02) || p.z < -.05;
    faceShape(p);
    if (bare) p.multiplyScalar(.9);
  }, 34);
  if (beard === 'light') blob(part, skullAt, [skull[0] + .002, skull[1] + .003, skull[2] + .003], head, 'beard', p => {
    const bare = p.z < .5 || p.y > -.62 || Math.abs(p.x) > .42;
    faceShape(p);
    if (bare) p.multiplyScalar(.9);
  }, 30);
  if (beard === 'moustache' || beard === 'light') blob(part, [0, 1.8245, .0925], [.027, .0052, .0085], head, 'beard', p => { p.y -= p.x * p.x * .9; }, 10);
  return part;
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
const armpit = 1.427;
function cloth() {
  const part = blank();
  type Draw = (across: number, ring: Ring, back: boolean) => [number, number];
  /** Front and back are separate pictures, so each half gets its own edge at the seams. `across` runs from -1 to 1. */
  const halves = (rings: Ring[], sides: number, draw: Draw) => {
    for (const back of [false, true]) {
      const first = part.position.length / 3;
      for (const ring of rings) for (let i = 0; i <= sides; i++) {
        const angle = (back ? Math.PI : 0) + i / sides * Math.PI, across = Math.cos(angle);
        const [x, row] = draw(across, ring, back);
        const [u, v] = sheet(.5 + (back ? -x : x) / 280, row / 640, back);
        push(part, (ring.x ?? 0) + across * ring.rx, ring.y, (ring.z ?? 0) + Math.sin(angle) * ring.rz, ring.w, 'skin', u, v);
      }
      for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < sides; i++) {
        const a = first + r * (sides + 1) + i, b = a + sides + 1;
        part.index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  };
  // Below the arms the cloth reaches the side seams. Above them the picture lies flat, so its own armholes cut the vest.
  halves([
    { y: 1.678, rx: .085, rz: .078, z: -.013, w: only('chest') }, { y: 1.655, rx: .125, rz: .09, z: -.013, w: only('chest') },
    { y: 1.625, rx: .168, rz: .104, z: -.012, w: only('chest') }, { y: 1.585, rx: .19, rz: .118, z: -.007, w: only('chest') },
    { y: 1.53, rx: .198, rz: .13, z: -.002, w: only('chest') }, { y: armpit, rx: .199, rz: .135, w: between('chest', 'spine', .1) },
    { y: 1.36, rx: .193, rz: .131, w: between('chest', 'spine', .4) }, { y: 1.28, rx: .185, rz: .127, w: between('chest', 'spine', .7) },
    { y: 1.19, rx: .18, rz: .126, w: between('spine', 'hips', .3) }, { y: 1.1, rx: .184, rz: .133, w: between('spine', 'hips', .8) },
    { y: 1.02, rx: .19, rz: .14, w: only('hips') }, { y: .985, rx: .191, rz: .142, w: only('hips') },
  ], 16, (across, { y, rx }) => {
    const row = 10 + (1.678 - y) / (1.678 - armpit) * 118;
    if (y > armpit) return [across * rx / .199 * 95, row];
    const drop = (armpit - y) / (armpit - .985);
    return [across * (vestEdge(128 + drop * 197) - 2), 128 + drop * (197 + (1 - across * across) * 19)];
  });
  const rowOf = (y: number) => 372 + (1.07 - y) / .485 * 238;
  halves([
    { y: 1.07, rx: .176, rz: .126, w: only('hips') }, { y: 1.02, rx: .184, rz: .134, w: only('hips') }, { y: .95, rx: .192, rz: .14, w: only('hips') }, { y: .885, rx: .168, rz: .12, w: only('hips') },
  ], 14, (across, { y }) => [across * (shortsEdge(rowOf(y)) - 3), rowOf(y)]);
  for (const [end, s] of [['L', 1], ['R', -1]] as const) {
    const thigh = `thigh${end}` as Bone, knee = `knee${end}` as Bone;
    // Each leg takes its own half of the picture: the outer seam at the edge, the inner one by the middle.
    halves([
      { y: .99, rx: .098, rz: .13, x: s * .092, w: between('hips', thigh, .55) }, { y: .9, rx: .108, rz: .13, x: s * .104, w: only(thigh) },
      { y: .8, rx: .11, rz: .126, x: s * .112, w: only(thigh) }, { y: .69, rx: .112, rz: .126, x: s * .117, w: only(thigh) }, { y: .585, rx: .114, rz: .128, x: s * .12, w: between(thigh, knee, .12) },
    ], 12, (across, { y }) => {
      const row = rowOf(y), outer = shortsEdge(row) - 3, inner = insideLeg(row) + 2, t = (across * s + 1) / 2;
      return [s * (inner + (outer - inner) * t), y < .6 ? row + (1 - across * across) * 15 : row];
    });
  }
  return part;
}

type Shapes = { flesh: THREE.BufferGeometry; tint: Float32Array; cloth: THREE.BufferGeometry; hair: Map<string, [THREE.BufferGeometry, Float32Array]> };
let shapes: Shapes | undefined;
function shared(): Shapes {
  if (shapes) return shapes;
  const body = flesh();
  return shapes = { flesh: finish(body), tint: Float32Array.from(body.tint), cloth: finish(cloth()), hair: new Map() };
}
function headgear(cut: HairCut, beard: Beard) {
  const { hair: ready } = shared(), key = cut + beard;
  let made = ready.get(key);
  if (!made) {
    const part = hair(cut, beard);
    ready.set(key, made = [finish(part), Float32Array.from(part.tint)]);
  }
  return made;
}

export type Look = {
  skin: string; hair: string; beardColour: string; cut: HairCut; beard: Beard; under: string; shoe: string; sole: string; sock: string;
  /** Arm sleeves and knee pads, each worn or left as bare skin. */
  sleeveL?: string; sleeveR?: string; kneeL?: string; kneeR?: string;
};

function painted(geometry: THREE.BufferGeometry, tint: Float32Array, look: Look) {
  const skin = new THREE.Color(look.skin);
  const colours: Record<Tint, THREE.Color> = {
    skin, hair: new THREE.Color(look.hair), beard: new THREE.Color(look.beardColour), shoe: new THREE.Color(look.shoe), sole: new THREE.Color(look.sole),
    sock: new THREE.Color(look.sock), eye: new THREE.Color('#17110f'), lip: skin.clone().multiply(new THREE.Color('#b0736a')),
    sleeveL: new THREE.Color(look.sleeveL ?? look.skin), sleeveR: new THREE.Color(look.sleeveR ?? look.skin),
    under: new THREE.Color(look.under), white: new THREE.Color('#ece7e0'), kneeL: new THREE.Color(look.kneeL ?? look.skin), kneeR: new THREE.Color(look.kneeR ?? look.skin),
  };
  const byKind = Object.keys(tints).map(name => colours[name as Tint]);
  const copy = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) copy.setAttribute(name, attribute);
  copy.setIndex(geometry.index);
  const colour = new Float32Array(tint.length * 3);
  tint.forEach((kind, i) => byKind[kind].toArray(colour, i * 3));
  copy.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return copy;
}

const down = new THREE.Vector3(0, -1, 0);
const v = () => new THREE.Vector3();
const scratch = { target: v(), to: v(), pole: v(), elbow: v(), fore: v(), q: new THREE.Quaternion(), r: new THREE.Quaternion(), e: new THREE.Euler() };
const turn = (x: number, y = 0, z = 0) => scratch.q.setFromEuler(scratch.e.set(x, y, z, 'YXZ'));

export class Athlete {
  readonly root = new THREE.Group();
  readonly bone: Record<Bone, THREE.Bone>;
  readonly skeleton: THREE.Skeleton;
  private readonly meshes: THREE.SkinnedMesh[];
  private readonly rest: Record<Bone, THREE.Vector3>;
  private readonly paint: THREE.BufferGeometry[];

  constructor(look: Look, kit: THREE.Texture, materials: { body: THREE.Material; cloth: (map: THREE.Texture) => THREE.Material }) {
    const shape = shared();
    this.bone = {} as Record<Bone, THREE.Bone>;
    this.rest = {} as Record<Bone, THREE.Vector3>;
    for (const name of bones) {
      const [parent, x, y, z] = joint[name];
      const bone = this.bone[name] = new THREE.Bone();
      const from = parent ? joint[parent] : undefined;
      this.rest[name] = new THREE.Vector3(x - (from?.[1] ?? 0), y - (from?.[2] ?? 0), z - (from?.[3] ?? 0));
      bone.position.copy(this.rest[name]);
      if (parent) this.bone[parent].add(bone);
    }
    this.root.add(this.bone.hips);
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(bones.map(name => this.bone[name]));
    const [cut, cutTint] = headgear(look.cut, look.beard);
    this.paint = [painted(shape.flesh, shape.tint, look), painted(cut, cutTint, look)];
    // The skull was modelled with room to work under the chin. It sits a little lower on a finished player.
    this.rest.head.y -= .032;
    this.meshes = [new THREE.SkinnedMesh(this.paint[0], materials.body), new THREE.SkinnedMesh(this.paint[1], materials.body),
      new THREE.SkinnedMesh(shape.cloth, materials.cloth(kit))];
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
    this.paint.forEach(geometry => geometry.dispose());
    (this.meshes[2].material as THREE.Material).dispose();
    this.skeleton.dispose();
  }

  /** Stand the player where the stage says, in the pose it describes. `time` only drives breathing. */
  pose(actor: Actor, time: number) {
    const { bone, rest } = this, scale = actor.stature / 2;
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
      // Keep the sole level under load, and let the toe trail behind a lifted leg or a jump.
      const trail = Math.max(0, bend - .3) * .5 + air * .55;
      bone[`ankle${end}`].quaternion.copy(turn(hip - knee + trail));
      height = Math.max(height, (thighLength * Math.cos(hip) + shinLength * Math.cos(hip - knee)) * Math.cos(out) + .085);
    }
    const breath = Math.sin(time * 1.7 + actor.gait) * .006 * (1 - run);
    bone.hips.position.set(0, height + .03 + actor.lift / scale + breath, -crouch * .1);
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
    bone.head.position.copy(rest.head);
    bone.neck.quaternion.copy(turn(-forward * .4 - tilt * .4, seen * .4));
    bone.head.quaternion.copy(turn(-forward * .45 - tilt * .6, seen * .6));

    this.root.updateMatrixWorld(true);
    for (const [end, s, shift, reach] of [['L', 1, Math.PI, actor.reach.left], ['R', -1, 0, actor.reach.right]] as const) {
      const swing = Math.sin(phase + shift) * moving * (.16 + .75 * run) * (ahead < -.3 ? -.6 : 1);
      const shoulder = bone[`shoulder${end}`], elbow = bone[`elbow${end}`];
      shoulder.quaternion.copy(turn(-swing - .08 + forward * .5, 0, s * (.12 + crouch * .12)));
      elbow.quaternion.copy(turn(-(.28 + 1.15 * run * moving + Math.max(0, swing) * .4)));
      const weight = reach ? actor.reach.weight : 0;
      if (weight > .001) this.stretch(shoulder, elbow, rest[`shoulder${end}`], reach!, s, weight);
      bone[`wrist${end}`].quaternion.copy(turn(weight > .5 ? -.25 : 0));
    }
  }

  /** Two-bone reach: put the palm on a point in the hall, with the elbow falling naturally. */
  private stretch(shoulder: THREE.Bone, elbow: THREE.Bone, joint: THREE.Vector3, point: Vec, side: number, weight: number) {
    const { target, to, pole, elbow: bend, fore, r } = scratch;
    this.bone.chest.worldToLocal(target.set(...point)).sub(joint);
    const far = Math.max(.12, Math.min(upperArm + foreArm - .004, target.length()));
    to.copy(target).normalize();
    const overhead = Math.max(0, to.y);
    pole.set(side * (.55 + overhead * .7), -1 + overhead * .9, -.45 + overhead * .9);
    pole.addScaledVector(to, -pole.dot(to)).normalize();
    const cos = (upperArm * upperArm + far * far - foreArm * foreArm) / (2 * upperArm * far);
    const along = Math.max(-1, Math.min(1, cos)), across = Math.sqrt(1 - along * along);
    bend.copy(to).multiplyScalar(along).addScaledVector(pole, across);
    fore.copy(to).multiplyScalar(far).addScaledVector(bend, -upperArm).normalize();
    r.setFromUnitVectors(down, bend.normalize());
    shoulder.quaternion.slerp(r, weight);
    fore.applyQuaternion(r.invert());
    elbow.quaternion.slerp(r.setFromUnitVectors(down, fore), weight);
  }
}
