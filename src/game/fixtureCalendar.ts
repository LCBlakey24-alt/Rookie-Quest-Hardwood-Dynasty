import type { LeagueKey } from '../data/competitions';

const DAY_MS = 86_400_000;
const FIRST_YEAR = 2026;
type Cadence = { month: number; day: number; length: 7 | 14 | 28; offsets: readonly number[] };
const weekly = (month: number, day: number): Cadence => ({ month, day, length: 7, offsets: [6] });
const twice = (month: number, day: number, offsets: readonly number[]): Cadence => ({ month, day, length: 7, offsets });

// Fictional league date templates, not licensed/imported schedules. Month is 1-based.
const cadences: Record<LeagueKey, Cadence> = {
  BSBL: weekly(9, 21),
  NABL: { month: 10, day: 19, length: 14, offsets: [1, 3, 4, 6, 8, 10, 12] },
  IBL: weekly(9, 21),
  IB2: weekly(9, 21), // IB2 rounds 1–41 use the template below.
  ECL: { month: 9, day: 28, length: 28, offsets: [3, 10, 17, 21, 24] },
  FPL: weekly(9, 21),
  GBL: weekly(9, 21),
  IPL: weekly(9, 28),
  TSL: weekly(9, 28),
  LPL: { month: 9, day: 21, length: 28, offsets: [6, 13, 16, 20, 27] },
  HBL: weekly(9, 28),
  BPL: weekly(10, 12),
  APL: weekly(10, 5),
  OPS: twice(9, 14, [3, 6]),
  KPL: twice(10, 5, [2, 5]),
  CPL: twice(10, 19, [1, 5]),
  JPL: twice(10, 5, [5, 6]),
};

// Spacing based on FEB's published 2026/27 Primera FEB round calendar. This
// is only the cadence (including international breaks), not real match pairings.
// Use one date on rounds that permit two days; future years re-anchor the pattern.
const ib2RoundOffsets = [0, 7, 14, 21, 28, 35, 42, 49, 56, 70, 77, 84, 93, 100, 105, 110, 114,
  126, 133, 138, 142, 147, 161, 166, 170, 175, 182, 189, 196, 203, 208, 212, 217, 224,
  231, 233, 238, 240, 245, 253, 254];

export function scheduledRoundDay(league: LeagueKey, season: number, round: number) {
  if (!Number.isSafeInteger(season) || season < 1 || season > 7_000
    || !Number.isSafeInteger(round) || round < 1 || round > 365) return undefined;
  if (league === 'IB2' && round <= ib2RoundOffsets.length) {
    const endOfSeptember = Date.UTC(FIRST_YEAR + season - 1, 8, 30) / DAY_MS;
    const weekday = new Date(endOfSeptember * DAY_MS).getUTCDay();
    const friday = endOfSeptember - (weekday + 2) % 7;
    return friday + ib2RoundOffsets[round - 1];
  }
  const { month, day, length, offsets } = cadences[league];
  const anchor = Date.UTC(FIRST_YEAR + season - 1, month - 1, day) / DAY_MS;
  const weekday = new Date(anchor * DAY_MS).getUTCDay();
  const monday = anchor + (8 - weekday) % 7;
  const index = round - 1;
  const date = monday + Math.floor(index / offsets.length) * length + offsets[index % offsets.length];
  return date;
}

const shortDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
const fullDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export function fixtureDate(day: number, full = false) {
  return (full ? fullDate : shortDate).format(day * DAY_MS);
}

export function fixtureIsoDate(day: number) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

export function clearDaysBetweenFixtures(previous: number | undefined, next: number | undefined) {
  if (previous === undefined || next === undefined || next <= previous) return undefined;
  return next - previous - 1;
}

export function restBetweenFixtures(previous: number | undefined, next: number | undefined) {
  const days = clearDaysBetweenFixtures(previous, next);
  if (days === undefined) return undefined;
  return days === 0 ? 'Back-to-back' : `${days} clear day${days === 1 ? '' : 's'}`;
}

/** Managed club fixtures are already in round order. Keys keep repeat opponents and playoffs distinct. */
export function clubFixtureTurnarounds(league: LeagueKey, season: number, fixtures: readonly { id: string; round: number }[]) {
  const days = new Map<string, number>();
  let previous: number | undefined;
  for (const fixture of fixtures) {
    const date = scheduledRoundDay(league, season, fixture.round);
    const clear = clearDaysBetweenFixtures(previous, date);
    if (clear !== undefined) days.set(fixture.id, clear);
    previous = date;
  }
  return days;
}
