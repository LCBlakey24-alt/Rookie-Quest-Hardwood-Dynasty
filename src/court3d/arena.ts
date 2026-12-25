import * as THREE from 'three';
import type { Fittings } from '../game/arenaFittings';
import type { Vec } from '../game/courtStage';
import type { Code } from '../game/officialSignals';
import { basketStyle, Stand } from './basket';
import { buildCourtside } from './courtside';
import { Crowd, type CrowdModel } from './crowd';
import { hallKit, Workshop, type HallColours, type HallPrints, type Own } from './parts';
import { spill } from './light';
import { varnished } from './polish';
import { buildRig } from './rig';
import { buildSeating } from './stands';

// The hall around the court. It grows with the club's arena grade, from a sports hall with one low stand to a bowl, and
// shows what the club has bought for it: seats, lights, cameras and baskets.

const random = (seed: number) => { let n = seed; return () => { n = Math.imul(n ^ n >>> 15, 1 | n); n ^= n + Math.imul(n ^ n >>> 7, 61 | n); return ((n ^ n >>> 14) >>> 0) / 4294967296; }; };

export type Hall = { group: THREE.Group; crowds: Crowd[]; baskets: Stand[];
  /** Whatever hangs above the court, which would block a view from overhead. */
  overhead: THREE.Group;
  /** The roof, which the high cameras would otherwise be above. */
  ceiling: THREE.Group;
  /** What a polished floor would show: hoops, boards, lit screens and lamps. */
  shiny: THREE.Object3D[];
  /** Moving adverts and cameras. */
  update: (time: number, dt: number, ball: Vec) => void; dispose: () => void };
type Look = { grade: number; fittings: Fittings; code: Code; /** Lit boards all round the court. */ ring: boolean; colours: HallColours; prints: HallPrints; crowd?: CrowdModel };

