import * as THREE from 'three';
import { skinTones, type Figure, type Spectator } from './crowd';
import type { HallColours, Kit } from './parts';

// The seats. The ten seating levels a club can buy run from wooden bleachers down one side to a full bowl: chairs, then seats
// that tip up, then filled corners, a second tier over a gallery, and lit boxes along it.

/** Rows on the far side, behind each basket and on the camera's side, for each level of seating. */
const rows = { far: [4, 6, 7, 9, 11, 13, 16, 18, 21, 22], ends: [0, 3, 4, 6, 8, 10, 13, 15, 17, 18], near: [0, 0, 0, 2, 3, 3, 4, 4, 4, 4] };
const rise = .42, tread = .86, seatWide = .57, aisleWide = .98, gallery = { high: 2.3, deep: 1.5 };
const everyday = ['#2c3440', '#56606d', '#8a8f96', '#e8e4da', '#3b4f6b', '#6b3b3b', '#38543f', '#1c2027', '#b8a68a', '#7a4b2c'];
export const anyone = (roll: number): Figure => roll < .4 ? 'man' : roll < .54 ? 'big' : roll < .8 ? 'woman' : 'girl';
export type Seating = {
  people: Spectator[];
  /** How far the front rows are from the middle of the court, and how far back and how high the last ones are. */
  sideLine: number; baseLine: number; far: { back: number; top: number }; ends: { back: number; top: number };
  /** Where a tunnel to the dressing rooms opens: its middle, and how far from the corner of the stands. */
  tunnels: { x: number; z: number; facing: number }[];
};

const turned = new THREE.Quaternion(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), shade = new THREE.Color();

