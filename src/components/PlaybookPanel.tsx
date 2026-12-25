import { useState, useId } from 'react';
import { courtPlan, answers, looks, parts, type Part, type CourtPlan } from '../game/courtActions';
import { playNotes, playbookCall } from '../game/playbook';
import { shotSpots } from '../game/courtMotion';
import { zoneLabels, type ShotZone } from '../game/playerSkills';
import { setPlays, type SetPlay } from '../game/tactics';
import '../styles/playbook-panel.css';
import { PlayFrequency } from './PlayFrequency';
import { OffensiveRotation } from './OffensiveRotation';
import type { OffensiveRotation as MotionSystem } from '../game/tactics';

const symbols:Record<Part,string>={lead:'1',big:'5',wing:'2',corner:'3',link:'4'};
const colour={lead:'#fee2a0',big:'#f4b376',wing:'#a8d8ef',corner:'#b6e6bd',link:'#dae0ef'};
const targetSpots:Record<ShotZone,keyof typeof shotSpots>={rim:'rimCentre',paint:'paintCentre',mid:'midCentre',corner:'threeLeftCorner',above:'threeTop'};

function PlayDiagram({plan,option}:{plan:CourtPlan;option:number}){
 const marker=useId(), chosen=plan.options[option];
 const zone=(Object.entries(chosen.zones).sort((a,b)=>b[1]-a[1])[0]?.[0]??'rim') as ShotZone;
 const target=shotSpots[targetSpots[zone]];
 const full=Object.values(plan.starts).some(([x])=>x<500);
 const positions={...plan.starts};
 const segments=plan.moves.map(([who,,to,,via],i)=>{const from=positions[who],end=to==='shot'?target:to;positions[who]=end;return {who,from,end,via,key:'base'+i};});
 const passes=plan.passes.map(([from,time,to],i)=>({from:plan.starts[from],to:positions[to],key:'pass'+time+i}));
 const screens=plan.screens.map(([who,user],i)=>({at:positions[who],user:positions[user],key:'screen'+i}));
 const readPasses=(chosen.passes??[]).map(([from,time,to],i)=>({from:positions[from],to:positions[to],key:'answerpass'+time+i}));
 const reads=chosen.moves.map(([who,,to,,via],i)=>{const from=positions[who],end=to==='shot'?target:to;positions[who]=end;return {who,from,end,via,key:'read'+i};});
 return <svg className="playbook-diagram" viewBox={full?'0 0 1000 546':'500 0 500 546'} role="img" aria-label={plan.name+' schematic with player starting positions, movement routes and shot option'}>
  <defs><marker id={marker} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5Z" fill="#ffbc77"/></marker></defs>
  <rect x="10" y="12" width="980" height="522" rx="3" fill="#1e2a34" stroke="#a78d6e" strokeWidth="3"/>
  <path d="M500 12V534M990 181H812V365H990M10 181H188V365H10M990 53H888A224 224 0 0 0 888 493H990M10 53H112A224 224 0 0 1 112 493H10" fill="none" stroke="#a78d6e" strokeWidth="2"/>
  <circle cx="500" cy="273" r="60" stroke="#a78d6e" strokeWidth="2" fill="none"/>
  <circle cx="912" cy="273" r="9" stroke="#f7d295" strokeWidth="3" fill="none"/>
  {segments.map(s=><polyline key={s.key} points={[s.from,...(s.via?[s.via]:[]),s.end].map(v=>v.join(',')).join(' ')} fill="none" stroke={colour[s.who]} strokeWidth="5" opacity=".75"/>)}
  {passes.map(s=><path key={s.key} d={`M${s.from.join(' ')}L${s.to.join(' ')}`} stroke="#f7efdd" fill="none" strokeDasharray="10 7" strokeWidth="4" opacity=".8"/>)}
  {screens.map(s=><g key={s.key}><circle cx={s.at[0]} cy={s.at[1]} r="12" fill="#e9dfbf" opacity=".8"/><text x={s.at[0]} y={s.at[1]+5} fontSize="14" fontWeight="800" fill="#17222b" textAnchor="middle">S</text></g>)}
  {readPasses.map(s=><path key={s.key} d={`M${s.from.join(' ')}L${s.to.join(' ')}`} stroke="#ffbc77" fill="none" strokeDasharray="5 5" strokeWidth="4" opacity=".85" markerEnd={`url(#${marker})`}/>)}
  {reads.map(s=><polyline key={s.key} points={[s.from,...(s.via?[s.via]:[]),s.end].map(v=>v.join(',')).join(' ')} fill="none" stroke="#ffbc77" strokeWidth="5" strokeDasharray="9 5" markerEnd={`url(#${marker})`}/>)}
  {parts.map(part=><g key={part} transform={`translate(${plan.starts[part].join(' ')})`}><circle r="17" fill={colour[part]} stroke="#0b1116" strokeWidth="3"/><text y="6" fontSize="18" fontWeight="800" textAnchor="middle" fill="#111b20">{symbols[part]}</text></g>)}
  <circle cx={target[0]} cy={target[1]} r="20" fill="none" stroke="#ffbc77" strokeWidth="4"/>
 </svg>;
}

