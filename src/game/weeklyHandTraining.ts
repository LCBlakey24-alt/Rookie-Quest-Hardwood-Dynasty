import type { Player, Team } from '../types/basketball';
import { weakHandCampCandidate } from './individualDevelopment';

export const INDIVIDUAL_FATIGUE = 4;
export const INDIVIDUAL_FATIGUE_LIMIT = 65;
export type IndividualPlan = { playerId: string } | { delegate: true };
export type HandPractice = { hand: 'left' | 'right'; before: number; after: number; fatigue: number };
type Reason = 'Injured' | 'Too fatigued' | 'No room to improve';
export type IndividualResult =
  | { status: 'completed'; playerName: string; selectedBy: string; practice: HandPractice }
  | { status: 'skipped'; playerName?: string; selectedBy: string; reason: Reason | 'Player no longer at club' | 'No eligible player' };

export function individualTrainingBlock(player: Player): Reason | undefined {
  if (player.injury) return 'Injured';
  if ((player.fatigue ?? 0) >= INDIVIDUAL_FATIGUE_LIMIT) return 'Too fatigued';
  if (!weakHandCampCandidate(player).gain) return 'No room to improve';
}

export function normaliseIndividualPlan(plan?: IndividualPlan): IndividualPlan | undefined {
  if (!plan || typeof plan !== 'object') return;
  if ('delegate' in plan && plan.delegate === true) return { delegate: true };
  if ('playerId' in plan && typeof plan.playerId === 'string' && plan.playerId.length > 0) return { playerId: plan.playerId };
}

export function completeIndividualTraining(team: Team, plan: IndividualPlan, coach: string): { team: Team; result: IndividualResult } {
  const selectedBy = 'delegate' in plan ? coach : 'GM';
  const player = 'delegate' in plan
    ? team.roster.filter((p) => !individualTrainingBlock(p))
      .sort((a, b) => (b.position === 'PG' || b.position === 'SG' ? 1 : 0) - (a.position === 'PG' || a.position === 'SG' ? 1 : 0)
        || (a.fatigue ?? 0) - (b.fatigue ?? 0) || a.id.localeCompare(b.id))[0]
    : team.roster.find(({ id }) => id === plan.playerId);
  if (!player) return { team, result: { status: 'skipped', selectedBy,
    reason: 'delegate' in plan ? 'No eligible player' : 'Player no longer at club' } };
  const reason = individualTrainingBlock(player);
  if (reason) return { team, result: { status: 'skipped', playerName: player.name, selectedBy, reason } };
  const { hand, before, current } = weakHandCampCandidate(player);
  const practice = { hand, before, after: before + 1, fatigue: INDIVIDUAL_FATIGUE };
  return { team: { ...team, roster: team.roster.map((p) => p.id === player.id ? {
    ...p, weakHandTraining: current + 1, fatigue: (p.fatigue ?? 0) + practice.fatigue, lastHandPractice: practice,
  } : p) }, result: { status: 'completed', playerName: player.name, selectedBy, practice } };
}

export function handPracticeLine(result: IndividualResult) {
  const label = result.playerName ? `${result.playerName} · ` : '';
  return result.status === 'completed'
    ? `${label}${result.practice.hand === 'left' ? 'Left' : 'Right'}-hand dribbling ${result.practice.before} → ${result.practice.after} · +${result.practice.fatigue} fatigue · Selected by ${result.selectedBy}`
    : `${label}Session skipped: ${result.reason.toLowerCase()} · Selected by ${result.selectedBy}`;
}
