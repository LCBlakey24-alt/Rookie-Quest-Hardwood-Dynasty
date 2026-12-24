/** Schedules and formats were corrected once careers were already being played. A season under way keeps the edition it
 *  began with, so its fixtures and bracket never change underneath it. */
export type LeagueEdition = 1 | 2;
export const leagueEdition = (history: { formatsFrom?: number }, season: number): LeagueEdition =>
  Number.isInteger(history.formatsFrom) && season >= history.formatsFrom! ? 2 : 1;
