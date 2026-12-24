// Where every footstep lands. A foot that is down stays exactly where it is while the body travels over it, then swings
// through to meet the body again, so nobody skates. Steps come from how far and how fast the player is already moving;
// they never move the player. Times are in seconds and distances in metres, on the play's natural clock.

export type Body = { x: number; z: number; heading: number; speed: number; travel: number };
export type Fall = { on: number; off: number; x: number; z: number; yaw: number };
/** A foot at one moment: the spot under its ankle, how high the sole is, which way it points, how far the heel is up, and
 * how much of the player it carries. */
export type Foot = { x: number; z: number; up: number; yaw: number; pitch: number; load: number };
export type Feet = { left: Foot; right: Foot };
export type Leap = { up: number; down: number; /** Off one foot, as for a lay-up, or off both. */ single: boolean; /** Which one: 0 for the left, and that is the usual one, or 1. */ foot?: 0 | 1 };
export type Walk = {
  seconds: number; at: (s: number) => Body; leap?: Leap; stature: number;
  /** Half the distance between the feet. */
  wide: (s: number) => number;
  start?: Feet; /** Which foot goes first, where nothing else decides it. */ first: 0 | 1;
};

const step = 1 / 60;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number, from = 0, to = 1) => { const p = clamp((t - from) / (to - from), 0, 1); return p * p * (3 - 2 * p); };
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const running = (speed: number) => clamp((speed - 1.6) / 4.2, 0, 1);
/** Metres covered by a left and a right step together. They lengthen with speed, and shorten when moving sideways. */
const stride = ({ speed, travel }: Body, size: number) => (.75 + .5 * speed) * size * (1 - .38 * Math.abs(Math.sin(travel)));
/** The share of a stride each foot spends on the floor. */
const stance = (length: number, size: number) => clamp(size / length, .26, .62);

