import { playerSignature } from './courtBroadcast';
import { attackOf, ballPath, carrier, jumpPath, marker, orient, playerPath, reboundCatch, releaseAt, rim, shooter, shot,
  type BallPhase, type Point, type Scene, type Side, type Token } from './courtMotion';

// The recorded play, staged in three dimensions. Every position on the floor, every cue and every outcome comes from
// courtMotion, so the 3D court, the flat court and a replay always agree. This file adds only what a flat court cannot
// show: heights, the way a player faces, the stride and where the hands go. It never reads a rating or a result.

export type Vec = [number, number, number];
/** The floor is 928 units long in court space and 28 metres long here. */
export const metre = 28 / 928;
export const rimHeight = 3.05;
export const ballRadius = .12;
const samples = 96;
/** Speeds are judged at one pace, so a play has the same body language at every playback speed. */
const nominalSeconds = 2.1;
const gravity = 9.8;

export const toFloor = ([x, y]: Point, height = 0): Vec => [(x - 500) * metre, height, (y - 273) * metre];
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number, from = 0, to = 1) => { const p = clamp((t - from) / (to - from), 0, 1); return p * p * (3 - 2 * p); };
/** Rises between a and b, holds, and falls away between c and d. */
const window4 = (t: number, a: number, b: number, c: number, d: number) => ease(t, a, b) * (1 - ease(t, c, d));
const mixVec = (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** A player's own measurements in metres: standing height, standing reach and running jump. They set how high a hand gets and
 * how far a player leaves the floor, never when a play happens or how it ends. */
export type Build = { stature: number; reach: number; jump: number };
export const averageBuild: Build = { stature: 1.99, reach: 2.53, jump: .72 };

type Role = 'shooter' | 'passer' | 'guard' | 'rebounder' | 'stopper' | 'other';
type Track = {
  id: string; side: Side; role: Role; attacking: boolean; stature: number; palm: number; seed: number;
  x: Float32Array; z: Float32Array; heading: Float32Array; speed: Float32Array; travel: Float32Array; gait: Float32Array;
  apex: number; leap: number;
};
type Cues = { collect: number; feed: number; caught: number; launch: number; arrival: number; settled: number };
export type StagePlan = {
  tracks: Track[]; cues: Cues; ball: ReturnType<typeof ballPath>; start: Vec; scene: Scene; hoop: Vec; floorBall: Vec;
  kind?: NonNullable<Scene['action']>['kind']; scored: boolean; missed: boolean; reach: number; celebrates: boolean;
  /** A shot at the rim is laid in or dunked, as the match recorded it. Everything else is a jump shot. */
  finish?: 'layup' | 'dunk'; bothHands: boolean;
};
export type Reach = { left?: Vec; right?: Vec; weight: number };
export type Actor = {
  id: string; side: Side; x: number; z: number; lift: number; heading: number;
  /** Metres a second at the nominal pace, the direction of travel relative to the way the player faces, and the stride. */
  speed: number; travel: number; gait: number;
  /** The knee that lifts a player into a lay-up, 0 to 1. */
  drive: number;
  /** 0 standing tall to 1 in a deep defensive stance. */
  crouch: number; lean: number; look: Vec; reach: Reach; stature: number;
};
export type Stage = { actors: Actor[]; ball: Vec; spin: number; net: number; held?: string };

/** The last picture on screen, so consecutive plays join without a jump. */
export type Handover = { ball: Vec; headings: ReadonlyMap<string, number> };

const at = (values: Float32Array, t: number) => {
  const p = clamp(t, 0, 1) * samples, i = Math.min(samples - 1, Math.floor(p));
  return lerp(values[i], values[i + 1], p - i);
};
const angleAt = (values: Float32Array, t: number) => {
  const p = clamp(t, 0, 1) * samples, i = Math.min(samples - 1, Math.floor(p));
  return values[i] + wrap(values[i + 1] - values[i]) * (p - i);
};

// The planned routes are straight lines between forty points. A spline through the same points keeps the feet from
// ticking at every one of them; it still passes through each point and still rests exactly on the last.
function routePoint(route: { at: Point; offset: number }[], t: number): Point {
  const last = route.length - 1;
  const p = clamp(t * route.length, 0, last), i = Math.min(last - 1, Math.floor(p)), f = p - i;
  const point = (n: number) => route[clamp(n, 0, last)].at;
  const [a, b, c, d] = [point(i - 1), point(i), point(i + 1), point(i + 2)];
  return [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f
    + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)) as Point;
}

