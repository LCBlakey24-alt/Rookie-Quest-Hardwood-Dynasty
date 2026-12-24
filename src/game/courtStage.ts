import { playerSignature } from './courtBroadcast';
import { naturalClock, type NaturalClock } from './courtClock';
import { footAt, planFeet, type Fall, type Feet, type Leap, type Walk } from './courtFeet';
import { coachAt, pauseLayout, atLine, attackOf, ballPath, carrier, lineLayout, marker, orient, playerPath, reboundCatch, releaseAt, rim, serveSpot, shooter, shot,
  type BallPhase, type Point, type Scene, type Side, type Token } from './courtMotion';
import { handleFor, moment, partyFor, shotFor, stopFor, techniques, type Hand, type Handle, type Party, type Shot, type StopStyle, type Technique } from './courtMoves';
import type { PassStyle } from './courtActions';
import { chanceOf, drawnScript, reaching, scriptPoint, type Deed, type Script } from './courtScript';
import { foulOn, heldUp, isPause, throwsMade } from './courtTape';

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
export type Build = { stature: number; reach: number; jump: number; /** The hand they shoot with. */ hand?: Hand };
export const averageBuild: Build = { stature: 1.99, reach: 2.53, jump: .72 };

type Role = 'shooter' | 'passer' | 'guard' | 'rebounder' | 'stopper' | 'other';
type Line = Float32Array;
type Track = {
  id: string; side: Side; role: Role; attacking: boolean; stature: number; palm: number; seed: number; hand: Hand;
  /** Everything a body does, at even steps through the play's natural seconds. */
  x: Line; z: Line; heading: Line; speed: Line; travel: Line; lean: Line; tilt: Line;
  /** The top of a jump and how high it goes; when both feet are off the floor is the time gravity gives it. */
  apex: number; leap: number; air?: Leap;
  /** A dunker who keeps hold of the ring: until when, and how high their feet are while the arms are straight. */
  hang?: { until: number; lift: number };
  /** What a recorded play has them doing, one thing after another, and for a defender the player they are on. */
  jobs?: readonly { what: Deed; from: number; until: number }[]; man?: string;
  walk: Walk; feet: [Fall[], Fall[]];
};
type Cues = { collect: number; feed: number; caught: number; launch: number; arrival: number; settled: number };
export type StagePlan = {
  /** The cues as points of the play from 0 to 1, and the same ones in natural seconds. */
  tracks: Track[]; cues: Cues; when: Cues; clock: NaturalClock; ball: ReturnType<typeof ballPath>; start: Vec; scene: Scene; hoop: Vec; floorBall: Vec;
  kind?: NonNullable<Scene['action']>['kind']; scored: boolean; missed: boolean; reach: number; celebrates: boolean;
  /** A shot at the rim is laid in or dunked, as the match recorded it. Everything else is a jump shot. */
  finish?: 'layup' | 'dunk'; bounces: number;
  /** How the shot is taken, and how a block or a steal is made. */
  shot?: Shot; stop?: StopStyle;
  before?: ReadonlyMap<string, Actor>;
  /** At a timeout: where each side's coach is, and when everybody has reached them. */
  coaches?: ReadonlyMap<Side, Vec>; gathered?: number;
  /** A play the match recorded in full: who had the ball when, every pass and every screen, in natural seconds. */
  script?: Script; holders: ReadonlyMap<string, Track>;
  /** The script's touches, and the hands each dribble is in. */
  touches: Script['touches']; handles: (Handle | undefined)[];
  /** A trip to the line: when each throw's turn starts, where the referee holds the ball between two of them, and the play
   * as it would be if each earlier throw were the last. */
  line?: { starts: number[]; serve: Vec; earlier: StagePlan[] };
};
export type Reach = { left?: Vec; right?: Vec; weight: number; /** Elbows tucked in (-1) or out wide (1). */ flare?: number; /** Fingers closed round something, 0 to 1. */ grip?: number };
export type Actor = {
  id: string; side: Side; x: number; z: number; lift: number; heading: number;
  /** Metres a second, and the direction of travel relative to the way the player faces. */
  speed: number; travel: number;
  feet: Feet;
  /** 0 standing tall to 1 in a deep defensive stance. */
  crouch: number;
  /** How far the body tips forward, and to its own left, as it speeds up, slows down and turns. */
  lean: number; tilt: number;
  /** How far the shoulders are turned to the player's own left of the hips, in radians. */
  twist: number;
  /** The hand they shoot with. */
  hand: Hand;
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
const flight = (leap: number) => 2 * Math.sqrt(2 * leap / gravity);
/** Metres higher than a plain dunk for the ones that need the time. */
const showing: Partial<Record<Shot['style'], number>> = { tomahawk: .05, cradle: .06, backwards: .06, windmill: .12 };
/** How far from the middle of the ring the body is when the ball goes, in metres. */
const short: Partial<Record<Shot['style'], number>> = { power: .8, fingerRoll: 1.2, scoop: 1.15, doubleClutch: 1.1 };
/** How far a jump shot moves away from the basket, in metres: a hop back first, or a drift while in the air. */
const drifts: Partial<Record<Shot['style'], number>> = { stepBack: .55, fadeaway: .34, turnaround: .2 };

export function planStage(from: Scene, to: Scene, builds: ReadonlyMap<string, Build>, handover?: Handover): StagePlan {
  const a = to.action;
  const right = !!to.right;
  const attack = a ? attackOf(a) : to.attack;
  const hoop = toFloor(orient(rim, right), rimHeight);
  const ball = ballPath(from, to), clock = naturalClock(from, to), { seconds } = clock, script = drawnScript(from, to);
  // Long plays keep the same fine grain as short ones.
  const samples = script ? Math.max(168, Math.round(seconds * 28)) : 168;
  const gathered = a?.kind === 'timeout' ? pauseLayout(from, to).walk : undefined;
  const until = (phase: BallPhase) => ball.filter(step => step.phase === phase).at(-1)?.offset;
  const live = !!a && !isPause(a);
  const launch = script ? script.launch : clock.at(live ? a.kind === 'rebound' ? reboundCatch : releaseAt(from, to) : 1);
  const collect = script ? script.touches[0].from : clock.at(until('feed') ?? 0);
  const aimed = !!a && (shot(a) || a.kind === 'freeThrows');
  const landing = clock.at(until('shot') ?? until('swat') ?? until('strip') ?? until('board') ?? until('spill') ?? releaseAt(from, to));
  const finisher = aimed ? to.tokens.find(t => t.side === attack && t.id === shooter(a)) : undefined;
  const spot = finisher && toFloor(finisher.at);
  const reach = spot ? Math.hypot(spot[0] - hoop[0], spot[2] - hoop[2]) : 0;
  const finish = !aimed || a?.zone !== 'rim' ? undefined : a.finish?.endsWith('Dunk') ? 'dunk' : 'layup';
  // The hoop's end of the floor turns left and right round, so sides are always the shooter's own.
  const ahead = Math.sign(hoop[0]) || 1, wide = spot ? (spot[2] - hoop[2]) * ahead : 0, body = finisher ? builds.get(finisher.side + finisher.id) ?? averageBuild : averageBuild;
  const shot3 = a && finisher && reach ? shotFor(a, finisher.id, { finish, hand: body.hand ?? 1, side: Math.abs(wide) < .35 ? 0 : wide > 0 ? 1 : -1, spare: body.reach - .1 + body.jump - rimHeight - .16 }) : undefined;
  const technique = shot3 && techniques[shot3.style];
  // A lay-up does not hang in the air as long as a three. The flight never depends on whether the shot drops, or a quick
  // eye could call a miss before it reached the ring.
  const arrival = a?.kind === 'block' ? launch + .14 : finish === 'dunk' ? launch + .05
    : aimed ? Math.min(a?.kind === 'freeThrows' ? seconds - .5 : clock.at(.94), launch + clamp(.3 + reach * .125, .42, 1.22)) : script ? script.arrival : Math.max(landing, launch);
  // A shot is caught, or the dribble picked up, a moment before it goes. A pass crosses the floor as quickly as a real one.
  // Nobody picks up a dribble that is about to be taken off them.
  const touches = (script?.touches ?? []).map((touch, i, all) => a?.kind === 'steal' && i === all.length - 1 && touch.bounce && launch - touch.bounce[1] < .3 ? { ...touch, bounce: [touch.bounce[0], launch + 1] as [number, number] } : touch);
  const last = touches.at(-1), pass = last && script!.throws.find(row => row.to === last.id && Math.abs(row.until - last.from) < .06);
  // At the line the ball is in the shooter's hands from the moment they get there, and every throw is the same routine.
  const turns = a?.kind === 'freeThrows' ? lineLayout(a.attempts).starts.map(start => clock.at(start)) : undefined;
  const caught = last ? Math.max(last.from, launch - (aimed ? .66 : last.bounce && last.bounce[1] > launch ? 0 : .2)) : turns ? Math.max(collect + .1, turns[0]) : Math.max(collect, launch - (finish ? .66 : .62));
  const passerId = script ? pass?.by : live && a.kind !== 'rebound' ? carrier(a) : undefined, targetId = last ? last.id : live && a.kind !== 'rebound' ? shooter(a) : undefined;

  const line = () => new Float32Array(samples + 1), tick = seconds / samples, share = (s: number) => s / seconds;
  // At a timeout each side turns to its coach, who is on the bench side of the ring.
  const coaches = a?.kind === 'timeout' ? new Map((['home', 'away'] as const).map(side => [side, toFloor(coachAt(side))] as const)) : undefined;
  const tracks = [...to.tokens, ...to.leaving ?? []].map((token: Token): Track => {
    const route = a ? playerPath(token, from, to) : undefined;
    const attacking = token.side === attack;
    const role: Role = !live ? 'other'
      : a.kind === 'rebound' ? token.id === a.playerId && token.side === a.side ? 'rebounder' : 'other'
      : (a.kind === 'steal' || a.kind === 'block') && !attacking && token.id === a.playerId ? 'stopper'
      : attacking && token.id === targetId ? 'shooter'
      : attacking && token.id === passerId ? 'passer'
      : !attacking && token.id === marker(a) ? 'guard' : 'other';
    const { stature, reach: fingertips, jump: spring, hand = 1 } = builds.get(token.side + token.id) ?? averageBuild, palm = fingertips - .1;
    const leaps = role === 'rebounder' || (live && shot(a) && (role === 'shooter' || (!attacking && token.id === marker(a))));
    // A dunker goes exactly as high as it takes to put the ball over the ring.
    const leap = !leaps ? 0 : role === 'rebounder' ? clamp(spring * .8, .42, .72) : role !== 'shooter' ? clamp(.18 + spring * .33, .32, .55)
      : finish === 'layup' ? clamp(spring * (technique?.feet === 2 ? .64 : .76), .42, .7)
      : finish === 'dunk' ? clamp(rimHeight + .3 + (shot3 ? showing[shot3.style] ?? 0 : 0) - palm, .42, Math.max(.54, spring + .1)) : clamp(.2 + spring * .27, .32, .48);
    const apex = role === 'rebounder' || role === 'shooter' ? launch : launch + .14;
    // Holding on, the arms go straight and the feet come down that far, but never as far as the floor.
    const until = role === 'shooter' && shot3?.hang && a?.kind !== 'block' ? Math.min(launch + shot3.hang, seconds - .55) : 0, hang = until > launch + .2 ? { until, lift: Math.max(.1, rimHeight - .03 - palm) } : undefined, guard = a?.play?.guards.indexOf(token.id) ?? -1;
    const track: Track = {
      id: token.id, side: token.side, role, attacking, stature, palm, seed: playerSignature(token.id).cadence, hand, hang,
      jobs: script?.deeds.get(token.side + token.id), man: attacking || guard < 0 ? undefined : a!.play!.five[guard],
      x: line(), z: line(), heading: line(), speed: line(), travel: line(), lean: line(), tilt: line(), apex, leap,
      air: leap ? { up: apex - flight(leap) / 2, down: hang ? hang.until + flight(hang.lift) / 2 : apex + flight(leap) / 2, single: false } : undefined,
      walk: undefined!, feet: undefined!,
    };
    for (let i = 0; i <= samples; i++) {
      const [x, , z] = toFloor(script ? scriptPoint(script, token.side + token.id, i * tick) : route ? routePoint(route, clock.of(i * tick)) : token.at);
      track.x[i] = x; track.z[i] = z;
    }
    return track;
  });
  const passer = tracks.find(track => track.role === 'passer');
  const target = tracks.find(track => track.role === 'shooter');
  if (target && shot3 && spot) {
    const ux = (hoop[0] - spot[0]) / reach, uz = (hoop[2] - spot[2]) / reach, { style, hand } = shot3;
    if (finish) {
      // The last steps carry the player to the ring and back to where the play leaves them. A reverse goes under it and out the other side.
      const gap = Math.max(0, reach - (finish === 'dunk' ? .36 : short[style] ?? .95)), goal = style === 'reverse' ? [hoop[0] - ahead * .42 - spot[0], hoop[2] - Math.sign(wide * ahead) * .72 - spot[2]] : [ux * gap, uz * gap];
      const rest = Math.min(target.hang?.until ?? launch + .42, seconds - .5), home = Math.max(rest + .45, seconds - .1);
      for (let i = 0; i <= samples; i++) {
        const s = i * tick, w = window4(s, launch - .72, launch - .02, rest, home);
        const weave = style === 'euroStep' ? hand * (.32 * window4(s, launch - .76, launch - .48, launch - .46, launch - .2) - .24 * window4(s, launch - .44, launch - .2, launch - .16, launch + .06)) : 0;
        target.x[i] += goal[0] * w - uz * weave; target.z[i] += goal[1] * w + ux * weave;
      }
    } else if (drifts[style] && launch > 1.35) {
      // They start that much nearer and land on the recorded spot. A defender in the way is given time to get out of it.
      const guard = tracks.find(track => track.role === 'guard' || track.role === 'stopper'), wish = drifts[style]!, first = Math.max(0, launch - .7);
      const room = guard ? (at(guard.x, share(first)) - at(target.x, share(first))) * ux + (at(guard.z, share(first)) - at(target.z, share(first))) * uz : 9, back = style === 'stepBack' ? clamp(room > 0 ? wish + .8 - room : 0, 0, .5) : 0;
      const drift = room > 0 ? clamp(room + back - .8, 0, wish) : wish, soon = Math.max(0, launch - 1.3);
      for (let i = 0; i <= samples; i++) {
        const s = i * tick, step = style === 'stepBack' ? window4(s, soon, launch - .72, launch - .66, launch - .34) : window4(s, soon, launch - .5, launch - .3, launch + .34);
        target.x[i] += ux * drift * step; target.z[i] += uz * drift * step;
        if (guard && back) { const give = back * window4(s, soon, launch - .72, launch - .5, launch + .1); guard.x[i] += ux * give; guard.z[i] += uz * give; }
      }
    }
  }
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
  const off = new Set(to.leaving?.map(token => token.side + token.id));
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
      else if (!live) focus = coaches && !off.has(track.side + track.id) ? coaches.get(track.side)! : [0, 0, track.z[i] * .4];
      if (script && track.attacking && s < launch) focus = watching(script, holders, track, s, loose, hoop) ?? loose;
      if (script && !track.attacking && track.role !== 'stopper') focus = minding(track, doing(track, s).what, focus, s < launch + .3 ? holders.get(track.man ?? '') : undefined, i, hoop);
      const own = track === target && shot3 ? squared(shot3, track, i, s - launch, s >= (last?.from ?? 0), hoop, spot!) : undefined;
      if (own) focus = own;
      const fx = focus[0] - track.x[i], fz = focus[2] - track.z[i], far = Math.hypot(fx, fz) || 1;
      // A defender slides and keeps watching. Everyone turns their hips to run once the distance demands it.
      const run = track.role === 'shooter' && (own || (finish && s > launch - .56)) ? 0 : track.attacking ? ease(speed, 1.6, 3.2) : ease(speed, 2.6, 4.2);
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
    if (track.air) track.air.single = track.role === 'shooter' ? technique?.feet === 1 : at(track.speed, share(track.air.up)) > 2.2;
    if (track.air && track.role === 'shooter' && shot3?.hand === -1) track.air.foot = 1;
    const { stature } = track, guarding = live && !track.attacking && a.kind !== 'freeThrows' ? .13 : .035;
    track.walk = {
      seconds, stature, leap: track.air, start: prior?.feet, first: track.seed > .5 ? 1 : 0,
      at: s => { const p = share(s); return { x: at(track.x, p), z: at(track.z, p), heading: angleAt(track.heading, p), speed: at(track.speed, p), travel: angleAt(track.travel, p) }; },
      wide: s => { const speed = at(track.speed, share(s)); return (.115 - .06 * ease(speed, 1, 5) + (track.jobs ? stances[doing(track, s).what].wide : guarding) * (1 - ease(speed, 2.6, 5))) * stature / 2; },
    };
    track.feet = planFeet(track.walk);
  }
  const handles = touches.map(({ id, bounce }, n) => {
    const track = holders.get(id);
    if (!bounce || !track) return;
    const [from, until] = bounce, beats = beatsOf(bounce), end = Math.min(until, seconds);
    return handleFor(a, id, track.hand, Array.from({ length: beats }, (_, beat) => {
      const s = lerp(from, end, beat / beats), lo = share(Math.max(0, s - .1)), hi = share(Math.min(seconds, s + .3)), x = at(track.x, lo), z = at(track.z, lo), far = Math.hypot(hoop[0] - x, hoop[2] - z) || 1;
      return ((at(track.z, hi) - z) * (hoop[0] - x) - (at(track.x, hi) - x) * (hoop[2] - z)) / far / ((hi - lo) * seconds);
    }), n);
  });
  const stopper = tracks.find(track => track.role === 'stopper'), stop = a && stopper && stopFor(a, { kept: !to.board, dribbled: !!last?.bounce && last.bounce[1] > launch,
    gap: target ? Math.hypot(at(target.x, share(launch)) - at(stopper.x, share(launch)), at(target.z, share(launch)) - at(stopper.z, share(launch))) : 0 });
  // At the line the last throw is the one the play ends on.
  const throws = a?.kind === 'freeThrows' ? throwsMade(a) : undefined, good = throws?.at(-1) ?? !!a?.points;
  const scored = !!a && (a.kind === 'make' || (a.kind === 'freeThrows' && good));
  const when = { collect, feed, caught, launch, arrival, settled: clock.at(until('secure') ?? 0) || arrival };
  const plan: StagePlan = {
    tracks, script, holders, ball, scene: to, hoop, kind: a && heldUp(a) ? 'foul' : a?.kind, scored, reach, floorBall: toFloor(to.ball), clock, when, before, coaches, gathered,
    missed: !!a && (a.kind === 'miss' || (a.kind === 'freeThrows' && !good)),
    cues: Object.fromEntries(Object.entries(when).map(([cue, s]) => [cue, clock.of(s)])) as Cues,
    start: handover?.ball ?? toFloor(from.ball, a?.kind === 'rebound' ? 2.1 : .95),
    celebrates: a?.kind === 'make' && (a.points === 3 || !!finish), finish, shot: shot3, stop, touches, handles,
    bounces: Math.max(1, Math.round((feed - collect) * 1.75)),
  };
  if (turns && throws) {
    plan.line = { starts: turns, serve: toFloor(serveSpot(!!to.right), 1.22), earlier: [] };
    plan.line.earlier = throws.slice(0, -1).map(went => ({ ...plan, line: { ...plan.line!, starts: turns.slice(-1) }, scored: went, missed: !went }));
  }
  return plan;
}

