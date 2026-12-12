import { leagueLeaders, mvpRace, type LeaderRow } from '../game/leagueLeaders';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Standing } from '../types/basketball';

const leaderBoards: { key: 'scoring' | 'rebounds' | 'assists' | 'efficiency'; label: string; unit: string; format: (value: number) => string }[] = [
  { key: 'scoring', label: 'Scoring', unit: 'PPG', format: (value) => value.toFixed(1) },
  { key: 'rebounds', label: 'Rebounding', unit: 'RPG', format: (value) => value.toFixed(1) },
  { key: 'assists', label: 'Playmaking', unit: 'APG', format: (value) => value.toFixed(1) },
  { key: 'efficiency', label: 'Efficiency', unit: 'eFG%', format: (value) => `${(100 * value).toFixed(1)}%` },
];

function Board({ title, unit, rows, format, userTeamId }: {
  title: string; unit: string; rows: LeaderRow[]; format: (value: number) => string; userTeamId: string;
}) {
  return (
    <div className="league-leader-board">
      <h4>{title} <small className="muted">{unit}</small></h4>
      <ol className="league-leader-list">
        {rows.map((row) => (
          <li key={row.playerId} className={row.teamId === userTeamId ? 'league-leader-mine' : undefined}>
            <span className="league-leader-name">{row.name}</span>
            <span className="muted league-leader-team">{row.teamName}</span>
            <strong>{format(row.value)}</strong>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function LeagueLeadersPanel({ results, standings, userTeamId }: {
  results: SimulatedGameResult[]; standings: Standing[]; userTeamId: string;
}) {
  const leaders = leagueLeaders(results);
  const race = mvpRace(results, standings);
  if (!race.length) return null;
  return (
    <article className="panel league-leaders-panel" aria-labelledby="league-leaders-heading">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Individual season race</p>
          <h3 id="league-leaders-heading">League leaders</h3>
        </div>
        <span className="chip">{leaders.qualifyingGames}+ games to qualify</span>
      </div>
      <div className="league-leaders-grid">
        {leaderBoards.map(({ key, label, unit, format }) => (
          <Board key={key} title={label} unit={unit} rows={leaders[key]} format={format} userTeamId={userTeamId} />
        ))}
      </div>
      <h4>MVP race</h4>
      <div className="player-shot-table-wrap" role="region" aria-label="MVP race" tabIndex={0}>
        <table className="player-shot-table analysis-table">
          <caption>Nightly production (points + 1.2 × rebounds + 1.7 × assists) scaled by the club’s winning percentage: big seasons on winning teams lead the vote.</caption>
          <thead><tr><th scope="col">#</th><th scope="col">Player</th><th scope="col">Per game</th><th scope="col">Team win%</th><th scope="col">Vote score</th></tr></thead>
          <tbody>{race.map((candidate, index) => (
            <tr key={candidate.playerId} className={candidate.teamId === userTeamId ? 'league-leader-mine' : undefined}>
              <th scope="row">{index + 1}</th>
              <td>{candidate.name} <small className="muted">{candidate.teamName}</small></td>
              <td>{(candidate.points / candidate.games).toFixed(1)} pts · {(candidate.rebounds / candidate.games).toFixed(1)} reb · {(candidate.assists / candidate.games).toFixed(1)} ast</td>
              <td>{(100 * candidate.winShare).toFixed(0)}%</td>
              <td><strong>{candidate.score.toFixed(1)}</strong></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </article>
  );
}