export function planFeet({ seconds, at, leap, stature, wide, start, first }: Walk): [Fall[], Fall[]] {
  const size = stature / 2, count = Math.ceil(seconds / step), phase = new Float64Array(count + 1), share = new Float64Array(count + 1);
  const body = Array.from({ length: count + 1 }, (_, i) => at(Math.min(seconds, i * step)));
  body.forEach((now, i) => {
    const length = stride(now, size), last = body[i - 1];
    share[i] = stance(length, size);
    if (i) phase[i] = phase[i - 1] + Math.hypot(now.x - last.x, now.z - last.z) / length;
  });
  const index = (s: number) => clamp(Math.round(s / step), 0, count);
  // Start with one foot about to leave the floor. A lay-up counts back from its last step instead, which lands as far ahead
  // of the player as they will be past it when they jump.
  let last = leap ? index(leap.up) : 0;
  for (let gone = 0; last > 0 && gone < .84 * size; last--) gone += Math.hypot(body[last].x - body[last - 1].x, body[last].z - body[last - 1].z);
  const spring = leap?.foot ?? 0, shift = leap?.single ? 1e-6 - phase[last] + spring * .5 : share[0] - .04 + first * .5;
  const turn = (i: number, foot: number) => phase[i] + shift - foot * .5;

  function place(foot: number, on: number, off: number): Omit<Fall, 'on' | 'off'> {
    const from = body[index(on)], to = body[index(off)], side = foot ? -1 : 1;
    const settled = off >= seconds - .03 || (off === leap?.up && !leap.single) || to.speed < .5, dx = to.x - from.x, dz = to.z - from.z, far = Math.hypot(dx, dz);
    // Land ahead of the body, so that it passes over the foot. A last step lands where the body is going to stop.
    const lead = far ? Math.min(settled ? far : far * (.46 - .07 * running(from.speed)), .46 * size) / far : 0;
    const facing = body[index(on + (off - on) * (settled ? .8 : .4))].heading, half = wide(on);
    return { x: from.x + dx * lead + Math.cos(facing) * half * side, z: from.z + dz * lead - Math.sin(facing) * half * side, yaw: facing + side * (.08 + half * .5) };
  }

  const falls: [Fall[], Fall[]] = [[], []], swing = [0, 0], cycle = [-Infinity, -Infinity];
  for (const foot of [0, 1]) {
    const kept = start?.[foot ? 'right' : 'left'], neutral = place(foot, 0, 0), here = body[0];
    const near = kept && Math.hypot(kept.x - here.x, kept.z - here.z) < .62 * size;
    falls[foot].push({ on: -1, off: Infinity, ...near ? { x: kept.x, z: kept.z, yaw: kept.yaw } : neutral });
  }
  const strain = (foot: number, i: number) => {
    const fall = falls[foot].at(-1)!, now = body[i], side = foot ? -1 : 1, half = wide(i * step);
    return Math.hypot(now.x + Math.cos(now.heading) * half * side - fall.x, now.z - Math.sin(now.heading) * half * side - fall.z)
      + Math.max(0, Math.abs(wrap(fall.yaw - now.heading)) - .3) * .3 * size;
  };
  const runs = (i: number) => Math.min(body[i].speed, body[index(i * step + .2)].speed) > 2.2;
  for (let i = 0; i <= count; i++) {
    const now = i * step, { speed } = body[i], flying = runs(i);
    // The foot in the worse place goes first.
    for (const foot of strain(0, i) >= strain(1, i) ? [0, 1] : [1, 0]) {
      if (swing[foot] > now) continue;
      const fall = falls[foot].at(-1)!, planted = swing[1 - foot] <= now, before = leap && now < leap.up;
      const rising = !!leap && now >= leap.up && fall.on < leap.up;
      if (!rising) {
        const pull = strain(foot, i);
        if (now > seconds - (speed > 1.8 || pull > .5 * size ? .09 : .2) || (before && now > leap.up - (leap.single && foot !== spring ? .06 : pull > .55 * size ? .17 : .2))) continue;
        const done = turn(i, foot) - Math.floor(turn(i, foot)) >= share[i] && Math.floor(turn(i, foot)) > cycle[foot];
        const paced = speed > .3 && done && now - fall.on > .1 && (planted || flying);
        // Players often hop into a jump shot, with both feet in the air for a moment.
        const hop = before && !leap.single && speed > 1 && leap.up - now < .42;
        // The slower they are going, the less they can lean away from their feet before one has to move.
        const loose = speed > .3 ? .24 + .17 * Math.min(speed, 2.1) : .17;
        const caught = now - fall.on > .14 && (planted || hop ? pull > loose * size : (flying || speed > 1) && pull > (flying ? .74 : .86) * size);
        if (!paced && !caught) continue;
      }
      const lap = Math.floor(turn(i, foot));
      let land = i;
      while (land < count && turn(land, foot) < lap + 1) land++;
      let on = clamp(land * step, now + .2, now + (flying ? .44 : speed > 2 ? .33 : .42));
      if (rising) on = leap.down;
      else if (before && on > leap.up - .1) on = leap.single && foot !== spring ? leap.down : Math.max(now + .12, leap.up - .1);
      // Somebody braking or turning puts this foot down early, before the body has left the other one behind.
      if (planted && on !== leap?.down) for (let k = index(now + .15); k < count && k * step < on; k++) if (!runs(k) && strain(1 - foot, k) > .6 * size) on = k * step;
      // A run into a jump off both feet: this one lands late enough to be still under them when they go up.
      if (before && !leap.single) while (on < Math.min(leap.up - .12, now + .44) && Math.hypot(body[index(leap.up)].x - body[index(on)].x, body[index(leap.up)].z - body[index(on)].z) > size) on += step;
      on = Math.min(on, seconds);
      let leave = index(on);
      while (leave < count && turn(leave, foot) < lap + 1 + share[leave]) leave++;
      const off = Math.min(leave * step, seconds, leap && on < leap.up ? leap.up : Infinity);
      // Someone who stops on this foot stands over it, wherever they go afterwards. A mere change of direction is not a stop.
      let halt = index(on);
      while (halt < leave && !(body[halt].speed < .12 && body[index(halt * step + .35)].speed < .12)) halt++;
      cycle[foot] = lap;
      fall.off = rising ? leap!.up : now;
      swing[foot] = on;
      falls[foot].push({ on, off: Infinity, ...place(foot, on, Math.max(on, Math.min(off, halt * step))) });
    }
  }
  return falls;
}

