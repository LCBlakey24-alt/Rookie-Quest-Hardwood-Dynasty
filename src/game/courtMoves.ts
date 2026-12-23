import { hash } from './clubVisuals';
import { courtPlan } from './courtActions';
import { chanceOf } from './courtScript';
import type { CourtAction } from './courtTape';

// What a recorded shot, block or steal looks like. The match says a player finished with a driving dunk, or caught the ball
// and shot it from the wing; this file picks one of the ways people really do that, and describes it: where the ball goes on
// the way up, which hand and foot, how the body turns. The pick depends on the player, who has favourites, on the play and on
// the spot. It never depends on whether the shot goes in, so nothing about a move can give that away.

/** 1 is the right hand and -1 the left. */
export type Hand = 1 | -1;
export type DunkStyle = 'oneHand' | 'twoHands' | 'tomahawk' | 'cradle' | 'windmill' | 'backwards';
export type LayupStyle = 'overhand' | 'fingerRoll' | 'scoop' | 'reverse' | 'euroStep' | 'doubleClutch' | 'power';
export type JumperStyle = 'spotUp' | 'pullUp' | 'stepBack' | 'fadeaway' | 'turnaround' | 'hook' | 'floater' | 'freeThrow';
export type ShotStyle = DunkStyle | LayupStyle | JumperStyle;

/** A row of numbers for a moment, in seconds before (-) or after (+) the ball leaves the hand. */
type Row = readonly number[];
export type Technique = {
  /** Two hands stay on the ball until it goes. A jump shot has a guiding hand; a lay-up is let go of on the way up. */
  hands: 'two' | 'guide' | 'one';
  /** One foot is the foot on the other side from the shooting hand. */
  feet: 1 | 2;
  grip: 'behind' | 'under' | 'top';
  /** Where the ball is: metres ahead of the player, metres to the shooting side, and height as a share of how high the palm goes. */
  ball: readonly Row[];
  /** How the body leans forward, tips away from the shooting side and brings the shooting shoulder through, in radians. */
  body: readonly Row[];
  /** Where the shooting hand ends up, like `ball`, and how high the knee on that side comes. */
  follow: Row; knee: number;
  /** How far the elbows stay in (-) or stick out (+). */
  elbows: number;
};
const still: Row[] = [[-.5, 0, 0, 0], [0, 0, 0, 0]];
const jumper: Technique = {
  hands: 'guide', feet: 2, grip: 'behind', knee: 0, elbows: -.8, follow: [.34, .08, .97],
  ball: [[-.5, .29, .02, .47], [-.34, .25, .05, .56], [-.2, .15, .08, .8], [-.1, .13, .09, .91], [0, .22, .07, .955]],
  body: [[-.5, .05, 0, 0], [-.2, .02, 0, .1], [0, -.02, 0, .16], [.35, .02, 0, .1], [.8, 0, 0, 0]],
};
const rimBody: Row[] = [[-.5, .06, 0, 0], [-.28, .02, .02, -.12], [0, .06, .12, .3], [.3, .05, .04, .12], [.7, 0, 0, 0]];
const layup: Technique = {
  hands: 'one', feet: 1, grip: 'behind', knee: 1, elbows: -.2, follow: [.42, .08, .985],
  ball: [[-.5, .28, .16, .5], [-.3, .24, .24, .58], [-.15, .27, .18, .8], [0, .36, .12, .965]], body: rimBody,
};
const dunk: Technique = {
  hands: 'one', feet: 1, grip: 'top', knee: 1, elbows: .1, follow: [.4, .1, .8],
  ball: [[-.5, .28, .16, .5], [-.32, .14, .32, .62], [-.17, -.08, .26, .97], [-.03, .24, .1, .99], [0, .27, .08, .965]],
  body: [[-.5, .08, 0, 0], [-.18, -.1, .06, -.42], [0, .2, .12, .34], [.3, .12, .02, .1], [.8, 0, 0, 0]],
};

