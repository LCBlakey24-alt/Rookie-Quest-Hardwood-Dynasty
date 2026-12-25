import { playZoneWeight } from '../game/playbook';
import { shotZones,zoneLabels } from '../game/playerSkills';
import type { SetPlay } from '../game/tactics';
import { playOrder } from '../game/playbookReport';
import type { SimulatedGameResult } from '../game/simulateGame';
import '../styles/shooting-stats.css';

const targets:Partial<Record<SetPlay,string>> = {
  'Corner Kickout': 'Corner threes',
  'High Pick-and-Roll': 'Rim or short paint',
  'Early Outlet': 'Rim or above-the-break threes',
};

export function PlaybookReportPanel({ game, teamId, openTactics }: { game: SimulatedGameResult; teamId: string; openTactics: () => void }) {
  const side = game.homeTeamId === teamId ? 'home' : game.awayTeamId === teamId ? 'away' : null;
  if (!side) return null;
  const evidence = game.playbookReport?.[side];
  const entries = evidence ? playOrder.flatMap((call) => evidence[call] ? [{ call, ...evidence[call] }] : []) : [];
  const score = side === 'home' ? game.homeScore : game.awayScore;
  const unassigned = score - entries.reduce((sum, row) => sum + row.points, 0);
  return (
    <article className="panel player-shot-panel" aria-label="Postgame playbook report">
      <p className="eyebrow">Playbook statistics</p>
      <h3>What each set produced</h3>
      {!evidence ? <p className="muted">Playbook possessions were not tracked for this game. New managed games record them.</p> : <>
        <p className="muted">Possessions are grouped by the active plan. Offensive rebounds extend the same possession. Target shots are counted whether they went in or not.</p>
        <div className="player-shot-table-wrap" role="region" aria-label="Set play statistics" tabIndex={0}>
          <table className="player-shot-table">
            <thead><tr>
              <th scope="col">Active plan</th><th scope="col">Possessions</th><th scope="col">Points</th>
              <th scope="col">Points / poss.</th><th scope="col">Turnovers</th><th scope="col">Target shots / FGA</th><th scope="col">Coach-fit shots</th>
            </tr></thead>
            <tbody>{entries.map(({ call, possessions, points, turnovers, targetShots, coachFitShots, fieldGoals }) => <tr key={call}>
              <th scope="row">{call}{possessions < 12 && <small> · small sample</small>}</th>
              <td>{possessions}</td><td>{points}</td><td>{(points / possessions).toFixed(2)}</td><td>{turnovers}</td>
              <td>{call === 'No set play' || !fieldGoals ? '—' : `${targetShots}/${fieldGoals}`}</td>
              <td>{call === 'No set play' ? '—' : coachFitShots}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {unassigned > 0 && <p className="muted">{unassigned} scoreboard point{unassigned === 1 ? '' : 's'} outside the tracked possessions (such as the overtime tiebreak).</p>}
        {entries.some(({ call }) => call !== 'No set play') && <p className="muted">
          {entries.flatMap(({ call }) => call === 'No set play' ? [] : [`${call}: ${(targets[call]??shotZones.filter(zone=>playZoneWeight(call,zone)>1).map(zone=>zoneLabels[zone]).join(' or ')).toLowerCase()}`]).join(' · ')}.
          {' '}Coach-fit shots are attempts where the coach’s preferred set and the on-court roles aligned and earned a small execution boost.
        </p>}
        {entries.some((row) => row.livePair) && <section aria-label="On-court pair availability">
          <h4>Did the right players share the floor?</h4>
          {entries.flatMap(({ call, livePair }) => livePair ? [<div key={call}>
            <p><strong>{call}:</strong> pair available on <strong>{livePair.available} of {livePair.tracked} possessions</strong>.
              {livePair.fieldGoals > 0 ? ` With the pair on court, ${livePair.targetShots} of ${livePair.fieldGoals} attempts came from the target area.`
                : livePair.available > 0 ? ' No field-goal attempts with the pair on court.' : ''}</p>
          </div>] : [])}
        </section>}
        <div className="page-actions"><button type="button" className="secondary-action" onClick={openTactics}>Review playbook and rotation</button></div>
      </>}
    </article>
  );
}
