import { getSortedRotationPlayers, normaliseRotation, regulationRotationMinutes, resolveGameRotation } from './rotation';
import type { RotationPlan, Team } from '../types/basketball';

/** Apply an explicit lineup arrangement; reserve entries stay at zero.
 *  Allocate ranked minutes only on the deliberate Auto minutes / reorder action. */
export function rankedMinutes(team:Team, plan:RotationPlan):RotationPlan {
  const entries=normaliseRotation(team,plan);
  const starters=entries.filter(e=>e.isStarter);
  const active=entries.filter(e=>!e.isStarter&&e.minutes>0).sort((a,b)=>a.benchOrder-b.benchOrder||a.playerId.localeCompare(b.playerId));
  const limit=regulationRotationMinutes(team), total=Math.min(team.roster.length,5)*limit;
  const ids=[...starters.map(e=>e.playerId),...active.map(e=>e.playerId)];
  const weights=[...starters.map(()=>32),...active.map((_,i)=>2*(active.length-i)+2)];
  // Integer largest-remainder allocation in rank order (stable ties).
  const sum=weights.reduce((a,b)=>a+b,0);
  const values=weights.map(w=>Math.min(limit,Math.floor(total*w/sum)));
  let remaining=total-values.reduce((a,b)=>a+b,0);
  while(remaining>0){
    let changed=false;
    for(let i=0;i<values.length&&remaining>0;i++)if(values[i]<limit){values[i]++;remaining--;changed=true}
    if(!changed)break;
  }
  return entries.map(e=>({...e,benchOrder:e.isStarter?0:active.findIndex(a=>a.playerId===e.playerId)>=0?active.findIndex(a=>a.playerId===e.playerId)+1:active.length+entries.filter(a=>!a.isStarter&&a.minutes===0).findIndex(a=>a.playerId===e.playerId)+1,minutes:ids.includes(e.playerId)?values[ids.indexOf(e.playerId)]:0}));
}
export function swapLineup(team:Team, plan:RotationPlan, first:string,second:string):RotationPlan {
  if(first===second)return plan;
  const a=plan.find(e=>e.playerId===first),b=plan.find(e=>e.playerId===second);
  if(!a||!b||a.isStarter&&b.isStarter)return plan;
  return rankedMinutes(team,plan.map(e=>e.playerId===first?{...b,playerId:first}:e.playerId===second?{...a,playerId:second}:e));
}
export function moveBench(team:Team,plan:RotationPlan,id:string,direction:-1|1):RotationPlan {
  const active=getSortedRotationPlayers(team,plan).filter(p=>plan.some(e=>e.playerId===p.id&&!e.isStarter&&e.minutes>0));
  const i=active.findIndex(p=>p.id===id), target=active[i+direction];
  return i<0||!target?plan:swapLineup(team,plan,id,target.id);
}
export function setReserve(team:Team,plan:RotationPlan,id:string,reserve:boolean):RotationPlan {
  if(!plan.some(e=>e.playerId===id&&!e.isStarter))return plan;
  const largest=Math.max(0,...plan.map(e=>e.benchOrder));
  return rankedMinutes(team,plan.map(e=>e.playerId===id?{...e,minutes:reserve?0:1,benchOrder:largest+1}:e));
}
export function verifyRankedTotal(team:Team,plan:RotationPlan) {
  return resolveGameRotation(team,plan).reduce((sum,e)=>sum+e.minutes,0);
}
