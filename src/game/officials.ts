import { hash } from './clubVisuals';
import { isCollegeRules, isNABLRules } from './competitionRules';
import { naturalClock } from './courtClock';
import { footAt, planFeet, type Fall, type Feet, type Walk } from './courtFeet';
import { atLine, ballPath, lineLayout, playerPath, reboundCatch, releaseAt, serveSpot, shooter, shot, type BallPhase, type Point, type Side, type Transition } from './courtMotion';
import { toFloor, type Vec } from './courtStage';
import { heldUp, isPause, throwsMade, type CourtAction, type CourtFrame } from './courtTape';
import { armsFor, numberSteps, type Arm, type Call, type Code, type Contact } from './officialSignals';

// The three referees of a match: who they are, where they stand and run, and what they signal and when. Every league in the
// game is one whose real counterpart plays with three. They read the recorded plays exactly as the two courts do and never
// add to them, and like a real crew they only ever answer what has already happened: no signal comes before its event.
//
// Positions follow three-person mechanics. The Lead works behind the baseline, the Trail follows the ball near the same
// sideline, and the Centre stands level with the free-throw line across from them. When the ball changes ends the Trail
// sprints ahead to become the Lead, the old Lead follows as the Trail and the Centre stays the Centre. When the ball settles
// on the Centre's side the Lead walks across to it and the others take over each other's jobs. After a foul the referee who
// called it reports to the table and moves to the far side from it. Distances are in metres, times in natural seconds.

export type Duty = 'lead' | 'trail' | 'centre';
export const dutyNames: Record<Duty, string> = { lead: 'Lead', trail: 'Trail', centre: 'Centre' };
export type Crew = { code: Code; titles: readonly [string, string, string] };
/** The titles the three rule books give a crew of three. */
export function crewFor(rules: unknown): Crew {
  return isNABLRules(rules) ? { code: 'pro', titles: ['Crew chief', 'Referee', 'Umpire'] }
    : isCollegeRules(rules) ? { code: 'college', titles: ['Referee', 'Umpire 1', 'Umpire 2'] }
    : { code: 'world', titles: ['Crew chief', 'Umpire 1', 'Umpire 2'] };
}

/** Who does which job. `strong` is the sideline that the Lead and the Trail share, +1 for the one nearest the camera and -1 for
 * the scorer's table's, and `end` is the basket being attacked. */
export type Posting = { duties: readonly [Duty, Duty, Duty]; strong: 1 | -1; end: 1 | -1 };
const swap = (duties: Posting['duties'], a: Duty, b: Duty) => duties.map(duty => duty === a ? b : duty === b ? a : duty) as [Duty, Duty, Duty];
const flip = (n: 1 | -1) => (n < 0 ? 1 : -1);
export const changeEnds = (posting: Posting): Posting => ({ ...posting, duties: swap(posting.duties, 'lead', 'trail'), end: flip(posting.end) });
/** The Lead crosses the baseline, so the side with two referees becomes the other one. */
export const rotate = (posting: Posting): Posting => ({ ...posting, duties: swap(posting.duties, 'trail', 'centre'), strong: flip(posting.strong) });
const sideOf = ({ duties, strong }: Posting, who: number) => duties[who] === 'centre' ? -strong : strong;
/** After reporting a foul its caller always ends up across from the table. One other referee makes room. */
export function switchOut(posting: Posting, caller: number): Posting {
  if (sideOf(posting, caller) > 0) return posting;
  return { ...posting, duties: swap(posting.duties, posting.duties[caller], posting.duties[caller] === 'centre' ? 'trail' : 'centre') };
}

