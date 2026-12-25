import { managerCoachingPractice } from './managerProfile';
import type { CoachPlayProfile } from './playbook';
import { normaliseReportLead } from './postgameStaff';
import { dutyLead, normaliseDepartment, type StaffDepartment } from './staffDepartment';
import { playerSkills } from './playerSkills';
import { createDefaultRotation, resolveGameRotation } from './rotation';
import type { TrainingFocus } from '../components/TrainingScreen';
import { completeIndividualTraining, handPracticeLine, normaliseIndividualPlan, type IndividualPlan, type IndividualResult } from './weeklyHandTraining';
import type { RotationPlan, Team } from '../types/basketball';

export type DecisionOwner = 'manager' | 'staff';
export type PracticeSlot = 'tuesday' | 'thursday';
export type PracticeEffect = {
  slot: PracticeSlot;
  focus: TrainingFocus;
  owner: DecisionOwner;
  staffName?: string;
  individual?: IndividualResult;
  form: number;
  morale: number;
  fatigue: number;
};
export type PreparationEdge = { attack: number; defence: number; playCoach?: CoachPlayProfile };
export type ManagerRoutine = {
  day: number;
  training: DecisionOwner;
  lineup: DecisionOwner;
  planned: Record<PracticeSlot, TrainingFocus | null>;
  completed: PracticeEffect[];
  individual?: IndividualPlan;
  department?: StaffDepartment;
  reportLeadId?: string | null;
  overrides?: { practice?: Partial<Record<PracticeSlot, TrainingFocus>>; lineup?: true };
};
export const MATCH_DAY = 6;
export const INDIVIDUAL_DAY = 3;
export const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const PRACTICE_SLOTS = [
  { slot: 'tuesday', day: 1, label: 'Tuesday' },
  { slot: 'thursday', day: 3, label: 'Thursday' },
] as const;
/** Britain plays one game a week, so its calendar names weekdays. Every other league counts numbered prep slots to its next game. */
export type CalendarMode = 'weekly' | 'fixture';

/** One step of the build-up to a game, as the club calendar names it. */
export function prepDayLabel(day: number, mode: CalendarMode = 'weekly') {
  if (mode === 'fixture') return day === MATCH_DAY ? 'Match day' : `Prep slot ${day + 1}`;
  return WEEK_DAYS[day] ?? `Day ${day + 1}`;
}

/** The calendar's name for a practice: Tuesday and Thursday in Britain, prep slots 2 and 4 elsewhere.
 *  Saves keep the slot ids, whatever the calendar calls them. */
export function practiceSlotLabel(slot: PracticeSlot, mode: CalendarMode = 'weekly') {
  return prepDayLabel(PRACTICE_SLOTS.find((entry) => entry.slot === slot)?.day ?? MATCH_DAY, mode);
}

/** When something happened, in the calendar's own terms. Outside Britain a week can hold several games,
 *  so the date counts prep slots to a numbered game. */
export function clockLabel(clock: { season: number; day: number; clubGamesPlayed: number }, mode: CalendarMode = 'weekly') {
  const game = clock.clubGamesPlayed + 1;
  if (mode === 'fixture') {
    return clock.day === MATCH_DAY ? `Season ${clock.season} · Game ${game} match day`
      : `Season ${clock.season} · Prep slot ${clock.day + 1} before game ${game}`;
  }
  return `Season ${clock.season} · Week ${game} · ${prepDayLabel(clock.day)}`;
}
export const FOCUS_LABELS: Record<TrainingFocus, string> = {
  Balanced: 'Balanced', Offense: 'Attack', Defense: 'Defence', Conditioning: 'Recovery',
};
export const defaultRoutine: ManagerRoutine = {
  day: 0, training: 'manager', lineup: 'manager',
  planned: { tuesday: null, thursday: null }, completed: [],
};

