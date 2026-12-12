import { StaffGarment } from './StaffGarment';
import { outfitForRole } from '../game/staffOutfits';
import type { StaffRole } from '../game/staffManagement';
import { useId } from 'react';
import { PlayerPortrait } from './PlayerPortrait';
import { isStudioAppearance } from '../game/careerPortraits';
import { clubTypeface } from '../game/clubTheme';
import { type KitTeam, type PlayerAppearance } from '../game/clubVisuals';

export type StaffIdentity = {
  id: string;
  name: string;
  role: StaffRole;
  formerPlayerId?: string;
  appearance?: PlayerAppearance;
};

export function StaffPortrait({ member, team }: { member: StaffIdentity; team?: KitTeam }) {
  if (member.formerPlayerId) {
    return <PlayerPortrait player={{
      id: member.formerPlayerId,
      name: member.name,
      appearance: member.appearance?.version === 1 || isStudioAppearance(member.appearance) ? member.appearance : undefined,
    }} team={team} compact decorative staffOutfit={outfitForRole[member.role]} />;
  }
  return <StaffMonogram member={member} team={team} />;
}

function StaffMonogram({ member, team }: { member: StaffIdentity; team?: KitTeam }) {
  const id = useId();
  const outfit = outfitForRole[member.role];
  const typeface = clubTypeface(team?.id ?? '', team?.brand);
  const initials = member.name.split(/\s+/).filter(Boolean).slice(0, 2)
    .map((part) => part[0]!.toUpperCase()).join('') || '?';
  return <svg viewBox="0 0 120 144" className="player-portrait staff-portrait" aria-hidden="true"
    data-staff-portrait={member.id}>
    <defs>
      <linearGradient id={`${id}-studio`} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#475d6e"/><stop offset=".46" stopColor="#2b3c4d"/><stop offset="1" stopColor="#101925"/>
      </linearGradient>
    </defs>
    <path d="M0 0h120v144H0Z" fill={`url(#${id}-studio)`}/>
    <path d="M0 0h76L0 87Z" fill="#e2ece2" opacity=".05"/>
    <path d="M120 0v144H31l78-79Z" fill="#0e1723" opacity=".21"/>
    <g transform="translate(14 29) scale(.38)"><StaffGarment outfit={outfit} team={team}/></g>
    <text x="10" y="23" fill="#eef3f6" fontSize="18" fontWeight={typeface.weight}
      letterSpacing=".04em" fontFamily={`"${typeface.family}", system-ui, sans-serif`}>{initials}</text>
  </svg>;
}
