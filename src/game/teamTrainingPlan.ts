import { teamTrainingIntensities, teamTrainingSessions, type TeamTrainingIntensity, type TeamTrainingSessionId } from './teamTrainingEffects';
import { trainingTarget, type PlayerTrainingAssignment } from './individualTrainingTargets';
import { gameDateMonth, gameMonthCells, gameMonthLabel } from './monthCalendar';

export const TRAINING_PERIODS = ['morning', 'afternoon', 'evening'] as const;
export type TrainingPeriod = typeof TRAINING_PERIODS[number];
export type TrainingBlock = { session: TeamTrainingSessionId; intensity: TeamTrainingIntensity; coachId?: string };
export type TrainingDayPlan = Partial<Record<TrainingPeriod, TrainingBlock>>;
export type TrainingLogEntry = { day: number; period: TrainingPeriod; title: string; coach: string; detail: string; load: number; session?: TeamTrainingSessionId; playerId?: string; excludedPlayerIds?: string[] };

export const TEAM_TRAINING_PRESETS = {
  balanced: { label: 'Balanced', description: 'Skills and defence with room for recovery.' },
  offence: { label: 'Offence', description: 'Shooting, finishing and playmaking.' },
  defence: { label: 'Defence', description: 'Interior and perimeter drills with lighter recovery work.' },
  physical: { label: 'Physical', description: 'Strength and explosiveness, split by recovery.' },
  recovery: { label: 'Recovery', description: 'Low-load recovery and rest. No hard drills.' },
} as const;
export type TrainingPresetId = keyof typeof TEAM_TRAINING_PRESETS;
export type TeamTrainingPlan = {
  enabled: boolean;
  days: Record<string, TrainingDayPlan>;
  individual?: Record<string, Record<string, PlayerTrainingAssignment>>;
  recurring?: TrainingPresetId;
  offseason?: { season: number; through: number };
};

export type TrainingMonthDay = {
  day: number; number: number; inMonth: boolean; today: boolean; locked: boolean;
  /** Before the club's first training week or after its last: no team training happens. */
  outside?: true;
  match?: string; plan: TrainingDayPlan; individuals?: Record<string, PlayerTrainingAssignment>;
};
export type TeamTrainingMonth = {
  month: number; label: string; canPrevious: boolean; canNext: boolean; days: readonly TrainingMonthDay[];
};

const dayMs = 86_400_000;
const AM = (session: TeamTrainingSessionId, intensity: TeamTrainingIntensity = 'Normal'): TrainingDayPlan =>
  ({ morning: { session, intensity } });
const lightRecovery = AM('recovery', 'Light');
const balanced = [AM('spotShooting'), {}, AM('perimeterDefence'), AM('playmaking','Light'), lightRecovery, {}, {}];
const presets: Record<TrainingPresetId, readonly TrainingDayPlan[]> = {
  balanced,
  offence: [AM('spotShooting'), AM('playmaking','Light'), {}, AM('finishing'), lightRecovery, {}, {}],
  defence: [AM('perimeterDefence'), AM('interiorDefence','Light'), {}, AM('perimeterDefence'), lightRecovery, {}, {}],
  physical: [AM('strength'), lightRecovery, {}, AM('explosiveness'), lightRecovery, {}, {}],
  recovery: [lightRecovery, {}, lightRecovery, {}, lightRecovery, {}, {}],
};
export const emptyTeamTrainingPlan: TeamTrainingPlan = { enabled: false, days: {} };

function presetDay(key: TrainingPresetId, day: number) {
  return presets[key][(new Date(day * dayMs).getUTCDay() + 6) % 7] ?? {};
}

export function lockedTrainingPreset(value: unknown): value is TrainingPresetId {
  return typeof value === 'string' && Object.hasOwn(TEAM_TRAINING_PRESETS, value);
}

export function trainingForDay(plan: TeamTrainingPlan | undefined, day: number): TrainingDayPlan {
  if (!plan?.enabled) return {};
  const custom = plan.days?.[String(day)];
  if (custom === undefined) return lockedTrainingPreset(plan.recurring) ? presetDay(plan.recurring, day) : {};
  return Object.fromEntries(TRAINING_PERIODS.flatMap((period) => {
    const block = custom?.[period];
    return block && Object.hasOwn(teamTrainingSessions, block.session) && teamTrainingIntensities.includes(block.intensity)
      ? [[period, block]] : [];
  }));
}

export function setTrainingDay(plan: TeamTrainingPlan | undefined, day: number, slots: TrainingDayPlan): TeamTrainingPlan {
  return { ...emptyTeamTrainingPlan, ...plan, enabled: true, days: { ...plan?.days, [day]: slots } };
}

export function individualTrainingForDay(plan: TeamTrainingPlan | undefined, day: number): Record<string, PlayerTrainingAssignment> {
  const assigned = plan?.individual?.[day];
  if (!assigned || typeof assigned !== 'object' || Array.isArray(assigned)) return {};
  return Object.fromEntries(Object.entries(assigned).filter(([id, assignment]) => id && assignment
    && TRAINING_PERIODS.includes(assignment.period) && teamTrainingIntensities.includes(assignment.intensity) && trainingTarget(assignment.target)));
}

export function setIndividualDay(plan: TeamTrainingPlan | undefined, day: number, assignments: Record<string, PlayerTrainingAssignment>): TeamTrainingPlan {
  return { ...emptyTeamTrainingPlan, ...plan, enabled: true, individual: { ...plan?.individual, [day]: assignments } };
}

export function applyTrainingMonth(plan: TeamTrainingPlan | undefined, preset: TrainingPresetId, month: number,
  editable: (date: number) => boolean, repeat?: boolean): TeamTrainingPlan {
  const days = { ...plan?.days };
  for (const cell of gameMonthCells(month)) {
    if (cell.inMonth && editable(cell.day)) days[cell.day] = presetDay(preset, cell.day);
  }
  return { ...emptyTeamTrainingPlan, ...plan, enabled: true, days, ...(repeat ? { recurring: preset } : {}) };
}

/** Training can start only after the last completed competitive day, whether regular or dated postseason. */
export function offseasonTrainingBlock(lastCompetitiveDay: number, nextOpeningDay: number) {
  const start = Math.min(lastCompetitiveDay + 35, nextOpeningDay - 14);
  const end = Math.min(start + 27, nextOpeningDay - 7);
  return start > lastCompetitiveDay && end >= start ? { start, end } : undefined;
}

export function buildTeamTrainingMonth(month: number, today: number, earliest: number, latest: number, editable: (day: number) => boolean,
  matches: ReadonlyMap<number, string>, plan: TeamTrainingPlan | undefined): TeamTrainingMonth {
  return { month, label: gameMonthLabel(month), canPrevious: month > gameDateMonth(earliest), canNext: month < gameDateMonth(latest),
    days: gameMonthCells(month).map((entry) => ({
      ...entry, today: entry.day === today, locked: !entry.inMonth || !editable(entry.day),
      ...(entry.inMonth && !matches.has(entry.day) && (entry.day < earliest || entry.day > latest) ? { outside: true as const } : {}),
      match: matches.get(entry.day), plan: matches.has(entry.day) ? {} : trainingForDay(plan ? { ...plan, enabled: true } : undefined, entry.day),
      ...(!matches.has(entry.day) && plan?.individual?.[entry.day] ? { individuals: individualTrainingForDay(plan, entry.day) } : {}),
    })) };
}
