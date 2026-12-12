import { ClubTableName } from './TeamLogo';
import { CompetitionHeading } from './LeagueIdentity';
import { nationalDivision } from '../data/nationalClubs';
import { formatForNationalKey, nationalCut, type NationalKey } from '../data/nationalFormats';
import { nationalPlayoffField } from '../game/nationalPostseason';
import type { Standing, Team } from '../types/basketball';

const qualifying = {
  'eight': 'Top eight qualify for the playoffs.',
  'six-plus-four': 'Top six qualify directly; 7–10 enter the Play-In.',
  'top-six': 'Top two have a bye. Seeds 3–6 play the first round.',
  'top-twelve': 'Top four have a bye. Seeds 5–12 play the first round.',
  'top-sixteen': 'Top sixteen begin in the round of 16.',
  'japan': 'Top three per division and the next two best overall qualify.',
  'oceania': 'Top two qualify directly for the semifinals. Seeds 3–6 enter the Play-In.',
};
export function NationalLeague({ clubs, league, table, completed, total, managed }: {
  clubs: readonly Team[];
  league:NationalKey; table:Standing[]; completed:number; total:number; managed:string;
}) {
  const profile=formatForNationalKey(league), cutoff=nationalCut(league);
  const field=nationalPlayoffField(league,table).slice(0,cutoff);
  const groups=league==='JPL'?['East','West']:[''];
  return <section className="league-screen">
    <CompetitionHeading league={league} title={`${league} standings`} status={`${completed}/${total} fixtures`} />
    <article className="panel nabl-rules">
      <p>{table.length} clubs · {profile.games} games per club · 4 × 10-minute quarters · Five personal fouls</p>
      <p>{qualifying[profile.entry]} Series lengths from first round to final: {profile.lengths.map((n)=>`best of ${n}`).join(', ')}.</p>
      <p className="muted">Standalone GM career. Cup competitions, promotion/relegation and international qualification aren’t active.</p>
    </article>
    <div className="nabl-conferences">{groups.map(group=><article className="panel" key={group}>
      {group && <h3>{group} Division</h3>}
      <div className="table-scroll"><table className="nabl-table"><thead><tr>
        <th scope="col">Rank</th><th scope="col">Club</th><th scope="col">W</th><th scope="col">L</th><th scope="col">+/-</th>
        <th scope="col">{completed===total?'Position':'Projected'}</th>
      </tr></thead><tbody>{table.filter(row=>!group||nationalDivision(row.teamId)===group).map((row,i)=>{
        const seed=field.findIndex(x=>x.teamId===row.teamId);
        const playIn=profile.entry==='oceania'&&seed>=2||profile.entry==='six-plus-four'&&seed>=6;
        return <tr key={row.teamId} aria-current={row.teamId===managed?'true':undefined}>
          <td>{row.played?i+1:'—'}</td><th scope="row"><ClubTableName team={clubs.find(club => club.id === row.teamId)} name={row.teamName} />{row.teamId===managed?' · Your club':''}</th>
          <td>{row.wins}</td><td>{row.losses}</td><td>{row.pointDifference}</td>
          <td>{!row.played?'—':seed<0?'Outside':playIn?'Play-In':'Playoffs'}</td>
        </tr>;
      })}</tbody></table></div>
    </article>)}</div>
  </section>;
}