export const techniques: Record<ShotStyle, Technique> = {
  // Off one hand from behind the ear, the everyday dunk of a player on the move.
  oneHand: dunk,
  twoHands: { ...dunk, hands: 'two', feet: 2, knee: .35, elbows: .5, ball: [[-.5, .28, 0, .5], [-.32, .2, 0, .66], [-.16, -.02, 0, 1], [-.03, .24, 0, .99], [0, .27, 0, .965]],
    body: [[-.5, .1, 0, 0], [-.17, -.16, 0, 0], [0, .22, 0, 0], [.3, .12, 0, 0], [.8, 0, 0, 0]] },
  // The ball goes right back behind the head and is thrown down.
  tomahawk: { ...dunk, ball: [[-.5, .28, .14, .5], [-.36, .12, .3, .74], [-.2, -.34, .24, .92], [-.12, -.24, .2, 1], [-.03, .24, .1, .99], [0, .27, .08, .965]],
    body: [[-.5, .08, 0, 0], [-.2, -.24, .06, -.62], [0, .28, .12, .42], [.3, .14, .02, .1], [.8, 0, 0, 0]] },
  // Drawn down to the waist and brought up again.
  cradle: { ...dunk, ball: [[-.5, .26, .1, .56], [-.41, .24, .06, .78], [-.27, .16, .27, .6], [-.14, -.08, .3, .87], [-.03, .24, .1, .99], [0, .27, .08, .965]] },
  // A full circle of the arm, from the hip round behind the back and over the top.
  windmill: { ...dunk, ball: [[-.58, .3, .16, .52], [-.44, .34, .34, .38], [-.32, -.14, .46, .46], [-.22, -.42, .42, .7], [-.12, -.2, .3, .99], [-.03, .24, .1, .99], [0, .27, .08, .965]],
    body: [[-.5, .14, 0, .1], [-.28, .02, .08, -.5], [-.16, -.18, .1, -.55], [0, .26, .12, .4], [.3, .12, .02, .1], [.8, 0, 0, 0]] },
  // Turned round in the air, with the ring behind.
  backwards: { ...dunk, hands: 'two', knee: .7, elbows: .6, ball: [[-.5, .28, 0, .5], [-.3, .24, 0, .7], [-.14, .16, 0, 1], [-.03, -.22, 0, .99], [0, -.26, 0, .965]],
    body: [[-.5, .06, 0, 0], [-.15, .06, 0, 0], [0, -.2, 0, 0], [.3, 0, 0, 0], [.8, 0, 0, 0]] },

  overhand: layup,
  // Palm up, rolled off the fingertips.
  fingerRoll: { ...layup, grip: 'under', follow: [.56, .06, .97], ball: [[-.5, .28, .16, .5], [-.3, .28, .28, .5], [-.15, .42, .22, .72], [0, .54, .12, .92]],
    body: [[-.5, .08, 0, 0], [-.28, .06, .02, -.14], [0, .12, .1, .42], [.3, .06, .04, .14], [.7, 0, 0, 0]] },
  // Low and away from the shot blocker.
  scoop: { ...layup, grip: 'under', knee: .8, follow: [.62, .2, .98], ball: [[-.5, .28, .1, .52], [-.32, .34, .28, .4], [-.15, .48, .36, .54], [0, .58, .28, .85]],
    body: [[-.5, .12, 0, 0], [-.28, .16, -.06, -.1], [0, .14, -.14, .46], [.3, .06, -.04, .16], [.7, 0, 0, 0]] },
  // Under the ring and back over the shoulder on the far side.
  reverse: { ...layup, grip: 'under', knee: .9, elbows: .2, follow: [-.08, .22, 1], ball: [[-.5, .28, .1, .5], [-.3, .26, .14, .56], [-.14, .16, .2, .82], [0, -.02, .24, .985]],
    body: [[-.5, .08, 0, 0], [-.2, .02, .02, -.1], [0, -.14, .06, -.34], [.3, -.02, .02, -.1], [.7, 0, 0, 0]] },
  // A long step one way and a long step the other. The ball is swung across with it.
  euroStep: { ...layup, ball: [[-.62, .3, .3, .48], [-.46, .32, .26, .5], [-.3, .28, -.24, .56], [-.15, .28, .08, .78], [0, .38, .12, .955]],
    body: [[-.6, .1, .1, .1], [-.45, .08, .18, .1], [-.24, .06, -.16, -.1], [0, .06, .08, .28], [.3, .05, .04, .12], [.7, 0, 0, 0]] },
  // Up, down again out of the blocker's reach, and up once more.
  doubleClutch: { ...layup, grip: 'under', knee: .8, follow: [.5, .1, .96], ball: [[-.5, .28, .1, .52], [-.3, .3, .08, .84], [-.15, .34, .14, .6], [-.07, .42, .14, .72], [0, .5, .12, .92]],
    body: [[-.5, .06, 0, 0], [-.28, -.04, 0, .1], [-.13, .16, .04, .1], [0, .06, .08, .36], [.3, .05, .04, .12], [.7, 0, 0, 0]] },
  // Off both feet, through the bodies.
  power: { ...layup, feet: 2, knee: .2, elbows: .3, ball: [[-.5, .27, 0, .56], [-.3, .22, 0, .62], [-.14, .2, .06, .88], [0, .32, .08, .985]],
    body: [[-.5, .12, 0, 0], [-.26, .08, 0, 0], [0, 0, .04, .18], [.3, .03, .02, .08], [.7, 0, 0, 0]] },

  spotUp: jumper, freeThrow: { ...jumper, body: still },
  pullUp: { ...jumper, ball: [[-.5, .28, .1, .45], [-.32, .25, .07, .58], [-.18, .15, .08, .83], [-.09, .13, .09, .92], [0, .21, .07, .955]] },
  stepBack: { ...jumper, knee: .15, body: [[-.6, .12, 0, 0], [-.42, -.06, 0, 0], [-.2, -.08, 0, .1], [0, -.1, 0, .16], [.35, -.02, 0, .1], [.8, 0, 0, 0]] },
  // Falling away from the defender, with the legs swinging forward to balance.
  fadeaway: { ...jumper, knee: .45, follow: [.4, .06, .95], ball: [[-.5, .28, .02, .48], [-.34, .24, .05, .6], [-.2, .1, .08, .84], [-.1, .06, .09, .94], [0, .14, .07, .97]],
    body: [[-.5, .06, 0, 0], [-.3, -.04, 0, .05], [0, -.32, 0, .14], [.2, -.26, 0, .1], [.5, .05, 0, 0], [.9, 0, 0, 0]] },
  turnaround: { ...jumper, knee: .25, body: [[-.6, .16, 0, 0], [-.3, .02, .05, 0], [0, -.18, 0, .14], [.2, -.12, 0, .1], [.5, .03, 0, 0], [.9, 0, 0, 0]] },
  // Side on, the arm sweeping up and over from the far hip.
  hook: { ...jumper, hands: 'one', feet: 1, knee: .85, elbows: .3, follow: [.04, -.1, .985], ball: [[-.5, .27, .08, .5], [-.32, .16, .38, .52], [-.16, .04, .5, .8], [0, .04, .18, .99]],
    body: [[-.5, .1, 0, 0], [-.3, .05, -.06, -.1], [0, 0, .2, .05], [.3, .02, .08, .05], [.7, 0, 0, 0]] },
  // A soft push off one foot, let go early over the big player.
  floater: { ...jumper, hands: 'one', feet: 1, knee: .75, elbows: -.4, follow: [.4, .06, .95], ball: [[-.5, .28, .14, .5], [-.3, .26, .14, .62], [-.14, .24, .12, .84], [0, .32, .09, .96]],
    body: [[-.5, .08, 0, 0], [-.25, .02, 0, 0], [0, -.04, .06, .2], [.3, .02, .02, .1], [.7, 0, 0, 0]] },
};

