import * as THREE from 'three';
import { modelFile, modelFolder, once, type Arrays } from './files';
import type { Figure } from './physique';

// The body every player on the 3D court shares: one figure, its joints, the other bodies it can be mixed with, five other
// faces and its skin in two tones. scripts/build_athlete.py makes these files from CC0 MakeHuman assets.

const sides = ['L', 'R'] as const;
export type End = typeof sides[number];
type Trunk = 'hips' | 'spine' | 'chest' | 'neck' | 'head';
/** The joints that move a limb, then the ones between them that keep its skin full: `humerus`, `twist` and `cuff` share out the
 * roll of the arm, while `deltoid`, `olecranon`, `seat` and `patella` take half the bend of the joint they sit on. */
type Limb = 'clavicle' | 'shoulder' | 'elbow' | 'wrist' | 'fingers' | 'tips' | 'thigh' | 'knee' | 'ankle' | 'toe'
  | 'deltoid' | 'humerus' | 'olecranon' | 'twist' | 'cuff' | 'seat' | 'patella';
export type Bone = Trunk | `${Limb}${End}`;
export const parentOf: Record<Trunk | Limb, Trunk | Limb | null> = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  clavicle: 'chest', deltoid: 'clavicle', humerus: 'clavicle', shoulder: 'clavicle', olecranon: 'shoulder', elbow: 'shoulder', twist: 'elbow', cuff: 'elbow',
  wrist: 'cuff', fingers: 'wrist', tips: 'fingers', seat: 'hips', thigh: 'hips', patella: 'thigh', knee: 'thigh', ankle: 'knee', toe: 'ankle',
};
/** The limb or part of the trunk a joint belongs to, and its side. */
export const stemOf = (bone: Bone) => (/^(hips|spine|chest|neck|head)$/.test(bone) ? [bone, ''] : [bone.slice(0, -1), bone.slice(-1)]) as [Trunk | Limb, End | ''];
export function parentBone(bone: Bone) {
  const [stem, end] = stemOf(bone), above = parentOf[stem];
  return above && (/^(hips|spine|chest|neck|head)$/.test(above) ? above : above + end) as Bone;
}

type Header = {
  parts: ['skin', 'eye', 'shoe', 'sock']; room: number; plain: [number, number]; palm: Record<End, number[]>;
  bones: { name: Bone; at: number[]; turn: number[] }[]; measure: Omit<Figure, 'at'>;
  drape: { armpit: number; step: number; columns: number; climb: number };
  girth: { from: number; step: number; rows: number; turns: number; builds: string[] };
  arrays: Arrays;
};

export type Model = {
  position: Float32Array; normal: Float32Array; uv: Float32Array; bone: Uint8Array; weight: Float32Array; index: Uint16Array; part: Uint8Array;
  /** How thickly hair can grow at each point: on the scalp, and as a beard. */
  scalp: Float32Array; beard: Float32Array;
  shape: (name: string) => Float32Array;
  /** The first point that shares each point's place. The picture's seams split the surface, but light should not show them. */
  weld: Uint32Array;
  figure: Figure;
  joints: Map<Bone, { at: THREE.Vector3; turn: THREE.Matrix4 }>; order: Bone[];
  /** The same joints with every one after the joint it hangs from. */
  chain: Bone[]; palm: Record<End, THREE.Vector3>;
  /** Skin pictures hold 1.0 at this brightness, so that highlights have room above it. */
  room: number;
  /** A spot in the picture with no detail, for anything of one flat colour. */
  plain: [number, number];
  /** How far a build's bare trunk or thigh reaches from its middle at a height and direction. */
  girth: (build: string, leg: boolean, y: number, angle: number) => number;
  /** Height of the armpit, and the way over the shoulder from there: `up` runs from 0 to 1 at the seam on top. Gives height and depth. */
  armpit: number;
  drape: (build: string, back: boolean, x: number, up: number) => [number, number];
  skins: Record<'dark' | 'light' | 'hair', THREE.Texture>;
};

function inOrder(bones: Bone[]) {
  const depth = (bone: Bone): number => { const above = parentBone(bone); return above ? depth(above) + 1 : 0; };
  return [...bones].sort((a, b) => depth(a) - depth(b));
}

