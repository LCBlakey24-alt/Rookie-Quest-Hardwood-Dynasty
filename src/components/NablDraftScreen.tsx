import { PlayerPortraitName } from './PlayerPortrait';
import { CompetitionHeading } from './LeagueIdentity';
import { StatsTable } from './StatsTable';
import type { NablLotteryWeights } from '../game/nablCouncil';
import { useMemo, useState } from 'react';
import { collegeClassLabels, type CollegeTeam } from '../data/collegeTeams';
import type { NABLDraftState } from '../game/nablDraft';
import { unsignedPlayerForSeason, type DraftArchive, type RookieRights } from '../game/nablDraftRoster';
import type { CollegeReport } from '../game/collegeCompetition';

type Props = {
  programs:readonly CollegeTeam[]; season:number; lotteryWeights?:NablLotteryWeights; proFinished:boolean; collegeFinished:boolean; state?:NABLDraftState; managedId:string;
  clubNames:ReadonlyMap<string,string>; reports:readonly CollegeReport[]; archive:readonly DraftArchive[];
  rights:readonly RookieRights[]; canClaim:boolean; onClaim:(playerId:string)=>void;
  busy:boolean; notice?:string|null; onStart:()=>void; onPick:(playerId:string)=>void; onAuto:()=>void; openCollege:()=>void;
};
export function NablDraftScreen({programs,season,lotteryWeights,proFinished,collegeFinished,state,managedId,clubNames,reports,archive,rights,canClaim,onClaim,
  busy,notice,onStart,onPick,onAuto,openCollege}:Props) {
  const [choice,setChoice]=useState('');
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
  return <section className="league-screen">
    <CompetitionHeading league="NABL" eyebrow={proFinished ? 'NABL · Offseason' : 'NABL · Draft preview'} title="Draft Room" status={`Season ${season}`} />
    <details className="panel"><summary>Lottery rules</summary><p role="status" aria-label="Active lottery weights">{lotteryMode}</p></details>
    {notice&&<p role="status">{notice}</p>}
    {!state&&<article className="panel">
      <h3>Lottery and draft</h3>
      <p>{!proFinished?'The draft opens after the NABL Finals.'
        :!collegeFinished?'Finish the current college championship to lock the prospect class.'
        :'The college and overseas entry list is ready. Run the lottery to set the two-round order.'}</p>
      {proFinished&&!collegeFinished&&<button className="secondary-action" onClick={openCollege}>Open College Basketball</button>}
      <button className="primary-action" disabled={busy||!proFinished||!collegeFinished} onClick={onStart}>Run lottery and open draft</button>
    </article>}
    {state&&<>
      <article className="panel nabl-rules">
        <p><strong>{next?`Pick ${next.number} · Round ${next.round} · ${name(next.teamId)} on the clock`:'Draft complete'}</strong></p>
        <p>{state.selections.length} of {state.order.length} selections made. Drafted players join when next season starts, subject to roster space.</p>
        {onClock&&<>
          <label>Available draft player <select aria-label="Available draft player" value={choice} onChange={e=>setChoice(e.target.value)}>
            <option value="">Choose a player</option>
            {state.prospects.filter(p=>!picked.has(p.player.id)).map(p=><option key={p.player.id} value={p.player.id}>
              {p.player.name} · {p.player.position} · {schoolByPlayer.get(p.player.id)?.name ?? p.school}
            </option>)}
          </select></label>{' '}
          {chosen && <p className="draft-selected-player"><PlayerPortraitName player={chosen.player} team={schoolByPlayer.get(chosen.player.id)} position /></p>}
          <button className="primary-action" disabled={busy||!choice||picked.has(choice)} onClick={()=>{onPick(choice);setChoice('');}}>Draft selected player</button>{' '}
          <button className="secondary-action" disabled={busy} onClick={onAuto}>Auto-pick remaining selections</button>
        </>}
      </article>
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
        <ol>{state.order.map(p=>{
          const selection=state.selections.find(s=>s.number===p.number);
          const prospect=selection&&state.prospects.find(x=>x.player.id===selection.playerId);
          return <li key={p.number}>{name(p.teamId)}{p.teamId===managedId?' · Your pick':''}{prospect?`: ${prospect.player.name}, ${schoolByPlayer.get(prospect.player.id)?.name ?? prospect.school}`:''}</li>;
        })}</ol>
      </article>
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