/** An earlier throw of a trip to the line is the last one over again with its own ending: the same routine, the same shot,
 * and then the referee has the ball (`took` to `gave`, in seconds of the turn `u`) and bounces it back. `s` is the moment
 * of the last throw's turn that the shooter is at. */
function earlier(plan: StagePlan, s: number) {
  const { line, when, clock } = plan;
  if (!line || line.starts.length < 2 || s < line.starts[0] || s >= line.starts.at(-1)!) return;
  const last = line.starts.at(-1)!, k = Math.min(line.starts.length - 2, Math.floor((s - line.starts[0]) / atLine.turn)), u = s - line.starts[k];
  const took = when.arrival - last + atLine.take;
  return { then: line.earlier[k], u, took, gave: took + atLine.hold, s: u >= atLine.caught ? last : Math.min(last + u, clock.seconds - .02) };
}

/** When the referee under the basket has the ball in a trip to the line, in seconds of the play. */
export function served(plan: StagePlan) {
  const { line, when } = plan;
  if (!line) return [];
  const took = when.arrival - line.starts.at(-1)! + atLine.take;
  return line.starts.slice(0, -1).map(start => ({ from: start + took, to: start + took + atLine.hold }));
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

/** How a shooter stands to the basket around a shot, where it is not simply facing it: with their back to it in the post, side on for a hook,
 * turned round in the air, or running out from under it. `u` is seconds after the release. */
function squared({ style, hand, posted }: Shot, track: Track, i: number, u: number, held: boolean, hoop: Vec, spot: Vec): Vec | undefined {
  const x = track.x[i], z = track.z[i], facing = Math.atan2(hoop[0] - x, hoop[2] - z), turned = (by: number): Vec => [x + Math.sin(facing + by) * 3, 0, z + Math.cos(facing + by) * 3];
  if (style === 'hook' && u > -.66 && u < .2) return turned(-1.35 * hand);
  if (style === 'backwards' && u > -.52 && u < .5) return turned(Math.PI * .96 * hand);
  if (style === 'reverse' && u > -.5 && u < .3) return [x - Math.sign(hoop[0]) * .5, 0, z + Math.sign(hoop[2] - spot[2]) * 1.6];
  if (posted && held && u < -.56) return turned(-2.35 * hand);
}
/** Which way a defender's chest points: at the ball, or opened up so that they can see their own player as well. Boxing out, it is their back that has the player. */
function minding(track: Track, what: Deed, ball: Vec, man: Track | undefined, i: number, hoop: Vec): Vec {
  if (what === 'boxOut') return hoop;
  const share = { deny: .5, help: .4, guard: .6, closeOut: .5, chase: .3 }[what as string];
  if (!man || !share) return ball;
  const x = track.x[i], z = track.z[i], bx = ball[0] - x, bz = ball[2] - z, mx = man.x[i] - x, mz = man.z[i] - z, b = Math.hypot(bx, bz) || 1, m = Math.hypot(mx, mz) || 1;
  return [x + (bx / b * (1 - share) + mx / m * share) * 3, 0, z + (bz / b * (1 - share) + mz / m * share) * 3];
}

/** How low and how wide people stand for each job: 0 is upright and 1 is a deep squat, and the width is extra metres to each side for a two-metre player. */
const stances: Record<Deed, { low: number; wide: number }> = {
  onBall: { low: .64, wide: .16 }, deny: { low: .5, wide: .12 }, help: { low: .46, wide: .12 }, closeOut: { low: .5, wide: .1 }, chase: { low: .22, wide: .04 }, boxOut: { low: .62, wide: .2 },
  guard: { low: .5, wide: .14 }, zone: { low: .42, wide: .13 }, strip: { low: .56, wide: .12 }, block: { low: .4, wide: .08 }, run: { low: .1, wide: .02 },
  post: { low: .52, wide: .16 }, screen: { low: .36, wide: .14 }, ball: { low: .28, wide: .07 }, space: { low: .2, wide: .05 }, cut: { low: .16, wide: .03 }, roll: { low: .2, wide: .04 },
  crash: { low: .32, wide: .08 }, inbound: { low: .12, wide: .04 }, shoot: { low: .16, wide: .035 }, back: { low: .1, wide: .03 },
};
/** What a player is doing at a moment of a recorded play, what they were doing before, and how far they have got from one to the other. */
function doing({ jobs }: Track, s: number): { what: Deed; was: Deed; share: number } {
  let i = 0;
  while (i < jobs!.length - 1 && s >= jobs![i].until) i++;
  return { what: jobs![i].what, was: jobs![Math.max(0, i - 1)].what, share: i ? ease(s, jobs![i].from, jobs![i].from + .32) : 1 };
}
const beatsOf = ([from, until]: readonly [number, number]) => Math.max(1, Math.round((until - from) * 1.75));

const forward = (heading: number): [number, number] => [Math.sin(heading), Math.cos(heading)];
/** A point beside a player: metres ahead, metres to the player's right, and height above the floor. `s` is always in natural seconds. */
function beside(track: Track, s: number, ahead: number, across: number, height: number): Vec {
  const { x, z, heading } = track.walk.at(s), [fx, fz] = forward(heading);
  return [x + fx * ahead - fz * across, height, z + fz * ahead + fx * across];
}
function liftOf({ air, apex, leap, hang }: Track, s: number) {
  const free = air && s > air.up && s < air.down ? Math.max(0, leap - gravity / 2 * (s - apex) ** 2) : 0;
  if (!hang || !air || s < apex || s >= air.down) return free;
  // On the ring: down until the arms are straight, held there, and dropped.
  return s < hang.until ? lerp(leap, hang.lift, ease(s, apex + .02, apex + .24)) : Math.max(0, hang.lift - gravity / 2 * (s - hang.until) ** 2);
}
const chest = (track: Track, s: number, ahead = .3): Vec => beside(track, s, ahead, 0, track.stature * .66 + liftOf(track, s));
/** Something on the floor as this player sees it: metres ahead of them and metres to their right. */
function seen(track: Track, s: number, [px, , pz]: Vec): [number, number] {
  const { x, z, heading } = track.walk.at(s), [fx, fz] = forward(heading), dx = px - x, dz = pz - z;
  return [dx * fx + dz * fz, dz * fx - dx * fz];
}
const overhead = (track: Track, s: number): Vec => beside(track, s, .2, .06, track.palm * .93 + liftOf(track, s));
/** The ball in the shooter's hands on the way up, along the path that way of shooting takes it. A dunk ends over the ring. */
function raised(plan: StagePlan, track: Track, s: number): Vec {
  const { when, finish, hoop, shot } = plan;
  if (!shot) return overhead(track, s);
  const { hand, habit, style } = shot, [ahead, across, up] = moment(techniques[style].ball, s - when.launch), jumping = !finish;
  const at = beside(track, s, ahead + (jumping ? habit * .035 : 0), across * hand, track.palm * (up + (jumping ? habit * .012 : 0)) + liftOf(track, s));
  if (finish !== 'dunk') return at;
  const [x, z] = hoopSide(plan, track, .1);
  return mixVec(at, [x, hoop[1] + .2, z], ease(s, when.launch - .22, when.launch));
}
/** The point on the shooter's side of the ring, this far from its middle. */
function hoopSide(plan: StagePlan, track: Track, out: number): [number, number] {
  const { x, z } = track.walk.at(plan.when.launch), dx = x - plan.hoop[0], dz = z - plan.hoop[2], far = Math.hypot(dx, dz) || 1;
  return [plan.hoop[0] + dx / far * out, plan.hoop[2] + dz / far * out];
}
const hip = (track: Track, s: number): Vec => beside(track, s, .34, .34 * track.hand, track.stature * .47);
/** Where a pass leaves the hands, and where one is caught: from the chest, over the head, low for a bounce, or held out for somebody to take. */
const outlet = (track: Track, s: number, style?: PassStyle): Vec => style === 'lob' ? beside(track, s, .28, .04 * track.hand, track.palm * .97 + liftOf(track, s))
  : style === 'bounce' ? beside(track, s, .5, .16 * track.hand, track.stature * .5) : style === 'hand' ? beside(track, s, .46, .12 * track.hand, track.stature * .55) : chest(track, s, .5);
const intake = (track: Track, s: number, style?: PassStyle): Vec => style === 'lob' ? beside(track, s, .3, 0, track.palm * .88 + liftOf(track, s)) : style === 'bounce' ? beside(track, s, .42, 0, track.stature * .5) : chest(track, s, .38);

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

type Ball = { at: Vec; held?: Track; dribble?: number; /** Since when, in seconds. */ since?: number;
  /** A dribble as the player sees it: metres ahead and to their right, and how much of it belongs to the right hand. */
  bounce?: { ahead: number; across: number; right: number } };
/** A dribble at `beats` bounces in: pushed down from one hand, off the floor, and up into the same one or across into the other. */
function dribbled(track: Track, s: number, beats: number, handle?: Handle): Pick<Ball, 'at' | 'bounce'> {
  const n = Math.floor(beats), beat = beats - n, drop = beat < .46 ? (beat / .46) ** 1.7 : ((1 - beat) / .54) ** 1.7;
  const from = handle?.hands[n] ?? track.hand, to = handle?.hands[n + 1] ?? from, way = from === to ? undefined : handle!.ways[n];
  const share = ease(beat, .08, .9), across = lerp(from, to, share) * .34, bend = way ? Math.sin(Math.PI * beat) : 0, ahead = lerp(.34, way === 'legs' ? .04 : way === 'back' ? -.3 : .44, bend);
  const top = track.stature * (.47 - (way === 'front' ? .1 : .03) * bend);
  return { at: beside(track, s, ahead, across, lerp(top, ballRadius, clamp(drop, 0, 1))), bounce: { ahead, across, right: .5 + .5 * lerp(from, to, ease(beat, .34, .62)) } };
}
/** The ball in two hands: caught, brought in to the side away from the defender, moved about a little, and taken out again for the next pass. */
function carried(plan: StagePlan, n: number, track: Track, s: number): Vec {
  const touch = plan.touches[n], { throws } = plan.script!, thrown = throws.find(({ to, until }) => to === touch.id && Math.abs(until - touch.from) < .06), next = plan.touches[n + 1];
  const pass = next && throws.find(({ by, from }) => by === touch.id && Math.abs(from - touch.to) < .06), long = ease(touch.to - touch.from, .5, 1.1);
  const swing = Math.cos((s - touch.from) * 1.9 + track.seed) * track.hand, kept = beside(track, s, .27, .15 * swing * long, track.stature * (.66 - .07 * long * Math.abs(swing)) + liftOf(track, s));
  const at = mixVec(n || thrown ? intake(track, s, thrown?.style) : chest(track, s, .38), kept, ease(s, touch.from, touch.from + .4));
  return next ? mixVec(at, outlet(track, s, pass?.style), ease(s, Math.max(touch.from, touch.to - .3), touch.to - .04)) : at;
}

/** The ball through a recorded play, up to the moment it is gathered for the shot: picked up, dribbled, held and passed. */
function playedBall(plan: StagePlan, script: Script, s: number): Ball {
  const { touches } = plan, { throws } = script, i = touches.findIndex(touch => s < touch.to), n = i < 0 ? touches.length - 1 : i, touch = touches[n], track = plan.holders.get(touch.id)!;
  const thrown = throws.find(({ to, until }) => to === touch.id && Math.abs(until - touch.from) < .06);
  if (s < touch.from) {
    if (thrown) {
      const by = plan.holders.get(thrown.by)!, p = clamp((s - thrown.from) / (thrown.until - thrown.from), 0, 1), time = thrown.until - thrown.from;
      const at = mixVec(outlet(by, thrown.from, thrown.style), intake(track, thrown.until, thrown.style), p), arc = gravity / 2 * time * time * p * (1 - p);
      // A bounce pass meets the floor two thirds of the way there.
      if (thrown.style === 'bounce') at[1] = lerp(at[1], ballRadius, p < .64 ? (p / .64) ** 1.4 : ((1 - p) / .36) ** 1.4);
      else at[1] += arc;
      return { at };
    }
    // Left on the floor, or in the net, until somebody bends down for it.
    const goal = chest(track, touch.from, .38), lift = Math.min(touch.from, reaching(Math.hypot(goal[0] - plan.start[0], goal[2] - plan.start[2]) / metre)), p = clamp((s - touch.from + lift) / (lift || 1), 0, 1), rest: Vec = [plan.start[0], Math.min(plan.start[1], bounce(plan.start[1], 0, s)), plan.start[2]];
    return { at: mixVec(rest, chest(track, s, .38), ease(p)) };
  }
  const held = carried(plan, n, track, s), [a, b] = touch.bounce ?? [Infinity, Infinity];
  if (s <= a || s >= b) return { at: held, held: track, since: touch.from };
  const w = window4(s, a, a + .2, b - .2, b), { at, bounce: way } = dribbled(track, s, (s - a) / (b - a) * beatsOf([a, b]), plan.handles[n]);
  return { at: mixVec(held, at, w), held: track, dribble: w, bounce: way, since: touch.from };
}
function ballAt(plan: StagePlan, s: number, after: number): Ball {
  const { when, tracks, hoop, kind, floorBall, clock } = plan;
  const by = (role: Role) => tracks.find(track => track.role === role);
  const again = earlier(plan, s);
  if (again) {
    const { then, u, took, gave } = again, last = plan.line!.starts.at(-1)!, { serve } = plan.line!;
    if (u >= atLine.caught) return ballAt(then, last, 0);
    if (u < took - .3) return ballAt(then, last + u, 0);
    // Out of the net or off the ring into the referee's hands, and back to the shooter off one bounce.
    if (u < took) return { at: mixVec(ballAt(then, last + u, 0).at, serve, ease(u, took - .3, took)) };
    if (u < gave) return { at: serve };
    const to = ballAt(then, last, 0).at, p = (u - gave) / (atLine.caught - gave), at = mixVec(serve, to, p), floor = .58;
    at[1] = p < floor ? lerp(serve[1], ballRadius, (p / floor) ** 1.3) : lerp(to[1], ballRadius, ((1 - p) / (1 - floor)) ** 2);
    return { at };
  }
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
    const { at, bounce: way } = dribbled(handler, s, (s - when.collect) / (when.feed - when.collect) * plan.bounces);
    // The dribble is picked up with both hands before a pass or a shot.
    const gather = ease(s, when.feed - Math.min(.2, (when.feed - when.collect) / plan.bounces * .4), when.feed);
    return { at: mixVec(at, chest(handler, s, handler === receiver ? .28 : .5), gather), held: handler, dribble: 1 - gather, bounce: way, since: when.collect };
  }
  if (handler && receiver && handler !== receiver && s < when.caught) {
    const p = (s - when.feed) / (when.caught - when.feed);
    const at = mixVec(chest(handler, when.feed, .5), chest(receiver, when.caught, .38), p);
    at[1] += gravity / 2 * (when.caught - when.feed) ** 2 * p * (1 - p);
    return { at };
  }
  if (plan.line && receiver && s >= plan.line.starts.at(-1)! && s < when.launch) {
    // At the line: a breath, two bounces, and the ball comes up.
    const start = plan.line.starts.at(-1)!, u = s - start, begin = .14, until = begin + .88, first = Math.max(start + until, when.launch - .5);
    const w = window4(u, begin, begin + .1, until - .1, until), { at, bounce: way } = dribbled(receiver, s, clamp((u - begin) / (until - begin), 0, .999) * 2);
    const low = w ? mixVec(chest(receiver, s, .28), at, w) : chest(receiver, s, .28);
    return { at: plan.shot ? mixVec(low, raised(plan, receiver, s), ease(s, first, Math.min(first + .24, when.launch - .02))) : low, held: receiver, since: start, ...(w && { dribble: w, bounce: way }) };
  }
  if (receiver && s < when.launch) {
    const p = clamp((s - when.caught) / (when.launch - when.caught || 1), 0, 1), first = Math.max(when.caught, when.launch - .64);
    const from = plan.script ? carried(plan, plan.touches.length - 1, receiver, s) : chest(receiver, s, handler === receiver ? .28 : lerp(.38, .28, p));
    return { at: plan.shot ? mixVec(from, raised(plan, receiver, s), ease(s, first, Math.min(first + .24, when.launch - .02))) : from, held: receiver, since: plan.script ? plan.touches.at(-1)!.from : handler === receiver ? when.collect : when.caught };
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
    const from = plan.script ? playedBall(plan, plan.script, when.launch - 1e-4).at : receiver ? chest(receiver, when.launch, .28) : plan.start;
    const p = clamp((s - when.launch) / (clock.at(.95) - when.launch), 0, 1);
    return { at: [lerp(from[0], floorBall[0], p), bounce(from[1], .6, s - when.launch + after), lerp(from[2], floorBall[2], p)] };
  }
  if (held) {
    const from = plan.script ? playedBall(plan, plan.script, when.launch - 1e-4).at : receiver ? chest(receiver, when.launch, .28) : plan.start;
    const p = clamp((s - when.launch) / (when.arrival - when.launch || 1), 0, 1);
    // A pass is picked off at arm's length and pulled in afterwards.
    const tucked = plan.stop === 'intercept' ? lerp(.52, .24, ease(s, when.arrival + .03, when.arrival + .4)) : .24;
    if (kind === 'steal' && p < 1) {
      const at = mixVec(from, chest(held, s, tucked), plan.stop === 'intercept' ? p : ease(p));
      // A poked dribble skips off the floor. A pass that is picked off was on its way to somebody else.
      if (plan.stop === 'poke') at[1] = Math.max(ballRadius, at[1] - .5 * Math.sin(Math.PI * p));
      else if (plan.stop === 'intercept') at[1] += gravity / 2 * (when.arrival - when.launch) ** 2 * p * (1 - p);
      return { at };
    }
    return { at: mixVec(kind === 'foul' ? chest(held, s, .28) : from, chest(held, s, kind === 'foul' ? .28 : tucked), ease(p)), held: p >= 1 || kind === 'foul' ? held : undefined, since: kind === 'foul' ? 0 : when.arrival };
  }
  return { at: floorBall };
}