function flatBall(path: ReturnType<typeof ballPath>, fallback: Point, t: number): Point {
  if (!path.length) return fallback;
  const next = path.findIndex(step => step.offset >= t);
  if (next < 0) return path.at(-1)!.at;
  if (!next) return path[0].at;
  const a = path[next - 1], b = path[next], p = (t - a.offset) / (b.offset - a.offset || 1);
  return [lerp(a.at[0], b.at[0], p), lerp(a.at[1], b.at[1], p)];
}

export function planStage(from: Scene, to: Scene, builds: ReadonlyMap<string, Build>, handover?: Handover): StagePlan {
  const a = to.action;
  const right = !!to.right;
  const attack = a ? attackOf(a) : to.attack;
  const hoop = toFloor(orient(rim, right), rimHeight);
  const ball = ballPath(from, to);
  const until = (phase: BallPhase) => ball.filter(step => step.phase === phase).at(-1)?.offset;
  const live = !!a && a.kind !== 'substitution';
  const launch = live ? a.kind === 'rebound' ? reboundCatch : releaseAt(from, to) : 1;
  const caught = until('pass') ?? launch - .105;
  const feed = until('dribble') ?? caught;
  const collect = until('feed') ?? 0;
  const aimed = !!a && (shot(a) || a.kind === 'freeThrows');
  const landing = until('shot') ?? until('swat') ?? until('strip') ?? until('board') ?? until('spill') ?? launch;
  const finisher = aimed ? to.tokens.find(t => t.side === attack && t.id === shooter(a)) : undefined;
  const spot = finisher && toFloor(finisher.at);
  const reach = spot ? Math.hypot(spot[0] - hoop[0], spot[2] - hoop[2]) : 0;
  const finish = !aimed || a?.zone !== 'rim' ? undefined : a.finish?.endsWith('Dunk') ? 'dunk' : 'layup';
  const bothHands = finish === 'dunk' && a?.finish === 'standingDunk';
  // A lay-up does not hang in the air as long as a three. The flight never depends on whether the shot drops, or a quick
  // eye could call a miss before it reached the ring.
  const arrival = a?.kind === 'block' ? landing : finish === 'dunk' ? launch + .02 : aimed ? Math.min(.9, launch + clamp(.09 + reach * .03, .13, .3)) : landing;

  const tracks = to.tokens.map((token: Token): Track => {
    const route = a ? playerPath(token, from, to) : undefined;
    const attacking = token.side === attack;
    const role: Role = !live ? 'other'
      : a.kind === 'rebound' ? token.id === a.playerId && token.side === a.side ? 'rebounder' : 'other'
      : (a.kind === 'steal' || a.kind === 'block') && !attacking && token.id === a.playerId ? 'stopper'
      : attacking && token.id === shooter(a) ? 'shooter'
      : attacking && token.id === carrier(a) ? 'passer'
      : !attacking && token.id === marker(a) ? 'guard' : 'other';
    const jump = a ? jumpPath(token, from, to) : [];
    const { stature, reach: fingertips, jump: spring } = builds.get(token.side + token.id) ?? averageBuild;
    const track: Track = {
      id: token.id, side: token.side, role, attacking, stature, palm: fingertips - .1,
      seed: playerSignature(token.id).cadence,
      x: new Float32Array(samples + 1), z: new Float32Array(samples + 1), heading: new Float32Array(samples + 1),
      speed: new Float32Array(samples + 1), travel: new Float32Array(samples + 1), gait: new Float32Array(samples + 1),
      apex: jump[4]?.offset ?? 0,
      leap: role === 'rebounder' ? clamp(spring * .8, .42, .72) : role !== 'shooter' ? clamp(.18 + spring * .33, .32, .55) : finish === 'layup' ? clamp(spring * .76, .42, .7) : clamp(.2 + spring * .27, .32, .48),
    };
    // A dunker goes exactly as high as it takes to put the ball over the ring.
    if (role === 'shooter' && finish === 'dunk') track.leap = clamp(rimHeight + .16 - track.palm, .34, Math.max(.5, spring + .06));
    for (let i = 0; i <= samples; i++) {
      const [x, , z] = toFloor(route ? routePoint(route, i / samples) : token.at);
      track.x[i] = x; track.z[i] = z;
      if (role === 'shooter' && finish && reach) {
        // The last step carries the player to the ring and back to where the play leaves them.
        const near = Math.max(0, reach - (finish === 'dunk' ? .5 : .95)) / reach * window4(i / samples, launch - .15, launch - .005, launch + .07, launch + .27);
        track.x[i] += (hoop[0] - spot![0]) * near; track.z[i] += (hoop[2] - spot![2]) * near;
      }
    }
    return track;
  });
  const passer = tracks.find(track => track.role === 'passer');
  const target = tracks.find(track => track.role === 'shooter');
  // Nobody runs through the player finishing at the ring. They give up just enough floor to make room.
  if (target && finish) for (const track of tracks) if (track !== target) for (let i = 1; i < samples; i++) {
    const dx = track.x[i] - target.x[i], dz = track.z[i] - target.z[i], far = Math.hypot(dx, dz) || .01;
    const push = Math.max(0, .62 - far) * window4(i / samples, launch - .2, launch - .1, launch + .2, launch + .34);
    track.x[i] += dx / far * push; track.z[i] += dz / far * push;
  }
  const step = nominalSeconds / samples;
  for (const track of tracks) {
    let heading = handover?.headings.get(track.side + track.id);
    let gait = track.seed * 6;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples, lo = Math.max(0, i - 2), hi = Math.min(samples, i + 2);
      const vx = (track.x[hi] - track.x[lo]) / ((hi - lo) * step), vz = (track.z[hi] - track.z[lo]) / ((hi - lo) * step);
      const speed = Math.hypot(vx, vz);
      // Where the eyes and chest want to be: the ball, the man, or the basket once a shot is on its way.
      const loose = toFloor(flatBall(ball, to.ball, t));
      let focus: Vec = !live || t < launch ? loose : aimed ? hoop : loose;
      if (track.role === 'shooter') focus = t < feed && passer ? loose : hoop;
      else if (track.role === 'passer') focus = target && t > feed - .1 && t < launch ? [at(target.x, t), 0, at(target.z, t)] : t < launch ? hoop : focus;
      else if (track.role === 'guard' && target && t < launch) focus = [at(target.x, t), 0, at(target.z, t)];
      else if (!live) focus = [0, 0, track.z[i] * .4];
      const fx = focus[0] - track.x[i], fz = focus[2] - track.z[i], far = Math.hypot(fx, fz) || 1;
      // A defender slides and keeps watching. Everyone turns their hips to run once the distance demands it.
      const run = track.role === 'shooter' && finish && t > launch - .16 ? 0 : track.attacking ? ease(speed, 1.4, 3.2) : ease(speed, 2.8, 4.6);
      let wx = fx / far * (1 - run) + (speed ? vx / speed : 0) * run, wz = fz / far * (1 - run) + (speed ? vz / speed : 0) * run;
      if (Math.hypot(wx, wz) < .05) { wx = fx; wz = fz; }
      const wanted = Math.atan2(wx, wz);
      heading = heading === undefined ? wanted : heading + clamp(wrap(wanted - heading), -10 * step, 10 * step);
      track.heading[i] = heading;
      track.speed[i] = speed;
      track.travel[i] = speed > .15 ? wrap(Math.atan2(vx, vz) - heading) : i ? track.travel[i - 1] : 0;
      // Longer strides at speed, so the legs quicken a little rather than blur.
      if (i) gait += Math.hypot(track.x[i] - track.x[i - 1], track.z[i] - track.z[i - 1]) / clamp(.95 + speed * .33, 1, 4.4);
      track.gait[i] = gait;
    }
  }
  const scored = !!a && (a.kind === 'make' || (a.kind === 'freeThrows' && !!a.points));
  return {
    tracks, ball, scene: to, hoop, kind: a?.kind, scored, reach, floorBall: toFloor(to.ball),
    missed: !!a && (a.kind === 'miss' || (a.kind === 'freeThrows' && !a.points)),
    cues: { collect, feed, caught, launch, arrival, settled: until('secure') ?? landing },
    start: handover?.ball ?? toFloor(from.ball, a?.kind === 'rebound' ? 2.1 : .95),
    celebrates: a?.kind === 'make' && (a.points === 3 || !!finish), finish, bothHands,
  };
}

