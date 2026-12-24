import type { BoardEmployment } from './boardEmployment';
import { getTeamAnnualWages } from './contracts';
import { seededDrawKey } from './competitionRules';
import { MATCH_DAY, PRACTICE_SLOTS, type ManagerRoutine } from './managerRoutine';
import type { Team } from '../types/basketball';

const roles = ['finance', 'development'] as const;
export type DirectorRole = typeof roles[number];
export const meetingAgendas = ['Payroll', 'Academy', 'Results'] as const;
export type MeetingAgenda = typeof meetingAgendas[number];
type MeetingStatus = 'Attended' | 'Delegated' | 'Missed' | 'Cancelled';
type Appointment = { role: DirectorRole; season: number; fixtureId: string; day: number; date: number };
type MeetingRecord = Appointment & { status: MeetingStatus; change: number; note: string };
export type DirectorOffice = { trust: Record<DirectorRole, number>; pending?: Appointment; recent: MeetingRecord[] };
export type DirectorSlot = Omit<Appointment, 'role'>;
type Slot = DirectorSlot;
type Scope = { season: number; fixtureId: string; day: number };
export type MeetingAction = 'Attend' | 'Delegate' | 'Advance' | 'Cancel';

const given = ['Maya','Jo','Ruth','Alex','Amira','Rowan','Aoife','Sana','Jamie','Morgan','Ellis','Sam','Eleanor','Noor','Kiran','Bethan','Amina','Drew'];
const surnames = ['Shaw','Chowdhury','Okafor','Morgan','Walsh','Ahmed','Reid','Williams','Patel','Clarke','Fraser','Costa','Abbott','Osei','Reed','Khan','Sato','Jones'];
const trustValue = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100 ? n : 50;
const isDate = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n < 3_000_000;
const validAppointment = (row: Appointment | undefined): row is Appointment => Boolean(row && roles.includes(row.role) &&
  Number.isInteger(row.season) && row.season > 0 && row.season < 7000 && typeof row.fixtureId === 'string' &&
  row.fixtureId.length > 0 && row.fixtureId.length <= 100 && PRACTICE_SLOTS.some(slot => slot.day === row.day) && isDate(row.date));
const terminal = ['Attended','Delegated','Missed','Cancelled'] as const;

export function directorFor(clubId: string, role: DirectorRole) {
  const number = seededDrawKey(clubId, 'director names');
  const name = given[(number + (role === 'finance' ? 0 : 7)) % given.length] + ' ' +
    surnames[(Math.floor(number / given.length) + (role === 'finance' ? 0 : 11)) % surnames.length];
  const preferences = role === 'finance'
    ? { title: 'Finance director', personality: 'Numbers-first', priority: 'Payroll' as const, brief: 'Wants the wage bill inside the board’s ceiling.' }
    : { title: 'Development director', personality: 'Patient builder', priority: 'Academy' as const, brief: 'Wants to see an academy player play senior minutes.' };
  return { name, ...preferences };
}

export function directorOffice(value?: DirectorOffice): DirectorOffice {
  const recent = Array.isArray(value?.recent) ? value.recent.slice(-8).filter(row => validAppointment(row) &&
    terminal.includes(row.status) && Number.isInteger(row.change) && Math.abs(row.change) <= 10 &&
    typeof row.note === 'string' && row.note.length <= 230) : [];
  return {
    trust: { finance: trustValue(value?.trust?.finance), development: trustValue(value?.trust?.development) },
    ...(validAppointment(value?.pending) ? { pending: value.pending } : {}),
    recent,
  };
}

export function boardRelationshipEffect(value?: DirectorOffice) {
  const { trust } = directorOffice(value);
  return Math.max(-8,Math.min(8,Math.round((trust.finance + trust.development - 100) / 3)));
}

/** The two meeting slots before one fixture, dated by the club's own calendar. A weekly calendar counts back
 *  from match day. Any other calendar uses the clear dates before the game, as the game clock does, so a
 *  back-to-back game has no slot and no meeting is dated on a match day or before the previous game. */
