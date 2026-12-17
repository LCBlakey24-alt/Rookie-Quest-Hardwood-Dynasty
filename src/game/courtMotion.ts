import type { CourtSpotId } from './courtSkills';
import type { CourtAction, CourtFrame } from './courtTape';
import type { ShotZone } from './playerSkills';

export type Side = 'home' | 'away';
export type Point = [number, number];
export type Token = { id: string; side: Side; at: Point };
export type Scene = { tokens: Token[]; ball: Point; attack?: Side; action?: CourtAction; right?: boolean };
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
const orient = ([x,y]: Point, right: boolean): Point => right ? [x,y] : [1000-x,546-y];
const distance = (a: Point, b: Point) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix = (a: Point, b: Point, t: number): Point => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const rim: Point = [912,273];

export function tipScene(fives: Fives): Scene {
  const ready: Point[] = [[248,273],[396,117],[411,433],[480,193],[464,273]];
  return {
    tokens: sides.flatMap(side => fives[side].map((id,i) => ({ id, side, at: orient(ready[i], side === 'home') }))),
    ball: [500,273],
  };
}

function attackOf(action: CourtAction): Side {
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

export function playScene(frame: CourtFrame, half: number): Scene {
  const a = frame.action;
  if (a.kind === 'substitution') return { ...tipScene(frame), action: a };
  const attack = attackOf(a);
  const right = (attack === 'home') === (frame.period < half);
  const tokens: Token[] = [];
  const slot = (id: string, side: Side, point: Point) => tokens.push({ id, side, at: space(point,tokens) });
  const spread: Point[] = [[633,270],[702,122],[706,427],[871,67],[850,340]];
  const zone: Point[] = [[765,194],[765,352],[860,130],[861,418],[846,272]];
  const free: Point[] = [[779,165],[785,380],[653,188],[604,279],[662,375]];
  const line = a.kind === 'freeThrows';
  const sign = frame.index % 2 ? 1 : -1;
  const focal: Point = a.spot ? shotSpots[a.spot] : a.zone ? shotSpots[zones[a.zone]]
    : line ? [766,273] : a.kind === 'rebound' ? [865,273 + sign*53] : [691,273 + sign*95];
  const actor = a.side === attack ? a.playerId : a.secondaryId;
  const guard = a.side !== attack ? a.playerId : a.defenderId;
  if (actor) slot(actor,attack,focal);
  if (guard) slot(guard,other(attack),a.kind === 'rebound' ? focal : mix(focal,rim,0.35));
  frame[attack].forEach((id,i) => {
    if (id === actor) return;
    const [x,y] = line ? free[i] : spread[i];
    slot(id,attack,[x + (line ? 0 : sign*13), sign > 0 ? y : 546-y]);
  });
  frame[other(attack)].forEach((id,i) => {
    if (id === guard) return;
    const mark = tokens.find(t => t.id === frame[attack][i])?.at ?? spread[i];
    const target: Point = line ? [[844,160],[844,388],[735,179],[731,369],[577,171]][i] as Point
      : a.defence === 'Zone' ? zone[i]
      : mix(mark,rim,a.defence === 'Press' ? .09 : .29);
    slot(id,other(attack),target);
  });
  const ordered = tokens.map(t => ({...t,at:orient(t.at,right)}));
  const focus = ordered.find(t => t.id === a.playerId)?.at ?? orient(focal,right);
  const ball: Point = a.kind === 'make' || (line && a.points) ? orient(rim,right)
    : a.kind === 'miss' || line ? orient([884,273 - sign*36],right)
    : [focus[0]+(right ? -26 : 26), focus[1]-13];
  return { tokens: ordered, ball, attack, action:a, right };
}

export function playerPath(token: Token, from: Scene, to: Scene) {
  const old = from.tokens.find(t => t.side === token.side && t.id === token.id);
  const start: Point = old?.at ?? [token.side === 'home' ? 407 : 593, 530];
  // An outlet, a cut, a short gather. Mirror the cut away from crowded lanes.
  const middle = mix(start,token.at,.57);
  const sign = token.at[1] > 273 ? 1 : -1;
  middle[1] = Math.max(50, Math.min(496, middle[1] + sign * Math.min(38,distance(start,token.at)*.12)));
  const offset = token.id === to.action?.playerId || token.id === to.action?.handlerId ? .46 : .61;
  return [{at:start,offset:0},{at:middle,offset:offset*.52},{at:token.at,offset}];
}

export function ballPath(from: Scene, to: Scene) {
  const a = to.action;
  if (!a || a.kind === 'substitution') return [];
  const hoop = orient(rim, !!to.right);
  const shooter = a.side === to.attack ? a.playerId : a.secondaryId;
  const atHand = (id?: string) => {
    const p = to.tokens.find(t => t.id === id)?.at;
    return p && mix(p,hoop, Math.min(.55, 26 / Math.max(distance(p,hoop),1)));
  };
  const release = atHand(shooter) ?? to.ball;
  const pass = atHand(a.assistId ?? a.handlerId);
  const shot = ['make','miss','freeThrows','block'].includes(a.kind);
  const stops = [{at:from.ball, offset:0, height:0}];
  if (pass && distance(pass,release) > 40) stops.push({at:pass,offset:.39,height:0});
  if (a.kind !== 'rebound') stops.push({at:release,offset:.57,height:0});
  if (shot) {
    const target = a.kind === 'block' ? to.ball : hoop;
    const miss = a.kind === 'miss' || (a.kind === 'freeThrows' && !a.points);
    const arc = Math.min(68,20 + distance(release,target)*.23);
    for (let step = 1; step <= 12; step++) {
      const t = step / 12;
      stops.push({at:mix(release,target,t),offset:.57 + (miss ? .27 : .35)*t,height:4*arc*t*(1-t)});
    }
    if (miss) stops.push({at:to.ball,offset:.97,height:0});
  } else {
    stops.push({at:to.ball,offset:.78,height:0});
  }
  return stops;
}

export function isScoring(frame: CourtFrame) {
  return (frame.action.points ?? 0) > 0;
}
