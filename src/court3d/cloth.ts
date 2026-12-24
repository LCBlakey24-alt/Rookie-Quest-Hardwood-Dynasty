// Loose cloth. A coarse net of points stands in for the parts of a kit that hang free: the vest from the chest down and each
// leg of the shorts. Every point is pulled by its own weight, by the air and by its neighbours, but it never strays far from
// where the body carries it, nor through the skin beneath. The kit drawn on screen follows the net.
//
// This only dresses a play that has already been recorded. Nothing here is saved, and nothing in the game reads it.

/** How a net is laid out: tubes of cloth, each some rings deep with the same number of points round every ring. */
export type NetShape = { nets: number; rings: number; round: number };
export type NetPoints = {
  shape: NetShape;
  /** Where each point rests on the body, what carries it, and how far in the skin is, in the model's own units. */
  at: Float32Array; bone: ArrayLike<number>; weight: ArrayLike<number>; room: ArrayLike<number>;
};

// How far cloth may stray from the body's own movement, ring by ring down each net, in metres. Both ends of a tucked-in vest
// are held; shorts are held at the hip and free at the hem.
const slack = [[0, .008, .016, .024, .028, .026, .014, 0], [0, 0, .016, .034, .05, .066, .082, .095], [0, 0, .016, .034, .05, .066, .082, .095]];
/** Going round the right leg turns the other way, so its outside is found the other way too. */
const facing = [1, 1, -1];
const gravity = 9.8;
/** How strongly still air slows light cloth, across its face and along it, per second. */
const drag = { across: 5.5, along: .8 };
/** Cloth fights being stretched far more than being pushed together, and what one thread does its neighbours soon follow. */
const stiff = { long: .5, short: .15, bend: .3, together: .1 };

export class Cloth {
  /** What to add to each point's place, then to the way it faces, as rows of colour for a small picture: x, y, z, 0. */
  readonly picture: Float32Array;
  readonly width: number;
  readonly height: number;
  private readonly count: number;
  private readonly place: Float32Array;
  private readonly speed: Float32Array;
  private readonly want: Float32Array;
  private readonly was: Float32Array;
  private readonly out: Float32Array;
  private readonly own: Float32Array;
  private readonly aim: Float32Array;
  /** How far each point may stray, and how far in it may go before it is in the skin, in metres. */
  private readonly most: Float32Array;
  private readonly clear: Float32Array;
  private readonly links: Uint16Array;
  private readonly lengths: Float32Array;
  /** Pairs two rings apart, which keep the cloth from folding tighter than real cloth does. */
  private readonly folds: Uint16Array;
  private readonly spans: Float32Array;
  private ready = false;
  private leapt = false;

  constructor(private readonly points: NetPoints, private readonly scale: number) {
    const { nets, rings, round } = points.shape, n = this.count = nets * rings * round;
    this.width = round;
    // One spare row above and below each net, so that reading between rows never strays into the next one.
    this.height = nets * (rings + 2) * 2;
    this.picture = new Float32Array(this.width * this.height * 4);
    [this.place, this.speed, this.want, this.was, this.out, this.own, this.aim] = Array.from({ length: 7 }, () => new Float32Array(n * 3));
    this.most = Float32Array.from({ length: n }, (_, i) => slack[Math.floor(i / round / rings)][Math.floor(i / round) % rings] * scale);
    this.clear = Float32Array.from(points.room, room => Math.max(0, room - .005) * scale);
    const links: number[] = [], folds: number[] = [];
    for (let net = 0; net < nets; net++) for (let ring = 0; ring < rings; ring++) for (let i = 0; i < round; i++) {
      const at = (r: number, k: number) => (net * rings + r) * round + (k + round) % round, here = at(ring, i);
      if (ring) links.push(here, at(ring, i + 1));
      if (ring + 2 < rings) folds.push(here, at(ring + 2, i));
      if (ring + 1 < rings) links.push(here, at(ring + 1, i), here, at(ring + 1, i + (ring + i) % 2 * 2 - 1));
    }
    const { at } = points, apart = (pairs: number[]) => Float32Array.from({ length: pairs.length / 2 }, (_, k) => {
      const a = pairs[k * 2] * 3, b = pairs[k * 2 + 1] * 3;
      return Math.hypot(at[a] - at[b], at[a + 1] - at[b + 1], at[a + 2] - at[b + 2]) * scale;
    });
    this.links = Uint16Array.from(links); this.lengths = apart(links);
    this.folds = Uint16Array.from(folds); this.spans = apart(folds);
  }

