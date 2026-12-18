import { StatsTable } from './StatsTable';
import type { PlayerBoxScore } from '../game/simulateGame';
import type { Team } from '../types/basketball';

type TeamBoxScorePanelProps = {
  boxScore: PlayerBoxScore[];
  team: Team;
  partial: boolean;
};

export function TeamBoxScorePanel({ boxScore, team, partial }: TeamBoxScorePanelProps) {
  const sortedBoxScore = [...boxScore].sort((a, b) => b.points - a.points);
  const totalPoints = sortedBoxScore.reduce((total, player) => total + player.points, 0);
  const totalRebounds = sortedBoxScore.reduce((total, player) => total + player.rebounds, 0);
  const totalAssists = sortedBoxScore.reduce((total, player) => total + player.assists, 0);

  return (
    <article className="panel result-detail-panel result-player-box">
      <header><h3>{team.name}</h3>
        <span>{partial ? 'Recorded performers' : `${totalPoints} PTS · ${totalRebounds} REB · ${totalAssists} AST`}</span>
      </header>
      {sortedBoxScore.length > 0 ? <PlayerStatTable label={`${team.name} player box score`} rows={sortedBoxScore} /> : <p className="muted">This saved match has no recorded player totals.</p>}
    </article>
  );
}

export function PlayerStatTable({ rows, label, showClub = false }: { rows: PlayerBoxScore[]; label: string; showClub?: boolean }) {
  return <StatsTable label={label} columns={['Player', 'MIN', 'PTS', 'REB', 'AST', 'PF']}>
    {rows.map(player => <tr key={player.playerId}>
      <th scope="row">{player.playerName}
        {showClub && <small>{player.teamName}</small>}
        {typeof player.isStarter === 'boolean' && <small>{player.isStarter ? 'Starter' : 'Bench'}</small>}
      </th>
      <td>{player.minutes ?? '—'}</td><td><strong>{player.points}</strong></td>
      <td>{player.rebounds}</td><td>{player.assists}</td><td>{player.personalFouls ?? '—'}</td>
    </tr>)}
  </StatsTable>;
}
