import { useEffect, useState } from 'react';
import type { Team, RotationPlan } from '../types/basketball';
import { createTimeline, validTimeline, timelineCounts, swapTimeline, rotationFromTimeline, type RotationTimeline } from '../game/rotationTimeline';
import { regulationRotationMinutes } from '../game/rotation';
import { workloadLimit,workloadRotation } from '../game/fixtureWorkload';
import '../styles/rotation-planner.css';
export function RotationPlanner({team,plan,fixture,timeline,onSave,onClear}:{team:Team;plan:RotationPlan;fixture:RotationPlan;timeline?:RotationTimeline;onSave:(t:RotationTimeline,p:RotationPlan)=>void;onClear:()=>void}){
 const length=regulationRotationMinutes(team),period=length/4,ids=fixture.map(r=>r.playerId);
 const [quarter,setQuarter]=useState(0),[page,setPage]=useState(0),[minute,setMinute]=useState(0),[duration,setDuration]=useState(1),[out,setOut]=useState(''),[incoming,setIncoming]=useState(''),[notice,setNotice]=useState('');
 const [view,setView]=useState<'Chart'|'Edit stint'>('Chart');
 const [rowCapacity,setRowCapacity]=useState(()=>typeof window!=='undefined'&&window.innerHeight<500?3:5);
 useEffect(()=>{const resize=()=>setRowCapacity(window.innerHeight<500?3:5);window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
 const eligible=ids.filter(id=>{const p=team.roster.find(p=>p.id===id);return p&&workloadLimit(p,{})>0});
 const current=validTimeline(timeline,ids,length)?timeline:undefined;
 const generated=()=>createTimeline(workloadRotation(team,fixture,{},length),length);
 const counts=current?timelineCounts(current):new Map<string,number>();
 const rows=team.roster.filter(p=>ids.includes(p.id)).sort((a,b)=>(counts.get(b.id)??0)-(counts.get(a.id)??0)||a.name.localeCompare(b.name));
 const maxPage=Math.max(0,Math.ceil(rows.length/rowCapacity)-1),activePage=Math.min(page,maxPage);
 const start=quarter*period,first=Math.min(start+minute,length-1);
 const cappedDuration=Math.max(1,Math.min(duration,length-first));
 const candidates=eligible.filter(id=>current?.minutes.slice(first,first+cappedDuration).every(five=>!five.includes(id)));
 const active=current?current.minutes.slice(first,first+cappedDuration).reduce((keep,five)=>keep.filter(id=>five.includes(id)),[...current.minutes[first]]):[];
 const name=(id:string)=>team.roster.find(p=>p.id===id)?.name??id;
 const apply=()=>{
  if(!current)return;const next=swapTimeline(current,out,incoming,first,first+cappedDuration,eligible);
  if(!next){setNotice('Choose a valid outgoing and incoming player for the entire stint.');return}
  const totals=timelineCounts(next);
  if([...totals].some(([id,n])=>n>Math.min(length,workloadLimit(team.roster.find(p=>p.id===id)!,{})))){setNotice('That stint would exceed a medical workload cap.');return}
  onSave(next,rotationFromTimeline(plan,next));setNotice('Rotation updated. Five on court every minute.');setOut('');setIncoming('');
 };
 return <article className="panel rotation-planner" aria-label="Detailed minute rotation">
  <div className="rotation-plan-top"><div><h3>Rotation timeline</h3><small>{current?length+' minutes · '+length*5+' player-minutes':'Generate a starting timeline from your current planned minutes.'}</small></div>
   <div className="option-row"><button className="option-button" type="button" onClick={()=>{const next=generated();if(next){onSave(next,rotationFromTimeline(plan,next));setNotice('Timeline generated.');setView('Chart')}else setNotice('Not enough medically eligible minutes for a valid lineup.');}}>Generate from minutes</button>{current&&<button type="button" className="option-button" onClick={onClear}>Use automatic rotation</button>}</div>
  </div>
  {current&&<>
   <div className="rotation-plan-toolbar">
   <nav className="option-row" aria-label="Rotation views">{(['Chart','Edit stint'] as const).map(v=><button key={v} type="button" className="option-button" aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}</nav>
   <nav className="option-row" aria-label="Rotation quarter">{[0,1,2,3].map(q=><button type="button" className="option-button" key={q} aria-pressed={q===quarter} onClick={()=>{setQuarter(q);setMinute(0);setDuration(1);setOut('');setIncoming('')}}>Q{q+1}</button>)}</nav>
   {view==='Chart'&&<nav className="option-row" aria-label="Timeline player pages"><button type="button" className="option-button" disabled={activePage===0} onClick={()=>setPage(activePage-1)}>Previous</button><small>{activePage+1}/{maxPage+1}</small><button type="button" className="option-button" disabled={activePage>=maxPage} onClick={()=>setPage(activePage+1)}>Next</button></nav>}
   </div>
   {view==='Chart'&&<div className="rotation-timeline-grid" style={{gridTemplateColumns:`minmax(6rem,1.5fr) repeat(${period},minmax(0,1fr)) 2.5rem`}} aria-label="Planned on-court minutes">
    <span>Player</span>{Array.from({length:period},(_,i)=><button type="button" key={i} className="rotation-minute-label" aria-label={'Select minute '+(start+i)} aria-pressed={i===minute} onClick={()=>{setMinute(i);setOut('');setIncoming('')}}>{i+1}</button>)}<span>Total</span>
    {rows.slice(activePage*rowCapacity,activePage*rowCapacity+rowCapacity).map(p=><div key={p.id} className="rotation-timeline-row"><span title={p.name}>{p.name}</span>{Array.from({length:period},(_,i)=><span key={i} title={p.name+' · minute '+(start+i+1)+(current.minutes[start+i].includes(p.id)?' on court':' off court')} className={current.minutes[start+i].includes(p.id)?'rotation-on':'rotation-off'}/>)}
      <b>{counts.get(p.id)??0}</b></div>)}
    <span>On court</span>{Array.from({length:period},(_,i)=><b key={i}>{current.minutes[start+i].length}</b>)}<span/>
   </div>}

   {view==='Edit stint'&&<div className="rotation-edit">
    <label>Start (Q{quarter+1})<select aria-label="Stint start minute" value={minute} onChange={e=>{setMinute(Number(e.target.value));setDuration(1);setOut('');setIncoming('')}}>{Array.from({length:period},(_,i)=><option key={i} value={i}>{i}:00</option>)}</select></label>
    <label>Minutes<input aria-label="Stint length" type="number" min={1} max={length-first} value={cappedDuration} onChange={e=>{setDuration(Math.max(1,Math.min(length-first,Math.round(Number(e.target.value)||1))));setOut('');setIncoming('')}}/></label>
    <label>Sub out<select aria-label="Scheduled outgoing player" value={out} onChange={e=>setOut(e.target.value)}><option value="">Choose</option>{active.map(id=><option key={id} value={id}>{name(id)}</option>)}</select></label>
    <label>Sub in<select aria-label="Scheduled incoming player" value={incoming} onChange={e=>setIncoming(e.target.value)}><option value="">Choose</option>{candidates.map(id=><option key={id} value={id}>{name(id)}</option>)}</select></label>
    <button type="button" className="primary-action" disabled={!out||!incoming} onClick={apply}>Apply stint</button>
   </div>}
  </>}
  {notice&&<small role="status">{notice}</small>}
  <small className="muted">Planned substitutions at minute boundaries. Injuries, foul-outs, medical caps, overtime and live coaching override the plan. Exact-second substitutions need a finer match clock.</small>
 </article>;
}