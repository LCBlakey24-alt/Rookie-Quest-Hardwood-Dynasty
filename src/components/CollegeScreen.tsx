import { PlayerPortraitName } from './PlayerPortrait';
import { ClubTableName, TeamLogo } from './TeamLogo';
import { ClubWordmark } from './ClubWordmark';
import { clubThemeProperties } from '../game/clubTheme';
import { CompetitionHeading } from './LeagueIdentity';
import { StatsTable } from './StatsTable';
import { useMemo, useState } from 'react';
import { collegeClassLabels, collegeConferences, type CollegeTeam } from '../data/collegeTeams';
import { clubCulture } from '../data/clubCulture';
import { collegeCandidates, collegeOverview, collegeWinner, type CollegeCandidate, type CollegeFixture, type CollegeSeason, type CollegeRecap } from '../game/collegeCompetition';
import { ScoutAssessmentCard } from './ScoutAssessmentCard';
import { recruitmentScouts } from '../game/recruitment';
import type { StaffDepartment } from '../game/staffDepartment';

const sections = ['Scores & standings','National bracket','Prospect board'] as const;
type Props = {
  teams:CollegeTeam[]; schedule:CollegeFixture[]; state:CollegeSeason; department?:StaffDepartment; busy:boolean; notice:string|null;
  previous?:CollegeRecap; currentProSeason:number; startCurrent:()=>void;
  advance:(finish:boolean)=>void; watch:(id:string)=>void; scout:(candidate:CollegeCandidate,id:string)=>void;
};
const phaseNames = { nonconference:'Nonconference', conference:'Conference', 'conference-tourney':'Conference tournament',
  opening:'Opening round', national:'National tournament' };

