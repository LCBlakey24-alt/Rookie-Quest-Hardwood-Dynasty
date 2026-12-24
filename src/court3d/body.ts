import * as THREE from 'three';
import type { Foot } from '../game/courtFeet';
import type { Actor, Vec } from '../game/courtStage';
import type { Arm } from '../game/officialSignals';
import type { HeldArms } from '../game/officials';
import { digits, parentBone, stemOf, type Bone, type End, type Joint, type Model } from './athleteModel';
import { Cloth, type NetShape } from './cloth';
import { physiqueOf, type Measured, type Physique } from './physique';

// One person on the court: the shared figure in their own proportions, face and colours. A player wears their club's kit. The
// model is two metres tall, faces +z and its right hand is on the -x side. At rest every limb hangs straight down.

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

const { lerp, clamp, smoothstep } = THREE.MathUtils;

/** The way each point of a surface faces. Points in one place face one way, so a seam in the picture never shows. */
export function facing(position: ArrayLike<number>, index: ArrayLike<number>, weld: Uint32Array) {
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
    wrist: palm, fingers: palm, tips: palm, thumb: palm, thumbTip: palm, index: palm, indexTip: palm, middle: palm, middleTip: palm, ring: palm, ringTip: palm, little: palm, littleTip: palm, seat: limb, thigh: limb, patella: limb, knee: limb, ankle: foot, toe: foot,
  };
  const joints: Joints = new Map(), moves = new Map<Joint, THREE.Matrix4>();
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
export type Carry = ReturnType<typeof proportioned>['carry'];
/** Move a garment or a head of hair, sewn on the shared figure, to where it sits on this player. */
function refit(geometry: THREE.BufferGeometry, carry: Carry) {
  const place = geometry.getAttribute('position');
  place.array.set(carry(place.array, geometry.getAttribute('skinIndex').array, geometry.getAttribute('skinWeight').array));
  return geometry;
}

/** The kit in one player's size: mixed from the same builds as the body in it, then carried to that body's proportions. */
function dressed({ kit }: Model, build: Physique['build'], carry: Carry) {
  const { uv, bone, weight, index, weld, shade, spot, net, room, layout } = kit, flat = Float32Array.from(kit.position);
  for (const [name, share] of Object.entries(build)) if (share && name !== 'defined') kit.shape(name).forEach((move, i) => { flat[i] += move * share; });
  const placed = carry(flat, bone, weight), geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(placed, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(facing(placed, index, weld), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  geometry.setAttribute('spot', new THREE.BufferAttribute(spot, 3));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const picked = (from: ArrayLike<number>, size: number) => Float32Array.from({ length: net.length * size }, (_, i) => from[net[Math.floor(i / size)] * size + i % size]);
  return { geometry, net: { shape: layout, at: picked(placed, 3), bone: picked(bone, 4), weight: picked(weight, 4), room } };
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
  const { position, uv, bone, weight, index, part, order, room, plain, scalp, weld, shade, under } = model, count = part.length;
  const shaped = Float32Array.from(position);
  for (const [name, share] of [...Object.entries(build), ...Object.entries(look.face)]) if (share) model.shape(name).forEach((move, i) => { shaped[i] += move * share; });
  const placed = carry(shaped, bone, weight), normal = facing(placed, index, weld);
  const tint = (value: string) => new THREE.Color(value).multiplyScalar(1 / room);
  const skin = tint(look.skin), shoe = tint(look.shoe), sock = tint(look.sock), eye = new THREE.Color(1, 1, 1).multiplyScalar(1 / (room * 1.4));
  const colour = new Float32Array(count * 3), finish = new Float32Array(count * 2), fuzz = new Float32Array(count * 4);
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
    // Eyes are wet and socks are wool. The forehead, nose and shoulders of someone playing hard shine a little.
    finish[i * 2] = part[i] === 1 ? .5 + shade[i] / 2 : shade[i];
    finish[i * 2 + 1] = [position[i * 3 + 1] > 1.52 ? .47 : .53, .12, .62, .95][part[i]];
    const [ink, strength] = inkAt(i);
    ink.toArray(fuzz, i * 4);
    fuzz[i * 4 + 3] = strength;
  }
  const worn = { at: [] as number[], normal: [] as number[], uv: [] as number[], bone: [] as number[], weight: [] as number[], colour: [] as number[], finish: [] as number[], index: [] as number[] };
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
          worn.uv.push(...plain); worn.colour.push(...paint.toArray()); worn.finish.push(shade[i], .82);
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
  geometry.setAttribute('finish', new THREE.BufferAttribute(join(finish, worn.finish), 2));
  geometry.setAttribute('fuzz', new THREE.BufferAttribute(join(fuzz, worn.at.flatMap((_, i) => i % 3 ? [] : [0, 0, 0, 0])), 4));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from([...bone, ...worn.bone]), 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(join(weight, worn.weight), 4));
  const seen = index.filter((_, i) => { const first = i - i % 3; return !(under[index[first]] && under[index[first + 1]] && under[index[first + 2]]); });
  geometry.setIndex(new THREE.BufferAttribute(Uint16Array.from([...seen, ...worn.index]), 1));
  return { geometry, shaped };
}

