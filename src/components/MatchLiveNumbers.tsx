import { useMemo, useState } from 'react';
import { mergeLivePeriods, type LiveCoaching } from '../game/liveCoaching';
import type { MatchAtBreak, PlayerBoxScore } from '../game/simulateGame';

const two = (r:PlayerBoxScore) => ['rim','paint','mid'].reduce<[number,number]>(([m,a],zone)=>{
 const line=r.shooting?.zones[zone as 'rim'|'paint'|'mid'];return [m+(line?.[0]??0),a+(line?.[1]??0)];
},[0,0]);
const three = (r:PlayerBoxScore) => ['corner','above'].reduce<[number,number]>(([m,a],zone)=>{
 const line=r.shooting?.zones[zone as 'corner'|'above'];return [m+(line?.[0]??0),a+(line?.[1]??0)];
},[0,0]);
const pair = (v:[number,number]) => v.join('/');
export function MatchLiveNumbers({match,live,animating}:{match:MatchAtBreak;live:LiveCoaching;animating:boolean}) {
 const [side,setSide]=useState<'home'|'away'>(live.sides);
 const [group,setGroup]=useState<'basic'|'shooting'|'control'>('basic');
 const result=useMemo(()=>animating?undefined:mergeLivePeriods(match,live.periods),[animating,match,live.periods]);
 const rows=side==='home'?result?.homeBoxScore:result?.awayBoxScore;
 return <section className="match-live-numbers" aria-label="Live player box score">
  <h2>Player box score</h2>
  <div className="match-stat-options"><label>Team <select aria-label="Stats team" value={side} onChange={e=>setSide(e.target.value as typeof side)}><option value="home">{match.home.team.shortName}</option><option value="away">{match.away.team.shortName}</option></select></label>
  <label>Columns <select aria-label="Stats columns" value={group} onChange={e=>setGroup(e.target.value as typeof group)}><option value="basic">Basic</option><option value="shooting">Shooting</option><option value="control">Ball control</option></select></label></div>
  {animating?<p>Player totals update when the current minute is fully shown.</p>:!rows?.length?<p>No completed player statistics yet.</p>:<div className="match-live-numbers-table"><table><thead><tr><th>Player</th>{(group==='basic'?['MIN','PTS','REB','AST','PF']:group==='shooting'?['FG','2PT','3PT','FT']:['OREB','DREB','TO','Paint PTS']).map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
  {rows.map(r=>{const a=two(r),b=three(r);const covered=!!r.shooting&&2*a[0]+3*b[0]+r.shooting.ft[0]===r.points;const data=group==='basic'?[r.minutes,r.points,r.rebounds,r.assists,r.personalFouls??'—']:!r.shooting||!covered?Array(4).fill('—'):group==='shooting'?[pair([a[0]+b[0],a[1]+b[1]]),pair(a),pair(b),pair(r.shooting.ft)]:[r.shooting.oreb,r.rebounds>=r.shooting.oreb?r.rebounds-r.shooting.oreb:'—',r.shooting.turnovers,2*(r.shooting.zones.rim[0]+r.shooting.zones.paint[0])];
  return <tr key={r.playerId}><th scope="row">{r.playerName}</th>{data.map((v,i)=><td key={i}>{v}</td>)}</tr>})}
  </tbody></table><small>Made/attempted. — means not recorded.</small></div>}
 </section>
}