const forward = (heading: number): [number, number] => [Math.sin(heading), Math.cos(heading)];
/** A point beside a player: metres ahead, metres to the player's right, and height above the floor. */
function beside(track: Track, t: number, ahead: number, across: number, height: number): Vec {
  const [fx, fz] = forward(angleAt(track.heading, t));
  return [at(track.x, t) + fx * ahead - fz * across, height, at(track.z, t) + fz * ahead + fx * across];
}
function liftOf(track: Track, t: number) {
  if (!track.apex) return 0;
  const p = (t - track.apex) / .125;
  return Math.abs(p) < 1 ? track.leap * (1 - p * p) : 0;
}
const chest = (track: Track, t: number, ahead = .3): Vec => beside(track, t, ahead, 0, track.stature * .66 + liftOf(track, t));
const overhead = (track: Track, t: number): Vec => beside(track, t, .2, .06, track.palm * .93 + liftOf(track, t));
/** The ball in the shooter's hands on the way up: over the head for a jump shot, off one hand for a lay-up, cocked back and over the ring for a dunk. */
function raised(plan: StagePlan, track: Track, t: number): Vec {
  const { cues, finish, hoop } = plan;
  if (finish === 'layup') return beside(track, t, .34, .12, track.palm * .955 + liftOf(track, t));
  if (finish !== 'dunk') return overhead(track, t);
  const cocked = beside(track, t, -.02, plan.bothHands ? 0 : .2, track.palm * .96 + liftOf(track, t));
  const [x, z] = hoopSide(plan, track, .06);
  return mixVec(cocked, [x, hoop[1] + .2, z], ease(t, cues.launch - .055, cues.launch));
}
/** The point on the shooter's side of the ring, this far from its middle. */
function hoopSide(plan: StagePlan, track: Track, out: number): [number, number] {
  const dx = at(track.x, plan.cues.launch) - plan.hoop[0], dz = at(track.z, plan.cues.launch) - plan.hoop[2], far = Math.hypot(dx, dz) || 1;
  return [plan.hoop[0] + dx / far * out, plan.hoop[2] + dz / far * out];
}
const hip = (track: Track, t: number): Vec => beside(track, t, .34, .34, track.stature * .47);

