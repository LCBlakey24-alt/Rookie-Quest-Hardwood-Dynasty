import { CampReports } from './CampReports';
import type { StaffDepartment } from '../game/staffDepartment';
import type { CareerHistory } from '../types/careerSave';
import type { PlayerDevelopmentChange, Team } from '../types/basketball';

type DevelopmentScreenProps = {
  latestDevelopmentReport: PlayerDevelopmentChange[];
  team: Team;
  history: CareerHistory;
  season: number;
  department?: StaffDepartment;
};

export function DevelopmentScreen({ latestDevelopmentReport, team, history, season, department }: DevelopmentScreenProps) {
  const latest = new Map(latestDevelopmentReport.map((row) => [row.playerId, row]));
  return (
    <section className="roster-screen">
      <header className="screen-heading"><h3>Player development</h3></header>
      <CampReports history={history} season={season} department={department} />
      <article className="panel result-detail-panel">
        <h4>First-team roster</h4>
        <div className="player-shot-table-wrap">
          <table className="development-data">
            <thead><tr><th scope="col">Player</th><th scope="col">Age</th><th scope="col">OVR</th>
              <th scope="col">Potential</th><th scope="col" title="Progress towards the next overall rating point">Next OVR point</th>
              <th scope="col">Last game min</th><th scope="col">Last game gain</th></tr></thead>
            <tbody>{team.roster.map((player) => {
              const row = latest.get(player.id);
              const gain = row ? `+${row.progressGain} pts${row.overallAfter !== row.overallBefore ? ` · OVR ${row.overallBefore}→${row.overallAfter}` : ''}` : '—';
              return <tr key={player.id}><th scope="row">{player.name} · {player.position}</th><td>{player.age}</td>
                <td>{player.overall}</td><td>{player.potential}</td>
                <td>{player.overall < player.potential ? `${player.developmentProgress ?? 0}%` : 'At current cap'}</td>
                <td>{row?.minutes ?? '—'}</td><td>{gain}</td></tr>;
            })}</tbody>
          </table>
        </div>
        {team.roster.some((player) => !latest.has(player.id)) && <p className="muted">— No development record for the latest match.</p>}
      </article>
    </section>
  );
}
