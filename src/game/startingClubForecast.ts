import { competitions, leagueKeys, type LeagueKey } from '../data/competitions';
import type { Team } from '../types/basketball';
const strength=(team:Team)=>{
  const rotation=[...team.roster].sort((a,b)=>b.overall-a.overall).slice(0,8);
  return rotation.length?rotation.reduce((sum,p,i)=>sum+p.overall*(i<5?2:1),0)/rotation.reduce((sum,_,i)=>sum+(i<5?2:1),0):0;
};
const forecasts=new Map(leagueKeys.map(key=>{
  const teams=competitions[key].teams;
  const ranking=[...teams].sort((a,b)=>strength(b)-strength(a)||b.reputation-a.reputation||a.id.localeCompare(b.id));
  return [key,{reputation:Math.round(teams.reduce((n,t)=>n+t.reputation,0)/Math.max(1,teams.length)),ranking}] as const;
}));
export function startingClubForecast(league:LeagueKey,clubId:string) {
  const entry=forecasts.get(league);
  const rank=entry?.ranking.findIndex(t=>t.id===clubId);
  return {leagueReputation:entry?.reputation,rank:rank!==undefined&&rank>=0?rank+1:undefined,total:entry?.ranking.length};
}
