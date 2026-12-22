import { INDIVIDUAL_DAY, PRACTICE_SLOTS, practiceSlotLabel, prepDayLabel, type CalendarMode } from './managerRoutine';

/** The words for a club's training routine that depend on its calendar. Britain trains by the week, on
 *  Tuesday and Thursday. Every other league prepares game by game, in prep slots 2 and 4 before each one,
 *  and can play several games in a week, so nothing there is called weekly. */
export function routineWording(mode: CalendarMode = 'weekly') {
  const weekly = mode === 'weekly';
  const [first, second] = PRACTICE_SLOTS.map(({ slot }) => practiceSlotLabel(slot, mode));
  const individual = prepDayLabel(INDIVIDUAL_DAY, mode);
  const routine = weekly ? 'Weekly training' : 'Game-by-game training';
  return {
    /** Dashboard: who makes the practice and lineup calls. */
    owners: weekly ? 'Who runs the week' : 'Who runs preparation',
    /** Dashboard: the practices before the next game. */
    practice: weekly ? 'This week’s practice' : 'Practice before this game',
    defaultFocus: (focus: string) => weekly ? `Weekly default: ${focus}` : `Default practice: ${focus}`,
    defaultChoice: (focus: string) => weekly ? `Weekly default (${focus})` : `Default practice (${focus})`,
    useDefault: weekly ? 'Use weekly default' : 'Use default practice',
    /** A session's heading on the dashboard. */
    practiceSession: weekly ? 'Practice day' : 'Practice slot',
    recoverySession: weekly ? 'Recovery day' : 'Recovery slot',
    /** Staff page. */
    practiceLead: weekly ? 'Weekly practice lead' : 'Practice lead',
    lineupLead: weekly ? 'Weekly lineup lead' : 'Lineup lead',
    carryForward: weekly ? 'No upcoming club fixture. Weekly responsibilities will carry forward.'
      : 'No upcoming club fixture. Responsibilities will carry forward.',
    /** The simple routine of two practices, as opposed to the dated monthly calendar. */
    routine,
    useRoutine: `Use ${routine.toLowerCase()}`,
    routineSelected: `${routine} is selected. Edit a day or apply a preset to switch to monthly training.`,
    routineCell: weekly ? 'Weekly plan' : 'Per-game plan',
    defaultApplies: weekly
      ? `Applies to ${first} and ${second} unless changed on the dashboard or assigned to staff. Effects are per session.`
      : `Applies to ${first} and ${second} before every game unless changed on the dashboard or assigned to staff. Effects are per session.`,
    /** The one individual session, which shares the second practice. */
    individualHeading: `Individual training · ${individual}`,
    individualAssignment: `${individual} assignment`,
    individualPassed: weekly ? `This week’s ${individual} session has passed.` : `${individual} has passed for this game.`,
    /** Job offer and opening guide. */
    calls: weekly ? 'Who makes the weekly calls?' : 'Who makes the day-to-day calls?',
    planPractice: weekly ? 'Plan This Week’s Practice' : 'Plan Practice for the Opener',
    /** Offseason camps: fatigue carried into the first game of the new season. */
    campFatigue: (fatigue: number) => weekly ? `Week 1 camp fatigue: ${fatigue}.` : `Camp fatigue entering Round 1: ${fatigue}.`,
    campCost: (fatigue: number) => `Attendance adds ${fatigue} fatigue entering ${weekly ? 'Week' : 'Round'} 1.`,
  };
}
