import { getTeamLogoPath } from '../data/teamLogos';
import { worldClubArt } from '../data/worldClubArt';
import { clubCrestImage, clubCrestPrefix, type CrestClub, type CrestVariant } from './clubCrests';
import { createPlaceholderCrest } from './clubIdentity';

// Old saves can contain an inline stock shield. Resolve it at display time so a career
// keeps its saved artwork, custom colour changes and compact serialization format.
export function resolveClubCrest(id: string | undefined, club: CrestClub | undefined, saved: string | undefined, variant: CrestVariant) {
  const generated = saved?.startsWith(clubCrestPrefix) || (club && saved?.startsWith('data:image/svg+xml,') &&
    saved === createPlaceholderCrest(club.shortName, club.primaryColor, club.secondaryColor));
  if (saved && !generated) return saved;
  const stock = id && worldClubArt(id, club, variant !== 'badge');
  if (stock) return stock;
  if (club && generated) return clubCrestImage(club, variant);
  return saved ?? (id ? getTeamLogoPath(id) : null);
}
