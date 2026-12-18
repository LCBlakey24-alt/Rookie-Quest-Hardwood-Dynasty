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
const mix = (a: Point, b: Point, t: number): Point => t === 1 ? b : [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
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

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const shooter = (a: CourtAction) => a.side === attackOf(a) ? a.playerId : a.secondaryId;
const carrier = (a: CourtAction) => a.assistId ?? a.handlerId ?? shooter(a);
const atHand = (p: Point, right: boolean): Point => [p[0] + (right ? 24 : -24), p[1] - 10];

// These stoppages do not send the other nine players back to the centre circle.
function substitute(frame: CourtFrame, previous: Scene): Scene {
  const retained = previous.tokens.filter(t => frame[t.side].includes(t.id));
  const entering = sides.flatMap(side => {
    const off = previous.tokens.filter(t => t.side === side && !frame[side].includes(t.id));
    return frame[side].filter(id => !retained.some(t => t.id === id && t.side === side))
      .map((id,i) => ({ id, side, at:off[i]?.at ?? [side === 'home' ? 410 : 590, 496] as Point }));
  });
  return { ...previous, action:frame.action, tokens:[...retained, ...entering] };
}

export function playScene(frame: CourtFrame, half: number, previous?: Scene): Scene {
  const a = frame.action;
  if (a.kind === 'substitution') return previous ? substitute(frame, previous) : { ...tipScene(frame), action: a };
  const attack = attackOf(a);
  const right = (attack === 'home') === (frame.period < half);
  const tokens: Token[] = [];
  const slot = (id: string, side: Side, point: Point) => tokens.push({ id, side, at:space(point,tokens) });
  const spread: Point[] = [[633,270],[702,122],[706,427],[871,67],[850,340]];
  const zone: Point[] = [[765,194],[765,352],[860,130],[861,418],[846,272]];
  const free: Point[] = [[779,165],[785,380],[653,188],[604,279],[662,375]];
  const line = a.kind === 'freeThrows';
  const board = a.kind === 'rebound' && previous?.right === right ? previous : undefined;
  const loose = board && orient(board.ball, right);
  const sign = (frame[attack].indexOf(shooter(a) ?? '') % 2) ? 1 : -1;
  const focal: Point = a.spot ? shotSpots[a.spot] : a.zone ? shotSpots[zones[a.zone]]
    : line ? [766,273] : a.kind === 'rebound' ? loose ? [loose[0]-20, loose[1]+12] : [865,273 + sign*53]
    : [691,273 + sign*95];
  const actor = shooter(a);
  const guard = a.side !== attack ? a.playerId : a.defenderId;
  if (actor) slot(actor,attack,focal);
  if (guard) slot(guard,other(attack),a.kind === 'rebound' ? focal : mix(focal,rim,0.35));

  // Keep each wing in a consistent running lane through a change of possession.
  // On a miss the other players squeeze towards the paint to box out.
  function settle(id: string, side: Side, target: Point) {
    const prior = board?.tokens.find(t => t.id === id && t.side === side);
    slot(id,side,prior ? mix(orient(prior.at, right), focal, .14) : target);
  }
  frame[attack].forEach((id,i) => {
    if (id === actor) return;
    const [x,y] = line ? free[i] : spread[i];
    settle(id,attack,[x, right ? y : 546-y]);
  });
  const help = guard ? frame[other(attack)].indexOf(guard) : -1;
  frame[other(attack)].forEach((id,i) => {
    if (id === guard) return;
    // A switch changes just two assignments. Leave the weak side in place.
    const matchup = frame[attack][i] === actor ? frame[attack][help] : frame[attack][i];
    const mark = tokens.find(t => t.id === matchup)?.at ?? spread[i];
    const [zx,zy] = zone[i];
    const target: Point = line ? [[844,160],[844,388],[735,179],[731,369],[577,171]][i] as Point
      : a.defence === 'Zone' ? [zx, right ? zy : 546-zy]
      : mix(mark,rim,a.defence === 'Press' ? .09 : .29);
    settle(id,other(attack),target);
  });
  const ordered = tokens.map(t => ({...t,at:orient(t.at,right)}));
  // A foul stops the play in the attacker's hands. The recorded player
  // for the foul is the defender and must not receive the ball.
  const focus = ordered.find(t => a.kind === 'foul' ? t.side === attack && t.id === actor
    : t.side === a.side && t.id === a.playerId)?.at ?? orient(focal,right);
  const ball: Point = a.kind === 'make' || (line && a.points) ? orient(rim,right)
    : a.kind === 'miss' || line ? orient([884,273 - sign*36],right)
    : a.kind === 'turnover' ? orient(space([focal[0]+90, focal[1]+sign*58],tokens),right)
    : atHand(focus, a.kind === 'block' || a.kind === 'steal' ? !right : right);
  return { tokens: ordered, ball, attack, action:a, right };
}

// Resolve only the context a play needs. Scrubbing to a board or substitution
// gives the same arrangement as playing the preceding possession straight through.
export function sceneAt(frames: readonly CourtFrame[], position: number, half: number): Scene {
  let start = position;
  while (start > 0 && frames[start].period === frames[start-1].period &&
    ['substitution','rebound'].includes(frames[start].action.kind)) start--;
  let scene = playScene(frames[start],half);
  for (let i = start+1; i <= position; i++) scene = playScene(frames[i],half,scene);
  return scene;
}

// A broadcast cut starts in the attacking half with the ball in hand.
// Never stage a sprint up the floor from a different, unrelated highlight.
export function setupScene(scene: Scene): Scene {
  const a = scene.action;
  if (!a || !scene.attack || a.kind === 'substitution') return scene;
  const right = !!scene.right;
  const local: Token[] = [];
  for (const t of scene.tokens) {
    const [x,y] = orient(t.at,right);
    const cutting = t.side === scene.attack && t.id === shooter(a);
    const back = cutting ? (x > 780 ? 112 : 60) : t.side === scene.attack ? 46 : 24;
    const target: Point = [Math.max(525,x-back), y+(y < 273 ? 1 : -1)*(cutting ? 50 : 22)];
    local.push({ ...t, at:a.kind === 'freeThrows' ? [x,y] : space(target,local) });
  }
  const tokens = local.map(t => ({ ...t, at:orient(t.at,right) }));
  const handler = tokens.find(t => t.side === scene.attack && t.id === carrier(a));
  return { tokens, attack:scene.attack, right, ball:handler ? atHand(handler.at,right) : orient(rim,right) };
}

export const shotRelease = .57;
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
  const a = to.action;
  for (const [i, token] of to.tokens.entries()) {
    const prior = from.tokens.find(t => t.side === token.side && t.id === token.id);
    const start: Point = prior?.at ?? [240 + i*55, 496];
    const run = distance(start, token.at);
    const active = token.side === to.attack && a && (token.id === shooter(a) || token.id === carrier(a));
    const contest = a && (token.id === a.defenderId || token.id === a.playerId);
    const defending = token.side !== to.attack;
    const delay = active ? 0 : contest ? .035 : .012 * (i%5);
    const finish = a?.kind === 'rebound' ? .72 + .02*(i%5) : active ? .5 : contest ? .58
      : (defending ? .59 : .66) + .033*(i%5);
    const path = Array.from({length:samples},(_,s) => {
      const offset = s / samples;
      const t = clamp((offset-delay)/(finish-delay),0,1);
      const eased = t*t*(3-2*t);
      return { at:mix(start,token.at,eased), offset, bend:4*eased*(1-eased) };
    });
    const dx = (start[1]-token.at[1]) / (run || 1);
    const dy = (token.at[0]-start[0]) / (run || 1);
    const lane = (token.side === 'home' ? 1 : -1) * Math.min(36,run*.15);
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
  if (!to.action || to.action.kind === 'rebound') return false;
  return !routesFor(from,to).clear;
}

export function playerPath(token: Token, from: Scene, to: Scene): Route {
  const target = to.tokens.find(t => t.side === token.side && t.id === token.id) ?? token;
  return routesFor(from,to).routes.get(target)!;
}

export function ballPath(from: Scene, to: Scene) {
  const a = to.action;
  if (!a || a.kind === 'substitution') return [];
  const hoop = orient(rim, !!to.right);
  const inHand = (id: string | undefined, offset: number) => {
    const t = to.tokens.find(t => t.id === id && t.side === to.attack);
    if (!t) return to.ball;
    const path = playerPath(t,from,to);
    const index = Math.floor(offset*samples);
    const p = mix(path[index].at,path[index+1].at,offset*samples-index);
    return atHand(p,!!to.right);
  };
  const steps = [{at:from.ball,offset:0,height:0}];
  function arc(to: Point, until: number, peak: number, count: number) {
    const start = steps.at(-1)!;
    for (let i=1; i<=count; i++) {
      const t = i/count;
      const at = mix(start.at,to,t);
      steps.push({at,offset:start.offset+(until-start.offset)*t,height:4*peak*t*(1-t)});
    }
  }
  if (a.kind === 'rebound') {
    arc(to.ball,.73,13,10);
    return steps;
  }
  const passer = carrier(a);
  const receiver = shooter(a);
  // Follow the actual runner's hand through each bounce, then lead the
  // receiver into the catch instead of passing to their final position.
  arc(inHand(passer,.1),.1,8,4);
  const pass = passer !== receiver;
  const dribbles = pass ? 2 : 3;
  for (let i=1; i<=dribbles*4; i++) {
    const offset = .1 + (pass ? .23 : .37)*i/(dribbles*4);
    steps.push({at:inHand(passer,offset),offset,height:9*Math.abs(Math.sin(i*Math.PI/4))});
  }
  if (pass) arc(inHand(receiver,.5),.5,15,8);
  const release = inHand(receiver,shotRelease);
  steps.push({at:release,offset:shotRelease,height:0});
  if (['make','miss','freeThrows','block'].includes(a.kind)) {
    const miss = a.kind === 'miss' || (a.kind === 'freeThrows' && !a.points);
    const target = a.kind === 'block' ? to.ball : hoop;
    arc(target,miss ? .82 : .92,Math.min(68,20+distance(release,target)*.23),18);
    if (miss) arc(to.ball,.98,11,8);
  } else if (a.kind === 'turnover') {
    arc(mix(release,to.ball,.55),.74,10,7);
    arc(mix(release,to.ball,.85),.86,4,5);
    arc(to.ball,.95,1,4);
  } else {
    arc(to.ball,.79,5,6);
  }
  return steps;
}

export function isScoring(frame: CourtFrame) {
  return (frame.action.points ?? 0) > 0;
}
