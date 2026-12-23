import * as THREE from 'three';
import { rimHeight } from '../game/courtStage';
import { Crowd, skinTones, type CrowdModel, type Figure, type Spectator } from './crowd';

// The hall around the court. It grows with the club's arena grade, from a sports hall with one low stand to a bowl.

/** The pictures a hall is dressed with. */
export type HallPrints = { ribbon: THREE.Texture; table: THREE.Texture; screen: THREE.Texture; banner: THREE.Texture; wall: THREE.Texture;
  /** One panel for each partner seen in that place. */
  signs: Record<'baskets' | 'banners', THREE.Texture[]> };
export type HallColours = { body: string; motif: string; trim: string; away: string; awayTrim: string };
const matrix = new THREE.Matrix4(), place = new THREE.Vector3(), turned = new THREE.Quaternion(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const random = (seed: number) => { let n = seed; return () => { n = Math.imul(n ^ n >>> 15, 1 | n); n ^= n + Math.imul(n ^ n >>> 7, 61 | n); return ((n ^ n >>> 14) >>> 0) / 4294967296; }; };

const everyday = ['#2c3440', '#56606d', '#8a8f96', '#e8e4da', '#3b4f6b', '#6b3b3b', '#38543f', '#1c2027', '#b8a68a', '#7a4b2c'];

export type Hall = { group: THREE.Group; crowds: Crowd[]; nets: THREE.Object3D[];
  /** Whatever hangs above the court, which would block a view from overhead. */
  overhead: THREE.Group;
  /** The roof, which the high cameras would otherwise be above. */
  ceiling: THREE.Group;
  /** What a polished floor would show: hoops, boards, lit screens and lamps. */
  shiny: THREE.Object3D[]; dispose: () => void };

export function buildHall(grade: number, colours: HallColours, prints: HallPrints, crowd: CrowdModel, full: boolean): Hall {
  const group = new THREE.Group(), shiny: THREE.Object3D[] = [];
  const owned: { dispose: () => void }[] = [];
  const own = <T extends { dispose: () => void }>(item: T) => { owned.push(item); return item; };
  const solid = (colour: string, roughness = .85, extra: THREE.MeshStandardMaterialParameters = {}) => own(new THREE.MeshStandardMaterial({ color: colour, roughness, ...extra }));
  const box = (w: number, h: number, d: number, material: THREE.Material | THREE.Material[], x: number, y: number, z: number, parent: THREE.Object3D = group) => {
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
  const steps: THREE.Matrix4[] = [], people: Spectator[] = [], seats: THREE.Matrix4[] = [];
  const fill = [.55, .7, .8, .86, .92][Math.max(0, Math.min(4, grade))];
  const club = [colours.body, colours.motif, colours.trim, colours.body];
  const anyone = (roll: number): Figure => roll < .4 ? 'man' : roll < .54 ? 'big' : roll < .8 ? 'woman' : 'girl';
  function stand(rows: number, length: number, from: number, facing: number, part: number) {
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
        const spot = new THREE.Vector3().copy(inward).multiplyScalar(-back - .52).addScaledVector(along, across).setY(y);
        seats.push(new THREE.Matrix4().compose(spot, turned, size.setScalar(1)));
        if (next() > fill || (!full && next() > .55)) continue;
        const roll = next(), side = roll < .6 ? 1 : roll < .7 ? -1 : 0, plain = side === 0 || next() < .42;
        people.push({ at: spot.clone().addScaledVector(along, (next() - .5) * .07), facing: facing + (next() - .5) * .3, scale: .93 + next() * .12, figure: anyone(next()), near: row < 2,
          block: part + Math.min(2, Math.floor((i / places) * 3)),
          shirt: plain ? everyday[Math.floor(next() * everyday.length)] : side === 1 ? club[Math.floor(next() * club.length)] : [colours.away, colours.awayTrim][Math.floor(next() * 2)],
          // Anyone standing up on the camera's side would put their hands in front of the picture.
          skin: skinTones[Math.floor(next() * skinTones.length)], side: facing === Math.PI ? 'calm' : side });
      }
    }
  }
  const sideLine = grade < 2 ? 11.4 : 12, baseLine = grade < 2 ? 18 : 18.4;
  stand(far, 30, sideLine, 0, 0);
  stand(ends, 17, baseLine, Math.PI / 2, 3);
  stand(ends, 17, baseLine, -Math.PI / 2, 6);
  stand(near, 30, sideLine + .5, Math.PI, 9);

  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, list: THREE.Matrix4[]) => {
    const mesh = own(new THREE.InstancedMesh(own(geometry), material, list.length));
    list.forEach((item, i) => mesh.setMatrixAt(i, item));
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  if (steps.length) instanced(new THREE.BoxGeometry(1, 1, 1), concrete, steps);
  const chairs = solid('#' + new THREE.Color(colours.body).lerp(new THREE.Color('#1a222c'), .72).getHexString(), .7);
  if (seats.length) {
    instanced(new THREE.BoxGeometry(.48, .44, .05).translate(0, .6, -.2), chairs, seats);
    instanced(new THREE.BoxGeometry(.48, .05, .4).translate(0, .355, 0), chairs, seats);
  }

  // Benches and the scorer's table along the far side, opposite the camera.
  const staff: Spectator[] = [];
  for (const [side, x0, shirt] of [[1, -11.4, colours.body], [-1, 4.4, colours.away]] as const) {
    box(7.4, .42, .5, solid(side === 1 ? colours.motif : colours.awayTrim, .6), x0 + 3.5, .21, -9.95);
    for (let i = 0; i < 7; i++) {
      const coach = i === (side === 1 ? 6 : 0);
      staff.push({ at: new THREE.Vector3(x0 + .5 + i, 0, -9.9), facing: (next() - .5) * .5, scale: coach ? 1 : 1.12, figure: 'man', near: true,
        shirt: coach ? '#20252d' : shirt, kitted: true, skin: skinTones[Math.floor(next() * skinTones.length)], side });
    }
  }
  for (let i = 0; i < 5; i++) staff.push({ at: new THREE.Vector3(-2 + i, 0, -10.35), facing: 0, figure: i % 2 ? 'girl' : 'man', near: true, shirt: '#e6e9ee', skin: skinTones[(i * 2 + 1) % 6], side: 'calm' });
  const table = new THREE.Mesh(own(new THREE.BoxGeometry(6.4, .78, .55)), [concrete, concrete, solid('#1b232d'), concrete,
    own(new THREE.MeshBasicMaterial({ map: prints.table, toneMapped: false })), concrete]);
  table.position.set(0, .39, -9.55);
  table.castShadow = true;
  group.add(table);
  shiny.push(table);
  const crowds = [new Crowd(crowd, people, grade < 2 ? .8 : .56), new Crowd(crowd, staff, 1)];
  crowds.forEach(one => { group.add(one.group); owned.push(one); });

  // Club and partner boards along the front of the far stand and the ends: printed in the smallest hall, lit in the others.
  {
    const board = (map: THREE.Texture) => own(grade ? new THREE.MeshBasicMaterial({ map, toneMapped: false }) : new THREE.MeshStandardMaterial({ map, roughness: .7 }));
    const half = own(prints.ribbon.clone());
    half.repeat.x = .5;
    const lit = board(half), ribbon = new THREE.Mesh(own(new THREE.PlaneGeometry(30, .8)), board(prints.ribbon));
    ribbon.position.set(0, .44, -sideLine + .16);
    group.add(ribbon);
    shiny.push(ribbon);
    for (const s of [1, -1]) if (ends) {
      const end = new THREE.Mesh(own(new THREE.PlaneGeometry(17, .8)), lit);
      end.position.set(s * (baseLine - .16), .44, 0);
      end.rotation.y = -s * Math.PI / 2;
      group.add(end);
      shiny.push(end);
    }
  }
  const print = (maps: THREE.Texture[]) => maps.map(map => own(new THREE.MeshStandardMaterial({ map, roughness: .75 })));
  const signs = { baskets: print(prints.signs.baskets), banners: print(prints.signs.banners) }, panel = own(new THREE.PlaneGeometry(1, .25));
  const sign = (at: 'baskets' | 'banners', n: number, wide: number, x: number, y: number, z: number, turn: number, parent: THREE.Object3D) => {
    if (!signs[at].length) return;
    const mesh = new THREE.Mesh(panel, signs[at][n % signs[at].length]);
    mesh.scale.setScalar(wide);
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    parent.add(mesh);
  };
  // Walls close a small hall. A big one fades into the dark above the lights.
  const depth = sideLine + far * tread + (grade < 2 ? 1.4 : 4), width = baseLine + ends * tread + (grade < 2 ? 2 : 5), tall = grade < 2 ? 8 : 15;
  // [how long, where, which way it faces, rows of seats in front]
  const walls: [number, number, number, number, number][] = [[width * 2, 0, -depth, 0, far], [depth * 2, width, 0, -Math.PI / 2, ends], [depth * 2, -width, 0, Math.PI / 2, ends]];
  const night = grade < 2 ? undefined : solid('#0d131b', .95), band = solid(colours.body, .8), cloth = own(new THREE.MeshStandardMaterial({ map: prints.banner, roughness: .9 }));
  const pane = own(new THREE.MeshBasicMaterial({ color: '#8fa9ba' })), frame = solid('#4b545d', .7);
  for (const [long, x, z, facing, rows] of walls) {
    const wall = new THREE.Group();
    wall.position.set(x, 0, z);
    wall.rotation.y = facing;
    group.add(wall);
    if (night) { box(long, tall, .3, night, 0, tall / 2, 0, wall); continue; }
    const print = own(prints.wall.clone());
    print.wrapS = THREE.RepeatWrapping;
    print.repeat.set(long / tall, 1);
    box(long, tall, .3, own(new THREE.MeshStandardMaterial({ map: print, color: '#a4a8a6', roughness: .95 })), 0, tall / 2, 0, wall);
    const stripe = 1.75 + rows * rise;
    box(long, .8, .34, band, 0, stripe, .02, wall);
    for (let i = Math.floor(long / 6.2), n = 0; n < i; n++) sign('banners', n, 2.6, (n - (i - 1) / 2) * 6.2, stripe, .2, 0, wall);
    // High windows with a club banner after every second one.
    const bays = Math.floor(long / 3.1);
    for (let i = 0; i < bays; i++) {
      const across = (i - (bays - 1) / 2) * 3.1;
      if (i % 3 === 1) {
        const banner = new THREE.Mesh(own(new THREE.PlaneGeometry(1.05, 2.1)), cloth);
        banner.position.set(across, Math.max(5.6, stripe + 1.5), .24);
        wall.add(banner);
      } else {
        box(2.5, 1.1, .32, frame, across, 6.7, .02, wall);
        for (const half of [-.6, .6]) box(1.08, .92, .36, pane, across + half, 6.7, .02, wall);
      }
    }
  }
  const lamp = own(new THREE.MeshBasicMaterial({ color: '#fff7e4', toneMapped: false })), truss = solid(grade < 2 ? '#59626c' : '#1b222c', .7);
  const roof = grade < 2 ? 7.2 : 12.5, overhead = new THREE.Group();
  const ceiling = new THREE.Group();
  group.add(overhead, ceiling);
  shiny.push(overhead);
  for (const z of [-9, -3.5]) { box(34, .12, .12, truss, 0, roof + .3, z, overhead); for (let x = -15; x <= 15; x += 5) box(1.5, .1, .5, lamp, x, roof, z, overhead); }

  if (grade < 2) {
    const lining = own(prints.wall.clone());
    lining.wrapS = lining.wrapT = THREE.RepeatWrapping;
    // The ribbed upper part of the wall picture, laid along the hall.
    lining.repeat.set(width / 4, .55);
    lining.offset.y = .43;
    const sheets = new THREE.Mesh(own(new THREE.PlaneGeometry(width * 2, depth * 2)), own(new THREE.MeshBasicMaterial({ map: lining, color: '#50565b' })));
    sheets.position.y = tall;
    sheets.rotation.x = Math.PI / 2;
    ceiling.add(sheets);
    for (let x = -Math.floor(width / 5) * 5; x <= width; x += 5) box(.22, .45, depth * 2, truss, x, tall - .25, 0, ceiling);
  }
  if (grade >= 2) {
    const face = own(new THREE.MeshBasicMaterial({ map: prints.screen, toneMapped: false })), rim = solid('#0a0f16', .5);
    const s = grade > 3 ? 1.35 : grade > 2 ? 1.15 : .9;
    const screens = new THREE.Mesh(own(new THREE.BoxGeometry(4 * s, 2.25 * s, 4 * s)), [face, face, rim, rim, face, face]);
    screens.position.set(0, 9.4, -3);
    overhead.add(screens);
    const edge = solid(colours.trim, .4);
    box(4.3 * s, .22, 4.3 * s, [edge, edge, rim, rim, edge, edge], 0, 9.4 - 1.22 * s, -3, overhead);
    // The first two partners hang below the screens, a pair on each side.
    for (let side = 0; side < 4; side++) {
      const turn = new THREE.Group();
      turn.position.set(0, 9.4 - 1.64 * s, -3);
      turn.rotation.y = side * Math.PI / 2;
      overhead.add(turn);
      for (const n of [0, 1]) sign('banners', n, 2.1 * s, (n - .5) * 2.12 * s, 0, 2.12 * s, 0, turn);
    }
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
    // The padding faces the court and both sides.
    for (const side of [1, -1]) sign('baskets', 0, 1.8, 3.7, -2.8, side * .505, side > 0 ? 0 : Math.PI, hoop);
    sign('baskets', 0, .92, 2.695, -2.8, 0, -Math.PI / 2, hoop);
    group.add(hoop);
    shiny.push(hoop);
  }
  return { group, crowds, nets, overhead, ceiling, shiny, dispose: () => owned.forEach(item => item.dispose()) };
}