const offset = (p: Vec, heading: number, ahead: number, across: number, up: number): Vec => {
  const [fx, fz] = forward(heading);
  return [p[0] + fx * ahead - fz * across, p[1] + up, p[2] + fz * ahead + fx * across];
};

/** Two arms given as the shooting hand and the other one. */
const pair = (hand: Hand, strong: Vec, weak: Vec): Pick<Reach, 'left' | 'right'> => hand > 0 ? { right: strong, left: weak } : { right: weak, left: strong };

/** Hands without the ball in a recorded play: up for a catch, following a pass, bending for a loose ball, crossed on a screen. */
function playingHands(script: Script, track: Track, s: number, ball: Ball): Reach | undefined {
  if (!track.attacking) return;
  const { heading } = track.walk.at(s), both = (point: Vec, weight: number): Reach => ({ left: offset(point, heading, -.02, -.12, -.02), right: offset(point, heading, -.02, .12, -.02), weight });
  const coming = script.throws.find(row => row.to === track.id && s > row.from - .28 && s < row.until), gone = script.throws.find(row => row.by === track.id && s >= row.from && s < row.from + .5);
  if (coming) return both(intake(track, s, coming.style), ease(s, coming.from - .28, coming.from + .06));
  if (gone) {
    // The arms follow the pass the way it went.
    const out = gone.style === 'lob' ? beside(track, s, .46, 0, track.palm * .9) : gone.style === 'bounce' ? beside(track, s, .62, .1 * track.hand, track.stature * .44) : gone.style === 'hand' ? outlet(track, s, 'hand') : chest(track, s, .62);
    return both(out, 1 - ease(s, gone.from + .16, gone.from + .5));
  }
  const [first] = script.touches;
  if (first.id === track.id && s < first.from) return both(ball.at, ease(s, first.from - .5, first.from - .1));
  const screen = script.screens.find(row => row.id === track.id && s > row.from - .3 && s < row.until + .3);
  if (screen) return { right: beside(track, s, .2, -.06, track.stature * .6), left: beside(track, s, .2, .06, track.stature * .57), weight: window4(s, screen.from - .3, screen.from, screen.until, screen.until + .3), flare: .7 };
}

