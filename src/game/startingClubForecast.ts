import { competitions, type LeagueKey } from '../data/competitions';
import { leaguePrestige } from './leaguePrestige';
import type { Team } from '../types/basketball';
const strength=(team:Team)=>{
  const rotation=[...team.roster].sort((a,b)=>b.overall-a.overall).slice(0,8);
  return rotation.length?rotation.reduce((sum,p,i)=>sum+p.overall*(i<5?2:1),0)/rotation.reduce((sum,_,i)=>sum+(i<5?2:1),0):0;
};
export function startingClubForecast(league:LeagueKey,clubId:string) {
  const ranking=[...competitions[league].teams].sort((a,b)=>strength(b)-strength(a)||b.reputation-a.reputation||a.id.localeCompare(b.id));
  const rank=ranking.findIndex(t=>t.id===clubId);
  return {leagueReputation:leaguePrestige[league],rank:rank>=0?rank+1:undefined,total:ranking.length};
}