/** The foot at a moment. `lift` is how far the body is off the floor, `knee` how high this leg is pulled up in the air, and
 * `swing` how many metres in front of the body it is thrown. */
export function footAt(walk: Walk, falls: Fall[], foot: number, s: number, lift: number, knee = 0, swing = 0): Foot {
  let k = falls.length - 1;
  while (k > 0 && falls[k].on > s) k--;
  const { leap, stature } = walk, size = stature / 2, fall = falls[k], next = falls[k + 1], now = walk.at(s);
  /** The heel comes up as the body leaves the foot behind. */
  const heel = (body: Body) => clamp((((body.x - fall.x) * Math.sin(body.heading) + (body.z - fall.z) * Math.cos(body.heading)) / size - .15) * 1.75, 0, .95);
  const walking = clamp(now.speed / 1.4, 0, 1) * (1 - running(now.speed));
  if (!next || s < fall.off) {
    const since = s - fall.on;
    return { x: fall.x, z: fall.z, up: 0, yaw: fall.yaw, pitch: heel(now) - .22 * walking * Math.max(0, 1 - since / .09), load: clamp(since / .08, 0, 1) };
  }
  const load = clamp(1 - (s - fall.off) / .08, 0, 1), rolled = heel(walk.at(fall.off));
  if (leap && next.on === leap.down) {
    // In the air both feet hang under the body, and come back down to where it will land.
    const leave = smooth(s, fall.off, fall.off + (fall.off < leap.up ? .3 : .16)), arrive = smooth(s, leap.down - .16, leap.down);
    const side = foot ? -1 : 1, ahead = (.2 * knee - .07 + swing) * size, half = .1 * size;
    const x = now.x + Math.sin(now.heading) * ahead + Math.cos(now.heading) * half * side, z = now.z + Math.cos(now.heading) * ahead - Math.sin(now.heading) * half * side;
    const early = fall.off < leap.up ? .1 * leave * (1 - arrive) * size : 0;
    return {
      x: lerp(lerp(fall.x, x, leave), next.x, arrive), z: lerp(lerp(fall.z, z, leave), next.z, arrive), up: lift + early + (.42 * knee + .5 * Math.abs(swing)) * leave * (1 - arrive) * size,
      yaw: fall.yaw + wrap(next.yaw - fall.yaw) * leave, pitch: lerp(lerp(rolled, .62 - .3 * knee, leave), .3, arrive) * (1 - smooth(s, leap.down - .05, leap.down)), load,
    };
  }
  const u = (s - fall.off) / (next.on - fall.off), along = smooth(u), far = clamp(Math.hypot(next.x - fall.x, next.z - fall.z) / size, 0, 3);
  const quick = running(now.speed), kick = Math.sin(Math.PI * u ** .72);
  return {
    x: lerp(fall.x, next.x, along), z: lerp(fall.z, next.z, along), yaw: fall.yaw + wrap(next.yaw - fall.yaw) * along,
    up: (.03 + .06 * Math.min(1, far) + .27 * quick) * kick * size, load,
    pitch: rolled * (1 - smooth(u, 0, .4)) + (.32 * Math.min(1, far / .8) + .8 * quick) * Math.sin(Math.PI * clamp(u / .8, 0, 1)) ** 1.4 - .22 * walking * smooth(u, .7, 1),
  };
}