export function normaliseRoutine(value?: Partial<ManagerRoutine> | null): ManagerRoutine {
  const day = typeof value?.day === 'number' && Number.isInteger(value.day) ? Math.max(0, Math.min(MATCH_DAY, value.day)) : 0;
  const completed: PracticeEffect[] = [];
  if (Array.isArray(value?.completed)) {
    for (const entry of PRACTICE_SLOTS) {
      if (entry.day >= day) continue;
      const outcome = value.completed.find((item) => item?.slot === entry.slot && isFocus(item.focus)
        && (item.owner === 'manager' || item.owner === 'staff')
        && [item.form, item.morale, item.fatigue].every((delta) => typeof delta === 'number' && Number.isFinite(delta)));
      if (outcome) completed.push(outcome);
    }
  }
  const individual = day <= INDIVIDUAL_DAY && normaliseIndividualPlan(value?.individual);
  const tuesday = value?.planned?.tuesday;
  const thursday = value?.planned?.thursday;
  const overrides: NonNullable<ManagerRoutine['overrides']> = {};
  if (value?.training === 'staff') {
    for (const entry of PRACTICE_SLOTS) {
      const focus = value.overrides?.practice?.[entry.slot];
      if (day <= entry.day && isFocus(focus)) overrides.practice = { ...overrides.practice, [entry.slot]: focus };
    }
  }
  if (value?.lineup === 'staff' && value.overrides?.lineup === true) overrides.lineup = true;
  const department = normaliseDepartment(value?.department);
  const reportLeadId = normaliseReportLead(department, value?.reportLeadId);
  return {
    day,
    training: value?.training === 'staff' ? 'staff' : 'manager',
    lineup: value?.lineup === 'staff' ? 'staff' : 'manager',
    planned: { tuesday: isFocus(tuesday) ? tuesday : null, thursday: isFocus(thursday) ? thursday : null },
    completed,
    ...(individual ? { individual } : {}),
    ...(department ? { department } : {}),
    ...(reportLeadId !== undefined ? { reportLeadId } : {}),
    ...(Object.keys(overrides).length ? { overrides } : {}),
  };
}

export function isFocus(value: unknown): value is TrainingFocus {
  return typeof value === 'string' && Object.hasOwn(FOCUS_LABELS, value);
}

export function planPractice(routine: ManagerRoutine, slot: PracticeSlot, focus: TrainingFocus | null): ManagerRoutine {
  const entry = PRACTICE_SLOTS.find((item) => item.slot === slot);
  if (!entry || routine.training !== 'manager' || routine.day > entry.day) return routine;
  return { ...routine, planned: { ...routine.planned, [slot]: focus } };
}

export function planIndividualTraining(routine: ManagerRoutine, plan?: IndividualPlan): ManagerRoutine {
  if (routine.day > INDIVIDUAL_DAY) return routine;
  const next = { ...routine };
  const selected = normaliseIndividualPlan(plan);
  if (selected) next.individual = selected;
  else delete next.individual;
  return next;
}

export function setDecisionOwners(routine: ManagerRoutine, owners: Partial<Pick<ManagerRoutine, 'training' | 'lineup'>>) {
  return withOverrides({ ...routine, ...owners }, {
    practice: (owners.training ?? routine.training) === 'staff' ? routine.overrides?.practice : undefined,
    lineup: (owners.lineup ?? routine.lineup) === 'staff' ? routine.overrides?.lineup : undefined,
  });
}

function withOverrides(routine: ManagerRoutine, { practice, lineup }: NonNullable<ManagerRoutine['overrides']>): ManagerRoutine {
  const next = { ...routine };
  delete next.overrides;
  const hasPractice = practice && Object.keys(practice).length > 0;
  if (hasPractice || lineup) next.overrides = { ...(hasPractice ? { practice } : {}), ...(lineup ? { lineup } : {}) };
  return next;
}

export function overridePractice(routine: ManagerRoutine, slot: PracticeSlot, focus: TrainingFocus | null): ManagerRoutine {
  if (routine.training !== 'staff' || !PRACTICE_SLOTS.some((entry) => entry.slot === slot && routine.day <= entry.day)) return routine;
  const practice = { ...routine.overrides?.practice };
  if (focus) practice[slot] = focus;
  else delete practice[slot];
  return withOverrides(routine, { ...routine.overrides, practice });
}

export function overrideLineup(routine: ManagerRoutine, useManagerPlan: boolean): ManagerRoutine {
  if (routine.lineup !== 'staff') return routine;
  return withOverrides(routine, { ...routine.overrides, lineup: useManagerPlan ? true : undefined });
}

export function beginNextWeek(routine: ManagerRoutine): ManagerRoutine {
  const next = { ...routine, day: 0, completed: [] };
  delete next.individual;
  return withOverrides(next, {});
}

