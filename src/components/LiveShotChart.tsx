import { useMemo, useState } from 'react';
import type { CourtFrame } from '../game/courtTape';
import { shotFilm, type RecordedShot } from '../game/shotFilm';
import type { Team } from '../types/basketball';
import { CourtDiagram, courtPositions } from './CourtDiagram';
import { clubStrip } from '../game/clubVisuals';

export function LiveShotChart({frames,home,away,onCourt}:{frames:readonly CourtFrame[];home:Team;away:Team;onCourt:()=>void}) {
 const [side,setSide]=useState<'both'|'home'|'away'>('both');
 const [shooter,setShooter]=useState('');
 const [period,setPeriod]=useState('all');
 // Callers give only shots whose actions have already been revealed.
 const shots=useMemo(()=>[...shotFilm(frames,'home'),...shotFilm(frames,'away')].sort((a,b)=>a.position-b.position),[frames]);
 const sides=side==='both'?['home','away'] as const:[side];
 const player=(s:RecordedShot)=>({home,away}[s.side].roster.find(p=>p.id===s.playerId)?.name??'Player');
 const names=[...new Map(shots.filter(s=>side==='both'||s.side===side).map(s=>[s.playerId,player(s)])).entries()];
 const filtered=shots.filter(s=>(side==='both'||s.side===side)&&(!shooter||s.playerId===shooter)&&(period==='all'||frames[s.position].period===Number(period)));
 const initials=(name:string)=>name.split(' ').filter(Boolean).map(part=>part[0]).slice(0,2).join('').toUpperCase();
 function chart(end:'home'|'away'){
  const team={home,away}[end], colour=clubStrip(team,end).body;
  const rows=filtered.filter(s=>s.side===end), located=rows.filter(s=>s.spot&&courtPositions[s.spot]);
  const groups=new Map<string,RecordedShot[]>();
  for(const shot of located){const key=shot.spot!;groups.set(key,[...(groups.get(key)??[]),shot]);}
  return <section className="live-shot-map" key={end} aria-label={team.name+' shot locations'}>
    <h3>{team.shortName} · {rows.filter(s=>s.made).length}/{rows.length} FG <small>{located.length} located</small></h3>
    <CourtDiagram>{[...groups].map(([spot,entries])=>{
      const [x,y]=courtPositions[spot as keyof typeof courtPositions], columns=Math.min(4,entries.length);
      return <g key={spot}>{entries.map((s,i)=>{
        const cx=x+(i%columns-(columns-1)/2)*19,cy=y+(Math.floor(i/columns)-(Math.ceil(entries.length/columns)-1)/2)*18;
        return <g key={s.position} data-shot-index={s.position} transform={`translate(${cx},${cy})`}>
          <title>{player(s)} · {s.made?'Made':'Missed'} · {spot}</title>
          <circle r="9" fill={colour} stroke="#ffffff" strokeWidth="1.5"/>
          <text x="0" y="3" textAnchor="middle" fontSize="10" fontWeight="900" fill="#fff" stroke="#101925" strokeWidth=".8" paintOrder="stroke">{s.made?'O':'X'}</text>
          <text x="0" y="14" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#fff" stroke="#101925" strokeWidth="1.4" paintOrder="stroke">{initials(player(s))}</text>
        </g>
      })}</g>
    })}</CourtDiagram>
    {rows.length>located.length&&<small>{rows.length-located.length} attempts have no recorded location.</small>}
  </section>
 }
 return <section className="live-shot-chart" aria-label="Live shot chart">
  <div className="live-shot-chart-controls"><button type="button" onClick={onCourt}>Return to court</button><strong>O made · X missed</strong>
    <label>Team <select value={side} onChange={e=>{setSide(e.target.value as typeof side);setShooter('')}}><option value="both">Both teams</option><option value="home">{home.shortName}</option><option value="away">{away.shortName}</option></select></label>
    <label>Player <select value={shooter} onChange={e=>setShooter(e.target.value)}><option value="">All players</option>{names.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <label>Period <select value={period} onChange={e=>setPeriod(e.target.value)}><option value="all">All periods</option>{[...new Set(frames.map(f=>f.period))].map(i=><option key={i} value={i}>Period {i+1}</option>)}</select></label>
  </div>
  <small>Revealed field goals only; schematic locations. Select a team or player to focus the chart.</small>
  {!filtered.length&&<p>No field-goal attempts shown yet.</p>}
  <div className="live-shot-maps">{sides.map(chart)}</div>
  <details className="live-shot-list"><summary>Shot-by-shot list ({filtered.length})</summary>
    <ol>{[...filtered].reverse().map(s=><li key={s.side+s.position}>{player(s)} ({({home,away}[s.side]).shortName}) · {s.made?'O made':'X missed'} · {s.spot??'Location not recorded'}</li>)}</ol>
  </details>
 </section>
}
