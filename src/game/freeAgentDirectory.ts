import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import type { GMClock } from './gmCommunications';
import type { Position, Team } from '../types/basketball';
import { filterRecruitmentMarket, scoutReportArrived, shortlistIds } from './recruitment';
import { missionsFor } from './regionalScouting';
import { validAttributeBands, fullAttributeKeys } from './scoutingAttributes';
import { canSubmitFreeAgentOffer } from './freeAgents';
import { defaultNegotiatedTerms } from './contractNegotiation';

export function freeAgentEvidence(history:CareerHistory,clubId:string,playerId:string,clock:GMClock) {
 const reports=(Array.isArray(history.recruitmentReports)?history.recruitmentReports:[])
  .filter(r=>r.playerId===playerId&&r.season===clock.season&&scoutReportArrived(r,clock));
 const regional=missionsFor(history,clubId).filter(m=>m.completedDay!==undefined&&m.season===clock.season)
  .flatMap(m=>m.findings?.filter(f=>f.playerId===playerId).map(f=>({f,m}))??[]).sort((a,b)=>(b.m.completedDay??0)-(a.m.completedDay??0));
 const attributes=new Set([...reports.flatMap(r=>validAttributeBands([...r.bands.map(b=>({...b,key:b.skill})),...validAttributeBands(r.attributes)])),
  ...regional.flatMap(({f})=>validAttributeBands(f.attributes))].map(b=>b.key));
 // Never derive a player's private archetype to populate the filter.
 const style=reports.find(r=>r.background?.role&&r.background.role!=='Role not established')?.background?.role
  ??regional.find(({f})=>f.role&&f.role!=='Role not established')?.f.role;
 return {style,coverage:attributes.size,total:fullAttributeKeys.length};
}
export type FreeAgentFilters={
 query:string;position:Position|'All';minAge?:number;maxAge?:number;style?:string;affordableOnly?:boolean;shortlistedOnly?:boolean;
 sort:'name'|'scouted'|'age';
};
export function freeAgentDirectoryRows(args:{market:FreeAgentEntry[];team:Team;history:CareerHistory;clock:GMClock;filters:FreeAgentFilters;approvedWageLimit?:number;offseason?:boolean}) {
 const {market,team,history,clock,filters,approvedWageLimit,offseason}=args;
 const shortlist=shortlistIds(history);
 // FreeAgentsScreen receives an already-projected roster during the offseason.
 const projected=team;
 const rows=filterRecruitmentMarket(market,filters.query,filters.position).map(entry=>{
   const knowledge=freeAgentEvidence(history,team.id,entry.player.id,clock);
   return {entry,knowledge};
 }).filter(({entry,knowledge})=>(!filters.shortlistedOnly||shortlist.includes(entry.player.id))
  &&(filters.minAge===undefined||entry.player.age>=filters.minAge)
  &&(filters.maxAge===undefined||entry.player.age<=filters.maxAge)
  &&(!filters.style||(filters.style==='unknown'?!knowledge.style:knowledge.style===filters.style))
  &&(!filters.affordableOnly||canSubmitFreeAgentOffer(entry.player,projected,Boolean(offseason),{
   lastWage:entry.departure?.annualWage,replacementWageLimit:approvedWageLimit,negotiatedTerms:defaultNegotiatedTerms(entry,projected)}).approved));
 return rows.sort((a,b)=>(filters.sort==='scouted'?b.knowledge.coverage-a.knowledge.coverage:filters.sort==='age'?a.entry.player.age-b.entry.player.age:0)
  ||a.entry.player.name.localeCompare(b.entry.player.name,'en-GB')||a.entry.player.id.localeCompare(b.entry.player.id));
}
