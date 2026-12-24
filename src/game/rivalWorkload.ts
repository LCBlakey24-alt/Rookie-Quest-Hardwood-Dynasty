import type { PlayerInjury, RotationPlan, Team } from '../types/basketball';
import { clearDaysBetweenFixtures } from './fixtureCalendar';
import { defaultRoutine, prepareForMatch, recommendLineup } from './managerRoutine';
import { advanceKneeCase, newKneeCase } from './medicalRoom';
import { gameFatigueChange, postGameForm, workloadInjuryRisk } from './playerCondition';
import { regulationRotationMinutes } from './rotation';
import type { PlayerBoxScore as GamePlayerBoxScore } from './simulateGame';

type RivalInjuryCase = { clubId: string; lastDay: number; injury: PlayerInjury };
export type RivalWorkloads = {
  season: number;
  clubs: Record<string, { lastDay: number; fatigue: Record<string, number>; form?: Record<string, number> }>;
  injuries?: Record<string, RivalInjuryCase>;
};
type RivalOptions = { injuries?: boolean };
type RivalRecordOptions = RivalOptions & { roster?: Team['roster'] };

const freshRoutine = { ...defaultRoutine, training: 'staff' as const };
const boundedFatigue = (fatigue: number) => Math.max(0, Math.min(99, fatigue));
const own = <T>(items: Record<string, T> | undefined, key: string) =>
  items && Object.hasOwn(items, key) ? items[key] : undefined;

function recoverCase(entry: RivalInjuryCase | undefined, day?: number): PlayerInjury | null {
  if (!entry || !Number.isSafeInteger(entry.lastDay) || (day !== undefined && day < entry.lastDay)) return null;
  let injury: PlayerInjury | null = entry.injury;
  if (!injury || !Number.isInteger(injury.gamesRemaining) || injury.gamesRemaining < 1 || injury.gamesRemaining > 4
    || !['Knock', 'Minor', 'Major'].includes(injury.severity)) return null;
  const days = Number.isSafeInteger(day) ? clearDaysBetweenFixtures(entry.lastDay, day) ?? 0 : 0;
  // A rehab day is a clear day on the schedule, never the next fixture itself.
  for (let i = 0; injury && i < Math.min(days, 4); i++) {
    injury = injury.medical ? advanceKneeCase(injury, 0)
      : injury.gamesRemaining === 1 ? null : { ...injury, gamesRemaining: injury.gamesRemaining - 1 };
  }
  return injury;
}

/** Staff report input only. Do not display this private case or its exact timeline on public rosters. */
export function rivalInjuryForStaff(record: RivalWorkloads | undefined, season: number,
  teamId: string, playerId: string, day?: number): PlayerInjury | null {
  if (record?.season !== season) return null;
  const entry = own(record.injuries, playerId);
  // Cases follow their player after a transfer; the caller must verify their current club membership.
  const asOf = day ?? Math.max(entry?.lastDay ?? 0, own(record.clubs, teamId)?.lastDay ?? 0);
  return recoverCase(entry, asOf);
}

/** When the GM changes clubs, injuries change books: the squad left behind recovers by the calendar like any rival,
 *  and the new squad's private cases become the GM's own to look after. */
export function handOverInjuries(record: RivalWorkloads | undefined, season: number, day: number, former: Team, next: Team) {
  const ledger = record?.season === season ? record : undefined, injuries = { ...ledger?.injuries };
  const joined = next.roster.map(player => {
    const entry = own(injuries, player.id), injury = entry ? recoverCase(entry, Math.max(day, entry.lastDay)) : player.injury ?? null;
    delete injuries[player.id];
    return injury === (player.injury ?? null) ? player : { ...player, injury };
  });
  const left = former.roster.map(player => {
    if (!player.injury) return player;
    injuries[player.id] = { clubId: former.id, lastDay: day, injury: player.injury };
    return { ...player, injury: null };
  });
  const { injuries: _before, ...rest } = ledger ?? { season, clubs: {} };
  return { former: { ...former, roster: left }, next: { ...next, roster: joined },
    record: Object.keys(injuries).length ? { ...rest, injuries } : ledger ? rest : undefined };
}

