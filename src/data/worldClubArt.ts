import { worldIdentities } from './worldIdentity';
import type { CrestClub } from '../game/clubCrests';

export function worldClubIdentity(id: string) {
  return Object.hasOwn(worldIdentities, id) ? worldIdentities[id] : undefined;
}

export function worldClubArt(id: string, club?: CrestClub, compact = false) {
  const identity = worldClubIdentity(id);
  if (!identity) return undefined;
  const [name, code, primary, secondary, trim] = identity;
  if (club && (club.name !== name || club.shortName !== code || club.primaryColor.toLowerCase() !== primary.toLowerCase() ||
      club.secondaryColor.toLowerCase() !== secondary.toLowerCase() ||
      (club.tertiaryColor && club.tertiaryColor.toLowerCase() !== trim.toLowerCase()))) return undefined;
  return `${import.meta.env.BASE_URL}world-crests/${compact ? 'compact/' : ''}${id}.webp`;
}