/** Height of a ball dropped from `height` with an upward speed, bouncing a little lower each time. */
export function bounce(height: number, rise: number, seconds: number) {
  let y = height, v = rise, left = Math.max(0, seconds);
  for (let hop = 0; hop < 9; hop++) {
    const fall = (v + Math.sqrt(v * v + 2 * gravity * Math.max(0, y - ballRadius))) / gravity;
    if (left <= fall) return Math.max(ballRadius, y + v * left - gravity / 2 * left * left);
    left -= fall;
    v = (gravity * fall - v) * .72;
    y = ballRadius;
  }
  return ballRadius;
}

/** Who has the ball in their hands at the end of the play. */
const keeper = (plan: StagePlan) => plan.kind === 'rebound' ? 'rebounder' : plan.kind === 'steal' || plan.kind === 'block' ? 'stopper'
  : plan.kind === 'foul' ? 'shooter' : undefined;

function ballAt(plan: StagePlan, t: number, seconds: number, after: number): { at: Vec; held?: Track; dribble?: number } {
  const { cues, tracks, hoop, kind, floorBall } = plan;
  const by = (role: Role) => tracks.find(track => track.role === role);
  if (!plan.ball.length) {
    // Before the tip and through a substitution the ball rests where it was left.
    const y = kind ? Math.min(plan.start[1], bounce(plan.start[1], 0, t * seconds + after)) : 1.45;
    return { at: [floorBall[0], y, floorBall[2]] };
  }
  const receiver = by('shooter'), handler = by('passer') ?? receiver, held = by(keeper(plan) ?? 'other');
  if (kind === 'rebound') {
    const board = by('rebounder');
    if (!board) return { at: floorBall };
    if (t < cues.launch) {
      const p = t / cues.launch, y = lerp(plan.start[1], overhead(board, cues.launch)[1], p) + 1.5 * p * (1 - p);
      const catchAt = overhead(board, cues.launch);
      return { at: [lerp(plan.start[0], catchAt[0], p), y, lerp(plan.start[2], catchAt[2], p)] };
    }
    return { at: mixVec(overhead(board, t), chest(board, t, .24), ease(t, cues.launch + .04, .95)), held: board };
  }
  if (handler && t < cues.collect) {
    const p = t / cues.collect;
    const at = mixVec(plan.start, hip(handler, t), p);
    at[1] += .5 * p * (1 - p);
    return { at };
  }
  if (handler && t < cues.feed) {
    const at = hip(handler, t);
    const next = plan.ball.findIndex(step => step.offset >= t), b = plan.ball[next], a = plan.ball[next - 1] ?? b;
    const drop = -lerp(a.height, b.height, (t - a.offset) / (b.offset - a.offset || 1)) / 16;
    at[1] = lerp(at[1], ballRadius, clamp(drop, 0, 1));
    // The dribble is picked up with both hands before a pass or a shot.
    const gather = ease(t, cues.feed - (kind === 'freeThrows' ? .1 : .06), cues.feed);
    return { at: mixVec(at, chest(handler, t, handler === receiver ? .28 : .5), gather), held: handler, dribble: 1 - gather };
  }
  if (handler && receiver && handler !== receiver && t < cues.caught) {
    const p = (t - cues.feed) / (cues.caught - cues.feed);
    const at = mixVec(chest(handler, cues.feed, .5), chest(receiver, cues.caught, .38), p);
    at[1] += 1.1 * p * (1 - p);
    return { at };
  }
  if (receiver && t < cues.launch) {
    const shooting = plan.reach > 0;
    const p = clamp((t - cues.caught) / (cues.launch - cues.caught), 0, 1);
    const from = chest(receiver, t, handler === receiver ? .28 : lerp(.38, .28, p));
    return { at: shooting ? mixVec(from, raised(plan, receiver, t), ease(p, .3, .96)) : from, held: receiver };
  }
  const release = receiver ? raised(plan, receiver, cues.launch) : plan.start;
  if (kind === 'make' || kind === 'miss' || kind === 'freeThrows') {
    const iron: Vec = [...hoop];
    if (plan.missed) {
      // Off the iron on the side the rebound comes down.
      const dx = floorBall[0] - hoop[0], dz = floorBall[2] - hoop[2], far = Math.hypot(dx, dz) || 1;
      iron[0] += dx / far * .2; iron[2] += dz / far * .2;
    }
    iron[1] += plan.missed ? .13 : .06;
    if (t < cues.arrival) {
      const p = (t - cues.launch) / (cues.arrival - cues.launch);
      const at = mixVec(release, iron, p);
      if (plan.finish !== 'dunk') at[1] += 4 * clamp(.24 + plan.reach * .17, .4, 1.55) * p * (1 - p);
      return { at };
    }
    const gone = (t - cues.arrival) * seconds + after;
    if (plan.missed) {
      const p = clamp((t - cues.arrival) / (1 - cues.arrival), 0, 1) * .6 + clamp(after, 0, 1.6) * .4;
      return { at: [lerp(iron[0], floorBall[0], p), bounce(iron[1], 2.3, gone), lerp(iron[2], floorBall[2], p)] };
    }
    // The net takes the pace off the ball before it drops.
    const through = Math.min(gone, .16), free = Math.max(0, gone - .16), inward = -Math.sign(hoop[0]);
    const y = free ? bounce(hoop[1] - .42, -1.6, free) : hoop[1] + .06 - .48 * (through / .16);
    return { at: [hoop[0] + inward * Math.min(free, 1.7) * .34, y, hoop[2] + Math.min(free, 1.7) * .16] };
  }
  if (kind === 'block' && held) {
    const p = clamp((t - cues.launch) / (cues.arrival - cues.launch), 0, 1);
    if (p < 1) return { at: mixVec(release, overhead(held, t), p) };
    return { at: mixVec(overhead(held, t), chest(held, t, .24), ease(t, cues.arrival + .03, cues.arrival + .2)), held };
  }
  if (kind === 'turnover') {
    const from = receiver ? chest(receiver, cues.launch, .28) : plan.start;
    const p = clamp((t - cues.launch) / (.95 - cues.launch), 0, 1);
    return { at: [lerp(from[0], floorBall[0], p), bounce(from[1], .6, (t - cues.launch) * seconds + after), lerp(from[2], floorBall[2], p)] };
  }
  if (held) {
    const from = receiver ? chest(receiver, cues.launch, .28) : plan.start;
    const p = clamp((t - cues.launch) / (cues.arrival - cues.launch || 1), 0, 1);
    return { at: mixVec(kind === 'foul' ? chest(held, t, .28) : from, chest(held, t, kind === 'foul' ? .28 : .24), ease(p)), held: p >= 1 || kind === 'foul' ? held : undefined };
  }
  return { at: floorBall };
}

