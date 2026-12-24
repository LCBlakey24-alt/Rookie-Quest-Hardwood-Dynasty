import { courtPlan, parts, usablePlay, type Move, type Opening, type Part, type Pass, type PassStyle, type RecordedPlay } from './courtActions';
import { heldUp, type CourtAction } from './courtTape';
import { attackOf, marker, orient, rim, shot, shotSpots, type Point, type Scene, type Side, type Token } from './courtMotion';

// Directs ten players and a ball through a recorded play, in real seconds. The match says which play ran, who had which job,
// what the defence showed, what was chosen and how it ended; this file works out where everybody is while that happens. It
// starts from wherever the last play left the ten of them, brings the ball up, gets into the set and runs the play, and it
// lasts exactly as long as it is told to, unless that is less time than people can manage it in. Nothing here is random and
// nothing here is saved. A play always ends in the same picture, however it was reached, so stepping through a match and
// watching it agree.
//
// Everything is worked out attacking the right-hand basket in court units, 33 to the metre, and turned round at the end.

const unit = 928 / 28, tick = .05;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** A point this many units from `a` on the way to `b`. */
const towards = (a: Point, b: Point, units: number): Point => { const d = far(a, b) || 1; return [a[0] + (b[0] - a[0]) / d * units, a[1] + (b[1] - a[1]) / d * units]; };
const ease = (t: number, from: number, to: number) => { const p = clamp((t - from) / (to - from || 1), 0, 1); return p * p * (3 - 2 * p); };
const metresASecond = { walk: 1.7, slide: 2.1, jog: 3, dribble: 4.4, run: 5, drive: 5.4, cut: 5.8, sprint: 6.9 } as const;
type Pace = keyof typeof metresASecond | number;
const speedOf = (pace: Pace) => (typeof pace === 'number' ? pace : metresASecond[pace]) * unit;

/** What a player is doing, for bodies, hands and words. Attack: `run` up the floor, `space` out to keep a defender honest, `cut`,
 * `screen`, `roll` off a screen, `ball` in hand, `post` up, `shoot`, `crash` the glass, get `back`, throw it `inbound`. Defence:
 * `run` back, `onBall`, `deny` a pass, `help` off a player further away, `chase` round a screen, `closeOut` on a shooter,
 * go up to `block` it, `strip` it, hold a place in the `zone`, `guard` a player close to the ring or after the play, `boxOut`. */
export const deeds = ['run', 'space', 'cut', 'screen', 'roll', 'ball', 'post', 'shoot', 'crash', 'back', 'inbound', 'onBall', 'deny', 'help', 'chase', 'closeOut', 'block', 'strip', 'zone', 'guard', 'boxOut'] as const;
export type Deed = typeof deeds[number];

/** Somebody has the ball. `bounce` is when they are dribbling it. */
export type Touch = { id: string; from: number; to: number; bounce?: [number, number] };
export type Throw = { by: string; to: string; from: number; until: number; style: PassStyle };
export type Script = {
  /** How long the whole thing lasts, and when the ball is shot, lost or whistled dead. */
  seconds: number; launch: number;
  /** When the play itself starts, after the trip up the floor and any setting up. */
  begin: number;
  /** When a shot reaches the ring, a stolen ball the thief or a lost one the floor. */
  arrival: number;
  /** Positions every `step` seconds, by side and id, as pairs of numbers in the court's own space. */
  step: number; paths: ReadonlyMap<string, Float32Array>;
  touches: Touch[]; throws: Throw[];
  /** Players standing still for a team-mate to run off. */
  screens: { id: string; user: string; from: number; until: number }[];
  /** What each player is doing and when, by side and id: one after another, from the first second to the last. */
  deeds: ReadonlyMap<string, { what: Deed; from: number; until: number }[]>;
};

/** A drawn play the court can follow: both fives are known and on the floor, and the shot was taken from a recorded place. */
export function drawnPlay(action: CourtAction | undefined, tokens?: readonly Token[]): RecordedPlay | undefined {
  const { play } = action ?? {};
  if (action && play && tokens) {
    const attack = attackOf(action), here = (ids: readonly string[], attacking: boolean) => ids.every(id => tokens.some(t => t.id === id && (t.side === attack) === attacking));
    if (!here(play.five, true) || !here(play.guards, false)) return;
  }
  if (!action || !play || !usablePlay(play, play.five, play.guards) || (play.option !== undefined && !action.spot && shot(action))) return;
  if (shot(action)) return play.option === undefined ? undefined : play;
  return ['foul', 'steal', 'turnover'].includes(action.kind) ? play : undefined;
}

/** A steady number from 0 to 1 for a recorded play, so that two of the same kind do not look alike. */
export function chanceOf(action: CourtAction, salt = 0) {
  let n = 2166136261 ^ salt;
  for (const c of [action.playerId, action.secondaryId, action.handlerId, action.defenderId, action.spot, ...action.play?.five ?? []].join('|')) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return (Math.imul(n ^ n >>> 15, 2246822507) >>> 0) / 4294967296;
}

type Agenda = {
  play: RecordedPlay; action: CourtAction; places: Point[];
  /** The moves, passes and screens of the play and of the way out that was chosen, in one list. */
  moves: { who: number; at: number; to: Point; pace: Pace; via?: Point }[]; passes: { by: number; at: number; to: number; style: PassStyle }[];
  screens: { who: number; user: number; from: number; until: number }[];
  first: number; read: number; option?: number; spot?: Point; shooter: number;
  /** When the play stops by itself. A shot goes when the shooter has got there and has the ball. */
  stop?: number; thief?: number; fouler?: number; marker?: number;
  /** Who the match says came up with a missed or blocked shot, 0 to 4 in the attack and 5 to 9 in the defence. Nobody moves for it before the ball
   * has come off the ring. */
  board?: number;
};
/** Whoever has the ball next, when the court already knows. */
export type Board = { side: Side; id: string };

const flip = ([x, y]: Point): Point => [x, 546 - y];
const zoneCentre: Record<string, Point> = { rim: [863, 273], paint: [792, 273], mid: [734, 273], corner: [870, 496], above: [656, 273] };

function agendaOf(action: CourtAction, play: RecordedPlay, board?: Board): Agenda {
  const plan = courtPlan(play.id), option = play.option === undefined ? undefined : plan.options[play.option], at = (part: Part) => parts.indexOf(part);
  const branch = option ? option.at ?? plan.read : Infinity;
  const spot = option && (action.spot ? shotSpots[action.spot] : zoneCentre[action.zone ?? 'paint']);
  // The play is run on the side that takes the shooter to the recorded place by the shorter way.
  const last = option && [...plan.moves.filter(([who, when]) => who === option.by && when < branch), ...option.moves.filter(([who, , to]) => who === option.by && to !== 'shot')].at(-1);
  const natural = option && (last && last[2] !== 'shot' ? last[2] as Point : plan.starts[option.by] as Point);
  const near = spot && natural ? far(spot, natural) - far(spot, flip(natural)) : 0;
  const turned = Math.abs(near) > 24 ? near > 0 : chanceOf(action, 7) < .5;
  const place = (point: readonly [number, number]): Point => turned ? flip([point[0], point[1]]) : [point[0], point[1]];
  const line = ([who, when, to, pace, via]: Move, late = 0) => ({ who: at(who), at: when + late, to: to === 'shot' ? spot! : place(to), pace, ...(via && { via: place(via) }) });
  const pass = ([by, when, to, style]: Pass, late = 0) => ({ by: at(by), at: when + late, to: at(to), style: style ?? 'chest' });
  const agenda: Agenda = {
    play, action, places: parts.map(part => place(plan.starts[part])),
    moves: [...plan.moves.filter(move => move[1] < branch).map(move => line(move)), ...option?.moves.map(move => line(move, branch)) ?? []],
    passes: [...plan.passes.filter(row => row[1] < branch).map(row => pass(row)), ...option?.passes?.map(row => pass(row, branch)) ?? []],
    screens: plan.screens.filter(row => row[2] < branch).map(([who, user, from, until]) => ({ who: at(who), user: at(user), from, until: Math.min(until, branch + .2) })),
    first: play.id === 'putback' ? 1 : 0, read: branch === Infinity ? plan.read : branch, option: play.option, spot, shooter: option ? at(option.by) : 0,
    ...(marker(action) && play.guards.includes(marker(action)!) && { marker: play.guards.indexOf(marker(action)!) }),
    ...(board && (action.kind === 'miss' || action.kind === 'block') && { board: board.side === attackOf(action) ? play.five.indexOf(board.id) : 5 + play.guards.indexOf(board.id) }),
  };
  if (option && action.kind !== 'foul') return agenda;
  if (option) return { ...agenda, fouler: play.guards.indexOf(action.playerId) };
  // The ball is lost, or the whistle goes, while the lead still has it. If the first thing they do is pass, that is the pass.
  const release = Math.min(plan.read, ...plan.passes.filter(([by]) => by === 'lead').map(([, when]) => when)), wait = Math.max(0, 1.5 - release), stop = release + wait;
  const keep = <T extends { at: number }>(rows: T[]) => rows.map(row => ({ ...row, at: row.at + wait })).filter(row => row.at < stop);
  return { ...agenda, marker: undefined, stop, read: Infinity, moves: keep(agenda.moves), passes: [], screens: agenda.screens.map(row => ({ ...row, from: row.from + wait, until: row.until + wait })).filter(row => row.from < stop),
    ...(action.kind === 'steal' && { thief: play.guards.indexOf(action.playerId) }), ...(heldUp(action) && { fouler: play.guards.indexOf(marker(action)!) }) };
}

