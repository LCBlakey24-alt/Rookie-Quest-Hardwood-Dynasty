import type { Nation } from '../types/basketball';
import type { LeagueKey } from '../data/competitions';
import { scheduledRoundDay } from './fixtureCalendar';

const DAY = 86_400_000;
const fixed = (month: number, day: number) => (year: number) => Date.UTC(year, month - 1, day) / DAY;
const weekdayOf = (month: number, weekday: number, occurrence: number) => (year: number) => {
  const first = Date.UTC(year, month - 1, 1) / DAY;
  return first + (weekday - new Date(first * DAY).getUTCDay() + 7) % 7 + (occurrence - 1) * 7;
};
type Theme = {
  name: string; minGrade: 0; cost: number; description: string;
  marker: string; accent: string; demand: number; nations?: readonly Nation[];
  date: (year: number) => number;
};
/** Optional fictional club promotions, not a statement of official league schedules or cultural obligations.
 * A fixture within seven days of the local observance qualifies, even across New Year.
 * Designs and supporter merchandise use original club branding only.
 */
export const themeNights = {
  halloween: { name: 'Halloween night', minGrade: 0, cost: 4500, description: 'Pumpkin-coloured arena decorations and a limited club souvenir range.', marker: '31 OCT', accent: '#f59e0b', demand: .08, date: fixed(10, 31) },
  thanksgivingUs: { name: 'Thanksgiving night (US)', minGrade: 0, cost: 5500, description: 'An optional local community and autumn celebration with themed merchandise.', marker: 'US AUTUMN', accent: '#d89b66', demand: .10, nations: ['United States'], date: weekdayOf(11, 4, 4) },
  thanksgivingCa: { name: 'Thanksgiving night (Canada)', minGrade: 0, cost: 5500, description: 'An optional autumn celebration with local community activities and souvenirs.', marker: 'CA AUTUMN', accent: '#e58e68', demand: .09, nations: ['Canada'], date: weekdayOf(10, 1, 2) },
  christmas: { name: 'Christmas night', minGrade: 0, cost: 6000, description: 'Optional festive decorations and a limited club merchandise collection for fans who choose to celebrate.', marker: '25 DEC', accent: '#7dd3a8', demand: .12, date: fixed(12, 25) },
  newYear: { name: 'New Year night', minGrade: 0, cost: 5500, description: 'A year-end celebration with a countdown-themed visual identity and souvenirs.', marker: '1 JAN', accent: '#e6ca7a', demand: .10, date: fixed(1, 1) },
  stDavid: { name: 'St David’s Day night', minGrade: 0, cost: 4000, description: 'A Welsh community celebration with local colours and supporter merchandise.', marker: '1 MAR', accent: '#f59b90', demand: .07, nations: ['Wales'], date: fixed(3, 1) },
  stGeorge: { name: 'St George’s Day night', minGrade: 0, cost: 4000, description: 'An optional local English community celebration and club souvenirs.', marker: '23 APR', accent: '#f59b90', demand: .07, nations: ['England'], date: fixed(4, 23) },
  stAndrew: { name: 'St Andrew’s Day night', minGrade: 0, cost: 4000, description: 'An optional Scottish community celebration and club souvenirs.', marker: '30 NOV', accent: '#90caf9', demand: .07, nations: ['Scotland'], date: fixed(11, 30) },
  unityDay: { name: 'Unity Day night', minGrade: 0, cost: 4000, description: 'A German community celebration with local club merchandise.', marker: '3 OCT', accent: '#ecc675', demand: .07, nations: ['Germany'], date: fixed(10, 3) },
  cultureDay: { name: 'Culture Day night', minGrade: 0, cost: 4000, description: 'An optional celebration of local arts and culture for Japanese clubs.', marker: '3 NOV', accent: '#efb2b7', demand: .07, nations: ['Japan'], date: fixed(11, 3) },
} satisfies Record<string, Theme>;
export type ThemeNight = keyof typeof themeNights;

export function isThemeNight(event: unknown): event is ThemeNight {
  return typeof event === 'string' && Object.hasOwn(themeNights, event);
}
export function themeEligible(event: ThemeNight, nation: Nation, league: LeagueKey, season: number, round: number) {
  const theme: Theme = themeNights[event];
  if (!theme || theme.nations && !theme.nations.includes(nation)) return false;
  const day = scheduledRoundDay(league, season, round);
  if (day === undefined) return false;
  const year = new Date(day * DAY).getUTCFullYear();
  return [year - 1, year, year + 1].some(y => Math.abs(day - theme.date(y)) <= 7);
}
export function eligibleThemes(nation: Nation, league: LeagueKey, season: number, round: number) {
  return (Object.keys(themeNights) as ThemeNight[]).filter(event => themeEligible(event, nation, league, season, round));
}
export function themeDemandBoost(event: unknown) {
  return isThemeNight(event) ? themeNights[event].demand : 0;
}

/** Actual observance dates in the in-game calendar, not the fixture's +/-7 day booking window. */
export function themesOnDate(nation: Nation, day: number | undefined): ThemeNight[] {
  if (day === undefined || !Number.isSafeInteger(day)) return [];
  const year = new Date(day * DAY).getUTCFullYear();
  return (Object.keys(themeNights) as ThemeNight[]).filter(event => {
    const theme: Theme = themeNights[event];
    return (!theme.nations || theme.nations.includes(nation)) && theme.date(year) === day;
  });
}

/** Undated preparation slots cannot be labelled as real calendar dates. A compact
 * next-observance hint uses the next actual modelled date instead of guessing. */
export function nextThemeDate(nation: Nation, startDay: number | undefined, daysAhead = 14) {
  if (startDay === undefined || !Number.isSafeInteger(startDay)) return undefined;
  for (let offset = 0; offset <= daysAhead; offset++) {
    const date = startDay + offset, event = themesOnDate(nation, date)[0];
    if (event) return { date, name: themeNights[event].name.replace(/ night(?: \(.*\))?$/, ''), accent: themeNights[event].accent };
  }
}
