import { useEffect,useState } from 'react';
import type { Player, RotationPlan, Team } from '../types/basketball';
import { getRotationEntry, getSortedRotationPlayers, getTotalRotationMinutes, regulationRotationMinutes } from '../game/rotation';
import { moveBench, rankedMinutes, setReserve, swapLineup } from '../game/rankedRotation';
import { LineupCourtGraphic } from './LineupCourtGraphic';
import { lineupGeometry } from '../game/lineupGeometry';
import './lineup-court.css';
export function LineupCourt({team,rotation,onChange}:{team:Team;rotation:RotationPlan;onChange:(plan:RotationPlan)=>void}){
  const [picked,setPicked]=useState('');
  const [benchPage,setBenchPage]=useState(0),[reservePage,setReservePage]=useState(0);
  const [capacity,setCapacity]=useState(()=>typeof window!=='undefined'&&window.innerHeight<500?2:5);
  useEffect(()=>{const resize=()=>setCapacity(window.innerHeight<500?2:5);window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
  const short=capacity===2;
  const [side,setSide]=useState<'Bench'|'Reserves'>('Bench');
  const rows=getSortedRotationPlayers(team,rotation);
  const starters=rows.filter(p=>getRotationEntry(rotation,p.id)?.isStarter);
  const bench=rows.filter(p=>{const r=getRotationEntry(rotation,p.id);return !r?.isStarter&&(r?.minutes??0)>0});
  const reserve=rows.filter(p=>{const r=getRotationEntry(rotation,p.id);return !r?.isStarter&&r?.minutes===0});
  const bPage=Math.min(benchPage,Math.max(0,Math.ceil(bench.length/capacity)-1)),rPage=Math.min(reservePage,Math.max(0,Math.ceil(reserve.length/capacity)-1));
  const positions=['PG','SG','SF','PF','C'] as const;
  const chosen=new Set<string>(),slots=positions.map(pos=>{const player=starters.find(p=>p.position===pos&&!chosen.has(p.id));if(player)chosen.add(player.id);return player;});
  for(let i=0;i<slots.length;i++)if(!slots[i]){const player=starters.find(p=>!chosen.has(p.id));if(player){slots[i]=player;chosen.add(player.id);}}
  const g=lineupGeometry(team.id);
  const getMinutes=(p:Player)=>getRotationEntry(rotation,p.id)?.minutes??0;
  function select(id:string){
    if(!picked){setPicked(id);return}
    if(picked!==id)onChange(swapLineup(team,rotation,picked,id));
    setPicked('');
  }
  const button=(p:Player,label:string)=><button type="button" aria-pressed={picked===p.id} aria-label={label+' '+p.name} onClick={()=>select(p.id)}><b>{p.name}</b><small>{p.position} · {getMinutes(p)} min{p.injury?.gamesRemaining?' · injured':''}</small></button>;
  const benchSection=<div className="lineup-bench"><h4>Bench · {bench.length}</h4>{bench.slice(bPage*capacity,bPage*capacity+capacity).map((p,n)=>{const i=bPage*capacity+n;return <div className="lineup-bench-row" key={p.id}><span>#{i+6}</span>{button(p,'Bench')}<button aria-label={'Move '+p.name+' up'} disabled={i===0} onClick={()=>onChange(moveBench(team,rotation,p.id,-1))}>↑</button><button aria-label={'Move '+p.name+' down'} disabled={i===bench.length-1} onClick={()=>onChange(moveBench(team,rotation,p.id,1))}>↓</button><button aria-label={'Reserve '+p.name} onClick={()=>onChange(setReserve(team,rotation,p.id,true))}>−</button></div>})}{bench.length>capacity&&<nav className="lineup-pages" aria-label="Bench pages"><button type="button" disabled={!bPage} onClick={()=>setBenchPage(bPage-1)}>Prev</button><small>{bPage+1}/{Math.ceil(bench.length/capacity)}</small><button type="button" disabled={(bPage+1)*capacity>=bench.length} onClick={()=>setBenchPage(bPage+1)}>Next</button></nav>}</div>;
  const reservesSection=<div className="lineup-reserves"><h4>Reserves · {reserve.length}</h4>{reserve.slice(rPage*capacity,rPage*capacity+capacity).map(p=><div key={p.id}>{button(p,'Reserve')}<button aria-label={'Activate '+p.name} onClick={()=>onChange(setReserve(team,rotation,p.id,false))}>+</button></div>)}{reserve.length>capacity&&<nav className="lineup-pages" aria-label="Reserve pages"><button type="button" disabled={!rPage} onClick={()=>setReservePage(rPage-1)}>Prev</button><small>{rPage+1}/{Math.ceil(reserve.length/capacity)}</small><button type="button" disabled={(rPage+1)*capacity>=reserve.length} onClick={()=>setReservePage(rPage+1)}>Next</button></nav>}</div>;
  return <section className="lineup-board panel" aria-label="Starting lineup and bench">
    <div className="lineup-board-heading"><h3>Minutes and starters</h3><span>{getTotalRotationMinutes(rotation)}/{5*regulationRotationMinutes(team)} min</span><button type="button" onClick={()=>onChange(rankedMinutes(team,rotation))}>Auto minutes</button></div>
    <p className="lineup-hint">{picked?'Choose another player to swap their starting/bench slot.':'Select two players to swap. Use the arrows to rank the bench.'}</p>
    <div className="lineup-board-grid">
      <div className="lineup-full-court" aria-label="Full basketball court" style={{aspectRatio:(g.width+1.3)/(g.height+1.3)}}>
        <LineupCourtGraphic team={team}/>
        <div className="lineup-court-players">{slots.map((p,i)=>p&&<div key={p.id} data-slot={i}><button type="button" aria-pressed={picked===p.id} aria-label={'Starter '+p.name} title={p.name+' · '+p.position} onClick={()=>select(p.id)}><small className="lineup-slot-position">{positions[i]} · {getMinutes(p)}m{p.injury?.gamesRemaining?' !':''}</small><b>{p.name.split(' ').at(-1)}</b></button></div>)}</div>
      </div>
      {short?<div className="lineup-side"><nav className="lineup-side-tabs" aria-label="Lineup player groups">{(['Bench','Reserves'] as const).map(group=><button key={group} type="button" aria-pressed={side===group} onClick={()=>setSide(group)}>{group}</button>)}</nav>{side==='Bench'?benchSection:reservesSection}</div>:benchSection}
    </div>
    {!short&&reservesSection}
  </section>;
}