type Body = { x: number; y: number; vx: number; vy: number };
type Order = { to: Point; pace: number; via?: Point; still?: boolean };
/** Where everyone was and what had just happened. */
type Start = { bodies: Body[]; ball: Point; how: 'held' | 'net' | 'out' | 'loose'; holder?: number };
type Run = {
  bodies: Float32Array[]; begin: number; launch: number; end: number; arrival: number; touches: { who: number; from: number; to: number }[];
  throws: { by: number; to: number; from: number; until: number; style: PassStyle }[]; screens: { who: number; user: number; from: number; until: number }[]; warm: number;
  /** Where a missed or blocked shot comes down, when it is known who gets to it. */
  rest?: Point;
  /** What everybody was doing at each step, as places in `deeds`. */
  doing: number[][];
};

/** Seconds it takes to bring a ball this many court units away into somebody's hands. */
export const reaching = (units: number) => Math.max(.45, units / unit / 8.5);

/** Seconds a shot is in the air, the same as in the 3D hall. */
export const flightOf = (metres: number, rimShot: boolean, dunk = false) => dunk ? .05 : clamp(.3 + (rimShot ? Math.min(metres, 1.6) : metres) * .125, .42, 1.22);

const shell: Point[] = [[728, 214], [846, 273], [728, 332], [806, 146], [806, 400]];

