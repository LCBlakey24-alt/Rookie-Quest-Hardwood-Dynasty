import { competitions } from '../data/competitions';
import type { IberianPyramidState, IberianTier } from '../game/iberianPyramid';
import type { Standing, Team } from '../types/basketball';

export type IberianSeasonMovement = {
  season: number;
  moves: readonly { clubId: string; from: IberianTier; to: IberianTier }[];
  companionLeague: IberianTier;
  companionStandings: Standing[];
};

export function IberianPyramidPanel({ membership, currentTier, managedId, clubs, latest }: {
  membership: IberianPyramidState;
  currentTier: IberianTier;
  managedId: string;
  clubs: readonly Team[];
  latest?: IberianSeasonMovement;
}) {
  const names = new Map(clubs.map(team => [team.id, team.name]));
  const other: IberianTier = currentTier === 'IBL' ? 'IB2' : 'IBL';
  return <article className="panel" aria-label="Iberian league system">
    <h3>Iberian league system</h3>
    <p>Two move down from IBL. The IB2 regular-season winner and the Final Four winner move up. All four moves take effect together at season rollover.</p>
    <p className="muted">You stay in charge of your club when it moves. The other tier’s games are simulated at rollover. The third tier and real registration approvals are not modelled.</p>
    <details><summary>{competitions[other].title} · {membership[other].length} current clubs</summary>
      <ul>{membership[other].map(id => <li key={id}>{names.get(id) ?? id}</li>)}</ul>
    </details>
    {latest && <>
      <h4>Season {latest.season} movement</h4>
      <ul>{latest.moves.map(move => <li key={move.clubId}>
        {names.get(move.clubId) ?? move.clubId}{move.clubId === managedId ? ' · Your club' : ''} · {move.to === 'IBL' ? 'Promoted' : 'Relegated'} to {move.to}
      </li>)}</ul>
      <details><summary>Season {latest.season} companion final table · {latest.companionLeague}</summary>
        <ol>{latest.companionStandings.map(row => <li key={row.teamId}>{row.teamName} · {row.wins}–{row.losses}</li>)}</ol>
      </details>
    </>}
  </article>;
}
