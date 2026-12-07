import type { RotationPlan, Team } from '../types/basketball';
import { clearDaysBetweenFixtures } from './fixtureCalendar';
import { defaultRoutine, prepareForMatch, recommendLineup } from './managerRoutine';
import { gameFatigueChange } from './playerCondition';
import { regulationRotationMinutes } from './rotation';
import type { PlayerBoxScore as GamePlayerBoxScore } from './simulateGame';

export type RivalWorkloads = {
  season: number;
  clubs: Record<string, { lastDay: number; fatigue: Record<string, number> }>;
};

const freshRoutine = { ...defaultRoutine, training: 'staff' as const };
const boundedFatigue = (fatigue: number) => Math.max(0, Math.min(99, fatigue));

/** Only touch the temporary match roster: the market and the save's stock rosters stay independent. */
export function prepareRival(team: Team, record: RivalWorkloads | undefined, season: number, day?: number):
{ team: Team; rotation: RotationPlan | null } {
  if (day === undefined) return { team, rotation: null };
  const previous = record?.season === season && record.clubs && Object.hasOwn(record.clubs, team.id)
    ? record.clubs[team.id] : undefined;
  const clearDays = Number.isSafeInteger(previous?.lastDay) ? clearDaysBetweenFixtures(previous!.lastDay, day) : undefined;
  const roster = team.roster.map((player) => {
    const stored = clearDays !== undefined && previous?.fatigue && Object.hasOwn(previous.fatigue, player.id)
      ? previous.fatigue[player.id] : undefined;
    return typeof stored === 'number' && Number.isFinite(stored) ? { ...player, fatigue: boundedFatigue(stored) } : player;
  });
  const prepared = prepareForMatch({ ...team, roster }, freshRoutine, 'Balanced', clearDays);
  const ready = { ...team, roster: roster.map((player, i) => ({ ...player, fatigue: prepared.team.roster[i].fatigue })) };
  return { team: ready, rotation: recommendLineup(ready, undefined, clearDays) };
}

/** Write only at the final whistle, using actual minutes including overtime. No AI injuries or morale model here. */
export function recordRivalWorkload(record: RivalWorkloads | undefined, season: number, day: number,
  team: Team, box: readonly GamePlayerBoxScore[]): RivalWorkloads {
  const clubs = record?.season === season ? record.clubs : undefined;
  const previous = clubs && Object.hasOwn(clubs, team.id) ? clubs[team.id] : undefined;
  if (previous && previous.lastDay >= day) return record!;
  const minutes = new Map(box.map(({ playerId, minutes }) => [playerId, minutes]));
  return { season, clubs: { ...clubs, [team.id]: { lastDay: day, fatigue: Object.fromEntries(
    team.roster.map((player) => [player.id, boundedFatigue((player.fatigue ?? 0) + gameFatigueChange(minutes.get(player.id) ?? 0, 'Balanced', null, regulationRotationMinutes(team)))]),
  ) } } };
}