function direct(agenda: Agenda, opening?: Start, budget?: number, known?: Run, unhurried = budget === undefined ? 0 : 1): Run {
  const { play, action } = agenda, hoop: Point = [rim[0], rim[1]];
  const breaking = play.id === 'fastBreak' || play.id === 'pressBreak';
  let { places } = agenda;
  const zone = action.defence === 'Zone', press = action.defence === 'Press';
  const bodies: Body[] = opening ? opening.bodies.map(body => ({ ...body })) : [];
  const history: number[][] = Array.from({ length: 10 }, () => []);
  const orders: (Order | undefined)[] = [], doing: number[][] = Array.from({ length: 10 }, () => []), task: Deed[] = Array(10).fill('run'), crashing: number[] = [];
  const touches: Run['touches'] = [], throws: Run['throws'] = [], screens: Run['screens'] = [];
  const assigned = [0, 1, 2, 3, 4], aim: Point[] = [];
  let now = 0, begin = Infinity, holder = -1, launch = Infinity, going = Infinity, outside = -1, fromBall: Point = [0, 0], follow: Run | undefined, chase: { who: number; to: Point } | undefined;
  const at = (i: number): Point => [bodies[i].x, bodies[i].y];
  const ballAt = (): Point => holder >= 0 ? at(holder) : fromBall;
  const order = (who: number, to: Point, pace: Pace, via?: Point, still?: boolean) => { orders[who] = { to, pace: speedOf(pace), ...(via && { via }), ...(still && { still }) }; };
  const give = (who: number) => { const open = touches.at(-1); if (open && open.to === Infinity) open.to = now; holder = who; if (who >= 0) touches.push({ who, from: now, to: Infinity }); };

  /** Nobody stands and watches. With the ball they rock from side to side on the dribble. Without it they step in to take
   * their defender with them and pop back out for the ball, each in their own time. */
  function idle(i: number): Point {
    const seed = chanceOf(action, i + 11), live = begin <= now, s = now - (live ? begin : 0) + seed * 7;
    if (i === holder) return [Math.sin(s * 1.5) * 9, Math.sin(s * 1.05 + 2) * 21];
    const busy = live && agenda.moves.some(row => row.who === i), size = live ? busy ? .4 : .8 : 1;
    const beat = (s / (2.7 + seed * 1.5)) % 1, cut = Math.sin(clamp(beat / .55, 0, 1) * Math.PI) ** 2 * 50 * size, me = orders[i]?.to ?? at(i);
    const inward = towards(me, i === 1 || far(me, hoop) < 130 ? [hoop[0] - 60, 546 - me[1]] : hoop, cut);
    return [inward[0] - me[0] + Math.sin(s * 1.3) * 9 * size, inward[1] - me[1] + Math.cos(s * 1.1) * 12 * size];
  }

  /** What an attacker is up to, from the order they were given and where they are. */
  function deed(i: number): Deed {
    const live = now >= begin, s = now - begin, wish = orders[i];
    if (now > launch - .02) return i === agenda.shooter && shot(action) ? 'shoot' : crashing.includes(i) ? 'crash' : shot(action) ? 'back' : 'space';
    if (i === outside) return 'inbound';
    const picks = live ? agenda.screens.filter(row => row.who === i) : [];
    if (picks.some(row => s > row.from - .25 && s < row.until + .05)) return 'screen';
    if (live && play.id === 'postUp' && i === 1 && far(at(i), hoop) < 175) return 'post';
    if (holder === i) return 'ball';
    if (!wish || far(at(i), wish.to) < 34 || wish.pace < 3.5 * unit) return !live && wish && far(at(i), wish.to) > 120 ? 'run' : 'space';
    return !live && far(at(i), wish.to) > 200 ? 'run' : picks.some(row => s >= row.until) ? 'roll' : 'cut';
  }

  /** Where a defender wants to be, from the player they have, the ball and the ring. */
  function post(j: number): Point {
    const say = (what: Deed, to: Point): Point => { task[j + 5] = what; return to; };
    const man = assigned[j], ball = ballAt(), when = now - begin, live = when >= 0;
    const plan = courtPlan(play.id), { look, option } = play, chosen = option === undefined ? undefined : plan.options[option];
    // While the attack is still coming, a team that is not pressing runs back and waits for where its player will be.
    const bringing = !live && !press, spotted = places[man], me = at(man);
    // They get back wide apart, each in the lane where their player will finish up, not in a crowd down the middle.
    const upfield = clamp(.6 + (me[0] - 100) / 900, .6, 1), p: Point = bringing && me[0] < spotted[0] - 60 ? [mix(me, spotted, upfield)[0], mix(me, spotted, Math.max(.9, upfield))[1]] : me;
    const range = far(p, hoop), shooting = now > launch - .02;
    if (shooting) {
      // The shot is up: find a body, get between it and the ring, then look for the ball.
      if (agenda.thief === j || agenda.fouler === j) return say(agenda.thief === j ? 'strip' : 'onBall', at(j));
      if (agenda.stop !== undefined) return say('guard', mix(p, hoop, .22));
      const inside = clamp((range - 90) / 260, .1, .55);
      if (action.kind === 'block' && agenda.marker === j && now < launch + .5) return say('block', towards(at(agenda.shooter), hoop, 34));
      return man === agenda.shooter && agenda.marker !== undefined && agenda.marker === j ? say('boxOut', towards(p, hoop, 34)) : range < 190 ? say('boxOut', towards(p, hoop, 30)) : say('guard', mix(p, hoop, inside));
    }
    const contest = agenda.marker === j && live && agenda.spot;
    if (contest) {
      // Whoever the match says challenged the shot comes to it, on time or a moment late.
      const target = agenda.shooter;
      // A blocker comes to where the shot will be, and is there when it goes up.
      if (action.kind === 'block' && when > agenda.read - .3) return say(launch < Infinity ? 'block' : 'closeOut', towards(far(at(target), agenda.spot!) < 60 ? at(target) : agenda.spot!, hoop, 27));
      const given = [...throws].reverse().find(row => row.to === target);
      const own = man === target, go = given ? given.from - begin + (play.cover === 'late' ? .28 : .05) : agenda.read + (play.cover === 'late' ? .7 : .45);
      if ((given || !own) && when > go && (holder === target || given)) return say((own && !given) || far(at(j + 5), at(target)) < 56 ? 'onBall' : 'closeOut', towards(at(target), hoop, clamp(far(at(target), hoop) * .55, 24, play.cover === 'late' ? 52 : 40)));
    }
    // Somebody else blocks it, so the shooter had already gone past the player who was guarding them.
    if (action.kind === 'block' && agenda.marker !== undefined && agenda.marker !== j && man === agenda.shooter && when > agenda.read - .1) return say('chase', towards(p, hoop, -32));
    if (agenda.fouler === j && live && when > (agenda.stop ?? agenda.read + .4) - .6) return say('onBall', towards(at(agenda.shooter), hoop, 26));
    if (agenda.thief === j && live && man !== 0 && when > agenda.stop! - .4) return say('strip', mix(p, at(0), .3));
    if (zone && !(breaking && !live)) {
      const slot = shell[j], side = (ball[1] - 273) / 220, ballRange = far(ball, hoop);
      const home: Point = [slot[0] + (j === 0 || j === 2 ? clamp(660 - ball[0], -30, 40) * -.35 : side * (slot[1] - 273) < 0 ? 22 : -6), slot[1] + side * (j === 1 ? 46 : j === 0 || j === 2 ? 58 : 34)];
      // The nearest of the five goes out to the ball. The others close the gaps behind.
      const out = shell.map((_, k) => k).sort((a, b) => far(shell[a], ball) - far(shell[b], ball))[0];
      return out === j && ballRange < 330 ? say('onBall', towards(ball, hoop, clamp(ballRange * .3, 30, 56))) : say(!live && far(at(j + 5), home) > 200 ? 'run' : 'zone', home);
    }
    const screen = agenda.screens.find(row => when > row.from - .15 && when < row.until + .55);
    const steps = live ? agenda.screens.find(row => row.who === j && when > row.from - .2 && when < agenda.read + .9) : undefined;
    if (steps && assigned[j] === j) {
      const user = at(steps.user), big = at(j);
      if (look === 'hedge' && when > steps.until - .55 && when < agenda.read + .35) return say('help', towards([user[0] + bodies[steps.user].vx * .3, user[1] + bodies[steps.user].vy * .3], hoop, 34));
      if (look === 'drop' || look === 'tag' || look === 'under' || look === 'cheat') return say('help', mix(mix(big, user, .35), hoop, .4));
    }
    const chased = live && screen && screen.user === j && assigned[j] === j;
    if (chased) {
      const pick = at(screen.who);
      if (look === 'under' && when > screen.from) return say('chase', towards(pick, hoop, 40));
      if (look === 'cheat' && when < screen.until) return say('chase', mix(towards(p, hoop, 34), pick, .3));
      if (look === 'overplay') return say('deny', mix(p, ball, .24));
      if (look === 'trail' || look === 'late') return say('chase', towards(p, [p[0] - bodies[man].vx, p[1] - bodies[man].vy], 30));
    }
    if (man === holder) {
      // On the ball: chest to chest between it and the ring, giving a step to somebody still a long way out.
      const pick = press ? 34 : clamp(36 + (range - 270) * .5, range < 130 ? 26 : 34, 150);
      return say(bringing && me[0] < 420 ? 'run' : 'onBall', towards(p, hoop, Math.min(pick, range * .55)));
    }
    const gap = far(p, ball), strong = clamp(1 - (gap - 170) / 190, 0, 1);
    if (range < 120) return say('guard', mix(towards(p, hoop, 24), ball, .06));
    const helping = live && chosen && (look === 'collapse' || look === 'tag') && holder >= 0 && far(ball, hoop) < 215 && now < launch;
    if (helping && (chosen.from ? man === agenda.shooter : j === agenda.marker) && !throws.some(row => row.to === agenda.shooter && row.from <= now && row.from >= begin)) return say('help', mix(ball, hoop, .42));
    if (look === 'overplay' && live && parts[man] === plan.reader && when < agenda.read + .4) return say('deny', mix(p, ball, .2));
    const danger = clamp((270 - far(ball, hoop)) / 150, 0, 1) * (look === 'single' ? .2 : 1);
    const sink = (press ? .1 : .16) + .2 * (1 - strong) + .1 * danger, shade = (press ? .16 : .1) + .1 * (1 - strong);
    return say(bringing && far(at(j + 5), p) > 170 ? 'run' : strong > .5 ? 'deny' : 'help', mix(mix(p, hoop, sink), ball, shade));
  }

  /** How close two players may come. A screen and its user brush shoulders, and so does a hand-off. */
  function room(i: number, j: number) {
    if ((i < 5) !== (j < 5)) return 27;
    if (i >= 5) return 36;
    const pair = (a: number, b: number) => (a === i && b === j) || (a === j && b === i), s = now - begin;
    return agenda.screens.some(row => s > row.from - .5 && s < row.until + .6 && pair(row.who, row.user)) || (s > -.6 && agenda.passes.some(row => row.style === 'hand' && s > row.at - .7 && s < row.at + .8 && pair(row.by, row.to))) ? 24 : 42;
  }

  function step() {
    const next = bodies.map(({ vx, vy }) => ({ vx, vy }));
    // A shooter on their way in is not to be stopped: whoever is in the way gives ground, and sooner or later is beaten.
    const ready = agenda.spot !== undefined && now > launch - .3 && now < launch + .45, planted = (i: number) => (i === agenda.shooter && (ready || (now >= begin && agenda.spot !== undefined && orders[i]?.to === agenda.spot && (far(at(i), agenda.spot) < 80 || now > going + 1.1)))) || (!follow && orders[i]?.still), were = bodies.map(({ x, y }) => ({ x, y }));
    for (let i = 0; i < 10; i++) {
      const body = bodies[i];
      if (follow) {
        // The play itself is always the same. Slip into it from wherever the trip has left them.
        const s = follow.begin + now - begin, [x, y] = position(follow.bodies[i], s), [u, v] = position(follow.bodies[i], s - tick), ex = x - body.x, ey = y - body.y, off = Math.hypot(ex, ey) || .001, catching = Math.min(off * 3.2, 3.6 * unit) / off;
        next[i].vx = (x - u) / tick + ex * catching; next[i].vy = (y - v) / tick + ey * catching;
        continue;
      }
      let to: Point, pace: number, push = 6.8 * unit, via = false;
      if (i < 5) {
        const wish = orders[i];
        if (wish?.via && far(at(i), wish.via) < 26) delete wish.via;
        via = !!wish?.via;
        const drift = !wish || wish.still || via || i === outside || (i === agenda.shooter && now >= begin && holder === i) ? [0, 0] : idle(i);
        const aimed = wish ? wish.via ?? wish.to : at(i);
        to = [aimed[0] + drift[0], aimed[1] + drift[1]];
        pace = wish?.pace ?? 1.2 * unit;
        if (far(at(i), aimed) < 20 && !via) pace = Math.min(pace, 1.6 * unit);
      } else {
        const j = i - 5, wish = chase?.who === i ? chase.to : post(j), look = play.look, live = now >= begin;
        // Feet follow the eyes a moment later, and later still for a defender who has lost the play.
        const slow = live && ((look === 'late' && (assigned[j] === agenda.shooter || j === 0)) || ((look === 'shift' || look === 'gap') && zone)) ? .34 : .13;
        aim[j] = aim[j] ? mix(aim[j], wish, 1 - Math.exp(-tick / slow)) : wish;
        const lively = chanceOf(action, i + 51), s = now * (1.5 + lively * .6) + lively * 9;
        to = [aim[j][0] + Math.sin(s) * 7, aim[j][1] + Math.cos(s * .83) * 9];
        pace = (agenda.marker === j && live ? 6.6 : far(at(i), to) > 150 ? 6.6 : 5.4) * unit; push = 8 * unit;
      }
      const dx = to[0] - body.x, dy = to[1] - body.y, left = Math.hypot(dx, dy) || .001;
      // Slow down in time to stop, unless this is only a corner to run round.
      const speed = via ? pace : Math.min(pace, Math.sqrt(2 * 5.5 * unit * left), left / .16);
      const ax = dx / left * speed - body.vx, ay = dy / left * speed - body.vy, change = Math.hypot(ax, ay) || .001, most = Math.min(change, push * tick);
      next[i].vx = body.vx + ax / change * most; next[i].vy = body.vy + ay / change * most;
    }
    // Shoulders: nobody walks through anybody. A screen, a box-out and a body on the ball are closer than the rest.
    for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) {
      const a = bodies[i], b = bodies[j], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || .01, least = room(i, j);
      if (d > least + 14) continue;
      const wa = planted(i) ? 0 : planted(j) ? 1 : .5, wb = planted(j) ? 0 : 1 - wa, press1 = clamp((least - d) * 7, 0, 2.4 * unit);
      // Two players on a collision course each step to the side.
      const vx = next[i].vx - next[j].vx, vy = next[i].vy - next[j].vy, closing = -(vx * dx + vy * dy) / d, side = Math.sign(dx * vy - dy * vx) || 1;
      const round = clamp(closing, 0, 5 * unit) * clamp((least + 14 - d) / 28, 0, 1) * .55;
      next[i].vx += (dx / d * press1 - dy / d * side * round) * wa * (planted(i) ? 0 : 1); next[i].vy += (dy / d * press1 + dx / d * side * round) * wa * (planted(i) ? 0 : 1);
      next[j].vx -= (dx / d * press1 - dy / d * side * round) * wb; next[j].vy -= (dy / d * press1 + dx / d * side * round) * wb;
    }
    for (let i = 0; i < 10; i++) {
      const body = bodies[i], out = i === outside, was = [body.vx, body.vy];
      const change = Math.hypot(next[i].vx - was[0], next[i].vy - was[1]), most = 10 * unit * tick, hold = change > most ? most / change : 1;
      body.vx = was[0] + (next[i].vx - was[0]) * hold; body.vy = was[1] + (next[i].vy - was[1]) * hold;
      const top = 7.6 * unit, v = Math.hypot(body.vx, body.vy);
      if (v > top) { body.vx *= top / v; body.vy *= top / v; }
      body.x += body.vx * tick; body.y += body.vy * tick;
      const [x0, x1, y0, y1] = out ? [16, 984, 12, 534] : [58, 942, 50, 496];
      // Step back over the line rather than jump back over it.
      if (body.x < x0) { body.x += Math.min(x0 - body.x, 2.6 * unit * tick); body.vx = Math.max(0, body.vx); } else if (body.x > x1) { body.x -= Math.min(body.x - x1, 2.6 * unit * tick); body.vx = Math.min(0, body.vx); }
      if (body.y < y0) { body.y += Math.min(y0 - body.y, 2.6 * unit * tick); body.vy = Math.max(0, body.vy); } else if (body.y > y1) { body.y -= Math.min(body.y - y1, 2.6 * unit * tick); body.vy = Math.min(0, body.vy); }
    }
    // Whoever is still in somebody's way gives ground, no faster than a shuffle.
    for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) {
      const a = bodies[i], b = bodies[j], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || .01, least = room(i, j);
      if (d >= least) continue;
      const move = Math.min(least - d, 2.4 * unit * tick), wa = planted(i) ? 0 : planted(j) ? 1 : .5, wb = planted(j) ? 0 : 1 - wa;
      a.x += dx / d * move * wa; a.y += dy / d * move * wa; b.x -= dx / d * move * wb; b.y -= dy / d * move * wb;
      const closing = Math.max(0, -((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / d);
      a.vx += dx / d * closing * wa; a.vy += dy / d * closing * wa; b.vx -= dx / d * closing * wb; b.vy -= dy / d * closing * wb;
    }
    // The shooter's feet go down exactly where the match recorded the shot.
    if (ready) { const body = bodies[agenda.shooter], w = Math.min(1, tick * 9); body.x += (agenda.spot![0] - body.x) * w; body.y += (agenda.spot![1] - body.y) * w; body.vx *= 1 - w; body.vy *= 1 - w; }
    bodies.forEach((body, i) => { const dx = body.x - were[i].x, dy = body.y - were[i].y, d = Math.hypot(dx, dy), most = 7.8 * unit * tick; if (d > most) { body.x = were[i].x + dx / d * most; body.y = were[i].y + dy / d * most; } });
    for (let i = 0; i < 10; i++) {
      const past = follow && Math.round((follow.begin + now - begin) / tick), what = past !== undefined ? follow!.doing[i][clamp(past, 0, follow!.doing[i].length - 1)] : deeds.indexOf(chase?.who === i ? 'crash' : i < 5 ? deed(i) : task[i]);
      doing[i].push(what);
    }
    now += tick;
    for (let i = 0; i < 10; i++) history[i].push(bodies[i].x, bodies[i].y);
  }
  const wait = (seconds: number, done?: () => boolean) => { for (let i = Math.round(seconds / tick); i > 0 && !done?.(); i--) step(); };
  /** Throws the ball and waits for it to get there. The defence moves while it is in the air. */
  const flight = (by: number, to: number, style: PassStyle) => {
    const lead1 = .3, target: Point = [bodies[to].x + bodies[to].vx * lead1, bodies[to].y + bodies[to].vy * lead1];
    return Math.max(tick * 3, Math.round((style === 'hand' ? .2 : clamp(far(at(by), target) / unit / (style === 'lob' ? 8.5 : style === 'bounce' ? 9.5 : 11.5) + .06, .2, 1.1)) / tick) * tick);
  };
  const pass = (to: number, style: PassStyle = 'chest') => {
    const by = holder, seconds = flight(by, to, style);
    fromBall = at(to); give(-1); throws.push({ by, to, from: now, until: now + seconds, style });
    holder = to; wait(seconds); holder = -1; give(to);
  };

  // --- Getting there -------------------------------------------------------------------------------------------------
  const set = (pace: Pace = 'jog', except: readonly number[] = []) => { for (let i = 0; i < 5; i++) if (!except.includes(i)) order(i, places[i], pace); };
  /** Running lanes: wings go wide, the first big runs at the ring, and nobody runs where the ball is going. */
  const lane = (i: number, pace: Pace) => {
    const me = at(i), to = places[i], long = to[0] - me[0] > 260, wide: Point = [me[0] + (to[0] - me[0]) * .55, to[1] < 200 ? 74 : to[1] > 346 ? 472 : to[1] + (to[1] < 273 ? -34 : 34)];
    order(i, to, pace, long && i ? wide : undefined);
  };
  const settled = (limit = 34) => places.every((place, i) => far(at(i), place) < limit);

  if (opening) {
    // The five who will attack start moving at once. How the ball comes to the lead depends on what just happened.
    const spare = budget ?? 0, hurry = breaking || play.when === 'early';
    const { how } = opening;
    // A break that starts past where it is drawn from carries on from there. Nobody runs back to begin it.
    const past = breaking && how === 'held' ? clamp(opening.bodies[opening.holder!].x - places[agenda.first][0], 0, 170) : 0;
    if (past) places = places.map(([x, y]) => [Math.min(x + past, 850), y]);
    fromBall = opening.ball;
    begin = Infinity;
    const start = agenda.first;
    const long = places[0][0] - Math.min(opening.ball[0], bodies[0].x) > 200;
    // Slack is spent the way teams spend it: walk it up first, then move the ball.
    const trip = Math.max(0, far(at(0), places[0]) / unit), brisk = trip / (breaking ? 6.2 : !unhurried ? 5.4 : hurry ? 4.6 : 4.2);
    const fetch = how === 'held' ? (opening.holder === start ? 0 : 1) : how === 'net' ? 2.6 : how === 'out' ? 2.4 : .7;
    let slack = Math.max(0, spare - brisk - fetch - (breaking ? 0 : .5));
    const stroll = long && !breaking ? Math.min(slack * .6, trip / 2.3 - brisk) * unhurried : 0;
    if (stroll > 0) slack -= stroll;
    const legs: Pace = breaking ? clamp(trip / Math.max(.5, spare - fetch || 1), budget === undefined ? 5.8 : 2.9, 5.8) : trip ? clamp(trip / (brisk + Math.max(0, stroll)), 1.9, 5.4) : 'jog';
    // The others get up the floor ahead of the ball, but nobody sprints when there is time to walk.
    const run: Pace = breaking ? clamp((legs as number) * 1.18, 3.4, 6.9) : typeof legs === 'number' ? clamp(legs * 1.25, 2.6, 6) : 3.8;
    for (let i = 1; i < 5; i++) lane(i, run);
    if (how === 'held' && opening.holder !== undefined) {
      give(opening.holder);
      if (opening.holder !== start) {
        // Look up, wait for the outlet to come free on the side, and give it.
        const passer = opening.holder, away = places[passer];
        order(passer, towards(at(passer), away, long ? 40 : 14), 'jog');
        order(start, long ? [clamp(bodies[passer].x + 130, 90, 700), clamp(bodies[passer].y + (bodies[start].y < bodies[passer].y ? -120 : 120), 80, 466)] : places[start], breaking ? 'run' : 'jog');
        wait(breaking ? .5 : .75, () => false);
        wait(1.4, () => far(at(start), at(passer)) < 300 && far(at(start), at(passer)) > 60);
        pass(start);
        lane(passer, run);
      }
    } else {
      // Dead ball: somebody goes to fetch it, steps over the line and throws it in to the lead.
      const net = how === 'net', side = opening.ball[1] < 273 ? -1 : 1;
      const line: Point = net ? [20, clamp(273 + side * 40, 60, 486)] : [clamp(opening.ball[0], 70, 900), side < 0 ? 15 : 531];
      const pick: Point = net ? [102, 273 + side * 6] : line;
      if (how === 'loose') { holder = start; wait(.6); holder = -1; give(start); }
      else {
        const helper = [1, 2, 3, 4].sort((a, b) => far(at(a), pick) - far(at(b), pick) + (net ? (a === 1 ? -60 : 0) - (b === 1 ? -60 : 0) : 0))[0];
        outside = helper;
        order(helper, pick, 'run');
        const meet: Point = net ? [clamp(line[0] + 125, 60, 300), clamp(273 + side * 105, 90, 456)] : [clamp(line[0] - 30, 90, 860), side < 0 ? 165 : 381];
        order(0, meet, 'jog');
        wait(.6);
        wait(4, () => far(at(helper), pick) < 26);
        // The defence walks away while the ball is dead and is set by the time it comes in.
        give(helper);
        if (net) { order(helper, line, 'jog'); wait(1.6, () => far(at(helper), line) < 16); }
        wait(1.6, () => far(at(0), meet) < 60 && far(at(0), at(helper)) < 260);
        wait(.25);
        pass(0);
        outside = -1;
        lane(helper, typeof run === 'number' ? clamp(run * 1.1, 3, 6) : run);
      }
    }
    // Bring it up.
    order(start, places[start], legs, long && !breaking ? [mix(at(start), places[start], .6)[0], clamp(mix(at(start), places[start], .5)[1] + (chanceOf(action, 3) - .5) * 120, 110, 436)] : undefined);
    for (let i = 0; i < 5; i++) if (orders[i] && holder !== i && far(at(i), places[i]) > 40 && !orders[i]!.via) lane(i, run);
    if (breaking) wait(9, () => bodies[start].x > places[start][0] - 24 || far(at(start), places[start]) < 40);
    else if (play.id === 'putback') wait(.1);
    else {
      wait(14, () => far(at(start), places[start]) < (unhurried ? 30 : 60) && places.filter((place, i) => far(at(i), place) < 60).length >= (unhurried ? 4 : 3));
      set('jog');
      if (budget !== undefined) {
        // What is left goes into the ball movement the match recorded, then into more of the same.
        const spend = () => budget - now;
        if (play.first && spend() > 5.4) { attemptFirst(); }
        if (play.opening && spend() > 3.4) work(play.opening);
        for (let n = 0; spend() > 3.6 && n < 9; n++) work((['swing', 'probe', 'through'] as const)[(n + Math.floor(chanceOf(action, 5) * 3)) % 3], n);
        wait(Math.max(0, spend()));
      } else wait(.3, () => settled());
    }
    // After a throw-in the ball is with the lead. If the play starts in somebody else's hands, it is passed to them.
    if (holder !== start) pass(start);
    if (budget !== undefined && now < budget) wait(budget - now);
  } else {
    // The picture a play is cut to: everybody in the set, the defence where the ball says.
    for (let i = 0; i < 5; i++) bodies.push({ x: places[i][0], y: places[i][1], vx: breaking ? 4.6 * unit : 0, vy: 0 });
    holder = agenda.first;
    for (let j = 0; j < 5; j++) bodies.push({ x: 0, y: 0, vx: breaking ? 5 * unit : 0, vy: 0 });
    const caught = play.look !== 'back';
    for (let j = 0; j < 5; j++) {
      const [x, y] = !breaking ? post(j) : play.id === 'pressBreak' ? towards(places[j], hoop, j ? 60 : 34)
        : j === 1 ? [760, 292] : j === 0 ? [caught ? 560 : 640, 236] : [places[j][0] + (caught ? -46 : 90), places[j][1] + (places[j][1] < 273 ? 34 : -34)];
      bodies[j + 5].x = x; bodies[j + 5].y = y;
    }
    holder = -1; give(agenda.first);
    if (!breaking) { set('jog'); wait(1.2); }
  }

  /** The play that was tried first: they get into it, the defence is there, and it comes back out. */
  function attemptFirst() {
    const plan = courtPlan(play.first!), turned = chanceOf(action, 9) < .5, place = (point: readonly [number, number]): Point => turned ? flip([point[0], point[1]]) : [point[0], point[1]], until = plan.read, start = now;
    parts.forEach((part, i) => order(i, place(plan.starts[part]), 'run'));
    wait(1.3, () => parts.every((part, i) => far(at(i), place(plan.starts[part])) < 40));
    const t0 = now;
    for (const [who, when, to, pace, via] of [...plan.moves].sort((a, b) => a[1] - b[1])) {
      if (to === 'shot' || when > until || now - start > 4.4) continue;
      wait(Math.max(0, when - (now - t0)));
      order(parts.indexOf(who), place(to), pace, via && place(via));
    }
    wait(Math.max(0, until - (now - t0)) + .25);
    order(0, places[0], 'dribble'); set('jog', [0]);
    wait(1.7, () => settled(40));
  }

  /** Honest work between the trip and the play: a swing and back, a cutter through the lane, or a look at the defence. */
  function work(kind: Opening, n = 0) {
    const plan = courtPlan(play.id), open = [2, 3, 4].filter(i => i !== holder && far(places[i], places[0]) < 285 && places[i][0] < 760).sort((a, b) => far(places[a], places[0]) - far(places[b], places[0]));
    const partner = plan.partner && n % 2 === 0 ? parts.indexOf(plan.partner) : open[n % Math.max(1, open.length)];
    if (kind === 'swing' && partner !== undefined && holder === 0) {
      const spot = places[partner];
      order(partner, mix(spot, places[0], .14), 'run'); wait(.45); pass(partner);
      order(0, [places[0][0] + 44, 273 - Math.sign(spot[1] - 273) * 52], 'run'); wait(.55);
      const weak = [3, 4, 2].find(i => i !== partner && far(places[i], places[partner]) > 220);
      if (weak !== undefined) order(weak, mix(places[weak], [760, 273], .3), 'run');
      wait(.35); order(0, places[0], 'run'); wait(.55); pass(0); set('jog'); wait(.6);
    } else if (kind === 'through') {
      const cutter = [2, 4, 3][n % 3], side = Math.sign(places[cutter][1] - 273) || 1;
      order(cutter, [826, 273 + side * 26], 'cut'); wait(.95);
      order(cutter, [862, 273 + side * 170], 'run'); order(0, mix(places[0], [660, 273 - side * 40], .6), 'jog'); wait(.95);
      order(cutter, places[cutter], 'run'); order(0, places[0], 'jog'); wait(1.4, () => settled(40));
    } else {
      const side = chanceOf(action, n + 21) < .5 ? -1 : 1;
      order(0, [728, clamp(places[0][1] + side * 58, 150, 396)], 'dribble'); wait(.9);
      for (const i of [2, 3, 4]) order(i, mix(places[i], at(0), -.06), 'jog');
      order(0, places[0], 'jog'); wait(1.5, () => settled(34)); set('jog'); wait(.3);
    }
  }

  // --- The play -----------------------------------------------------------------------------------------------------
  if (known && opening && !breaking) {
    // It starts once whoever has the ball in it, and whoever challenges the shot, can make it to their part at a human pace.
    const left = known.launch - known.begin, who = [...new Set([agenda.shooter, ...known.touches.map(row => row.who), ...(agenda.marker === undefined ? [] : [agenda.marker + 5])])];
    wait(2.6, () => who.every(i => far(at(i), position(known.bodies[i], known.begin)) < left * (i === agenda.shooter ? 1.5 : 2.6) * unit));
  }
  begin = now;
  const warm = opening ? 0 : now;
  if (!known) for (const screen of agenda.screens) screens.push({ who: screen.who, user: screen.user, from: begin + screen.from, until: begin + screen.until });
  if (known) {
    if (breaking && opening) {
      // Join the break at the point where it passes the ball, always before anything has come of it.
      const row = known.bodies[agenda.first], x = bodies[agenda.first].x, most = Math.min(agenda.read, agenda.stop ?? Infinity, known.launch - known.begin) * .85;
      let skip = 0;
      while (skip < most && position(row, known.begin + skip)[0] < x - 8) skip += tick;
      if (budget !== undefined) wait(budget + skip - now);
      begin = now;
      begin -= skip;
    }
    const shift = begin - known.begin, [now0, ...rest] = known.touches.filter(row => row.to > now - shift + 1e-6).map(row => ({ ...row, from: row.from + shift, to: row.to + shift }));
    if (holder !== now0.who) give(now0.who);
    touches.at(-1)!.to = now0.to; touches.push(...rest);
    screens.push(...known.screens.map(row => ({ ...row, from: row.from + shift, until: row.until + shift })));
    throws.push(...known.throws.map(row => ({ ...row, from: row.from + shift, until: row.until + shift })));
    follow = known; launch = known.launch + shift;
    wait(known.end + shift - now);
    return { bodies: history.map(row => Float32Array.from(row)), begin, launch, end: known.end + shift, arrival: known.arrival + shift, touches, throws, screens, doing, warm: 0 };
  }
  const moves = [...agenda.moves].sort((a, b) => a.at - b.at), passes = [...agenda.passes].sort((a, b) => a.at - b.at);
  const time = () => now - begin;
  let swapped = false, arriving: { to: number; at: number } | undefined, shooterMove = false;
  const swap = agenda.play.look === 'switch' ? agenda.screens[0] : undefined;
  const tail = (a: CourtAction) => heldUp(a) ? .95 : a.kind === 'steal' ? 1.15 : a.kind === 'turnover' ? 1.35 : 0;
  let quiet = 0;
  const releaseSoon = () => {
    if (agenda.stop !== undefined) { launch = begin + agenda.stop; return; }
    if (launch < Infinity || holder !== agenda.shooter || arriving || !shooterMove || passes.length) return;
    const target = agenda.spot!, left = far(at(agenda.shooter), target), v = Math.hypot(bodies[agenda.shooter].vx, bodies[agenda.shooter].vy) / unit, held = now - touches.at(-1)!.from;
    const close = far(target, hoop) < 145;
    // A shot that is blocked goes up with the blocker right there.
    if (action.kind === 'block' && agenda.marker !== undefined && far(at(agenda.marker + 5), at(agenda.shooter)) > 42 && now < going + 2.6) return;
    if (left < 14 && (close || v < 1.4)) quiet += tick;
    // A catch needs its moment: feet under the body, ball up. A drive goes up as soon as it gets there.
    if (quiet > 0 && held > (close ? .42 : .5)) launch = Math.round((now + (close ? .22 : .38)) / tick) * tick;
  };
  while (now < launch - 1e-6 && time() < 14) {
    while (moves[0] && moves[0].at <= time() + 1e-6) {
      const { who, to, pace, via } = moves.shift()!;
      order(who, to, pace, via && ([...via] as Point), agenda.screens.some(row => row.who === who && row.from > time() - .8 && time() < row.from));
      if (who === agenda.shooter && to === agenda.spot) { shooterMove = true; going = now; }
    }
    for (const screen of agenda.screens) if (orders[screen.who]?.still && time() > screen.until) orders[screen.who]!.still = false;
    if (swap && !swapped && time() > swap.until - .25) { [assigned[swap.who], assigned[swap.user]] = [swap.user, swap.who]; swapped = true; }
    if (passes[0] && passes[0].at <= time() + 1e-6 && !arriving && holder === passes[0].by) {
      const next = passes.shift()!, lasts = flight(next.by, next.to, next.style);
      give(-1); holder = next.to; throws.push({ by: next.by, to: next.to, from: now, until: now + lasts, style: next.style }); arriving = { to: next.to, at: now + lasts };
    }
    if (arriving && now >= arriving.at - 1e-6) { holder = -1; give(arriving.to); arriving = undefined; }
    releaseSoon();
    step();
  }
  if (launch === Infinity) launch = now;
  // --- After the ball has gone ----------------------------------------------------------------------------------------
  const open = touches.at(-1)!;
  open.to = launch;
  const metres = agenda.spot ? far(agenda.spot, hoop) / unit : 0;
  const victim = open.who;
  let arrival = launch, end: number;
  if (shot(action)) {
    arrival = action.kind === 'block' ? launch + .14 : launch + flightOf(metres, action.zone === 'rim', !!action.finish?.endsWith('Dunk'));
    end = launch + Math.ceil(Math.max(arrival - launch + .8, 1.3) / tick - 1e-6) * tick;
    // Two go to the glass from the far side, the rest get between the other team and their own basket.
    const others = [0, 1, 2, 3, 4].filter(i => i !== agenda.shooter), side = Math.sign((agenda.spot?.[1] ?? 273) - 273) || 1;
    const crash = [...others].sort((a, b) => far(at(a), hoop) - (a === 1 ? 90 : 0) - far(at(b), hoop) + (b === 1 ? 90 : 0)).slice(0, 2);
    crashing.push(...crash);
    wait(.1);
    others.forEach(i => {
      if (crash.includes(i)) order(i, crash.indexOf(i) ? [842, 273 + side * 52] : [858, 273 - side * 62], 'run');
      else if (bodies[i].x > 800) order(i, mix(at(i), [790, 273], .3), 'jog');
      else order(i, [clamp(bodies[i].x - 74, 590, 668), mix(at(i), [0, 273], .4)[1]], 'jog');
    });
    order(agenda.shooter, agenda.spot!, 'slide', undefined, true);
  } else {
    end = launch + tail(action);
    const thief = agenda.thief === undefined ? undefined : agenda.thief + 5;
    arrival = thief !== undefined ? launch + Math.max(.16, far(at(victim), at(thief)) / unit / 11) : action.kind === 'turnover' && !heldUp(action) ? launch + .55 : launch;
    for (let i = 0; i < 5; i++) order(i, heldUp(action) ? mix(at(i), places[i], .3) : mix(at(i), [560, 273], thief === undefined ? .05 : .16), thief === undefined ? 'walk' : 'run');
    order(victim, at(victim), 'slide');
  }
  const thief = agenda.thief;
  holder = shot(action) ? -1 : victim;
  if (holder < 0) fromBall = hoop;
  const last = end;
  let rest: Point | undefined;
  if (agenda.board !== undefined && agenda.board >= 0) {
    // It comes off the ring, or off the blocker's hand, towards whoever the match says got it, as far as they can reach in time. They go once it has.
    wait(arrival + .2 - now);
    const swat = action.kind === 'block', off = swat ? agenda.spot! : hoop;
    const who = agenda.board, me = at(who), away = far(me, off) / unit, out = clamp(away - clamp(away * .45, .4, 3), 1, swat ? 7.5 : 6) * unit, wide = (chanceOf(action, 41) - .5) * .5;
    const angle = Math.atan2(me[1] - off[1], Math.min(-20, me[0] - off[0])) + wide;
    rest = [clamp(off[0] + Math.cos(angle) * out, 600, 930), clamp(off[1] + Math.sin(angle) * out, 90, 456)];
    chase = { who, to: towards(rest, me, 16) };
    if (who < 5) order(who, chase.to, 'cut');
    wait(last - now);
  } else if (thief !== undefined) {
    // The thief goes: ball in hand, the other way.
    const self = thief + 5, from = at(self);
    while (now < last - 1e-6) { aim[thief] = [from[0] - 190 * ease(now, launch, last + .4), from[1]]; step(); }
  } else wait(last - now);
  return { bodies: history.map(row => Float32Array.from(row)), begin, launch, end: last, arrival, touches, throws, screens, doing, warm, ...(rest && { rest }) };
}

