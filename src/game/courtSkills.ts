import { athleticLoss, preCurveOverall } from './careerAging';
import { teamTrainingBonus } from './teamTrainingProgress';
import type { Player } from '../types/basketball';
import type { PlayerSkills, ShotZone } from './playerSkills';

export const courtBands = [
  { label: 'At the basket', spots: [
    { id: 'rimLeft', label: 'Left of rim', zone: 'rim' },
    { id: 'rimCentre', label: 'Under basket', zone: 'rim' },
    { id: 'rimRight', label: 'Right of rim', zone: 'rim' },
  ] },
  { label: 'Short paint', spots: [
    { id: 'paintLeftBlock', label: 'Left block', zone: 'paint' },
    { id: 'paintLeftLane', label: 'Left lane', zone: 'paint' },
    { id: 'paintCentre', label: 'Middle paint', zone: 'paint' },
    { id: 'paintRightLane', label: 'Right lane', zone: 'paint' },
    { id: 'paintRightBlock', label: 'Right block', zone: 'paint' },
  ] },
  { label: 'Mid-range', spots: [
    { id: 'midLeftBaseline', label: 'Left baseline', zone: 'mid' },
    { id: 'midLeftElbow', label: 'Left elbow', zone: 'mid' },
    { id: 'midCentre', label: 'Centre mid-range', zone: 'mid' },
    { id: 'midRightElbow', label: 'Right elbow', zone: 'mid' },
    { id: 'midRightBaseline', label: 'Right baseline', zone: 'mid' },
  ] },
  { label: 'Three-point', spots: [
    { id: 'threeLeftCorner', label: 'Left corner three', zone: 'corner' },
    { id: 'threeLeftWing', label: 'Left wing three', zone: 'above' },
    { id: 'threeTop', label: 'Top of key three', zone: 'above' },
    { id: 'threeRightWing', label: 'Right wing three', zone: 'above' },
    { id: 'threeRightCorner', label: 'Right corner three', zone: 'corner' },
  ] },
] as const;

