import type { Team } from '../types/basketball';
import { ClubTableName } from './TeamLogo';
import { CompetitionHeading } from './LeagueIdentity';
import { StatsTable } from './StatsTable';
import type { SeriesPostseason } from '../game/europePostseason';
import { getNablClub, nablConferences } from '../data/nabl';
import type { nablTables } from '../game/nablPostseason';

export function NablLeague({ clubs, tables, completed, user }: {
  clubs: readonly Team[];
  tables: ReturnType<typeof nablTables>; completed: number; user: string;
}) {
  return <section className="league-screen">
    <CompetitionHeading league="NABL" title="NABL standings" status={`${completed}/1,230 fixtures`} />
    <article className="panel nabl-rules">
      <p>82 games per club · 41 home / 41 away · 4 × 12-minute quarters · 5-minute overtime · Six personal fouls</p>
      <p>Per conference: seeds 1–6 enter the playoffs. Seeds 7–10 enter the Play-In. Playoff series are best of seven.</p>
      <p className="muted">The Draft Room uses college and overseas prospects. NABL trade rules and an in-season cup competition are not part of this build.</p>
    </article>
    <div className="nabl-conferences">{nablConferences.map((side) => <article className="panel" key={side}>
      <h3>{side} Conference</h3>
      <StatsTable label={`${side} conference standings`}
        columns={['Seed', 'Club', 'Division', 'W', 'L', 'PCT', completed === 1230 ? 'Position' : 'Projected']}>
        {tables[side].map((row, i) => <tr key={row.teamId} aria-current={row.teamId === user ? 'true' : undefined}>
          <td>{row.played ? i + 1 : '—'}</td><th scope="row"><ClubTableName team={clubs.find(club => club.id === row.teamId)} name={row.teamName} />{row.teamId === user ? ' · Your club' : ''}</th>
          <td>{getNablClub(row.teamId)?.division}</td><td>{row.wins}</td><td>{row.losses}</td><td>{row.winPercentage.toFixed(3)}</td>
          <td>{!row.played ? '—' : i < 6 ? 'Playoffs' : i < 10 ? 'Play-In' : 'Outside'}</td></tr>)}
      </StatsTable>
    </article>)}</div>
  </section>;
}

export function NablPlayoffs({ post, ready, gamesLeft, user, simulate, play, live, league = 'NABL', playIn = true }: {
  post: SeriesPostseason; league?: string; playIn?: boolean; ready: boolean; gamesLeft: number; user: string;
  simulate: () => void; play: () => void; live: () => void;
}) {
  const own = post.next.some((g) => g.homeTeamId === user || g.awayTeamId === user);
  return <section className="playoffs-screen">
    <div className="screen-heading"><div><p className="eyebrow">{league} postseason</p>
      <h3>{!ready ? (playIn ? 'Play-In and playoffs' : 'Playoffs') : post.champion ? `${post.champion.standing.teamName} win the ${league}` : post.round}</h3></div></div>
    {ready && league === 'IB2' && <p>The regular-season winner takes the first promotion spot. The Final Four winner takes the second.</p>}
    {!ready ? <p>{gamesLeft} regular-season fixtures remain. {playIn ? 'Play-In' : 'Playoff'} matchups are set after the regular season.</p> : <>
      {post.next.length > 0 && <article className="panel">
        <button className="primary-action" data-controller-primary={own ? undefined : true} onClick={simulate}>Simulate next playoff games</button>{' '}
        {own && <><button className="secondary-action" onClick={play}>Play my game to half-time</button>{' '}
          <button className="secondary-action" data-controller-primary onClick={live}>Coach my game live</button></>}
      </article>}
      {[...new Set(post.series.map((s) => s.label))].reverse().map((round) => <article className="panel" key={round}>
        <h3>{round}</h3>
        <ul>{post.series.filter((s) => s.label === round).map((s) => {
          const next = post.next.find((g) => g.id.startsWith(`${league.toLowerCase()}-post-${s.id}-`));
          return <li key={s.id}>
            {s.home.standing.teamName} ({s.home.seed}) {s.wins[0]}–{s.wins[1]} {s.away.standing.teamName} ({s.away.seed})
            {(s.bestOf ?? 0) > 1 && ` · Best of ${s.bestOf}`}
            {s.neutral && ' · Neutral court'}
            {s.winner ? ` · ${s.winner.standing.shortName} ${s.id === 'final' || s.id === 'finals' ? 'wins' : 'advance'}` : next && !s.neutral ? ` · Next host: ${(next.homeTeamId === s.home.standing.teamId ? s.home : s.away).standing.shortName}` : ''}
          </li>;
        })}</ul>
      </article>)}
    </>}
  </section>;
}