export function PlaybookPanel({play,onChoose,frequency,onFrequency,rotation,onRotation}:{play?:SetPlay;onChoose:(value:SetPlay|undefined)=>void;frequency?:number;onFrequency:(v:number|undefined)=>void;rotation?:MotionSystem;onRotation:(v:MotionSystem)=>void}){
 const [view,setView]=useState<'Overview'|'Diagram'|'Reads'|'Default rotation'>('Overview'), [option,setOption]=useState(0);
 const selected=play??'High Pick-and-Roll',note=playNotes[selected], plan=courtPlan(note.plan), i=Math.min(option,plan.options.length-1), chosen=plan.options[i];
 return <article className="panel detailed-playbook" aria-label="Basketball playbook">
  <div className="playbook-toolbar"><div className="playbook-heading"><label>Featured set play <select aria-label="Playbook set play" value={play??''} onChange={e=>{setOption(0);onChoose(playbookCall(e.target.value));}}>
   <option value="">No set play</option>{setPlays.map(p=><option key={p}>{p}</option>)}
  </select></label><span className="chip">{setPlays.length} calls</span></div>
  <nav aria-label="Playbook details" className="playbook-tabs">{(['Overview','Diagram','Reads','Default rotation'] as const).map(t=><button key={t} type="button" className={view===t?'option-button active':'option-button'} aria-pressed={view===t} onClick={()=>setView(t)}>{t}</button>)}</nav>
  </div>
  {view!=='Default rotation'&&view!=='Diagram'&&<h3>{selected}{!play&&' · example'}</h3>}
  {view==='Default rotation'&&<OffensiveRotation value={rotation} onChange={onRotation}/> }
  {view==='Overview'&&<div className="playbook-copy">
   <PlayFrequency value={frequency} disabled={!play} onChange={onFrequency}/>
   <p>{note.description}</p><p><strong>Personnel:</strong> {note.fit}</p><p><strong>When:</strong> {note.when}</p><p><strong>Risk:</strong> {note.risk}</p>
   <p className="muted">A preferred call increases the chance of running the set. The players still read the defence.</p>
   <a href={note.source.url} target="_blank" rel="noreferrer">Coaching reference: {note.source.name}</a>
  </div>}
  {view==='Diagram'&&<div className="playbook-visual"><PlayDiagram plan={plan} option={i}/><aside className="playbook-caption">
    <h3>{selected}{!play&&' · example'}</h3><p className="muted">1 lead · 5 big · 2 wing · 3 corner · 4 link. S = screen; solid routes, dashed passes. Original illustrative schematic.</p>
    <strong>{answers[chosen.id]}</strong>
    <nav className="playbook-choices" aria-label="Play alternatives"><button type="button" className="option-button" disabled={i===0} onClick={()=>setOption(i-1)}>Previous read</button><span>{i+1} / {plan.options.length}</span><button type="button" className="option-button" disabled={i===plan.options.length-1} onClick={()=>setOption(i+1)}>Next read</button></nav>
  </aside></div>}
  {view==='Reads'&&<div className="playbook-copy">
    <strong>{answers[chosen.id]} · {i+1}/{plan.options.length}</strong>
    <p><strong>Read:</strong> {chosen.beats.map(v=>looks[v]).join('; ')}.</p>
    <p><strong>Shot areas:</strong> {(Object.keys(chosen.zones) as ShotZone[]).map(z=>zoneLabels[z]).join(', ')}.</p>
    <p className="muted">A good decision creates an opportunity; player skill and defence determine whether it scores.</p>
  </div>}
  {view==='Reads'&&<nav className="playbook-choices" aria-label="Play alternatives"><button type="button" className="option-button" disabled={i===0} onClick={()=>setOption(i-1)}>Previous read</button><span>{i+1} / {plan.options.length}</span><button type="button" className="option-button" disabled={i===plan.options.length-1} onClick={()=>setOption(i+1)}>Next read</button></nav>}
 </article>;
}
