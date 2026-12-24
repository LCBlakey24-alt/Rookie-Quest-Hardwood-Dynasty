import { publicPhaseLabels, type PublicRecruitmentLine } from '../game/publicRecruitment';

export function PublicRecruitmentStats({ name, lines, expanded = false }: { name: string; lines: PublicRecruitmentLine[]; expanded?: boolean }) {
  if (!lines.length) return <p className="muted">No public game stats yet.</p>;
  const games = lines.reduce((total, row) => total + row.games, 0);
  return <details open={expanded||undefined}>
    <summary>{name} · Public box scores ({games} recorded)</summary>
    <ul>
      {lines.map((row) => <li key={`${row.season}:${row.phase}:${row.teamId}`}>
        <strong>Season {row.season} · {publicPhaseLabels[row.phase]} · {row.clubName}</strong>
        <span>{row.games} games · {(row.minutes / row.games).toFixed(1)} min · {(row.points / row.games).toFixed(1)} pts
          {' · '}{(row.rebounds / row.games).toFixed(1)} reb · {(row.assists / row.games).toFixed(1)} ast per game</span>
        {row.shootingSample && (row.shootingSample.games >= 8 || row.phase !== 'league') && row.shootingSample.attempts > 0 &&
          <span> · {Math.round(100 * row.shootingSample.made / row.shootingSample.attempts)}% FG
            {row.shootingSample.threes > 0 && <> · {Math.round(100 * row.shootingSample.threesMade / row.shootingSample.threes)}% 3PT</>}
            {' '}from {row.shootingSample.games} games with shot data</span>}
      </li>)}
    </ul>
    <p className="muted">Averages cover recorded appearances only. Shooting splits need a larger league sample or available postseason shot logs.</p>
  </details>;
}
