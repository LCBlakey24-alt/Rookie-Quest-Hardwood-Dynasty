import * as THREE from 'three';
import { rimHeight } from '../game/courtStage';

// The hall around the court. It grows with the club's arena grade, from a sports hall with one low stand to a bowl.

export type HallColours = { body: string; motif: string; trim: string; away: string; awayTrim: string };
const matrix = new THREE.Matrix4(), place = new THREE.Vector3(), turned = new THREE.Quaternion(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const random = (seed: number) => { let n = seed; return () => { n = Math.imul(n ^ n >>> 15, 1 | n); n ^= n + Math.imul(n ^ n >>> 7, 61 | n); return ((n ^ n >>> 14) >>> 0) / 4294967296; }; };

function merge(parts: { geometry: THREE.BufferGeometry; kind: number; raise?: boolean }[]) {
  const position: number[] = [], normal: number[] = [], kinds: number[] = [], raises: number[] = [], index: number[] = [];
  for (const { geometry, kind, raise } of parts) {
    const first = position.length / 3;
    position.push(...geometry.getAttribute('position').array);
    normal.push(...geometry.getAttribute('normal').array);
    for (let i = 0; i < geometry.getAttribute('position').count; i++) { kinds.push(kind); raises.push(raise ? 1 : 0); }
    index.push(...Array.from(geometry.index!.array, i => i + first));
    geometry.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  merged.setAttribute('kind', new THREE.Float32BufferAttribute(kinds, 1));
  merged.setAttribute('raise', new THREE.Float32BufferAttribute(raises, 1));
  merged.setIndex(index);
  return merged;
}

/** Everyone who is not playing: a seated figure with a shirt, a skin tone and arms that go up when their side scores. */
export class Crowd {
  readonly mesh: THREE.InstancedMesh;
  private readonly uniforms = { time: { value: 0 }, joy: { value: new THREE.Vector2() } };
  constructor(people: { at: THREE.Vector3; facing: number; shirt: string; skin: string; side: 0 | 1 | -1; scale?: number }[], shade: number) {
    const body = new THREE.CapsuleGeometry(.17, .34, 2, 7).scale(1.12, 1, .72).translate(0, .62, 0);
    const head = new THREE.SphereGeometry(.112, 8, 6).scale(.9, 1.12, 1).translate(0, 1.09, .01);
    const lap = new THREE.BoxGeometry(.34, .16, .46).translate(0, .38, .2);
    const legs = new THREE.BoxGeometry(.32, .42, .14).translate(0, .16, .4);
    const arm = (s: number) => new THREE.CapsuleGeometry(.052, .4, 1, 5).rotateX(-.85).translate(s * .215, .66, .13);
    const hand = (s: number) => new THREE.SphereGeometry(.055, 6, 4).translate(s * .2, .5, .3);
    const geometry = merge([{ geometry: body, kind: 0 }, { geometry: head, kind: 1 }, { geometry: lap, kind: 2 }, { geometry: legs, kind: 2 },
      { geometry: arm(1), kind: 0, raise: true }, { geometry: arm(-1), kind: 0, raise: true }, { geometry: hand(1), kind: 1, raise: true }, { geometry: hand(-1), kind: 1, raise: true }]);
    const skins = new Float32Array(people.length * 3), moods = new Float32Array(people.length * 2);
    const material = new THREE.MeshLambertMaterial();
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = `attribute float kind; attribute float raise; attribute vec3 skinTone; attribute vec2 mood; uniform float time; uniform vec2 joy;\n` + shader.vertexShader
        .replace('#include <color_vertex>', `#include <color_vertex>
          vColor.rgb = kind < .5 ? vColor.rgb : kind < 1.5 ? skinTone : vec3(.035, .045, .07);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float glad = mood.y > .5 ? joy.x : mood.y < -.5 ? joy.y : max(joy.x, joy.y) * .4;
          glad *= smoothstep(0., .35, glad + fract(mood.x * 7.3) * .5 - .2);
          transformed.y += abs(sin(time * 7.5 + mood.x * 6.28)) * glad * .2 + sin(time * 1.1 + mood.x * 40.) * .006;
          if (raise > .5) { float reach = clamp((position.z + .05) / .35, 0., 1.); transformed.y += glad * (.2 + reach * .72); transformed.z *= 1. - glad * .7; }`);
    };
    this.mesh = new THREE.InstancedMesh(geometry, material, people.length);
    const colour = new THREE.Color();
    people.forEach((person, i) => {
      this.mesh.setMatrixAt(i, matrix.compose(person.at, turned.setFromAxisAngle(up, person.facing), size.setScalar(person.scale ?? 1)));
      this.mesh.setColorAt(i, colour.set(person.shirt).multiplyScalar(shade));
      colour.set(person.skin).multiplyScalar(shade).toArray(skins, i * 3);
      moods[i * 2] = (i * .618) % 1; moods[i * 2 + 1] = person.side;
    });
    geometry.setAttribute('skinTone', new THREE.InstancedBufferAttribute(skins, 3));
    geometry.setAttribute('mood', new THREE.InstancedBufferAttribute(moods, 2));
    this.mesh.frustumCulled = false;
  }
  update(time: number, home: number, away: number) { this.uniforms.time.value = time; this.uniforms.joy.value.set(home, away); }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

const skinTones = ['#f0c4a2', '#d9a27a', '#b97a52', '#8c5637', '#643c29', '#e6b591'];
const everyday = ['#2c3440', '#56606d', '#8a8f96', '#e8e4da', '#3b4f6b', '#6b3b3b', '#38543f', '#1c2027', '#b8a68a', '#7a4b2c'];

export type Hall = { group: THREE.Group; crowds: Crowd[]; nets: THREE.Object3D[];
  /** Whatever hangs above the court, which would block a view from overhead. */
  overhead: THREE.Group; dispose: () => void };

export function buildHall(grade: number, colours: HallColours, ribbonMap: THREE.Texture, tableMap: THREE.Texture, screenMap: THREE.Texture, full: boolean): Hall {
  const group = new THREE.Group();
  const owned: { dispose: () => void }[] = [];
  const own = <T extends { dispose: () => void }>(item: T) => { owned.push(item); return item; };
  const solid = (colour: string, roughness = .85, extra: THREE.MeshStandardMaterialParameters = {}) => own(new THREE.MeshStandardMaterial({ color: colour, roughness, ...extra }));
  const box = (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(own(new THREE.BoxGeometry(w, h, d)), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const dark = new THREE.Color(colours.body).lerp(new THREE.Color('#0b1118'), .8);
  const concrete = own(new THREE.MeshStandardMaterial({ color: dark, roughness: .95 }));
  const surround = new THREE.Mesh(own(new THREE.PlaneGeometry(110, 90)), solid(grade < 2 ? '#3d4650' : '#121922', .8));
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -.025;
  surround.receiveShadow = true;
  group.add(surround);

  // Stands: [far side, each end, camera side] rows for the five arena grades.
  const [far, ends, near] = [[4, 0, 0], [7, 4, 0], [11, 8, 3], [16, 13, 4], [21, 17, 4]][Math.max(0, Math.min(4, grade))];
  const rise = .42, tread = .86, next = random(4021 + grade);
  const steps: THREE.Matrix4[] = [], people: ConstructorParameters<typeof Crowd>[0] = [], seats: THREE.Matrix4[] = [];
  const fill = [.55, .7, .8, .86, .92][Math.max(0, Math.min(4, grade))];
  const club = [colours.body, colours.motif, colours.trim, colours.body];
  function stand(rows: number, length: number, from: number, facing: number) {
    const inward = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing)), along = new THREE.Vector3(inward.z, 0, -inward.x);
    turned.setFromAxisAngle(up, facing);
    const lift = grade < 2 ? .1 : .7;
    for (let row = 0; row < rows; row++) {
      const wide = length + row * (grade < 2 ? 0 : .9), y = lift + row * rise, back = from + row * tread;
      place.copy(inward).multiplyScalar(-back - tread / 2).setY(y / 2);
      steps.push(new THREE.Matrix4().compose(place, turned, size.set(wide, y, tread)));
      const places = Math.floor(wide / .6);
      for (let i = 0; i < places; i++) {
        const across = (i - (places - 1) / 2) * .6;
        if (Math.abs(across) % 8.4 > 7.6) continue; // Aisles.
        const spot = new THREE.Vector3().copy(inward).multiplyScalar(-back - .45).addScaledVector(along, across).setY(y);
        seats.push(new THREE.Matrix4().compose(spot, turned, size.setScalar(1)));
        if (next() > fill || (!full && next() > .55)) continue;
        const roll = next(), side = roll < .6 ? 1 : roll < .7 ? -1 : 0, plain = side === 0 || next() < .42;
        people.push({ at: spot.clone().add(new THREE.Vector3((next() - .5) * .08, .02, 0)), facing: facing + (next() - .5) * .3, scale: .92 + next() * .16,
          shirt: plain ? everyday[Math.floor(next() * everyday.length)] : side === 1 ? club[Math.floor(next() * club.length)] : [colours.away, colours.awayTrim][Math.floor(next() * 2)],
          skin: skinTones[Math.floor(next() * skinTones.length)], side });
      }
    }
  }
  const sideLine = grade < 2 ? 11.4 : 12, baseLine = grade < 2 ? 18 : 18.4;
  stand(far, 30, sideLine, 0);
  stand(ends, 17, baseLine, Math.PI / 2);
  stand(ends, 17, baseLine, -Math.PI / 2);
  stand(near, 30, sideLine + .5, Math.PI);

  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, list: THREE.Matrix4[]) => {
    const mesh = own(new THREE.InstancedMesh(own(geometry), material, list.length));
    list.forEach((item, i) => mesh.setMatrixAt(i, item));
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  if (steps.length) instanced(new THREE.BoxGeometry(1, 1, 1), concrete, steps);
  const chair = new THREE.BoxGeometry(.48, .46, .07).translate(0, .55, -.17);
  if (seats.length) instanced(chair, solid('#' + new THREE.Color(colours.body).lerp(new THREE.Color('#1a222c'), .72).getHexString(), .7), seats);

  // Benches and the scorer's table along the far side, opposite the camera.
  const staff: typeof people = [];
  for (const [side, x0, shirt] of [[1, -11.4, colours.body], [-1, 4.4, colours.away]] as const) {
    box(7.4, .42, .5, solid(side === 1 ? colours.motif : colours.awayTrim, .6), x0 + 3.5, .21, -9.95);
    for (let i = 0; i < 7; i++) staff.push({ at: new THREE.Vector3(x0 + .5 + i, .06, -9.9), facing: (next() - .5) * .5, scale: 1.12,
      shirt: i === (side === 1 ? 6 : 0) ? '#20252d' : shirt, skin: skinTones[Math.floor(next() * skinTones.length)], side });
  }
  for (let i = 0; i < 5; i++) staff.push({ at: new THREE.Vector3(-2 + i, .06, -10.35), facing: 0, shirt: '#e6e9ee', skin: skinTones[(i * 2 + 1) % 6], side: 0 });
  const table = new THREE.Mesh(own(new THREE.BoxGeometry(6.4, .78, .55)), [concrete, concrete, solid('#1b232d'), concrete,
    own(new THREE.MeshBasicMaterial({ map: tableMap, toneMapped: false })), concrete]);
  table.position.set(0, .39, -9.55);
  table.castShadow = true;
  group.add(table);
  const crowds = [new Crowd(people, grade < 2 ? .66 : .46), new Crowd(staff, 1)];
  crowds.forEach(crowd => { group.add(crowd.mesh); owned.push(crowd); });

  // A lit ribbon along the front of the far stand and the ends.
  if (grade >= 1) {
    const lit = own(new THREE.MeshBasicMaterial({ map: ribbonMap, toneMapped: false }));
    const ribbon = new THREE.Mesh(own(new THREE.PlaneGeometry(30, .8)), lit);
    ribbon.position.set(0, .44, -sideLine + .16);
    group.add(ribbon);
    for (const s of [1, -1]) if (ends) {
      const end = new THREE.Mesh(own(new THREE.PlaneGeometry(17, .8)), lit);
      end.position.set(s * (baseLine - .16), .44, 0);
      end.rotation.y = -s * Math.PI / 2;
      group.add(end);
    }
  }
  // Walls close a small hall. A big one fades into the dark above the lights.
  const depth = sideLine + far * tread + (grade < 2 ? 1.4 : 4), width = baseLine + ends * tread + (grade < 2 ? 2 : 5), tall = grade < 2 ? 8 : 15;
  const wall = solid(grade < 2 ? '#8b8f8d' : '#0d131b', .95);
  box(width * 2, tall, .3, wall, 0, tall / 2, -depth);
  for (const s of [1, -1]) box(.3, tall, depth * 2, wall, s * width, tall / 2, 0);
  if (grade < 2) {
    const band = solid(colours.body, .8);
    box(width * 2, 1.1, .34, band, 0, 1.75 + far * rise, -depth + .02);
    for (const s of [1, -1]) box(.34, 1.1, depth * 2, band, s * (width - .02), 1.75 + ends * rise, 0);
  }
  const lamp = own(new THREE.MeshBasicMaterial({ color: '#fff7e4', toneMapped: false })), truss = solid(grade < 2 ? '#59626c' : '#1b222c', .7);
  const roof = grade < 2 ? 7.2 : 12.5, overhead = new THREE.Group();
  group.add(overhead);
  for (const z of [-9, -3.5]) { box(34, .12, .12, truss, 0, roof + .3, z, overhead); for (let x = -15; x <= 15; x += 5) box(1.5, .1, .5, lamp, x, roof, z, overhead); }

  if (grade >= 2) {
    const face = own(new THREE.MeshBasicMaterial({ map: screenMap, toneMapped: false })), rim = solid('#0a0f16', .5);
    const s = grade > 3 ? 1.35 : grade > 2 ? 1.15 : .9;
    const screens = new THREE.Mesh(own(new THREE.BoxGeometry(4 * s, 2.25 * s, 4 * s)), [face, face, rim, rim, face, face]);
    screens.position.set(0, 9.4, -3);
    overhead.add(screens);
    box(4.3 * s, .22, 4.3 * s, solid(colours.trim, .4), 0, 9.4 - 1.22 * s, -3, overhead);
  }

  const nets: THREE.Object3D[] = [];
  const orange = solid('#e8511c', .45, { metalness: .3 }), pad = solid(colours.body, .7), steel = solid('#2a333d', .5, { metalness: .5 });
  const glass = own(new THREE.MeshStandardMaterial({ color: '#dff0ff', roughness: .08, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false }));
  const white = own(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .5 }));
  const cord = own(new THREE.LineBasicMaterial({ color: '#f7f7f2', transparent: true, opacity: .92 }));
  const strands: number[] = [];
  const knot = (ring: number, i: number) => {
    const a = (i + ring * .5) / 12 * Math.PI * 2, r = [.226, .19, .158, .138, .13][ring];
    return [Math.cos(a) * r, -ring * .105, Math.sin(a) * r];
  };
  for (let ring = 0; ring < 4; ring++) for (let i = 0; i < 12; i++) strands.push(...knot(ring, i), ...knot(ring + 1, i), ...knot(ring, i), ...knot(ring + 1, i - 1));
  const netGeometry = own(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(strands, 3)));
  for (const s of [1, -1]) {
    const hoop = new THREE.Group();
    hoop.position.set(s * 12.431, rimHeight, 0);
    if (s < 0) hoop.rotation.y = Math.PI;
    const ring = new THREE.Mesh(own(new THREE.TorusGeometry(.229, .015, 8, 28)), orange);
    ring.rotation.x = Math.PI / 2;
    const net = new THREE.LineSegments(netGeometry, cord);
    hoop.add(ring, net);
    nets.push(net);
    box(.16, .05, .14, orange, .3, -.01, 0, hoop);
    const board = box(.03, 1.07, 1.83, glass, .4, .37, 0, hoop);
    board.renderOrder = 2;
    for (const [y, z, dy, dz] of [[.905, 0, .045, 1.83], [-.165, 0, .045, 1.83], [.37, .9, 1.07, .045], [.37, -.9, 1.07, .045],
      [.45, 0, .035, .61], [.02, 0, .035, .61], [.235, .29, .45, .035], [.235, -.29, .45, .035]]) box(.036, dy, dz, white, .4, y, z, hoop);
    box(.05, .1, 1.86, pad, .4, -.23, 0, hoop);
    const arm = box(2.5, .16, .16, steel, 1.65, .15, 0, hoop);
    arm.rotation.z = -.16;
    box(.34, 3.1, .34, pad, 3, -1.5, 0, hoop);
    const foot = box(2, .5, 1, pad, 3.7, -2.8, 0, hoop);
    for (const part of [ring, arm, foot]) part.castShadow = true;
    group.add(hoop);
  }
  return { group, crowds, nets, overhead, dispose: () => owned.forEach(item => item.dispose()) };
}