export type Signal = { who: number; call: Call; from: number; to: number };
type Held = Arm & { weight: number };
export type HeldArms = { left?: Held; right?: Held };
/** Where a referee is, how they stand and what their arms do. The same body as a player's, so it is drawn the same way. */
export type Official = {
  who: number; duty: Duty; title: string; x: number; z: number; heading: number; speed: number; travel: number; feet: Feet; lean: number; tilt: number;
  look: Vec; stature: number; arms: HeldArms; reach?: Vec; signal?: Signal;
  /** Both hands on a ball here, as far as `weight` says. */
  hold?: { left: Vec; right: Vec; weight: number };
};
type Line = Float32Array;
type Track = { x: Line; z: Line; heading: Line; speed: Line; travel: Line; lean: Line; tilt: Line; stature: number; walk: Walk; feet: [Fall[], Fall[]] };
export type CrewPlan = { crew: Crew; seconds: number; tracks: Track[]; shifts: { at: number; posting: Posting }[]; signals: Signal[]; balls: { x: Line; z: Line }; report?: Report; start?: readonly Official[]; toss: boolean; /** When the Lead has the ball between two free throws, and where. */ serves: Serve[]; serve?: Vec };
type Report = { who: number; from: number; to: number };

export type Fixture = { seed: string; rules?: unknown; number: (side: Side, id: string) => string };
export type Moment = { frames: readonly CourtFrame[]; position: number; previous: number; move: Transition; /** The next play that is not a substitution. */ follows?: CourtFrame };
type Serve = { from: number; to: number };
/** When the ball leaves the hand, and when it reaches the ring or whoever stops it. Between two free throws the Lead has it. */
export type Timing = { launch: number; arrival: number; served?: Serve[] };

const tick = 1 / 30;
/** Referees go on moving while everyone else waits for the next play. */
const tail = 6;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number, from: number, to: number) => { const p = clamp((t - from) / (to - from), 0, 1); return p * p * (3 - 2 * p); };
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const at = (values: Line, s: number) => { const p = clamp(s / tick, 0, values.length - 1), i = Math.min(values.length - 2, Math.floor(p)); return lerp(values[i], values[i + 1], p - i); };
const angleAt = (values: Line, s: number) => { const p = clamp(s / tick, 0, values.length - 1), i = Math.min(values.length - 2, Math.floor(p)); return values[i] + wrap(values[i + 1] - values[i]) * (p - i); };

/** The next play after this one that is not a substitution, in the same period. It says whether shots follow a foul. */
export function followed(frames: readonly CourtFrame[], position: number) {
  const next = frames.slice(position + 1).find(({ action }) => !isPause(action));
  return next?.period === frames[position]?.period ? next : undefined;
}

/** Heights of the three, which stay with a fixture. */
const statures = (seed: string) => [0, 1, 2].map(who => 1.76 + (hash(`official-height:${who}:${seed}`) % 16) / 100);

/** Where each job is done, with the ball at `x`, `z`. */
function post(duty: Duty, { strong, end }: Posting, [x, z]: readonly [number, number], throwing: boolean): [number, number] {
  const u = x * end;
  if (throwing) return duty === 'lead' ? [14.6 * end, 2.9 * strong] : duty === 'centre' ? [8.3 * end, -5 * strong] : [4.4 * end, 6 * strong];
  // Midway between the restricted area and the three-point line, and a step in towards the key when the ball is in the middle.
  if (duty === 'lead') return [14.7 * end, (Math.abs(z) < 1.5 && u > 4 ? 3.2 : 4.3) * strong];
  // Two or three steps behind the play. While the ball is taken out under the other basket that means behind that baseline.
  if (duty === 'trail') return [clamp(u - 2.8, -14.8, 6) * end, (u < -9 ? 4 : 6.2) * strong];
  return [(u < 6 ? clamp(u + 2, -7, 8.2) : 8.2 + clamp((u - 8.6) * .3, -1.5, 1.4)) * end, -6.9 * strong];
}

// Kept by the recorded action, which outlives the frames that a longer recording is cut into.
const closes = new WeakMap<CourtAction, { posting: Posting; places: readonly Official[] }>();

/** Everything the crew does through one play and the wait after it. `timing` is given by a court that draws the ball in its own
 * time, and `start` by one that knows exactly where its referees are standing. */