// --- Turning a run into a script the court can play ------------------------------------------------------------------------

type Canon = { agenda: Agenda; run: Run };
const canons = new WeakMap<CourtAction, Map<string, Canon>>();
function canonOf(action: CourtAction, play: RecordedPlay, board?: Board): Canon {
  const known = canons.get(action) ?? new Map<string, Canon>(), key = board ? board.side + board.id : '', seen = known.get(key);
  if (seen) return seen;
  const agenda = agendaOf(action, play, board), canon = { agenda, run: direct(agenda) };
  canons.set(action, known.set(key, canon));
  return canon;
}

const keys = (action: CourtAction, play: RecordedPlay) => {
  const attack = attackOf(action), defence: Side = attack === 'home' ? 'away' : 'home';
  return [...play.five.map(id => ({ side: attack, id })), ...play.guards.map(id => ({ side: defence, id }))];
};
const position = (row: Float32Array, seconds: number): Point => {
  const last = row.length / 2 - 1, p = clamp(seconds / tick, 0, last), i = Math.min(last - 1, Math.floor(p)), f = p - i;
  return [row[i * 2] + (row[i * 2 + 2] - row[i * 2]) * f, row[i * 2 + 1] + (row[i * 2 + 3] - row[i * 2 + 1]) * f];
};

