import { useId } from 'react';
import { PlayerPortrait } from './PlayerPortrait';
import { isStudioAppearance } from '../game/careerPortraits';
import { blend, clubTypeface } from '../game/clubTheme';
import { clubStrip, type KitTeam, type PlayerAppearance } from '../game/clubVisuals';

export type StaffIdentity = {
  id: string;
  name: string;
  role?: string;
  formerPlayerId?: string;
  appearance?: PlayerAppearance;
};

// A former player on the staff keeps the face supporters knew from his playing
// days: the pipeline stores his saved appearance when he retires, and his old
// player ID redraws the same illustrated face for squads that predate the
// studio. Every other coach, physio and scout wears a club monogram instead of
// borrowing a player's photograph, until a dedicated staff plate set goes
// through scripts/portrait_studio.py (see docs/PLAYER_PORTRAITS_AND_KITS.md).
export function StaffPortrait({ member, team }: { member: StaffIdentity; team?: KitTeam }) {
  if (member.formerPlayerId) {
    return <PlayerPortrait player={{
      id: member.formerPlayerId,
      name: member.name,
      appearance: isStudioAppearance(member.appearance) ? member.appearance : undefined,
    }} team={team} compact decorative />;
  }
  return <StaffMonogram member={member} team={team} />;
}

const plainPolo = { body: '#394654', trim: '#a7b3be', text: '#e8edf2' } as const;

function StaffMonogram({ member, team }: { member: StaffIdentity; team?: KitTeam }) {
  const id = useId();
  const strip = team ? clubStrip(team, 'home') : plainPolo;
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
    {/* The club polo mirrors the player portraits' studio framing. */}
    <path d="M0 144q13-12 15-28l18-8 6-2q6 12 21 18 15-6 21-18l6 2 18 8q2 16 15 28Z" fill={strip.body}/>
    <path d="M39 106q6 12 21 18 15-6 21-18" fill="none" stroke={strip.trim} strokeWidth="3.1"/>
    <text x="60" y="82" textAnchor="middle" fill="#eef3f6" stroke="#15202d" strokeWidth="2.6" paintOrder="stroke"
      fontSize="52" fontWeight={typeface.weight} letterSpacing=".04em"
      fontFamily={`"${typeface.family}", system-ui, sans-serif`}>{initials}</text>
    <path d="M32 96h56" stroke={blend(strip.trim, '#ffffff', .2)} strokeWidth="2" opacity=".55"/>
  </svg>;
}
