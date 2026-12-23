import * as THREE from 'three';
import { modelFile, modelFolder, once, type Arrays } from './files';
import type { NetShape } from './cloth';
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
  joints: Map<Bone, { at: THREE.Vector3; turn: THREE.Matrix4 }>; order: Bone[];
  /** The same joints with every one after the joint it hangs from. */
  chain: Bone[]; palm: Record<End, THREE.Vector3>;
  /** Skin pictures hold 1.0 at this brightness, so that highlights have room above it. */
  room: number;
  /** A spot in the picture with no detail, for anything of one flat colour. */
  plain: [number, number];
  skins: Record<'dark' | 'light' | 'hair', THREE.Texture>;
};

function inOrder(bones: Bone[]) {
  const depth = (bone: Bone): number => { const above = parentBone(bone); return above ? depth(above) + 1 : 0; };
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
    joints: new Map(header.bones.map(({ name, at, turn }) => [name, { at: new THREE.Vector3(...at), turn: new THREE.Matrix4().setFromMatrix3(new THREE.Matrix3().set(...turn as Parameters<THREE.Matrix3['set']>)) }])),
    palm: { L: new THREE.Vector3(...header.palm.L), R: new THREE.Vector3(...header.palm.R) },
    kit: {
      position: kit, uv: scaled('kit:uv'), bone: raw('kit:bone') as Uint8Array, weight: scaled('kit:weight'), index: raw('kit:index') as Uint16Array, weld: welded(kit),
      shade: scaled('kit:shade'), spot: raw('kit:spot') as Uint8Array, shape: name => scaled('kit:shape:' + name), net: raw('kit:net') as Uint16Array, room: scaled('kit:room'), layout: header.net,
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
