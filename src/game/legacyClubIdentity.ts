import { worldClubIdentity } from '../data/worldClubArt';
import type { Team } from '../types/basketball';
import { clubCrestImage, clubCrestPrefix } from './clubCrests';
import { createPlaceholderCrest } from './clubIdentity';

// Original domestic leagues recycled a single list, indexed by franchise slot.
const nicknames = [
  'Signal', 'Forge', 'Breakwater', 'Meridian', 'Crest', 'Orbit', 'Watch', 'Bridge', 'Mosaic', 'Palisade',
  'Freight', 'Forgefront', 'Pharos', 'Summit', 'Foundry', 'Aviators', 'Cyclones', 'Arc', 'Ripple', 'Garrison',
  'Helix', 'Granite', 'Harbour', 'Kiln', 'Gliders', 'Wayfarers',
];

// Only replace an exact stock name and scoreboard code. Preserve authored
// history, pending game snapshots, uploaded crests, kits, colours and contracts.
export function currentClubIdentity<T extends Omit<Team, 'roster'>>(team: T): T {
  const identity = team?.id && worldClubIdentity(team.id);
  if (!identity || !team.city || !identity[0].startsWith(team.city + ' ')) return team;
  if (team.name === identity[0]) {
    // North American clubs first used the id as their scoreboard code.
    if (!team.id.startsWith('nabl-') || team.shortName === identity[1] || team.shortName !== team.id.slice(5).toUpperCase()) return team;
  } else if (team.id === 'ecl-ljd') {
    if (team.name !== 'Ljubljana Dragons' || team.shortName !== 'LJD') return team;
  } else {
    if (!/^[a-z]{3}-\d{2}$/.test(team.id)) return team;
    const slot = Number(team.id.slice(-2));
    const initials = team.city.normalize('NFKD').replace(/[^A-Za-z]/g, '').slice(0, 2);
    if (team.name !== team.city + ' ' + nicknames[slot - 1] ||
        team.shortName !== (initials + slot.toString(36)).toUpperCase()) return team;
  }
  const updated = { ...team, name: identity[0], shortName: identity[1] };
  if (team.logoUrl?.startsWith(clubCrestPrefix) ||
      team.logoUrl === createPlaceholderCrest(team.shortName, team.primaryColor, team.secondaryColor)) {
    updated.logoUrl = clubCrestImage(updated);
  }
  return updated;
}