/** The figure is fetched once. */
export const bodyModel = once(async (): Promise<Omit<Model, 'skins'>> => {
  const { header, raw, scaled } = await modelFile<Header>('athlete');
  const { from, step, rows, turns, builds } = header.girth, girths = scaled('girth');
  const { armpit, step: strip, columns, climb } = header.drape, drapes = scaled('drape');
  // Where the arms and legs join, the trunk has no surface of its own. Carry the nearest measured height across.
  for (let block = 0; block < builds.length * 2; block++) for (let turn = 0; turn < turns; turn++) {
    const spot = (row: number) => (block * rows + row) * turns + turn;
    const known = Array.from({ length: rows }, (_, row) => row).filter(row => girths[spot(row)] > 0);
    for (let row = 0; row < rows; row++) if (girths[spot(row)] <= 0) {
      const near = known.reduce((best, one) => Math.abs(one - row) < Math.abs(best - row) ? one : best, known[0] ?? 0);
      girths[spot(row)] = -girths[spot(near)];
    }
    for (let row = 0; row < rows; row++) girths[spot(row)] = Math.abs(girths[spot(row)]);
  }
  const position = scaled('position'), seen = new Map<string, number>(), at = new Map(header.bones.map(({ name, at }) => [name, at as [number, number, number]]));
  const weld = Uint32Array.from({ length: position.length / 3 }, (_, i) => {
    const key = [0, 1, 2].map(k => Math.round(position[i * 3 + k] * 1e5)).join();
    if (!seen.has(key)) seen.set(key, i);
    return seen.get(key)!;
  });
  return {
    weld, figure: { ...header.measure, at: joint => at.get(joint)! },
    position, normal: scaled('normal'), uv: scaled('uv'), bone: raw('bone') as Uint8Array, weight: scaled('weight'), index: raw('index') as Uint16Array, part: raw('part') as Uint8Array,
    scalp: scaled('scalp'), beard: scaled('beard'),
    shape: name => scaled('shape:' + name), order: header.bones.map(({ name }) => name), chain: inOrder(header.bones.map(({ name }) => name)), room: header.room, plain: header.plain,
    joints: new Map(header.bones.map(({ name, at, turn }) => [name, { at: new THREE.Vector3(...at), turn: new THREE.Matrix4().setFromMatrix3(new THREE.Matrix3().set(...turn as Parameters<THREE.Matrix3['set']>)) }])),
    palm: { L: new THREE.Vector3(...header.palm.L), R: new THREE.Vector3(...header.palm.R) },
    armpit,
    drape: (build, back, x, up) => {
      const block = (builds.indexOf(build) * 2 + (back ? 1 : 0)) * columns, column = Math.min(columns - 1.001, Math.abs(x) / strip), rung = Math.max(0, Math.min(climb - 1.001, up * (climb - 1)));
      const c = Math.floor(column), r = Math.floor(rung), at = (a: number, b: number, k: number) => drapes[((block + a) * 2 + k) * climb + b];
      const get = (k: number) => THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(c, r, k), at(c + 1, r, k), column - c), THREE.MathUtils.lerp(at(c, r + 1, k), at(c + 1, r + 1, k), column - c), rung - r);
      return [get(0), get(1)];
    },
    girth: (build, leg, y, angle) => {
      const block = (builds.indexOf(build) * 2 + (leg ? 1 : 0)) * rows, row = Math.max(0, Math.min(rows - 1.001, (y - from) / step)), turn = ((angle / (Math.PI * 2)) % 1 + 1) % 1 * turns;
      const r = Math.floor(row), t = Math.floor(turn), at = (a: number, b: number) => girths[(block + a) * turns + b % turns];
      return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(r, t), at(r, t + 1), turn - t), THREE.MathUtils.lerp(at(r + 1, t), at(r + 1, t + 1), turn - t), row - r);
    },
  };
});

/** Pictures belong to one view, because each view has its own graphics memory to give back. */
export async function athleteModel(): Promise<Model> {
  const picture = async (name: string) => {
    const texture = await new THREE.TextureLoader().loadAsync(`${modelFolder}athlete-${name}.webp`);
    if (name !== 'hair') texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  };
  const [model, dark, light, hair] = await Promise.all([bodyModel(), picture('dark'), picture('light'), picture('hair')]);
  return { ...model, skins: { dark, light, hair } };
}