export function buildHall({ grade, fittings, code, ring, colours, prints, crowd }: Look): Hall {
  const owned: { dispose: () => void }[] = [], small = grade < 2;
  const own: Own = item => { owned.push(item); return item; };
  const low = small ? .5 : .3, kit = hallKit(own, random(4021 + grade), low), { group, paint, shop, shiny } = kit;
  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(130, 110)), paint(small ? '#3d4650' : '#121922', .8));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.025;
  ground.receiveShadow = true;
  group.add(ground);
  // The boards carry on past the lines, painted in the club's colour.
  const boards = own(prints.apron.clone());
  const apron = own(new THREE.MeshStandardMaterial({ map: boards, color: '#d6d2cc', roughness: .62, envMapIntensity: .3 })), shape = new THREE.Shape([[-17.2, -9.9], [17.2, -9.9], [17.2, 9.9], [-17.2, 9.9]].map(([x, y]) => new THREE.Vector2(x, y)));
  apron.onBeforeCompile = varnished;
  shape.holes.push(new THREE.Path([[-13.99, -7.63], [13.99, -7.63], [13.99, 7.63], [-13.99, 7.63]].map(([x, y]) => new THREE.Vector2(x, y))));
  const around = new THREE.Mesh(own(new THREE.ShapeGeometry(shape)), apron);
  around.rotation.x = -Math.PI / 2;
  around.position.y = -.004;
  around.receiveShadow = true;
  group.add(around);

  const seating = buildSeating(kit, { level: fittings.seating, small, filled: fittings.filled, colours, ribbon: prints.ribbon });
  const courtside = buildCourtside(kit, { grade, cameras: fittings.cameras, ring, colours, prints, seating });
  const { sideLine, baseLine, far, ends } = seating;

  const print = (maps: THREE.Texture[]) => maps.map(map => own(new THREE.MeshStandardMaterial({ map, roughness: .75 })));
  const signs = { baskets: print(prints.signs.baskets), banners: print(prints.signs.banners) }, panel = own(new THREE.PlaneGeometry(1, .25));
  const cloth = own(new THREE.MeshStandardMaterial({ map: prints.banner, roughness: .9, side: THREE.DoubleSide })), flag = own(new THREE.PlaneGeometry(1.05, 2.1));
  const hang = (shape: THREE.BufferGeometry, material: THREE.Material, size: number, [x, y, z]: Vec, parent: THREE.Object3D, turn = 0) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.scale.setScalar(size);
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    parent.add(mesh);
  };
  // Walls close a small hall. A big one fades into the dark above the lights.
  const depth = sideLine + far.back + (small ? 1.4 : 4), width = baseLine + ends.back + (small ? 2 : 5), tall = small ? Math.max(8, 1.8 + far.top + 4.6) : Math.max(15, far.top + 6);
  const roof = small ? tall - .8 : Math.max(12.5, far.top + 4), wood = paint('#6b4a2e', .6), glow = own(new THREE.MeshBasicMaterial({ color: '#46d07a', toneMapped: false })), mat = paint(colours.body, .75);
  // [how long, where, which way it faces, how high the seats in front of it are]
  const walls: [number, number, number, number, number][] = [[width * 2, 0, -depth, 0, far.top], [depth * 2, width, 0, -Math.PI / 2, ends.top], [depth * 2, -width, 0, Math.PI / 2, ends.top]];
  const face = own(new THREE.MeshBasicMaterial({ map: prints.screen, toneMapped: false }));
  for (const [long, x, z, facing, top] of walls) {
    if (!small) { shop.at(x, 0, z, facing).box(paint('#0d131b', .95), [long, tall, .3], [0, tall / 2, 0]); continue; }
    const wall = new THREE.Group(), kept = new Workshop(), side = facing !== 0;
    wall.position.set(x, 0, z);
    wall.rotation.y = facing;
    group.add(wall);
    const picture = own(prints.wall.clone());
    picture.wrapS = THREE.RepeatWrapping;
    picture.repeat.set(long / tall, 1);
    kept.box(own(spill(new THREE.MeshStandardMaterial({ map: picture, color: '#a4a8a6', roughness: .95, envMapIntensity: .5 }), low)), [long, tall, .3], [0, tall / 2, 0]);
    const stripe = 1.8 + top;
    kept.box(paint(colours.body, .8), [long, .8, .34], [0, stripe, .02]);
    // The score, for anybody in the hall without a scoreboard above the court.
    const scored = stripe + 1.55;
    kept.box(paint('#0d1218', .6), [3.4, 1.98, .12], [0, scored, .22]);
    const score = new THREE.Mesh(own(new THREE.PlaneGeometry(3.24, 1.82)), face);
    score.position.set(0, scored, .285);
    wall.add(score);
    if (signs.banners.length) for (let i = Math.floor(long / 6.2), n = 0; n < i; n++) hang(panel, signs.banners[n % signs.banners.length], 2.6, [(n - (i - 1) / 2) * 6.2, stripe, .2], wall);
    // High windows with a club banner after every second one.
    const bays = Math.floor(long / 3.1), high = Math.max(6.7, tall - 1.4);
    for (let i = 0; i < bays; i++) {
      const across = (i - (bays - 1) / 2) * 3.1;
      if (Math.abs(across) < 2.6) continue;
      if (i % 3 === 1) { hang(flag, cloth, 1, [across, Math.max(5.6, stripe + 1.6), .24], wall); continue; }
      kept.box(paint('#4b545d', .7), [2.5, 1.1, .32], [across, high, .02]);
      for (const half of [-.6, .6]) kept.box(own(new THREE.MeshBasicMaterial({ color: '#8fa9ba' })), [1.08, .92, .36], [across + half, high, .02]);
    }
    // Doors with a lit sign over them, and thick mats behind each basket.
    for (const s of side ? [1, -1] : []) {
      kept.at(s * (depth - 2.6), 0, 0).box(paint('#39424b', .7), [2.1, 2.25, .34], [0, 1.12, .02]).box(wood, [.96, 2.1, .37], [-.5, 1.05, .02]).box(wood, [.96, 2.1, .37], [.5, 1.05, .02]).box(glow, [.62, .2, .06], [0, 2.5, .2]);
      for (const door of [-.5, .5]) kept.box(own(new THREE.MeshBasicMaterial({ color: '#6e8290' })), [.22, .7, .38], [door, 1.45, .02]);
      kept.at();
    }
    if (side && !top) for (let i = -4; i <= 4; i++) kept.box(mat, [1.18, 1.9, .1], [i * 1.2, 1.05, .2], .04);
    wall.add(kept.finish(own));
  }

  // The ways to the dressing rooms, through the corners.
  const drape = paint('#10161e', .95), carpet = paint(colours.body, .9), inside = own(new THREE.MeshBasicMaterial({ color: '#d8c6a0' }));
  for (const { x, z, facing } of seating.tunnels) {
    shop.at(x, 0, z, facing).box(paint(colours.body, .7), [4.4, .5, .3], [0, 2.65, 0]).box(paint(colours.trim, .6), [4.4, .06, .32], [0, 2.38, 0]).box(drape, [.6, 2.4, .3], [1.9, 1.2, 0]).box(drape, [.6, 2.4, .3], [-1.9, 1.2, 0]);
    shop.box(drape, [.1, 2.4, 3.2], [1.62, 1.2, -1.6]).box(drape, [.1, 2.4, 3.2], [-1.62, 1.2, -1.6]).box(drape, [3.3, .1, 3.2], [0, 2.42, -1.6]).box(drape, [3.3, 2.4, .1], [0, 1.2, -3.2]).box(carpet, [2.4, .02, 4.2], [0, .0, -.9]);
    for (const n of [-.7, -1.7, -2.7]) shop.box(inside, [1.6, .03, .1], [0, 2.35, n]);
    // Where the stands leave the corner open, curtains close it.
    if (fittings.seating < 6) {
      shop.box(drape, [4.6, 5.2, .12], [4.4, 2.6, -.1]).box(drape, [4.6, 5.2, .12], [-4.4, 2.6, -.1]).box(drape, [4.4, 2.4, .12], [0, 4.1, -.1]);
      const banners = new THREE.Group();
      banners.position.set(x, 0, z);
      banners.rotation.y = facing;
      for (const s of [1, -1]) hang(flag, cloth, 1.35, [s * 3.6, 3.3, .02], banners);
      group.add(banners);
    }
  }

  const rig = buildRig(kit, { grade, lighting: fittings.lighting, cameras: fittings.cameras, roof, colours, prints, signs: signs.banners }), ceiling = new THREE.Group();
  group.add(rig.group, ceiling);
  shiny.push(rig.group);
  if (small) {
    const lining = own(prints.wall.clone());
    lining.wrapS = lining.wrapT = THREE.RepeatWrapping;
    // The ribbed upper part of the wall picture, laid along the hall.
    lining.repeat.set(width / 4, .55);
    lining.offset.y = .43;
    const sheets = new THREE.Mesh(own(new THREE.PlaneGeometry(width * 2, depth * 2)), own(new THREE.MeshBasicMaterial({ map: lining, color: '#50565b' })));
    sheets.position.y = tall;
    sheets.rotation.x = Math.PI / 2;
    const beams = new Workshop();
    for (let x = -Math.floor(width / 5) * 5; x <= width; x += 5) beams.box(paint('#59626c', .6), [.22, .45, depth * 2], [x, tall - .25, 0]);
    ceiling.add(sheets, beams.finish(own));
  }
  if (basketStyle(grade, fittings.baskets).mount === 'ceiling') {
    // These two structural cross-members remain visible with the mounts, even when the roof is hidden by a high camera.
    const mounts = new Workshop();
    for (const end of [1, -1]) mounts.box(paint('#59626c', .6), [.28, .45, depth * 2], [end * (12.431 + 1.1), tall - .25, 0]);
    group.add(mounts.finish(own));
  }
  group.add(shop.finish(own));

  const baskets = ([1, -1] as const).map(end => {
    const stand = own(new Stand(end, fittings.baskets, code, { pad: colours.body, trim: colours.trim }, { signs: signs.baskets, clock: prints.clock }, { grade, wallX: width - .15, roofY: tall }));
    group.add(stand.group);
    shiny.push(stand.group);
    return stand;
  });
  const crowds = crowd ? [own(new Crowd(crowd, seating.people, small ? .92 : .8, low)), own(new Crowd(crowd, courtside.people, 1))] : [];
  crowds.forEach(one => group.add(one.group));
  return { group, crowds, baskets, overhead: rig.group, ceiling, shiny,
    update(time, dt, ball) { courtside.update(time); rig.update(dt, ball); },
    dispose: () => owned.forEach(item => item.dispose()) };
}
