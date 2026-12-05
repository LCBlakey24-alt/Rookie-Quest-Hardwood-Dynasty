import { createDefaultRotation, resolveGameRotation } from './rotation';
import type { TrainingFocus } from '../components/TrainingScreen';
import type { RotationPlan, Team } from '../types/basketball';

export type DecisionOwner = 'manager' | 'staff';
export type ManagerRoutine = { day: number; training: DecisionOwner; lineup: DecisionOwner };
export const MATCH_DAY = 6;
export const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const defaultRoutine: ManagerRoutine = { day: 0, training: 'manager', lineup: 'manager' };

export function normaliseRoutine(value?: Partial<ManagerRoutine> | null): ManagerRoutine {
  return {
    day: typeof value?.day === 'number' && Number.isInteger(value.day) ? Math.max(0, Math.min(MATCH_DAY, value.day)) : 0,
    training: value?.training === 'staff' ? 'staff' : 'manager',
    lineup: value?.lineup === 'staff' ? 'staff' : 'manager',
  };
}

export function resolveTraining(team: Team, routine: ManagerRoutine, manualFocus: TrainingFocus): TrainingFocus {
  if (routine.training === 'manager') return manualFocus;
  const needRecovery = team.roster.some((player) => player.injury)
    || team.roster.filter((player) => (player.fatigue ?? 0) >= 45).length >= 2;
  return needRecovery ? 'Conditioning' : 'Balanced';
}

export function resolveLineup(team: Team, planned: RotationPlan, routine: ManagerRoutine): RotationPlan {
  if (routine.lineup === 'manager') return resolveGameRotation(team, planned);
  const evaluated = {
    ...team,
    roster: team.roster.map((player) => ({
      ...player,
      overall: player.overall - ((player.fatigue ?? 0) * 0.10)
        - (player.injury?.severity === 'Major' ? 40 : player.injury?.severity === 'Minor' ? 20 : player.injury ? 8 : 0),
    })),
  };
  const available = evaluated.roster.filter((player) => player.injury?.severity !== 'Major');
  if (available.length < 5) return createDefaultRotation(evaluated);
  const rotation = createDefaultRotation({ ...evaluated, roster: available });
  const byPlayer = new Map(rotation.map((entry) => [entry.playerId, entry]));
  return resolveGameRotation(team, team.roster.map((player, index) => byPlayer.get(player.id) ?? {
    playerId: player.id, minutes: 0, isStarter: false, benchOrder: rotation.length + index + 1,
  }));
}

export function advancePreparationDay(team: Team, routine: ManagerRoutine, manualFocus: TrainingFocus) {
  if (routine.day >= MATCH_DAY) return { team, routine };
  const practice = routine.day === 1 || routine.day === 3;
  const focus = resolveTraining(team, routine, manualFocus);
  const recovery = practice ? (focus === 'Conditioning' ? 2 : 0) : 2;
  return {
    team: recovery === 0 ? team : {
      ...team,
      roster: team.roster.map((player) => ({ ...player, fatigue: Math.max(0, (player.fatigue ?? 0) - recovery) })),
    },
    routine: { ...routine, day: routine.day + 1 },
  };
}

export function prepareForMatch(team: Team, routine: ManagerRoutine, manualFocus: TrainingFocus) {
  let prepared = { team, routine };
  while (prepared.routine.day < MATCH_DAY) {
    prepared = advancePreparationDay(prepared.team, prepared.routine, manualFocus);
  }
  return prepared;
}