/** The dead stop: where the ball comes to rest, in the attacking frame. The same for everybody who asks. */
function restingBall({ agenda, run }: Canon): Point {
  const { action } = agenda, bodies = run.bodies.map(row => position(row, run.end - tick));
  if (action.kind === 'make') return [rim[0], rim[1]];
  if (run.rest) return run.rest;
  if (action.kind === 'miss') {
    // Long shots come off long. Most go to the far side of the ring.
    const spot = agenda.spot!, long = far(spot, rim) / unit, roll = chanceOf(action, 31), out = (1.1 + long * .16 + roll * .7) * unit, side = Math.sign(273 - spot[1]) || (roll < .5 ? 1 : -1);
    const angle = (chanceOf(action, 37) < .74 ? 1 : -1) * side * (.35 + chanceOf(action, 41) * .75);
    return [clamp(rim[0] - Math.cos(angle) * out, 700, 930), clamp(rim[1] + Math.sin(angle) * out, 120, 426)];
  }
  const held = heldUp(action);
  if (action.kind === 'turnover' && !held) {
    const [x, y] = position(run.bodies[0], run.launch), side = y < 273 ? -1 : 1;
    return [clamp(x + 90 + chanceOf(action, 43) * 70, 90, 900), side < 0 ? 14 : 532];
  }
  const holder = held ? run.touches.at(-1)!.who : 5 + agenda.play.guards.indexOf(action.playerId);
  return [bodies[holder][0] + (held ? 24 : -24), bodies[holder][1] - 10];
}