function injuryRoll(season: number, day: number, teamId: string, playerId: string) {
  let hash = 2166136261;
  for (const ch of `${season}:${day}:${teamId}:${playerId}:injury`) {
    hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return ((hash ^ (hash >>> 16)) >>> 0) / 0x100000000;
}

/** Title games have no date in the league calendar, so they follow the clubs' last game with three clear days between. */
export function titleGameDay(record: RivalWorkloads | undefined, season: number, clubIds: string[], lastLeagueDay: number) {
  const clubs = record?.season === season ? record.clubs : undefined;
  return Math.max(lastLeagueDay, ...clubIds.map(id => own(clubs, id)?.lastDay ?? 0)) + 4;
}

/** Only touch the temporary match roster: the market and the save's stock rosters stay independent. */
export function prepareRival(team: Team, record: RivalWorkloads | undefined, season: number, day?: number,
  options: RivalOptions = {}): { team: Team; rotation: RotationPlan | null } {
  const ledger = record?.season === season ? record : undefined;
  const previous = own(ledger?.clubs, team.id);
  const clearDays = Number.isSafeInteger(previous?.lastDay) ? clearDaysBetweenFixtures(previous?.lastDay, day) : undefined;
  const sidelined = options.injuries && ledger?.injuries ? team.roster.flatMap((player) => {
    const caseInjury = recoverCase(own(ledger.injuries, player.id), day);
    return caseInjury ? [{ id: player.id, severity: caseInjury.severity, remaining: caseInjury.gamesRemaining }] : [];
  }) : [];
  // The sim needs five bodies. Remove the more serious cases first; an unusually depleted
  // imported/transferred roster can retain emergency reserves, not erase their cases.
  const severity = { Major: 3, Minor: 2, Knock: 1 };
  sidelined.sort((a, b) => severity[b.severity] - severity[a.severity] || b.remaining - a.remaining || a.id.localeCompare(b.id));
  const healthyCount = team.roster.filter((player) => !player.injury).length;
  const resting = new Set(sidelined.slice(0, Math.max(0, healthyCount - 5)).map(({ id }) => id));
  const reserves = new Set(sidelined.filter(({ id }) => !resting.has(id)).map(({ id }) => id));
  if (day === undefined && !sidelined.length) return { team, rotation: null };
  const roster = team.roster.filter(({ id }) => !resting.has(id)).map((player) => {
    const stored = clearDays !== undefined ? own(previous?.fatigue, player.id) : undefined;
    // Emergency reserve selection can see availability, but not the private diagnosis or timetable.
    const fatigue = typeof stored === 'number' && Number.isFinite(stored) ? boundedFatigue(stored) : player.fatigue;
    const recent = clearDays !== undefined ? own(previous?.form, player.id) : undefined;
    const form = typeof recent === 'number' && Number.isInteger(recent) && recent >= 40 && recent <= 99 ? recent : player.form;
    return { ...player, fatigue, form };
  });
  const eligible = { ...team, roster };
  const prepared = day === undefined ? eligible : prepareForMatch(eligible, freshRoutine, 'Balanced', clearDays).team;
  // Apply practice to the temporary lineup only. Fatigue-only histories have
  // no form baseline, so use their original ratings until the next full box.
  const ready = { ...eligible, roster: roster.map((player, i) => ({ ...player, fatigue: prepared.roster[i].fatigue,
    form: clearDays !== undefined && previous?.form ? prepared.roster[i].form : player.form })) };
  const evaluated = !reserves.size ? ready : { ...ready, roster: ready.roster.map((player) =>
    reserves.has(player.id) ? { ...player, overall: player.overall - 35 } : player) };
  return { team: ready, rotation: recommendLineup(evaluated, undefined, clearDays) };
}

/** Write only at the final whistle, using actual minutes including overtime. */
export function recordRivalWorkload(record: RivalWorkloads | undefined, season: number, day: number,
  team: Team, box: readonly GamePlayerBoxScore[], options: RivalRecordOptions = {}): RivalWorkloads {
  const ledger = record?.season === season ? record : undefined;
  const clubs = ledger?.clubs;
  const previous = own(clubs, team.id);
  if (previous && previous.lastDay >= day) return ledger!;
  const clearDays = clearDaysBetweenFixtures(previous?.lastDay, day);
  const minutes = new Map(box.map(({ playerId, minutes: played }) =>
    [playerId, Number.isFinite(played) ? Math.max(0, played) : 0]));
  const regulationMinutes = regulationRotationMinutes(team);
  const fatigue = Object.fromEntries(team.roster.map((player) =>
    [player.id, boundedFatigue((player.fatigue ?? 0) + gameFatigueChange(minutes.get(player.id) ?? 0, 'Balanced', null, regulationMinutes))]));
  let injuries = ledger?.injuries;
  if (options.injuries) {
    injuries = { ...injuries };
    const rosterIds = new Set((options.roster ?? team.roster).map(({ id }) => id));
    let active = 0;
    for (const [playerId, entry] of Object.entries(injuries)) {
      if (!rosterIds.has(playerId) && (options.roster || entry.clubId !== team.id)) continue;
      if (entry.lastDay > day) continue;
      const injury = recoverCase(entry, day);
      if (!injury) {
        delete injuries[playerId];
        continue;
      }
      // A temporary roster omits resting players; preserve their condition in the ledger.
      injuries[playerId] = { clubId: team.id, lastDay: day, injury };
      if (!Object.hasOwn(fatigue, playerId)) {
        const stored = own(previous?.fatigue, playerId);
        if (typeof stored === 'number' && Number.isFinite(stored)) {
          fatigue[playerId] = boundedFatigue(stored - 3 - 2 * Math.min(clearDays ?? 0, 6));
        }
      }
      active++;
    }
    // One new case per final at most, with at least seven healthy match-roster bodies
    // before the injury. A short roster never receives a manufactured emergency case.
    if (team.roster.filter((p) => !p.injury && !own(injuries, p.id)).length >= 7 && active < 3) {
      const candidates = team.roster.flatMap((player) => {
        const played = minutes.get(player.id) ?? 0;
        if (played < 12 || player.injury || own(injuries, player.id)) return [];
        const tiredness = fatigue[player.id];
        const risk = workloadInjuryRisk(played, tiredness, 'Balanced', { clearDays, recoverySlots: 0, regulationMinutes }) * .65;
        const roll = injuryRoll(season, day, team.id, player.id);
        return roll < risk ? [{ id: player.id, played, tiredness, roll, risk }] : [];
      }).sort((a, b) => (a.roll / a.risk) - (b.roll / b.risk) || a.id.localeCompare(b.id));
      const injured = candidates[0];
      if (injured) {
        const { id, played, tiredness, roll } = injured;
        let injury: PlayerInjury;
        if (tiredness >= 88 && played >= 34) injury = { type: 'Strained hamstring', severity: 'Minor', gamesRemaining: 3 };
        else if (tiredness >= 75) {
          injury = newKneeCase(roll);
          injury.medical!.rehab = { author: 'Club medical staff', pace: 'standard', sessions: 0 };
        } else injury = { type: 'Heavy knock', severity: 'Knock', gamesRemaining: 1 };
        injuries[id] = { clubId: team.id, lastDay: day, injury };
      }
    }
  }
  const form = box.some(row => Number.isFinite(row.points)) ? Object.fromEntries(team.roster.map(player => {
    const injury = own(injuries, player.id);
    const justInjured = Boolean(injury && !own(ledger?.injuries, player.id));
    return [player.id, postGameForm(player, minutes.get(player.id) ?? 0, box.find(row => row.playerId === player.id),
      Boolean(injury || player.injury), justInjured)];
  })) : undefined;
  return { season, clubs: { ...clubs, [team.id]: { lastDay: day, fatigue, ...(form ? { form } : {}) } },
    ...(injuries && Object.keys(injuries).length ? { injuries } : {}) };
}