export function planCrew(fixture: Fixture, { frames, position, previous, move: { from, scene: to, cut }, follows }: Moment, timing?: Timing, start?: readonly Official[]): CrewPlan {
  const crew = crewFor(fixture.rules), { code } = crew, frame = frames[position] as CourtFrame | undefined, before = frames[previous] as CourtFrame | undefined;
  const a = to.action, path = ballPath(from, to), clock = naturalClock(from, to), seconds = a ? clock.seconds : 0;
  const until = (phase: BallPhase) => path.filter(step => step.phase === phase).at(-1)?.offset;
  const launch = timing?.launch ?? clock.at(a?.kind === 'rebound' ? reboundCatch : a && !isPause(a) ? releaseAt(from, to) : 1);
  const arrival = timing?.arrival ?? clock.at(until('shot') ?? until('swat') ?? until('strip') ?? until('board') ?? until('spill') ?? 1);
  const count = Math.ceil((seconds + tail) / tick) + 1, line = () => new Float32Array(count);

  // The ball and the players, as both courts draw them.
  const balls = { x: line(), z: line() }, people = a ? to.tokens.map(token => ({ route: playerPath(token, from, to), x: line(), z: line() })) : [];
  for (let i = 0, step = 0; i < count; i++) {
    const t = clock.of(i * tick);
    let ball: Point = to.ball;
    if (path.length) {
      while (step < path.length - 1 && path[step + 1].offset < t) step++;
      const here = path[step], next = path[step + 1], p = next ? clamp((t - here.offset) / (next.offset - here.offset || 1), 0, 1) : 0;
      ball = next ? [lerp(here.at[0], next.at[0], p), lerp(here.at[1], next.at[1], p)] : here.at;
    }
    [balls.x[i], , balls.z[i]] = toFloor(ball);
    for (const { route, x, z } of people) {
      const last = route.length - 1, p = clamp(t * route.length, 0, last), k = Math.min(last - 1, Math.floor(p)), one = route[k].at, two = route[k + 1].at;
      [x[i], , z[i]] = toFloor([lerp(one[0], two[0], p - k), lerp(one[1], two[1], p - k)]);
    }
  }
  const ballAt = (s: number): [number, number] => [at(balls.x, s), at(balls.z, s)];

  // ---- Who has which job, and when that changes.
  const prior = !cut && before ? closes.get(before.action) : undefined, end: 1 | -1 = to.right === false ? -1 : 1, tip = !before && position <= 0;
  const turned = (hash(`official-post:${fixture.seed}:${frame?.period ?? 0}`) + (frame?.index ?? 0)) % 3, [, first] = ballAt(0);
  let posting: Posting = prior?.posting ?? {
    // The one who throws the ball up follows the play that comes of it. The other two are already on their sidelines.
    duties: tip && !cut ? end > 0 ? ['trail', 'lead', 'centre'] : ['trail', 'centre', 'lead'] : ([['lead', 'trail', 'centre'], ['centre', 'lead', 'trail'], ['trail', 'centre', 'lead']] as const)[turned],
    strong: tip && !cut ? end > 0 ? -1 : 1 : Math.abs(first) > 1 ? first > 0 ? 1 : -1 : turned === 1 ? 1 : -1, end,
  };
  if (to.right !== undefined && posting.end !== end) posting = changeEnds(posting);
  const shifts = [{ at: 0, posting }], signals: Signal[] = [];
  const shift = (when: number, next: Posting) => { posting = next; shifts.push({ at: when, posting }); };
  const call = (who: number, one: Call, begin: number, finish: number) => { if (finish > begin) signals.push({ who, call: one, from: begin, to: finish }); };
  const holder = (duty: Duty) => posting.duties.indexOf(duty);
  /** The referee whose part of the floor this is. The Lead has the area under the basket. */
  const nearest = ([x, z]: readonly [number, number]) => x * posting.end > 8.6 && Math.abs(z) < 4.4 ? holder('lead') : z * posting.strong >= 0 ? holder('trail') : holder('centre');

  const live = !!a && !isPause(a) && !['freeThrows', 'rebound'].includes(a.kind);
  if (live) {
    // The ball has to stay on the Centre's side before the Lead moves, and a shot sends everyone's eyes to the ring instead.
    for (let i = 0, since = -1; i * tick < launch; i++) {
      const u = balls.x[i] * posting.end, off = u > 2 && balls.z[i] * posting.strong < -1.2;
      if (!off) since = -1;
      else if (since < 0) since = i * tick;
      else if (i * tick - since > 1.8) { shift(i * tick, rotate(posting)); break; }
    }
  }
  let report: Report | undefined;
  /** What the contact may have been. The recording does not say. */
  const likely = (id: string, shooting: boolean): Contact => {
    const kinds: Contact[] = shooting ? ['hands', 'hands', 'blocking', 'pushing'] : ['checking', 'holding', 'blocking', 'pushing'];
    return kinds[hash(`official-contact:${id}:${frame?.index ?? 0}`) % kinds.length];
  };
  /** To the scorer's table: the number, what kind of contact it was, and what comes of it. Gives back when it is over. */
  const toTheTable = (who: number, side: 'home' | 'away', id: string, kind: Contact, closing: Call, begin: number) => {
    const steps = numberSteps(fixture.number(side, id), code), each = steps.length > 1 ? .66 : .9;
    let s = begin;
    for (const step of steps) { call(who, step, s, s + each - (steps.length > 1 ? .04 : .05)); s += each; }
    call(who, { name: 'contact', kind }, s, s + .9);
    call(who, closing, s + .95, s + 1.75);
    report = { who, from: begin - .7, to: s + 1.75 };
    shift(begin - .5, switchOut(posting, who));
    return s + 1.75;
  };
  const throwing = a?.kind === 'freeThrows', turns = throwing ? lineLayout(a.attempts).starts.map(start => clock.at(start)) : [];
  // Between two throws the Lead steps under the board, takes the ball and bounces it back.
  const serves = timing?.served ?? turns.slice(0, -1).map(start => { const from = start + atLine.routine + atLine.flight + atLine.take; return { from, to: from + atLine.hold }; });
  const serve = serves.length ? toFloor(serveSpot(to.right !== false), 1.22) : undefined;
  const target = a && to.tokens.find(token => token.side === to.attack && token.id === shooter(a))?.at, contested = target && toFloor(target);
  if (!a) call(0, { name: 'ball' }, 0, Infinity);
  else if (shot(a)) {
    const three = a.points === 3 || a.zone === 'corner' || a.zone === 'above', who = (contested?.[2] ?? 0) * posting.strong >= 0 ? holder('trail') : holder('centre');
    if (three) call(who, { name: 'attempt' }, launch + .05, arrival + (a.kind === 'make' ? .18 : .05));
    if (a.kind === 'make' && a.whistle) {
      // Fouled on the way up and it still went in: the basket stands and there is one throw to come. The whistle waits for the
      // ball to drop. Any earlier and the fist would say that the shot was good.
      const one: Call = { name: 'award', count: 1 }, whose = a.side === 'home' ? 'away' : 'home', landed = arrival + .75;
      call(who, { name: 'foul' }, arrival + .08, landed);
      const counts: Call | undefined = three ? { name: 'three' } : code === 'world' ? { name: 'two' } : code === 'college' ? { name: 'counts' } : undefined;
      if (counts) call(who, counts, landed + .05, landed + .75);
      call(who, one, landed + (counts ? .8 : .1), landed + 1.35);
      toTheTable(who, whose, a.whistle.by, likely(a.whistle.by, true), one, landed + 1.85);
    } else if (a.kind === 'make') {
      if (three) call(who, { name: 'three' }, arrival + .14, arrival + 1.5);
      else if (code === 'world') call(who, { name: 'two' }, arrival + .16, arrival + 1.2);
      shift(arrival + .3, changeEnds(posting));
    }
  } else if (a.kind === 'steal') shift(arrival + .2, changeEnds(posting));
  else if (a.kind === 'rebound' && !a.offensive) shift(launch + .2, changeEnds(posting));
  else if (heldUp(a)) {
    const who = nearest(contested ? [contested[0], contested[2]] : ballAt(launch));
    call(who, { name: 'foul' }, launch + .1, launch + 1.05);
    if (a.whistle) {
      // The attacker's own foul: no throws, and the ball goes the other way.
      const back: Call = { name: 'direction', toward: flip(posting.end), ...(code === 'world' && { fist: true }) };
      if (code === 'world') call(who, back, launch + 1.1, launch + 1.85);
      else { call(who, { name: 'contact', kind: 'charging' }, launch + 1.1, launch + 1.75); call(who, back, launch + 1.8, launch + 2.4); }
      const done = toTheTable(who, a.side, a.whistle.by, 'charging', back, launch + 2.5);
      shift(done, changeEnds(posting));
    } else {
      const shots = a.zone ? a.zone === 'corner' || a.zone === 'above' ? 3 : 2 : follows?.action.kind === 'freeThrows' ? 2 : 0;
      // A college side in the bonus may have one shot and earn a second, which has a signal of its own.
      const award: Call = !shots ? { name: 'spot' } : code === 'college' && !a.zone ? { name: 'bonus' } : { name: 'award', count: shots };
      call(who, award, launch + 1.1, launch + 1.85);
      toTheTable(who, a.side, a.playerId, likely(a.playerId, !!a.zone), shots ? award : { name: 'direction', toward: posting.end, kept: true }, launch + 2.5);
    }
  } else if (a.kind === 'turnover') {
    const who = nearest(toFloor(to.ball).filter((_, i) => i !== 1) as [number, number]);
    call(who, { name: 'stop' }, launch + .3, launch + 1.1);
    call(who, { name: 'direction', toward: flip(posting.end) }, launch + 1.15, launch + 2.1);
    shift(launch + 1.7, changeEnds(posting));
  } else if (throwing) {
    // A foul-out puts a substitution between the whistle and the line.
    let k = previous;
    while (frames[k]?.action.kind === 'substitution') k--;
    const attempts = a.attempts ?? 2, last = frames[k]?.action;
    // How many a bonus is worth is only known once the first has gone in, so nobody shows a number for one.
    const one = last?.kind === 'make' && !!last.whistle, given = last?.kind === 'foul' ? last : undefined;
    const known = one ? 1 : code !== 'college' || (given ? !!given.zone : attempts !== 1) ? given?.zone ? given.zone === 'corner' || given.zone === 'above' ? 3 : 2 : attempts : 0;
    // Before every throw the Lead shows how many are left, and in the world game the Centre holds the same number up until it is taken.
    turns.forEach((start, k) => {
      const left = Math.max(known, attempts) - k, final = k === turns.length - 1, goes = final ? launch : start + atLine.routine;
      if (left < 1 || (!known && !k)) return;
      if (k) call(holder('lead'), { name: 'throws', count: left }, serves[k - 1].to + .3, start + .75);
      else call(holder('lead'), { name: 'throws', count: left }, .2, Math.min(1.5, goes - .5));
      if (code === 'world') call(holder('centre'), { name: 'passive', count: left }, k ? start - .25 : .3, goes - .12);
    });
    if (throwsMade(a).at(-1)) shift(arrival + .3, changeEnds(posting));
  } else if (a.kind === 'substitution') {
    const who = [holder('trail'), holder('centre')].find(one => sideOf(posting, one) < 0) ?? holder('trail');
    if (code === 'world') call(who, { name: 'substitution' }, .1, .85);
    call(who, { name: 'beckon' }, code === 'world' ? .9 : .15, code === 'world' ? 2.3 : 1.55);
  }
  else if (a.kind === 'timeout') call(holder('trail'), { name: 'timeout' }, .15, 2.4);
  // Play that was stopped by a whistle starts again on a referee's hand.
  const stopped = before?.action.kind === 'turnover' || (before?.action.kind === 'foul' && !throwing) || (!!before && isPause(before.action));
  if (live && !cut && stopped) call(holder('trail'), { name: 'chop' }, 0, .8);

  // ---- Walking, running and standing.
  const opening = start ?? prior?.places, sizes = statures(fixture.seed), reaction = [.22, .3, .38], toss = !a || (tip && !cut && !start);
  const tossers = [[0, .44, Math.PI], [1.9, -6.9, 0], [-1.9, 6.9, Math.PI]];
  const postingAt = (s: number) => { let k = shifts.length - 1; while (k && shifts[k].at > s) k--; return shifts[k].posting; };
  const tracks: Track[] = [];
  for (const who of [0, 1, 2]) {
    const track: Track = { x: line(), z: line(), heading: line(), speed: line(), travel: line(), lean: line(), tilt: line(), stature: sizes[who], walk: undefined!, feet: undefined! };
    const vx = line(), vz = line(), [x0, z0] = post(postingAt(0).duties[who], postingAt(0), ballAt(0), throwing), held = opening?.[who];
    let x = held?.x ?? (toss ? tossers[who][0] : x0), z = held?.z ?? (toss ? tossers[who][1] : z0), heading = held?.heading ?? (toss ? tossers[who][2] : undefined);
    let dx = held ? Math.sin(held.heading + held.travel) * held.speed : 0, dz = held ? Math.cos(held.heading + held.travel) * held.speed : 0, still = !held || held.speed < .3, spin = 0, desk: [number, number] | undefined;
    for (let i = 0; i < count; i++) {
      const s = i * tick, now = postingAt(s - reaction[who]), duty = now.duties[who], seen = ballAt(s - .2), reporting = report?.who === who && s >= report.from && s < report.to;
      let [px, pz] = a ? post(duty, now, seen, throwing) : [x, z];
      if (serve && duty === 'lead' && s < serves.at(-1)!.to + .2) [px, pz] = serves.some(({ from, to }) => s > from - 1 && s < to + .2) ? [serve[0] + .4 * now.end, .1 * now.strong] : [14.25 * now.end, 1.5 * now.strong];
      if (reporting) {
        // Close enough to be seen by the table, never all the way to it.
        if (!desk) { const wx = x * .72 - x, wz = -5.6 - z, far = Math.hypot(wx, wz) || 1, go = Math.min(far, 4.6); desk = [x + wx / far * go, z + wz / far * go]; }
        [px, pz] = desk;
      } else if (report?.who === who && s < report.from && s > launch) [px, pz] = [x, z];
      // The benches empty and fill along that sideline while the game is stopped, so the crew keep to the floor.
      if (a && isPause(a)) pz = Math.max(pz, -3.6);
      const soon = Math.min(count - 1, i + 12);
      // A long run goes up the outside, clear of the players, and nobody stands where a player is about to be.
      if (Math.abs(px - x) > 6) pz = sideOf(now, who) * (duty === 'trail' ? 6.6 : 7.2);
      else if (duty !== 'lead' && !reporting) for (const person of people) {
        const near = 1.7 - Math.hypot(person.x[soon] - px, person.z[soon] - pz);
        if (near > 0) pz = Math.sign(pz) * Math.min(7.4, Math.abs(pz) + near * .9);
      }
      const ox = px - x, oz = pz - z, far = Math.hypot(ox, oz);
      if (still ? far > .85 : far < .16) still = !still;
      const top = far > 5 || seen[0] * now.end < 1 ? 6.3 : 3.1, pace = still ? 0 : Math.min(top, .75 + far * 1.15);
      let wx = far ? ox / far * pace : 0, wz = far ? oz / far * pace : 0;
      // Give way to anyone about to come through.
      for (const person of [...people, ...tracks]) for (const k of [i, soon]) {
        const ax = x + (k - i) * tick * dx * .6 - person.x[k], az = z + (k - i) * tick * dz * .6 - person.z[k], gap = Math.hypot(ax, az) || .01;
        if (gap < 1.35) { const push = (1.35 - gap) * 4.2; wx += ax / gap * push; wz += az / gap * push + (a && isPause(a) ? 1 : Math.sign(z || 1)) * push * .5; }
      }
      // However crowded it gets, there are people sitting past the sideline.
      const room = Math.max(0, 8.3 - Math.abs(z)) * 3;
      if (wz * z > 0 && Math.abs(wz) > room) wz = Math.sign(wz) * room;
      const change = Math.hypot(wx - dx, wz - dz), most = (Math.hypot(wx, wz) > Math.hypot(dx, dz) ? 5.2 : 7.5) * tick, keep = change > most ? most / change : 1;
      dx += (wx - dx) * keep; dz += (wz - dz) * keep;
      if (i) { x += dx * tick; z += dz * tick; }
      track.x[i] = x; track.z[i] = z; vx[i] = dx; vz[i] = dz;
      const speed = Math.hypot(dx, dz), asked = signals.find(({ who: one, from: begin, to: finish, call: { name } }) => one === who && (name === 'substitution' || name === 'beckon') && s >= begin - .2 && s < finish);
      // Eyes on the play: the ball and what is happening on the way to the basket. A call to the table is made facing it.
      const focus: [number, number] = reporting || asked ? [0, -9.4] : duty === 'lead' && seen[0] * now.end > 2 ? [lerp(seen[0], 12.4 * now.end, .35), seen[1] * .65] : a ? seen : [0, -9.4 * (who === 2 ? -1 : 1)];
      const fx = focus[0] - x, fz = focus[1] - z, near = Math.hypot(fx, fz) || 1, run = reporting ? ease(speed, 1.2, 2) : ease(speed, 2.1, 3.6);
      const wanted = Math.atan2(fx / near * (1 - run) + (speed ? dx / speed : 0) * run, fz / near * (1 - run) + (speed ? dz / speed : 0) * run);
      if (heading === undefined) heading = wanted;
      else if (a) for (let k = 0; k < 4; k++) { spin = clamp(spin + (wrap(wanted - heading) * 70 - spin * 15) * tick / 4, -7, 7); heading += spin * tick / 4; }
      track.heading[i] = heading; track.speed[i] = speed;
      track.travel[i] = speed > .15 ? wrap(Math.atan2(dx, dz) - heading) : i ? track.travel[i - 1] : 0;
    }
    for (let i = 0; i < count; i++) {
      const lo = Math.max(0, i - 4), hi = Math.min(count - 1, i + 4), ax = (vx[hi] - vx[lo]) / ((hi - lo) * tick), az = (vz[hi] - vz[lo]) / ((hi - lo) * tick), h = track.heading[i];
      track.lean[i] = clamp((vx[i] * Math.sin(h) + vz[i] * Math.cos(h)) * .02 + (ax * Math.sin(h) + az * Math.cos(h)) * .025, -.1, .24);
      track.tilt[i] = clamp((ax * Math.cos(h) - az * Math.sin(h)) * .02, -.12, .12);
    }
    const { stature } = track;
    track.walk = {
      seconds: (count - 1) * tick, stature, start: held?.feet, first: who % 2 ? 1 : 0,
      at: s => ({ x: at(track.x, s), z: at(track.z, s), heading: angleAt(track.heading, s), speed: at(track.speed, s), travel: angleAt(track.travel, s) }),
      wide: s => (.125 - .06 * ease(at(track.speed, s), 1, 4)) * stature / 2,
    };
    track.feet = planFeet(track.walk);
    tracks.push(track);
  }
  const plan: CrewPlan = { crew, seconds, tracks, shifts, signals, balls, report, start: opening, toss: !a, serves, serve };
  if (frame) closes.set(frame.action, { posting, places: officialsAt(plan, seconds + Math.min(tail, frame.beat?.whistle ?? .9)) });
  return plan;
}

