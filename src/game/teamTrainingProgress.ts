import type { Player } from '../types/basketball';
import type { rimFinishLabels } from './rimFinishing';
import type { Skill } from './playerSkills';

export type TeamTrainingSkill = Skill | keyof typeof rimFinishLabels | 'strength' | 'vertical' | 'acceleration' | 'speedOffBall' | 'lateral';
export type TeamTrainingProgress = { progress: Partial<Record<TeamTrainingSkill, number>>; gains: Partial<Record<TeamTrainingSkill, number>> };
export const MAX_TRAINING_GAIN = 8;

export function teamTrainingBonus(player: Player, skill: string) {
  const value = Object.hasOwn(player.teamTraining?.gains ?? {}, skill) ? player.teamTraining?.gains[skill as TeamTrainingSkill] : undefined;
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(MAX_TRAINING_GAIN, Math.floor(value))) : 0;
}

export function teamTrainingRemainder(player: Player, skill: TeamTrainingSkill) {
  const value = player.teamTraining?.progress?.[skill];
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 1 ? value : 0;
}