export function CollegeScreen({teams,schedule,state,department,busy,notice,previous,currentProSeason,startCurrent,advance,watch,scout}:Props) {
  const [section,setSection]=useState<typeof sections[number]>('Scores & standings');
  const [conference,setConference]=useState<typeof collegeConferences[number]>(collegeConferences[0]);
  const [school,setSchool]=useState('all');
  const [scoutId,setScout]=useState('');
  const [prospectMode,setProspectMode]=useState<'all'|'watch'|'age'>('all');
  const scouts=recruitmentScouts(department);
  const availableScout=scouts.find(s=>s.id===scoutId)?.id??scouts[0]?.id??'';
  const idMap=useMemo(()=>new Map(teams.map(t=>[t.id,t])),[teams]);
  const selectedSchool=idMap.get(school);
  const culture=selectedSchool && clubCulture(selectedSchool.id);
  const view=useMemo(()=>collegeOverview(teams,schedule,state.games),[teams,schedule,state.games]);
  const candidates=useMemo(()=>section==='Prospect board'?collegeCandidates(teams,state.games):[],[section,teams,state.games]);
  const selection=candidates.filter(({player,school:club})=>(school==='all'||school===club.id)
    &&(prospectMode==='all'||(prospectMode==='watch'?state.watch.includes(player.id):player.age>=19)));
  const recent=state.games.filter(g=>idMap.get(g.home)?.conference===conference||idMap.get(g.away)?.conference===conference).slice(-10).reverse();
  const tableClass='nabl-table';
  return <section className="league-screen">
    <CompetitionHeading league="college" eyebrow={`NABL amateur scouting · Season ${state.season}`}
      title="US College Basketball" status={view.phase} />
    <article className="panel nabl-rules">
      <details>
        <summary>College competition rules</summary>
        <p>96 colleges · 16 conferences · Two 20-minute halves</p>
        <p>Conference tournament winners qualify automatically. The national tournament starts with 76 teams; the opening round reduces that to 64.</p>
      </details>
      {currentProSeason>state.season&&<p className="muted">College Season {state.season} carried forward from your previous pro year. Finish it to open the current class.</p>}
      {previous&&<p className="muted">Season {previous.season} winner: {idMap.get(previous.championId)?.name??previous.championId}.</p>}
      {currentProSeason>state.season&&view.champion&&<button className="secondary-action" disabled={busy} onClick={startCurrent}>Archive and open college season {currentProSeason}</button>}
      {view.champion?<p><strong>National champion: {idMap.get(view.champion)?.name}</strong></p>:<div className="page-actions">
        <button className="primary-action" disabled={busy||!view.next.length} onClick={()=>advance(false)}>Simulate next college round</button>
        <button className="secondary-action" disabled={busy||!view.next.length} onClick={()=>advance(true)}>Simulate full college season</button>
      </div>}
      {notice&&<p role="status">{notice}</p>}
    </article>
    <div className="option-row page-tabs" role="group" aria-label="College views">
      {sections.map(s=><button className={section===s?'option-button active':'option-button'} key={s} aria-pressed={section===s} onClick={()=>setSection(s)}>{s}</button>)}
    </div>
    {section==='Scores & standings'&&<>
      <article className="panel">
        <div className="college-conference-select" data-conference={conference.toLowerCase().replaceAll(' ', '-')}>
          <img src={`/league-marks/conferences/${conference.toLowerCase().replaceAll(' ', '-')}.svg`}
            width="34" height="34" alt="" aria-hidden="true" />
          <label>Conference <select aria-label="College conference" value={conference}
          onChange={(e)=>setConference(e.target.value as typeof collegeConferences[number])}>
          {collegeConferences.map(c=><option key={c}>{c}</option>)}
          </select></label>
        </div>
        <StatsTable label={`${conference} college standings`} columns={['College', 'Conf. W–L', 'Overall W–L']}>
          {view.conference.filter(r=>r.team.conference===conference).map(r=>{
            const overall=view.natural.find(x=>x.team.id===r.team.id)!;
            return <tr key={r.team.id}><th scope="row"><ClubTableName team={r.team} name={r.team.name} /></th><td>{r.wins}–{r.played-r.wins}</td><td>{overall.wins}–{overall.played-overall.wins}</td></tr>;
          })}</StatsTable>
      </article>
      <article className="panel">
        <h3>Recent scores</h3>
        {recent.length?recent.map(g=><details key={g.id}>
          <summary>{idMap.get(g.home)?.name} {g.score[0]}–{g.score[1]} {idMap.get(g.away)?.name} · {phaseNames[g.stage]}</summary>
          <p>Half 1: {g.halves[0].join('–')} · Half 2: {g.halves[1].join('–')}{g.ot?.map((o,i)=>` · OT${i+1}: ${o.join('–')}`)}</p>
          {(['home','away'] as const).map(side=><table className={tableClass} key={side} aria-label={idMap.get(g[side])?.name}><thead><tr>
            <th>Player</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>PF</th>
          </tr></thead><tbody>{(side==='home'?g.homeBox:g.awayBox).map(([slot,min,pts,reb,ast,pf])=><tr key={slot}>
            <th scope="row">{idMap.get(g[side])?.roster[slot]?.name}</th><td>{min}</td><td>{pts}</td><td>{reb}</td><td>{ast}</td><td>{pf}</td>
          </tr>)}</tbody></table>)}
        </details>):<p>No games played in this conference yet.</p>}
      </article>
    </>}
    {section==='National bracket'&&<>
      <article className="panel">
        <h3>Selection field</h3>
        {view.field.length?<><p>76 selected · {view.bids.length} automatic bids · {view.direct.length} bypass the opening round.</p>
          <ol>{view.field.map(id=><li key={id}>{idMap.get(id)?.name} · {view.bids.includes(id)?'Automatic':'At-large'} · {view.direct.includes(id)?'Round of 64':'Opening round'}</li>)}</ol></>
          :<p>Selection follows the regular season and conference title games. At-large bids use wins and opponent strength.</p>}
      </article>
      <article className="panel">
        <h3>National tournament scores</h3>
        {state.games.filter(g=>g.stage==='opening'||g.stage==='national').length?<>
          {[...new Set(state.games.filter(g=>g.stage==='opening'||g.stage==='national').map(g=>g.stage==='opening'?0:g.round))].reverse().map(round=><details key={round} open={round>=4}>
            <summary>{round===0?'Opening round':({1:'Round of 64',2:'Round of 32',3:'Regional semifinals',4:'Regional finals',5:'National semifinals',6:'National final'}[round]??'National bracket')}</summary>
            <ul>{state.games.filter(g=>round===0?g.stage==='opening':g.stage==='national'&&g.round===round).map(g=><li key={g.id}>
              {idMap.get(g.home)?.name} {g.score.join('–')} {idMap.get(g.away)?.name} · advances: {idMap.get(collegeWinner(g))?.shortName}
            </li>)}</ul>
          </details>)}
        </>:<p>No national tournament games played yet.</p>}
      </article>
    </>}
    {section==='Prospect board'&&<article className="panel">
      {selectedSchool ? <header className="college-school-heading" style={clubThemeProperties(selectedSchool)}>
        <TeamLogo club={selectedSchool} teamId={selectedSchool.id} teamName={selectedSchool.name} logoSrc={selectedSchool.logoUrl} size={48} decorative />
        <div><p className="eyebrow">Prospect board</p>
          <h3 aria-label={selectedSchool.name}><ClubWordmark team={selectedSchool} /></h3>
          {culture && <p className="muted"><strong>{culture.arena}</strong> · {culture.tradition}</p>}
        </div>
      </header> : <h3>College prospect board</h3>}
      {previous?.reports?.length ? <details><summary>Archived scout reports · season {previous.season}</summary>
        <ul>{previous.reports.map(report=><li key={report.playerId}>{report.name}: {report.low}–{report.high} · {report.author} · {report.reviewedGames} games</li>)}</ul>
      </details> : null}
      <p>Track performance and request reports on up to 12 prospects. This is a scouting list, not a draft or signing screen.</p>
      <p className="muted">Age on the board is age by the end of the draft year. A US player must be at least 19 and one year removed from high school. Eligible players must still meet the draft entry rules.</p>
      <div className="option-row">
        <label>School <select aria-label="Prospect school" value={school} onChange={e=>setSchool(e.target.value)}>
          <option value="all">All colleges</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>
        <label>View <select aria-label="Prospect filter" value={prospectMode} onChange={e=>setProspectMode(e.target.value as typeof prospectMode)}>
          <option value="all">All prospects</option><option value="age">19+ by draft year-end</option><option value="watch">Watchlist ({state.watch.length})</option>
        </select></label>
        {scouts.length>0&&<label>Scout <select aria-label="College scout" value={availableScout} onChange={e=>setScout(e.target.value)}>
          {scouts.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}
        </select></label>}
      </div>
      {!selection.length&&<p>No players match the selected filters.</p>}
      {selection.length>0&&<StatsTable label="College prospect board" columns={['Player', 'College', 'Year', 'GP', 'PTS / REB / AST', 'Watch', 'Scout']}>
        {selection.slice(0,30).map(row=>{
        const {player,school:club,appearances}=row;
        const watched=state.watch.includes(player.id);
        const report=state.reports.find(r=>r.playerId===player.id);
        return <tr key={player.id}><th scope="row"><PlayerPortraitName player={player} team={club} position /></th><td>{club.name}</td>
          <td>{collegeClassLabels[player.classYear-1]} · {player.age}</td><td>{appearances}</td>
          <td>{appearances?[row.points,row.rebounds,row.assists].map(n=>(n/appearances).toFixed(1)).join(' / '):'—'}</td>
          <td><button className="secondary-action" aria-label={`${watched?'Unwatch':'Watch'} ${player.name}`} onClick={()=>watch(player.id)}
            disabled={busy||!watched&&state.watch.length>=12}>{watched?'Unwatch':'Watch'}</button></td>
          <td>{report?<><strong>{report.low}–{report.high}</strong><br/><small>{report.author} · {report.reviewedGames} games</small><details><summary>Written assessment</summary><ScoutAssessmentCard assessment={report.assessment} author={report.author}/></details></>:null}
            {watched&&availableScout&&appeared(appearances,report?.reviewedGames)&&
              <button className="secondary-action" aria-label={`Scout ${player.name}`} disabled={busy} onClick={()=>scout(row,availableScout)}>{report?'Refresh':'Request'}</button>}</td>
        </tr>;
      })}</StatsTable>}
      {selection.length>30&&<p className="muted">Showing 30 of {selection.length}. Pick a school to narrow the list.</p>}
    </article>}
  </section>;
}
const appeared=(games:number,reported?:number)=>games>0&&games!==reported;
