// Calendar shortcuts process the days before a target, leaving decisions on the target day to the GM.
const DAY_MS = 86_400_000;

export function parseCareerDate(value: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const millis = Date.parse(value + 'T00:00:00Z');
  if (!Number.isFinite(millis) || new Date(millis).toISOString().slice(0, 10) !== value) return undefined;
  return millis / DAY_MS;
}

export function nextCareerMonth(day: number): number {
  const date = new Date(day * DAY_MS);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const last = new Date(Date.UTC(year, month + 2, 0)).getUTCDate();
  return Date.UTC(year, month + 1, Math.min(date.getUTCDate(), last)) / DAY_MS;
}

export type CalendarDecision = { day: number; fixtureId: string; slot: number; label: string };

export function calendarPrepDate(slot: number, matchDay: number, matchSlot: number, dates: readonly number[]) {
  return slot >= matchSlot ? matchDay : dates[Math.floor(slot * dates.length / matchSlot)] ?? matchDay;
}

export function planCalendarAdvance<T extends { id: string }>({ today, target, lastDay, fixtures, dateFor, decisions }: {
  today: number; target: number; lastDay: number; fixtures: readonly T[];
  dateFor: (fixture: T) => number | undefined; decisions: readonly CalendarDecision[];
}) {
  if (![today, target, lastDay].every(Number.isSafeInteger) || target <= today || target > lastDay) return null;
  const decision = [...decisions].filter(item => item.day <= target).sort((a, b) => a.day - b.day || a.slot - b.slot)[0];
  const halt = decision ? Math.max(today, decision.day) : target;
  const games: T[] = [];
  let undated = false;
  let lastFixtureDay = -Infinity;
  for (const fixture of fixtures) {
    const day = dateFor(fixture);
    if (day === undefined || !Number.isSafeInteger(day) || day < lastFixtureDay) { undated = true; break; }
    if (day >= halt) break;
    games.push(fixture);
    lastFixtureDay = day;
  }
  return { halt, games, decision, undated };
}
