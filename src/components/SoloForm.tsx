import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { competitions } from '../data/competitions';
import { fixtureDate, scheduledRoundDay } from '../game/fixtureCalendar';
import { pointsPerLevel, soloGameXp, soloSeasonNumber, type SoloCareer } from '../game/soloCareer';
import { soloForm, type FormStat } from '../game/soloForm';
import type { Fixture } from '../types/basketball';
import { TeamLogo } from './TeamLogo';

const measures = [
  ['points', 'Points', 'PTS'], ['rebounds', 'Rebounds', 'REB'],
  ['assists', 'Assists', 'AST'], ['minutes', 'Minutes', 'MIN'],
] as const;

export function SoloForm({ career, fixtures }: { career: SoloCareer; fixtures: Fixture[] }) {
  const [stat, setStat] = useState<FormStat>('points');
  const club = (id: string) => competitions[career.league].teams.find(t => t.id === id)!;
  const form = soloForm(career, fixtures, stat);
  if (!form) return <section className="solo-panel solo-opening" aria-label="Opening fixtures">
    <h2>Opening stretch</h2>
    <ol>{fixtures.slice(0, 5).map(f => {
      const home = f.homeTeamId === career.clubId;
      const opponent = club(home ? f.awayTeamId : f.homeTeamId);
      const day = scheduledRoundDay(career.league, soloSeasonNumber(career), f.round);
      return <li key={f.id}>
        <TeamLogo club={opponent} teamId={opponent.id} teamName={opponent.name} size={36} decorative/>
        <div><strong>{opponent.name}</strong><small>{day === undefined ? `Round ${f.round}` : fixtureDate(day, true)}</small></div>
        <span>{f.neutralVenue ? 'Neutral' : home ? 'Home' : 'Away'}</span>
      </li>;
    })}</ol>
    <p>After the opener, track your last five games against your season averages here.</p>
  </section>;

  const { results, seasonAverage, recentAverage, difference, scale } = form;
  const { game: last, ours, theirs, won, opponentId } = results.at(-1)!;
  const wins = results.filter(result => result.won).length;
  const label = measures.find(([key]) => key === stat)![1];
  return <section className="solo-panel solo-form" aria-label="Recent form">
    <header>
      <h2>Recent form</h2>
      <span>{wins}W · {results.length - wins}L</span>
    </header>
    <div role="group" aria-label="Compare per game" className="solo-metrics">
      {measures.map(([key, name, abbr]) => <button key={key} type="button" aria-pressed={stat === key}
        aria-label={name} title={name} onClick={() => setStat(key)}>{abbr}</button>)}
    </div>
    <dl className="solo-averages" aria-live="polite" aria-atomic="true">
      <div><dt>{results.length === 1 ? 'Last game' : `Last ${results.length} games`}</dt><dd>{recentAverage.toFixed(1)}</dd></div>
      <div><dt>Season avg</dt><dd>{seasonAverage.toFixed(1)}</dd></div>
      {difference !== null && <div><dt>Difference</dt><dd data-sign={Math.sign(difference)}>
        {difference > 0 ? <ArrowUpRight size={18} aria-hidden/> : difference < 0 ? <ArrowDownRight size={18} aria-hidden/> : null}
        {difference > 0 ? '+' : ''}{difference.toFixed(1)}
      </dd></div>}
    </dl>
    <ol className="solo-bars" aria-label={label + ' by game, oldest first'}>
      {results.map(({ game, won, opponentId, ours, theirs }) => {
        const opponent = club(opponentId);
        const description = `${opponent.name}, ${won ? 'win' : 'loss'} ${ours}–${theirs}, ${game[stat]} ${label.toLowerCase()}`;
        return <li key={game.fixtureId} title={description} aria-label={description}>
          <div className="solo-bar-track"><div style={{ height: game[stat] / scale * 100 + '%' }}><b>{game[stat]}</b></div></div>
          <TeamLogo club={opponent} teamId={opponent.id} teamName={opponent.name} size={30} decorative/>
          <span data-win={won}>{won ? 'W' : 'L'}</span>
        </li>;
      })}
    </ol>
    <section className="solo-last" aria-label="Latest player result" aria-live="polite">
      <h3>Last game <span>+{soloGameXp(last)} XP</span></h3>
      <strong>{won ? 'Win' : 'Loss'} {ours}–{theirs} · {club(opponentId).name}</strong>
      <p>{last.points} PTS · {last.rebounds} REB · {last.assists} AST · {last.minutes} MIN</p>
      {last.levelReached && <p className="solo-dev-receipt" role="status">Level {last.levelReached} reached · +{pointsPerLevel} skill points</p>}
    </section>
  </section>;
}
