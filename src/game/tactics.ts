import type { RotationTimeline } from './rotationTimeline';
import type { OffensiveRole } from './playerSkills';

export type Pace = 'Slow' | 'Balanced' | 'Fast';
export type OffensiveFocus = 'Inside' | 'Balanced' | 'Three-Point Heavy' | 'Transition';
export type DefensiveStyle = 'Man-to-Man' | 'Zone' | 'Press';
export type ReboundingFocus = 'Get Back' | 'Balanced' | 'Crash Boards';
export const scoringPriorities=['Team balance','Top three scorers','Selected players'] as const;
export type ScoringPriority=typeof scoringPriorities[number];
export function scoringPriority(value:unknown):ScoringPriority{return scoringPriorities.find(v=>v===value)??scoringPriorities[0];}
export function selectedScoringIds(value:unknown):string[]{return Array.isArray(value)?[...new Set(value.filter((v):v is string=>typeof v==='string'))].slice(0,5):[];}
export type UsageFocus = 'Balanced' | 'Star Player' | 'Guards' | 'Bigs';

export const legacySetPlays = ['Corner Kickout', 'High Pick-and-Roll', 'Early Outlet', 'Side Pick-and-Roll', 'Pick-and-Pop',
  'Dribble Hand-off', 'Give-and-Go', 'Pin-down', 'Flare Screen', 'Backdoor Cut', 'Post Split', 'Isolation', 'Horns',
  'Zone Flash', 'Zone Overload', 'Press Break', 'Spain Pick-and-Roll', 'Double Drag', 'Stagger Screens', 'High-Low Post', 'Hammer'] as const;
export const addedSetPlays = ['Chicago Action','Iverson Cut','Pistol','Ghost Screen','UCLA Cut','Wedge Screen'] as const;
export const setPlays = [...legacySetPlays,...addedSetPlays] as const;
export type SetPlay = typeof setPlays[number];

export const offensiveRotations=['Balanced read & react','5-Out Pass, Cut & Replace','5-Out Screen Away','4-Out 1-In Motion','Continuity Ball Screen'] as const;
export type OffensiveRotation=typeof offensiveRotations[number];
export function offensiveRotation(value:unknown):OffensiveRotation {return offensiveRotations.find(x=>x===value)??offensiveRotations[0];}

export type TacticalSettings = {
  pace: Pace;
  offensiveFocus: OffensiveFocus;
  defensiveStyle: DefensiveStyle;
  reboundingFocus: ReboundingFocus;
  usageFocus: UsageFocus;
  setPlay?: SetPlay;
  /** Undefined keeps the original automatic weighting for legacy saves. Explicit values are desired call probability. */
  setPlayFrequency?: number;
  offensiveRotation?: OffensiveRotation;
  scoringPriority?: ScoringPriority;
  scoringPlayerIds?: string[];
  rotationTimeline?: RotationTimeline;
  playerRoles?: Record<string, OffensiveRole>;
};

export function validPlayFrequency(value: unknown): number | undefined {
  return typeof value==='number' && Number.isFinite(value) ? Math.max(0,Math.min(100,Math.round(value))) : undefined;
}

/** Select whether to call the preference on this trip. Older saves consume no extra RNG. */
export function chooseFeaturedPlay<T>(play: T | undefined, value: unknown, random: () => number): T | undefined {
  const percentage=validPlayFrequency(value);
  if(!play||percentage===0)return undefined;
  return percentage===undefined||percentage===100||random()<percentage/100 ? play : undefined;
}

export const defaultTactics: TacticalSettings = {
  pace: 'Fast',
  offensiveFocus: 'Transition',
  defensiveStyle: 'Man-to-Man',
  reboundingFocus: 'Balanced',
  usageFocus: 'Balanced',
};

export const tacticOptions = {
  pace: ['Slow', 'Balanced', 'Fast'] as Pace[],
  offensiveFocus: ['Inside', 'Balanced', 'Three-Point Heavy', 'Transition'] as OffensiveFocus[],
  defensiveStyle: ['Man-to-Man', 'Zone', 'Press'] as DefensiveStyle[],
  reboundingFocus: ['Get Back', 'Balanced', 'Crash Boards'] as ReboundingFocus[],
  usageFocus: ['Balanced', 'Star Player', 'Guards', 'Bigs'] as UsageFocus[],
};