/** The hands of somebody without the ball, for the job they are doing: a defender's stance, or an attacker asking for it. */
function working(plan: StagePlan, track: Track, what: Deed, s: number, ball: Ball): Reach {
  const { stature: tall, seed, hand, palm } = track, { launch, arrival } = plan.when, sway = Math.sin(s * 3.4 + seed * 6) * .03;
  const local = (ahead: number, across: number, height: number): Vec => beside(track, s, ahead, across, height * tall), high = (ahead: number, across: number, height: number): Vec => beside(track, s, ahead, across, height * palm);
  const [ba, bc] = seen(track, s, ball.at), far = Math.hypot(ba, bc) || 1, other = track.man === undefined ? undefined : plan.holders.get(track.man);
  /** How far round to the right the ball is, from 0 to 1, for choosing an arm without a sudden swap. */
  const right = .5 + .5 * clamp(bc / .35, -1, 1), swap = (near: (side: number) => Vec, off: (side: number) => Vec) => ({ right: mixVec(off(1), near(1), right), left: mixVec(near(-1), off(-1), right) });
  const reachFor = (length: number, height: number, side: number): Vec => local(clamp(ba / far * length, -.05, length), side * Math.max(.1, side * bc / far * length), height);
  switch (what) {
    // One hand digs at the dribble and the other shades the pass. Against a ball held high or in front, both go to it.
    case 'onBall': {
      const close = 1 - ease(far, 1.5, 3), height = clamp(ball.at[1] / tall, .34, 1), dig = ball.dribble ? .4 + Math.sin(s * 5.2 + seed * 6) * .05 : height;
      return { ...swap(side => local(.36 + .16 * close, .24 * side, lerp(.52, dig, close) + sway), side => local(.24, (ball.dribble ? .6 : .36) * side, (ball.dribble ? .6 : clamp(height, .55, .8)) - sway)), weight: .95 };
    }
    // An arm and a shoulder across the pass, the other hand feeling for the player.
    case 'deny': return { ...swap(side => reachFor(.7, .74 + sway * .5, side), side => local(.26, .3 * side, .52)), weight: .9 };
    // Pointing one hand at the ball and one at their own player.
    case 'help': {
      const [ma, mc] = other ? seen(track, s, [at(other.x, s / plan.clock.seconds), 0, at(other.z, s / plan.clock.seconds)]) : [1, -bc], m = Math.hypot(ma, mc) || 1, order = .5 + .5 * clamp((bc / far - mc / m) / .5, -1, 1);
      const to = (a: number, c: number, side: number, height: number): Vec => local(clamp(a * .56, .02, .56), side * Math.max(.18, side * c * .62), height);
      const point = (side: number, isBall: number) => mixVec(to(ma / m, mc / m, side, .56 - sway), to(ba / far, bc / far, side, .66 + sway), isBall);
      return { right: point(1, order), left: point(-1, 1 - order), weight: .8 };
    }
    // Short steps, one hand up in the shooter's eyes.
    case 'closeOut': return { ...pair(-hand as Hand, high(.36, -.12 * hand, .96), local(.34, .42 * hand, .52 + sway)), weight: .95 };
    case 'boxOut': return { right: local(-.04, .62, .56 + sway), left: local(-.04, -.62, .56 - sway), weight: .95 * (1 - ease(s, arrival + .25, arrival + .8)), flare: .8 };
    case 'guard': return { ...swap(side => reachFor(.52, .8 + sway, side), side => local(.36, .16 * side, .6)), weight: .85, flare: .3 };
    case 'zone': return { right: local(.2, .6, .84 + sway), left: local(.2, -.6, .84 - sway), weight: .8 };
    case 'strip': return { ...swap(side => reachFor(Math.min(.74, far), clamp(ball.at[1] / tall, .3, .7), side), side => local(.3, .42 * side, .56)), weight: .9 };
    case 'block': return { ...pair(hand, high(.2, .2 * hand, .92), local(.3, -.4 * hand, .7)), weight: .8 };
    // Sealing a defender with one arm and showing the passer the other hand.
    case 'post': return { ...swap(side => high(.32, .34 * side, .84), side => local(-.12, .5 * side, .54)), weight: .9, flare: .5 };
    case 'roll': case 'cut': {
      const asking = what === 'roll' ? .84 : .66 + .12 * seed;
      return { ...swap(side => high(.4, .3 * side, asking), side => local(.24, .28 * side, .54)), weight: what === 'roll' ? .8 : .55 };
    }
    // Ready to catch and shoot. Now and then somebody open puts a hand up for it.
    case 'space': {
      const call = window4((s * .11 + seed * 7) % 1, .02, .05, .16, .2) * ease(seed, .3, .6);
      return { ...pair(hand, mixVec(local(.32, .16 * hand, .6 + .05 * seed), high(.24, .24 * hand, .93), call), local(.32, -.18 * hand, .57 + .05 * seed)), weight: lerp(.62, .9, call) * (1 - ease(s, launch, launch + .4)) };
    }
    case 'crash': return { right: high(.26, .22, .84 + sway), left: high(.26, -.22, .84 - sway), weight: .85 * ease(s, launch, launch + .35), flare: .5 };
    default: return { weight: 0 };
  }
}