const offset = (p: Vec, heading: number, ahead: number, across: number, up: number): Vec => {
  const [fx, fz] = forward(heading);
  return [p[0] + fx * ahead - fz * across, p[1] + up, p[2] + fz * ahead + fx * across];
};

function handsOf(plan: StagePlan, track: Track, t: number, after: number, ball: ReturnType<typeof ballAt>, lift: number): Reach {
  const { cues, kind } = plan;
  const heading = angleAt(track.heading, t), tall = track.stature;
  const local = (ahead: number, across: number, height: number): Vec => beside(track, t, ahead, across, height * tall + lift);
  /** The same, for a raised hand: the height is a share of how high this player's palm goes. */
  const high = (ahead: number, across: number, height: number): Vec => beside(track, t, ahead, across, height * track.palm + lift);
  const both = (point: Vec, weight = 1): Reach => ({ left: offset(point, heading, -.02, -.12, -.02), right: offset(point, heading, -.02, .12, -.02), weight });
  if (ball.held === track) {
    if (ball.dribble) {
      const { right, left } = both(ball.at), w = ball.dribble;
      return { right: mixVec(right!, offset(ball.at, heading, -.02, .02, Math.max(.13, tall * .42 - ball.at[1])), w), left: mixVec(left!, local(.3, -.3, .56), w), weight: 1 };
    }
    // A finish at the rim leaves both hands on the ball only until the last step.
    const single = track.role === 'shooter' && plan.finish && !plan.bothHands ? ease(t, cues.launch - .085, cues.launch - .04) : 0;
    if (single) return { right: offset(ball.at, heading, -.03, .02, plan.finish === 'dunk' ? .02 : -.11), left: mixVec(offset(ball.at, heading, -.02, -.12, -.02), local(.3, -.36, .86), single), weight: 1 };
    return both(ball.at);
  }
  if (t < cues.collect && track === (plan.tracks.find(row => row.role === 'passer') ?? plan.tracks.find(row => row.role === 'shooter'))) {
    return { right: offset(ball.at, heading, -.02, .02, .13), left: local(.3, -.3, .56), weight: ease(t, 0, cues.collect * .7) };
  }
  if (track.role === 'shooter' && plan.reach > 0 && t >= cues.launch) {
    // Hold the follow-through, then let the arms fall; a star turn waits until the play is over.
    const hold = 1 - ease(t, cues.launch + .2, cues.launch + .32);
    if (hold > 0 && plan.finish === 'dunk') {
      // The hands come down with the ball, on to the ring and off it.
      const [x, z] = hoopSide(plan, track, .24), ring: Vec = [x, plan.hoop[1] + .03, z], w = 1 - ease(t, cues.launch + .05, cues.launch + .15);
      if (w > 0) return plan.bothHands ? both(ring, w) : { right: ring, left: local(.3, -.36, .8), weight: w };
    } else if (hold > 0) return { right: high(.3, .1, .965), left: plan.finish ? local(.3, -.36, .8) : local(.24, -.16, 1.02), weight: hold };
  }
  if (track.role === 'shooter' && !plan.reach && t >= cues.launch && t < cues.launch + .12) {
    // Hands left empty by a steal or a fumble grasp for a moment before they drop.
    return both(chest(track, t, .28), 1 - ease(t, cues.launch + .03, cues.launch + .12));
  }
  if (track.role === 'shooter' && t > cues.feed - .06 && t < cues.caught) return both(chest(track, t, .42), ease(t, cues.feed - .06, cues.feed + .02));
  if (track.role === 'passer' && t >= cues.feed) {
    const w = 1 - ease(t, cues.feed + .05, cues.feed + .16);
    if (w > 0) return both(chest(track, t, .62), w);
  }
  if (track.role === 'rebounder' && t < cues.launch) return both(mixVec(high(.18, 0, .985), ball.at, ease(t, cues.launch - .1, cues.launch)), ease(t, cues.launch - .24, cues.launch - .06));
  if ((track.role === 'guard' || (track.role === 'stopper' && kind === 'block')) && plan.reach > 0) {
    const up = window4(t, cues.launch - .12, cues.launch - .01, cues.launch + .1, cues.launch + .22);
    if (up > .02) return { right: kind === 'block' && t > cues.launch - .02 ? ball.at : high(.34, .1, 1.02), left: local(.25, -.42, .8), weight: up };
  }
  if (track.role === 'stopper' && kind === 'steal') {
    const w = window4(t, cues.launch - .12, cues.launch, 1, 1.1);
    if (w > .02) return { right: ball.at, left: local(.35, -.35, .58), weight: w };
  }
  if (after > 0 && plan.celebrates && track.role === 'shooter') {
    const { gesture, mirror } = playerSignature(track.id);
    const w = window4(after, .05, .35, 1.7, 2.2), s = mirror ? -1 : 1;
    const pose: Record<typeof gesture, [Vec, Vec]> = {
      salute: [local(.18, .14 * s, .97), local(.1, -.34 * s, .5)], pump: [local(.3, .24 * s, .82), local(.1, -.3 * s, .52)],
      point: [high(.4, .2 * s, .985), local(.1, -.3 * s, .5)], flex: [local(.12, .42, .98), local(.12, -.42, .98)],
      spread: [local(.1, .85, .86), local(.1, -.85, .86)], double: [high(.1, .3, 1.02), high(.1, -.3, 1.02)],
    };
    const [right, left] = pose[gesture];
    return s > 0 ? { right, left, weight: w } : { right: left, left: right, weight: w };
  }
  const calm = 1 - ease(at(track.speed, t), 2.6, 4.4);
  const freeThrow = kind === 'freeThrows';
  if (!track.attacking && plan.scene.attack && kind && kind !== 'substitution' && calm > .02 && !(after > .5)) {
    // Active hands: one shading the ball, one in the lane.
    const sway = Math.sin((t * 2 + track.seed) * Math.PI * 2) * .05, low = freeThrow ? .42 : .6;
    const wide = freeThrow ? .3 : track.role === 'guard' ? .5 : .56;
    return { right: local(.36, wide, low + .06 + sway), left: local(.36, -wide, low - .03 - sway), weight: calm * (freeThrow ? .5 : track.role === 'guard' ? .95 : .75) * (1 - ease(after, 0, .5)) };
  }
  if (track.attacking && kind && calm > .02 && t < cues.launch && !freeThrow) {
    return { right: local(.34, .2, .6), left: local(.34, -.2, .6), weight: calm * .7 };
  }
  return { weight: 0 };
}

