import { analyseMatch, buildStaffMatchNotes } from '../game/matchAnalysis';
import { shotZones, zoneLabels } from '../game/playerSkills';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';

const signed = (value: number) => value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0';
const shooting = ([made, attempted]: readonly [number, number]) =>
  attempted ? `${made}/${attempted} · ${Math.round(100 * made / attempted)}%` : '0 attempts';

export function MatchAnalysisPanel({ game, selectedTeamId, homeTeam, awayTeam, openTactics }: {
  game: SimulatedGameResult; selectedTeamId: string; homeTeam: Team; awayTeam: Team; openTactics: () => void;
}) {
  const report = analyseMatch(game, selectedTeamId);
  const team = report.teamId === homeTeam.id ? homeTeam : awayTeam;
  const opponent = report.oppositionId === awayTeam.id ? awayTeam : homeTeam;
  const { details } = report;
  const notes = buildStaffMatchNotes(game, report);
  const next = notes.adjustment;
  const leading = details?.leading;
  return (
    <article className="panel match-analysis-panel" aria-labelledby="match-analysis-heading">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Post-game breakdown</p>
          <h3 id="match-analysis-heading">Where the margin came from</h3>
        </div>
        <span className="chip">{team.shortName} {report.margin >= 0 ? 'won' : 'lost'} by {Math.abs(report.margin)}</span>
      </div>
      {leading && <p className="analysis-headline">
        <strong>{leading.label}</strong> were the biggest scoring {leading.margin > 0 ? 'edge' : 'deficit'} for {team.name}: {leading.ourPoints}–{leading.theirPoints} points ({signed(leading.margin)}).
      </p>}
      {report.period && <p className="muted">{team.name}: {report.period}</p>}
      {details ? <>
        <div className="player-shot-table-wrap" role="region" aria-label="Scoring margin breakdown" tabIndex={0}>
          <table className="player-shot-table analysis-table">
            <caption>Points by shot type with makes and attempts. Positive margins favour {team.shortName}.</caption>
            <thead><tr><th scope="col">Shot type</th><th scope="col">{team.shortName}</th><th scope="col">{opponent.shortName}</th><th scope="col">Margin</th></tr></thead>
            <tbody>{details.scoring.map((row) => (
              <tr key={row.label}><th scope="row">{row.label}</th>
                <td>{row.ourPoints} pts <small>{shooting(row.ourShots)}</small></td>
                <td>{row.theirPoints} pts <small>{shooting(row.theirShots)}</small></td>
                <td className={row.margin > 0 ? 'analysis-edge' : row.margin < 0 ? 'analysis-deficit' : undefined}>{signed(row.margin)}</td>
              </tr>
            ))}</tbody>
            <tfoot><tr><th scope="row">Final margin</th><td colSpan={2}></td><td>{signed(report.margin)}</td></tr></tfoot>
          </table>
        </div>
        <div className="analysis-chances">
          <p><strong>Turnovers:</strong> {team.shortName} {details.us.turnovers}/{details.us.chances}, {opponent.shortName} {details.them.turnovers}/{details.them.chances} handling chances.</p>
          <p><strong>Offensive rebounds:</strong> {team.shortName} {details.us.offensiveRebounds}/{details.us.offensiveRebounds + details.them.defensiveRebounds}, {opponent.shortName} {details.them.offensiveRebounds}/{details.them.offensiveRebounds + details.us.defensiveRebounds} available rebounds.</p>
        </div>
        <details className="analysis-zones">
          <summary>See the five shot zones</summary>
          <div className="player-shot-table-wrap" role="region" aria-label="Zone comparison" tabIndex={0}>
            <table className="player-shot-table analysis-table">
              <thead><tr><th scope="col">Zone</th><th scope="col">{team.shortName}</th><th scope="col">{opponent.shortName}</th></tr></thead>
              <tbody>{shotZones.map((zone) => <tr key={zone}><th scope="row">{zoneLabels[zone]}</th>
                <td>{shooting(details.us.zones[zone])}</td><td>{shooting(details.them.zones[zone])}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
        {report.managed && <div className="analysis-staff">
          <p className="eyebrow">Report prepared by</p>
          <strong>{notes.lead?.name ?? (notes.historical ? 'Standard match report · staff not recorded' : 'No staff lead · box score only')}</strong>
          {notes.interpretation && <p><strong>Data read:</strong> {notes.interpretation}</p>}
          {notes.shotQuality && <p><strong>Opponent shot quality:</strong> {notes.shotQuality}</p>}
          {notes.lead && !next && !notes.interpretation && !notes.shotQuality && <p className="muted">No further conclusion from this match’s evidence.</p>}
        </div>}
        {next && <div className="analysis-adjustment">
          <p className="eyebrow">Try next game</p>
          <h4>{next.title}</h4>
          <p>{next.reason} {next.test}</p>
          {notes.followUp && <p className="muted"><strong>How to test it:</strong> {notes.followUp}</p>}
          {next.link && <button className="secondary-action" onClick={openTactics}>Review Tactics</button>}
        </div>}
        <p className="muted analysis-caveat">These stats explain where the score separated, not which tactic caused it. Nothing changes automatically.</p>
      </> : <p className="muted">This result doesn’t have a complete set of shot and possession records. The final score stands, but there isn’t enough evidence for a scoring breakdown or tactical advice.</p>}
    </article>
  );
}
