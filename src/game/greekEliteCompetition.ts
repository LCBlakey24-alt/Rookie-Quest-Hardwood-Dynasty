import { createSeasonFixtures } from '../data/fixtures';
import { greekEliteOpeningClubs,GREEK_ELITE_RECIPE } from '../data/greekElite';
import { nationalRulesId } from '../data/nationalFormats';
import { seededDrawKey } from './competitionRules';
import { createSeededRng } from './rng';
import { compactFixtureResult,simulateGame,type SimulatedGameResult } from './simulateGame';
import type { Fixture } from '../types/basketball';

const rules=nationalRulesId('HBL'); // existing four-ten FIBA clock, not top-tier roster registration.
export type GreekEliteTrial={recipe:typeof GREEK_ELITE_RECIPE;seed:number;settledRounds:number;results:SimulatedGameResult[]};
export type EliteStanding={clubId:string;played:number;wins:number;losses:number;points:number;for:number;against:number;difference:number};
export function newGreekEliteTrial(seed:number):GreekEliteTrial{
 greekEliteOpeningClubs(seed);
 return {recipe:GREEK_ELITE_RECIPE,seed,settledRounds:0,results:[]};
}
export function greekEliteSchedule(seed:number):Fixture[]{
 const ids=greekEliteOpeningClubs(seed).map(t=>t.id);
 const shift=seededDrawKey(seed,'elite-draw')%ids.length;
 return createSeasonFixtures([...ids.slice(shift),...ids.slice(0,shift)],'hellenic2-s1-');
}
function validateState(state:GreekEliteTrial){
 if(state.recipe!==GREEK_ELITE_RECIPE||!Number.isSafeInteger(state.seed)||!Number.isInteger(state.settledRounds)||
 state.settledRounds<0||state.settledRounds>30||state.results.length!==state.settledRounds*8)
 throw Error('Invalid fictional Elite career');
 const schedule=greekEliteSchedule(state.seed);
 for(let i=0;i<state.results.length;i++){
  const g=state.results[i],f=schedule[i];
  if(g.fixtureId!==f.id||g.homeTeamId!==f.homeTeamId||g.awayTeamId!==f.awayTeamId||g.competitionRulesId!==rules||
  !Number.isSafeInteger(g.homeScore)||!Number.isSafeInteger(g.awayScore)||g.homeScore<0||g.awayScore<0||
  g.homeScore===g.awayScore||g.winnerTeamId!==(g.homeScore>g.awayScore?g.homeTeamId:g.awayTeamId))
   throw Error('Invalid fictional Elite result');
 }
 return schedule;
}
function table(ids:readonly string[],games:readonly SimulatedGameResult[]):EliteStanding[]{
 const map=new Map<string,EliteStanding>(ids.map(clubId=>[clubId,{clubId,played:0,wins:0,losses:0,points:0,for:0,against:0,difference:0}]));
 for(const g of games){
  const h=map.get(g.homeTeamId),a=map.get(g.awayTeamId);
  if(!h||!a)continue;
  for(const [r,sc,ag] of [[h,g.homeScore,g.awayScore],[a,g.awayScore,g.homeScore]] as const){
   const won=sc>ag;
   r.played++;r.wins+=Number(won);r.losses+=Number(!won);r.points+=won?2:1;r.for+=sc;r.against+=ag;r.difference+=sc-ag;
  }
 }
 return [...map.values()];
}
function partition(rows:EliteStanding[],metric:(row:EliteStanding)=>number):EliteStanding[][]{
 const ordered=[...rows].sort((a,b)=>metric(b)-metric(a));
 const groups:EliteStanding[][]=[];
 for(const r of ordered){
  const last=groups[groups.length-1];
  if(last&&metric(last[0])===metric(r))last.push(r);else groups.push([r]);
 }
 return groups;
}
/** FIBA-style normal completed games; forfeits, sanction deductions and exact EL special ties not claimed.
 * Recalculate mini-table whenever a subset splits; transparent seeded draw only if all sporting criteria tie. */
export function greekEliteTable(state:GreekEliteTrial):EliteStanding[]{
 validateState(state);
 const rows=table(greekEliteOpeningClubs(state.seed).map(t=>t.id),state.results);
 function resolve(group:EliteStanding[]):EliteStanding[]{
  if(group.length<2)return group;
  const mini=new Map(table(group.map(r=>r.clubId),state.results).map(r=>[r.clubId,r]));
  const criteria=[
   (r:EliteStanding)=>mini.get(r.clubId)!.points,
   (r:EliteStanding)=>mini.get(r.clubId)!.difference,
   (r:EliteStanding)=>mini.get(r.clubId)!.for,
   (r:EliteStanding)=>r.difference,
   (r:EliteStanding)=>r.for,
  ];
  if(state.settledRounds===30)for(const metric of criteria){
   const split=partition(group,metric);
   if(split.length>1)return split.flatMap(resolve);
  }
  return [...group].sort((a,b)=>(state.settledRounds<30?b.difference-a.difference||b.for-a.for:0)||
   seededDrawKey(state.seed,a.clubId)-seededDrawKey(state.seed,b.clubId)||a.clubId.localeCompare(b.clubId));
 }
 return partition(rows,r=>r.points).flatMap(resolve);
}
export function greekEliteOverview(state:GreekEliteTrial){
 const schedule=validateState(state),standings=greekEliteTable(state),complete=state.settledRounds===30;
 return {state:complete?'postseason-rules-required' as const:'regular' as const,
  next:complete?[]:schedule.slice(state.settledRounds*8,state.settledRounds*8+8),
  standings,regularLeaderId:complete?standings[0].clubId:null,
  championId:null,promotedClubIds:[] as string[],relegatedClubIds:[] as string[],
  verifiedPromotionPlaces:2,verifiedRelegationPlaces:4,
  blockedReason:complete?'2026–27 amended playoff, Final Four and licensing/promotion criteria need verification':null};
}
export function settleGreekEliteRound(state:GreekEliteTrial,round:number):GreekEliteTrial{
 const schedule=validateState(state);
 if(!Number.isInteger(round)||round<1||round>30)throw Error('Invalid Elite round');
 if(round<=state.settledRounds)return state; // idempotent receipt.
 if(round!==state.settledRounds+1)throw Error('Elite round out of order');
 const clubs=new Map(greekEliteOpeningClubs(state.seed).map(t=>[t.id,t]));
 const games=schedule.slice((round-1)*8,round*8).map(f=>{
  const home=clubs.get(f.homeTeamId)!,away=clubs.get(f.awayTeamId)!;
  return compactFixtureResult({...simulateGame(home,away,{competitionRulesId:rules,rng:createSeededRng(seededDrawKey(state.seed,f.id)),
   collectShotQuality:false}),fixtureId:f.id});
 });
 return {...state,settledRounds:round,results:[...state.results,...games]};
}
/** Canonical replay from seed and confirmed progress; no real career or public save caller. */
export function replayGreekEliteTrial(seed:number,settledRounds:number){
 if(!Number.isInteger(settledRounds)||settledRounds<0||settledRounds>30)throw Error('Invalid replay progress');
 let state=newGreekEliteTrial(seed);
 for(let round=1;round<=settledRounds;round++)state=settleGreekEliteRound(state,round);
 return state;
}
