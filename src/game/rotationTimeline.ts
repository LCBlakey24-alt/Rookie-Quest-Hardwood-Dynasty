import type { RotationPlan, Team } from '../types/basketball';
import { normaliseRotation, getTotalRotationMinutes, regulationRotationMinutes } from './rotation';
import { workloadLimit } from './fixtureWorkload';
export type RotationTimeline={version:1; minutes:string[][]};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
/** Preserve the requested minute count, distribute the remaining budget among other active players. */
export function balanceManualMinutes(team:Team,plan:RotationPlan,playerId:string,requested:number):RotationPlan{
 const limit=regulationRotationMinutes(team),rows=normaliseRotation(team,plan),target=Math.min(5,rows.length)*limit;
 if(!Number.isFinite(requested)||!rows.some(r=>r.playerId===playerId))return rows;
 const selected=rows.find(r=>r.playerId===playerId)!;
 const playable=new Set(team.roster.filter(p=>workloadLimit(p,{})>0).map(p=>p.id));
 if(!playable.has(playerId))return rows;
 const other=rows.filter(r=>r.playerId!==playerId&&playable.has(r.playerId));
 const available=other.filter(r=>r.isStarter||r.minutes>0);
 if(available.length*limit+limit<target)for(const row of other)if(!available.includes(row))available.push(row);
 const max=(id:string)=>Math.min(limit,workloadLimit(team.roster.find(p=>p.id===id)!,{}));
 const caps=available.reduce((a,r)=>a+max(r.playerId),0);
 const minutes=clamp(Math.round(requested),Math.max(0,target-caps),max(playerId));
 if(minutes>max(playerId)||caps+minutes<target)return rows;
 const budget=target-minutes;
 const weights=available.map(r=>Math.max(1,r.minutes));
 const alloc=available.map((r,i)=>Math.min(max(r.playerId),Math.floor(budget*weights[i]/weights.reduce((a,b)=>a+b,0))));
 let missing=budget-alloc.reduce((a,b)=>a+b,0);
 while(missing>0){
  const choices=available.map((r,i)=>({r,i,delta:budget*weights[i]/weights.reduce((a,b)=>a+b,0)-alloc[i]})).filter(({r,i})=>alloc[i]<max(r.playerId)).sort((a,b)=>b.delta-a.delta||a.r.benchOrder-b.r.benchOrder||a.r.playerId.localeCompare(b.r.playerId));
  if(!choices.length)return rows;alloc[choices[0].i]++;missing--;
 }
 const result=rows.map(r=>({...r,minutes:r===selected?minutes:available.includes(r)?alloc[available.indexOf(r)]:0}));
 const starters=new Set(result.filter(r=>r.isStarter&&r.minutes>0).map(r=>r.playerId));
 for(const r of [...result].sort((a,b)=>b.minutes-a.minutes))if(starters.size<5&&r.minutes>0)starters.add(r.playerId);
 return result.map(r=>({...r,isStarter:starters.has(r.playerId),benchOrder:starters.has(r.playerId)?0:r.benchOrder||1}));
}
/** Staff recommendations: accurate staff weigh actual skill and recovery more; poorer staff lean on current squad role. */
export function advisedRotation(team:Team,plan:RotationPlan,knowledge:number):RotationPlan{
 const limit=regulationRotationMinutes(team),rows=normaliseRotation(team,plan);
 const quality=clamp(knowledge,0,99)/99;
 const active=rows.filter(r=>r.minutes>0&&workloadLimit(team.roster.find(p=>p.id===r.playerId)!,{})>0);
 const pool=active.length>=5?active:rows.filter(r=>workloadLimit(team.roster.find(p=>p.id===r.playerId)!,{})>0);
 const weights=pool.map(r=>{const p=team.roster.find(p=>p.id===r.playerId)!;return Math.max(2, (r.isStarter?29:12)*(1-quality*.35)+(p.overall-45)*quality*.45+(p.form-65)*quality*.12-(p.fatigue??0)*quality*.19);});
 const total=5*limit;
 const caps=pool.map(r=>Math.min(limit,workloadLimit(team.roster.find(p=>p.id===r.playerId)!,{})));
 if(caps.reduce((a,b)=>a+b,0)<total)return rows;
 const sum=weights.reduce((a,b)=>a+b,0);
 const alloc=weights.map((w,i)=>Math.min(caps[i],Math.floor(total*w/sum)));
 let left=total-alloc.reduce((a,b)=>a+b,0);
 while(left>0){const options=pool.map((r,i)=>({i,delta:total*weights[i]/sum-alloc[i]})).filter(({i})=>alloc[i]<caps[i]).sort((a,b)=>b.delta-a.delta||a.i-b.i);if(!options.length)return rows;alloc[options[0].i]++;left--;}
 return rows.map(r=>({...r,minutes:pool.includes(r)?alloc[pool.indexOf(r)]:0}));
}
export function validTimeline(value:unknown,eligible:readonly string[],length:number):value is RotationTimeline{
 const t=value as RotationTimeline|undefined,ids=new Set(eligible);
 return !!t&&t.version===1&&Array.isArray(t.minutes)&&t.minutes.length===length&&t.minutes.every(five=>Array.isArray(five)&&five.length===5&&new Set(five).size===5&&five.every(id=>typeof id==='string'&&ids.has(id)));
}
export function timelineCounts(t:RotationTimeline){const totals=new Map<string,number>();for(const five of t.minutes)for(const id of five)totals.set(id,(totals.get(id)??0)+1);return totals;}
/** Deterministic schedule from exact feasible target minutes. Required players whose remaining minutes
 * equal the remaining clock always play; other choices follow cumulative deficits. */
