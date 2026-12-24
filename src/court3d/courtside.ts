import * as THREE from 'three';
import type { Vec } from '../game/courtStage';
import { skinTones, type Figure, type Spectator } from './crowd';
import { Workshop, type HallColours, type HallPrints, type Kit } from './parts';
import type { Seating } from './stands';

// Everything between the lines and the front row: team benches, the scorer's table, advertising boards, and the people who
// work there. Obstructions stay two metres clear of the court, as the rule books ask.

export type Courtside = { people: Spectator[]; update: (time: number) => void };
type Look = { grade: number; cameras: number; /** Lit boards all round, with the benches behind them. */ ring: boolean; colours: HallColours; prints: HallPrints; seating: Seating };

/** The long boards repeat after this many metres, and hold eight adverts. */
const reel = 30, advert = reel / 8;
const luminance = (hex: string) => { const { r, g, b } = new THREE.Color(hex); return r * .21 + g * .72 + b * .07; };
/** Warm-up tops are never so dark that a bench turns into a row of shadows. */
const warmUp = (...choices: string[]) => choices.find(colour => luminance(colour) > .035) ?? '#aab4c0';

export function buildCourtside(kit: Kit, { grade, cameras, ring, colours, prints, seating }: Look): Courtside {
  const { group, own, paint, shop, next, many, shiny } = kit, people: Spectator[] = [];
  const black = paint('#14191f', .7), steel = paint('#9aa3ab', .4), foam = paint('#20272f', .95), white = paint('#e9edf0', .7);
  const skin = () => skinTones[Math.floor(next() * skinTones.length)], figure = (): Figure => (['man', 'man', 'woman', 'big', 'girl'] as const)[Math.floor(next() * 5)];
  const worker = (job: Spectator['job'], x: number, z: number, facing: number, shirt: string, who = figure(), scale = 1) =>
    people.push({ at: new THREE.Vector3(x, 0, z), facing, job, shirt, figure: who, skin: skin(), side: job === 'coach' ? 1 : 'calm', scale, kitted: true, block: 40 });

  // The lit boards. All of them show parts of one long reel, which moves on every few seconds.
  const strip = own(prints.ribbon.clone());
  strip.wrapS = THREE.RepeatWrapping;
  const lit = own(new THREE.MeshBasicMaterial({ map: strip, toneMapped: false })), panels = new Workshop();
  function panel(x: number, z: number, facing: number, wide: number, from: number) {
    const face = new THREE.PlaneGeometry(wide, .76), uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (from + uv.getX(i) * wide) / reel);
    panels.at(x, 0, z, facing).add(lit, face, [0, .45, .002]);
    panels.box(black, [wide, .8, .09], [0, .44, -.047]).box(foam, [wide, .06, .16], [0, .855, -.045], .025);
    for (let i = 0, count = Math.max(2, Math.round(wide / 1.9)); i < count; i++) {
      const at = (i / (count - 1) - .5) * (wide - .3);
      panels.box(black, [.05, .035, .5], [at, .018, -.26]).bar(black, [at, .04, -.48], [at, .6, -.09], .03, 4);
    }
  }
  const front = -9.32;
  if (ring) {
    // Each panel holds one whole advert.
    const wide = advert - .02;
    for (const s of [1, -1]) {
      // A gap beside the table lets substitutes through.
      for (const n of [0, 1, 2]) panel(s * (4.25 + (n + .5) * advert), front, 0, wide, (s > 0 ? n + 5 : 2 - n) * advert);
      for (const t of [1, -1]) for (const n of [0, 1]) panel(s * 16.55, t * (1.5 + (n + .5) * advert), -s * Math.PI / 2, wide, (t > 0 ? n + 2 : 1 - n) * advert);
    }
    for (let n = 0; n < 8; n++) panel((n - 3.5) * advert, 9.5, Math.PI, wide, (7 - n) * advert);
  } else {
    // Elsewhere the boards run along the front of the stands: printed in the smallest hall, lit in the others.
    const map = grade ? lit : own(new THREE.MeshStandardMaterial({ map: strip, roughness: .7 }));
    const board = (x: number, z: number, facing: number, wide: number) => {
      const face = new THREE.PlaneGeometry(wide, .8), uv = face.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * wide / reel);
      panels.at(x, 0, z, facing).add(map, face, [0, .44, 0]).box(black, [wide, .84, .06], [0, .43, -.035]);
    };
    board(0, .16 - seating.sideLine, 0, 30);
    if (seating.ends.top) for (const s of [1, -1]) board(s * (seating.baseLine - .16), 0, -s * Math.PI / 2, 17);
  }
  const boards = panels.finish(own, true);
  group.add(boards);
  shiny.push(boards);

  // Team benches: a chair for everybody, never one long seat.
  const chairs: THREE.Matrix4[] = [], bench = ring ? -10.3 : -9.95, seats = 12, gap = .64;
  for (const side of [1, -1] as const) {
    const shirt = side === 1 ? warmUp(colours.body, colours.motif, colours.trim) : warmUp(colours.away, colours.awayTrim);
    for (let i = 0; i < seats; i++) {
      // Coaches sit nearest the table. The head coach is up, and somebody has always just left a seat.
      const x = -side * (4.75 + i * gap), coach = i < 3, turned = (next() - .5) * .16;
      chairs.push(new THREE.Matrix4().makeRotationY(turned).setPosition(x, 0, bench));
      if (i === 0 || i === 8) {
        if (i) shop.at(x, 0, bench, turned).box(white, [.3, .02, .34], [.02, .395, .03], .008).box(white, [.28, .3, .025], [0, .7, -.215], .01);
        continue;
      }
      people.push({ at: new THREE.Vector3(x, 0, bench + .02), facing: (next() - .5) * .5, scale: coach ? 1 : 1.07 + next() * .07, figure: coach && i === 2 ? 'woman' : 'man', near: true,
        shirt: coach ? '#2a323d' : shirt, kitted: true, skin: skin(), side });
      if (next() < .6) shop.at(x + .27, 0, bench + .3).add(next() < .5 ? white : paint(colours.trim, .6), new THREE.CylinderGeometry(.034, .034, .2, 8), [0, .1, 0]);
    }
    people.push({ at: new THREE.Vector3(-side * 6.1, 0, -8.72), facing: side * .35, job: 'coach', shirt: '#2c3646', figure: 'man', skin: skin(), side, scale: 1.02, kitted: true, block: 40 });
    // A drinks cooler and a rack of balls at the far end of each bench.
    const end = -side * (4.75 + seats * gap + .35);
    shop.at(end, 0, bench).add(paint('#d8641f', .5), new THREE.CylinderGeometry(.19, .17, .46, 14), [0, .68, 0]).add(white, new THREE.CylinderGeometry(.195, .195, .05, 14), [0, .93, 0]).box(black, [.5, .04, .44], [0, .43, 0]);
    for (const [px, pz] of [[.2, .17], [-.2, .17], [.2, -.17], [-.2, -.17]]) shop.bar(black, [px, 0, pz], [px, .43, pz], .03, 4);
    const rack = -side * (4.75 + seats * gap + 1.45), leather = paint('#b75a28', .65);
    shop.at(rack, 0, bench);
    for (const s of [1, -1]) shop.bar(steel, [s * .52, 0, 0], [s * .52, 1.02, 0], .035, 6).bar(steel, [s * .52, .03, -.2], [s * .52, .03, .2], .035, 6);
    for (const y of [.3, .62, .94]) {
      for (const z of [.075, -.075]) shop.bar(steel, [-.52, y, z], [.52, y, z], .018, 5);
      for (let i = 0; i < 4; i++) if (y > .3 || i !== 2) shop.add(leather, new THREE.SphereGeometry(.12, 14, 10), [(i - 1.5) * .25, y + .1, 0]);
    }
  }
  const pads = new Workshop().box(black, [.47, .06, .44], [0, .35, .01], .022).box(black, [.46, .4, .055], [0, .64, -.25], .022, [-.14, 0, 0]).whole();
  const frame = new Workshop(), caps = new Workshop().box(black, [.465, .07, .062], [0, .815, -.276], .02, [-.14, 0, 0]).whole();
  for (const x of [.2, -.2]) frame.bar(black, [x, 0, .2], [x, .33, .17], .032, 6).bar(black, [x, 0, -.27], [x, .33, -.18], .032, 6).bar(black, [x, .33, -.19], [x, .82, -.295], .032, 6).bar(black, [x, .32, .18], [x, .32, -.19], .032, 6);
  const team = [colours.body, colours.away].map(hex => new THREE.Color(hex)), top = [colours.trim, colours.awayTrim].map(hex => new THREE.Color(hex)), cloth = own(new THREE.MeshStandardMaterial({ roughness: .75 }));
  many(pads, cloth, chairs, i => team[i < seats ? 0 : 1]);
  many(caps, cloth, chairs, i => top[i < seats ? 0 : 1]);
  many(frame.whole(), steel, chairs);

  // The scorer's table: its lit front, the officials and what they work with.
  const lamp = own(new THREE.MeshBasicMaterial({ map: prints.table, toneMapped: false })), desk = new Workshop();
  desk.at(0, 0, ring ? front : -9.28).add(lamp, new THREE.PlaneGeometry(6.6, .76), [0, .43, .003]).box(black, [6.6, .82, .06], [0, .42, -.032]);
  desk.box(paint('#39434e', .55), [6.6, .035, .66], [0, .82, -.33]).box(foam, [6.6, .05, .07], [0, .835, 0], .02);
  for (const x of [-3.28, 0, 3.28]) desk.box(black, [.04, .8, .55], [x, .4, -.33]);
  const glow = own(new THREE.MeshBasicMaterial({ color: '#9ec7e6' }));
  for (let i = 0; i < 6; i++) {
    const x = -2.6 + i * 1.04;
    // A laptop or a screen on a foot, its back to the court.
    desk.box(black, [i % 2 ? .52 : .36, i % 2 ? .3 : .23, .02], [x, i % 2 ? 1.05 : .955, -.24], 0, [i % 2 ? 0 : -.28, 0, 0]).box(glow, [i % 2 ? .48 : .33, i % 2 ? .26 : .2, .004], [x, i % 2 ? 1.05 : .955, -.254], 0, [i % 2 ? 0 : -.28, 0, 0]);
    if (i % 2) desk.box(black, [.05, .1, .05], [x, .88, -.26]); else desk.box(steel, [.36, .015, .24], [x, .845, -.4]);
    desk.add(white, new THREE.CylinderGeometry(.03, .03, .19, 8), [x + .42, .935, -.2]);
    people.push({ at: new THREE.Vector3(x, 0, (ring ? front : -9.28) - .95), facing: (next() - .5) * .3, figure: i % 2 ? 'girl' : 'man', near: true, shirt: ['#e6e9ee', '#d5dde6', '#e6e9ee'][i % 3], skin: skin(), side: 'calm' });
  }
  // The possession arrow, a microphone and the horn.
  desk.add(paint('#c8281e', .5), new THREE.ConeGeometry(.07, .2, 3), [.48, .94, -.12], [0, 0, -Math.PI / 2]).box(black, [.3, .16, .06], [.44, .93, -.16]);
  desk.bar(black, [-.15, .84, -.45], [-.05, 1.08, -.4], .014, 5).add(black, new THREE.SphereGeometry(.03, 8, 6), [-.05, 1.1, -.4]);
  const scorers: THREE.Matrix4[] = Array.from({ length: 6 }, (_, i) => new THREE.Matrix4().makeTranslation(-2.6 + i * 1.04, 0, (ring ? front : -9.28) - .97));
  many(new Workshop().box(black, [.46, .05, .44], [0, .35, 0], .02).box(black, [.44, .3, .04], [0, .68, -.25], .015).bar(black, [0, .02, 0], [0, .34, 0], .06, 8).box(black, [.5, .03, .06], [0, .02, 0]).box(black, [.06, .03, .5], [0, .02, 0]).whole(), foam, scorers);
  const table = desk.finish(own, true);
  group.add(table);
  shiny.push(table);

  // Cameras, one more post for every level of the broadcast setup.
  function tripod(x: number, z: number, high: number, big: boolean) {
    const facing = Math.atan2(-x * .7, -z);
    shop.at(x, 0, z, facing);
    if (big) shop.add(black, new THREE.CylinderGeometry(.13, .3, .16, 12), [0, .08, 0]).bar(steel, [0, .1, 0], [0, high - .1, 0], .13, 10);
    else for (let i = 0; i < 3; i++) { const turn = i * Math.PI * 2 / 3 + .5; shop.bar(black, [Math.sin(turn) * .42, 0, Math.cos(turn) * .42], [0, high - .14, 0], .03, 6); }
    const s = big ? 1.35 : 1;
    shop.box(black, [.14 * s, .06, .14 * s], [0, high - .1, 0]).box(foam, [.15 * s, .2 * s, .42 * s], [0, high + .06, .02], .02).add(black, new THREE.CylinderGeometry(.075 * s, .06 * s, .26 * s, 12), [0, high + .07, .34 * s], [Math.PI / 2, 0, 0]);
    shop.add(glow, new THREE.CircleGeometry(.05 * s, 12), [0, high + .07, .34 * s + .131 * s]).box(black, [.09 * s, .1 * s, .16 * s], [.02, high + .2 * s, -.06]).bar(steel, [.08, high - .02, -.1], [.17, high - .12, -.5], .018, 5);
    return facing;
  }
  const filming = (x: number, z: number, big = false) => {
    const facing = tripod(x, z, 1.42, big);
    worker('camera', x - Math.sin(facing) * .62, z - Math.cos(facing) * .62, facing, '#1f2933');
  };
  const back = ring ? 1.35 : 0, line = 15.75 + back;
  if (cameras === 1) tripod(-15.7, -10.3, 1.5, false);
  if (cameras > 1) filming(15.7, -10.35, cameras > 5);
  if (cameras > 3) filming(-15.7, -10.35, cameras > 5);
  if (cameras > 4) filming(line + .3, -7.4);
  if (cameras > 6) for (const s of [1, -1]) {
    // A camera with nobody behind it, low beside each basket.
    shop.at(s * (line - .1), 0, -1.75, -s * Math.PI / 2).box(black, [.3, .06, .3], [0, .03, 0]).add(black, new THREE.CylinderGeometry(.06, .08, .3, 10), [0, .2, 0]).add(foam, new THREE.SphereGeometry(.12, 14, 10), [0, .42, 0]).add(black, new THREE.CylinderGeometry(.06, .06, .16, 12), [0, .44, .12], [Math.PI / 2, 0, 0]);
  }
  if (cameras > 9) {
    // A crane over the far corner.
    const x = -17.2, z = -9.6;
    shop.at(x, 0, z, Math.atan2(17, 7)).box(black, [.9, .2, .9], [0, .1, 0]).bar(steel, [0, .1, 0], [0, 1.7, 0], .16, 8).bar(black, [0, 1.35, -1.6], [0, 3.6, 4.4], .11, 4).box(black, [.4, .4, .4], [0, 1.25, -1.75]).box(foam, [.18, .24, .42], [0, 3.42, 4.5], .02).add(black, new THREE.CylinderGeometry(.09, .07, .26, 12), [0, 3.42, 4.82], [Math.PI / 2, 0, 0]);
    worker('camera', x - 1.9, z - .9, Math.atan2(17, 7), '#1f2933', 'man');
  }
  // Photographers on the baselines, and children with mops under each basket.
  const press = [0, 1, 2, 3, 4][grade] + (cameras > 2 ? 1 : 0);
  for (const s of [1, -1]) {
    for (let i = 0; i < press; i++) worker('photo', s * (line + (i % 2) * .5), -(3.4 + i * 1.05), -s * Math.PI / 2 - s * .25, ['#39424d', '#7d8791', '#2d3a4b', '#8c4a35'][i % 4]);
    if (grade) {
      worker('steward', s * (15.4 + back * 1.1), -2.55, -s * Math.PI / 2, warmUp(colours.trim, colours.body), 'girl', .86);
      shop.at(s * (15.3 + back * 1.1), 0, -2.95).bar(steel, [0, .05, 0], [s * .1, 1.35, 0], .025, 6).box(white, [.1, .06, .5], [0, .03, 0], .02);
    }
  }
  // Stewards watch the stands and the ways out.
  for (const s of [1, -1]) worker('steward', s * 14.4, -10.75, 0, '#d9e021', 'big');
  for (const { x, z, facing } of seating.tunnels) for (const s of [1, -1]) worker('steward', x + Math.cos(facing) * s * 2 + Math.sin(facing) * .5, z - Math.sin(facing) * s * 2 + Math.cos(facing) * .5, facing, '#d9e021');

  return { people, update(time) {
    // Each picture holds for a few seconds, then the reel slides on by two adverts.
    const turn = time / 8, step = Math.floor(turn), move = Math.min(1, (turn - step) * 8 / 1.1);
    if (ring) strip.offset.x = ((step - 1 + move * move * (3 - 2 * move)) / 4) % 1;
  } };
}