export function resolveTraining(team: Team, routine: ManagerRoutine, manualFocus: TrainingFocus, slot?: PracticeSlot): TrainingFocus {
  if (routine.training === 'manager') return (slot && routine.planned[slot]) || manualFocus;
  if (slot && routine.overrides?.practice?.[slot]) return routine.overrides.practice[slot]!;
  return recommendTraining(team, routine.department);
}

export function recommendTraining(team: Team, department?: StaffDepartment): TrainingFocus {
  const policy = dutyLead(department, 'training').policy;
  const needRecovery = team.roster.some((player) => player.injury)
    || team.roster.filter((player) => (player.fatigue ?? 0) >= (policy === 'recovery' ? 35 : 45)).length >= (policy === 'recovery' ? 1 : 2);
  return needRecovery ? 'Conditioning' : policy === 'attack' ? 'Offense' : policy === 'defence' ? 'Defense' : 'Balanced';
}

export function resolveLineup(team: Team, planned: RotationPlan, routine: ManagerRoutine, clearDays?: number): RotationPlan {
  if (routine.lineup === 'manager' || routine.overrides?.lineup) return resolveGameRotation(team, planned);
  return recommendLineup(team, routine.department, clearDays);
}

export function recommendLineup(team: Team, department?: StaffDepartment, clearDays?: number): RotationPlan {
  const policy = dutyLead(department, 'lineup').policy;
  function selectionScore(player: Team['roster'][number]) {
    if (policy === 'youth') return player.overall + (player.age <= 23 ? Math.min(4, Math.max(0, (player.potential - player.overall) * 0.3)) : 0);
    if (policy !== 'attack' && policy !== 'defence') return player.overall;
    const skills = playerSkills(player);
    const big = player.position === 'C' || player.position === 'PF';
    const fit = policy === 'attack' ? (big ? skills.finish : (skills.pass + Math.max(skills.corner, skills.above)) / 2)
      : (big ? skills.protect : skills.perimeter);
    return player.overall * 0.65 + fit * 0.35;
  }
  const rush = clearDays === undefined ? 0 : Math.max(0, 3 - clearDays) / 3;
  const evaluated = {
    ...team,
    roster: team.roster.map((player) => ({
      ...player,
      overall: selectionScore(player) - ((player.fatigue ?? 0) * 0.10)
        - Math.max(0, (player.fatigue ?? 0) - 40) * 0.15 * rush
        - (player.injury?.severity === 'Major' ? 40 : player.injury?.severity === 'Minor' ? 20 : player.injury ? 8 : 0),
    })),
  };
  const healthy = evaluated.roster.filter((player) => !player.injury);
  // Five available players can cover 200 minutes and let injured players actually recover.
  const available = healthy.length >= 5 ? healthy : evaluated.roster.filter((player) => player.injury?.severity !== 'Major');
  if (available.length < 5) return createDefaultRotation(evaluated);
  const rotation = createDefaultRotation({ ...evaluated, roster: available });
  const byPlayer = new Map(rotation.map((entry) => [entry.playerId, entry]));
  return resolveGameRotation(team, team.roster.map((player, index) => byPlayer.get(player.id) ?? {
    playerId: player.id, minutes: 0, isStarter: false, benchOrder: rotation.length + index + 1,
  }));
}

export const PRACTICE_EFFECTS: Record<TrainingFocus, Pick<PracticeEffect, 'form' | 'morale' | 'fatigue'>> = {
  Balanced: { form: 1, morale: 1, fatigue: 1 },
  Offense: { form: 2, morale: 0, fatigue: 2 },
  Defense: { form: 1, morale: 1, fatigue: 2 },
  Conditioning: { form: 0, morale: 0, fatigue: -5 },
};

// A prep slot is a decision, not necessarily a day of rest. Three clear days
// preserve the previous model; shorter gaps remove some passive recovery.
function passiveRecovery(day: number, clearDays?: number) {
  if (clearDays === undefined || clearDays >= 3) return 2;
  if (clearDays === 0) return 0;
  return clearDays === 2 && day < 4 ? 2 : 1;
}

