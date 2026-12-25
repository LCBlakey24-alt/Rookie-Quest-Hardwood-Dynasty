import { PlayerNameLink } from './WorldPlayerDirectory';
import { PlayerPortrait } from './PlayerPortrait';
import { StatsTable } from './StatsTable';
import type { PlayerBoxScore } from '../game/simulateGame';
import type { Team } from '../types/basketball';

type TeamBoxScorePanelProps = {
  boxScore: PlayerBoxScore[];
  team: Team;
  partial: boolean;
  onMoments?: (player:PlayerBoxScore) => void;
};

export function TeamBoxScorePanel({ boxScore, team, partial, onMoments }: TeamBoxScorePanelProps) {
  const sortedBoxScore = [...boxScore].sort((a, b) => b.points - a.points);
  const totalPoints = sortedBoxScore.reduce((total, player) => total + player.points, 0);
  const totalRebounds = sortedBoxScore.reduce((total, player) => total + player.rebounds, 0);
  const totalAssists = sortedBoxScore.reduce((total, player) => total + player.assists, 0);

  return (
    <article className="panel result-detail-panel result-player-box">
      <header><h3>{team.name}</h3>
        <span>{partial ? 'Recorded performers' : `${totalPoints} PTS · ${totalRebounds} REB · ${totalAssists} AST`}</span>
      </header>
      {sortedBoxScore.length > 0 ? <PlayerStatTable label={`${team.name} player box score`} rows={sortedBoxScore} team={team} onMoments={onMoments} /> : <p className="muted">This saved match has no recorded player totals.</p>}
    </article>
  );
}

function PlayerStatTable({ rows, label, team, onMoments }: { rows: PlayerBoxScore[]; label: string; team: Team; onMoments?: (player:PlayerBoxScore)=>void }) {
  // Somebody who has since left the club has no face here, but keeps their row.
  const face = (id: string) => team.roster.find((player) => player.id === id);
  return <StatsTable label={label} columns={['Player', 'MIN', 'PTS', 'REB', 'AST', 'PF']}>
    {rows.map(player => <tr key={player.playerId}>
      <th scope="row"><span className="person-cell">
        {face(player.playerId) && <PlayerPortrait player={face(player.playerId)!} team={team} compact decorative />}
        <span><PlayerNameLink id={player.playerId} name={player.playerName}/>
        {onMoments&&<button type="button" className="player-moments-row" aria-label={'Review moments for '+player.playerName} onClick={()=>onMoments(player)}>Moments</button>}{typeof player.isStarter === 'boolean' && <small>{player.isStarter ? 'Starter' : 'Bench'}</small>}</span>
      </span></th>
      <td>{player.minutes ?? '—'}</td><td><strong>{player.points}</strong></td>
      <td>{player.rebounds}</td><td>{player.assists}</td><td>{player.personalFouls ?? '—'}</td>
    </tr>)}
  </StatsTable>;
}