export function directorSlots(scope: Pick<Slot, 'season' | 'fixtureId'>, fixtureDay: number | undefined,
  clearDates: readonly number[] | undefined, weekly: boolean): Slot[] {
  if (typeof fixtureDay !== 'number' || !isDate(fixtureDay)) return [];
  const clear = [...new Set(clearDates ?? [])].filter(date => isDate(date) && date < fixtureDay).sort((a, b) => a - b);
  return PRACTICE_SLOTS.flatMap(({ day }) => {
    const date = weekly ? fixtureDay - MATCH_DAY + day : clear[Math.floor(clear.length * day / MATCH_DAY)];
    return isDate(date) ? [{ ...scope, day, date }] : [];
  });
}

export function bookDirectorMeeting(value: DirectorOffice | undefined, role: DirectorRole, target: Slot, today: number): DirectorOffice | undefined {
  const office = directorOffice(value);
  const appointment = { ...target, role };
  if (!validAppointment(appointment) || office.pending?.season === target.season || target.day < today ||
    office.recent.some(row => row.role === role && row.season === target.season
      && (row.status !== 'Cancelled' || row.fixtureId === target.fixtureId && row.day === target.day))) return undefined;
  return { ...office, pending: appointment };
}

export function directorMeetingEvidence(team: Team, board: BoardEmployment, academyMinutes: number): Record<MeetingAgenda, boolean> {
  return {
    Payroll: getTeamAnnualWages(team) <= board.wageBudget,
    Academy: academyMinutes > 0,
    Results: board.played >= 4 && board.wins >= board.targetWins * board.played / board.totalGames,
  };
}

/** A meeting is consumed only by the named fixture in the named season. */
export function resolveDirectorMeeting(value: DirectorOffice | undefined, scope: Scope, action: MeetingAction,
  evidence?: Record<MeetingAgenda, boolean>, agenda?: MeetingAgenda): DirectorOffice | undefined {
  const office = directorOffice(value);
  const pending = office.pending;
  if (!pending || pending.season !== scope.season || pending.fixtureId !== scope.fixtureId) return undefined;
  if (action === 'Cancel' ? scope.day > pending.day : action === 'Advance' ? scope.day < pending.day : scope.day !== pending.day) return undefined;
  const preferred = pending.role === 'finance' ? 'Payroll' : 'Academy';
  let change = 0, note = '';
  let status: MeetingStatus;
  if (action === 'Advance') {
    change = -5; status = 'Missed'; note = 'You moved past an accepted meeting without sending anyone.';
  } else if (action === 'Cancel') {
    change = scope.day === pending.day ? -1 : 0; status = 'Cancelled';
    note = scope.day === pending.day ? 'You cancelled on the day. The director expected more notice.' : 'You gave notice before the meeting.';
  } else if (action === 'Delegate') {
    change = evidence?.[preferred] ? 2 : 0; status = 'Delegated';
    note = change ? 'Your club secretary shared evidence on the director’s priority.' : 'Your club secretary attended. The director asked for stronger evidence.';
  } else {
    if (!agenda || !meetingAgendas.includes(agenda)) return undefined;
    status = 'Attended';
    const proven = Boolean(evidence?.[agenda]);
    change = proven ? (agenda === preferred ? 8 : 3) : (agenda === preferred ? -2 : 0);
    note = proven
      ? agenda === preferred ? 'Your evidence addressed their priority.' : 'They accepted the evidence, but their main concern remains.'
      : agenda === preferred ? 'You raised their priority without evidence of progress.' : 'They heard you out, but you had no evidence of progress.';
    note = agenda + ': ' + note;
  }
  const prior = office.trust[pending.role];
  const trust = Math.max(0,Math.min(100,prior+change));
  const records = [...office.recent,{ ...pending,status,change:trust-prior,note }];
  // Keep this year's completed meetings even if the other director's slot is repeatedly moved.
  const essential = new Set(records.filter(row=>row.season===pending.season && row.status!=='Cancelled').slice(-2));
  const extra = new Set(records.filter(row=>!essential.has(row)).slice(-(8-essential.size)));
  return { trust: { ...office.trust,[pending.role]:trust }, recent:records.filter(row=>essential.has(row)||extra.has(row)) };
}

export function meetingTrainingRoutine(routine: ManagerRoutine): ManagerRoutine {
  const slot = PRACTICE_SLOTS.find(entry=>entry.day===routine.day)?.slot;
  if (!slot) return routine;
  const practice = { ...routine.overrides?.practice };
  delete practice[slot];
  return { ...routine, training:'staff', overrides:{ ...routine.overrides,practice } };
}