const breaks = (play: RecordedPlay) => play.id === 'fastBreak' || play.id === 'pressBreak';
/** The ten as the picture cuts to them. A break with time on the clock is joined further back up the floor. */
function setOf({ agenda, run }: Canon, given = 0): Point[] {
  const spots = run.bodies.map(row => position(row, run.warm - tick)), extra = given - (run.end - run.warm);
  if (!breaks(agenda.play) || extra < .4) return spots;
  const back = Math.min(extra * 4.6 * unit, spots[agenda.first][0] - 110);
  return spots.map(([x, y], i) => [clamp(x - back * (i < 5 ? 1 : .86), 80 + i * 9, 942), y]);
}

/** The last picture of a drawn play and the picture it is cut to. Neither depends on what came before. */
export function drawnScene(action: CourtAction, play: RecordedPlay, right: boolean, moment: 'set' | 'end', { seconds: given, board }: { seconds?: number; board?: Board } = {}): Pick<Scene, 'tokens' | 'ball'> {
  const canon = canonOf(action, play, board), { run, agenda } = canon, set = moment === 'set' ? setOf(canon, given) : undefined;
  const exact = finishing(canon);
  const tokens = keys(action, play).map((key, i): Token => {
    const still = i === agenda.shooter && exact, [x, y] = position(run.bodies[i], run.end - tick), [u, v] = position(run.bodies[i], run.end - tick * 3), way = right ? .5 / tick : -.5 / tick;
    return { ...key, at: orient(set ? set[i] : still ? exact : [x, y], right), ...(!set && !still && Math.hypot(x - u, y - v) > 3 && { going: [(x - u) * way, (y - v) * way] as Point }) };
  });
  const ball: Point = set ? [set[agenda.first][0] + 24, set[agenda.first][1] - 10] : restingBall(canon);
  return { tokens, ball: orient(ball, right) };
}
/** A shot is taken from exactly where the match recorded it. */
const finishing = ({ agenda }: Canon) => shot(agenda.action) ? agenda.spot : undefined;

