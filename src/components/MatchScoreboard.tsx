import type { ReactNode } from 'react';
import { clubThemeProperties } from '../game/clubTheme';
import type { Team } from '../types/basketball';
import { TeamLogo } from './TeamLogo';

type ScoreSide = { team: Team; score: number; detail?: string };

export function MatchScoreboard({ label, home, away, children, highlight }: {
  label: string; home: ScoreSide; away: ScoreSide; children: ReactNode; highlight?: 'home' | 'away';
}) {
  function side({ team, score, detail }: ScoreSide, end: 'home' | 'away') {
    return <div className="broadcast-team" style={clubThemeProperties(team)} data-side={end}>
      <div className="broadcast-club">
        <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.miniLogoUrl ?? team.logoUrl} className="broadcast-crest" size={48} variant="small" decorative />
        <div className="broadcast-identity">
          <small>{end}</small>
          <span className="broadcast-name">{team.name}</span>
          <abbr aria-hidden="true" className="broadcast-abbr" title={team.name}>{team.shortName || team.name}</abbr>
        </div>
      </div>
      <strong className={highlight === end ? 'score-change' : undefined} key={score}>{score}</strong>
      {detail && <small className="broadcast-detail">{detail}</small>}
    </div>;
  }
  return <section className="broadcast-board" aria-label={label}>
    {side(home, 'home')}
    <div className="broadcast-clock">{children}</div>
    {side(away, 'away')}
  </section>;
}
