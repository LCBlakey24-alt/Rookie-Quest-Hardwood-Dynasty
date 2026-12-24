import { CampReports } from './CampReports';
import { Meter } from './Figures';
import { PlayerPortrait } from './PlayerPortrait';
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
  const progress = (player: Team['roster'][number]) => player.overall < player.potential ? player.developmentProgress ?? 0 : undefined;
  const closest = team.roster.filter((player) => progress(player) !== undefined)
    .sort((a, b) => progress(b)! - progress(a)! || b.potential - a.potential).slice(0, 3);
  const growing = team.roster.filter((player) => player.overall < player.potential).length;
  return (
    <section className="roster-screen">
      <header className="screen-heading"><div>
        <p className="eyebrow">Squad · Season {season}</p>
        <h3>Player development</h3>
        <p className="muted">{growing} of {team.roster.length} players are below their current Expected Peak. Minutes and practice bring the next point closer. Repeated evidence can revise the forecast.</p>
      </div></header>
      {closest.length > 0 && <section className="growth-cards" aria-label="Closest to a rating gain">
        {closest.map((player) => <article className="panel growth-card" key={player.id}>
          <PlayerPortrait player={player} team={team} decorative />
          <div>
            <p className="eyebrow">Next rating gain</p>
            <strong>{player.name}</strong>
            <span className="muted">{player.position} · Age {player.age}</span>
            <p className="growth-step"><b>{player.overall}</b><span aria-hidden="true">→</span><b>{player.overall + 1}</b><span>{progress(player)}% there</span></p>
            <Meter value={progress(player)!} />
          </div>
        </article>)}
      </section>}
      <CampReports history={history} season={season} department={department} />
      <article className="panel result-detail-panel">
        <div className="panel-header"><h3>First-team roster</h3></div>
        <div className="player-shot-table-wrap">
          <table className="development-data">
            <thead><tr><th scope="col">Player</th><th scope="col">Age</th><th scope="col">OVR</th>
              <th scope="col">Expected Peak</th><th scope="col">Forecast gap</th><th scope="col" title="Progress towards the next overall rating point">Next OVR point</th>
              <th scope="col">Last game min</th><th scope="col">Last game gain</th></tr></thead>
            <tbody>{team.roster.map((player) => {
              const row = latest.get(player.id);
              const gain = row ? `+${row.progressGain} pts${row.overallAfter !== row.overallBefore ? ` · OVR ${row.overallBefore}→${row.overallAfter}` : ''}` : '—';
              return <tr key={player.id}>
                <th scope="row"><span className="person-cell"><PlayerPortrait player={player} team={team} compact decorative />{player.name} · {player.position}</span></th>
                <td>{player.age}</td>
                <td><b className="rating-figure">{player.overall}</b></td><td>{player.potential}{player.peakForecast?.lastChange&&<small> · {player.peakForecast.lastChange.from} → {player.peakForecast.lastChange.to}</small>}</td>
                <td><Meter value={player.overall - 50} max={49} mark={player.potential - 50} /></td>
                <td>{player.overall < player.potential ? <span className="meter-figure">{progress(player)}%<Meter value={progress(player)!} /></span> : history.peakForecastVersion===1?'At current forecast':'At current forecast (dynamic review from next season)'}</td>
                <td>{row?.minutes ?? '—'}</td><td>{gain}</td></tr>;
            })}</tbody>
          </table>
        </div>
        {team.roster.some((player) => !latest.has(player.id)) && <p className="muted">— No development record for the latest match.</p>}
      </article>
    </section>
  );
}
