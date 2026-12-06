import type { PlayerDevelopmentChange, Team } from '../types/basketball';

type DevelopmentScreenProps = {
  latestDevelopmentReport: PlayerDevelopmentChange[];
  team: Team;
};

export function DevelopmentScreen({ latestDevelopmentReport, team }: DevelopmentScreenProps) {
  const latest = new Map(latestDevelopmentReport.map((row) => [row.playerId, row]));
  return (
    <section className="roster-screen">
      <header className="screen-heading"><h3>Player development</h3></header>
      <article className="panel result-detail-panel">
        <h4>First-team roster</h4>
        <div className="player-shot-table-wrap">
          <table className="development-data">
            <thead><tr><th scope="col">Player</th><th scope="col">Age</th><th scope="col">OVR</th>
              <th scope="col">Projected POT</th><th scope="col">Progress</th>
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
        <p className="muted">Progress is towards the next overall point. A dash means no record for the latest match.</p>
      </article>
    </section>
  );
}
