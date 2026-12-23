// How a basket moves: the cord of the net, the ring on its hinge and the stand behind them. Only sums here, no drawing.
//
// Everything is measured from the middle of the ring: x towards the backboard, y up, z along the baseline, in metres.
// The net is twelve loops of cord knotted into diamonds. Cord can go slack but cannot be pushed, and hardly stretches, so a
// ball that forces the diamonds wide also pulls the bottom of the net up, which is why a clean shot makes it flick.

export const loops = 12;
/** How far the net is from the middle at each row of knots, and how far below the ring. The rules ask for 40 to 45 cm. */
const wide = [.23, .203, .174, .149, .129, .116, .113], down = [.012, .088, .163, .236, .307, .374, .43];
const rows = wide.length - 1, knots = loops * (rows + 1);
/** The upper part of a net is stiffer, so that it cannot jump back over the ring. */
const stiff = [0, 700, 420, 250, 160, 115, 95];
/** The ring's middle line and half its thickness. */
export const ring = { radius: .2365, thick: .009 };
/** Where the ring turns when it gives way. */
export const hinge: readonly [number, number] = [.335, -.04];
/** The front of the glass. */
export const glassFace = .3785;

const step = 1 / 240, tau = Math.PI * 2;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

type Point = readonly [number, number, number];
/** One length of cord runs from a knot, through a point where it can bend, to the knot below. */
const lengths: [number, number][] = [];
const rest: number[] = [];
{
  const knot = (row: number, i: number) => row * loops + (i + loops) % loops;
  for (let row = 0; row <= rows; row++) for (let i = 0; i < loops; i++) {
    const turn = (i + row / 2) / loops * tau;
    rest.push(Math.cos(turn) * wide[row], -down[row], Math.sin(turn) * wide[row]);
  }
  for (let row = 0; row < rows; row++) for (let i = 0; i < loops; i++) for (const next of [i, i - 1]) {
    const a = knot(row, i), b = knot(row + 1, next), bend = rest.length / 3;
    rest.push(...[0, 1, 2].map(axis => (rest[a * 3 + axis] + rest[b * 3 + axis]) / 2));
    lengths.push([a, bend], [bend, b]);
  }
}
/** Pairs of points joined by cord. */
export const cords: readonly (readonly [number, number])[] = lengths;
export const knotCount = knots;
const count = rest.length / 3;
/** Which row a point belongs to. Points between knots count as halfway. */
const rowOf = Array.from({ length: count }, (_, i) => i < knots ? Math.floor(i / loops) : Math.floor((i - knots) / (loops * 2)) + .5);
const hold = rowOf.map(row => row < 1 ? row * stiff[1] * 2 : stiff[Math.floor(row)] + (stiff[Math.ceil(row)] - stiff[Math.floor(row)]) * (row % 1));
const span = lengths.map(([a, b]) => Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1], rest[a * 3 + 2] - rest[b * 3 + 2]) * 1.012);

export class Basket {
  /** Where every point of the net is: the knots first, then the bends. */
  readonly at = Float32Array.from(rest);
  private readonly before = Float32Array.from(rest);
  private readonly pace = new Float32Array(count * 3);
  /** How far the ring is tipped down, in radians, and how far the stand has rocked towards the court, in metres. */
  tilt = 0;
  sway = 0;
  private tiltPace = 0;
  private swayPace = 0;
  private ball?: Point;
  /** Whether anything still moves. */
  awake = false;

  /** Moves on by `dt` seconds. `pull` is how hard someone hangs on the ring, from 0 to 1. */
  update(dt: number, ball: Point, pull: number, reach: number) {
    if (!(dt > 0)) return;
    const from = this.ball ?? ball, moved = Math.hypot(ball[0] - from[0], ball[1] - from[1], ball[2] - from[2]);
    this.ball = ball;
    // A ball that jumps across the hall was put there by a new play, not thrown.
    const start = moved > 2.5 * Math.max(1, dt * 20) ? ball : from;
    const near = Math.hypot(ball[0], ball[1] + .2, ball[2]) < 1 || Math.hypot(start[0], start[1] + .2, start[2]) < 1;
    if (!near && !pull && !this.awake) return;
    const steps = clamp(Math.ceil(dt / step), 1, 24), h = dt / steps;
    let liveliest = 0;
    for (let i = 1; i <= steps; i++) {
      this.metal(h, pull);
      const p = i / steps;
      liveliest = this.cord(h, [start[0] + (ball[0] - start[0]) * p, start[1] + (ball[1] - start[1]) * p, start[2] + (ball[2] - start[2]) * p], reach, near);
    }
    this.awake = near || pull > 0 || liveliest > .03 || Math.abs(this.tilt) + Math.abs(this.tiltPace) * .02 > .0006 || Math.abs(this.sway) + Math.abs(this.swayPace) * .04 > .0004;
    if (!this.awake) { this.tilt = this.sway = this.tiltPace = this.swayPace = 0; this.pace.fill(0); }
  }

