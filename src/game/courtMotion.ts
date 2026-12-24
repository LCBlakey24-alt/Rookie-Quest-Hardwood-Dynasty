import { playerSignature } from './courtBroadcast';
import { linesFor, perMetre, type Lines } from './courtLines';
import type { CourtSpotId } from './courtSkills';
import { endsInTheNet, heldUp, isPause, throwsMade, type CourtAction, type CourtFrame } from './courtTape';
import type { ShotZone } from './playerSkills';
import { drawnPlay, drawnScene, drawnScript, latestScript, reaching, scriptClock, scriptPoint, type Board, type Script } from './courtScript';
import { usablePlay } from './courtActions';

export type Side = 'home' | 'away';
export type Point = [number, number];
export type Token = { id: string; side: Side; at: Point; /** Units a second they are still moving at, where a play ends on the run. */ going?: Point;
  /** Where they came on from, for somebody who was not on the floor before. */ from?: Point };
export type Scene = {
  tokens: Token[]; ball: Point; attack?: Side;
  /** Players on their way off, with where they are going. They are not in the next picture. */
  leaving?: Token[];
  action?: CourtAction; right?: boolean;
  /** How long the play that ends in this picture has to last. Without it a play takes the time it needs. */
  seconds?: number;
  /** Who comes up with this miss, so that the ball can come down where they are. */
  board?: Board;
  /** A rebound close to where the last picture left everybody. */
  step?: true;
  /** The picture a drawn play is cut to: everybody is in their place and the ball is with whoever starts it. */
  set?: true;
};
type Fives = Pick<CourtFrame, Side>;

