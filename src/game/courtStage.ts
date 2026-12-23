import { playerSignature } from './courtBroadcast';
import { naturalClock, type NaturalClock } from './courtClock';
import { footAt, planFeet, type Fall, type Feet, type Leap, type Walk } from './courtFeet';
import { attackOf, ballPath, carrier, marker, orient, playerPath, reboundCatch, releaseAt, rim, shooter, shot,
  type BallPhase, type Point, type Scene, type Side, type Token } from './courtMotion';
import { drawnScript, reaching, scriptPoint, type Script } from './courtScript';

// The recorded play, staged in three dimensions. Every position on the floor, every cue and every outcome comes from
// courtMotion, so the 3D court, the flat court and a replay always agree. This file adds only what a flat court cannot
// show: heights, the way a player faces, every footstep and where the hands go. It never reads a rating or a result.
// Bodies obey the play's natural clock, in seconds, so a jump or a stride is as quick as a real one whatever the run was.

export type Vec = [number, number, number];
/** The floor is 928 units long in court space and 28 metres long here. */
export const metre = 28 / 928;
export const rimHeight = 3.05;
export const ballRadius = .12;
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
type Line = Float32Array;
type Track = {
  id: string; side: Side; role: Role; attacking: boolean; stature: number; palm: number; seed: number;
  /** Everything a body does, at even steps through the play's natural seconds. */
  x: Line; z: Line; heading: Line; speed: Line; travel: Line; lean: Line; tilt: Line;
  /** The top of a jump and how high it goes; when both feet are off the floor is the time gravity gives it. */
  apex: number; leap: number; air?: Leap;
  walk: Walk; feet: [Fall[], Fall[]];
};
type Cues = { collect: number; feed: number; caught: number; launch: number; arrival: number; settled: number };
export type StagePlan = {
  /** The cues as points of the play from 0 to 1, and the same ones in natural seconds. */
  tracks: Track[]; cues: Cues; when: Cues; clock: NaturalClock; ball: ReturnType<typeof ballPath>; start: Vec; scene: Scene; hoop: Vec; floorBall: Vec;
  kind?: NonNullable<Scene['action']>['kind']; scored: boolean; missed: boolean; reach: number; celebrates: boolean;
  /** A shot at the rim is laid in or dunked, as the match recorded it. Everything else is a jump shot. */
  finish?: 'layup' | 'dunk'; bothHands: boolean; bounces: number;
  before?: ReadonlyMap<string, Actor>;
  /** A play the match recorded in full: who had the ball when, every pass and every screen, in natural seconds. */
  script?: Script; holders: ReadonlyMap<string, Track>;
};
export type Reach = { left?: Vec; right?: Vec; weight: number };
export type Actor = {
  id: string; side: Side; x: number; z: number; lift: number; heading: number;
  /** Metres a second, and the direction of travel relative to the way the player faces. */
  speed: number; travel: number;
  feet: Feet;
  /** 0 standing tall to 1 in a deep defensive stance. */
  crouch: number;
  /** How far the body tips forward, and to its own left, as it speeds up, slows down and turns. */
  lean: number; tilt: number;
  /** The wrist of a shooter after the release, 0 to 1. */
  snap: number;
  look: Vec; reach: Reach; stature: number;
};
export type Stage = { actors: Actor[]; ball: Vec; spin: number; net: number; held?: string };

/** The last picture on screen, so consecutive plays join without a jump. */
export type Handover = { ball: Vec; actors: readonly Actor[] };

