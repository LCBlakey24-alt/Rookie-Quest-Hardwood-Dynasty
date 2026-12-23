import type { Player } from '../types/basketball';
import type { DetailedSkills } from './courtSkills';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const bodyByPosition = {
  PG: [188, 84], SG: [195, 91], SF: [201, 98], PF: [206, 106], C: [212, 113],
} as const;
function spread(id: string, trait: string, range: number) {
  let hash = 2166136261;
  for (const c of `${id}:physical-v1:${trait}`) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return (hash >>> 0) % (2 * range + 1) - range;
}

export function physicalProfile(player: Player, traits: DetailedSkills) {
  const [bodyHeight, bodyWeight] = bodyByPosition[player.position];
  const id = player.id;
  const height = bodyHeight + spread(id, 'stature', 7);
  const wingspan = height + 7 + spread(id, 'span', 9);
  const reach = Math.round(height * 1.25 + (wingspan - height) * .48);
  const weight = bodyWeight + Math.round((height - bodyHeight) * .65) + spread(id, 'mass', 8);
  const handSpan = Math.round((21 + (height - 190) * .1 + spread(id, 'hand', 16) / 10) * 10) / 10;
  const standingJump = clamp(Math.round(62 + (traits.vertical - 72) * .7 + spread(id, 'standing-jump', 10)), 30, 98);
  const approachJump = standingJump + clamp(Math.round(12 + (traits.acceleration - 72) * .25 + spread(id, 'approach-jump', 7)), 4, 25);
  const benchFive = 2.5 * Math.round(clamp(63 + (traits.strength - 65) * 1.03 + (weight - 93) * .2 + spread(id, 'bench-five', 7), 27.5, 125) / 2.5);
  const legStrength = clamp(Math.round(.65 * traits.strength + .23 * traits.vertical + .12 * traits.acceleration + spread(id, 'leg-drive', 6)), 25, 99);
  return { height, wingspan, reach, weight, handSpan, standingJump, approachJump, benchFive, legStrength };
}

export type Physical = ReturnType<typeof physicalProfile>;
export function physicalCourtEffects(p: Physical) {
  const maxStandingReach = p.reach + p.standingJump;
  const maxApproachReach = p.reach + p.approachJump;
  return {
    // Small contributions, not replacements for finishing, rim protection or box-out technique.
    rimFinish: clamp((maxApproachReach - 323) * .0011, -.024, .024),
    rimContest: clamp((maxStandingReach - 310) * .46, -10, 10),
    perimeterContest: clamp((p.wingspan - p.height - 7) * .38, -4, 4),
    contactContest: clamp((p.benchFive - 72.5) * .16 + (p.weight - 98) * .12, -6, 6),
    ballControl: clamp((p.handSpan - 22) * .002, -.006, .006),
    boxOut: clamp((maxStandingReach - 310) * .16 + (p.legStrength - 72) * .16 + (p.weight - 98) * .08, -7, 7),
  };
}

export function heightFeetInches(cm: number) {
  const inches = Math.round(cm / 2.54);
  return `${Math.floor(inches / 12)}′${inches % 12}″`;
}
