import { useMemo, useState } from 'react';
import { mergeLivePeriods, liveTime, type LiveCoaching } from '../game/liveCoaching';
import { revealedBoxScore } from '../game/liveBoxScore';
import type { CourtFrame } from '../game/courtTape';
import { courtRatingLoss, remainingMatchEnergy } from '../game/matchWorkload';
import type { MatchAtBreak, PlayerBoxScore } from '../game/simulateGame';
const pair=(v:[number,number])=>v.join('/')+(v[1]?` (${Math.round(v[0]/v[1]*100)}%)`:' (—)');
export function MatchLiveNumbers({match,live,animating,frames,visibleCount,score}:{match:MatchAtBreak;live:LiveCoaching;animating:boolean;frames:readonly CourtFrame[];visibleCount:number;score:{home:number;away:number}}) {
 const [side,setSide]=useState<'home'|'away'>(live.sides);
 const [group,setGroup]=useState<'basic'|'shooting'|'control'>('basic');
 const time=liveTime(live);
 const box=useMemo(()=>revealedBoxScore({home:match.home.team,away:match.away.team},frames,live.court,visibleCount,time.total-Number(animating),time.total,score),[match,frames,live.court,visibleCount,time.total,animating,score]);
 const fallback=useMemo(()=>!box&&!animating?mergeLivePeriods(match,live.periods):undefined,[box,animating,match,live.periods]);
 const strain=match.onCourtFatigue?(animating?live.lastMinute?.strainBefore?.[side]:live.strain?.[side]??(time.total===0?{}:undefined)):undefined;
 const energy=(id:string)=>{const p=match[side].team.roster.find(p=>p.id===id);return strain&&p?<span className="live-energy-meter"><meter min={0} max={100} value={remainingMatchEnergy(strain[id]??0)} aria-label={p.name+' match energy'} /> <small>{remainingMatchEnergy(strain[id]??0)}% · −{courtRatingLoss(p,strain[id]??0).toFixed(1)}</small></span>:'—';};
 const legacy=side==='home'?fallback?.homeBoxScore:fallback?.awayBoxScore;
 const columns=group==='basic'?['MIN','PTS','REB','AST','PF','Energy']:group==='shooting'?['FG','3P','FT']:['STL','BLK','TOV','+/-'];
 const oldValues=(r:PlayerBoxScore)=>group==='basic'?[r.minutes,r.points,r.rebounds,r.assists,r.personalFouls??'—',energy(r.playerId)]:group==='control'?['—','—',r.shooting?.turnovers??'—','—']:r.shooting?[pair(['rim','paint','mid','corner','above'].reduce<[number,number]>((a,z)=>{const v=r.shooting!.zones[z as keyof typeof r.shooting.zones];return [a[0]+v[0],a[1]+v[1]];},[0,0])),pair([r.shooting.zones.corner[0]+r.shooting.zones.above[0],r.shooting.zones.corner[1]+r.shooting.zones.above[1]]),pair(r.shooting.ft)]:['—','—','—'];
 return <section className="match-live-numbers" aria-label="Live player box score">
  <h2>Player box score</h2><p className="muted">{match.home.team.shortName} {score.home} – {score.away} {match.away.team.shortName} · revealed plays only</p>
  <div className="match-stat-options"><label>Team <select aria-label="Stats team" value={side} onChange={e=>setSide(e.target.value as typeof side)}><option value="home">{match.home.team.shortName}</option><option value="away">{match.away.team.shortName}</option></select></label>
  <label>Columns <select aria-label="Stats columns" value={group} onChange={e=>setGroup(e.target.value as typeof group)}><option value="basic">Basic</option><option value="shooting">Shooting</option><option value="control">Ball control</option></select></label></div>
  {!box&&!legacy?<p>Recorded player totals are unavailable during this minute.</p>:<div className="match-live-numbers-table"><table><thead><tr><th>Player</th>{columns.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
  {box?box[side].map(r=><tr key={r.id}><th scope="row">{r.name}</th>{(group==='basic'?[r.minutes,r.points,r.rebounds,r.assists,live.personalFouls?r.fouls:'—',energy(r.id)]:group==='shooting'?[pair(r.fg),pair(r.three),pair(r.ft)]:[r.steals,r.blocks,r.turnovers,r.plusMinus]).map((v,i)=><td key={i}>{v}</td>)}</tr>):legacy?.map(r=><tr key={r.playerId}><th scope="row">{r.playerName}</th>{oldValues(r).map((v,i)=><td key={i}>{v}</td>)}</tr>)}
  </tbody></table><small>{box?'Energy is remaining match-exertion capacity; rating loss follows engine state, updates at completed minutes. MIN credits completed whole minutes; shooting shows makes/attempts (%). +/- uses recorded scoring lineups.':'Legacy totals at completed minute only; — means not recorded.'}</small></div>}
 </section>
}