// All geometry is in CourtFloor's 1000 × 546 space. These are centres of
// recorded shot zones. Off-ball paths and spacing are schematic.
export const shotSpots: Record<CourtSpotId, Point> = {
  rimLeft: [881,232], rimCentre: [863,273], rimRight: [881,314],
  paintLeftBlock: [836,209], paintLeftLane: [787,229], paintCentre: [792,273],
  paintRightLane: [787,317], paintRightBlock: [836,337],
  midLeftBaseline: [868,123], midLeftElbow: [750,191], midCentre: [734,273],
  midRightElbow: [750,355], midRightBaseline: [868,423],
  threeLeftCorner: [870,50], threeLeftWing: [710,127], threeTop: [656,273],
  threeRightWing: [710,419], threeRightCorner: [870,496],
};
const zones: Record<ShotZone, CourtSpotId> = {
  rim:'rimCentre', paint:'paintCentre', mid:'midCentre', corner:'threeLeftCorner', above:'threeTop',
};
const sides: Side[] = ['home', 'away'];
const other = (side: Side) => side === 'home' ? 'away' : 'home';
export const orient = ([x,y]: Point, right: boolean): Point => right ? [x,y] : [1000-x,546-y];
const distance = (a: Point, b: Point) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix = (a: Point, b: Point, t: number): Point => t === 1 ? b : [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export const rim: Point = [912,273];
const jump = { shot:12, contest:9, rebound:11 };
const contestDelay = .048;
export const reboundCatch = .73;

export function tipScene(fives: Fives): Scene {
  const ready: Point[] = [[248,273],[396,117],[411,433],[480,193],[464,273]];
  return {
    tokens: sides.flatMap(side => fives[side].map((id,i) => ({ id, side, at: orient(ready[i], side === 'home') }))),
    ball: [500,273],
  };
}

export function attackOf(action: CourtAction): Side {
  const defending = ['block','steal','foul'].includes(action.kind) || (action.kind === 'rebound' && !action.offensive);
  return defending ? other(action.side) : action.side;
}

// Keep the recorded shooter fixed. Find the nearest open space for other
// players so a help defender never covers the ball carrier's marker.
function space(point: Point, tokens: Token[]): Point {
  const open = (p: Point) => p[0] >= 510 && p[0] <= 938 && p[1] >= 50 && p[1] <= 496 &&
    distance(p, rim) >= 33 && tokens.every(t => distance(t.at, p) >= 53);
  if (open(point)) return point;
  for (let r = 18; r <= 360; r += 18) {
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8;
      const candidate: Point = [point[0]+Math.cos(angle)*r,point[1]+Math.sin(angle)*r];
      if (open(candidate)) return candidate;
    }
  }
  return point;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const shooter = (a: CourtAction) => a.side === attackOf(a) ? a.playerId : a.secondaryId;
export const carrier = (a: CourtAction) => a.assistId ?? a.handlerId ?? shooter(a);
const atHand = (p: Point, right: boolean): Point => [p[0] + (right ? 24 : -24), p[1] - 10];
export const shot = (a: CourtAction) => a.kind === 'make' || a.kind === 'miss' || a.kind === 'block';
export const marker = (a: CourtAction) => a.side === attackOf(a) ? a.defenderId : a.playerId;

/** Between the scorer's table and the bench, where a side's players come and go. It is off the floor, level with the chairs. */
const gate = (side: Side, i: number): Point => [500 + (side === 'home' ? -1 : 1) * (104 + i * 17), -46];
/** Where a side stands with its coach at a timeout: on the sideline in front of its own bench. The coach is in the gap of the ring. */
export const huddle = (side: Side): Point => [side === 'home' ? 298 : 702, 24];
const huddleRoom = 38;
export const coachAt = (side: Side): Point => [huddle(side)[0], huddle(side)[1] - huddleRoom - 2];

/** A stopped game, in seconds: how long everybody takes to get where they are going, and then the talk at a timeout. A real
 * minute round the coach would be a long time to watch. */
export function pauseLayout(from: Scene, to: Scene) {
  const far = Math.max(0, ...[...to.tokens, ...to.leaving ?? []].map(token => distance(from.tokens.find(t => t.side === token.side && t.id === token.id)?.at ?? token.from ?? token.at, token.at) / perMetre));
  // They change over at a jog. Nobody sprints with the clock stopped.
  const walk = clamp(far / 2.7, 1.6, 6);
  return { walk, seconds: walk + (to.action?.kind === 'timeout' ? 4.2 : 0) };
}

/** Who has gone off since the last picture, and the way out for each of them. */
const goingOff = (frame: CourtFrame, previous: Scene) => sides.flatMap(side => previous.tokens.filter(t => t.side === side && !frame[side].includes(t.id))
  .map((token, i): Token => ({ id: token.id, side, at: gate(side, i) })));

// These stoppages do not send the other nine players back to the centre circle.
function substitute(frame: CourtFrame, previous: Scene): Scene {
  const retained = previous.tokens.filter(t => frame[t.side].includes(t.id));
  const entering = sides.flatMap(side => {
    const off = previous.tokens.filter(t => t.side === side && !frame[side].includes(t.id));
    return frame[side].filter(id => !retained.some(t => t.id === id && t.side === side))
      .map((id,i): Token => ({ id, side, at:off[i]?.at ?? [side === 'home' ? 410 : 590, 496], from: gate(side, off.length + i) }));
  });
  return { ...previous, action:frame.action, tokens:[...retained, ...entering].map(token => ({ ...token, going: undefined })), leaving: goingOff(frame, previous) };
}

/** Both sides round their coaches. Everybody takes the place in the ring nearest to the side they come from, and the gap towards the bench is the coach's. */
function timeoutScene(frame: CourtFrame, previous?: Scene): Scene {
  const was = (side: Side, id: string) => previous?.tokens.find(t => t.side === side && t.id === id)?.at;
  const tokens = sides.flatMap(side => {
    const [x, y] = huddle(side), places = [58, 119, 180, 241, 302].slice(0, frame[side].length).map(turn => {
      const angle = turn * Math.PI / 180;
      return [x + Math.sin(angle) * huddleRoom, y - Math.cos(angle) * huddleRoom] as Point;
    }).sort((a, b) => a[0] - b[0]);
    const fresh = frame[side].filter(id => previous && !was(side, id)), on = [...frame[side]].sort((a, b) => (was(side, a)?.[0] ?? gate(side, 0)[0]) - (was(side, b)?.[0] ?? gate(side, 0)[0]));
    return on.map((id, i): Token => ({ id, side, at: places[i], ...(fresh.includes(id) && { from: gate(side, 5 + fresh.indexOf(id)) }) }));
  });
  return { ...(previous?.right !== undefined && { right: previous.right }), ball: previous?.ball ?? [500, 273], action: frame.action, tokens, leaving: previous ? goingOff(frame, previous) : [] };
}

/** Where everybody stands for a free throw. The places beside the lane belong to one side or the other, nearest the ring to the
 * defence, and are where that rule book marks them. The other players wait behind the line and outside the arc. */
function atTheLine(frame: CourtFrame, attack: Side, actor: string | undefined, side: number, lines: Lines): Token[] {
  const defence = other(attack), waiting = frame[attack].filter(id => id !== actor), guards = [...frame[defence]], tokens: Token[] = [];
  const beside = lines.lane.wide / 2 * perMetre + 12, place = (metres: number, way: number, wide = 0): Point => [964 - metres * perMetre, 273 + way * (beside + wide)];
  const stand = (team: Side, id: string | undefined, at: Point) => { if (id) tokens.push({ id, side: team, at }); };
  const [first, second, third] = lines.places;
  if (actor) stand(attack, actor, [964 - lines.lane.long * perMetre - 10, 273]);
  // The big players go in by the ring.
  for (const way of [side, -side]) stand(defence, guards.pop(), place(first, way));
  for (const way of [side, -side]) stand(attack, waiting.pop(), place(second, way, 7));
  stand(defence, guards.pop(), place(third, side));
  if (lines.crowd > 5) stand(defence, guards.pop(), place(third, -side));
  const outside: Point[] = [[646, 198], [604, 279]], beyond: Point[] = [[646, 352], [560, 226]];
  for (const at of outside) stand(attack, waiting.pop(), at);
  for (const at of beyond) stand(defence, guards.pop(), at);
  return tokens;
}

export function playScene(frame: CourtFrame, half: number, previous?: Scene, lines: Lines = linesFor('BSBL')): Scene {
  const a = frame.action;
  if (a.kind === 'timeout') return timeoutScene(frame, previous);
  if (a.kind === 'substitution') return previous ? substitute(frame, previous) : { ...tipScene(frame), action: a };
  const attack = attackOf(a);
  const right = (attack === 'home') === (frame.period < half);
  const play = drawnPlay(a);
  if (play && usablePlay(play, frame[attack], frame[other(attack)])) {
    const board = a.kind === 'miss' || a.kind === 'block' ? frame.board : undefined;
    return { ...drawnScene(a, play, right, 'end', { board }), attack, action: a, right, ...(board && { board }) };
  }
  const near = a.kind === 'rebound' && previous?.right === right && (previous.board || previous.action?.kind === 'freeThrows');
  if (near && previous?.tokens.some(t => t.id === a.playerId && t.side === a.side)) return { ...comeDown(previous, a, attack, right), attack, action: a, right, step: true };
  const tokens: Token[] = [];
  const slot = (id: string, side: Side, point: Point) => tokens.push({ id, side, at:space(point,tokens) });
  const spread: Point[] = [[633,270],[702,122],[706,427],[871,67],[850,340]];
  const zone: Point[] = [[765,194],[765,352],[860,130],[861,418],[846,272]];
  const line = a.kind === 'freeThrows';
  const board = a.kind === 'rebound' && previous?.right === right ? previous : undefined;
  const loose = board && orient(board.ball, right);
  const sign = (frame[attack].indexOf(shooter(a) ?? '') % 2) ? 1 : -1;
  const focal: Point = a.spot ? shotSpots[a.spot] : a.zone ? shotSpots[zones[a.zone]]
    : a.kind === 'rebound' ? loose ? [loose[0]-20, loose[1]+12] : [865,273 + sign*53]
    : [691,273 + sign*95];
  const actor = shooter(a);
  const guard = marker(a);
  if (line) tokens.push(...atTheLine(frame, attack, actor, sign, lines));
  else if (actor) slot(actor,attack,focal);
  if (guard) {
    // Stay on the basket side of the shooter. A wing closeout needs to
    // arrive within reach even when a long jumper starts well outside.
    const pressure = a.defence === 'Press' ? 54 : a.defence === 'Zone' ? 69 : 60;
    const closeout = mix(focal,rim,Math.min(.62,pressure / distance(focal,rim)));
    slot(guard,other(attack),a.kind === 'rebound' ? focal : closeout);
  }

  // Keep each wing in a consistent running lane through a change of possession.
  // On a miss the other players squeeze towards the paint to box out.
  function settle(id: string, side: Side, target: Point) {
    const prior = board?.tokens.find(t => t.id === id && t.side === side);
    slot(id,side,prior ? mix(orient(prior.at, right), focal, .14) : target);
  }
  if (!line) frame[attack].forEach((id,i) => {
    if (id === actor) return;
    const [x,y] = spread[i];
    let target: Point = [x, right ? y : 546-y];
    if (shot(a)) {
      const [sx,sy] = target;
      const sameSide = (sy - 273) * (focal[1] - 273) > 0;
      // On a drive the near wing lifts to open a passing lane, and the
      // opposite wing drifts to the corner. Keep the safety above the arc.
      if (i === 0) target = [sx - 22,sy + (focal[1] - sy)*.28];
      else if (i < 3 && focal[0] > 775)
        target = sameSide ? [sx - 45, sy + (273 - sy)*.28] : [sx + 82, sy + Math.sign(sy-273)*38];
      else if (i === 4) target = [sx, focal[1] > 273 ? 196 : 350];
    }
    settle(id,attack,target);
  });
  const help = guard ? frame[other(attack)].indexOf(guard) : -1;
  if (!line) frame[other(attack)].forEach((id,i) => {
    if (id === guard) return;
    // A switch changes just two assignments. Leave the weak side in place.
    const matchup = frame[attack][i] === actor ? frame[attack][help] : frame[attack][i];
    const mark = tokens.find(t => t.id === matchup)?.at ?? spread[i];
    const [zx,zy] = zone[i];
    const target: Point = a.defence === 'Zone' ? [zx, right ? zy : 546-zy]
      : mix(mark,rim,a.defence === 'Press' ? .09 : .29);
    settle(id,other(attack),target);
  });
  const ordered = tokens.map(t => ({...t,at:orient(t.at,right)}));
  // A foul stops the play in the attacker's hands. The recorded player
  // for the foul is the defender and must not receive the ball.
  const focus = ordered.find(t => heldUp(a) ? t.side === attack && t.id === actor
    : t.side === a.side && t.id === a.playerId)?.at ?? orient(focal,right);
  const ball: Point = endsInTheNet(a) ? orient(rim,right)
    : a.kind === 'miss' || line ? orient([884,273 - sign*36],right)
    : a.kind === 'turnover' && !heldUp(a) ? orient(space([focal[0]+90, focal[1]+sign*58],tokens),right)
    : atHand(focus, a.side !== attack && !heldUp(a) ? !right : right);
  return { tokens: ordered, ball, attack, action:a, right };
}

/** The second after a miss: whoever got it goes up for the ball where it came down. The other nine take a step, back
 * towards their own basket if it is the other team's ball now, or in around it if it is not. */
function comeDown(previous: Scene, a: CourtAction, attack: Side, right: boolean): Pick<Scene, 'tokens' | 'ball'> {
  const loose = orient(previous.ball, right), local = previous.tokens.map(t => ({ ...t, at: orient(t.at, right) })), lost = a.side !== attack;
  const taker = local.find(t => t.id === a.playerId && t.side === a.side)!;
  for (const t of local) {
    if (t === taker) { t.at = mix(loose, t.at, Math.min(1, 12 / (distance(loose, t.at) || 1))); continue; }
    // The guards furthest from the ring are already going the other way.
    const up = Math.max(0, Math.min(34, (rim[0] - t.at[0]) * .16));
    t.at = lost ? [t.at[0] - 8 - up, t.at[1]] : mix(t.at, loose, Math.min(.12, 22 / (distance(loose, t.at) || 1)));
  }
  for (let turn = 0; turn < 24; turn++) for (const [i, p] of local.entries()) for (const q of local.slice(i + 1)) {
    const least = p.side === q.side ? 40 : 29, far = distance(p.at, q.at) || .01, short = least - far;
    if (short <= 0) continue;
    const dx = (p.at[0] - q.at[0]) / far * short, dy = (p.at[1] - q.at[1]) / far * short, w = p === taker ? 0 : q === taker ? 1 : .5;
    p.at = [p.at[0] + dx * w, p.at[1] + dy * w]; q.at = [q.at[0] - dx * (1 - w), q.at[1] - dy * (1 - w)];
  }
  const tokens = local.map(t => ({ ...t, at: orient([clamp(t.at[0], 58, 942), clamp(t.at[1], 50, 496)], right) }));
  return { tokens, ball: atHand(tokens[local.indexOf(taker)].at, lost ? !right : right) };
}

// Resolve only the context a play needs. Scrubbing to a board or substitution
// gives the same arrangement as playing the preceding possession straight through.
export function sceneAt(frames: readonly CourtFrame[], position: number, half: number, lines?: Lines): Scene {
  let start = position;
  while (start > 0 && frames[start].period === frames[start-1].period &&
    ['substitution','timeout','rebound'].includes(frames[start].action.kind)) start--;
  let scene = playScene(frames[start],half,undefined,lines);
  for (let i = start+1; i <= position; i++) scene = playScene(frames[i],half,scene,lines);
  return scene;
}

// A broadcast cut starts in the attacking half with the ball in hand.
// Never stage a sprint up the floor from a different, unrelated highlight.
export function setupScene(scene: Scene): Scene {
  const a = scene.action;
  if (!a || !scene.attack || isPause(a)) return scene;
  const right = !!scene.right;
  const play = drawnPlay(a, scene.tokens);
  if (play) return { ...drawnScene(a, play, right, 'set', scene), attack: scene.attack, right, set: true };
  const local: Token[] = [];
  for (const t of scene.tokens) {
    const [x,y] = orient(t.at,right);
    const cutting = t.side === scene.attack && t.id === shooter(a);
    const closeout = t.side !== scene.attack && t.id === marker(a);
    const back = cutting ? (x > 780 ? 162 : 70) : t.side === scene.attack ? 61 : 42;
    const wing = Math.sign(273-y) || 1;
    // A long jumper draws a defender out of the lane. On a drive the
    // defender instead drops back, protecting the restricted area.
    const target: Point = closeout && x < 825 ? mix([x,y], rim, .44)
      : [Math.max(525,x-back), y+wing*(cutting ? 78 : 34)];
    local.push({ ...t, at:a.kind === 'freeThrows' ? [x,y] : space(target,local) });
  }
  const tokens = local.map(t => ({ ...t, at:orient(t.at,right) }));
  const handler = tokens.find(t => t.side === scene.attack && t.id === carrier(a));
  return { tokens, attack:scene.attack, right, ball:handler ? atHand(handler.at,right) : orient(rim,right) };
}

export const shotRelease = .57;
/** A trip to the line, in seconds. Everybody walks to their place, and every throw has a turn: a couple of bounces and a
 * breath (`routine`), the ball in the air (`flight`, the same whether or not it drops, so that nobody can tell early), and
 * then either the play is over (`last`) or the referee under the basket has the ball (`take` after it gets there) for a
 * moment (`hold`) and bounces it back so that the shooter has it again just before the next turn (`turn`). */
export const atLine = { walk: 1.42, turn: 4.3, last: 2.95, routine: 1.52, flight: .86, take: .6, hold: .4, caught: 4.18 };

/** The same trip as shares of its play. The last throw is the one every other cue of the play is about. */
export function lineLayout(attempts: number | undefined) {
  const n = clamp(Math.round(attempts ?? 1) || 1, 1, 3), turns = atLine.turn * (n - 1) + atLine.last, total = atLine.walk + turns, second = 1 / total;
  const starts = Array.from({ length: n }, (_, k) => (atLine.walk + k * atLine.turn) * second);
  return { n, turns, walk: atLine.walk * second, second, starts, launches: starts.map(start => start + atLine.routine * second) };
}

/** How far through its play each throw before the last reaches the ring. */
export function throwsLand(a: CourtAction) {
  const { launches, second } = lineLayout(a.attempts);
  return launches.slice(0, -1).map(launch => launch + atLine.flight * second);
}

/** Where the referee under the basket stands with the ball between two throws: under the board, behind the ring. */
export const serveSpot = (right: boolean): Point => orient([rim[0] + .6 * perMetre, rim[1]], right);

// Give a fast break time to cross the centre line before the final pass.
// All cues share the same normalised clock at every playback speed.
export function releaseAt(from: Scene, to: Scene) {
  const script = drawnScript(from, to);
  if (script) return scriptClock(script).of(script.launch);
  if (to.action?.kind === 'freeThrows') return lineLayout(to.action.attempts).launches.at(-1)!;
  return from.right !== undefined && from.right !== to.right && to.action && shot(to.action) ? .71 : shotRelease;
}

// Integrate a ramp up to cruising speed, a steady run and a shorter braking
// step. Long sprints can now cover ground without a burst of speed at halfway.
function stride(t: number, push: number, brake: number) {
  const duration = 1 - (push + brake) / 2;
  if (t < push) return t*t / (2 * push * duration);
  if (t > 1-brake) return 1 - (1-t)**2 / (2 * brake * duration);
  return (t - push/2) / duration;
}

type Step = { at:Point; offset:number };
type Route = Step[];
const samples = 40;
const routeCache = new WeakMap<Scene, { from:Scene; routes:Map<Token,Route>; clear:boolean }>();

// Plan once for the ten runners. Try a natural lane first, then a wider cut
// if another runner would occupy the same space. A single smooth bend avoids
// the abrupt zig-zags that frame-by-frame collision corrections can cause.
function routesFor(from: Scene, to: Scene) {
  const cached = routeCache.get(to);
  if (cached?.from === from) return cached;
  const routes = new Map<Token, Route>();
  const script = drawnScript(from, to);
  if (script) {
    // The match recorded the play itself, so the ten follow it instead of a likely lane.
    const { at } = scriptClock(script), count = Math.max(samples, Math.round(script.seconds * 8));
    for (const token of to.tokens) routes.set(token, Array.from({ length: count }, (_, i) => ({ at: scriptPoint(script, token.side + token.id, at(i / count)), offset: i / count })));
    for (const token of to.tokens) routes.get(token)!.at(-1)!.at = token.at;
    const plan = { from, routes, clear: true };
    routeCache.set(to, plan);
    return plan;
  }
  const a = to.action;
  if (a && isPause(a)) {
    // The whistle has gone. Everybody walks or jogs straight to where they are going, and those coming on wait for the others to clear.
    const onto = to.tokens.map(token => ({ token, start: from.tokens.find(t => t.side === token.side && t.id === token.id)?.at ?? token.from ?? token.at, wait: token.from ? .22 : 0 }));
    const { walk, seconds } = pauseLayout(from, to), share = walk / seconds;
    const off = (to.leaving ?? []).map(token => ({ token, start: from.tokens.find(t => t.side === token.side && t.id === token.id)?.at ?? token.at, wait: 0 }));
    for (const { token, start, wait } of [...onto, ...off]) {
      // Two people swapping places pass each other by the shoulder.
      const far = distance(start, token.at) || 1, bow = token.from ? 17 : 0;
      routes.set(token, Array.from({ length: samples }, (_, i) => {
        const t = clamp((i / (samples - 1) / share - wait) / (1 - wait), 0, 1), [x, y] = mix(start, token.at, stride(t, .14, .2)), aside = bow * Math.sin(Math.PI * t);
        return { at: [x - (token.at[1] - start[1]) / far * aside, y + (token.at[0] - start[0]) / far * aside], offset: i / samples };
      }));
    }
    const plan = { from, routes, clear: true };
    routeCache.set(to, plan);
    return plan;
  }
  if (a && to.step) {
    // Everybody is a step from where they are going, and close to somebody else. They just take the step.
    for (const token of to.tokens) {
      const start = from.tokens.find(t => t.side === token.side && t.id === token.id)?.at ?? token.at, end = token.id === a.playerId && token.side === a.side ? .74 : .98;
      routes.set(token, Array.from({ length: samples }, (_, i) => ({ at: mix(start, token.at, stride(clamp(i / (samples - 1) / end, 0, 1), .4, .45)), offset: i / samples })));
    }
    const plan = { from, routes, clear: true };
    routeCache.set(to, plan);
    return plan;
  }
  const release = releaseAt(from,to);
  const hoop = orient(rim, !!to.right);
  const finishSpot = a && to.tokens.find(t => t.side === to.attack && t.id === shooter(a));
  const drive = a && shot(a) && finishSpot && distance(finishSpot.at,hoop) < 145;
  // The nearest weak-side defender shades over to stop penetration before
  // recovering to their own assignment. Never pull the primary defender off.
  const help = drive && a.defence !== 'Press' ? to.tokens
    .filter(t => t.side !== to.attack && t.id !== marker(a) &&
      (t.at[1]-273)*(finishSpot.at[1]-273) <= 0)
    .sort((p,q) => distance(p.at,hoop)-distance(q.at,hoop))[0] : undefined;
  for (const [i, token] of to.tokens.entries()) {
    const prior = from.tokens.find(t => t.side === token.side && t.id === token.id);
    const start: Point = prior?.at ?? [240 + i*55, 496];
    const run = distance(start, token.at);
    const defending = token.side !== to.attack;
    const finisher = a && !defending && token.id === shooter(a);
    const handling = a && !defending && token.id === carrier(a);
    const contest = a && defending && token.id === marker(a);
    const board = a?.kind === 'rebound';
    const { cadence, mirror } = playerSignature(token.id);
    // Nobody is still walking to their place when a free throw goes up.
    const walk = a?.kind === 'freeThrows' ? lineLayout(a.attempts).walk : 0;
    const delay = walk ? finisher ? 0 : walk * (.03*(i%5) + .06*cadence) : finisher || handling ? 0 : contest ? .025 + .024*cadence : .014*(i%5) + .02*cadence;
    const rebounder = board && token.id === a.playerId && token.side === a.side;
    const finish = walk ? walk * (finisher ? .9 : .72 + .05*(i%5)) : rebounder ? .71 : board ? .76 + .024*(i%5) : finisher ? release - .055
      : contest ? release + .016 : (defending ? .79 : .83) + .033*(i%5);
    const sprint = clamp(run/460,0,1);
    const push = .35 + .09*cadence - .19*sprint;
    const brake = (contest ? .45 : .36) - .15*sprint;
    const drift = a && shot(a) && !finisher && !contest;
    const isolation = finisher && handling && shot(a) && run > 36;
    // Keep off-ball players in motion while the ball is in flight. Bigs
    // step in to box out, the deepest perimeter player drops back to guard
    // a break. Work backwards from the same saved endpoint used by seeking.
    const settle = help === token ? mix(token.at,hoop,.38)
      : drift ? mix(token.at,hoop,distance(token.at,hoop)>290 ? .07 : -.16) : token.at;
    const path = Array.from({length:samples},(_,s) => {
      const offset = s / samples;
      const t = clamp((offset-delay)/(finish-delay),0,1);
      // The passer decelerates into the feed before recovering into space.
      const eased = stride(t,push,drift && handling ? .64 : brake);
      const plant = drift ? stride(clamp((offset-(release-.07))/(finish-release+.07),0,1),.4,.42) : 1;
      let at = mix(start,mix(settle,token.at,plant),eased);
      // On a self-created shot the ball handler changes direction before
      // the gather. Drives cross the lane, jumpers create separation with
      // a step back. Ease both ends to zero so the saved spot is exact.
      if (isolation && t > .3 && t < 1) {
        const move = Math.sin((t-.3)*Math.PI/.7)**2;
        if (drive) at = [at[0],at[1] + move * (mirror ? 1 : -1) * 26];
        else at = mix(at,hoop,move*.13);
      }
      return { at, offset, bend:4*eased*(1-eased) };
    });
    const dx = (start[1]-token.at[1]) / (run || 1);
    const dy = (token.at[0]-start[0]) / (run || 1);
    const lane = (start[1] < 273 ? -1 : 1) * (to.right ? 1 : -1) * Math.min(48,run*(defending ? .12 : .21));
    let best = Infinity;
    let chosen: Route = [];
    for (const bend of [lane,-lane,2*lane,-2*lane,0,3*lane,-3*lane]) {
      let cost = 0;
      const route = path.map(({at,offset,bend:b}) => {
        const x = at[0]+dx*bend*b, y = at[1]+dy*bend*b;
        if (x < 58 || x > 942 || y < 50 || y > 496) cost += 5000;
        return {offset, at:[clamp(x,58,942),clamp(y,50,496)] as Point};
      });
      for (const other of routes.values()) {
        for (let k=1; k<route.length; k++) {
          const x = route[k].at[0]-other[k].at[0];
          const y = route[k].at[1]-other[k].at[1];
          cost += Math.max(0,49*49 - x*x - y*y);
        }
      }
      if (cost < best) { best = cost; chosen = route; }
      if (best === 0 || !run) break;
    }
    routes.set(token,chosen);
  }
  const plan = { from, routes, clear:separate([...routes.values()]) };
  routeCache.set(to,plan);
  return plan;
}

// Give crossing runners a shoulder of space around their closest approach.
// Correct a smooth interval, never just the colliding sample. Once a player has
// planted their feet for a shot, only the other player can be moved.
function separate(routes: Route[]) {
  const end = routes.map(path => {
    const goal = path[path.length-1].at;
    let index = path.length-1;
    while (index > 0 && distance(path[index-1].at,goal) < .01) index--;
    return index;
  });
  function cut(i: number, mid: number, dx: number, dy: number, span: number) {
    if (mid >= end[i]) return;
    const first = Math.max(0,mid-span);
    const last = Math.min(end[i],mid+span);
    for (let j=first+1; j<last; j++) {
      const amount = .5 + .5*Math.cos(Math.PI*(j-mid)/(j < mid ? mid-first : last-mid));
      const p = routes[i][j].at;
      p[0] = clamp(p[0]+dx*amount,58,942);
      p[1] = clamp(p[1]+dy*amount,50,496);
    }
  }
  for (let pass=0; pass<12; pass++) {
    let moves = 0;
    for (let i=0; i<routes.length; i++) for (let j=i+1; j<routes.length; j++) {
      let nearest = 44*44, mid = 0, x = 0, y = 0;
      // Minimise distance along the interpolated segment too. Fast players
      // can cross between samples even if the endpoint markers are clear.
      for (let k=1; k<samples; k++) {
        const p = routes[i][k-1].at, q = routes[j][k-1].at;
        const u = routes[i][k].at, v = routes[j][k].at;
        const dx = p[0]-q[0], dy = p[1]-q[1];
        const vx = u[0]-v[0]-dx, vy = u[1]-v[1]-dy;
        const t = clamp(-(dx*vx + dy*vy)/(vx*vx + vy*vy || 1),0,1);
        const gap = (dx+vx*t)**2 + (dy+vy*t)**2;
        if (gap >= nearest) continue;
        nearest = gap;
        mid = clamp(k-1+Math.round(t),1,samples-2);
        x = dx+vx*t;
        y = dy+vy*t;
        if (gap < .001) { x=-vy; y=vx; }
      }
      if (!mid) continue;
      const distance = Math.sqrt(nearest);
      const amount = (46-distance) / ((mid < end[i] && mid < end[j]) ? 2 : 1);
      const direction = Math.hypot(x,y);
      x = direction ? x*amount/direction : 0;
      y = direction ? y*amount/direction : amount;
      const span = pass < 6 ? 7 : 4;
      cut(i,mid,x,y,span);
      cut(j,mid,-x,-y,span);
      moves++;
    }
    if (!moves) return true;
  }
  return false;
}

// A dense change of ends can leave no clear lane for all ten players.
// Use the same short dissolve as a time jump, then show the attack in full.
export function crowdedTransition(from: Scene, to: Scene) {
  if (!to.action || isPause(to.action)) return false;
  // Automatic changes between minutes do not have an entrance event. A
  // dissolve preserves the new five without racing them in from the bench.
  if (from.tokens.length !== to.tokens.length || to.tokens.some(token =>
    !from.tokens.some(t => t.id === token.id && t.side === token.side))) return true;
  return to.action.kind !== 'rebound' && !routesFor(from,to).clear;
}

/** One play as a court shows it: where everyone was, where they set off from and where they end up. Unrelated plays are cut
 * together, and then `from` is a setup for this play and not where the last one left everybody. */
export type Transition = { last: Scene; from: Scene; scene: Scene; cut: boolean };
const transitions = new WeakMap<CourtFrame, { after?: CourtFrame; next: boolean; half: number; lines: Lines; fives: string; value: Transition }>();
export function transition(frames: readonly CourtFrame[], position: number, previous: number, fives: Fives, half: number, lines: Lines): Transition {
  const frame = frames[position], prior = frames[previous], next = previous === position - 1;
  const opening = prior ? '' : [...fives.home, '/', ...fives.away].join(' ');
  const known = frame && transitions.get(frame);
  if (known && known.after === prior && known.next === next && known.half === half && known.lines === lines && known.fives === opening) return known.value;
  const last = prior ? sceneAt(frames, previous, half, lines) : tipScene(fives);
  if (!frame) return { last, from: last, scene: tipScene(fives), cut: false };
  const { beat } = frame, allowed = beat ? beat.from - beat.to : 0, plain = sceneAt(frames, position, half, lines);
  const scene = allowed > 0 ? { ...plain, seconds: allowed } : plain, cut = !next || (!!prior && (prior.period !== frame.period || prior.action.kind === 'timeout')) || crowdedTransition(last, scene);
  const value = { last, from: cut ? setupScene(scene) : last, scene, cut };
  transitions.set(frame, { after: prior, next, half, lines, fives: opening, value });
  return value;
}

export function playerPath(token: Token, from: Scene, to: Scene): Route {
  const target = [...to.tokens, ...to.leaving ?? []].find(t => t.side === token.side && t.id === token.id) ?? token;
  return routesFor(from,to).routes.get(target)!;
}

// Lift is visual only. Keep the marker's ground contact and collision path
// separate from its vertical takeoff, reach and landing.
export function jumpPath(token: Token, from: Scene, to: Scene) {
  const a = to.action;
  if (!a) return [];
  const shooterJump = shot(a) && token.side === to.attack && token.id === shooter(a);
  const contest = shot(a) && token.side !== to.attack && token.id === marker(a);
  const board = a.kind === 'rebound' && token.side === a.side && token.id === a.playerId;
  if (!shooterJump && !contest && !board) return [];
  const apex = board ? reboundCatch : releaseAt(from,to) + (contest ? contestDelay : 0);
  const height = board ? jump.rebound : contest ? jump.contest : jump.shot;
  const script = drawnScript(from, to);
  if (script) {
    const { of } = scriptClock(script), top = script.launch + (contest ? .14 : 0);
    return [[-9, 0], [-.46, 0], [-.34, -2], [-.15, height * .8], [0, height], [.19, height * .74], [.4, -1.5], [.56, 0], [99, 0]].map(([after, lift]) => ({ offset: of(top + after), lift }));
  }
  return [
    { offset:0, lift:0 }, { offset:apex-.14, lift:0 }, { offset:apex-.102, lift:-2 },
    { offset:apex-.046, lift:height*.8 }, { offset:apex, lift:height },
    { offset:apex+.06, lift:height*.74 }, { offset:apex+.123, lift:-1.5 },
    { offset:apex+.17, lift:0 }, {offset:1, lift:0},
  ];
}

/** What the ball is doing on the way to a step. The 3D court needs it to give the same path a real height. */
export type BallPhase = 'start' | 'feed' | 'dribble' | 'pass' | 'gather' | 'shot' | 'carom' | 'swat' | 'spill' | 'strip' | 'board' | 'secure';
export type BallStep = { at: Point; offset: number; height: number; phase: BallPhase };

export function ballPath(from: Scene, to: Scene): BallStep[] {
  const a = to.action;
  if (!a || isPause(a)) return [];
  const script = drawnScript(from, to);
  if (script) return drawnBall(script, from, to);
  const hoop = orient(rim, !!to.right);
  const inHand = (id: string | undefined, offset: number) => {
    const t = to.tokens.find(t => t.id === id && t.side === to.attack);
    if (!t) return to.ball;
    const path = playerPath(t,from,to);
    const index = Math.floor(offset*samples);
    const p = mix(path[index].at,path[index+1].at,offset*samples-index);
    return atHand(p,!!to.right);
  };
  const steps: BallStep[] = [{at:from.ball,offset:0,height:0,phase:'start'}];
  function arc(phase: BallPhase, to: Point, until: number, peak: number, count: number, catchHeight = 0) {
    const start = steps.at(-1)!;
    for (let i=1; i<=count; i++) {
      const t = i/count;
      const at = mix(start.at,to,t);
      steps.push({at,phase,offset:start.offset+(until-start.offset)*t,height:start.height*(1-t)+catchHeight*t+4*peak*t*(1-t)});
    }
  }
  function land(catchAt: number, height: number) {
    steps.push({at:to.ball,offset:catchAt+.06,height:height*.74,phase:'secure'},{at:to.ball,offset:catchAt+.123,height:0,phase:'secure'});
  }
  if (a.kind === 'rebound') {
    // Rise with the rebounder, secure the ball, then come down together.
    arc('board',to.ball,reboundCatch,9,10,jump.rebound);
    land(reboundCatch,jump.rebound);
    return steps;
  }
  if (a.kind === 'freeThrows') {
    // Carried to the line, then every throw in turn. Between two of them the referee bounces the ball back to the shooter.
    const { walk, second, starts, launches } = lineLayout(a.attempts), made = throwsMade(a), taker = shooter(a), spot = inHand(taker, walk);
    const collect = clamp(distance(from.ball, inHand(taker, walk * .3)) / 1400, .2, .5) * walk;
    arc('feed', inHand(taker, collect), collect, 8, 6);
    const dribble = (begin: number, until: number, count: number) => {
      for (let i = 1; i <= count * 8; i++) {
        const offset = begin + (until - begin) * i / (count * 8);
        // The bounce accelerates down, reverses at the floor and eases up.
        steps.push({ at: inHand(taker, offset), offset, height: -16 * (1 - Math.abs(1 - (i % 8) / 4)) ** 2, phase: 'dribble' });
      }
    };
    dribble(collect, starts[0], 1);
    starts.forEach((start, k) => {
      const launch = launches[k], good = made[k] ?? !!a.points, landing = launch + atLine.flight * second;
      dribble(start + .14 * second, start + 1.02 * second, 2);
      steps.push({ at: spot, offset: launch - .16 * second, height: 0, phase: 'gather' }, { at: spot, offset: launch, height: 0, phase: 'gather' });
      arc('shot', hoop, landing, Math.min(68, 20 + distance(spot, hoop) * .23), 18);
      if (k === starts.length - 1) {
        if (!good) arc('carom', to.ball, Math.min(.985, landing + .5 * second), 11, 8);
        return;
      }
      // Out of the net or off the ring into the referee's hands, and back to the line off one bounce.
      const took = launch + (atLine.flight + atLine.take) * second, server = serveSpot(!!to.right);
      arc('carom', server, took, good ? 0 : 9, 5);
      steps.push({ at: server, offset: took + atLine.hold * second, height: 0, phase: 'carom' });
      arc('pass', spot, start + atLine.caught * second, -15, 9);
    });
    return steps;
  }
  const passer = carrier(a);
  const receiver = shooter(a);
  const launch = releaseAt(from,to);
  // Throw to where the receiver will be, leaving a short gather before
  // release. A longer outlet needs more time than a short handoff.
  const pass = passer !== receiver;
  const catchAt = launch - .105;
  const catchPoint = inHand(receiver,catchAt);
  const passTime = clamp(distance(inHand(passer,catchAt-.16),catchPoint)/1600,.115,.23);
  const feed = pass ? catchAt-passTime : catchAt;
  const collect = Math.min(feed-.04,clamp(distance(from.ball,inHand(passer,.1))/1400,.055,.205));
  arc('feed',inHand(passer,collect),collect,8,6);
  const dribbles = clamp(Math.round((feed-collect)*6),1,3);
  for (let i=1; i<=dribbles*8; i++) {
    const offset = collect + (feed-collect)*i/(dribbles*8);
    // The bounce accelerates down, reverses at the floor and eases up.
    const drop = (1-Math.abs(1-(i%8)/4))**2;
    const hand = inHand(passer,offset);
    // Push the ball ahead on a running dribble and ease it back into
    // the gather. A stationary player at the stripe stays planted.
    const running = !heldUp(a);
    const reach = running ? 11 * Math.sin((i%8)*Math.PI/8) : 0;
    steps.push({at:[hand[0]+(to.right ? reach : -reach),hand[1]],offset,height:-16*drop,phase:'dribble'});
  }
  if (pass) arc('pass',catchPoint,catchAt,15,10);
  const release = inHand(receiver,launch);
  if (shot(a)) steps.push({at:inHand(receiver,launch-.046),offset:launch-.046,height:jump.shot*.8,phase:'gather'});
  steps.push({at:release,offset:launch,height:shot(a) ? jump.shot : 0,phase:'gather'});
  if (a.kind === 'block') {
    // A block is made near the release, before either jumper has landed.
    arc('swat',to.ball,launch+contestDelay,2,6,jump.contest);
    land(launch+contestDelay,jump.contest);
  } else if (shot(a)) {
    const miss = a.kind === 'miss';
    const landing = miss ? (launch > shotRelease ? .885 : .82) : .94;
    arc('shot',hoop,landing,Math.min(68,20+distance(release,hoop)*.23),18);
    if (miss) arc('carom',to.ball,.98,11,8);
  } else if (a.kind === 'turnover' && !heldUp(a)) {
    arc('spill',mix(release,to.ball,.55),.74,10,7);
    arc('spill',mix(release,to.ball,.85),.86,4,5);
    arc('spill',to.ball,.95,1,4);
  } else {
    arc('strip',to.ball,.79,5,6);
  }
  return steps;
}

/** The ball through a drawn play: dribbled, held and thrown by whoever had it, then on its way as the match recorded. */
function drawnBall(script: Script, from: Scene, to: Scene): BallStep[] {
  const a = to.action!, right = !!to.right, hoop = orient(rim, right), { of } = scriptClock(script), attack = to.attack!, defence = other(attack);
  const { touches, throws, launch, arrival, seconds } = script;
  const hand = (id: string, s: number, side = attack) => atHand(scriptPoint(script, side + id, s), side === attack ? right : !right);
  const steps: BallStep[] = [{ at: from.ball, offset: 0, height: 0, phase: 'start' }];
  const put = (at: Point, s: number, height: number, phase: BallPhase) => { const offset = of(s); if (offset > steps.at(-1)!.offset + 1e-5) steps.push({ at, offset, height, phase }); };
  function arc(phase: BallPhase, end: Point, start: number, until: number, peak: number, count: number, catchHeight = 0) {
    const first = steps.at(-1)!;
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      put(mix(first.at, end, t), start + (until - start) * t, first.height * (1 - t) + catchHeight * t + 4 * peak * t * (1 - t), phase);
    }
  }
  touches.forEach((touch, n) => {
    const thrown = throws.find(row => row.to === touch.id && Math.abs(row.until - touch.from) < .06);
    // To begin with the ball comes up off the floor, out of the net or back from the official.
    if (!thrown) {
      const up = Math.max(touch.from, .12), waits = Math.max(0, up - reaching(distance(from.ball, hand(touch.id, up))));
      if (waits) put(from.ball, waits, 0, 'feed');
      arc('feed', hand(touch.id, up), waits, up, Math.min(8, touch.from * 9), 6);
    }
    else arc('pass', hand(touch.id, touch.from), thrown.from, thrown.until, { chest: 13, bounce: -15, lob: 34, hand: 0 }[thrown.style], thrown.style === 'hand' ? 3 : 9);
    const [a0, b0] = touch.bounce ?? [Infinity, Infinity], end = n === touches.length - 1 ? launch - (shot(a) ? .16 : 0) : touch.to;
    const beats = Math.max(1, Math.round((b0 - a0) * 1.9));
    for (let s = touch.from + .125; s < Math.min(end, a0) - .02; s += .125) put(hand(touch.id, s), s, 0, 'gather');
    if (touch.bounce) for (let i = 0; i <= beats * 6; i++) {
      const s = a0 + (b0 - a0) * i / (beats * 6), at = hand(touch.id, s), [x, y] = scriptPoint(script, attack + touch.id, Math.min(seconds, s + .1)), [u, v] = scriptPoint(script, attack + touch.id, Math.max(0, s - .1));
      // Down to the floor, off it and back up into the hand, pushed a little ahead of a player on the move.
      const drop = (1 - Math.abs(1 - (i % 6) / 3)) ** 2, reach = Math.sin((i % 6) * Math.PI / 6) * .13;
      put([at[0] + (x - u) * reach * 4, at[1] + (y - v) * reach * 4], s, -16 * drop, 'dribble');
    }
    for (let s = (touch.bounce ? b0 : end) + .125; s < end - .02; s += .125) put(hand(touch.id, s), s, 0, 'gather');
    put(hand(touch.id, end), end, 0, 'gather');
  });
  const last = touches.at(-1)!.id, release = hand(last, launch);
  if (shot(a)) put(release, launch - .001, jump.shot, 'gather');
  if (a.kind === 'block') {
    // Sent away towards whoever got to it next. With nobody recorded, the blocker keeps it.
    const met = to.board ? hand(a.playerId, arrival, defence) : to.ball;
    arc('swat', met, launch, arrival, 2, 6, jump.contest);
    if (to.board) arc('carom', to.ball, arrival, seconds - .02, 9, 8);
    else { put(to.ball, arrival + .2, jump.contest * .74, 'secure'); put(to.ball, arrival + .43, 0, 'secure'); }
  } else if (shot(a)) {
    arc('shot', hoop, launch, arrival, Math.min(68, 14 + distance(release, hoop) * .23), 14);
    if (a.kind === 'miss') arc('carom', to.ball, arrival, seconds - .02, 13, 8);
  } else if (a.kind === 'turnover' && !heldUp(a)) {
    // Thrown away or kicked loose: it runs on over the line.
    arc('spill', mix(release, to.ball, .62), launch, launch + .45, 9, 6);
    arc('spill', to.ball, launch + .45, seconds - .15, 3, 6);
  } else if (a.kind === 'steal') {
    arc('strip', hand(a.playerId, arrival, defence), launch, arrival, 4, 6);
    const goes = arrival + .22;
    put(hand(a.playerId, goes, defence), goes, 0, 'secure');
    for (let i = 1; i <= 10; i++) { const s = goes + (seconds - goes) * i / 10; put(i === 10 ? to.ball : hand(a.playerId, s, defence), s, i % 5 ? -14 * Math.sin((i % 5) * Math.PI / 5) : 0, 'secure'); }
  } else for (let s = launch + .15; s < seconds; s += .15) put(hand(last, s), s, 0, 'secure');
  return steps;
}

