import * as THREE from 'three';
import type { Vec } from '../game/courtStage';
import { Workshop, type HallColours, type HallPrints, type Kit } from './parts';

// What hangs above the court: the lights, one more system for every level of the lighting a club has bought, the big
// scoreboard, and the cameras that fly.

export type Rig = { group: THREE.Group; update: (dt: number, ball: Vec) => void };
type Look = { grade: number; lighting: number; cameras: number; roof: number; colours: HallColours; prints: HallPrints; signs: THREE.Material[] };

export function buildRig({ own, paint }: Kit, { grade, lighting, cameras, roof, colours, prints, signs }: Look): Rig {
  const group = new THREE.Group(), shop = new Workshop(), small = grade < 2;
  const frame = paint(small ? '#59626c' : '#2a333d', .6), black = paint('#0d1218', .6), steel = paint('#9aa3ab', .4);
  const lamp = own(new THREE.MeshBasicMaterial({ color: '#fff7e4', toneMapped: false })), club = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(colours.trim).lerp(new THREE.Color('#ffffff'), .25), toneMapped: false }));

  /** A lattice beam: four tubes with a zigzag between them. */
  function truss(a: Vec, b: Vec, thick = .3) {
    const across = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]), long = Math.hypot(b[0] - a[0], b[2] - a[2]), h = thick / 2, bays = Math.max(2, Math.round(long / (thick * 2.6)));
    const at = (n: number, side: number, up: number): Vec => [a[0] + (b[0] - a[0]) * n + (across ? 0 : side * h), a[1] + up * h, a[2] + (b[2] - a[2]) * n + (across ? side * h : 0)];
    for (const side of [1, -1]) for (const up of [1, -1]) shop.bar(frame, at(0, side, up), at(1, side, up), .035, 4);
    for (let i = 0; i < bays; i++) for (const side of [1, -1]) shop.bar(frame, at(i / bays, side, i % 2 ? 1 : -1), at((i + 1) / bays, side, i % 2 ? -1 : 1), .02, 4);
  }
  /** A floodlight turned to the middle of the court. */
  function flood([x, y, z]: Vec, size = .5) {
    const down = Math.atan2(y - 1, Math.hypot(x, z));
    shop.at(x, y, z, Math.atan2(-x, -z)).box(black, [size, size * .7, .12], [0, 0, 0], 0, [down, 0, 0]).box(lamp, [size * .88, size * .58, .02], [0, -Math.sin(down) * .07, Math.cos(down) * .07], 0, [down, 0, 0]);
    shop.at();
  }

  // Every hall has rows of lamps over the floor. Better ones replace them with long LED strips.
  const rows = lighting < 4 ? [-3.5, 3.5] : [-9, -3.5, 3.5];
  for (const z of rows) {
    if (small) shop.bar(frame, [-17, roof + .3, z], [17, roof + .3, z], .1, 4); else truss([-17, roof + .2, z], [17, roof + .2, z]);
    if (lighting > 4) for (let x = -14; x <= 14; x += 4) shop.box(black, [3.5, .09, .2], [x, roof - .06, z]).box(lamp, [3.4, .02, .15], [x, roof - .115, z]);
    else for (let x = -15; x <= 15; x += 5) shop.box(black, [1.6, .1, .56], [x, roof + .04, z]).box(lamp, [1.5, .05, .48], [x, roof - .03, z]);
  }
  if (lighting > 1) for (const x of [15.5, -15.5]) {
    if (!small) truss([x, roof, -8.5], [x, roof, 8.5]); else shop.bar(frame, [x, roof, -8.5], [x, roof, 8.5], .1, 4);
    for (const z of [-3, -1.8, 1.8, 3]) flood([x, roof - .4, z]);
  }
  if (lighting > 2) for (const x of [15.5, -15.5]) for (const z of [8.2, -8.2]) for (const n of [0, 1, 2]) flood([x + (n - 1) * .55 * Math.sign(-x * z), roof - .4 - (n % 2) * .45, z]);
  if (lighting > 3) for (const x of [-7.5, 7.5]) { truss([x, roof + .2, -9], [x, roof + .2, 9]); for (const z of [-7, -6.3, 6.3, 7]) flood([x, roof - .3, z], .6); }
  // Broadcast banks: a wall of lamps each side of the camera, so that faces are lit from the front.
  if (lighting > 6) for (const x of [-10.5, 0, 10.5]) for (let i = 0; i < 8; i++) flood([x + (i % 4 - 1.5) * .62, roof + (i > 3 ? .5 : 0), 9.4], .55);
  // Moving heads, which are at rest during play.
  if (lighting > 7) for (const z of [-9, 9]) for (let x = -12; x <= 12; x += 3) shop.box(black, [.24, .12, .24], [x, roof - .16, z]).add(black, new THREE.CylinderGeometry(.1, .14, .34, 10), [x, roof - .4, z], [z > 0 ? .5 : -.5, 0, 0]).add(club, new THREE.CylinderGeometry(.09, .09, .02, 10), [x, roof - .57, z + (z > 0 ? -.085 : .085)], [z > 0 ? .5 : -.5, 0, 0]);
  if (lighting > 8) shop.add(club, new THREE.TorusGeometry(5.4, .09, 6, 72), [0, roof - .5, -1.5], [Math.PI / 2, 0, 0]).add(black, new THREE.TorusGeometry(5.4, .16, 6, 72), [0, roof - .34, -1.5], [Math.PI / 2, 0, 0]);
  if (lighting > 9) for (let x = -12; x <= 12; x += 4) for (let z = -6; z <= 6; z += 4) shop.box(black, [1.1, .08, 1.1], [x, roof + .9, z]).box(lamp, [1, .02, 1], [x, roof + .85, z]);

  if (!small) {
    const face = own(new THREE.MeshBasicMaterial({ map: prints.screen, toneMapped: false })), edge = paint(colours.trim, .4), s = grade > 3 ? 1.35 : grade > 2 ? 1.15 : .9;
    const screens = new THREE.Mesh(own(new THREE.BoxGeometry(4 * s, 2.25 * s, 4 * s)), [face, face, black, black, face, face]);
    screens.position.set(0, 9.4, -3);
    group.add(screens);
    shop.at(0, 9.4, -3).box(black, [4.02 * s, .03, 4.02 * s], [0, -1.17 * s - .06, 0]).box(black, [4.02 * s, .03, 4.02 * s], [0, 1.17 * s + .06, 0]).box(edge, [4.12 * s, .1, 4.12 * s], [0, -1.17 * s, 0]).box(edge, [4.12 * s, .1, 4.12 * s], [0, 1.17 * s, 0]);
    for (const x of [1, -1]) for (const z of [1, -1]) shop.box(black, [.12, 2.3 * s, .12], [x * 2.03 * s, 0, z * 2.03 * s]).bar(steel, [x * 1.5 * s, 1.2 * s, z * 1.5 * s], [x * 1.1 * s, roof - 9.4, z * 1.1 * s], .03, 5);
    shop.at();
    // The first two partners hang below the screens, a pair on each side.
    const panel = own(new THREE.PlaneGeometry(1, .25));
    if (signs.length) for (let side = 0; side < 4; side++) for (const n of [0, 1]) {
      const mesh = new THREE.Mesh(panel, signs[n % signs.length]), facing = side * Math.PI / 2, x = (n - .5) * 2.12 * s, z = 2.06 * s;
      mesh.scale.setScalar(2.1 * s);
      mesh.position.set(Math.cos(facing) * x + Math.sin(facing) * z, 9.4 - 1.5 * s, -3 - Math.sin(facing) * x + Math.cos(facing) * z);
      mesh.rotation.y = facing;
      group.add(mesh);
    }
  }
  group.add(shop.finish(own));

  // One camera runs along a rail above the far side, and another flies on wires. Both follow the ball.
  const glass = own(new THREE.MeshBasicMaterial({ color: '#9ec7e6' })), camera = () => new Workshop().box(black, [.3, .26, .4], [0, 0, 0], .04).add(black, new THREE.CylinderGeometry(.09, .08, .24, 12), [0, -.02, .3], [Math.PI / 2, 0, 0]).add(glass, new THREE.CircleGeometry(.07, 12), [0, -.02, .422]);
  const flying: { body: THREE.Group; at: THREE.Vector3; from: (ball: Vec) => Vec; wires?: THREE.LineSegments }[] = [];
  if (cameras > 7) {
    group.add(new Workshop().box(steel, [28, .06, .16], [0, roof - .55, -9]).finish(own));
    const body = camera().box(black, [.26, .3, .2], [0, .25, 0]).finish(own);
    flying.push({ body, at: new THREE.Vector3(0, roof - .95, -9), from: ([x]) => [x * .9, roof - .95, -9] });
  }
  if (cameras > 8) {
    const body = camera().add(black, new THREE.TorusGeometry(.26, .025, 6, 16), [0, .22, 0], [Math.PI / 2, 0, 0]).finish(own);
    const wires = new THREE.LineSegments(own(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3))), own(new THREE.LineBasicMaterial({ color: '#55606b' })));
    wires.frustumCulled = false;
    group.add(wires);
    flying.push({ body, wires, at: new THREE.Vector3(0, 8.6, 3), from: ([x, , z]) => [x * .55, 8.6, 3.4 + z * .15] });
  }
  flying.forEach(({ body }) => group.add(body));
  return { group, update(dt, ball) {
    for (const { body, at, from, wires } of flying) {
      const [x, y, z] = from(ball), ease = 1 - Math.exp(-dt * 1.6);
      at.set(at.x + (x - at.x) * ease, y, at.z + (z - at.z) * ease);
      body.position.copy(at);
      body.lookAt(...ball);
      if (!wires) continue;
      const ends = wires.geometry.attributes.position;
      [[-16, -10], [16, -10], [-16, 10], [16, 10]].forEach(([wx, wz], i) => { ends.setXYZ(i * 2, at.x, at.y + .24, at.z); ends.setXYZ(i * 2 + 1, wx, roof, wz); });
      ends.needsUpdate = true;
    }
  } };
}
