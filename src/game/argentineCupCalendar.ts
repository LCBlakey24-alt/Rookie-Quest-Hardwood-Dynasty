import { argentineCupSchedule, readArgentineCup } from './argentineCup';
import { fixtureCalendarPurposes } from './calendarEventPurpose';
/** Compact receipts are not full regular-game reports. Project existing cup
 * fixture IDs, dates and scores only, never a provisional matchup or winner. */
export function argentineCalendarRows(value: unknown, onlyClubId?: string) {
  const cup = readArgentineCup(value);
  if (!cup) return [];
  return argentineCupSchedule(cup).filter(fixture => !onlyClubId || fixture.homeTeamId === onlyClubId || fixture.awayTeamId === onlyClubId).map(fixture => {
    const result = cup.games.find(game => game.fixtureId === fixture.id);
    return { fixture, purposes: fixtureCalendarPurposes(fixture), detail: result
      ? `${fixture.stage} · ${result.homeScore}–${result.awayScore} Final · Neutral court`
      : `${fixture.stage} · Scheduled · Neutral court` };
  });
}