/** The hands on a shot: how they hold the ball on the way up, and what they do once it has gone. */
function shootingHands(plan: StagePlan, track: Track, s: number, ball: Ball, lift: number): Reach {
  const { style, hand } = plan.shot!, { hands, grip, elbows } = techniques[style], { heading } = track.walk.at(s), u = s - plan.when.launch, back = style === 'backwards' ? -1 : 1;
  const on = (ahead: number, across: number, up: number) => offset(ball.at, heading, ahead, across * hand, up), side = (which: number) => on(-.02, .12 * which, -.02), ready = ease(u, -.42, -.16);
  const holds = hands === 'two' ? on(-.06 * back, .09, .05) : grip === 'behind' ? on(-.1, .02, -.06) : grip === 'under' ? on(-.03, .01, -.12) : on(-.09, 0, .06);
  const free = hands === 'two' ? on(-.06 * back, -.09, .05) : hands === 'guide' ? on(0, -.115, -.01) : beside(track, s, .3, -.36 * hand, .84 * track.stature + lift);
  return { ...pair(hand, mixVec(side(1), holds, ready), mixVec(side(-1), free, hands === 'one' ? ease(u, -.32, -.14) : ready)), weight: 1, flare: elbows * ready };
}

type Wait = 'hips' | 'knees' | 'palms' | 'clap' | 'brow' | 'easy';
/** What somebody does with themselves once a play is over: `share` is how far they are into it, `glance` how far they have turned to the bench. */
function waiting(plan: StagePlan, track: Track, s: number, over: number): { what: Wait; share: number; glance: number } {
  // At a timeout they have been standing since they reached the coach.
  const { action } = plan.scene, after = plan.gathered === undefined ? over : s - plan.gathered + over;
  if (after <= 0 || !action || !plan.kind || plan.kind === 'substitution' || plan.celebrates && track.role === 'shooter') return { what: 'easy', share: 0, glance: 0 };
  const roll = chanceOf(action, 61 + Math.floor(track.seed * 97)), begins = .9 + roll, glance = roll > .45 && !plan.coaches ? ease(after, begins, begins + .8) : 0;
  // The player who gave the foul away pleads for a moment; the others get their breath or talk with their hands.
  const called = foulOn(action);
  if (called && track.id === called.id && track.side === called.side) return after < 2.3 ? { what: 'palms', share: window4(after, .3, .7, 1.8, 2.3), glance: 0 } : { what: 'hips', share: ease(after, 2.3, 2.9), glance: 0 };
  if (plan.scored && track.attacking && roll < .5) return { what: 'clap', share: window4(after, .25, .55, 1.5, 1.9), glance: 0 };
  const what: Wait = roll < .3 ? 'hips' : roll < .45 ? 'knees' : roll < .55 ? 'brow' : 'easy';
  return { what, share: what === 'easy' ? 0 : what === 'brow' ? window4(after, begins, begins + .5, begins + 1.2, begins + 1.7) : ease(after, begins, begins + .7), glance };
}