/** The numbers of a row at a moment, carried smoothly from one row to the next. */
export function moment(rows: readonly Row[], when: number): number[] {
  const last = rows.length - 1, read = (i: number, k: number) => rows[i][k + 1];
  if (when <= rows[0][0]) return rows[0].slice(1);
  if (when >= rows[last][0]) return rows[last].slice(1);
  let i = 0;
  while (when > rows[i + 1][0]) i++;
  const wide = rows[i + 1][0] - rows[i][0], p = (when - rows[i][0]) / wide, p2 = p * p, p3 = p2 * p;
  const pace = (n: number, k: number) => n && n < last ? (read(n + 1, k) - read(n - 1, k)) / (rows[n + 1][0] - rows[n - 1][0]) * wide : 0;
  return rows[i].slice(1).map((from, k) => from * (2 * p3 - 3 * p2 + 1) + pace(i, k) * (p3 - 2 * p2 + p) + read(i + 1, k) * (3 * p2 - 2 * p3) + pace(i + 1, k) * (p3 - p2));
}

export type Shot = {
  style: ShotStyle; hand: Hand;
  /** Seconds a dunker keeps hold of the ring. */
  hang: number;
  /** A player's own way of shooting, from -1 to 1: where the ball is set and how long the hand stays up. */
  habit: number;
  /** With their back to the basket until it is time to turn. */
  posted: boolean;
};
/** What the stage knows about the shooter and the way in. `side` is where the shot comes from as the shooter sees the basket: 1 for the right, -1
 * for the left and 0 for straight in front. `spare` is how many metres higher they can go than a plain dunk needs. */
