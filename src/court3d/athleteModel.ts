import * as THREE from 'three';
import { modelFile, modelFolder, once, type Arrays } from './files';
import type { NetShape } from './cloth';
import type { Figure } from './physique';
import type { Code } from '../game/officialSignals';

// The body every player on the 3D court shares: one figure, its joints, the other bodies it can be mixed with, five other
// faces and its skin in two tones. scripts/build_athlete.py makes these files from CC0 MakeHuman assets.

const sides = ['L', 'R'] as const;
export type End = typeof sides[number];
type Trunk = 'hips' | 'spine' | 'chest' | 'neck' | 'head';
/** The joints that move a limb, then the ones between them that keep its skin full: `humerus`, `twist` and `cuff` share out the
 * roll of the arm, while `deltoid`, `olecranon`, `seat` and `patella` take half the bend of the joint they sit on. */
type Limb = 'clavicle' | 'shoulder' | 'elbow' | 'wrist' | 'fingers' | 'tips' | 'thigh' | 'knee' | 'ankle' | 'toe'
  | 'deltoid' | 'humerus' | 'olecranon' | 'twist' | 'cuff' | 'seat' | 'patella';
/** A referee counts on separate fingers. A player's hand closes as one. */
export const digits = ['thumb', 'index', 'middle', 'ring', 'little'] as const;
type Finger = `${typeof digits[number]}${'' | 'Tip'}`;
export type Bone = Trunk | `${Limb}${End}`;
export type Joint = Bone | `${Finger}${End}`;
export const parentOf: Record<Trunk | Limb | Finger, Trunk | Limb | Finger | null> = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  clavicle: 'chest', deltoid: 'clavicle', humerus: 'clavicle', shoulder: 'clavicle', olecranon: 'shoulder', elbow: 'shoulder', twist: 'elbow', cuff: 'elbow',
  wrist: 'cuff', fingers: 'wrist', tips: 'fingers', seat: 'hips', thigh: 'hips', patella: 'thigh', knee: 'thigh', ankle: 'knee', toe: 'ankle',
  thumb: 'wrist', thumbTip: 'thumb', index: 'wrist', indexTip: 'index', middle: 'wrist', middleTip: 'middle', ring: 'wrist', ringTip: 'ring', little: 'wrist', littleTip: 'little',
};
/** The limb or part of the trunk a joint belongs to, and its side. */
export const stemOf = (bone: Joint) => (/^(hips|spine|chest|neck|head)$/.test(bone) ? [bone, ''] : [bone.slice(0, -1), bone.slice(-1)]) as [Trunk | Limb | Finger, End | ''];
export function parentBone(bone: Joint) {
  const [stem, end] = stemOf(bone), above = parentOf[stem];
  return above && (/^(hips|spine|chest|neck|head)$/.test(above) ? above : above + end) as Joint;
}

type Placed = { name: Joint; at: number[]; turn: number[] };
const placed = ({ name, at, turn }: Placed) => [name, { at: new THREE.Vector3(...at), turn: new THREE.Matrix4().setFromMatrix3(new THREE.Matrix3().set(...turn as Parameters<THREE.Matrix3['set']>)) }] as const;
type Header = {
  parts: ['skin', 'eye', 'shoe', 'sock']; room: number; plain: [number, number]; palm: Record<End, number[]>;
  bones: Placed[]; measure: Omit<Figure, 'at'>;
  net: NetShape; builds: string[]; arrays: Arrays;
};

/** The vest and shorts, cut from flat panels and hung on the figure until they settled, once for each of its builds. */
export type Kit = {
  position: Float32Array; uv: Float32Array; bone: Uint8Array; weight: Float32Array; index: Uint16Array; weld: Uint32Array; shade: Float32Array;
  shape: (name: string) => Float32Array;
  /** Where each point lies on the net that moves the loose cloth: 240ths of the way round, 30ths of a ring down, and which net. */
  spot: Uint8Array;
  /** The points of the kit that make the net, and how far each can move in before it meets the skin. */
  net: Uint16Array; room: Float32Array; layout: NetShape;
};

export type Model = {
  position: Float32Array; normal: Float32Array; uv: Float32Array; bone: Uint8Array; weight: Float32Array; index: Uint16Array; part: Uint8Array;
  /** How thickly hair can grow at each point: on the scalp, and as a beard. */
  scalp: Float32Array; beard: Float32Array;
  shape: (name: string) => Float32Array;
  /** How open each point is to the light, and whether it lies wholly behind the kit. */
  shade: Float32Array; under: Uint8Array;
  kit: Kit;
  /** The first point that shares each point's place. The picture's seams split the surface, but light should not show them. */
  weld: Uint32Array;
  figure: Figure;
  joints: Map<Joint, { at: THREE.Vector3; turn: THREE.Matrix4 }>; order: Joint[];
  /** The same joints with every one after the joint it hangs from. */
  chain: Joint[]; palm: Record<End, THREE.Vector3>;
  /** Skin pictures hold 1.0 at this brightness, so that highlights have room above it. */
  room: number;
  /** A spot in the picture with no detail, for anything of one flat colour. */
  plain: [number, number];
  skins: Record<'dark' | 'light' | 'hair', THREE.Texture>;
};

