import { ClubTableName } from './TeamLogo';
import { CompetitionHeading } from './LeagueIdentity';
import type { Standing, Team } from '../types/basketball';

export function EuropeLeague({ clubs, name, table, gamesPlayed, total, user }: {
  clubs: readonly Team[];
  name: 'IBL' | 'IB2' | 'ECL'; table: Standing[]; gamesPlayed: number; total: number; user: string;
}) {
  const continental = name === 'ECL';
  const lower = name === 'IB2';
  const completed = gamesPlayed === total;
  return <section className="league-screen">
    <CompetitionHeading league={name} title={`${name} standings`} status={`${gamesPlayed}/${total} fixtures`} />
    <article className="panel nabl-rules">
      <p>{continental ? '20 clubs · 38 games per club' : '18 clubs · 34 games per club'} · Home and away · 4 × 10-minute quarters · Five personal fouls</p>
      <p>{continental ? 'Top six go straight to the quarterfinals; 7–10 enter the Play-In. Best-of-five quarterfinals lead to a single-game Final Four at a neutral venue.'
        : lower ? 'Regular-season winner goes up. Places 2–9 play best-of-five qualifiers, then a Final Four decides the other promotion spot.'
        : 'Top eight qualify. Quarterfinals are best of three; semifinals and finals are best of five.'}</p>
      <p className="muted">{continental ? 'Standalone competition; domestic qualification isn’t linked yet.' : 'Domestic cups, third-tier movement and real registration approvals are not modelled.'}</p>
    </article>
    <article className="panel" style={{ marginTop: '0.85rem' }}>
      <div className="table-scroll"><table className="nabl-table"><thead><tr>
        <th scope="col">Rank</th><th scope="col">Club</th><th scope="col">Country</th><th scope="col">W</th>
        <th scope="col">L</th><th scope="col">+/-</th><th scope="col">{completed ? 'Status' : 'Projected'}</th>
      </tr></thead><tbody>{table.map((row, i) => <tr key={row.teamId} aria-current={user === row.teamId ? 'true' : undefined}>
        <td>{row.played ? i + 1 : '—'}</td><th scope="row"><ClubTableName team={clubs.find(club => club.id === row.teamId)} name={row.teamName} />{user === row.teamId ? ' · Your club' : ''}</th>
        <td>{row.nation}</td><td>{row.wins}</td><td>{row.losses}</td><td>{row.pointDifference > 0 ? '+' : ''}{row.pointDifference}</td>
        <td>{!row.played ? '—' : lower ? (i === 0 ? 'Automatic promotion' : i < 9 ? 'Promotion playoffs' : 'Outside')
          : !continental && i >= 16 ? 'Relegation' : i < (continental ? 6 : 8) ? 'Playoffs' : continental && i < 10 ? 'Play-In' : 'Outside'}</td>
      </tr>)}</tbody></table></div>
    </article>
  </section>;
}