const at = (values: Line, share: number) => {
  const last = values.length - 1, p = clamp(share, 0, 1) * last, i = Math.min(last - 1, Math.floor(p));
  return lerp(values[i], values[i + 1], p - i);
};
const angleAt = (values: Line, share: number) => {
  const last = values.length - 1, p = clamp(share, 0, 1) * last, i = Math.min(last - 1, Math.floor(p));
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

/** Each value becomes the average of its neighbours, so that a change of pace takes a moment. */
function soften(values: Line, span: number) {
  const from = values.slice(), last = values.length - 1;
  for (let i = 0; i <= last; i++) {
    let sum = 0;
    for (let k = -span; k <= span; k++) sum += from[clamp(i + k, 0, last)];
    values[i] = sum / (span * 2 + 1);
  }
  return values;
}

function flatBall(path: ReturnType<typeof ballPath>, fallback: Point, t: number): Point {
  if (!path.length) return fallback;
  const next = path.findIndex(step => step.offset >= t);
  if (next < 0) return path.at(-1)!.at;
  if (!next) return path[0].at;
  const a = path[next - 1], b = path[next], p = (t - a.offset) / (b.offset - a.offset || 1);
  return [lerp(a.at[0], b.at[0], p), lerp(a.at[1], b.at[1], p)];
}

/** Seconds between leaving the floor and coming back to it. */
const hang = (leap: number) => 2 * Math.sqrt(2 * leap / gravity);

export function planStage(from: Scene, to: Scene, builds: ReadonlyMap<string, Build>, handover?: Handover): StagePlan {
  const a = to.action;
  const right = !!to.right;
  const attack = a ? attackOf(a) : to.attack;
  const hoop = toFloor(orient(rim, right), rimHeight);
  const ball = ballPath(from, to), clock = naturalClock(from, to), { seconds } = clock, script = drawnScript(from, to);
  // Long plays keep the same fine grain as short ones.
  const samples = script ? Math.max(168, Math.round(seconds * 28)) : 168;
  const until = (phase: BallPhase) => ball.filter(step => step.phase === phase).at(-1)?.offset;
  const live = !!a && a.kind !== 'substitution';
  const launch = script ? script.launch : clock.at(live ? a.kind === 'rebound' ? reboundCatch : releaseAt(from, to) : 1);
  const collect = script ? script.touches[0].from : clock.at(until('feed') ?? 0);
  const aimed = !!a && (shot(a) || a.kind === 'freeThrows');
  const landing = clock.at(until('shot') ?? until('swat') ?? until('strip') ?? until('board') ?? until('spill') ?? releaseAt(from, to));
  const finisher = aimed ? to.tokens.find(t => t.side === attack && t.id === shooter(a)) : undefined;
  const spot = finisher && toFloor(finisher.at);
  const reach = spot ? Math.hypot(spot[0] - hoop[0], spot[2] - hoop[2]) : 0;
  const finish = !aimed || a?.zone !== 'rim' ? undefined : a.finish?.endsWith('Dunk') ? 'dunk' : 'layup';
  const bothHands = finish === 'dunk' && a?.finish === 'standingDunk';
  // A lay-up does not hang in the air as long as a three. The flight never depends on whether the shot drops, or a quick
  // eye could call a miss before it reached the ring.
  const arrival = a?.kind === 'block' ? launch + .14 : finish === 'dunk' ? launch + .05
    : aimed ? Math.min(clock.at(.94), launch + clamp(.3 + reach * .125, .42, 1.22)) : script ? script.arrival : Math.max(landing, launch);
  // A shot is caught, or the dribble picked up, a moment before it goes. A pass crosses the floor as quickly as a real one.
  const last = script?.touches.at(-1), pass = last && script!.throws.find(row => row.to === last.id && Math.abs(row.until - last.from) < .06);
  const caught = last ? Math.max(last.from, launch - (aimed ? .66 : .2)) : Math.max(collect, launch - (finish ? .66 : a?.kind === 'freeThrows' ? 1 : .62));
  const passerId = script ? pass?.by : live && a.kind !== 'rebound' ? carrier(a) : undefined, targetId = last ? last.id : live && a.kind !== 'rebound' ? shooter(a) : undefined;

  const line = () => new Float32Array(samples + 1), tick = seconds / samples, share = (s: number) => s / seconds;
  const tracks = to.tokens.map((token: Token): Track => {
    const route = a ? playerPath(token, from, to) : undefined;
    const attacking = token.side === attack;
    const role: Role = !live ? 'other'
      : a.kind === 'rebound' ? token.id === a.playerId && token.side === a.side ? 'rebounder' : 'other'
      : (a.kind === 'steal' || a.kind === 'block') && !attacking && token.id === a.playerId ? 'stopper'
      : attacking && token.id === targetId ? 'shooter'
      : attacking && token.id === passerId ? 'passer'
      : !attacking && token.id === marker(a) ? 'guard' : 'other';
    const { stature, reach: fingertips, jump: spring } = builds.get(token.side + token.id) ?? averageBuild, palm = fingertips - .1;
    const leaps = role === 'rebounder' || (live && shot(a) && (role === 'shooter' || (!attacking && token.id === marker(a))));
    // A dunker goes exactly as high as it takes to put the ball over the ring.
    const leap = !leaps ? 0 : role === 'rebounder' ? clamp(spring * .8, .42, .72) : role !== 'shooter' ? clamp(.18 + spring * .33, .32, .55)
      : finish === 'layup' ? clamp(spring * .76, .42, .7) : finish === 'dunk' ? clamp(rimHeight + .16 - palm, .34, Math.max(.5, spring + .06)) : clamp(.2 + spring * .27, .32, .48);
    const apex = role === 'rebounder' || role === 'shooter' ? launch : launch + .14;
    const track: Track = {
      id: token.id, side: token.side, role, attacking, stature, palm, seed: playerSignature(token.id).cadence,
      x: line(), z: line(), heading: line(), speed: line(), travel: line(), lean: line(), tilt: line(), apex, leap,
      air: leap ? { up: apex - hang(leap) / 2, down: apex + hang(leap) / 2, single: false } : undefined,
      walk: undefined!, feet: undefined!,
    };
    for (let i = 0; i <= samples; i++) {
      const [x, , z] = toFloor(script ? scriptPoint(script, token.side + token.id, i * tick) : route ? routePoint(route, clock.of(i * tick)) : token.at);
      track.x[i] = x; track.z[i] = z;
      if (role === 'shooter' && finish && reach) {
        // The last steps carry the player to the ring and back to where the play leaves them.
        const near = Math.max(0, reach - (finish === 'dunk' ? .5 : .95)) / reach * window4(i * tick, launch - .72, launch - .02, launch + .3, Math.max(launch + .8, seconds - .1));
        track.x[i] += (hoop[0] - spot![0]) * near; track.z[i] += (hoop[2] - spot![2]) * near;
      }
    }
    return track;
  });
  const passer = tracks.find(track => track.role === 'passer');
  const target = tracks.find(track => track.role === 'shooter');
  // Nobody runs through the player finishing at the ring. They give up just enough floor to make room.
  if (target && finish && reach) {
    // Everybody steps off to the side they are already on, so no one is thrown from one side to the other as the finisher goes by.
    const ux = (hoop[0] - spot![0]) / reach, uz = (hoop[2] - spot![2]) / reach, off = (track: Track, i: number) => { const dx = track.x[i] - target.x[i], dz = track.z[i] - target.z[i]; return [dx * ux + dz * uz, dz * ux - dx * uz]; };
    const first = clamp(Math.floor((launch - .75) / tick), 1, samples - 1), wide = Math.max(1, Math.round(.26 / tick));
    for (const track of tracks) if (track !== target) {
      let near = first, least = Infinity;
      for (let i = first; i < samples && i * tick < launch + .5; i++) { const far = Math.hypot(...off(track, i)); if (far < least) { least = far; near = i; } }
      if (least >= .66) continue;
      const side = off(track, near)[1] < 0 ? -1 : 1, need = line();
      for (let i = first; i < samples; i++) {
        const [along, across] = off(track, i);
        need[i] = Math.max(0, Math.sqrt(Math.max(0, .66 ** 2 - along ** 2)) - across * side) * window4(i * tick, launch - .75, launch - .3, launch + .6, Math.max(launch + .8, seconds - .1));
      }
      // They see it coming: the step starts early and takes half a second.
      const most = need.map((_, i) => { let top = 0; for (let k = Math.max(0, i - wide); k <= Math.min(samples, i + wide); k++) top = Math.max(top, need[k]); return top; });
      for (let i = Math.max(1, first - wide); i < samples; i++) {
        let sum = 0;
        for (let k = i - wide; k <= i + wide; k++) sum += most[clamp(k, 0, samples)];
        const push = sum / (wide * 2 + 1) * side * ease((samples - i) * tick, 0, .7);
        track.x[i] -= uz * push; track.z[i] += ux * push;
      }
    }
  }
  const thrown = passer && target ? Math.hypot(at(passer.x, share(caught)) - at(target.x, share(caught)), at(passer.z, share(caught)) - at(target.z, share(caught))) / 11 + .12 : 0;
  const feed = pass ? pass.from : last ? caught : Math.max(Math.min(collect + .1, caught), caught - thrown);
  const holders = new Map(tracks.filter(track => track.attacking).map(track => [track.id, track]));
  // Where the ball is on the floor, for everybody's eyes.
  const eyes = Array.from({ length: samples + 1 }, (_, i) => toFloor(flatBall(ball, to.ball, clock.of(i * tick))));
  const before = handover && new Map(handover.actors.map(actor => [actor.side + actor.id, actor]));
  for (const track of tracks) {
    const prior = before?.get(track.side + track.id);
    const vx = line(), vz = line();
    for (let i = 0; i <= samples; i++) {
      const lo = Math.max(0, i - 1), hi = Math.min(samples, i + 1);
      vx[i] = (track.x[hi] - track.x[lo]) / ((hi - lo) * tick); vz[i] = (track.z[hi] - track.z[lo]) / ((hi - lo) * tick);
    }
    const span = Math.max(1, Math.round(.06 / tick));
    soften(vx, span); soften(vz, span);
    let heading = prior?.heading, spin = 0;
    for (let i = 0; i <= samples; i++) {
      const s = i * tick, speed = Math.hypot(vx[i], vz[i]);
      // Where the eyes and chest want to be: the ball, the man, or the basket once a shot is on its way.
      const loose = eyes[i];
      let focus: Vec = !live || s < launch ? loose : aimed ? hoop : loose;
      if (track.role === 'shooter') focus = s < feed && passer ? loose : hoop;
      else if (track.role === 'passer') focus = target && s > feed - .35 && s < launch ? [target.x[i], 0, target.z[i]] : s < launch ? hoop : focus;
      else if (track.role === 'guard' && target && s < launch) focus = [target.x[i], 0, target.z[i]];
      else if (!live) focus = [0, 0, track.z[i] * .4];
      if (script && track.attacking && s < launch) focus = watching(script, holders, track, s, loose, hoop) ?? loose;
      const fx = focus[0] - track.x[i], fz = focus[2] - track.z[i], far = Math.hypot(fx, fz) || 1;
      // A defender slides and keeps watching. Everyone turns their hips to run once the distance demands it.
      const run = track.role === 'shooter' && finish && s > launch - .56 ? 0 : track.attacking ? ease(speed, 1.6, 3.2) : ease(speed, 2.6, 4.2);
      let wx = fx / far * (1 - run) + (speed ? vx[i] / speed : 0) * run, wz = fz / far * (1 - run) + (speed ? vz[i] / speed : 0) * run;
      if (Math.hypot(wx, wz) < .05) { wx = fx; wz = fz; }
      const wanted = Math.atan2(wx, wz);
      if (heading === undefined) heading = wanted;
      // Shoulders take a moment to start turning and a moment to stop.
      else for (let k = 0; k < 4; k++) {
        spin = clamp(spin + (wrap(wanted - heading) * 90 - spin * 17) * tick / 4, -8, 8);
        heading += spin * tick / 4;
      }
      track.heading[i] = heading;
      track.speed[i] = speed;
      track.travel[i] = speed > .15 ? wrap(Math.atan2(vx[i], vz[i]) - heading) : i ? track.travel[i - 1] : 0;
      const lo = Math.max(0, i - 2), hi = Math.min(samples, i + 2), ax = (vx[hi] - vx[lo]) / ((hi - lo) * tick), az = (vz[hi] - vz[lo]) / ((hi - lo) * tick);
      const pace = vx[i] * Math.sin(heading) + vz[i] * Math.cos(heading);
      track.lean[i] = clamp(pace * .024 + (ax * Math.sin(heading) + az * Math.cos(heading)) * .032, -.14, .34);
      track.tilt[i] = clamp((ax * Math.cos(heading) - az * Math.sin(heading)) * .03, -.2, .2);
    }
    soften(track.lean, span * 2); soften(track.tilt, span * 2);
    // Off one foot into a lay-up or off a run, off both from standing.
    if (track.air) track.air.single = track.role === 'shooter' ? !!finish && !bothHands : at(track.speed, share(track.air.up)) > 2.2;
    const { stature } = track, guarding = live && !track.attacking && a.kind !== 'freeThrows';
    track.walk = {
      seconds, stature, leap: track.air, start: prior?.feet, first: track.seed > .5 ? 1 : 0,
      at: s => { const p = share(s); return { x: at(track.x, p), z: at(track.z, p), heading: angleAt(track.heading, p), speed: at(track.speed, p), travel: angleAt(track.travel, p) }; },
      wide: s => { const speed = at(track.speed, share(s)); return (.115 - .06 * ease(speed, 1, 5) + (guarding ? .13 : .035) * (1 - ease(speed, 2.6, 5))) * stature / 2; },
    };
    track.feet = planFeet(track.walk);
  }
  const scored = !!a && (a.kind === 'make' || (a.kind === 'freeThrows' && !!a.points));
  const when = { collect, feed, caught, launch, arrival, settled: clock.at(until('secure') ?? 0) || arrival };
  return {
    tracks, script, holders, ball, scene: to, hoop, kind: a?.kind, scored, reach, floorBall: toFloor(to.ball), clock, when, before,
    missed: !!a && (a.kind === 'miss' || (a.kind === 'freeThrows' && !a.points)),
    cues: Object.fromEntries(Object.entries(when).map(([cue, s]) => [cue, clock.of(s)])) as Cues,
    start: handover?.ball ?? toFloor(from.ball, a?.kind === 'rebound' ? 2.1 : .95),
    celebrates: a?.kind === 'make' && (a.points === 3 || !!finish), finish, bothHands,
    bounces: Math.max(1, Math.round((feed - collect) * 1.75)),
  };
}

/** Whoever has the ball looks at the ring until there is somebody to throw it to. A screener squares up to the player being
 * freed. Everybody else keeps an eye on the ball. */
function watching(script: Script, holders: ReadonlyMap<string, Track>, track: Track, s: number, ball: Vec, hoop: Vec): Vec | undefined {
  const spot = (id: string): Vec | undefined => { const other = holders.get(id); return other && [at(other.x, s / script.seconds), 0, at(other.z, s / script.seconds)]; };
  const pass = script.throws.find(row => row.by === track.id && s > row.from - .35 && s < row.until);
  if (pass) return spot(pass.to);
  if (script.touches.some(touch => touch.id === track.id && s >= touch.from + .25 && s < touch.to)) return hoop;
  const screen = script.screens.find(row => row.id === track.id && s > row.from - .4 && s < row.until);
  return screen ? spot(screen.user) ?? ball : ball;
}

const forward = (heading: number): [number, number] => [Math.sin(heading), Math.cos(heading)];
/** A point beside a player: metres ahead, metres to the player's right, and height above the floor. `s` is always in natural seconds. */
function beside(track: Track, s: number, ahead: number, across: number, height: number): Vec {
  const { x, z, heading } = track.walk.at(s), [fx, fz] = forward(heading);
  return [x + fx * ahead - fz * across, height, z + fz * ahead + fx * across];
}
function liftOf({ air, apex, leap }: Track, s: number) {
  return air && s > air.up && s < air.down ? Math.max(0, leap - gravity / 2 * (s - apex) ** 2) : 0;
}
const chest = (track: Track, s: number, ahead = .3): Vec => beside(track, s, ahead, 0, track.stature * .66 + liftOf(track, s));
const overhead = (track: Track, s: number): Vec => beside(track, s, .2, .06, track.palm * .93 + liftOf(track, s));
/** The ball in the shooter's hands on the way up: over the head for a jump shot, off one hand for a lay-up, cocked back and over the ring for a dunk. */
function raised(plan: StagePlan, track: Track, s: number): Vec {
  const { when, finish, hoop } = plan;
  if (finish === 'layup') return beside(track, s, .34, .12, track.palm * .955 + liftOf(track, s));
  if (finish !== 'dunk') return overhead(track, s);
  const cocked = beside(track, s, -.02, plan.bothHands ? 0 : .2, track.palm * .96 + liftOf(track, s));
  const [x, z] = hoopSide(plan, track, .06);
  return mixVec(cocked, [x, hoop[1] + .2, z], ease(s, when.launch - .17, when.launch));
}
/** The point on the shooter's side of the ring, this far from its middle. */
function hoopSide(plan: StagePlan, track: Track, out: number): [number, number] {
  const { x, z } = track.walk.at(plan.when.launch), dx = x - plan.hoop[0], dz = z - plan.hoop[2], far = Math.hypot(dx, dz) || 1;
  return [plan.hoop[0] + dx / far * out, plan.hoop[2] + dz / far * out];
}
const hip = (track: Track, s: number): Vec => beside(track, s, .34, .34, track.stature * .47);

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

/** A blocked shot that somebody else picks up, or the blocker a moment later, is knocked loose. */
const batted = (plan: StagePlan) => plan.kind === 'block' && !!plan.scene.board;
/** Who has the ball in their hands at the end of the play. */
const keeper = (plan: StagePlan) => plan.kind === 'rebound' ? 'rebounder' : plan.kind === 'steal' || (plan.kind === 'block' && !batted(plan)) ? 'stopper'
  : plan.kind === 'foul' ? 'shooter' : undefined;

type Ball = { at: Vec; held?: Track; dribble?: number; /** Since when, in seconds. */ since?: number };

/** The ball through a recorded play, up to the moment it is gathered for the shot: picked up, dribbled, held and passed. */
function playedBall(plan: StagePlan, script: Script, s: number): Ball {
  const { touches, throws } = script, n = touches.findIndex(touch => s < touch.to), touch = touches[n < 0 ? touches.length - 1 : n], track = plan.holders.get(touch.id)!;
  const catchOf = (row: Script['touches'][number]) => throws.find(({ to, until }) => to === row.id && Math.abs(until - row.from) < .06);
  const thrown = catchOf(touch);
  if (s < touch.from) {
    if (thrown) {
      const by = plan.holders.get(thrown.by)!, p = clamp((s - thrown.from) / (thrown.until - thrown.from), 0, 1), time = thrown.until - thrown.from;
      const at = mixVec(chest(by, thrown.from, .5), chest(track, thrown.until, .38), p), arc = gravity / 2 * time * time * p * (1 - p);
      // A bounce pass meets the floor two thirds of the way there.
      if (thrown.style === 'bounce') at[1] = lerp(at[1], ballRadius, p < .64 ? (p / .64) ** 1.4 : ((1 - p) / .36) ** 1.4);
      else at[1] += arc;
      return { at };
    }
    // Left on the floor, or in the net, until somebody bends down for it.
    const goal = chest(track, touch.from, .38), lift = Math.min(touch.from, reaching(Math.hypot(goal[0] - plan.start[0], goal[2] - plan.start[2]) / metre)), p = clamp((s - touch.from + lift) / (lift || 1), 0, 1), rest: Vec = [plan.start[0], Math.min(plan.start[1], bounce(plan.start[1], 0, s)), plan.start[2]];
    const at = mixVec(rest, chest(track, s, .38), ease(p));
    return { at };
  }
  const next = touches[n + 1], ahead = lerp(thrown || !n ? .38 : .28, .28, ease(s, touch.from, touch.from + .4)), out = next ? ease(s, touch.to - .3, touch.to - .04) : 0;
  const held = chest(track, s, lerp(ahead, .5, out)), [a, b] = touch.bounce ?? [Infinity, Infinity];
  if (s <= a || s >= b) return { at: held, held: track, since: touch.from };
  const beats = Math.max(1, Math.round((b - a) * 1.75)), beat = (s - a) / (b - a) * beats % 1, drop = beat < .46 ? (beat / .46) ** 1.7 : ((1 - beat) / .54) ** 1.7;
  const at = hip(track, s), w = window4(s, a, a + .2, b - .2, b);
  at[1] = lerp(at[1], ballRadius, clamp(drop, 0, 1));
  return { at: mixVec(held, at, w), held: track, dribble: w, since: touch.from };
}
function ballAt(plan: StagePlan, s: number, after: number): Ball {
  const { when, tracks, hoop, kind, floorBall, clock } = plan;
  const by = (role: Role) => tracks.find(track => track.role === role);
  if (!plan.ball.length) {
    // Before the tip and through a substitution the ball rests where it was left.
    const y = kind ? Math.min(plan.start[1], bounce(plan.start[1], 0, s + after)) : 1.45;
    return { at: [floorBall[0], y, floorBall[2]] };
  }
  if (plan.script && s < when.caught) return playedBall(plan, plan.script, s);
  const receiver = by('shooter'), handler = plan.script ? by('shooter') : by('passer') ?? by('shooter'), held = by(keeper(plan) ?? 'other');
  if (kind === 'rebound') {
    const board = by('rebounder');
    if (!board) return { at: floorBall };
    if (s < when.launch) {
      const p = s / when.launch, catchAt = overhead(board, when.launch), y = lerp(plan.start[1], catchAt[1], p) + 4 * Math.min(1.3, gravity * when.launch ** 2 / 8) * p * (1 - p);
      return { at: [lerp(plan.start[0], catchAt[0], p), y, lerp(plan.start[2], catchAt[2], p)] };
    }
    return { at: mixVec(overhead(board, s), chest(board, s, .24), ease(s, when.launch + .1, when.launch + .5)), held: board, since: when.launch };
  }
  if (handler && s < when.collect) {
    const p = s / when.collect;
    const at = mixVec(plan.start, hip(handler, s), p);
    at[1] += Math.min(1.1, gravity * when.collect ** 2 / 2) * p * (1 - p);
    return { at };
  }
  if (handler && s < when.feed) {
    const at = hip(handler, s);
    // Pushed down, off the floor, and back up into the hand.
    const beat = (s - when.collect) / (when.feed - when.collect) * plan.bounces % 1;
    const drop = beat < .46 ? (beat / .46) ** 1.7 : ((1 - beat) / .54) ** 1.7;
    at[1] = lerp(at[1], ballRadius, clamp(drop, 0, 1));
    // The dribble is picked up with both hands before a pass or a shot.
    const gather = ease(s, when.feed - Math.min(.2, (when.feed - when.collect) / plan.bounces * .4), when.feed);
    return { at: mixVec(at, chest(handler, s, handler === receiver ? .28 : .5), gather), held: handler, dribble: 1 - gather, since: when.collect };
  }
  if (handler && receiver && handler !== receiver && s < when.caught) {
    const p = (s - when.feed) / (when.caught - when.feed);
    const at = mixVec(chest(handler, when.feed, .5), chest(receiver, when.caught, .38), p);
    at[1] += gravity / 2 * (when.caught - when.feed) ** 2 * p * (1 - p);
    return { at };
  }
  if (receiver && s < when.launch) {
    const shooting = plan.reach > 0;
    const p = clamp((s - when.caught) / (when.launch - when.caught || 1), 0, 1);
    const from = chest(receiver, s, handler === receiver ? .28 : lerp(.38, .28, p));
    // The ball dips with the knees before it goes up.
    if (shooting && !plan.finish) from[1] -= .16 * Math.sin(Math.PI * clamp(p / .55, 0, 1));
    return { at: shooting ? mixVec(from, raised(plan, receiver, s), ease(p, .34, .96)) : from, held: receiver, since: handler === receiver ? when.collect : when.caught };
  }
  const release = receiver ? raised(plan, receiver, when.launch) : plan.start;
  if (kind === 'make' || kind === 'miss' || kind === 'freeThrows') {
    const iron: Vec = [...hoop];
    if (plan.missed) {
      // Off the iron on the side the rebound comes down.
      const dx = floorBall[0] - hoop[0], dz = floorBall[2] - hoop[2], far = Math.hypot(dx, dz) || 1;
      iron[0] += dx / far * .2; iron[2] += dz / far * .2;
    }
    iron[1] += plan.missed ? .13 : .06;
    if (s < when.arrival) {
      const flight = when.arrival - when.launch, p = (s - when.launch) / flight;
      const at = mixVec(release, iron, p);
      if (plan.finish !== 'dunk') at[1] += Math.max(.32, gravity / 2 * flight * flight) * p * (1 - p);
      return { at };
    }
    const gone = s - when.arrival + after;
    if (plan.missed) {
      const p = clamp((s - when.arrival) / (clock.seconds - when.arrival || 1), 0, 1) * .6 + clamp(after, 0, 1.6) * .4;
      return { at: [lerp(iron[0], floorBall[0], p), bounce(iron[1], 3.4, gone), lerp(iron[2], floorBall[2], p)] };
    }
    // The net takes the pace off the ball before it drops.
    const through = Math.min(gone, .16), free = Math.max(0, gone - .16), inward = -Math.sign(hoop[0]);
    const y = free ? bounce(hoop[1] - .42, -1.6, free) : hoop[1] + .06 - .48 * (through / .16);
    return { at: [hoop[0] + inward * Math.min(free, 1.7) * .34, y, hoop[2] + Math.min(free, 1.7) * .16] };
  }
  const blocker = batted(plan) ? by('stopper') : undefined;
  if (blocker) {
    const p = clamp((s - when.launch) / (when.arrival - when.launch), 0, 1), met = overhead(blocker, when.arrival);
    if (p < 1) return { at: mixVec(release, met, p) };
    const q = clamp((s - when.arrival) / (clock.seconds - when.arrival || 1), 0, 1) * .75 + clamp(after, 0, 1.2) * .25 / 1.2;
    return { at: [lerp(met[0], floorBall[0], q), bounce(met[1], 1.2, s - when.arrival + after), lerp(met[2], floorBall[2], q)] };
  }
  if (kind === 'block' && held) {
    const p = clamp((s - when.launch) / (when.arrival - when.launch), 0, 1);
    if (p < 1) return { at: mixVec(release, overhead(held, s), p) };
    return { at: mixVec(overhead(held, s), chest(held, s, .24), ease(s, when.arrival + .1, when.arrival + .55)), held, since: when.arrival };
  }
  if (kind === 'turnover') {
    const from = receiver ? chest(receiver, when.launch, .28) : plan.start;
    const p = clamp((s - when.launch) / (clock.at(.95) - when.launch), 0, 1);
    return { at: [lerp(from[0], floorBall[0], p), bounce(from[1], .6, s - when.launch + after), lerp(from[2], floorBall[2], p)] };
  }
  if (held) {
    const from = receiver ? chest(receiver, when.launch, .28) : plan.start;
    const p = clamp((s - when.launch) / (when.arrival - when.launch || 1), 0, 1);
    return { at: mixVec(kind === 'foul' ? chest(held, s, .28) : from, chest(held, s, kind === 'foul' ? .28 : .24), ease(p)), held: p >= 1 || kind === 'foul' ? held : undefined, since: kind === 'foul' ? 0 : when.arrival };
  }
  return { at: floorBall };
}

const offset = (p: Vec, heading: number, ahead: number, across: number, up: number): Vec => {
  const [fx, fz] = forward(heading);
  return [p[0] + fx * ahead - fz * across, p[1] + up, p[2] + fz * ahead + fx * across];
};

/** Hands without the ball in a recorded play: up for a catch, following a pass, bending for a loose ball, crossed on a screen. */
function playingHands(script: Script, track: Track, s: number, ball: Ball): Reach | undefined {
  if (!track.attacking) return;
  const { heading } = track.walk.at(s), both = (point: Vec, weight: number): Reach => ({ left: offset(point, heading, -.02, -.12, -.02), right: offset(point, heading, -.02, .12, -.02), weight });
  const coming = script.throws.find(row => row.to === track.id && s > row.from - .28 && s < row.until), gone = script.throws.find(row => row.by === track.id && s >= row.from && s < row.from + .5);
  if (coming) return both(chest(track, s, .42), ease(s, coming.from - .28, coming.from + .06));
  if (gone) return both(chest(track, s, .62), 1 - ease(s, gone.from + .16, gone.from + .5));
  const [first] = script.touches;
  if (first.id === track.id && s < first.from) return both(ball.at, ease(s, first.from - .5, first.from - .1));
  const screen = script.screens.find(row => row.id === track.id && s > row.from - .3 && s < row.until + .3);
  if (screen) return { right: beside(track, s, .2, -.06, track.stature * .6), left: beside(track, s, .2, .06, track.stature * .57), weight: window4(s, screen.from - .3, screen.from, screen.until, screen.until + .3) };
}

function handsOf(plan: StagePlan, track: Track, s: number, after: number, ball: Ball, lift: number): Reach {
  const { when, kind } = plan;
  const now = track.walk.at(s), { heading } = now, tall = track.stature;
  const local = (ahead: number, across: number, height: number): Vec => beside(track, s, ahead, across, height * tall + lift);
  /** The same, for a raised hand: the height is a share of how high this player's palm goes. */
  const high = (ahead: number, across: number, height: number): Vec => beside(track, s, ahead, across, height * track.palm + lift);
  const both = (point: Vec, weight = 1): Reach => ({ left: offset(point, heading, -.02, -.12, -.02), right: offset(point, heading, -.02, .12, -.02), weight });
  if (ball.held === track) {
    if (ball.dribble) {
      const { right, left } = both(ball.at), w = ball.dribble;
      return { right: mixVec(right!, offset(ball.at, heading, -.02, .02, Math.max(.13, tall * .42 - ball.at[1])), w), left: mixVec(left!, local(.3, -.3, .56), w), weight: 1 };
    }
    // A finish at the rim leaves both hands on the ball only until the last step.
    const single = track.role === 'shooter' && plan.finish && !plan.bothHands ? ease(s, when.launch - .3, when.launch - .13) : 0;
    if (single) return { right: offset(ball.at, heading, -.03, .02, plan.finish === 'dunk' ? .02 : -.11), left: mixVec(offset(ball.at, heading, -.02, -.12, -.02), local(.3, -.36, .86), single), weight: 1 };
    return both(ball.at);
  }
  const played = plan.script && s < when.launch ? playingHands(plan.script, track, s, ball) : undefined;
  if (played) return played;
  if (!plan.script && s < when.collect && track === (plan.tracks.find(row => row.role === 'passer') ?? plan.tracks.find(row => row.role === 'shooter'))) {
    return { right: offset(ball.at, heading, -.02, .02, .13), left: local(.3, -.3, .56), weight: ease(s, Math.max(0, when.collect - .6), when.collect - .1) };
  }
  if (track.role === 'shooter' && plan.reach > 0 && s >= when.launch) {
    // Hold the follow-through, then let the arms fall; a star turn waits until the play is over.
    const hold = 1 - ease(s, when.launch + .62, when.launch + 1.05);
    if (hold > 0 && plan.finish === 'dunk') {
      // The hands come down with the ball, on to the ring and off it.
      const [x, z] = hoopSide(plan, track, .24), ring: Vec = [x, plan.hoop[1] + .03, z], w = 1 - ease(s, when.launch + .14, when.launch + .42);
      if (w > 0) return plan.bothHands ? both(ring, w) : { right: ring, left: local(.3, -.36, .8), weight: w };
    } else if (hold > 0) return { right: high(.3, .1, .965), left: plan.finish ? local(.3, -.36, .8) : local(.24, -.16, 1.02), weight: hold };
  }
  if (track.role === 'shooter' && !plan.reach && s >= when.launch && s < when.launch + .4) {
    // Hands left empty by a steal or a fumble grasp for a moment before they drop.
    return both(chest(track, s, .28), 1 - ease(s, when.launch + .1, when.launch + .4));
  }
  if (!plan.script && track.role === 'shooter' && s > when.feed - .22 && s < when.caught) return both(chest(track, s, .42), ease(s, when.feed - .22, when.feed + .06));
  if (track.role === 'passer' && s >= when.feed) {
    const w = 1 - ease(s, when.feed + .16, when.feed + .5);
    if (w > 0) return both(chest(track, s, .62), w);
  }
  if (track.role === 'rebounder' && s < when.launch) return both(mixVec(high(.18, 0, .985), ball.at, ease(s, when.launch - .18, when.launch)), ease(s, when.launch - .5, when.launch - .12));
  if ((track.role === 'guard' || (track.role === 'stopper' && kind === 'block')) && plan.reach > 0) {
    const up = window4(s, when.launch - .32, when.launch + .02, when.launch + .38, when.launch + .75);
    if (up > .02) return { right: kind === 'block' && s > when.launch - .06 && (!batted(plan) || s < when.arrival + .05) ? ball.at : high(.34, .1, 1.02), left: local(.25, -.42, .8), weight: up };
  }
  if (track.role === 'stopper' && kind === 'steal') {
    const w = window4(s, when.launch - .4, when.launch, plan.clock.seconds, plan.clock.seconds + .3);
    if (w > .02) return { right: ball.at, left: local(.35, -.35, .58), weight: w };
  }
  if (after > 0 && plan.celebrates && track.role === 'shooter') {
    const { gesture, mirror } = playerSignature(track.id);
    const w = window4(after, .05, .35, 1.7, 2.2), hand = mirror ? -1 : 1;
    const pose: Record<typeof gesture, [Vec, Vec]> = {
      salute: [local(.18, .14 * hand, .97), local(.1, -.34 * hand, .5)], pump: [local(.3, .24 * hand, .82), local(.1, -.3 * hand, .52)],
      point: [high(.4, .2 * hand, .985), local(.1, -.3 * hand, .5)], flex: [local(.12, .42, .98), local(.12, -.42, .98)],
      spread: [local(.1, .85, .86), local(.1, -.85, .86)], double: [high(.1, .3, 1.02), high(.1, -.3, 1.02)],
    };
    const [right, left] = pose[gesture];
    return hand > 0 ? { right, left, weight: w } : { right: left, left: right, weight: w };
  }
  const calm = 1 - ease(now.speed, 2.6, 4.4);
  const freeThrow = kind === 'freeThrows';
  if (!track.attacking && plan.scene.attack && kind && kind !== 'substitution' && calm > .02 && !(after > .5)) {
    // Active hands: one shading the ball, one in the lane. They drop once the shot is up.
    const sway = Math.sin(s * 3.4 + track.seed * 6) * .035, low = freeThrow ? .42 : .6, busy = kind === 'rebound' ? .55 : 1 - .6 * ease(s, when.launch + .3, when.launch + 1);
    const wide = freeThrow ? .3 : track.role === 'guard' ? .5 : .56;
    return { right: local(.36, wide, low + .06 + sway), left: local(.36, -wide, low - .03 - sway), weight: calm * busy * (freeThrow ? .5 : track.role === 'guard' ? .95 : .7) * (1 - ease(after, 0, .5)) };
  }
  if (track.attacking && kind && calm > .02 && s < when.launch && !freeThrow) {
    return { right: local(.34, .2, .6), left: local(.34, -.2, .6), weight: calm * .7 * (1 - ease(s, when.launch - .3, when.launch)) };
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
const around = [-.06, -.03, 0, .03, .06];

/** The whole picture at a moment: `t` runs 0 to 1 through the play, `after` counts real seconds once it is over. */
export function stageAt(plan: StagePlan, t: number, after = 0): Stage {
  const { when, clock } = plan, s = clock.at(clamp(t, 0, 1));
  const ball = ballAt(plan, s, after);
  const live = !!plan.kind && plan.kind !== 'substitution';
  const moments = around.map(shift => clamp(s + shift, 0, clock.seconds)).map(moment => ({ moment, ball: ballAt(plan, moment, after) }));
  /** How much of the last play's pose is still left. */
  const left = plan.before ? 1 - ease(s, 0, .28) : 0;
  const actors = plan.tracks.map((track): Actor => {
    const { x, z, heading, speed: pace, travel } = track.walk.at(s), { air, stature } = track;
    const lift = liftOf(track, s), speed = pace * (1 - ease(after, 0, .25)), prior = left ? plan.before!.get(track.side + track.id) : undefined;
    // Down before a jump, straight by the time the feet leave the floor, and soft knees on the way back.
    const dip = air ? (air.single ? .45 : .82) * window4(s, air.up - .4, air.up - .13, air.up - .11, air.up + .03) + .5 * window4(s, air.down - .02, air.down + .09, air.down + .12, air.down + .5) : 0;
    const set = plan.kind === 'freeThrows' && track.role === 'shooter' ? window4(s, when.launch - .75, when.launch - .32, when.launch - .28, when.launch) * .5 : 0;
    const dribbling = ball.held === track && ball.dribble ? .16 : 0;
    // In a recorded play a defender sits lower the nearer the ball comes.
    const low = plan.script ? .4 + .24 * (1 - ease(Math.hypot(ball.at[0] - x, ball.at[2] - z), 1.6, 4)) : track.role === 'guard' || track.role === 'stopper' ? .62 : .42;
    const stance = !live || plan.kind === 'freeThrows' ? .08 : track.attacking ? .16 + .1 * track.seed + dribbling : low + .12 * track.seed;
    const settled = live && !track.attacking ? 1 - .55 * ease(s, when.launch + .3, when.launch + 1.1) : 1;
    const crouch = clamp(Math.max(dip, set, stance * settled * (1 - ease(speed, 3.2, 5.6)) * (air ? 1 - window4(s, air.up - .16, air.up, air.down, air.down + .16) : 1) * (1 - ease(after, .1, .9) * .8)), 0, 1);
    const drive = track.role === 'shooter' && plan.finish ? (plan.bothHands ? .25 : 1) * window4(s, when.launch - .42, when.launch - .16, when.launch + .12, when.launch + .34) : 0;
    const p = s / clock.seconds, blend = (then: number | undefined, value: number) => then === undefined ? value : lerp(value, then, left);
    const held = ball.held === track, look = held ? mixVec(ball.at, plan.hoop, ease(s - (ball.since ?? 0) + (s >= clock.seconds ? 1 : 0), 0, .35)) : ball.at;
    const reach = flowing(moments.map(({ moment, ball: then }) => handsOf(plan, track, moment, after, then, liftOf(track, moment))));
    return {
      id: track.id, side: track.side, x, z, lift, heading, speed, travel,
      feet: { left: footAt(track.walk, track.feet[0], 0, s, lift, drive), right: footAt(track.walk, track.feet[1], 1, s, lift, drive) },
      crouch: blend(prior?.crouch, crouch), lean: blend(prior?.lean, at(track.lean, p)), tilt: blend(prior?.tilt, at(track.tilt, p)), stature,
      snap: track.role === 'shooter' && plan.reach && plan.finish !== 'dunk' ? window4(s, when.launch - .03, when.launch + .09, when.launch + .6, when.launch + .95) : 0,
      look: prior ? mixVec(look, prior.look, left) : look,
      reach: prior ? flowing([{ ...reach, weight: reach.weight * (1 - left) * 2 }, { ...prior.reach, weight: prior.reach.weight * left * 2 }]) : reach,
    };
  });
  const gone = live && (plan.scored || plan.missed) ? s - when.arrival + after : -1;
  return {
    actors, ball: ball.at, held: ball.held && ball.held.side + ball.held.id,
    spin: ball.held && !ball.dribble ? 0 : s * 9 + Math.min(after, 1.6) * 5,
    // The net snaps as the ball goes through and settles. A miss only rattles it.
    net: gone < 0 ? 0 : (plan.scored ? 1 : .25) * Math.exp(-gone * 3.2) * Math.cos(Math.max(0, gone - .08) * 17) * Math.min(1, gone / .08),
  };
}
