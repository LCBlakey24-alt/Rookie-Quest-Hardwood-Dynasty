import * as THREE from 'three';
import { spill } from './light';
import { modelFile, once, type Arrays } from './files';

// Everyone who is not playing: men and women in ordinary clothes, sitting back or leaning in, who stand up when their
// side scores, and the people at work round the court. One shared drawing per figure, so a full arena costs a handful of
// draw calls.

const figures = ['man', 'big', 'woman', 'girl'] as const;
export type Figure = typeof figures[number];
/** How much detail someone is worth: at work by the court, in the front rows, in the stands, or high up in them. */
type Level = 'work' | 'near' | 'far' | 'deep';
const watching = ['sit', 'lean', 'cheer'] as const, working = ['stand', 'clasp', 'fold', 'hips', 'call', 'operate', 'kneel'] as const;
type Pose = typeof watching[number] | typeof working[number];
/** What each kind of person does: usually, sometimes, and when their side scores. */
const habits = { fan: ['sit', 'lean', 'cheer'], coach: ['fold', 'hips', 'call'], steward: ['stand', 'clasp', 'stand'], camera: ['operate', 'operate', 'operate'], photo: ['kneel', 'kneel', 'kneel'] } as const satisfies Record<string, readonly [Pose, Pose, Pose]>;
type Habit = keyof typeof habits;
type Shape = Partial<Record<Pose, { at: Float32Array; normal: Float32Array }>> & { cloth: Uint8Array; index: Uint16Array };
export type CrowdModel = Record<`${Figure}:${Level}`, Shape>;

export const crowdModel = once(async () => {
  const { raw, scaled } = await modelFile<{ arrays: Arrays }>('crowd');
  const shape = (name: string, poses: readonly Pose[]) => ({ ...Object.fromEntries(poses.map(pose => [pose, { at: scaled(`${name}:${pose}`), normal: scaled(`${name}:${pose}:normal`) }])),
    cloth: raw(name + ':cloth'), index: raw(name + ':index') }) as Shape;
  return Object.fromEntries(figures.flatMap(figure => (['work', 'near', 'far', 'deep'] as const).map(level => [`${figure}:${level}`, shape(`${figure}:${level}`, level === 'work' ? working : watching)]))) as CrowdModel;
});

const hairs = ['#15110f', '#2b1c14', '#4a2f1f', '#7a4a2a', '#b58a4e', '#8d8a86'], legs = ['#141a26', '#24344f', '#2a2c30', '#5a5346', '#3a3f47'];
export const skinTones = ['#f0c4a2', '#d9a27a', '#b97a52', '#8c5637', '#643c29', '#e6b591'];
/** Dark skin goes with dark hair. Others have the whole range. */
const hairFor = (skin: string, roll: number) => skin === '#643c29' || skin === '#8c5637' ? Math.floor(roll * 1.6) : Math.floor(roll * hairs.length);

export type Spectator = {
  at: THREE.Vector3; facing: number; shirt: string; skin: string; scale?: number; figure: Figure;
  /** Whose baskets bring them to their feet: 1 home, -1 visitors, 0 a few of anyone's. Officials stay calm. */
  side: 1 | -1 | 0 | 'calm';
  /** Which part of the hall they sit in. Parts the camera cannot see are not drawn. */
  block?: number;
  /** Close enough to the camera to be worth more detail, or so far off that less will do. */
  near?: boolean; deep?: boolean;
  /** Somebody at work rather than watching from a seat. */
  job?: Exclude<Habit, 'fan'>;
  /** Dark trousers and long sleeves, as in a team's warm-up kit. */
  kitted?: boolean;
};

const setUp = `attribute vec3 lean; attribute vec3 leanOut; attribute vec3 cheer; attribute vec3 cheerOut; attribute vec2 cloth; attribute vec3 skinTone; attribute vec4 mood;
uniform float time; uniform vec2 joy; uniform vec2 talk; uniform vec3 hairs[6]; uniform vec3 legs[5]; uniform float hall;
float glad, lazy, busy;
`;
const pose = `
  // People at work applaud. They do not jump about.
  busy = step(mood.w, -3.5);
  lazy = step(.6, fract(mood.x * 5.7));
  glad = mood.y > 1.5 ? 0. : mood.y > .5 ? joy.x : mood.y < -.5 ? joy.y : max(joy.x, joy.y) * step(.6, fract(mood.x * 9.1));
  glad *= smoothstep(0., .35, glad + fract(mood.x * 7.3) * .5 - .2) * max(busy, step(.2, fract(mood.x * 3.1)));
  // A coach with the players round them.
  glad = max(glad, busy * (mood.y > 1.5 ? 0. : mood.y > .5 ? talk.x : mood.y < -.5 ? talk.y : 0.));
`;