  /** Lie where the body carries it, and forget the past. */
  rest() { this.ready = false; this.picture.fill(0); }

  /** Move on by `dt` seconds. `bones` holds each joint's 4 × 4 matrix from the model to the hall; `heading` is the way the player faces. */
  step(bones: ArrayLike<number>, dt: number, heading: number) {
    const { want, was, place, speed, count } = this;
    was.set(want);
    this.carry(bones);
    let leap = 0;
    for (let i = 0; i < count * 3; i += 3) leap = Math.max(leap, Math.abs(want[i] - was[i]), Math.abs(want[i + 2] - was[i + 2]));
    const jumped = !this.ready || leap > .6;
    if (jumped) {
      // A cut to another moment: let the cloth hang before anyone sees it. While a play is raced through there is no time to.
      place.set(want); was.set(want); speed.fill(0);
      if (!this.leapt) for (let n = 0; n < 14; n++) this.moment(1 / 60, 1);
      speed.fill(0);
      this.ready = true;
    } else if (dt > 0) {
      const moments = dt > 1 / 90 ? 2 : 1;
      for (let n = 1; n <= moments; n++) this.moment(Math.min(dt, 1 / 24) / moments, n / moments);
    } else for (let i = 0; i < count * 3; i++) place[i] += want[i] - was[i]; // no time has passed, so the cloth goes along as it is
    this.leapt = jumped;
    this.draw(heading);
  }