export type Setting = { finish?: 'dunk' | 'layup'; hand: Hand; side: -1 | 0 | 1; spare: number };

const own = (id: string, what: string) => (hash(`court-move:${what}:${id}`) % 1000) / 999;
/** Everybody has moves they like and moves they leave alone. */
const taste = (id: string, style: string) => .35 + 1.65 * own(id, style) ** 1.6;
function pick<T extends string>(id: string, chance: number, weights: Partial<Record<T, number>>): T {
  const rows = (Object.entries(weights) as [T, number][]).map(([style, weight]) => [style, weight * taste(id, style)] as const).filter(([, weight]) => weight > 0);
  let left = chance * rows.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [style, weight] of rows) if ((left -= weight) < 0) return style;
  return rows.at(-1)![0];
}

function dunkFor(action: CourtAction, id: string, chance: number, spare: number, alone: boolean): DunkStyle {
  if (action.finish === 'standingDunk') return pick<DunkStyle>(id, chance, { twoHands: 7, oneHand: 1.5 });
  if (action.finish === 'contactDunk') return pick<DunkStyle>(id, chance, { oneHand: 5, twoHands: 3, tomahawk: spare > 0 ? 2 : 0 });
  // The show is for players with height to spare, and mostly for an empty lane.
  const show = alone ? 2.4 : 1;
  return pick<DunkStyle>(id, chance, { oneHand: 5, twoHands: 3, tomahawk: spare > 0 ? 2.6 : 0, cradle: spare > .04 ? 1.4 * show : 0, windmill: spare > .1 ? 1.1 * show : 0, backwards: spare > .07 ? .9 * show : 0 });
}

function layupFor(action: CourtAction, id: string, chance: number, side: Setting['side']): LayupStyle {
  if (action.finish === 'standingLayup') return pick<LayupStyle>(id, chance, { power: 7, overhand: 2, scoop: 1 });
  if (action.finish === 'contactLayup') return pick<LayupStyle>(id, chance, { power: 2.5, scoop: 2.5, overhand: 3, doubleClutch: 2.5 });
  return pick<LayupStyle>(id, chance, { overhand: 4, fingerRoll: 4, euroStep: action.play ? 2.2 : 1.4, reverse: side ? 2 : 0, scoop: 1.2, doubleClutch: .7 });
}

function jumperFor(action: CourtAction, id: string, chance: number, option: string | undefined): JumperStyle {
  const { zone } = action, long = zone === 'above' || zone === 'corner';
  if (option === 'post') return pick<JumperStyle>(id, chance, zone === 'paint' ? { hook: 5, turnaround: 3, fadeaway: 1.6 } : { turnaround: 4, fadeaway: 4, hook: zone === 'mid' ? .4 : 0 });
  if (option === 'putback') return pick<JumperStyle>(id, chance, { floater: 3, hook: 2, pullUp: 2 });
  if (option === 'stepBack') return pick<JumperStyle>(id, chance, { stepBack: 7, fadeaway: long ? .6 : 2 });
  const dribbled = option ? ['drive', 'pullUp', 'push', 'reject', 'nail'].includes(option) : !action.assistId;
  if (!dribbled) return zone === 'paint' ? pick<JumperStyle>(id, chance, { floater: 3, hook: 2, spotUp: 3, turnaround: 1 }) : zone === 'mid' ? pick<JumperStyle>(id, chance, { spotUp: 7, fadeaway: 1 }) : 'spotUp';
  if (zone === 'paint') return pick<JumperStyle>(id, chance, { floater: 6, pullUp: 3, hook: .8 });
  return pick<JumperStyle>(id, chance, zone === 'mid' ? { pullUp: 6, fadeaway: 2, stepBack: 1.4 } : { pullUp: 5, stepBack: 2 });
}

