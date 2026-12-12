import { outfitForRole } from '../game/staffOutfits';
import type { StaffRole } from '../game/staffManagement';
import { PlayerPortrait } from './PlayerPortrait';
import { isStudioAppearance } from '../game/careerPortraits';
import { makeAppearance, type KitTeam, type PlayerAppearance } from '../game/clubVisuals';

export type StaffIdentity = {
  id: string;
  name: string;
  role: StaffRole;
  age?: number;
  formerPlayerId?: string;
  appearance?: PlayerAppearance;
};

// Staff use the same layered, bundled offline facial renderer as players.
// The immutable ID provides a stable base for legacy candidates (which had
// no saved appearance). Former players keep their existing player identity.
export function StaffPortrait({ member, team }: { member: StaffIdentity; team?: KitTeam }) {
  const id = member.formerPlayerId ?? member.id;
  const appearance = member.appearance?.version === 1 || isStudioAppearance(member.appearance)
    ? member.appearance : member.formerPlayerId ? undefined : makeAppearance(`staff-facial-v1:${id}`);
  return <PlayerPortrait player={{ id, name: member.name, appearance }}
    team={team} compact decorative staffOutfit={outfitForRole[member.role]} staffPortraitId={member.id} />;
}
