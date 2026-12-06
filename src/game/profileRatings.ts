import { detailedSkills, handSkills, type DetailedSkills } from './courtSkills';
import { skillLabels, type OffensiveRole, type PlayerSkills, type Skill } from './playerSkills';
import type { Player } from '../types/basketball';

type Attribute = Exclude<Skill, 'handle' | 'pass'> | DetailedSkillsKey | 'leftHandle' | 'rightHandle';
type DetailedSkillsKey = keyof DetailedSkills;

export const profileAttributeGroups: ReadonlyArray<{ title: string; keys: readonly Attribute[] }> = [
  { title: 'Shooting & finishing', keys: ['finish', 'paint', 'mid', 'corner', 'above', 'freeThrow'] },
  { title: 'Handling & passing', keys: ['leftHandle', 'rightHandle', 'shortPass', 'longPass', 'bouncePass'] },
  { title: 'Defence & rebounding', keys: ['perimeter', 'insideDefence', 'postDefence', 'protect', 'blocking', 'stealing', 'offensiveBoard', 'defensiveBoard'] },
  { title: 'Athleticism', keys: ['speedWithBall', 'speedOffBall', 'acceleration', 'vertical', 'strength', 'lateral'] },
];

export const profileAttributeLabels: Record<Attribute, string> = {
  ...skillLabels,
  leftHandle: 'Left-hand dribbling', rightHandle: 'Right-hand dribbling',
  shortPass: 'Short passing', longPass: 'Long passing', bouncePass: 'Bounce passing',
  insideDefence: 'Inside defence', postDefence: 'Post defence', blocking: 'Shot blocking', stealing: 'Stealing',
  speedWithBall: 'Speed with the ball', speedOffBall: 'Speed without the ball',
  acceleration: 'Acceleration', vertical: 'Vertical leap', strength: 'Strength', lateral: 'Lateral quickness',
};

const playingRoles = {
  'Corner Spacer': ['corner', 'above', 'speedOffBall', 'shortPass'],
  'Lead Creator': ['leftHandle', 'rightHandle', 'shortPass', 'longPass', 'bouncePass', 'speedWithBall', 'acceleration'],
  'Roll Big': ['finish', 'paint', 'vertical', 'strength', 'offensiveBoard'],
  'Perimeter Stopper': ['perimeter', 'lateral', 'stealing', 'acceleration'],
  'Rim Anchor': ['protect', 'insideDefence', 'postDefence', 'blocking', 'defensiveBoard', 'vertical'],
} as const satisfies Record<string, readonly Attribute[]>;

export type RatingLens = 'Current role' | 'All ratings' | keyof typeof playingRoles;
export const ratingLenses: readonly RatingLens[] = ['Current role', 'All ratings', 'Corner Spacer', 'Lead Creator', 'Roll Big', 'Perimeter Stopper', 'Rim Anchor'];

export function roleKeys(lens: RatingLens, currentRole: OffensiveRole): readonly Attribute[] {
  if (lens === 'All ratings') return [];
  if (lens === 'Current role') return currentRole === 'Automatic' ? [] : playingRoles[currentRole];
  return playingRoles[lens];
}

export function coreProfileRatings(player: Player, skills: PlayerSkills) {
  const hand = handSkills(player, skills.handle);
  return { ...skills, ...detailedSkills(player, skills), leftHandle: hand.left, rightHandle: hand.right, hand };
}