/** One flowing movement. Each instant averages the moments around it, so an arm swings from one job to the next. */
function flowing(poses: Reach[]): Reach {
  const total = poses.reduce((sum, pose) => sum + pose.weight, 0);
  if (!total) return poses[0];
  const mean = (hand: 'left' | 'right') => {
    const seen = poses.filter(pose => pose[hand] && pose.weight), sum = seen.reduce((n, pose) => n + pose.weight, 0);
    return sum ? [0, 1, 2].map(k => seen.reduce((n, pose) => n + pose[hand]![k] * pose.weight, 0) / sum) as Vec : undefined;
  };
  return { left: mean('left'), right: mean('right'), weight: total / poses.length };
}
const around = [-.024, -.012, 0, .012, .024];

/** The whole picture at a moment: `t` runs 0 to 1 through the play, `after` counts real seconds once it is over. */
export function stageAt(plan: StagePlan, t: number, seconds = nominalSeconds, after = 0): Stage {
  t = clamp(t, 0, 1);
  const { cues } = plan;
  const ball = ballAt(plan, t, seconds, after);
  const live = !!plan.kind && plan.kind !== 'substitution';
  const moments = around.map(shift => clamp(t + shift, 0, 1)).map(moment => ({ moment, ball: ballAt(plan, moment, seconds, after) }));
  const actors = plan.tracks.map((track): Actor => {
    const lift = liftOf(track, t), speed = at(track.speed, t) * (1 - ease(after, 0, .25));
    const dip = track.apex ? window4(t, track.apex - .22, track.apex - .14, track.apex - .12, track.apex - .03)
      + .6 * window4(t, track.apex + .11, track.apex + .14, track.apex + .15, track.apex + .24) : 0;
    const set = plan.kind === 'freeThrows' && track.role === 'shooter' ? window4(t, cues.feed - .02, cues.launch - .1, cues.launch - .06, cues.launch) * .5 : 0;
    const stance = !live || plan.kind === 'freeThrows' ? .1 : track.attacking ? .22 : .62;
    const crouch = clamp(Math.max(dip * .8, set, stance * (1 - ease(speed, 3.4, 6)) * (lift ? 0 : 1) * (1 - ease(after, .1, .9) * .8)), 0, 1);
    const x = at(track.x, t), z = at(track.z, t);
    return {
      id: track.id, side: track.side, x, z, lift, heading: angleAt(track.heading, t), speed, travel: angleAt(track.travel, t), gait: at(track.gait, t),
      drive: track.role === 'shooter' && plan.finish ? (plan.bothHands ? .35 : 1) * window4(t, cues.launch - .12, cues.launch - .05, cues.launch + .05, cues.launch + .13) : 0,
      crouch, lean: clamp(speed * .035, 0, .3), stature: track.stature,
      look: ball.held === track ? plan.hoop : ball.at, 
      reach: flowing(moments.map(({ moment, ball: then }) => handsOf(plan, track, moment, after, then, liftOf(track, moment)))),
    };
  });
  const gone = live && (plan.scored || plan.missed) ? (t - cues.arrival) * seconds + after : -1;
  return {
    actors, ball: ball.at, held: ball.held && ball.held.side + ball.held.id,
    spin: (ball.held && !ball.dribble ? 0 : t * seconds * 9 + Math.min(after, 1.6) * 5),
    // The net snaps as the ball goes through and settles. A miss only rattles it.
    net: gone < 0 ? 0 : (plan.scored ? 1 : .25) * Math.exp(-gone * 3.2) * Math.cos(Math.max(0, gone - .08) * 17) * Math.min(1, gone / .08),
  };
}