/** `filled` is the share of the seats sold, and `small` a hall with walls you can see. */
export function buildSeating(kit: Kit, { level, small, filled, colours, ribbon }: { level: number; small: boolean; filled: number; colours: HallColours; ribbon: THREE.Texture }): Seating {
  const { group, own, paint, shop, next, many } = kit, pick = Math.max(1, Math.min(10, level)) - 1;
  const far = rows.far[pick], ends = rows.ends[pick], near = rows.near[pick];
  const sideLine = small ? 11.4 : 12, baseLine = small ? 18 : 18.4, lift = small ? .1 : .7, corners = level >= 6, lower = level >= 7 ? 8 : 99;
  const height = (row: number) => lift + row * rise + (row >= lower ? gallery.high + (row - lower) * .07 : 0);
  const behind = (row: number) => row * tread + (row >= lower ? gallery.deep : 0);
  const club = [colours.body, colours.motif, colours.trim, colours.body];
  const steps: THREE.Matrix4[] = [], treads: THREE.Matrix4[] = [], edges: THREE.Matrix4[] = [], benches: THREE.Matrix4[] = [], taken: THREE.Matrix4[] = [], empty: THREE.Matrix4[] = [], people: Spectator[] = [];
  const inward = new THREE.Vector3(), along = new THREE.Vector3(), from = new THREE.Vector3(), place = new THREE.Vector3();
  const rail = paint('#8b949c', .5), dark = shade.set(colours.body).lerp(new THREE.Color('#141b23'), .93).getHexString(), concrete = paint('#' + dark, .95);

  /** Faces a block of seating at the court. Rows are then measured back from `middle`. */
  function face(x: number, z: number, facing: number) {
    from.set(x, 0, z);
    inward.set(Math.sin(facing), 0, Math.cos(facing));
    along.set(inward.z, 0, -inward.x);
    turned.setFromAxisAngle(up, facing);
  }
  const at = (across: number, back: number, y: number) => place.copy(from).addScaledVector(inward, -back).addScaledVector(along, across).setY(y);
  const put = (list: THREE.Matrix4[], across: number, back: number, y: number, w = 1, h = 1, d = 1) => list.push(new THREE.Matrix4().compose(at(across, back, y), turned, size.set(w, h, d)));

  function row(n: number, front: number, wide: number, aisles: readonly number[], facing: number, part: number, calm: boolean) {
    const y = height(n), back = front + behind(n);
    put(steps, 0, back + tread / 2, y / 2, wide, y, tread);
    const stops = [-wide / 2, ...aisles, wide / 2];
    for (const aisle of aisles) {
      if (n && n !== lower) put(treads, aisle, back - tread / 4, y - rise * .75, aisleWide, rise / 2, tread / 2);
      put(edges, aisle, back + .03, y + .004, aisleWide, .012, .06);
    }
    for (let b = 1; b < stops.length; b++) {
      const left = stops[b - 1] + (b > 1 ? aisleWide / 2 : .1), right = stops[b] - (b < stops.length - 1 ? aisleWide / 2 : .1), count = Math.floor((right - left) / seatWide);
      if (level < 3) put(benches, (left + right) / 2, back + .5, y, right - left - .1);
      for (let i = 0; i < count; i++) {
        const across = (left + right) / 2 + (i - (count - 1) / 2) * seatWide, sold = next() < filled;
        if (level > 2) put(sold ? taken : empty, across, back + .52, y);
        if (!sold) continue;
        const roll = next(), side = roll < .6 ? 1 : roll < .7 ? -1 : 0, plain = side === 0 || next() < .42;
        people.push({ at: at(across + (next() - .5) * .07, back + .52, y).clone(), facing: facing + (next() - .5) * .3, scale: .93 + next() * .12, figure: anyone(next()), near: n < 2, deep: n > 7,
          block: part + Math.min(2, Math.floor((across / wide + .5) * 3)),
          shirt: plain ? everyday[Math.floor(next() * everyday.length)] : side === 1 ? club[Math.floor(next() * club.length)] : [colours.away, colours.awayTrim][Math.floor(next() * 2)],
          // Anyone standing up on the camera's side would put their hands in front of the picture.
          skin: skinTones[Math.floor(next() * skinTones.length)], side: calm ? 'calm' : side });
      }
    }
  }
  /** Posts and a handrail down an aisle, one length for every three rows. */
  function handrail(front: number, aisle: number, count: number) {
    const ends_ = (n: number) => { const spot = at(aisle, front + behind(n) + .1, height(n)); return [spot.x, spot.y, spot.z] as const; };
    for (let n = 1; n + 2 <= count; n += 3) {
      if (n < lower && n + 2 >= lower) { n = lower - 2; continue; }
      const a = ends_(n - 1), b = ends_(n + 1), top = (p: readonly [number, number, number]) => [p[0], p[1] + .92, p[2]] as const;
      shop.at().bar(rail, a, top(a), .035, 4).bar(rail, b, top(b), .035, 4).bar(rail, top(a), top(b), .04, 4);
    }
  }

  function bank(count: number, front: number, length: number, facing: number, part: number, square: boolean, calm = false) {
    if (!count) return;
    face(0, 0, facing);
    const blocks = Math.max(2, Math.round(length / 6.2)), aisles = Array.from({ length: blocks - 1 }, (_, i) => (i + 1 - blocks / 2) * length / blocks);
    for (let n = 0; n < count; n++) row(n, front, length + (small || square ? 0 : n * .9), aisles, facing, part, calm);
    aisles.forEach(aisle => handrail(front, aisle, count));
    if (count > lower) deck(front, length, facing);
  }

  /** The gallery between the tiers, under the front of the upper one: exits, then boxes with people standing at the rail. */
  function deck(front: number, length: number, facing: number) {
    const floor = height(lower - 1) + .02, back = front + behind(lower - 1) + tread, roof = height(lower);
    const [mx, , mz] = at(0, back, 0).toArray();
    const lit = own(new THREE.MeshBasicMaterial({ color: level >= 8 ? '#f2c98a' : '#3b4650' })), wall = paint('#141b24', .9), body = paint(colours.body, .7);
    shop.at(mx, 0, mz, facing);
    shop.box(concrete, [length, floor, gallery.deep], [0, floor / 2, -gallery.deep / 2]);
    shop.box(wall, [length, roof - floor, .1], [0, (roof + floor) / 2, -gallery.deep + .06]);
    shop.box(body, [length, .3, gallery.deep + .1], [0, roof - .16, -gallery.deep / 2 + .05]);
    shop.bar(rail, [-length / 2, floor + 1, -.05], [length / 2, floor + 1, -.05], .045, 4);
    const bays = Math.floor(length / 3);
    for (let i = 0; i < bays; i++) {
      const x = (i - (bays - 1) / 2) * 3;
      shop.box(lit, level >= 8 ? [2.6, 1.35, .04] : [1.1, 1.9, .04], [x, level >= 8 ? floor + 1.1 : floor + .95, -gallery.deep + .13]);
      shop.bar(rail, [x - 1.5, floor, -.05], [x - 1.5, floor + 1, -.05], .035, 4);
      if (level >= 8) shop.box(wall, [.06, 1.35, .06], [x, floor + 1.1, -gallery.deep + .15]);
    }
    if (level >= 8) for (let i = 0; i < bays * 2; i++) if (next() < filled * .8) {
      people.push({ at: at((i - bays + .5) * 1.5 + (next() - .5) * .5, back + .45, floor).clone(), facing, figure: anyone(next()), job: 'steward', shirt: ['#1c222b', '#e8e4da', '#2f3f57', '#59616b'][Math.floor(next() * 4)], skin: skinTones[Math.floor(next() * 6)], side: 'calm', block: 30 });
    }
    // A lit strip along the front of the upper tier.
    const strip = own(ribbon.clone());
    strip.repeat.x = length / 26;
    const band = new THREE.Mesh(own(new THREE.PlaneGeometry(length, .7)), own(new THREE.MeshBasicMaterial({ map: strip, toneMapped: false })));
    band.position.copy(at(0, back - .12, roof + .12));
    band.rotation.y = facing;
    group.add(band);
    shop.at(mx, 0, mz, facing).box(wall, [length, .78, .08], [0, roof + .12, .06]);
  }

  bank(far, sideLine, 30, 0, 0, corners);
  bank(ends, baseLine, 17, Math.PI / 2, 3, corners);
  bank(ends, baseLine, 17, -Math.PI / 2, 6, corners);
  bank(near, sideLine + .5, 30, Math.PI, 9, false, true);

  // The two far corners. A bowl turns through each in four short banks, with a way in underneath the middle two.
  const reach = baseLine - 15, tunnels: Seating['tunnels'] = [], notch = 5, quarter = Math.PI / 8;
  if (!small) for (const s of [1, -1]) {
    const px = s * 15, pz = reach - sideLine;
    if (corners) for (let k = 0; k < 4; k++) {
      const facing = -s * quarter * (k + .5), middle = k === 1 || k === 2;
      face(px, pz, facing);
      for (let n = middle ? notch : 0; n < Math.min(far, ends + 2); n++) row(n, reach, 2 * (reach + behind(n) + tread * .5) * Math.tan(quarter / 2) + .06, [], facing, 12 + (s > 0 ? 0 : 3) , false);
      if (Math.min(far, ends + 2) > lower) deck(reach, 2 * (reach + behind(lower - 1) + tread) * Math.tan(quarter / 2), facing);
    }
    const facing = -s * Math.PI / 4, out = corners ? reach + notch * tread - .1 : reach + .9;
    tunnels.push({ x: px - Math.sin(facing) * out, z: pz - Math.cos(facing) * out, facing });
  }

  const worn = (i: number) => shade.setScalar(1 - .16 * (i * .618 % 1));
  const cube = () => new THREE.BoxGeometry(1, 1, 1);
  many(cube(), concrete, steps);
  many(cube(), paint('#39424c', .9), treads);
  many(cube(), paint('#d6c26a', .8), edges);
  const seat = paint('#' + shade.set(colours.body).lerp(new THREE.Color('#1a222c'), small ? .5 : .66).getHexString(), level < 5 ? .55 : .8);
  if (level < 3) {
    many(new THREE.BoxGeometry(1, .05, .32).translate(0, .355, -.02), paint('#b08a57', .7), benches);
    many(new THREE.BoxGeometry(1, .3, .05).translate(0, .18, -.12), paint('#4a535c', .7), benches);
    if (level === 2) many(new THREE.BoxGeometry(1, .16, .04).translate(0, .72, -.25), paint('#b08a57', .7), benches);
  } else {
    // Shell seats, then padded ones that tip up when nobody is in them.
    const thick = level < 5 ? .04 : .075, back = () => new THREE.BoxGeometry(.49, .46, thick).rotateX(-.16).translate(0, .62, -.235);
    const pan = () => new THREE.BoxGeometry(.48, thick, .42).translate(0, .355, 0);
    many(back(), seat, [...taken, ...empty], worn);
    many(pan(), seat, taken, worn);
    many(level < 5 ? pan() : new THREE.BoxGeometry(.46, .4, thick).rotateX(.1).translate(0, .52, -.13), seat, empty, worn);
    if (level >= 7) many(new THREE.BoxGeometry(.5, .07, .085).rotateX(-.16).translate(0, .855, -.272), paint(colours.trim, .7), [...taken, ...empty]);
  }
  const last = (count: number) => ({ back: count ? behind(count - 1) + tread : 0, top: count ? height(count - 1) : 0 });
  return { people, sideLine, baseLine, far: last(far), ends: last(ends), tunnels };
}
