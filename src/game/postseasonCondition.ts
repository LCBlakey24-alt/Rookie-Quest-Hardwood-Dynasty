import { formatForNationalKey, nationalKeys, type NationalKey } from '../data/nationalFormats';
import type { LeagueKey } from '../data/competitions';
import type { Fixture } from '../types/basketball';
import { clearDaysBetweenFixtures, scheduledRoundDay } from './fixtureCalendar';

export type PostseasonCondition = { version: 1; day: number; clearDays?: number };
type Game = Pick<Fixture, 'id'|'round'>;

// Fictional condition-clock slots, not an imported real competition schedule.
// Rounds reserve their full series length: shorter series earn a rest advantage.
// The same slot is used on both sides and irrespective of the order in which the GM plays games.
function slots(league: LeagueKey): readonly number[] | undefined {
  if (league === 'NABL') return [1, 1, 7, 7, 7, 7];
  if (league === 'IBL') return [0, 0, 3, 5, 5]; // IBL starts at round three.
  if (league === 'ECL') return [1, 1, 5, 1, 1];
  if (nationalKeys.includes(league as NationalKey)) {
    const format = formatForNationalKey(league as NationalKey);
    return [...(['six-plus-four', 'oceania'].includes(format.entry) ? [1, 1] : []), ...format.lengths];
  }
}

export function postseasonConditionDay(version: unknown, league: LeagueKey, season: number, lastRegularRound: number, game: Game) {
  if (version !== 1 || !Number.isSafeInteger(game.round) || game.round < 1) return undefined;
  const last = scheduledRoundDay(league, season, lastRegularRound);
  if (last === undefined) return undefined;
  if (league === 'BSBL' && /^(qf-[1-4]|sf-[12]|final)$/.test(game.id) && game.round <= 3) return last + game.round * 7;
  if (league === 'IB2' && /^ib2-post-/.test(game.id) && game.round >= 35 && game.round <= 41) {
    return scheduledRoundDay(league, season, game.round);
  }
  const sequence = slots(league);
  const number = Number(game.id.match(new RegExp('^' + league.toLowerCase() + '-post-.*-(\\d+)$'))?.[1]);
  const length = sequence?.[game.round - 1];
  if (!sequence || !length || !Number.isSafeInteger(number) || number < 1 || number > length) return undefined;
  // Two clear days between games; one extra between stages; four clear days after regular season.
  const preceding = sequence.slice(0, game.round - 1).filter(Boolean);
  return last + 5 + preceding.reduce((total, n) => total + n * 3 + 1, 0) + (number - 1) * 3;
}

export function postseasonCondition(version: unknown, league: LeagueKey, season: number, lastRegularRound: number,
  game: Game, previousManagedDay?: number): PostseasonCondition | undefined {
  const day = postseasonConditionDay(version, league, season, lastRegularRound, game);
  if (day === undefined) return undefined;
  const clearDays = clearDaysBetweenFixtures(previousManagedDay, day);
  return { version: 1, day, ...(clearDays === undefined ? {} : { clearDays }) };
}

export function validPostseasonCondition(value: unknown): value is PostseasonCondition {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<PostseasonCondition>;
  return v.version === 1 && Number.isSafeInteger(v.day) && v.day! > 0 && v.day! < 3_000_000
    && (v.clearDays === undefined || Number.isSafeInteger(v.clearDays) && v.clearDays >= 0 && v.clearDays <= 365);
}

/** The condition ledger is also the authoritative date for completed postseason activity.
 * Results can be stored in a different batch order; never rewind to the last array element. */
export function completedPostseasonDay(version: unknown, lastRegularDay: number | undefined,
  games: readonly { postseasonCondition?: unknown }[]) {
  if (version !== 1 || lastRegularDay === undefined) return lastRegularDay;
  return games.reduce((day, game) => validPostseasonCondition(game.postseasonCondition)
    ? Math.max(day, game.postseasonCondition.day) : day, lastRegularDay);
}

/** Use the existing dated fixture slots, not a second fabricated playoff calendar.
 * Prep steps interpolate over the actual known gap; a paused live match uses its saved slot.
 * Old undated careers retain their original behavior until the next season. */
export function postseasonWorldDay({ version, lastRegularDay, games, next, playing, slot, matchSlot }: {
  version: unknown; lastRegularDay: number | undefined; games: readonly { postseasonCondition?: unknown }[];
  next?: PostseasonCondition; playing?: PostseasonCondition; slot: number; matchSlot: number;
}) {
  if (version !== 1 || lastRegularDay === undefined) return undefined;
  const completed = completedPostseasonDay(version,lastRegularDay,games)!;
  if (validPostseasonCondition(playing)) return Math.max(completed,playing.day);
  if (!validPostseasonCondition(next) || next.day <= completed || !Number.isSafeInteger(slot) ||
    !Number.isSafeInteger(matchSlot) || matchSlot <= 0) return completed;
  return completed + Math.floor((next.day - completed) * Math.max(0, Math.min(slot,matchSlot)) / matchSlot);
}
