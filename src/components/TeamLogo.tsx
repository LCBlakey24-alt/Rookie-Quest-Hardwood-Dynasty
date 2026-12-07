import { useMemo, useState } from 'react';
import { clubCrestImage, clubCrestPrefix, type CrestClub } from '../game/clubCrests';
import { createPlaceholderCrest } from '../game/clubIdentity';
import { getStockMark, getTeamLogoPath } from '../data/teamLogos';

type TeamLogoProps = {
  teamId?: string;
  club?: CrestClub;
  teamName: string;
  logoSrc?: string;
  size?: number;
  className?: string;
  decorative?: boolean;
  variant?: 'badge' | 'small' | 'mono';
};

function getInitials(name: string) {
  return name
    .split(' ')
    .map((word) => word[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();
}

function getFallbackGradient(seed: string) {
  const gradients = [
    'linear-gradient(135deg, rgba(249,115,22,0.95), rgba(15,23,42,0.95))',
    'linear-gradient(135deg, rgba(56,189,248,0.95), rgba(15,23,42,0.95))',
    'linear-gradient(135deg, rgba(212,175,55,0.95), rgba(76,29,149,0.95))',
    'linear-gradient(135deg, rgba(220,38,38,0.95), rgba(17,24,39,0.95))',
    'linear-gradient(135deg, rgba(20,184,166,0.95), rgba(15,23,42,0.95))',
    'linear-gradient(135deg, rgba(22,101,52,0.95), rgba(251,191,36,0.85))',
  ];
  const index = seed.split('').reduce((total, char) => total + char.charCodeAt(0), 0) % gradients.length;

  return gradients[index];
}

export function TeamLogo({
  teamId, club,
  teamName,
  logoSrc,
  size = 48,
  className = '',
  decorative = false,
  variant = size <= 34 ? 'small' : 'badge',
}: TeamLogoProps) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const logoPath = useMemo(() => {
    // Recognise the exact shipped legacy placeholder. Uploaded artwork has priority.
    const legacy = club && logoSrc?.startsWith('data:image/svg+xml,') &&
      logoSrc === createPlaceholderCrest(club.shortName, club.primaryColor, club.secondaryColor);
    if (club && (legacy || logoSrc?.startsWith(clubCrestPrefix))) {
      return clubCrestImage(club, variant);
    }
    return logoSrc ?? (teamId ? getTeamLogoPath(teamId) : null);
  }, [club, teamId, logoSrc, variant]);
  const initials = useMemo(() => getInitials(teamName), [teamName]);
  const fallbackBackground = useMemo(() => getFallbackGradient(teamId ?? teamName), [teamId, teamName]);

  const shipped = teamId && logoSrc === getTeamLogoPath(teamId);
  const mark = (!logoSrc || shipped) && variant !== 'badge' ? getStockMark(teamId) : undefined;
  if (mark) return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className}
      style={{ flexShrink: 0 }} role={decorative ? undefined : 'img'} aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `${teamName} crest`}>
      <path fill={variant === 'mono' ? 'currentColor' : mark.colour} fillRule="evenodd" d={mark.path}
        stroke={variant === 'small' ? '#121b25' : undefined} strokeWidth="1" strokeLinejoin="round" paintOrder="stroke" />
    </svg>
  );

  if (variant === 'mono' && logoPath?.startsWith(clubCrestPrefix)) {
    return <span className={className} role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined} aria-label={decorative ? undefined : `${teamName} crest`}
      style={{ width: size, height: size, flexShrink: 0, display: 'inline-block', backgroundColor: 'currentColor',
        mask: `url("${logoPath}") center / contain no-repeat` }} />;
  }

  if (!logoPath || failedPath === logoPath) {
    return (
      <div
        aria-label={decorative ? undefined : `${teamName} crest fallback`}
        aria-hidden={decorative || undefined}
        className={className}
        title={`${teamName} crest`}
        style={{
          width: size,
          height: size,
          borderRadius: Math.max(10, Math.floor(size * 0.24)),
          background: fallbackBackground,
          border: '1px solid rgba(255,255,255,0.18)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#ffffff',
          fontWeight: 900,
          fontSize: Math.max(11, Math.floor(size * 0.26)),
          lineHeight: 1,
          letterSpacing: '-0.04em',
          boxShadow: 'inset 0 0 18px rgba(255,255,255,0.12), 0 10px 22px rgba(0,0,0,0.22)',
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={logoPath}
      alt={decorative ? '' : `${teamName} crest`}
      title={`${teamName} crest`}
      className={className}
      onError={() => setFailedPath(logoPath)}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        flexShrink: 0,
      }}
    />
  );
}

export function ClubTableName({ team, name }: {
  team?: CrestClub & { logoUrl?: string; miniLogoUrl?: string }; name: string;
}) {
  return <span className="club-table-name">
    {team && <TeamLogo club={team} teamId={team.id} teamName={team.name}
      logoSrc={team.miniLogoUrl ?? team.logoUrl} size={24} decorative />}
    <span>{name}</span>
  </span>;
}