  private carry(bones: ArrayLike<number>) {
    const { points: { at, bone, weight }, want, count } = this;
    for (let i = 0; i < count; i++) {
      const x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2];
      let a = 0, b = 0, c = 0;
      for (let k = i * 4; k < i * 4 + 4; k++) {
        const share = weight[k];
        if (share === 0) break; // joints that do not pull come last
        const m = bone[k] * 16;
        a += share * (bones[m] * x + bones[m + 4] * y + bones[m + 8] * z + bones[m + 12]);
        b += share * (bones[m + 1] * x + bones[m + 5] * y + bones[m + 9] * z + bones[m + 13]);
        c += share * (bones[m + 2] * x + bones[m + 6] * y + bones[m + 10] * z + bones[m + 14]);
      }
      want[i * 3] = a; want[i * 3 + 1] = b; want[i * 3 + 2] = c;
    }
    this.face(want, this.out);
  }

  /** The way the net faces at each point. */
  private face(from: Float32Array, to: Float32Array) {
    const { nets, rings, round } = this.points.shape;
    for (let net = 0, i = 0; net < nets; net++) for (let ring = 0; ring < rings; ring++) for (let k = 0; k < round; k++, i++) {
      const row = i - k, left = (row + (k + round - 1) % round) * 3, right = (row + (k + 1) % round) * 3, up = (ring ? i - round : i) * 3, down = (ring + 1 < rings ? i + round : i) * 3;
      const ax = from[down] - from[up], ay = from[down + 1] - from[up + 1], az = from[down + 2] - from[up + 2];
      const bx = from[right] - from[left], by = from[right + 1] - from[left + 1], bz = from[right + 2] - from[left + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, long = facing[net] / (Math.sqrt(x * x + y * y + z * z) || 1);
      to[i * 3] = x * long; to[i * 3 + 1] = y * long; to[i * 3 + 2] = z * long;
    }
  }

  /** One short step. `along` is how far the body has got from its last pose to this one. */
  private moment(h: number, along: number) {
    const { place, speed, want, was, out, own: before, aim, links, lengths, folds, spans, most, clear, count } = this, all = count * 3;
    const thin = Math.exp(-drag.along * h), broad = 1 - Math.exp(-(drag.across - drag.along) * h), fall = gravity * h;
    for (let k = 0; k < lengths.length; k++) {
      const a = links[k * 2] * 3, b = links[k * 2 + 1] * 3;
      const x = (speed[b] - speed[a]) * stiff.together, y = (speed[b + 1] - speed[a + 1]) * stiff.together, z = (speed[b + 2] - speed[a + 2]) * stiff.together;
      speed[a] += x; speed[a + 1] += y; speed[a + 2] += z;
      speed[b] -= x; speed[b + 1] -= y; speed[b + 2] -= z;
    }
    for (let i = 0; i < all; i += 3) {
      const x = out[i], y = out[i + 1], z = out[i + 2], push = (speed[i] * x + speed[i + 1] * y + speed[i + 2] * z) * broad;
      before[i] = place[i]; before[i + 1] = place[i + 1]; before[i + 2] = place[i + 2];
      place[i] += (speed[i] - push * x) * thin * h;
      place[i + 1] += ((speed[i + 1] - push * y) * thin - fall) * h;
      place[i + 2] += (speed[i + 2] - push * z) * thin * h;
      aim[i] = was[i] + (want[i] - was[i]) * along;
      aim[i + 1] = was[i + 1] + (want[i + 1] - was[i + 1]) * along;
      aim[i + 2] = was[i + 2] + (want[i + 2] - was[i + 2]) * along;
    }
    for (let k = 0; k < lengths.length; k++) {
      const a = links[k * 2] * 3, b = links[k * 2 + 1] * 3, x = place[b] - place[a], y = place[b + 1] - place[a + 1], z = place[b + 2] - place[a + 2];
      const long = Math.sqrt(x * x + y * y + z * z) || 1, over = (long - lengths[k]) / long * (long > lengths[k] ? stiff.long : stiff.short);
      place[a] += x * over; place[a + 1] += y * over; place[a + 2] += z * over;
      place[b] -= x * over; place[b + 1] -= y * over; place[b + 2] -= z * over;
    }
    for (let k = 0; k < spans.length; k++) {
      const a = folds[k * 2] * 3, b = folds[k * 2 + 1] * 3, x = place[b] - place[a], y = place[b + 1] - place[a + 1], z = place[b + 2] - place[a + 2];
      const long = Math.sqrt(x * x + y * y + z * z) || 1;
      if (long >= spans[k]) continue;
      const over = (long - spans[k]) / long * stiff.bend;
      place[a] += x * over; place[a + 1] += y * over; place[a + 2] += z * over;
      place[b] -= x * over; place[b + 1] -= y * over; place[b + 2] -= z * over;
    }
    for (let i = 0, p = 0; i < count; i++, p += 3) {
      const nx = out[p], ny = out[p + 1], nz = out[p + 2];
      let x = place[p] - aim[p], y = place[p + 1] - aim[p + 1], z = place[p + 2] - aim[p + 2];
      // Never through the skin...
      const deep = x * nx + y * ny + z * nz + clear[i];
      if (deep < 0) { x -= deep * nx; y -= deep * ny; z -= deep * nz; }
      // ...and never further away than the cut allows.
      const far = Math.sqrt(x * x + y * y + z * z), keep = far > most[i] ? most[i] / far : 1;
      place[p] = aim[p] + x * keep; place[p + 1] = aim[p + 1] + y * keep; place[p + 2] = aim[p + 2] + z * keep;
      speed[p] = (place[p] - before[p]) / h; speed[p + 1] = (place[p + 1] - before[p + 1]) / h; speed[p + 2] = (place[p + 2] - before[p + 2]) / h;
    }
  }

  private draw(heading: number) {
    const { place, want, out, own, picture, scale, points: { shape: { nets, rings, round } } } = this, cos = Math.cos(heading), sin = Math.sin(heading);
    this.face(place, own);
    const block = nets * (rings + 2) * round * 4;
    for (let net = 0; net < nets; net++) for (let row = -1; row <= rings; row++) for (let k = 0; k < round; k++) {
      const p = ((net * rings + Math.max(0, Math.min(rings - 1, row))) * round + k) * 3, to = ((net * (rings + 2) + row + 1) * round + k) * 4;
      const x = place[p] - want[p], z = place[p + 2] - want[p + 2], nx = own[p] - out[p], nz = own[p + 2] - out[p + 2];
      picture[to] = (x * cos - z * sin) / scale; picture[to + 1] = (place[p + 1] - want[p + 1]) / scale; picture[to + 2] = (x * sin + z * cos) / scale;
      picture[to + block] = nx * cos - nz * sin; picture[to + block + 1] = own[p + 1] - out[p + 1]; picture[to + block + 2] = nx * sin + nz * cos;
    }
  }
}