function inOrder(bones: Joint[]) {
  const depth = (bone: Joint): number => { const above = parentBone(bone); return above ? depth(above) + 1 : 0; };
  return [...bones].sort((a, b) => depth(a) - depth(b));
}

function welded(position: Float32Array) {
  const seen = new Map<string, number>();
  return Uint32Array.from({ length: position.length / 3 }, (_, i) => {
    const key = [0, 1, 2].map(k => Math.round(position[i * 3 + k] * 1e5)).join();
    if (!seen.has(key)) seen.set(key, i);
    return seen.get(key)!;
  });
}

/** The figure is fetched once. */
export const bodyModel = once(async (): Promise<Omit<Model, 'skins'>> => {
  const { header, raw, scaled } = await modelFile<Header>('athlete');
  const position = scaled('position'), kit = scaled('kit:position'), at = new Map(header.bones.map(({ name, at }) => [name, at as [number, number, number]]));
  return {
    weld: welded(position), shade: scaled('shade'), under: raw('under') as Uint8Array, figure: { ...header.measure, at: joint => at.get(joint)! },
    position, normal: scaled('normal'), uv: scaled('uv'), bone: raw('bone') as Uint8Array, weight: scaled('weight'), index: raw('index') as Uint16Array, part: raw('part') as Uint8Array,
    scalp: scaled('scalp'), beard: scaled('beard'),
    shape: name => scaled('shape:' + name), order: header.bones.map(({ name }) => name), chain: inOrder(header.bones.map(({ name }) => name)), room: header.room, plain: header.plain,
    joints: new Map(header.bones.map(placed)),
    palm: { L: new THREE.Vector3(...header.palm.L), R: new THREE.Vector3(...header.palm.R) },
    kit: {
      position: kit, uv: scaled('kit:uv'), bone: raw('kit:bone') as Uint8Array, weight: scaled('kit:weight'), index: raw('kit:index') as Uint16Array, weld: welded(kit),
      shade: scaled('kit:shade'), spot: raw('kit:spot') as Uint8Array, shape: name => scaled('kit:shape:' + name), net: raw('kit:net') as Uint16Array, room: scaled('kit:room'), layout: header.net,
    },
  };
});

/** Pictures belong to one view, because each view has its own graphics memory to give back. */
async function picture(name: string, flat = false) {
  const texture = await new THREE.TextureLoader().loadAsync(`${modelFolder}${name}.webp`);
  if (!flat) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
export async function athleteModel(): Promise<Model> {
  const [model, dark, light, hair] = await Promise.all([bodyModel(), picture('athlete-dark'), picture('athlete-light'), picture('athlete-hair', true)]);
  return { ...model, skins: { dark, light, hair } };
}

/** What turns the shared figure into a referee: a shirt and trousers, a joint for every finger, and less skin to draw. */
export type Suit = Pick<Kit, 'position' | 'uv' | 'bone' | 'weight' | 'index' | 'weld' | 'shade' | 'shape'> & {
  /** Where a number on the back goes in the shirt's picture: across and down it for each metre across and up, then the middle. */
  back: number[];
};
const suitModel = once(async () => {
  const [{ header, raw, scaled }, body] = await Promise.all([modelFile<{ bones: Placed[]; back: number[]; arrays: Arrays }>('official'), bodyModel()]);
  const position = scaled('position'), bone = Uint8Array.from(body.bone), weight = Float32Array.from(body.weight), bones = raw('hand:bone'), weights = scaled('hand:weight'), order = [...body.order, ...header.bones.map(({ name }) => name)];
  raw('hand:point').forEach((point, i) => { for (let k = 0; k < 4; k++) { bone[point * 4 + k] = bones[i * 4 + k]; weight[point * 4 + k] = weights[i * 4 + k]; } });
  const suit: Suit = { position, uv: scaled('uv'), bone: raw('bone') as Uint8Array, weight: scaled('weight'), index: raw('index') as Uint16Array, weld: welded(position), shade: scaled('shade'), shape: name => scaled('shape:' + name), back: header.back };
  return { suit, body: { ...body, bone, weight, order, chain: inOrder(order), joints: new Map([...body.joints, ...header.bones.map(placed)]), index: raw('bare') as Uint16Array, under: new Uint8Array(body.under.length) } };
});
export type Officials = { model: Model; suit: Suit; shirt: THREE.Texture; folds: THREE.Texture };
export async function officialModel(code: Code, skins: Model['skins']): Promise<Officials> {
  const [{ suit, body }, shirt, folds] = await Promise.all([suitModel(), picture('official-' + code), picture('official-folds', true)]);
  return { suit, model: { ...body, skins }, shirt, folds };
}