/** Reads a finished picture as the start of the next play. */
function openingOf(action: CourtAction, play: RecordedPlay, from: Scene, right: boolean): Start | undefined {
  const people = keys(action, play), bodies: Body[] = [];
  for (const { side, id } of people) {
    const token = from.tokens.find(t => t.side === side && t.id === id);
    if (!token) return;
    const [x, y] = orient(token.at, right);
    const [vx, vy] = token.going ?? [0, 0], way = right ? 1 : -1;
    bodies.push({ x, y, vx: vx * way, vy: vy * way });
  }
  const ball = orient(from.ball, right), kind = from.action?.kind;
  if (ball[0] === 1000 - rim[0] && ball[1] === rim[1]) return { bodies, ball, how: 'net' };
  if (kind === 'rebound' || kind === 'steal' || kind === 'block') {
    const holder = people.findIndex(({ id, side }) => id === from.action!.playerId && side === from.action!.side);
    if (holder >= 0 && holder < 5) return { bodies, ball, how: 'held', holder };
  }
  if (!from.action) return { bodies, ball, how: 'loose' };
  return { bodies, ball, how: 'out' };
}

export function scriptOf(from: Scene, to: Scene, play: RecordedPlay): Script {
  const action = to.action!, right = !!to.right, canon = canonOf(action, play, to.board), { agenda } = canon, base = canon.run, core = base.end - base.warm;
  const opening = from.set ? undefined : openingOf(action, play, from, right);
  let run = base, start = base.warm;
  if (opening) {
    const budget = to.seconds === undefined ? undefined : to.seconds - core;
    run = direct(agenda, opening, budget, base); start = 0;
    // They took too long about it: the same trip again with less of a stroll, down to the quickest there is.
    for (const brisk of [.45, 0]) if (budget !== undefined && run.begin > budget + .06) run = direct(agenda, opening, budget, base, brisk);
  }
  else if (to.seconds !== undefined && to.seconds > core + .4 && play.id !== 'putback') {
    // Cut to a set with time on the clock: they work the ball before they run the play.
    const spots = setOf(canon, to.seconds);
    run = direct(agenda, { bodies: spots.map(([x, y]) => ({ x, y, vx: 0, vy: 0 })), ball: spots[agenda.first], how: 'held', holder: agenda.first }, to.seconds - core, base); start = 0;
  }
  const seconds = run.end - start, step = tick, count = Math.round(seconds / step), people = keys(action, play), shift = (row: Float32Array) => (s: number) => position(row, s + start - tick);
  const exact = finishing(canon), launch = run.launch - start, begin = run.begin - start;
  const paths = new Map<string, Float32Array>();
  people.forEach(({ side, id }, i) => {
    const where = shift(run.bodies[i]), goal = i === agenda.shooter && exact ? exact : position(base.bodies[i], base.end - tick), reached = where(seconds);
    const path = new Float32Array((count + 1) * 2), first: Point | undefined = opening ? [opening.bodies[i].x, opening.bodies[i].y] : start ? undefined : orient(from.tokens.find(t => t.side === side && t.id === id)?.at ?? orient(where(0), right), right);
    // The last strides carry any small difference to exactly where the match says this play ends.
    const nudge: Point = [goal[0] - reached[0], goal[1] - reached[1]], shooter = i === agenda.shooter ? exact : undefined, settle: [number, number] = shooter ? [Math.max(begin, launch - 1.1), launch - .1] : [begin, seconds - .1];
    const planted = shooter ? where(launch) : undefined, off: Point = shooter && planted ? [shooter[0] - planted[0], shooter[1] - planted[1]] : nudge;
    for (let k = 0; k <= count; k++) {
      const s = k * step, now = k === 0 && first ? first : where(s), w = ease(s, ...settle);
      const near: Point = [now[0] + off[0] * w, now[1] + off[1] * w], p = shooter ? mix(near, shooter, ease(s, launch - .4, launch - .02)) : near;
      const [x, y] = k === count ? orient(goal, right) : orient(p, right);
      path[k * 2] = x; path[k * 2 + 1] = y;
    }
    // A body has weight: no turn is sharper than about a fifth of a second.
    for (let pass = 0; pass < 2; pass++) {
      const was = path.slice();
      for (let k = 1; k < count; k++) {
        const span = Math.min(2, k, count - k);
        let x = 0, y = 0;
        for (let m = k - span; m <= k + span; m++) { x += was[m * 2]; y += was[m * 2 + 1]; }
        path[k * 2] = x / (span * 2 + 1); path[k * 2 + 1] = y / (span * 2 + 1);
      }
    }
    paths.set(side + id, path);
  });
  const id = (who: number) => people[who].id, cut = (s: number) => Math.max(0, s - start);
  const touches = run.touches.filter(row => row.to > start + 1e-6).map(({ who, from: a, to: b }): Touch => ({ id: id(who), from: cut(a), to: Math.min(cut(b), launch) }));
  touches.forEach((touch, n) => { touch.bounce = dribbling(paths.get(attackOf(action) + touch.id)!, step, touch, n === touches.length - 1, action, n === 0 && !!from.set); });
  return { seconds, launch, begin, arrival: run.arrival - start, step, paths, touches,
    throws: run.throws.filter(row => row.until > start).map(({ by, to: who, from: a, until, style }) => ({ by: id(by), to: id(who), from: cut(a), until: cut(until), style })),
    screens: run.screens.map(({ who, user, from: a, until }) => ({ id: id(who), user: id(user), from: cut(a), until: cut(until) })),
    deeds: new Map(people.map(({ side, id: name }, i) => [side + name, told(run.doing[i], Math.round(start / tick), seconds, i === agenda.shooter && shot(action) ? launch : undefined)])) };
}