export class Crowd {
  readonly group = new THREE.Group();
  private readonly uniforms;
  private readonly owned: { dispose: () => void }[] = [];
  constructor(model: CrowdModel, people: Spectator[], shade: number, low = 1) {
    this.uniforms = { time: { value: 0 }, joy: { value: new THREE.Vector2() }, talk: { value: new THREE.Vector2() }, hall: { value: shade }, hairs: { value: hairs.map(hex => new THREE.Color(hex)) }, legs: { value: legs.map(hex => new THREE.Color(hex)) } };
    const material = new THREE.MeshLambertMaterial();
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = setUp + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `${pose}
          vec3 objectNormal = normalize(mix(mix(normal, leanOut, lazy), cheerOut, glad));`)
        .replace('#include <color_vertex>', `#include <color_vertex>
          int part = int(cloth.x * 6.375 + .5);
          vec3 shirt = vColor.rgb;
          vColor.rgb = (part == 0 ? shirt : part == 1 ? skinTone : part == 2 ? legs[int(abs(mood.w))]
            : part == 3 ? hairs[int(mood.z)] : part == 4 ? vec3(.05) : mood.w < -.5 || fract(mood.x * 11.3) > .5 ? shirt : skinTone) * cloth.y * hall;`)
        .replace('#include <begin_vertex>', `
          float beat = time * 6.5 + mood.x * 6.28;
          vec3 transformed = mix(mix(position, lean, lazy), cheer + vec3(0., abs(sin(beat)) * .09, .2) * (1. - busy), glad);
          float height = max(0., transformed.y - .5);
          // Applause: palms that were brought together in front of the chest part and meet again, three times a second.
          transformed.x += sign(cheer.x) * busy * glad * smoothstep(.17, .4, cheer.z) * step(1., cheer.y) * .085 * abs(sin(time * 9.5 + mood.x * 6.28));
          transformed.x += sin(time * .8 + mood.x * 40.) * .012 * height + sin(beat * .5) * glad * .06 * height * (1. - busy);
          transformed.z += sin(time * .6 + mood.x * 25.) * .01 * height;`);
    };
    this.owned.push(spill(material, low));
    const matrix = new THREE.Matrix4(), turned = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(), colour = new THREE.Color();
    const groups = new Map<string, { kind: `${Figure}:${Level}`; job: Habit; members: number[] }>(), drawings = new Map<string, THREE.BufferGeometry>();
    people.forEach((person, i) => {
      const { figure, near, deep, block = 0 } = person, job: Habit = person.job ?? 'fan';
      const kind = `${figure}:${job !== 'fan' ? 'work' : near ? 'near' : deep ? 'deep' : 'far'}` as const, key = kind + job + block;
      if (!groups.has(key)) groups.set(key, { kind, job, members: [] });
      groups.get(key)!.members.push(i);
    });
    const drawing = (kind: `${Figure}:${Level}`, job: Habit) => {
      if (!drawings.has(kind + job)) {
        const shape = model[kind], [usual, other, glad] = habits[job].map(pose => shape[pose]!), made = new THREE.BufferGeometry(), set = (name: string, values: Float32Array) => made.setAttribute(name, new THREE.BufferAttribute(values, 3));
        set('position', usual.at); set('normal', usual.normal);
        set('lean', other.at); set('leanOut', other.normal);
        set('cheer', glad.at); set('cheerOut', glad.normal);
        made.setAttribute('cloth', new THREE.BufferAttribute(shape.cloth, 2, true));
        made.setIndex(new THREE.BufferAttribute(shape.index, 1));
        drawings.set(kind + job, made);
      }
      return drawings.get(kind + job)!;
    };
    for (const { kind, job, members } of groups.values()) {
      // Every block of the same figure shares one copy of its points on the graphics card.
      const shared = drawing(kind, job), geometry = new THREE.BufferGeometry();
      for (const [name, values] of Object.entries(shared.attributes)) geometry.setAttribute(name, values);
      geometry.setIndex(shared.index);
      const mesh = new THREE.InstancedMesh(geometry, material, members.length), skins = new Float32Array(members.length * 3), moods = new Float32Array(members.length * 4);
      members.forEach((who, i) => {
        const person = people[who], chance = who * .618 % 1;
        mesh.setMatrixAt(i, matrix.compose(person.at, turned.setFromAxisAngle(up, person.facing), size.setScalar(person.scale ?? 1)));
        mesh.setColorAt(i, colour.set(person.shirt));
        colour.set(person.skin).toArray(skins, i * 3);
        moods.set([chance, person.side === 'calm' ? 2 : person.side, hairFor(person.skin, who * .377 % 1), person.job ? -4 : person.kitted ? -2 : Math.floor((who * .731 % 1) * legs.length)], i * 4);
      });
      geometry.setAttribute('skinTone', new THREE.InstancedBufferAttribute(skins, 3));
      geometry.setAttribute('mood', new THREE.InstancedBufferAttribute(moods, 4));
      // The space the block fills, with room for people to stand up and sway.
      mesh.boundingSphere = new THREE.Box3().setFromPoints(members.map(who => people[who].at)).expandByVector(new THREE.Vector3(1, 2.6, 1)).getBoundingSphere(new THREE.Sphere());
      // Only the people beside the floor are in the court's lights.
      mesh.castShadow = job !== 'fan';
      this.group.add(mesh);
      this.owned.push(geometry, mesh);
    }
  }
  update(time: number, home: number, away: number, talk: readonly [number, number] = [0, 0]) { this.uniforms.time.value = time; this.uniforms.joy.value.set(home, away); this.uniforms.talk.value.set(...talk); }
  dispose() { this.owned.forEach(item => item.dispose()); }
}
