import { americanCulture } from './americanCulture';
import { campusCulture } from './campusCulture';
import { allStockClubs, type Competition } from './competitions';
import { domesticCulture } from './domesticCulture';
import { internationalCulture } from './internationalCulture';
import { pacificCulture } from './pacificCulture';
import { getTeamProfile } from './teamProfiles';
import type { Team } from '../types/basketball';

const culture = { ...internationalCulture, ...americanCulture, ...domesticCulture, ...pacificCulture, ...campusCulture };

type Club = Pick<Team, 'id' | 'name' | 'city'>;

// A created club keeps the original fixture slot. Its name and home city
// distinguish it from the club whose ground and supporters occupied that slot.
export function clubCulture(club: Club | string) {
  const id = typeof club === 'string' ? club : club.id;
  if (typeof club !== 'string') {
    const stock = allStockClubs.find(team => team.id === id);
    if (stock && (stock.city !== club.city || stock.name !== club.name)) return;
  }
  const profile = getTeamProfile(id);
  if (profile?.arena) return { arena: profile.arena, tradition: profile.fanCulture };
  if (Object.hasOwn(culture, id)) {
    const [arena, tradition] = culture[id];
    return { arena, tradition };
  }
}

export function clubArena(club: Club | string, fallback = typeof club === 'string' ? 'Club arena' : club.city) {
  return clubCulture(club)?.arena ?? fallback;
}

/** The ground's name in capitals, as painted on the floor and the boards. Turkish keeps the dot on its i. */
export const arenaLettering = (club: Club, competition: Competition) => clubArena(club).toLocaleUpperCase(competition === 'TSL' ? 'tr' : 'en');
