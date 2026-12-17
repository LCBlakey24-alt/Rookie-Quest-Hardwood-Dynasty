import type { Team } from '../types/basketball';
import { normalizeClubKit, type ClubKit, type KitSide } from './clubVisuals';
import type { KitPair } from './fixtureUniforms';

// The team IDs and sides are already part of each result. Store only custom
// clothing alongside them. No roster, photo URLs or image data in the receipt.
type Shirt = Pick<Team, 'primaryColor' | 'secondaryColor' | 'tertiaryColor'> & { kit: ClubKit };
export type MatchPresentation = {
  version: 1;
  grade?: number;
  home?: Shirt;
  away?: Shirt;
};

function customShirt(team: Team, side: KitSide): Shirt | undefined {
  if (!team.kit && !team.brand) return undefined;
  const { primaryColor, secondaryColor, tertiaryColor } = team;
  const kit = normalizeClubKit(team.kit, team.id, primaryColor);
  delete kit.squadNumbers;
  kit.strips = { [side]: kit.strips?.[side] };
  return { primaryColor, secondaryColor, tertiaryColor, kit };
}

export function matchPresentation(home: Team, away: Team, kits: KitPair, grade?: number): MatchPresentation {
  return { version: 1, grade, home: customShirt(home, kits.home), away: customShirt(away, kits.away) };
}

export function reportClub(team: Team, appearance: MatchPresentation | undefined, position: keyof KitPair): Team {
  if (appearance?.version !== 1) return team;
  const shirt = appearance[position];
  if (!shirt) return team.kit ? { ...team, kit: undefined } : team;
  if (typeof shirt.primaryColor !== 'string' || typeof shirt.secondaryColor !== 'string' || !shirt.kit) return team;
  return {
    ...team, primaryColor: shirt.primaryColor, secondaryColor: shirt.secondaryColor,
    tertiaryColor: shirt.tertiaryColor, kit: normalizeClubKit(shirt.kit, team.id, shirt.primaryColor),
  };
}
