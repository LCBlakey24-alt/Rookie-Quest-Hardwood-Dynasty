import type { CSSProperties } from 'react';
import { clubTheme } from '../game/clubTheme';
import { reportPlayer } from '../game/matchPresentation';
import { gameStar, type Margin } from '../game/broadcast';
import { selectLiveFive, type LiveCoaching } from '../game/liveCoaching';
import type { MatchAtBreak, SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import { PlayerPortrait } from './PlayerPortrait';
import { venueArt } from './venueArt';
import '../styles/broadcast.css';

export function TipOff({ match, live }: { match: MatchAtBreak; live: LiveCoaching }) {
  return <section className="opening-five" aria-label="Starting lineups"
    style={venueArt(match.neutralVenue ? undefined : match.presentation?.grade)}>
    {(['home','away'] as const).map(side => {
      const team = match[side].team;
      return <div key={side} style={{ '--squad': clubTheme(team).accent } as CSSProperties}>
        <h2>{team.name} <span>Starting five</span></h2>
        <ol>{selectLiveFive(match, live, side).map((id,index) => {
          const player = team.roster.find(p => p.id === id);
          return player && <li key={id} style={{ animationDelay: index * 85 + 'ms' }}>
            <PlayerPortrait player={player} team={team} kitSide={match.kits?.[side] ?? side} decorative compact />
            <small>{player.position}</small><b>{player.name}</b>
          </li>;
        })}</ol>
      </div>;
    })}
  </section>;
}

export function LeadTrack({ points, home, away }: { points: Margin[]; home: Team; away: Team }) {
  const max = Math.max(1,...points.map(p => Math.abs(p.lead)));
  return <section className="lead-track" aria-label="Lead by period">
    <h3>Score margin</h3>
    <ol>{points.map(({label,lead}) => {
      const leader = lead > 0 ? home : away;
      const ink = lead ? clubTheme(leader).accent : '#dee5ea';
      return <li key={label}>
        <span>{label}</span>
        <i aria-hidden="true" style={{ background: ink, width: (Math.abs(lead) / max * 88) + '%' }} />
        <strong>{lead ? leader.shortName + ' +' + Math.abs(lead) : 'Tied'}</strong>
      </li>;
    })}</ol>
  </section>;
}

export function GameStar({ game, home, away }: { game: SimulatedGameResult; home: Team; away: Team }) {
  const star = gameStar(game);
  if (!star) return null;
  const side = home.id === star.teamId ? 'home' : 'away';
  const team = side === 'home' ? home : away;
  const player = reportPlayer(team, star);
  return <section className="game-star" style={{ '--squad': clubTheme(team).accent } as CSSProperties}>
    {player && <PlayerPortrait player={player} team={team} kitSide={game.kits?.[side] ?? side} decorative compact />}
    <div><h3>Player of the game · {team.shortName}</h3>
      <strong>{star.playerName}</strong>
      <p>{star.points} PTS &nbsp; {star.rebounds} REB &nbsp; {star.assists} AST</p>
      <small>Most combined points, rebounds and assists for the winners</small>
    </div>
  </section>;
}