export function isScoring(frame: CourtFrame) {
  return (frame.action.points ?? 0) > 0;
}

// In close-up, frame the shot and the basket together once the ball lands.
// Coordinates are the zoom centre in the same space as the court.
export function framing(scene: Scene): Point {
  const a = scene.action;
  const actor = a && shot(a) && scene.tokens.find(t => t.side === scene.attack && t.id === shooter(a));
  if (!actor) return scene.ball;
  const [x,y] = mix(scene.ball,actor.at,.68);
  // At a corner three, anchor the near sideline in the viewport so even
  // the top of a jumping shooter remains visible at full zoom.
  return [x,actor.at[1] < 80 ? 0 : actor.at[1] > 466 ? 546 : y];
}

/** The camera's own cues for a drawn play. */
function drawnTiming(to: Scene) {
  const script = latestScript(to);
  if (!script) return;
  const { of } = scriptClock(script), { launch, seconds } = script, settle = of(launch - .1), low = of(launch - 2.6);
  return { count: Math.max(samples, Math.round(seconds * 5)), settle, over: Math.max(.02, 1 - .01 - settle), low, high: Math.max(.02, of(launch - .7) - low), catching: Math.max(.02, of(1.3)) };
}

export function trackingPath(last: Scene, to: Scene, ball: ReturnType<typeof ballPath>, cut: boolean) {
  const start = framing(last), finish = framing(to);
  // A drawn play knows its own seconds: catch the ball up in the first of them, and settle on the shot once it is on its way.
  const script = !cut || to.action ? drawnTiming(to) : undefined, count = script?.count ?? samples;
  const cues = script ?? { settle:.6, over:.38, low:.2, high:.28, catching:cut ? .34 : .21 };
  const path = Array.from({length:count+1},(_,i) => {
    const offset = i/count;
    if (!i) return start;
    if (!ball.length) return mix(start,finish,stride(Math.min(1,offset/.32),.42,.42));
    // Follow the floor projection, ignoring height so dribbles never shake
    // the lens. Ease toward the release point and rim as the shot goes up.
    const next = ball.findIndex(p => p.offset >= offset);
    const previous = ball[next-1];
    const current = next > 0 ? mix(previous.at,ball[next].at,(offset-previous.offset)/(ball[next].offset-previous.offset)) : to.ball;
    const target = mix(current,finish,stride(clamp((offset-cues.settle)/cues.over,0,1),.4,.4));
    if (finish[1] === 0 || finish[1] === 546) {
      target[1] = mix(target,finish,stride(clamp((offset-cues.low)/cues.high,0,1),.4,.4))[1];
    }
    return mix(start,target,stride(Math.min(1,offset/cues.catching),.4,.4));
  });
  // A symmetric averaging window anticipates passes without lagging behind
  // their catch. Preserve the exact endpoints through play/hold/seek.
  return path.map((at,i) => {
    const span = Math.min(3,i,count-i);
    let centre = at;
    for (let d=1; d<=span; d++) centre = mix(centre,mix(path[i-d],path[i+d],.5),2/(2*d+1));
    return { offset:i/count, at:centre };
  });
}
