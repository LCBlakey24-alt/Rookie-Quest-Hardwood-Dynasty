import { ScoutAssessmentCard } from './ScoutAssessmentCard';
import { PlayerPortraitName } from './PlayerPortrait';
import { CompetitionHeading } from './LeagueIdentity';
import { StatsTable } from './StatsTable';
import { ClubMark } from './ClubMark';
import type { Team } from '../types/basketball';
import type { NablLotteryWeights } from '../game/nablCouncil';
import { useMemo, useState } from 'react';
import { collegeClassLabels, type CollegeTeam } from '../data/collegeTeams';
import type { NABLDraftState } from '../game/nablDraft';
import { unsignedPlayerForSeason, type DraftArchive, type RookieRights } from '../game/nablDraftRoster';
import type { CollegeReport } from '../game/collegeCompetition';

type Props = {
  programs:readonly CollegeTeam[]; season:number; lotteryWeights?:NablLotteryWeights; proFinished:boolean; collegeFinished:boolean; state?:NABLDraftState; managedId:string;
  clubNames:ReadonlyMap<string,string>; clubs:Team[]; reports:readonly CollegeReport[]; archive:readonly DraftArchive[];
  scouts?:readonly {id:string;name:string}[]; onScout?:(playerId:string,scoutId:string)=>void;
  rights:readonly RookieRights[]; canClaim:boolean; onClaim:(playerId:string)=>void;
  busy:boolean; notice?:string|null; onStart:()=>void; onPick:(playerId:string)=>void; onAuto:()=>void; openCollege:()=>void;
};
export function NablDraftScreen({programs,season,lotteryWeights,proFinished,collegeFinished,state,managedId,clubNames,clubs,reports,archive,rights,canClaim,onClaim,scouts=[],onScout,
  busy,notice,onStart,onPick,onAuto,openCollege}:Props) {
  const [choice,setChoice]=useState('');
  const [reviewId,setReviewId]=useState('');
  const [draftScoutId,setDraftScoutId]=useState('');
  const [draftReview,setDraftReview]=useState('');
  // Draft saves retain the school name used that year. Portraits follow the stable player ID.
  const schoolByPlayer = useMemo(() => new Map(programs.flatMap(school =>
    school.roster.map(player => [player.id, school] as const))), [programs]);
  const picked=new Set(state?.selections.map(p=>p.playerId)??[]);
  const chosen = state?.prospects.find(p => p.player.id === choice && !picked.has(choice));
  const next=state?.order[state.selections.length];
  const lotteryMode = (state ? state.lotteryWeights : lotteryWeights) === 'equal-weight-trial'
    ? 'Equal-weight trial: all 16 lottery teams have base weight 1. Pick safeguards still apply.'
    : 'Standard lottery: eligible teams have base weights of 1, 2 or 3.';
  const onClock=next?.teamId===managedId;
  const latest=archive.at(-1);
  const managedRights=rights.filter(row=>row.teamId===managedId).flatMap(row=>{
    const player=unsignedPlayerForSeason(row,season);
    return player?[{...row,player}]:[];
  }).sort((a,b)=>b.season-a.season||a.number-b.number);
  const name=(id:string)=>clubNames.get(id)??id;
  const mark=(id:string,size=26)=><ClubMark standing={{teamId:id,teamName:name(id)}} teams={clubs} size={size} />;
  const students=useMemo(()=>new Map(programs.flatMap(school=>school.roster.map(player=>[player.id,player] as const))),[programs]);
  // Only what the club's own scouts wrote down, best report first; nobody else's rating is shown before the draft.
  const scouted=[...reports].sort((a,b)=>b.high-a.high||b.low-a.low);
  const review=scouted.find(r=>r.playerId===reviewId)||scouted.find(r=>r.playerId===choice)||scouted[0];
  const reportPanel=(scouted.length>0||state&&scouts.length>0)&&<details className="panel"><summary>Written prospect assessment</summary>{state&&onScout&&scouts.length>0&&<div className="option-row"><label>Scout prospect<select aria-label="Draft prospect to scout" value={draftReview} onChange={e=>setDraftReview(e.target.value)}><option value="">Choose unscouted prospect</option>{state.prospects.filter(p=>!picked.has(p.player.id)&&!reports.some(r=>r.playerId===p.player.id)).map(p=><option key={p.player.id} value={p.player.id}>{p.player.name} · {p.player.position}</option>)}</select></label><label>Scout<select aria-label="Draft assessment scout" value={draftScoutId||scouts[0].id} onChange={e=>setDraftScoutId(e.target.value)}>{scouts.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><button type="button" className="secondary-action" disabled={busy||!draftReview||reports.length>=12} onClick={()=>{onScout(draftReview,draftScoutId||scouts[0].id);setReviewId(draftReview);setDraftReview('');}}>Request draft assessment</button><small>Recorded film where available; limited workout estimate for prospects without a recorded sample. {reports.length}/12 reports.</small></div>}<label>Review prospect<select aria-label="Review prospect assessment" value={review?.playerId??''} onChange={e=>setReviewId(e.target.value)}>{scouted.map(r=><option key={r.playerId} value={r.playerId}>{r.name}</option>)}</select></label>{review?.source&&<small>{review.source} · {review.reviewedGames} reviewed games</small>}<ScoutAssessmentCard key={review?.playerId} assessment={review?.assessment} author={review?.author}/></details>;
  return <section className="league-screen">
    <CompetitionHeading league="NABL" eyebrow={proFinished ? 'NABL · Offseason' : 'NABL · Draft preview'} title="Draft Room" status={`Season ${season}`} />
    <details className="panel"><summary>Lottery rules</summary><p role="status" aria-label="Active lottery weights">{lotteryMode}</p></details>
    {notice&&<p role="status">{notice}</p>}
    {reportPanel}
    {!state&&<div className="draft-columns">
      <article className="panel">
        <h3>Lottery and draft</h3>
        <p>{!proFinished?'The draft opens after the NABL Finals.'
          :!collegeFinished?'Finish the current college championship to lock the prospect class.'
          :'The college and overseas entry list is ready. Run the lottery to set the two-round order.'}</p>
        <p className="muted">Two rounds. Drafted players join when the next season starts, subject to roster space.</p>
        <div className="page-actions">
          {proFinished&&!collegeFinished&&<button className="secondary-action" onClick={openCollege}>Open College Basketball</button>}
          <button className="primary-action" disabled={busy||!proFinished||!collegeFinished} onClick={onStart}>Run lottery and open draft</button>
        </div>
      </article>
      <article className="panel" aria-label="Your scouted prospects">
        <div className="panel-header"><h3>Your scouted prospects</h3><span className="chip">{scouted.length} of 12</span></div>
        {scouted.length ? <ul className="draft-board">{scouted.map(report=>{
          const player=students.get(report.playerId), school=schoolByPlayer.get(report.playerId);
          return <li key={report.playerId}>
            <span>{player?<PlayerPortraitName player={player} team={school} position />:report.name}<small>{school?.name}</small></span>
            <b>{report.low}–{report.high}</b><small>{report.author} · {report.reviewedGames} {report.reviewedGames===1?'game':'games'}</small>
          </li>;
        })}</ul> : <p className="muted">No reports yet. Put college players on your watchlist and ask a scout for a report, and they will be listed here for draft night.</p>}
        {(!proFinished||collegeFinished)&&<div className="page-actions"><button className="secondary-action" onClick={openCollege}>Go to College Basketball</button></div>}
      </article>
    </div>}
    {state&&<>
      <article className={`panel draft-clock${onClock?' draft-clock-mine':''}`}>
        {next&&mark(next.teamId,64)}
        <div>
        <p><strong>{next?`Pick ${next.number} · Round ${next.round} · ${name(next.teamId)} on the clock`:'Draft complete'}</strong></p>
        <p className="muted">{state.selections.length} of {state.order.length} selections made. Drafted players join when next season starts, subject to roster space.</p>
        {onClock&&<>
          <label>Available draft player <select aria-label="Available draft player" value={choice} onChange={e=>setChoice(e.target.value)}>
            <option value="">Choose a player</option>
            {state.prospects.filter(p=>!picked.has(p.player.id)).map(p=><option key={p.player.id} value={p.player.id}>
              {p.player.name} · {p.player.position} · {schoolByPlayer.get(p.player.id)?.name ?? p.school}
            </option>)}
          </select></label>{' '}
          {chosen && <p className="draft-selected-player"><PlayerPortraitName player={chosen.player} team={schoolByPlayer.get(chosen.player.id)} position /></p>}
          <div className="page-actions">
            <button className="primary-action" disabled={busy||!choice||picked.has(choice)} onClick={()=>{onPick(choice);setChoice('');}}>Draft selected player</button>
            <button className="secondary-action" disabled={busy} onClick={onAuto}>Auto-pick remaining selections</button>
          </div>
        </>}
        </div>
      </article>
      <div className="draft-columns draft-night">
      <article className="panel">
        <h3>Draft class</h3>
        {state.entryRules && <p className="muted">College and overseas entry routes. The table uses played box scores; overseas ratings have no recorded college sample.</p>}
        <StatsTable label="Draft class" columns={['Prospect', 'Source', 'Entry', 'GP', 'PTS / REB / AST', 'Scout report']}>
          {state.prospects.filter(p=>!picked.has(p.player.id)||p.player.id===choice).slice(0,30).map(p=>{
            const report=reports.find(r=>r.playerId===p.player.id);
            const school = schoolByPlayer.get(p.player.id);
            return <tr key={p.player.id}><th scope="row"><PlayerPortraitName player={p.player} team={school} position /></th><td>{school?.name ?? p.school}</td>
              <td>{p.classYear ? collegeClassLabels[p.classYear-1] : 'International'}{p.declaredEarly?' · Early entry':p.entryPath?' · Automatic':''}</td><td>{p.appearances}</td>
              <td>{p.appearances?[p.points,p.rebounds,p.assists].map(n=>(n/p.appearances).toFixed(1)).join(' / '):'—'}</td>
              <td>{report?`${report.low}–${report.high} · ${report.author}`:'Not scouted'}</td></tr>;
          })}
        </StatsTable>
      </article>
      <article className="panel">
        <h3>Draft order and results</h3>
        <ol className="draft-order">{state.order.map(p=>{
          const selection=state.selections.find(s=>s.number===p.number);
          const prospect=selection&&state.prospects.find(x=>x.player.id===selection.playerId);
          return <li key={p.number} className={p.teamId===managedId?'user-team':undefined} aria-current={p.number===next?.number||undefined}>
            {mark(p.teamId)}<span>{name(p.teamId)}{p.teamId===managedId?' · Your pick':''}{prospect?`: ${prospect.player.name}, ${schoolByPlayer.get(prospect.player.id)?.name ?? prospect.school}`:''}</span></li>;
        })}</ol>
      </article>
      </div>
    </>}
    {managedRights.length>0&&<article className="panel">
      <h3>Unsigned draft rights</h3>
      <p>A roster spot is required to sign. Your club keeps the rights until the player signs or retires.</p>
      <ul>{managedRights.map(row=><li key={row.player.id}><PlayerPortraitName player={row.player} /> · Age {row.player.age} · Pick {row.number} · Season {row.season}{' '}
        <button className="secondary-action" disabled={busy||!canClaim} onClick={()=>onClaim(row.player.id)}>Sign {row.player.name}</button>
      </li>)}</ul>
    </article>}
    {latest&&<article className="panel">
      <h3>Last completed draft · Season {latest.season}</h3>
      <details><summary>View completed selections</summary><ol>{latest.selections.map(s=><li key={s.number}>{name(s.teamId)}: {s.name} · {s.school}</li>)}</ol></details>
    </article>}
  </section>;
}
