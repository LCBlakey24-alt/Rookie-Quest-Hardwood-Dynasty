import type { TrainingFocus } from '../components/TrainingScreen';
import type { Team } from '../types/basketball';
import { advancePreparationDay, INDIVIDUAL_DAY, MATCH_DAY, PRACTICE_SLOTS, type ManagerRoutine } from './managerRoutine';
import type { StaffDepartment } from './staffDepartment';
import { runTeamTraining, teamTrainingLoad, teamTrainingSessions } from './teamTrainingEffects';
import { trainingForDay, TRAINING_PERIODS, type TeamTrainingPlan, type TrainingLogEntry } from './teamTrainingPlan';

const MAX_DATES_PER_FIXTURE = 32;
const MAX_LOG_ENTRIES = 60;
const signed = (value: number) => value > 0 ? `+${value}` : String(value);

function validDay(day: number | undefined): day is number {
  return typeof day === 'number' && Number.isSafeInteger(day) && day >= 0;
}

/** Full list of off days for a dated fixture. Adjacent games have no clear dates. */
export function trainingPrepDays(fixtureDay?: number, priorFixtureDay?: number): number[] {
  if (!validDay(fixtureDay)) return [];
  const start = validDay(priorFixtureDay) ? priorFixtureDay + 1 : Math.max(0, fixtureDay - MATCH_DAY);
  if (start >= fixtureDay) return [];
  // Higher than every supported cadence. Bound malformed/imported date spans.
  const first = Math.max(start, fixtureDay - MAX_DATES_PER_FIXTURE);
  return Array.from({ length: fixtureDay - first }, (_, index) => first + index);
}

function recoverNaturally(team: Team): Team {
  if (!team.roster.some((player) => (player.fatigue ?? 0) > 0)) return team;
  return { ...team, roster: team.roster.map((player) => player.fatigue
    ? { ...player, fatigue: Math.max(0, player.fatigue - 2) } : player) };
}

function recentTrainingLoad(log: TrainingLogEntry[], day: number) {
  return log.reduce((total, entry) => {
    const elapsed = day - entry.day;
    const weight = elapsed === 0 ? 1 : elapsed === 1 ? .7 : elapsed === 2 ? .4 : 0;
    return total + entry.load * weight;
  }, 0);
}

type RunTrainingDays = {
  team: Team;
  days: readonly number[];
  plan?: TeamTrainingPlan;
  log?: TrainingLogEntry[];
  department?: StaffDepartment;
  recoveryFixture?: boolean;
  phase?: 'season' | 'offseason';
};

/** Days advance atomically; the caller retains the routine day or offseason date cursor. */
export function runTrainingDays({ team, days, plan, log = [], department, recoveryFixture = false, phase = 'season' }: RunTrainingDays) {
  if (!plan?.enabled || !days.length) return { team, log };
  const lastLogged = log.reduce((last, entry) => Math.max(last, entry.day), -1);
  const orderedDays = [...new Set(days.filter(validDay))].sort((a, b) => a - b);
  const history = [...log];
  let roster = team;
  for (const day of orderedDays) {
    if (day <= lastLogged) continue;
    const schedule = trainingForDay(plan, day);
    const booked = TRAINING_PERIODS.flatMap((period) => schedule[period] ? [{ period, block: schedule[period]! }] : []);
    if (!booked.length) {
      roster = recoverNaturally(roster);
      continue;
    }
    // Full rest takes the whole date. Guided recovery has one effect per day, even on imported plans.
    const fullRest = booked.find(({block}) => block.session === 'rest');
    const recoveryOnce = booked.find(({block}) => block.session === 'recovery');
    const sessions = fullRest ? [fullRest] : recoveryFixture
      ? [{ period: booked[0].period, block: { session: 'recovery' as const, intensity: 'Light' as const, coachId: undefined } }]
      : booked.filter(entry => entry.block.session !== 'recovery' || entry === recoveryOnce);
    for (const { period, block } of sessions) {
      const { team: updated, report } = runTeamTraining({
        team: roster, session: block.session, intensity: block.intensity, department,
        coachId: block.coachId,
        recentLoad: recentTrainingLoad(history, day), phase,
      });
      roster = updated;
      const title = teamTrainingSessions[block.session].label;
      const recovery = recoveryFixture ? ' · Fixture recovery priority' : '';
      const detail = `${report.intensity} · Fatigue ${signed(report.averageFatigueChange)} average · ${report.gains} skill gain${report.gains === 1 ? '' : 's'} · ${report.skipped} sat out${recovery}`;
      history.push({ day, period, session: block.session, title, coach: report.coachName ?? (block.session === 'rest' ? 'Self-directed rest' : 'Staff lead'), detail, load: teamTrainingLoad(block.session, block.intensity) });
    }
  }
  return { team: roster, log: history.slice(-MAX_LOG_ENTRIES) };
}

type DatedPrep = {
  team: Team;
  routine: ManagerRoutine;
  manualFocus: TrainingFocus;
  dates?: readonly number[];
  clearDays?: number;
  recoveryFixture?: boolean;
  plan?: TeamTrainingPlan;
  log?: TrainingLogEntry[];
  phase?: 'season' | 'offseason';
};

export function runDatedPrepStep({ team, routine, manualFocus, dates, clearDays, recoveryFixture, plan, log = [], phase }: DatedPrep) {
  if (!plan?.enabled || dates === undefined) {
    return { ...advancePreparationDay(team, routine, manualFocus, clearDays, recoveryFixture), log };
  }
  if (routine.day >= MATCH_DAY) return { team, routine, log };
  const ordered = [...new Set(dates.filter(validDay))].sort((a, b) => a - b);
  const start = Math.floor(routine.day * ordered.length / MATCH_DAY);
  const end = Math.floor((routine.day + 1) * ordered.length / MATCH_DAY);
  const trained = runTrainingDays({ team, days: ordered.slice(start, end), plan, log, department: routine.department, recoveryFixture, phase });
  const next = { ...routine, day: routine.day + 1 };
  if (next.day > INDIVIDUAL_DAY) delete next.individual;
  const slot = PRACTICE_SLOTS.find((entry) => entry.day === routine.day)?.slot;
  if (slot && routine.overrides?.practice?.[slot]) {
    const practice = { ...routine.overrides.practice };
    delete practice[slot];
    if (Object.keys(practice).length) next.overrides = { ...routine.overrides, practice };
    else if (routine.overrides.lineup) next.overrides = { lineup: true };
    else delete next.overrides;
  }
  return { ...trained, routine: next };
}

export function prepareDatedMatch(input: DatedPrep) {
  let prepared = { team: input.team, routine: input.routine, log: input.log ?? [] };
  while (prepared.routine.day < MATCH_DAY) prepared = runDatedPrepStep({ ...input, ...prepared });
  return prepared;
}