/** The way a recorded shot is taken. */
export function shotFor(action: CourtAction, id: string, { finish, hand, side, spare }: Setting): Shot {
  const { play } = action, option = play?.option === undefined ? undefined : courtPlan(play.id).options[play.option]?.id, chance = chanceOf(action, 31), again = chanceOf(action, 57);
  const style: ShotStyle = action.kind === 'freeThrows' ? 'freeThrow' : finish === 'dunk' ? dunkFor(action, id, chance, spare, option === 'ahead' || option === 'backdoor' || option === 'push')
    : finish ? layupFor(action, id, chance, side) : jumperFor(action, id, chance, option);
  // On the way in from one side the outside hand keeps the body between the ball and the defender. Not everybody trusts their weaker one.
  const swap = finish === 'layup' && !['power', 'reverse', 'doubleClutch'].includes(style) && side === -hand && again < .35 + .5 * own(id, 'weaker hand');
  const holds = action.finish === 'contactDunk' ? .8 : action.finish === 'standingDunk' ? .5 : .4;
  return { style, hand: swap ? -hand as Hand : hand, habit: own(id, 'habit') * 2 - 1, posted: option === 'post' && !!play && play.id === 'postUp',
    hang: finish === 'dunk' && again < holds * (.6 + .8 * own(id, 'hang')) ? .34 + .24 * chanceOf(action, 83) : 0 };
}

export type StopStyle = 'swat' | 'smother' | 'catch' | 'poke' | 'rip' | 'intercept';
/** The way a recorded block or steal is made. A blocker who comes away with the ball takes it out of the air; a thief picks off a pass, pokes a
 * dribble loose or takes the ball out of somebody's hands. */
export function stopFor(action: CourtAction, { kept, gap, dribbled }: { kept: boolean; gap: number; dribbled: boolean }): StopStyle {
  if (action.kind === 'steal') return gap > 2.3 ? 'intercept' : dribbled ? 'poke' : 'rip';
  return kept ? 'catch' : chanceOf(action, 13) < .72 ? 'swat' : 'smother';
}

/** Where a dribble goes: the hand it is in on every bounce, and how it gets from one to the other. */
export type Handle = { hands: Hand[]; ways: ('front' | 'legs' | 'back' | undefined)[] };
/** `drift` says how quickly the player is moving to their right at the start of each bounce, in metres a second. */
export function handleFor(action: CourtAction | undefined, id: string, strong: Hand, drift: readonly number[], salt: number): Handle {
  const hands: Hand[] = [], ways: Handle['ways'] = [], flair = own(id, 'handle');
  let hand: Hand = drift[0] < -1.2 ? -1 : drift[0] > 1.2 ? 1 : strong, since = 2;
  for (let beat = 0; beat <= drift.length; beat++) {
    const chance = action ? chanceOf(action, 1000 + salt * 97 + beat) : .5, side = drift[Math.min(beat, drift.length - 1)];
    // Going one way it is in the hand on that side, away from the defender. Standing off somebody, a good handle shows it now and then.
    const change = since > 1 && beat > 0 && (side * hand < -1 || (Math.abs(side) < 1 && chance < .05 + .2 * flair));
    if (change) { hand = -hand as Hand; since = 0; const way = chance * 7919 % 1; ways[beat - 1] = way < .68 ? 'front' : way < .96 - .08 * flair ? 'legs' : 'back'; }
    hands.push(hand); since++;
  }
  return { hands, ways };
}

export type Party = 'salute' | 'pump' | 'point' | 'flex' | 'spread' | 'double' | 'pound' | 'raise' | 'ear' | 'roar';
const more: Party[] = ['pound', 'raise', 'ear', 'roar'];
/** A player mostly celebrates the way they always do. */
export const partyFor = (action: CourtAction | undefined, id: string, usual: Party): Party => action && chanceOf(action, 71) < .4 ? more[hash(`court-party:${id}`) % more.length] : usual;