const down = new THREE.Vector3(0, -1, 0), upright = new THREE.Vector3(0, 1, 0), sideways = new THREE.Vector3(1, 0, 0);
const v = () => new THREE.Vector3();
const scratch = { s: new THREE.Quaternion(), target: v(), to: v(), pole: v(), elbow: v(), fore: v(), joint: v(), side: v(), ball: v(), idle: v(), aim: v(), upper: v(), lower: v(), knee: v(), thigh: v(), across: v(), ankle: { L: v(), R: v() }, m: new THREE.Matrix4(), q: new THREE.Quaternion(), r: new THREE.Quaternion(), e: new THREE.Euler() };
const turn = (x: number, y = 0, z = 0) => scratch.q.setFromEuler(scratch.e.set(x, y, z, 'YXZ'));

/** What a body needs to know to stand somewhere. A referee has no ball to reach for, but talks with both arms. */
export type Posed = Pick<Actor, 'x' | 'z' | 'heading' | 'stature' | 'speed' | 'feet' | 'lean' | 'tilt' | 'look'> & Partial<Pick<Actor, 'lift' | 'crouch' | 'snap' | 'reach' | 'twist' | 'hand'>> & { arms?: HeldArms };

export class Person {
  readonly root = new THREE.Group();
  readonly bone = {} as Record<Bone, THREE.Bone> & Partial<Record<Joint, THREE.Bone>>;
  readonly skeleton: THREE.Skeleton;
  readonly body: Physique;
  protected readonly carry: Carry;
  private readonly meshes: THREE.SkinnedMesh[] = [];
  private readonly rest = {} as Record<Joint, THREE.Vector3>;
  private readonly length: { upper: number; fore: number; thigh: number; shin: number; ankle: number };
  private readonly flex: Record<End, THREE.Vector3>;
  /** The way each elbow folds, as a turn about the hanging arm. */
  private readonly hinge: Record<End, number>;
  /** How a joint is bent where the figure was drawn. The joint halfway through a bend starts from here. */
  private readonly drawn = {} as Record<Joint, THREE.Quaternion>;

