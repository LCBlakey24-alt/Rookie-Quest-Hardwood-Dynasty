import { competitions } from '../data/competitions';
import type { Standing } from '../types/basketball';

export function EuropeLeague({ name, table, gamesPlayed, total, user }: {
  name: 'IBL' | 'ECL'; table: Standing[]; gamesPlayed: number; total: number; user: string;
}) {
  const continental = name === 'ECL';
  const completed = gamesPlayed === total;
  return <section className="league-screen">
    <div className="screen-heading"><div><p className="eyebrow">{competitions[name].title}</p><h3>{name} standings</h3></div>
      <span className="chip">{gamesPlayed}/{total} fixtures</span></div>
    <article className="panel nabl-rules">
      <p>{continental ? '20 clubs · 38 games per club' : '18 clubs · 34 games per club'} · Home and away · 4 × 10-minute quarters · Five personal fouls</p>
      <p>{continental ? 'Top six go straight to the quarterfinals; 7–10 enter the Play-In. Best-of-five quarterfinals lead to a single-game Final Four at a neutral venue.'
        : 'Top eight qualify. Quarterfinals are best of three; semifinals and finals are best of five.'}</p>
      <p className="muted">{continental ? 'Standalone competition; domestic qualification isn’t linked yet.' : 'Promotion, relegation and domestic cups aren’t in this build.'}</p>
    </article>
    <article className="panel" style={{ marginTop: '0.85rem' }}>
      <div className="table-scroll"><table className="nabl-table"><thead><tr>
        <th scope="col">Rank</th><th scope="col">Club</th><th scope="col">Country</th><th scope="col">W</th>
        <th scope="col">L</th><th scope="col">+/-</th><th scope="col">{completed ? 'Status' : 'Projected'}</th>
      </tr></thead><tbody>{table.map((row, i) => <tr key={row.teamId} aria-current={user === row.teamId ? 'true' : undefined}>
        <td>{row.played ? i + 1 : '—'}</td><th scope="row">{row.teamName}{user === row.teamId ? ' · Your club' : ''}</th>
        <td>{row.nation}</td><td>{row.wins}</td><td>{row.losses}</td><td>{row.pointDifference > 0 ? '+' : ''}{row.pointDifference}</td>
        <td>{!row.played ? '—' : i < (continental ? 6 : 8) ? 'Playoffs' : continental && i < 10 ? 'Play-In' : 'Outside'}</td>
      </tr>)}</tbody></table></div>
    </article>
  </section>;
}