export function createTimeline(plan:RotationPlan,length:number):RotationTimeline|undefined{
 if(plan.some(r=>!Number.isInteger(r.minutes)||r.minutes<0||r.minutes>length)||getTotalRotationMinutes(plan)!==length*5)return;
 const minutes:string[][]=[],left=new Map(plan.map(r=>[r.playerId,r.minutes]));
 if(left.size!==plan.length)return;
 for(let m=0;m<length;m++){
  const options=plan.filter(r=>(left.get(r.playerId)??0)>0).sort((a,b)=>{
   const av=left.get(a.playerId)!,bv=left.get(b.playerId)!;
   const mandatory=Number(bv===length-m)-Number(av===length-m);if(mandatory)return mandatory;
   if(m===0&&a.isStarter!==b.isStarter)return Number(b.isStarter)-Number(a.isStarter);
   const deficit=(r:typeof a)=>r.minutes*(m+1)/length-(r.minutes-left.get(r.playerId)!);
   return deficit(b)-deficit(a)||a.benchOrder-b.benchOrder||a.playerId.localeCompare(b.playerId);
  });
  if(options.length<5||options.filter(r=>left.get(r.playerId)===length-m).length>5)return;
  const five=options.slice(0,5).map(r=>r.playerId);minutes.push(five);five.forEach(id=>left.set(id,left.get(id)!-1));
 }
 if([...left.values()].some(v=>v!==0))return;
 return {version:1,minutes};
}
export function swapTimeline(t:RotationTimeline,from:string,to:string,start:number,end:number,eligible:readonly string[]):RotationTimeline|undefined{
 if(from===to||!eligible.includes(to)||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>t.minutes.length)return;
 if(!t.minutes.slice(start,end).every(five=>five.includes(from)&&!five.includes(to)))return;
 return {version:1,minutes:t.minutes.map((five,i)=>i>=start&&i<end?five.map(id=>id===from?to:id):[...five])};
}
export function rotationFromTimeline(plan:RotationPlan,t:RotationTimeline):RotationPlan{
 const count=timelineCounts(t),starters=new Set(t.minutes[0]??[]);
 return plan.map(r=>({...r,minutes:count.get(r.playerId)??0,isStarter:starters.has(r.playerId),benchOrder:starters.has(r.playerId)?0:r.benchOrder||1}));
}
export function plannedFive(value:unknown,eligible:readonly string[],length:number,minute:number):string[]|undefined{
 if(!Number.isInteger(minute)||minute<0||minute>=length||!validTimeline(value,eligible,length))return;
 return [...value.minutes[minute]];
}