  constructor(protected readonly model: Model, look: Look, measured: Measured, materials: { skin: Record<'dark' | 'light', THREE.Material>; hair: Record<Weave, THREE.Material> }) {
    this.body = physiqueOf(measured, { ...model.figure, crown: crownOf(model, look.face) });
    const { joints, carry } = proportioned(model, this.body);
    this.carry = carry;
    for (const name of model.chain) {
      const parent = parentBone(name), { at, turn: rest } = joints.get(name)!, bone = this.bone[name] = new THREE.Bone(), from = parent ? joints.get(parent) : undefined;
      // The library's figure stands with its arms out. Undoing each joint's turn makes "no rotation" mean "hanging down".
      this.rest[name] = from ? at.clone().sub(from.at).applyMatrix4(from.turn.clone().transpose()) : at.clone();
      bone.position.copy(this.rest[name]);
      if (parent) this.bone[parent]!.add(bone);
      this.drawn[name] = new THREE.Quaternion().setFromRotationMatrix(from ? from.turn.clone().transpose().multiply(rest) : rest);
    }
    this.root.add(this.bone.hips);
    this.skeleton = new THREE.Skeleton(model.order.map(name => this.bone[name]!), model.order.map(name => joints.get(name)!.turn.clone().setPosition(joints.get(name)!.at).invert()));
    const { rest } = this;
    this.length = { upper: rest.elbowL.length(), fore: rest.cuffL.length() + rest.fingersL.length() * .62, thigh: rest.kneeL.length(), shin: rest.ankleL.length(), ankle: model.joints.get('ankleL')!.at.y };
    const folds = (end: End) => { const { x, z } = down.clone().applyQuaternion(this.drawn[`elbow${end}`]); return Math.atan2(x, z); };
    this.hinge = { L: folds('L'), R: folds('R') };
    this.flex = { L: down.clone().cross(model.palm.L), R: down.clone().cross(model.palm.R) };
    const { geometry, shaped } = figure(model, look, this.body.build, carry), light = new THREE.Color(look.skin).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).l > .52;
    this.wear(geometry, materials.skin[light ? 'light' : 'dark']);
    for (const crown of [hairpiece(model, look, shaped), hairpiece(model, look, shaped, true)]) if (crown) this.wear(refit(crown.geometry, carry), materials.hair[crown.weave]);
  }

  /** Hang a surface on the skeleton: skin, hair or clothes. */
  protected wear(geometry: THREE.BufferGeometry, material: THREE.Material, shadow?: THREE.Material) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    if (shadow) mesh.customDepthMaterial = shadow;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // The bones move the vertices, so the resting bounds say nothing about where the body is.
    mesh.frustumCulled = false;
    this.root.add(mesh);
    mesh.bind(this.skeleton, new THREE.Matrix4());
    this.meshes.push(mesh);
  }

  dispose() {
    this.meshes.forEach(mesh => mesh.geometry.dispose());
    this.skeleton.dispose();
  }

  /** Stand where the stage says, in the pose it describes. `time` only drives breathing. */
  pose(actor: Posed, time: number) {
    const { bone, length } = this, scale = actor.stature / 2, { feet: { left, right }, crouch = 0, lift = 0, snap = 0, twist = 0, tilt } = actor;
    const run = clamp((actor.speed - 1.2) / 4.8, 0, 1), moving = clamp(actor.speed / 1.1, 0, 1);
    this.root.position.set(actor.x, 0, actor.z);
    this.root.rotation.y = actor.heading;
    this.root.scale.setScalar(scale);

    const ankle = { L: this.ankle('L', left, actor), R: this.ankle('R', right, actor) };
    /** How far the left foot is ahead of the right one: hips and shoulders turn against each other as it changes. */
    const split = clamp(ankle.L.z - ankle.R.z, -1.1, 1.1);
    const under = (load: number, z: number) => load * (1 - Math.min(1, (z / .44) ** 2)), onLeft = under(left.load, ankle.L.z), onRight = under(right.load, ankle.R.z);
    const idle = (1 - moving) * Math.min(left.load, right.load), breath = Math.sin(time * 1.7 + actor.stature * 40) * .006 * (1 - run), shift = Math.sin(time * .5 + actor.stature * 90) * .016 * idle;
    const swivel = -split * .2 * moving, drop = (onLeft - onRight) * .05 * moving;
    bone.hips.quaternion.copy(turn(actor.lean * .42 + crouch * .14, swivel + twist * .16, drop - tilt * .55 - shift));
    // Hips ride as high as the knees allow, sink over a bent leg, and rise between the steps of a run.
    const fold = .1 + crouch * 1.42 + run * .36, hips = bone.hips.position;
    hips.set(tilt * .3 + (onLeft - onRight) * .022 * moving + shift, (length.thigh + length.shin) * Math.cos(fold / 2) + length.ankle + lift / scale + breath + run * .03 * (1 - 2 * Math.max(onLeft, onRight)), -crouch * .1);
    // Nobody can stand on a foot their leg does not reach.
    let low = 0;
    for (const [end, foot] of [['L', left], ['R', right]] as const) {
      const joint = scratch.joint.copy(this.rest[`thigh${end}`]).applyQuaternion(bone.hips.quaternion), far = Math.hypot(hips.x + joint.x - ankle[end].x, hips.z + joint.z - ankle[end].z);
      const reach = (length.thigh + length.shin) * .994;
      low = Math.max(low, foot.load * (hips.y + joint.y - ankle[end].y - Math.sqrt(Math.max(.05, reach * reach - far * far))));
    }
    // Past a deep lunge the foot that is left behind comes up instead: nobody drops into the splits.
    hips.y -= low < .14 ? low : .14 + .16 * (1 - Math.exp((.14 - low) / .16));
    for (const [end, foot, s] of [['L', left, 1], ['R', right, -1]] as const) this.stride(end, foot, foot.yaw - actor.heading, crouch, s);
    bone.spine.quaternion.copy(turn(actor.lean * .36 + crouch * .22, twist * .38 - swivel * .75, -tilt * .25 - drop * .6 + shift * .7));
    bone.chest.quaternion.copy(turn(actor.lean * .22 + crouch * .12 - Math.min(1, lift / .2) * .06 + breath * 2, twist * .46 - swivel * .95, -tilt * .15 - drop * .4));

    // Eyes on the ball, within the reach of a neck.
    const yaw = Math.atan2(actor.look[0] - actor.x, actor.look[2] - actor.z) - actor.heading - twist;
    const far = Math.hypot(actor.look[0] - actor.x, actor.look[2] - actor.z);
    const seen = Math.max(-1.05, Math.min(1.05, Math.atan2(Math.sin(yaw), Math.cos(yaw)))) * (Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))) > 2.4 ? .3 : 1);
    const nod = Math.max(-.55, Math.min(.5, Math.atan2(actor.look[1] - actor.stature * .93 - lift, Math.max(.6, far))));
    const forward = actor.lean + crouch * .46;
    bone.neck.quaternion.copy(turn(-forward * .4 - nod * .4, seen * .4, tilt * .35));
    bone.head.quaternion.copy(turn(-forward * .45 - nod * .6, seen * .6, tilt * .35));

    // Hanging arms pull the collarbones down a little.
    for (const [end, s] of [['L', 1], ['R', -1]] as const) bone[`clavicle${end}`].quaternion.copy(turn(0, 0, -s * .1));
    this.root.updateMatrixWorld(true);
    for (const [end, s, reach, sign] of [['L', 1, actor.reach?.left, actor.arms?.left], ['R', -1, actor.reach?.right, actor.arms?.right]] as const) {
      // Each arm goes with the opposite leg.
      const swing = -split * s * moving * (.3 + .55 * run), { upper, lower } = scratch;
      // Where an idle arm hangs and swings, as the way its two halves point.
      const hang = turn(-swing - .08 + forward * .5, 0, s * (.24 + crouch * .12)), fold = .28 + 1.15 * run * moving + Math.max(0, swing) * .4;
      upper.copy(down).applyQuaternion(hang);
      lower.set(0, -Math.cos(fold), Math.sin(fold)).applyQuaternion(hang);
      const weight = reach ? actor.reach!.weight : 0;
      for (const name of ['twist', 'cuff', 'wrist'] as const) bone[`${name}${end}`].quaternion.identity();
      if (weight > .001) this.stretch(end, reach!, actor.look, s, weight, snap * ((end === 'R') === (actor.hand !== -1) ? 1 : .35), actor.reach!.flare ?? 0);
      else if (sign) this.signal(end, sign, s);
      else this.fold(end);
      // A resting hand hangs half closed; one on the ball opens around it.
      const close = lerp(lerp(.38 + run * .35, .16, weight), 1.2, (actor.reach?.grip ?? 0) * weight);
      this.close(end, close, sign);
    }
  }

  /** Where an ankle has to be, on the figure, for the foot to rest where the stage says. A rising heel turns about the ball of the foot. */
  private ankle(end: End, { x, z, up, yaw, pitch }: Foot, actor: Posed) {
    const { ankle: { [end]: to }, q } = scratch, scale = actor.stature / 2, dx = (x - actor.x) / scale, dz = (z - actor.z) / scale;
    const across = Math.cos(actor.heading), ahead = Math.sin(actor.heading), toe = this.rest[`toe${end}`], face = q.setFromAxisAngle(upright, yaw - actor.heading);
    to.set(toe.x, toe.y, toe.z).applyQuaternion(face).add(scratch.side.set(dx * across - dz * ahead, this.length.ankle + up / scale, dx * ahead + dz * across));
    return to.sub(scratch.side.copy(toe).applyQuaternion(face.multiply(scratch.r.setFromAxisAngle(sideways, Math.max(0, pitch)))));
  }

  /** Bend a hip and a knee until the ankle is where it has to be, with the knee over the foot, and set the foot down. */
  private stride(end: End, { up, pitch }: Foot, yaw: number, crouch: number, side: number) {
    const { ankle: { [end]: to }, joint, knee, thigh, across, m, q, r } = scratch, { bone, length } = this, { thigh: a, shin: b } = length, hips = bone.hips;
    joint.copy(this.rest[`thigh${end}`]).applyQuaternion(hips.quaternion).add(hips.position);
    const line = across.copy(to).sub(joint), far = clamp(line.length(), .3, a + b - .002);
    line.normalize();
    const open = yaw * .5 + side * (.04 + crouch * .2);
    knee.set(Math.sin(open), 0, Math.cos(open)).addScaledVector(line, -Math.sin(open) * line.x - Math.cos(open) * line.z).normalize();
    const along = clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1);
    thigh.copy(line).multiplyScalar(-along).addScaledVector(knee, -Math.sqrt(1 - along * along));
    knee.addScaledVector(thigh, -knee.dot(thigh)).normalize();
    m.makeBasis(across.crossVectors(thigh, knee), thigh, knee);
    const world = q.setFromRotationMatrix(m), bend = Math.PI - Math.acos(clamp((a * a + b * b - far * far) / (2 * a * b), -1, 1));
    bone[`thigh${end}`].quaternion.copy(r.copy(hips.quaternion).invert().multiply(world));
    bone[`knee${end}`].quaternion.setFromAxisAngle(sideways, bend);
    this.halfway(`seat${end}`, `thigh${end}`);
    this.halfway(`patella${end}`, `knee${end}`);
    const shin = r.copy(world).multiply(bone[`knee${end}`].quaternion).invert();
    bone[`ankle${end}`].quaternion.copy(shin).multiply(turn(pitch, yaw));
    // The toes stay flat while the heel comes up.
    bone[`toe${end}`].quaternion.setFromAxisAngle(sideways, -Math.max(0, pitch) * clamp(1 - up / .08, 0, 1) * .9);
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
  private stretch(end: End, point: Vec, ball: Vec, side: number, weight: number, snap: number, flare: number) {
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
    // A shooter keeps the elbow in and under the ball. Somebody protecting it, or going up in a crowd, has them out wide.
    const tuck = Math.max(0, -flare), out = Math.max(0, flare);
    pole.set(side * (.55 + overhead * .7) * (1 - .8 * tuck) + side * .6 * out, -1 + overhead * .9 + .6 * out, -.45 + overhead * .9 + .5 * tuck);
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
      this.roll(end, Math.atan2(face.x, face.z) - Math.atan2(palm.x, palm.z), weight, 1.5);
      const tip = clamp(Math.atan2(-face.y, Math.hypot(face.x, face.z)), -.9, .7) * weight;
      // A shooter's hand waves the ball goodbye.
      wrist.quaternion.setFromAxisAngle(this.flex[end], lerp(tip * .8, 1.05, snap));
    }
  }

  /** Turn a palm by rolling the forearm. Its two bones cross a little more with every step from the elbow to the wrist. */
  private roll(end: End, angle: number, weight: number, limit: number) {
    const turned = clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -limit, limit) * weight;
    this.bone[`twist${end}`].quaternion.setFromAxisAngle(upright, turned * .5);
    this.bone[`cuff${end}`].quaternion.setFromAxisAngle(upright, turned);
  }

  /** Hold an arm the way a signal asks, whatever the body underneath is doing. */
  private signal(end: End, { upper: above, lower: below, palm: open, wrist, weight }: Arm & { weight: number }, side: number) {
    const { upper, lower, aim, q, r } = scratch, { bone } = this, trunk = r.copy(bone.hips.quaternion).multiply(bone.spine.quaternion).multiply(bone.chest.quaternion).invert();
    aim.set(...above).normalize();
    // A raised arm starts from the collarbone.
    const collar = bone[`clavicle${end}`].quaternion.setFromEuler(scratch.e.set(0, -side * Math.max(0, aim.z) * .2 * weight, side * lerp(-.1, this.body.raise * smoothstep(aim.y, -.2, 1) - .1 * (1 - smoothstep(aim.y, -.6, .2)), weight), 'YXZ'));
    const from = scratch.s.copy(collar).invert().multiply(trunk);
    upper.normalize().lerp(aim.applyQuaternion(from), weight);
    lower.normalize().lerp(aim.set(...below).normalize().applyQuaternion(from), weight);
    this.fold(end);
    aim.set(...open).normalize().applyQuaternion(from).applyQuaternion(q.copy(bone[`shoulder${end}`].quaternion).multiply(bone[`elbow${end}`].quaternion).invert());
    const palm = this.model.palm[end];
    if (Math.hypot(aim.x, aim.z) > .05) this.roll(end, Math.atan2(aim.x, aim.z) - Math.atan2(palm.x, palm.z), weight, 2.1);
    bone[`wrist${end}`].quaternion.setFromAxisAngle(this.flex[end], wrist * weight);
  }

  /** Close a hand: all of it by `close`, or finger by finger where it has them and a signal asks. */
  private close(end: End, close: number, sign?: Arm & { weight: number }) {
    const { bone, flex: { [end]: across } } = this, { q } = scratch, weight = sign?.weight ?? 0;
    bone[`fingers${end}`].quaternion.setFromAxisAngle(across, close);
    bone[`tips${end}`].quaternion.setFromAxisAngle(across, close * 1.25);
    if (!bone[`index${end}`]) return;
    const palm = this.model.palm[end], side = end === 'L' ? 1 : -1;
    for (const [n, name] of digits.entries()) {
      const base = bone[`${name}${end}`]!, tip = bone[`${name}Tip${end}`]!, folded = sign ? sign.hand.fold[n] : 0;
      if (!n) {
        // A thumb closes across the palm, over the fingers.
        base.quaternion.setFromAxisAngle(across, lerp(.1, folded * -.22, weight)).multiply(q.setFromAxisAngle(palm, -side * lerp(.14, lerp(-.12, .42, folded), weight)));
        tip.quaternion.setFromAxisAngle(palm, -side * lerp(.15, folded * .85, weight)).multiply(q.setFromAxisAngle(across, folded * -.34 * weight));
        continue;
      }
      const bent = lerp(close * (.8 + n * .08), .04 + folded * 1.42, weight), fan = (sign?.hand.spread ?? 0) * weight * (2.4 - n) * .13 * (1 - folded);
      base.quaternion.setFromAxisAngle(palm, side * fan).multiply(q.setFromAxisAngle(across, bent));
      tip.quaternion.setFromAxisAngle(across, lerp(close * 1.2, .05 + folded * 1.75, weight));
    }
  }
}

