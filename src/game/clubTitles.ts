import type { Team } from '../types/basketball';
import type { SeasonChampionRecord } from '../types/careerSave';

/** A club's titles: its record before the career (fixed club data) plus every title won in the
 *  career's archived seasons, plus the season just finished when it has not been archived yet. */
export function clubTitles(team: Pick<Team, 'id' | 'championships'>, archived: readonly SeasonChampionRecord[] = [],
  current?: { seasonNumber: number; championTeamId?: string }) {
  const won = archived.filter(({ championTeamId }) => championTeamId === team.id);
  const pending = current?.championTeamId === team.id && !archived.some(({ seasonNumber }) => seasonNumber === current.seasonNumber);
  return team.championships + won.length + (pending ? 1 : 0);
}
