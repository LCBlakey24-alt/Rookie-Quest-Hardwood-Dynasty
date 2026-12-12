import { ClubWordmark } from './ClubWordmark';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { clubThemeProperties } from '../game/clubTheme';
import type { Team } from '../types/basketball';
import { TeamLogo } from './TeamLogo';

type ScoreSide = { team: Team; score: number; detail?: string };

function ScoreValue({ score, animate }: { score: number; animate: boolean }) {
  const previous = useRef(score);
  const number = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const gain = score - previous.current;
    previous.current = score;
    const element = number.current;
    if (!element || !animate || gain <= 0) return;
    element.dataset.gain = `+${gain}`;
    element.classList.add('score-change');
    return () => {
      element.classList.remove('score-change');
      delete element.dataset.gain;
    };
  }, [score, animate]);
  return <strong ref={number} key={score}>{score}</strong>;
}

export function MatchScoreboard({ label, home, away, children, animateScores = false }: {
  label: string; home: ScoreSide; away: ScoreSide; children: ReactNode; animateScores?: boolean;
}) {
  function side({ team, score, detail }: ScoreSide, end: 'home' | 'away') {
    return <div className="broadcast-team" style={clubThemeProperties(team)} data-side={end}>
      <div className="broadcast-club">
        <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.miniLogoUrl ?? team.logoUrl} className="broadcast-crest" size={48} variant="small" decorative />
        <div className="broadcast-identity">
          <small>{end}</small>
          <span className="broadcast-name"><ClubWordmark team={team} compact /></span>
          <abbr aria-hidden="true" className="broadcast-abbr" title={team.name}>{team.shortName || team.name}</abbr>
        </div>
      </div>
      <ScoreValue score={score} animate={animateScores} />
      {detail && <small className="broadcast-detail">{detail}</small>}
    </div>;
  }
  return <section className="broadcast-board" aria-label={label}>
    {side(home, 'home')}
    <div className="broadcast-clock">{children}</div>
    {side(away, 'away')}
  </section>;
}
