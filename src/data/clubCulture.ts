import { americanCulture } from './americanCulture';
import { campusCulture } from './campusCulture';
import { domesticCulture } from './domesticCulture';
import { internationalCulture } from './internationalCulture';
import { pacificCulture } from './pacificCulture';
import { getTeamProfile } from './teamProfiles';

const culture = { ...internationalCulture, ...americanCulture, ...domesticCulture, ...pacificCulture, ...campusCulture };

export function clubCulture(id: string) {
  const profile = getTeamProfile(id);
  if (profile?.arena) return { arena: profile.arena, tradition: profile.fanCulture };
  if (Object.hasOwn(culture, id)) {
    const [arena, tradition] = culture[id];
    return { arena, tradition };
  }
}

export function clubArena(id: string, fallback: string) {
  return clubCulture(id)?.arena ?? fallback;
}
