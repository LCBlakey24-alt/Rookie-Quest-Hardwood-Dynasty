import type { Team } from '../types/basketball';

export function ClubWordmark({ team, compact = false }: { team: Pick<Team, 'name'> & Partial<Pick<Team, 'city'>>; compact?: boolean }) {
  const prefix = team.city?.trim() ? team.city.trim() + ' ' : '';
  const nickname = prefix && team.name.startsWith(prefix) ? team.name.slice(prefix.length) : '';
  return <span className={compact ? 'club-wordmark club-wordmark-compact' : 'club-wordmark'}>
    {nickname ? <><span className="club-wordmark-place">{team.city}</span>{' '}
      <span className="club-wordmark-name">{nickname}</span></> : <span className="club-wordmark-name">{team.name}</span>}
  </span>;
}