type Fabric = { cloth: (map: THREE.Texture, drift: THREE.Texture, net: NetShape) => { look: THREE.Material; shadow?: THREE.Material } };
/** A player: a person in their club's vest and shorts, which hang loose and move. */
export class Athlete extends Person {
  private readonly cloth: Cloth;
  private readonly drift: THREE.DataTexture;
  private readonly fabric: ReturnType<Fabric['cloth']>;

  constructor(model: Model, look: Look, measured: Measured, kit: THREE.Texture, materials: ConstructorParameters<typeof Person>[3] & Fabric) {
    super(model, look, measured, materials);
    const worn = dressed(model, this.body.build, this.carry);
    this.cloth = new Cloth(worn.net, this.body.scale);
    this.drift = new THREE.DataTexture(this.cloth.picture, this.cloth.width, this.cloth.height, THREE.RGBAFormat, THREE.FloatType);
    this.drift.needsUpdate = true;
    this.fabric = materials.cloth(kit, this.drift, worn.net.shape);
    this.wear(worn.geometry, this.fabric.look, this.fabric.shadow);
  }

  dispose() {
    super.dispose();
    this.fabric.look.dispose();
    this.fabric.shadow?.dispose();
    this.drift.dispose();
  }

  /** Let the loose cloth catch up with the body. `dt` is in seconds; without one the cloth simply goes where the body carries it. */
  sway(dt?: number) {
    this.root.updateMatrixWorld(true);
    this.skeleton.update();
    if (dt === undefined) this.cloth.rest();
    else this.cloth.step(this.skeleton.boneMatrices!, dt, this.root.rotation.y);
    this.drift.needsUpdate = true;
  }
}