/** What one player did, as a list of stretches. A change that lasts less than a fifth of a second is not worth telling. */
function told(doing: readonly number[], skip: number, seconds: number, launch?: number) {
  const rows: { what: Deed; from: number; until: number }[] = [];
  for (let k = skip; k < doing.length; k++) {
    const from = (k - skip) * tick, what = launch !== undefined && from > launch - .66 ? 'shoot' : deeds[doing[k]], last = rows.at(-1);
    if (last && (last.what === what || last.until - last.from < .2)) { last.what = what; last.until = from + tick; if (rows.at(-2)?.what === what) { rows.at(-2)!.until = last.until; rows.pop(); } }
    else rows.push({ what, from, until: from + tick });
  }
  if (rows.length) rows.at(-1)!.until = seconds;
  return rows;
}
/** What a player is doing after this many seconds. */
export const deedAt = (script: Script, key: string, seconds: number): Deed | undefined => { const rows = script.deeds.get(key); return rows?.find(row => seconds < row.until)?.what ?? rows?.at(-1)?.what; };

/** A player gets one dribble in each touch: it starts with the first real step and ends when the ball is picked up. */
function dribbling(path: Float32Array, step: number, { from, to }: Touch, last: boolean, action: CourtAction, live: boolean): [number, number] | undefined {
  const gather = to - (last && shot(action) ? .66 : .22), speed = (s: number) => {
    const i = clamp(Math.round(s / step), 1, path.length / 2 - 2);
    return Math.hypot(path[i * 2 + 2] - path[i * 2 - 2], path[i * 2 + 3] - path[i * 2 - 1]) / unit / (2 * step);
  };
  let start = live ? from : Infinity;
  for (let s = from + .1; s < gather - .3 && start === Infinity; s += step) if (speed(s) > 1.5 && speed(s + .25) > 1.5) start = s;
  return gather - start > .35 ? [start, gather] : undefined;
}

/** The play on the 0 to 1 line that animations and cues use. The trip up the floor takes a smaller share of it than of the
 * seconds, so that a quick look at a play spends its time on the play. */
export type ScriptClock = { of: (seconds: number) => number; at: (t: number) => number };
const lines = new WeakMap<Script, ScriptClock>();
export function scriptClock(script: Script): ScriptClock {
  const seen = lines.get(script);
  if (seen) return seen;
  const { seconds, begin } = script, count = Math.max(40, Math.round(seconds * 8)), total = [0];
  for (let i = 0; i < count; i++) total.push(total[i] + .4 + .6 * ease((i + .5) / count * seconds, begin - 2, begin));
  const whole = total[count];
  const of = (s: number) => { const p = clamp(s / seconds, 0, 1) * count, i = Math.min(count - 1, Math.floor(p)); return (total[i] + (total[i + 1] - total[i]) * (p - i)) / whole; };
  const at = (t: number) => {
    const goal = clamp(t, 0, 1) * whole;
    let low = 0, high = count;
    while (high - low > 1) { const middle = (low + high) >> 1; if (total[middle] <= goal) low = middle; else high = middle; }
    return (low + (goal - total[low]) / (total[high] - total[low])) / count * seconds;
  };
  const clock = { of, at };
  lines.set(script, clock);
  return clock;
}
/** Where a player is after this many seconds, in court units. */
export function scriptPoint(script: Script, key: string, seconds: number): Point {
  const path = script.paths.get(key)!, last = path.length / 2 - 1, p = clamp(seconds / script.step, 0, last), i = Math.min(last - 1, Math.floor(p)), f = p - i;
  return [path[i * 2] + (path[i * 2 + 2] - path[i * 2]) * f, path[i * 2 + 1] + (path[i * 2 + 3] - path[i * 2 + 1]) * f];
}

const scripts = new WeakMap<Scene, { from: Scene; script: Script }>();
/** The script for a play, or nothing when the match never recorded one and the court has to draw a likely route itself. */
export function drawnScript(from: Scene, to: Scene): Script | undefined {
  const seen = scripts.get(to);
  if (seen?.from === from) return seen.script;
  const play = to.attack && drawnPlay(to.action, to.tokens);
  if (!play) return;
  const script = scriptOf(from, to, play);
  scripts.set(to, { from, script });
  return script;
}
/** The script a play was last given, for a caller that only knows how it ends. */
export const latestScript = (to: Scene) => scripts.get(to)?.script;