type Spot = typeof courtBands[number]['spots'][number];
type Hand = 'left' | 'right';
export type HandSkills = { left: number; right: number; dominant: Hand };
export type CourtSpotId = Spot['id'];
export type SpotRatings = Record<CourtSpotId, number>;
export const courtSpots: readonly Spot[] = courtBands.flatMap((band) => [...band.spots]);
const spotsByZone = {
  rim: courtSpots.filter((spot) => spot.zone === 'rim'),
  paint: courtSpots.filter((spot) => spot.zone === 'paint'),
  mid: courtSpots.filter((spot) => spot.zone === 'mid'),
  corner: courtSpots.filter((spot) => spot.zone === 'corner'),
  above: courtSpots.filter((spot) => spot.zone === 'above'),
};
const zoneBase = { rim: 'finish', paint: 'paint', mid: 'mid', corner: 'corner', above: 'above' } as const;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function stableNumber(id: string, key: string) {
  let hash = 2166136261;
  for (const char of `${id}:${key}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function spotRatings(player: Player, base: PlayerSkills): SpotRatings {
  const values = {} as SpotRatings;
  for (const zone of Object.keys(spotsByZone) as ShotZone[]) {
    const spots = spotsByZone[zone];
    const offsets = spots.map(({ id }) => stableNumber(player.id, id) % 23 - 11);
    const average = offsets.reduce((sum, n) => sum + n, 0) / offsets.length;
    spots.forEach(({ id }, i) => { values[id] = clamp(Math.round(base[zoneBase[zone]] + offsets[i] - average), 25, 99); });
  }
  return values;
}

// The coarse zone still comes from role/tactics. Within it, stronger spots naturally
// receive more attempts, without making the weaker side disappear or rewriting box scores.
export function chooseCourtSpot(zone: ShotZone, ratings: SpotRatings, roll: number): Spot {
  const spots = spotsByZone[zone];
  const weights = spots.map(({ id }) => Math.max(24, ratings[id] - 30) ** 2);
  let remaining = roll * weights.reduce((sum, n) => sum + n, 0);
  for (let i = 0; i < spots.length; i++) {
    remaining -= weights[i];
    if (remaining < 0) return spots[i];
  }
  return spots[spots.length - 1];
}

export function hasAmbidextrousDribble(playerId: string) {
  // One authored stock player. By design, about 1% of generated prospects inherit the trait.
  return playerId === 'newcastle-2' || (/^intake-\d+-\d+$/.test(playerId)
    && stableNumber(playerId, 'ambidextrous-dribble-v1') % 100 === 0);
}

export function handSkills(player: Player, overallHandle: number, rareHands = true): HandSkills {
  const dominant: Hand = player.id === 'bristol-2' ? 'right' : player.id === 'newcastle-1' ? 'left'
    : stableNumber(player.id, 'dominant-hand') % 9 === 0 ? 'left' : 'right';
  const oldSplit = player.id === 'bristol-2' ? 13 : player.id === 'newcastle-1' ? 3
    : stableNumber(player.id, 'dribble-gap') % 13;
  const split = rareHands ? hasAmbidextrousDribble(player.id) ? 0 : Math.max(1, oldSplit) : oldSplit;
  const strong = clamp(overallHandle + split, 25, 99);
  const baseWeak = clamp(overallHandle - split, 25, 99);
  const training = rareHands && Number.isFinite(player.weakHandTraining)
    ? clamp(Math.floor(player.weakHandTraining ?? 0), 0, 8) : 0;
  const weak = training && strong > baseWeak ? Math.min(strong - 1, baseWeak + training) : baseWeak;
  return dominant === 'left' ? { left: strong, right: weak, dominant } : { left: weak, right: strong, dominant };
}

// This describes dribbling only; the engine does not track shooting-hand preference.
export function dribblingHandLabel(skills: HandSkills) {
  if (skills.left === skills.right) return 'Ambidextrous dribbler';
  return skills.dominant === 'left' ? 'Left-hand dominant' : 'Right-hand dominant';
}

export function preferredHandShare(skills: HandSkills) {
  return clamp(.5 + Math.abs(skills.left - skills.right) * .015, .5, .9);
}

export function dribbleDecision(skills: HandSkills, perimeter: number, style: 'Man-to-Man' | 'Zone' | 'Press', roll: number) {
  const preferred = preferredHandShare(skills);
  // Good pressing defenders anticipate predictable handlers; balanced players are
  // harder to shade. Hand choice and the pressure cost are separate effects.
  const shade = style === 'Press' ? clamp((perimeter - 45) / 55, 0, 1) * (preferred - .5) : 0;
  const forcedWeak = roll >= preferred - shade && roll < preferred;
  const hand = roll < preferred - shade ? skills.dominant : skills.dominant === 'left' ? 'right' : 'left';
  return { hand, forcedWeak, rating: skills[hand], predictabilityCost: shade * .075 };
}

export const detailGroups = [
  { label: 'Movement', ratings: {
    speedWithBall: 'Speed with the ball', speedOffBall: 'Speed without the ball', acceleration: 'Acceleration',
    vertical: 'Vertical leap', strength: 'Strength', lateral: 'Lateral quickness',
  } },
  { label: 'Defensive technique', ratings: {
    insideDefence: 'Inside defence', postDefence: 'Post defence', blocking: 'Shot blocking', stealing: 'Stealing',
  } },
  { label: 'Pass types', ratings: {
    shortPass: 'Short passing', longPass: 'Long passing', bouncePass: 'Bounce passing',
  } },
] as const;

export type DetailedSkills = {
  [K in keyof typeof detailGroups[0]['ratings'] | keyof typeof detailGroups[1]['ratings'] | keyof typeof detailGroups[2]['ratings']]: number;
};

type PassSkill = 'shortPass' | 'longPass' | 'bouncePass';

export function detailedSkills(player: Player, base: PlayerSkills): DetailedSkills {
  const big = player.position === 'C' || player.position === 'PF';
  const guard = player.position === 'PG' || player.position === 'SG';
  const score = (key: keyof DetailedSkills, value: number) => clamp(Math.round(value + (stableNumber(player.id, key) % 15 - 7) + teamTrainingBonus(player, key)), 25, 99);
  const ovr = preCurveOverall(player), loss=athleticLoss(player);
  return {
    speedWithBall: score('speedWithBall', .6 * (ovr-loss) + .4 * base.handle + (guard ? 4 : big ? -4 : 0)),
    speedOffBall: score('speedOffBall', ovr-loss + (guard ? 5 : big ? -4 : 0)),
    acceleration: score('acceleration', ovr-loss + (guard ? 4 : big ? -3 : 0) + (player.archetype === 'Slasher' ? 5 : 0)),
    vertical: score('vertical', ovr-loss + (player.archetype === 'Rim Protector' || player.archetype === 'Slasher' ? 6 : 0)),
    strength: score('strength', ovr-.55*loss + (big ? 9 : guard ? -6 : 0)),
    lateral: score('lateral', .5 * (ovr-loss) + .5 * base.perimeter + (guard ? 4 : big ? -4 : 0)),
    insideDefence: score('insideDefence', .35 * (ovr-loss) + .65 * base.protect + (big ? 3 : 0)),
    postDefence: score('postDefence', .3 * (ovr-.55*loss) + .7 * base.protect + (big ? 8 : -5)),
    blocking: score('blocking', base.protect + (player.archetype === 'Rim Protector' ? 6 : 0)),
    stealing: score('stealing', .45 * (ovr-loss) + .55 * base.perimeter + (player.archetype === 'Lockdown Defender' ? 5 : 0)),
    shortPass: score('shortPass', base.pass + 2),
    longPass: score('longPass', base.pass + (player.archetype === 'Floor General' ? 7 : 0)),
    bouncePass: score('bouncePass', base.pass + (player.archetype === 'Playmaking Big' ? 7 : 0)),
  };
}

export function passType(zone: ShotZone, transition: boolean): PassSkill {
  if (transition && zone !== 'paint') return 'longPass';
  if (zone === 'rim' || zone === 'paint') return 'bouncePass';
  return 'shortPass';
}

export function detailedShotContest(spot: Spot, defender: DetailedSkills, base: PlayerSkills) {
  switch (spot.id) {
    case 'paintLeftBlock':
    case 'paintRightBlock':
      return .45 * base.protect + .45 * defender.postDefence + .1 * defender.strength;
    case 'rimLeft':
    case 'rimCentre':
    case 'rimRight':
      return .45 * base.protect + .25 * defender.insideDefence + .25 * defender.blocking + .05 * defender.vertical;
    default:
      return spot.zone === 'paint' ? .55 * base.protect + .45 * defender.insideDefence : .85 * base.perimeter + .15 * defender.lateral;
  }
}
