import type { SeasonPlayerRow } from '../game/seasonPlayerStats';

export function SeasonStatLine({ row }: { row: SeasonPlayerRow | undefined }) {
  if (!row) return <>No recorded minutes.</>;
  const corner = row.shooting?.zones.corner;
  const handling = row.shooting?.used;
  const rate = (made: number, attempts: number) => attempts ? `${(100 * made / attempts).toFixed(1)}%` : '—';
  return (
    <>
      {row.games} games · {row.minutes} min · {row.points} pts · {row.assists} ast · {row.rebounds} reb
      {' · '}Corner 3s {corner ? `${corner[0]}/${corner[1]} (${rate(corner[0], corner[1])})` : '—'}
      {' · '}Turnovers {row.shooting ? `${row.shooting.turnovers}/${handling} handling chances (${rate(row.shooting.turnovers, handling ?? 0)})` : '—'}
      {row.trackedGames < row.games && <> · Detailed stats in {row.trackedGames}/{row.games} games</>}
    </>
  );
}