/** The crew at a moment. `s` runs from 0 and on past the end of the play. */
export function officialsAt(plan: CrewPlan, s: number): Official[] {
  const { crew, tracks, shifts, signals, balls, report, start, toss, serves, serve } = plan;
  let k = shifts.length - 1;
  while (k && shifts[k].at > s) k--;
  const serving = serve && serves.find(({ from, to }) => s > from - .32 && s < to + .3);
  return tracks.map((track, who) => {
    const body = track.walk.at(s), own = signals.filter(signal => signal.who === who && s > signal.from && s < signal.to + .28), ahead: Vec = [Math.cos(body.heading), 0, Math.sin(body.heading)];
    const parts = own.map(({ call, from, to }) => ({ arms: armsFor(call, crew.code, s - from, ahead), weight: ease(s, from, from + .24) * (1 - ease(s, to, to + .28)) }));
    const left = start ? 1 - ease(s, 0, .3) : 0, desk = !!report && report.who === who && s >= report.from && s < report.to;
    let hold: Official['hold'];
    if (serving && shifts[k].posting.duties[who] === 'lead') {
      // Hands up to meet the ball, both on it while it is held, and a push after it as it goes.
      const fx = Math.sin(body.heading), fz = Math.cos(body.heading), push = ease(s, serving.to - .08, serving.to + .2), [x, y, z] = serve;
      const palm = (side: number): Vec => [x + fx * .3 * push - fz * .12 * side, y - .16 * push, z + fz * .3 * push + fx * .12 * side];
      hold = { left: palm(-1), right: palm(1), weight: ease(s, serving.from - .32, serving.from - .04) * (1 - ease(s, serving.to + .06, serving.to + .3)) };
    }
    const blend = (hand: 'left' | 'right'): Held | undefined => {
      const seen: { arm: Arm; weight: number }[] = parts.flatMap(({ arms, weight }) => arms[hand] && weight > .001 ? [{ arm: arms[hand], weight }] : []), then = left > .001 ? start?.[who].arms[hand] : undefined;
      if (then) seen.push({ arm: then, weight: then.weight * left });
      const total = seen.reduce((sum, { weight }) => sum + weight, 0);
      if (!total) return;
      const mean = (pick: (arm: Arm) => number) => seen.reduce((sum, { arm, weight }) => sum + pick(arm) * weight, 0) / total;
      const way = (key: 'upper' | 'lower' | 'palm') => [0, 1, 2].map(i => mean(arm => arm[key][i])) as Vec;
      return { upper: way('upper'), lower: way('lower'), palm: way('palm'), wrist: mean(arm => arm.wrist), weight: Math.min(1, total),
        hand: { fold: [0, 1, 2, 3, 4].map(i => mean(arm => arm.hand.fold[i])) as Arm['hand']['fold'], spread: mean(arm => arm.hand.spread) } };
    };
    return {
      who, duty: shifts[k].posting.duties[who], title: crew.titles[who], ...body, lean: at(track.lean, s), tilt: at(track.tilt, s), stature: track.stature,
      feet: { left: footAt(track.walk, track.feet[0], 0, s, 0), right: footAt(track.walk, track.feet[1], 1, s, 0) },
      look: toss && !who ? [0, 1.7, -4] : desk ? [0, 1.2, -9.4] : [at(balls.x, s), 1.3, at(balls.z, s)], arms: { left: blend('left'), right: blend('right') },
      reach: toss && !who ? [0, 1.32, 0] : undefined, signal: own.filter(signal => s < signal.to).at(-1), hold,
    };
  });
}
