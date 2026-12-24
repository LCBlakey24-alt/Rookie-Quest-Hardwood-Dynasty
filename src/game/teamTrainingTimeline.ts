import type { TrainingFocus } from '../components/TrainingScreen';
import type { Team } from '../types/basketball';
import { advancePreparationDay, INDIVIDUAL_DAY, MATCH_DAY, PRACTICE_SLOTS, type ManagerRoutine } from './managerRoutine';
import type { StaffDepartment } from './staffDepartment';
import { runTeamTraining, teamTrainingLoad, teamTrainingSessions, teamTrainingSkillLabels } from './teamTrainingEffects';
import {adjacentPositions, positionFamiliarity, practicePosition} from './positionFamiliarity';
import { trainingTarget } from './individualTrainingTargets';
import { individualTrainingForDay, trainingForDay, TRAINING_PERIODS, type TeamTrainingPlan, type TrainingLogEntry } from './teamTrainingPlan';

const MAX_DATES_PER_FIXTURE = 32;
const MAX_LOG_ENTRIES = 60;
const MAX_PERSONAL_LOG_ENTRIES = 90;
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

function recoverNaturally(team: Team, exclude?: ReadonlySet<string>): Team {
  if (!team.roster.some((player) => (player.fatigue ?? 0) > 0)) return team;
  return { ...team, roster: team.roster.map((player) => player.fatigue && !exclude?.has(player.id)
    ? { ...player, fatigue: Math.max(0, player.fatigue - 2) } : player) };
}

function recentTrainingLoad(log: TrainingLogEntry[], day: number, playerId: string) {
  return log.reduce((total, entry) => {
    if (entry.playerId && entry.playerId !== playerId || entry.excludedPlayerIds?.includes(playerId)) return total;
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
    const rosterIds = new Set(roster.roster.map(player => player.id));
    const individual = Object.entries(individualTrainingForDay(plan, day)).filter(([id, assignment]) => {
      const player = roster.roster.find(p => p.id === id);
      const target = trainingTarget(assignment.target);
      return rosterIds.has(id) && !!player && !!target && (!target.position || adjacentPositions(player.position).includes(target.position));
    })
      .sort(([a], [b]) => a.localeCompare(b));
    if (!booked.length) roster = recoverNaturally(roster, recoveryFixture ? undefined : new Set(individual.map(([id]) => id)));
    // Full rest takes the whole date. Guided recovery has one effect per day, even on imported plans.
    const fullRest = booked.find(({block}) => block.session === 'rest');
    const recoveryOnce = booked.find(({block}) => block.session === 'recovery');
    const sessions = fullRest ? [fullRest] : recoveryFixture && booked.length
      ? [{ period: booked[0].period, block: { session: 'recovery' as const, intensity: 'Light' as const, coachId: undefined } }]
      : booked.filter(entry => entry.block.session !== 'recovery' || entry === recoveryOnce);
    const withoutIndividuals = Boolean(fullRest || recoveryFixture);
    for (const period of TRAINING_PERIODS) {
      const assigned = individual.filter(([, assignment]) => assignment.period === period);
      const scheduled = sessions.find(item => item.period === period);
      if (scheduled) {
        const {block} = scheduled;
        const exclude = new Set(withoutIndividuals ? [] : assigned.map(([id]) => id));
        const attendees = roster.roster.filter(player => !exclude.has(player.id));
        if (attendees.length) {
          const { team: updated, report } = runTeamTraining({
            team: { ...roster, roster: attendees }, session: block.session, intensity: block.intensity, department,
            coachId: block.coachId, recentLoad: id => recentTrainingLoad(history, day, id), phase,
          });
          const outcomes = new Map(updated.roster.map(player => [player.id, player]));
          roster = { ...roster, roster: roster.roster.map(player => outcomes.get(player.id) ?? player) };
          const title = teamTrainingSessions[block.session].label;
          const recovery = recoveryFixture ? ' · Fixture recovery priority' : '';
          const separate = exclude.size ? ' · ' + exclude.size + ' on individual drills' : '';
          const detail = report.intensity + ' · Fatigue ' + signed(report.averageFatigueChange) + ' average · ' + report.gains + ' skill gain'
            + (report.gains === 1 ? '' : 's') + ' · ' + report.skipped + ' sat out' + recovery + separate;
          history.push({ day, period, session: block.session, title,
            coach: report.coachName ?? (block.session === 'rest' ? 'Self-directed rest' : 'Staff lead'), detail,
            load: teamTrainingLoad(block.session, block.intensity), ...(exclude.size ? { excludedPlayerIds: [...exclude] } : {}) });
        }
      }
      for (const [id, assignment] of assigned) {
        const player = roster.roster.find(p => p.id === id);
        const target = trainingTarget(assignment.target);
        if (!player || !target || (target.position && !adjacentPositions(player.position).includes(target.position))) continue;
        const title = player.name + ' · ' + target.label;
        if (withoutIndividuals) {
          history.push({ day, period, playerId: id, title, coach: 'Club training',
            detail: fullRest ? 'Not run: team full rest.' : 'Not run: fixture recovery priority.', load: 0 });
          continue;
        }
        const { team: updated, report } = runTeamTraining({
          team: { ...roster, roster: [player] }, session: target.session, skillTargets: target.skills, individual: true,
          intensity: assignment.intensity, department, coachId: assignment.coachId, phase,
          recentLoad: recentTrainingLoad(history, day, id),
        });
        const outcome = report.players[0];
        const trained = target.position && !outcome.skipped
          ? practicePosition({...updated.roster[0], fatigue:player.fatigue}, target.position, report.coachFit ?? 50, assignment.intensity)
          : updated.roster[0];
        // Familiarity is based on fitness at the start of the session; retain actual fatigue from the drill.
        const developed = {...trained, fatigue:updated.roster[0].fatigue};
        roster = { ...roster, roster: roster.roster.map(p => p.id === id ? developed : p) };
        const gains = outcome.changes.filter(change => change.after > change.before)
          .map(change => teamTrainingSkillLabels[change.skill] + ': ' + change.before + ' → ' + change.after);
        const familiarity = target.position && !outcome.skipped ? ' · ' + target.position + ' familiarity ' + positionFamiliarity(player,target.position) + ' → ' + positionFamiliarity(developed,target.position) : '';
        const detail = outcome.skipped ? 'Sat out: ' + outcome.skipped.toLowerCase() + '.'
          : assignment.intensity + ' · Fatigue ' + signed(outcome.fatigueChange) + ' · '
            + (gains.length ? gains.join(' · ') : outcome.changes.length ? 'Progress logged; no rating point gained yet.' : 'No gain at current training limit.') + familiarity;
        history.push({ day, period, playerId: id, title, coach: report.coachName ?? 'Staff lead', detail,
          load: outcome.skipped ? 0 : teamTrainingLoad(target.session, assignment.intensity) });
      }
    }
  }
  const teamEntries = new Set(history.filter(entry => !entry.playerId).slice(-MAX_LOG_ENTRIES));
  const playerEntries = new Set(history.filter(entry => entry.playerId).slice(-MAX_PERSONAL_LOG_ENTRIES));
  return { team: roster, log: history.filter(entry => teamEntries.has(entry) || playerEntries.has(entry)) };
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