  private metal(h: number, pull: number) {
    // Only a player hanging on the ring moves it. The hinge gives way, then a spring takes the ring straight back to level.
    const loose = pull > .02, k = loose ? 420 : 900, c = loose ? 26 : 60, target = pull * .36;
    this.tiltPace += ((target - this.tilt) * k - this.tiltPace * c) * h;
    this.tilt += this.tiltPace * h;
    if (this.tilt > .5) { this.tilt = .5; this.tiltPace = Math.min(0, this.tiltPace); }
    if (this.tilt < 0) { this.tilt = 0; this.tiltPace = Math.max(0, this.tiltPace); }
    // The whole stand rocks far more slowly. The rules want it still within four seconds of a dunk.
    this.swayPace += ((pull * -.022 - this.sway) * 430 - this.swayPace * 2.6) * h;
    this.sway += this.swayPace * h;
  }

  private cord(h: number, ball: Point, reach: number, near: boolean) {
    const { at, before, pace } = this, cos = Math.cos(this.tilt), sin = Math.sin(this.tilt), [hx, hy] = hinge, drag = 1 - 3.2 * h;
    // How far the middle of the ring has gone.
    const midX = hx - hx * cos + hy * sin, midY = hy - hx * sin - hy * cos;
    for (let i = 0; i < count; i++) {
      const n = i * 3;
      // Where this point hangs when nothing disturbs it. The hooks go with a tipped ring, and the cord below hangs straight down.
      const dx = rest[n] - hx, dy = rest[n + 1] - hy, tied = Math.max(0, 1 - rowOf[i] / 2.5);
      const homeX = (hx + dx * cos - dy * sin) * tied + (rest[n] + midX) * (1 - tied), homeY = (hy + dx * sin + dy * cos) * tied + (rest[n + 1] + midY) * (1 - tied);
      before[n] = at[n]; before[n + 1] = at[n + 1]; before[n + 2] = at[n + 2];
      if (i < loops) { at[n] = homeX; at[n + 1] = homeY; at[n + 2] = rest[n + 2]; continue; }
      const k = hold[i];
      pace[n] = pace[n] * drag + (homeX - at[n]) * k * h;
      pace[n + 1] = pace[n + 1] * drag + (homeY - at[n + 1]) * k * h;
      pace[n + 2] = pace[n + 2] * drag + (rest[n + 2] - at[n + 2]) * k * h;
      at[n] += pace[n] * h; at[n + 1] += pace[n + 1] * h; at[n + 2] += pace[n + 2] * h;
    }
    const gap = reach + .004;
    for (let round = 0; round < 4; round++) {
      for (let j = 0; j < lengths.length; j++) {
        const a = lengths[j][0] * 3, b = lengths[j][1] * 3;
        const dx = at[b] - at[a], dy = at[b + 1] - at[a + 1], dz = at[b + 2] - at[a + 2], long = Math.hypot(dx, dy, dz);
        // Cord pulls and never pushes.
        if (long <= span[j]) continue;
        const fixed = a < loops * 3, share = (long - span[j]) / long * (fixed ? 1 : .5);
        at[b] -= dx * share; at[b + 1] -= dy * share; at[b + 2] -= dz * share;
        if (!fixed) { at[a] += dx * share; at[a + 1] += dy * share; at[a + 2] += dz * share; }
      }
      if (near) for (let i = loops; i < count; i++) {
        const n = i * 3, dx = at[n] - ball[0], dy = at[n + 1] - ball[1], dz = at[n + 2] - ball[2], away = Math.hypot(dx, dy, dz);
        if (away >= gap || away < 1e-6) continue;
        const push = (gap - away) / away;
        at[n] += dx * push; at[n + 1] += dy * push; at[n + 2] += dz * push;
      }
    }
    let liveliest = 0;
    for (let n = loops * 3; n < count * 3; n++) {
      const v = clamp((at[n] - before[n]) / h, -9, 9);
      pace[n] = v;
      liveliest = Math.max(liveliest, Math.abs(v));
    }
    return liveliest;
  }
}