export function advancePreparationDay(team: Team, routine: ManagerRoutine, manualFocus: TrainingFocus, clearDays?: number, recoveryFixture = false) {
  if (routine.day >= MATCH_DAY) return { team, routine };
  const entry = PRACTICE_SLOTS.find(({ day }) => day === routine.day);
  const nextRoutine = { ...routine, day: routine.day + 1 };
  if (!entry) {
    const recovery = passiveRecovery(routine.day, clearDays);
    return {
      team: recovery === 0 ? team : { ...team, roster: team.roster.map((player) => ({ ...player, fatigue: Math.max(0, (player.fatigue ?? 0) - recovery) })) },
      routine: nextRoutine,
    };
  }
  if (routine.completed.some(({ slot }) => slot === entry.slot)) return { team, routine: nextRoutine };
  const focus = recoveryFixture ? 'Conditioning' : resolveTraining(team, routine, manualFocus, entry.slot);
  const usual = PRACTICE_EFFECTS[focus];
  // Light recovery work still helps on short notice, but not as much as a full break.
  const change = focus === 'Conditioning' && clearDays !== undefined && clearDays < 3
    ? { ...usual, fatigue: -(2 + clearDays) } : usual;
  const total = { form: 0, morale: 0, fatigue: 0 };
  const roster = team.roster.map((player) => {
    if (player.injury && focus !== 'Conditioning') return player;
    const form = Math.min(99, player.form + change.form);
    const morale = Math.min(99, player.morale + change.morale);
    const fatigue = Math.max(0, Math.min(99, (player.fatigue ?? 0) + change.fatigue));
    total.form += form - player.form;
    total.morale += morale - player.morale;
    total.fatigue += fatigue - (player.fatigue ?? 0);
    return { ...player, form, morale, fatigue };
  });
  const average = (value: number) => Math.round(10 * value / (roster.length || 1)) / 10;
  const owner = recoveryFixture || routine.overrides?.practice?.[entry.slot] ? 'manager' as const : routine.training;
  const staffLead = owner === 'staff' ? dutyLead(routine.department, 'training') : undefined;
  const individual = !recoveryFixture && entry.day === INDIVIDUAL_DAY && routine.individual
    ? completeIndividualTraining({ ...team, roster }, routine.individual, dutyLead(routine.department, 'training').member.name)
    : undefined;
  const outcome = {
    ...(individual ? { individual: individual.result } : {}),
    slot: entry.slot, focus, owner,
    ...(staffLead?.policy ? { staffName: staffLead.member.name } : {}),
    form: average(total.form), morale: average(total.morale), fatigue: average(total.fatigue),
  };
  const consumed = { ...routine.overrides?.practice };
  delete consumed[entry.slot];
  if (entry.day === INDIVIDUAL_DAY) delete nextRoutine.individual;
  return { team: individual?.team ?? { ...team, roster }, routine: withOverrides(
    { ...nextRoutine, completed: [...routine.completed, outcome] },
    { ...routine.overrides, practice: consumed },
  ) };
}

export function prepareForMatch(team: Team, routine: ManagerRoutine, manualFocus: TrainingFocus, clearDays?: number, recoveryFixture = false) {
  let prepared = { team, routine };
  while (prepared.routine.day < MATCH_DAY) {
    prepared = advancePreparationDay(prepared.team, prepared.routine, manualFocus, clearDays, recoveryFixture);
  }
  return prepared;
}

export function getPreparationEdge(completed: PracticeEffect[], managerProfile?: unknown): PreparationEdge {
  const total = (focus: TrainingFocus) => completed.filter(row=>row.focus===focus)
    .reduce((sum,row)=>sum+(row.owner==='manager'?managerCoachingPractice(managerProfile):.75),0);
  return { attack:total('Offense'), defence:total('Defense') };
}

export function describePractice(effect: PracticeEffect) {
  const signed = (value: number) => value > 0 ? `+${value}` : String(value);
  const coach = effect.owner === 'staff' ? (effect.staffName ?? 'Training coach') : 'Manager';
  const boost = effect.focus === 'Offense' ? ' · Small attacking edge' : effect.focus === 'Defense' ? ' · Small defensive edge' : '';
  const individual = effect.individual ? ` · ${handPracticeLine(effect.individual)}` : '';
  return `${coach} · ${FOCUS_LABELS[effect.focus]} · Squad average: form ${signed(effect.form)}, morale ${signed(effect.morale)}, fatigue ${signed(effect.fatigue)}${boost}${individual}`;
}