function handsOf(plan: StagePlan, track: Track, s: number, after: number, ball: Ball, lift: number): Reach {
  const { when, kind, shot, stop } = plan, { hand } = track;
  const now = track.walk.at(s), { heading } = now, tall = track.stature;
  const local = (ahead: number, across: number, height: number): Vec => beside(track, s, ahead, across, height * tall + lift);
  /** The same, for a raised hand: the height is a share of how high this player's palm goes. */
  const high = (ahead: number, across: number, height: number): Vec => beside(track, s, ahead, across, height * track.palm + lift);
  const both = (point: Vec, weight = 1, flare = 0): Reach => ({ left: offset(point, heading, -.02, -.12, -.02), right: offset(point, heading, -.02, .12, -.02), weight, flare });
  if (ball.held === track) {
    if (ball.dribble && ball.bounce) {
      // The hand on the ball waits at the top of the bounce and the other arm keeps the defender off.
      const { right, left } = both(ball.at), w = ball.dribble, { ahead, across, right: share } = ball.bounce, top = Math.max(ball.at[1] + .13, tall * .42);
      const palm = (side: number, on: number) => mixVec(local(.34, .28 * side, .57), beside(track, s, ahead - .02, side * Math.max(.06, side * across), top), on);
      return { right: mixVec(right!, palm(1, share), w), left: mixVec(left!, palm(-1, 1 - share), w), weight: 1 };
    }
    if (shot && track.role === 'shooter' && s > when.launch - .62) return shootingHands(plan, track, s, ball, lift);
    // A rebounder keeps the elbows out and the ball under the chin.
    return both(ball.at, 1, track.role === 'rebounder' ? .9 : 0);
  }
  const played = plan.script && s < when.launch ? playingHands(plan.script, track, s, ball) : undefined;
  if (played) return played;
  if (!plan.script && s < when.collect && track === (plan.tracks.find(row => row.role === 'passer') ?? plan.tracks.find(row => row.role === 'shooter'))) {
    return { ...pair(hand, offset(ball.at, heading, -.02, .02 * hand, .13), local(.3, -.3 * hand, .56)), weight: ease(s, Math.max(0, when.collect - .6), when.collect - .1) };
  }
  if (track.role === 'shooter' && shot && s >= when.launch) {
    // Hold the follow-through, then let the arms fall; a star turn waits until the play is over.
    const { hand: strong, habit } = shot, { follow, hands } = techniques[shot.style], rest = when.launch + (plan.finish === 'layup' ? .32 : shot.style === 'hook' ? .42 : .6) + .12 * habit, hold = 1 - ease(s, rest, rest + .4);
    if (hold > 0 && plan.finish === 'dunk') {
      // The hands come down with the ball, on to the ring and off it, or stay there until the dunker lets go.
      const [x, z] = hoopSide(plan, track, .24), grip: Vec = [x, plan.hoop[1] + .03, z], w = track.hang ? 1 - ease(s, track.hang.until - .03, track.hang.until + .3) : 1 - ease(s, when.launch + .12, when.launch + .4);
      if (w > 0) return { ...hands === 'two' ? both(grip, w) : { ...pair(strong, grip, local(.3, -.36 * strong, .8)), weight: w }, grip: track.hang ? 1 : .4 };
    } else if (hold > 0) return { ...pair(strong, high(follow[0], follow[1] * strong, follow[2]), hands === 'one' ? local(.3, -.36 * strong, .8) : local(.24, -.16 * strong, 1.02)), weight: hold, flare: techniques[shot.style].elbows };
  }
  if (track.role === 'shooter' && !plan.reach && s >= when.launch && s < when.launch + .4) {
    // Hands left empty by a steal or a fumble grasp for a moment before they drop.
    return both(chest(track, s, .28), 1 - ease(s, when.launch + .1, when.launch + .4));
  }
  if (!plan.script && track.role === 'shooter' && s > when.feed - .22 && s < when.caught) return both(chest(track, s, .42), ease(s, when.feed - .22, when.feed + .06));
  if (!plan.script && track.role === 'passer' && s >= when.feed) {
    const w = 1 - ease(s, when.feed + .16, when.feed + .5);
    if (w > 0) return both(chest(track, s, .62), w);
  }
  if (track.role === 'rebounder' && s < when.launch) {
    const w = ease(s, when.launch - .5, when.launch - .12), reach = ease(s, when.launch - .18, when.launch);
    // Two hands on most of them; a long arm sometimes snatches one.
    if (plan.scene.action && chanceOf(plan.scene.action, 5) < .3) return { ...pair(hand, mixVec(high(.2, .16 * hand, 1), offset(ball.at, heading, -.05, .02 * hand, .05), reach), local(.26, -.4 * hand, .84)), weight: w, flare: .3 };
    return both(mixVec(high(.18, 0, .985), ball.at, reach), w, .4);
  }
  if ((track.role === 'guard' || (track.role === 'stopper' && kind === 'block')) && plan.reach > 0) {
    const up = window4(s, when.launch - .32, when.launch + .02, when.launch + .38, when.launch + .75);
    if (up > .02 && track.role === 'stopper') {
      const met = s - when.arrival, hit = overhead(track, s);
      // Taken out of the air or smothered with two hands, or swung at and sent away.
      if (stop !== 'swat') return both(mixVec(high(.24, 0, .96), met < 0 ? ball.at : hit, ease(met, -.18, -.02)), up, .2);
      const swing = met < 0 ? mixVec(high(.02, .3 * hand, .97), ball.at, ease(met, -.16, -.02)) : mixVec(hit, high(.44, -.32 * hand, .76), ease(met, .01, .2));
      return { ...pair(hand, swing, local(.22, -.42 * hand, .72)), weight: up };
    }
    if (up > .02) {
      // Straight up with both arms at the ring, or one hand in the shooter's face: mostly the one across from the shooting hand.
      const chance = plan.scene.action ? chanceOf(plan.scene.action, 41) : 0;
      if (plan.finish && chance < .5) return { right: high(.2, .16, 1.02), left: high(.2, -.16, 1.02), weight: up };
      const raise = chance > .82 ? hand : -(shot?.hand ?? 1) as Hand;
      return { ...pair(raise, high(.34, .1 * raise, 1.02), local(.25, -.42 * raise, .8)), weight: up };
    }
  }
  if (track.role === 'stopper' && kind === 'steal') {
    const w = window4(s, when.launch - .4, when.launch, plan.clock.seconds, plan.clock.seconds + .3);
    if (w > .02) {
      if (stop !== 'poke') return both(stop === 'intercept' ? mixVec(chest(track, s, .62), ball.at, ease(s, when.arrival - .2, when.arrival)) : ball.at, w);
      const [, across] = seen(track, s, ball.at), near: Hand = across < 0 ? -1 : 1;
      return { ...pair(near, offset(ball.at, heading, -.06, 0, .06), local(.32, -.36 * near, .58)), weight: w };
    }
  }
  if (after > 0 && plan.celebrates && track.role === 'shooter') {
    const { gesture, mirror } = playerSignature(track.id), party = partyFor(plan.scene.action, track.id, gesture), way = mirror ? -1 : 1, beat = Math.sin(after * 9);
    const pose: Record<Party, [Vec, Vec]> = {
      salute: [local(.18, .14 * way, .97), local(.1, -.34 * way, .5)], pump: [local(.3, .24 * way, .8 - .06 * beat), local(.1, -.3 * way, .52)],
      point: [high(.4, .2 * way, .985), local(.1, -.3 * way, .5)], flex: [local(.12, .42, .98), local(.12, -.42, .98)],
      spread: [local(.1, .85, .86), local(.1, -.85, .86)], double: [high(.1, .3, 1.02), high(.1, -.3, 1.02)],
      // A fist on the chest, arms lifting the crowd, a hand to the ear, and a roar with both fists down.
      pound: [local(.14 + .05 * beat, -.04 * way, .72), local(.1, -.3 * way, .5)], raise: [local(.3, .5, .8 + .07 * beat), local(.3, -.5, .8 + .07 * beat)],
      ear: [local(.08, .16 * way, .92), local(.1, -.3 * way, .5)], roar: [local(.3, .34, .52), local(.3, -.34, .52)],
    };
    const [strong, weak] = pose[party];
    return { ...pair(way as Hand, strong, weak), weight: window4(after, .05, .35, 1.7, 2.2) };
  }
  const wait = waiting(plan, track, s, after);
  if (wait.share > 0) {
    const beat = Math.abs(Math.sin(after * 8 + track.seed * 5)), mirror = track.seed < .5 ? -1 : 1;
    const pose: Record<Wait, [Vec, Vec, number]> = {
      hips: [local(.05, .185, .585), local(.05, -.185, .585), 1], knees: [local(.34, .15, .335), local(.34, -.15, .335), .35], palms: [local(.34, .46, .64), local(.34, -.46, .64), .2],
      clap: [local(.36, .035 + .13 * beat, .72), local(.36, -.035 - .13 * beat, .71), .5], brow: [local(.17, .05 * mirror, .925), local(.08, -.24 * mirror, .46), .6], easy: [local(.1, .3, .46), local(.1, -.3, .46), 0],
    };
    const [right, left, flare] = pose[wait.what];
    return { ...(wait.what === 'brow' && mirror < 0 ? { right: left, left: right } : { right, left }), weight: wait.share, flare };
  }
  const calm = 1 - ease(now.speed, 2.6, 4.4);
  if (track.jobs && calm > .02) {
    const { what, was, share } = doing(track, s), rest = calm * (1 - ease(after, 0, .5)), next = working(plan, track, what, s, ball), last = share < 1 ? working(plan, track, was, s, ball) : next;
    return flowing([{ ...last, weight: last.weight * rest * (1 - share) * 2 }, { ...next, weight: next.weight * rest * share * 2 }]);
  }
  const freeThrow = kind === 'freeThrows';
  // Under a ball coming off the ring everybody close enough goes up for it.
  if (kind === 'rebound' && s < when.launch + .3 && Math.hypot(now.x - plan.start[0], now.z - plan.start[2]) < 3.4) return { ...working(plan, track, 'crash', s, ball), weight: window4(s, .05, .4, when.launch, when.launch + .3) * .9 };
  if (!track.attacking && plan.scene.attack && kind && kind !== 'substitution' && kind !== 'timeout' && calm > .02 && !(after > .5)) {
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
  return { left: mean('left'), right: mean('right'), weight: total / poses.length, flare: poses.reduce((sum, pose) => sum + (pose.flare ?? 0) * pose.weight, 0) / total, grip: poses.reduce((sum, pose) => sum + (pose.grip ?? 0) * pose.weight, 0) / total };
}
/** Somebody holds on to the ring after a dunk. Touching it on the way through is not hanging. */
export const hangs = (plan: StagePlan) => plan.tracks.some(track => track.hang);

/** How much each coach has to say at the moment, 0 to 1. They stop for breath, and never both at once. */
export function talking(plan: StagePlan, t: number, after = 0): [home: number, away: number] {
  if (plan.gathered === undefined) return [0, 0];
  const now = plan.clock.at(clamp(t, 0, 1)) + after, begun = ease(now, plan.gathered - .6, plan.gathered);
  return [ease(Math.sin(now * 1.9), -.5, .1) * begun, ease(Math.sin(now * 1.9 + 2.2), -.5, .1) * begun];
}

const around = [-.06, -.03, 0, .03, .06];

/** The whole picture at a moment: `t` runs 0 to 1 through the play, `after` counts real seconds once it is over. */
export function stageAt(plan: StagePlan, t: number, after = 0): Stage {
  const { when, clock } = plan, now = clock.at(clamp(t, 0, 1));
  const ball = ballAt(plan, now, after);
  const live = !!plan.kind && plan.kind !== 'substitution' && plan.kind !== 'timeout';
  const moments = around.map(shift => clamp(now + shift, 0, clock.seconds)).map(moment => ({ moment, ball: ballAt(plan, moment, after) }));
  /** How much of the last play's pose is still left. */
  const left = plan.before ? 1 - ease(now, 0, .28) : 0;
  // Through the earlier throws of a trip to the line, the shooter is doing what they will do for the last one.
  const again = earlier(plan, now), every = plan;
  const actors = every.tracks.map((track): Actor => {
    const mine = again && track.role === 'shooter' ? again : undefined, s = mine ? mine.s : now, plan = mine ? mine.then : every;
    const { x, z, heading, speed: pace, travel } = track.walk.at(s), { air, stature } = track;
    const lift = liftOf(track, s), speed = pace * (1 - ease(after, 0, .25)), prior = left ? plan.before!.get(track.side + track.id) : undefined;
    // Down before a jump, straight by the time the feet leave the floor, and soft knees on the way back.
    const dip = air ? (air.single ? .45 : .82) * window4(s, air.up - .4, air.up - .13, air.up - .11, air.up + .03) + .5 * window4(s, air.down - .02, air.down + .09, air.down + .12, air.down + .5) : 0;
    const set = plan.kind === 'freeThrows' && track.role === 'shooter' ? window4(s, when.launch - .75, when.launch - .32, when.launch - .28, when.launch) * .5 : 0;
    const dribbling = ball.held === track && ball.dribble ? .16 : 0;
    // In a recorded play everybody sits as low as their job asks, and a defender lower the nearer the ball comes.
    const job = track.jobs && live ? doing(track, s) : undefined, low = job ? lerp(stances[job.was].low, stances[job.what].low, job.share) + (track.attacking ? 0 : .1 * (1 - ease(Math.hypot(ball.at[0] - x, ball.at[2] - z), 1.4, 3.2))) : track.role === 'guard' || track.role === 'stopper' ? .62 : .42;
    const stance = !live || plan.kind === 'freeThrows' ? .08 : track.attacking && !job ? .16 + .1 * track.seed + dribbling : low + (track.attacking ? dribbling * .7 : 0) + .1 * track.seed;
    const settled = live && !track.attacking ? 1 - .55 * ease(s, when.launch + .3, when.launch + 1.1) : 1;
    // Hands on knees folds the whole body. Hands on hips lets one side of it drop.
    const wait = waiting(plan, track, s, after), bent = wait.what === 'knees' ? wait.share : 0, slack = (wait.what === 'hips' ? .05 : .025) * Math.max(wait.share, wait.glance) * (track.seed < .5 ? -1 : 1);
    const crouch = clamp(Math.max(dip, set, .34 * bent, stance * settled * (1 - ease(speed, 3.2, 5.6)) * (air ? 1 - window4(s, air.up - .16, air.up, air.down, air.down + .16) : 1) * (1 - ease(after, .1, .9) * .8)), 0, 1);
    const { shot } = plan, shooting = shot && track.role === 'shooter' ? techniques[shot.style] : undefined, u = s - when.launch;
    const drive = shooting ? shooting.knee * window4(u, -.42, -.16, .12, track.hang ? .5 : .34) : 0;
    // Bodies lean into a shot, turn for it and fall away from it. A dunker hanging on the ring swings under it.
    const [bend, tip, through] = shooting ? moment(shooting.body, u).map(value => value * window4(u, -.75, -.5, .6, 1)) : [0, 0, 0];
    const swinging = track.hang ? window4(s, when.launch + .06, when.launch + .26, track.hang.until, track.hang.until + .2) : 0, fall = shot?.style === 'fadeaway' || shot?.style === 'turnaround' ? window4(u, -.16, .08, .14, .34) : 0;
    const twist = shooting ? through * shot!.hand : ball.held === track && ball.bounce ? (.5 - ball.bounce.right) * .5 * ball.dribble! : track.role === 'stopper' && plan.stop === 'swat' ? track.hand * (.5 * window4(s, when.arrival - .06, when.arrival + .14, when.arrival + .3, when.arrival + .7) - .3 * window4(s, when.arrival - .4, when.arrival - .16, when.arrival - .1, when.arrival)) : 0;
    const feet = (foot: 0 | 1) => footAt(track.walk, track.feet[foot], foot, s, lift, air?.single ? foot === (air.foot ?? 0) ? 0 : drive : drive * .7, .2 * fall + .3 * swinging * Math.cos(u * 4.4));
    const p = s / clock.seconds, blend = (then: number | undefined, value: number) => then === undefined ? value : lerp(value, then, left);
    const coach = plan.coaches?.get(track.side), held = ball.held === track, look = held ? mixVec(ball.at, plan.hoop, ease(s - (ball.since ?? 0) + (s >= clock.seconds ? 1 : 0), 0, .35)) : wait.glance ? mixVec(ball.at, [x * .5, 1.5, -10], wait.glance) : coach ? mixVec(ball.at, [coach[0], 1.62, coach[2]], ease(s, .3, 1.2)) : ball.at;
    const hands = flowing(moments.map(({ moment, ball: then }) => {
      const turn = mine && earlier(every, moment), at = turn ? turn.s : moment;
      return handsOf(turn ? turn.then : every, track, at, after, then, liftOf(track, at));
    }));
    // Both hands go out for the ball as it comes back.
    const asking = mine && mine.u < atLine.caught ? ease(mine.u, mine.gave + .12, atLine.caught - .08) : 0;
    const reach = asking ? flowing([{ ...hands, weight: hands.weight * (1 - asking) * 2 }, { left: offset(ball.at, heading, -.02, -.12, -.02), right: offset(ball.at, heading, -.02, .12, -.02), weight: asking * 2 }]) : hands;
    return {
      id: track.id, side: track.side, x, z, lift, heading, speed, travel,
      feet: { left: feet(0), right: feet(1) }, twist, hand: shooting ? shot!.hand : track.hand,
      crouch: blend(prior?.crouch, crouch), lean: blend(prior?.lean, at(track.lean, p) + bend - .16 * swinging + .74 * bent), tilt: blend(prior?.tilt, at(track.tilt, p) + tip * (shot?.hand ?? 1) + slack), stature,
      snap: track.role === 'shooter' && plan.reach && plan.finish !== 'dunk' ? window4(s, when.launch - .03, when.launch + .09, when.launch + .6, when.launch + .95) * (shot?.style === 'reverse' ? .4 : 1) : 0,
      look: prior ? mixVec(look, prior.look, left) : look,
      reach: prior ? flowing([{ ...reach, weight: reach.weight * (1 - left) * 2 }, { ...prior.reach, weight: prior.reach.weight * left * 2 }]) : reach,
    };
  });
  const shown = again ? again.then : plan, gone = live && (shown.scored || shown.missed) ? (again ? again.s : now) - when.arrival + after : -1;
  return {
    actors, ball: ball.at, held: ball.held && ball.held.side + ball.held.id,
    spin: ball.held && !ball.dribble ? 0 : now * 9 + Math.min(after, 1.6) * 5,
    // The net snaps as the ball goes through and settles. A miss only rattles it.
    net: gone < 0 ? 0 : (shown.scored ? 1 : .25) * Math.exp(-gone * 3.2) * Math.cos(Math.max(0, gone - .08) * 17) * Math.min(1, gone / .08),
  };
}
