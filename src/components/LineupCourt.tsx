import { useState } from 'react';
import type { Player, RotationPlan, Team } from '../types/basketball';
import { getRotationEntry, getSortedRotationPlayers, getTotalRotationMinutes, regulationRotationMinutes } from '../game/rotation';
import { moveBench, rankedMinutes, setReserve, swapLineup } from '../game/rankedRotation';
import './lineup-court.css';
export function LineupCourt({team,rotation,onChange}:{team:Team;rotation:RotationPlan;onChange:(plan:RotationPlan)=>void}){
  const [picked,setPicked]=useState('');
  const rows=getSortedRotationPlayers(team,rotation);
  const starters=rows.filter(p=>getRotationEntry(rotation,p.id)?.isStarter);
  const bench=rows.filter(p=>{const r=getRotationEntry(rotation,p.id);return !r?.isStarter&&(r?.minutes??0)>0});
  const reserve=rows.filter(p=>{const r=getRotationEntry(rotation,p.id);return !r?.isStarter&&r?.minutes===0});
  const getMinutes=(p:Player)=>getRotationEntry(rotation,p.id)?.minutes??0;
  function select(id:string){
    if(!picked){setPicked(id);return}
    if(picked!==id)onChange(swapLineup(team,rotation,picked,id));
    setPicked('');
  }
  const button=(p:Player,label:string)=><button type="button" aria-pressed={picked===p.id} aria-label={label+' '+p.name} onClick={()=>select(p.id)}><b>{p.name}</b><small>{p.position} · {getMinutes(p)} min{p.injury?.gamesRemaining?' · injured':''}</small></button>;
  return <section className="lineup-board panel" aria-label="Starting lineup and bench">
    <div className="lineup-board-heading"><h3>Minutes and starters</h3><span>{getTotalRotationMinutes(rotation)}/{5*regulationRotationMinutes(team)} min</span><button type="button" onClick={()=>onChange(rankedMinutes(team,rotation))}>Auto minutes</button></div>
    <p className="lineup-hint">{picked?'Choose another player to swap their starting/bench slot.':'Select two players to swap. Use the arrows to rank the bench.'}</p>
    <div className="lineup-board-grid">
      <div className="lineup-full-court" aria-label="Full basketball court">
        <svg viewBox="0 0 500 280" aria-hidden="true" preserveAspectRatio="none"><rect x="3" y="3" width="494" height="274" fill="#7e5a36" stroke="#eddfbd" strokeWidth="3"/><path d="M250 3V277 M3 90H100V190H3 M497 90H400V190H497" stroke="#eddfbd" fill="none" strokeWidth="2"/><circle cx="250" cy="140" r="37" fill="none" stroke="#eddfbd" strokeWidth="2"/><path d="M3 40 Q175 140 3 240 M497 40 Q325 140 497 240" fill="none" stroke="#eddfbd" strokeWidth="2"/><path d="M12 122V158 M488 122V158" stroke="#fff2d4" strokeWidth="4"/><circle cx="20" cy="140" r="7" stroke="#fff2d4" fill="none"/><circle cx="480" cy="140" r="7" stroke="#fff2d4" fill="none"/></svg>
        <div className="lineup-court-players">{starters.map((p,i)=><div key={p.id} data-slot={i}>{button(p,'Starter')}</div>)}</div>
      </div>
      <div className="lineup-bench"><h4>Bench · {bench.length}</h4>{bench.map((p,i)=><div className="lineup-bench-row" key={p.id}><span>#{i+6}</span>{button(p,'Bench')}<button aria-label={'Move '+p.name+' up'} disabled={i===0} onClick={()=>onChange(moveBench(team,rotation,p.id,-1))}>↑</button><button aria-label={'Move '+p.name+' down'} disabled={i===bench.length-1} onClick={()=>onChange(moveBench(team,rotation,p.id,1))}>↓</button><button aria-label={'Reserve '+p.name} onClick={()=>onChange(setReserve(team,rotation,p.id,true))}>−</button></div>)}</div>
    </div>
    <div className="lineup-reserves"><h4>Reserves · {reserve.length}</h4>{reserve.map(p=><div key={p.id}>{button(p,'Reserve')}<button aria-label={'Activate '+p.name} onClick={()=>onChange(setReserve(team,rotation,p.id,false))}>+</button></div>)}</div>
  </section>;
}
