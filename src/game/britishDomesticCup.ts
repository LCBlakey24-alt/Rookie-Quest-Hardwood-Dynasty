/** Optional fictional BSBL cup, based on 2026/27 reference format. Isolated
 * from legacy career saves, league standings and postseason. All stock clubs
 * retained in twelve-team adaptation; no copied names, draws or venues. */
import { BSBL_RULES, seededDrawKey } from './competitionRules';
import { createSeededRng } from './rng';
import { startMatch, type MatchAtBreak, type SimulatedGameResult } from './simulateGame';
import { startLiveCoaching, tickLiveCoaching, finishLiveCoaching, liveTime, validLiveCoaching, type AggregateLegClock, type LiveCoaching } from './liveCoaching';
import type { Team } from '../types/basketball';
import { scheduledRoundDay } from './fixtureCalendar';

export const BRITISH_CUP_RECIPE='bsbl-cup-2026-v1' as const;
export type BritishCupPhase='play-in'|'quarter-final'|'semi-leg1'|'semi-leg2'|'final'|'complete';
type PlayingPhase=Exclude<BritishCupPhase,'complete'>;
const phaseOrder:PlayingPhase[]=['play-in','quarter-final','semi-leg1','semi-leg2','final'];
export type BritishCupDates=Record<PlayingPhase,number>;
export type BritishCupFixture={
  id:string; season:number; competition:'domestic-cup'; phase:PlayingPhase; tieId:string; leg:1|2;
  homeTeamId:string; awayTeamId:string; day:number; neutralVenue?:true;
};
export type BritishCupLegResult=Omit<SimulatedGameResult,'winnerTeamId'|'fixtureId'>&{
  fixtureId:string; winnerTeamId:string|null; advanceTeamId?:string;
  aggregate?:{home:number;away:number}; minutes:number;
};
export type BritishCupState={
  recipe:typeof BRITISH_CUP_RECIPE; season:number; seed:number;
  format:'reference-10'|'fictional-12'; seedPolicy:'authored-fictional-prior-ranking'|'archived-championship';
  rankedClubIds:string[]; dates:BritishCupDates; phase:BritishCupPhase;
  fixtures:BritishCupFixture[]; results:BritishCupLegResult[]; championId?:string;
  semifinalDraw?:string[];
};
export type BritishCupPending={fixtureId:string; match:MatchAtBreak; live:LiveCoaching; seed:number; draws:number};
const validSeason=(n:number)=>Number.isSafeInteger(n)&&n>=1&&n<=7000;
const validSeed=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff;
const validId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=128;
const DAY=86_400_000;
const firstYear=2026;
const blocked=(day:number,days:readonly number[])=>days.some(other=>Math.abs(other-day)<2);
/** Fictional midweek slots: reservations only, never phantom fixtures. */
export function britishCupDates(season:number,otherDates:readonly number[]=[]):BritishCupDates|undefined{
 if(!validSeason(season)||otherDates.some(d=>!Number.isSafeInteger(d)))return;
 const year=firstYear+season, jan=Date.UTC(year,0,1)/DAY, march=Date.UTC(year,2,17)/DAY;
 const league=Array.from({length:22},(_,i)=>scheduledRoundDay('BSBL',season,i+1)).filter((d):d is number=>d!==undefined);
 const taken=[...league,...otherDates],chosen:number[]=[];
 for(const target of [jan+3,jan+10,jan+17,jan+24,march]){
   let candidate=target+(3-new Date(target*DAY).getUTCDay()+7)%7;
   while(blocked(candidate,[...taken,...chosen])&&candidate<=target+13)candidate++;
   if(candidate>target+13||chosen.some(d=>candidate<=d))return;
   chosen.push(candidate);
 }
 return Object.fromEntries(phaseOrder.map((p,i)=>[p,chosen[i]])) as BritishCupDates;
}
const datesValid=(dates:BritishCupDates)=>phaseOrder.every((p,i)=>Number.isSafeInteger(dates[p])&&(i===0||dates[p]-dates[phaseOrder[i-1]]>=2));
const byes=(state:BritishCupState)=>16-state.rankedClubIds.length;
function fixture(state:BritishCupState,phase:PlayingPhase,index:number,home:string,away:string,leg:1|2=1):BritishCupFixture{
 const tie=phase==='semi-leg1'||phase==='semi-leg2'?'semi-final':phase;
 const tieId=`bsbl-cup-s${state.season}-${tie}-${index+1}`;
 return {id:`${tieId}-g${leg}`,season:state.season,competition:'domestic-cup',phase,tieId,leg,
   homeTeamId:home,awayTeamId:away,day:state.dates[phase],...(phase==='final'?{neutralVenue:true as const}:{})};
}
/** Explicit opt-in, prior ranking supplied and persisted by caller. */
export function createBritishCup(options:{
 enabled:boolean; season:number; seed:number; rankedClubIds:readonly string[];
 seedPolicy:BritishCupState['seedPolicy']; additionalBlockedDates?:readonly number[];
}):BritishCupState|undefined{
 const {enabled,season,seed,rankedClubIds,seedPolicy}=options;
 if(enabled!==true)return;
 if(!validSeason(season)||!validSeed(seed)||![10,12].includes(rankedClubIds.length)||rankedClubIds.some(id=>!validId(id))||
   new Set(rankedClubIds).size!==rankedClubIds.length||!['authored-fictional-prior-ranking','archived-championship'].includes(seedPolicy))throw Error('Invalid British cup configuration');
 const dates=britishCupDates(season,options.additionalBlockedDates);
 if(!dates)throw Error('British cup calendar has no suitable free window');
 const state:BritishCupState={recipe:BRITISH_CUP_RECIPE,season,seed,format:rankedClubIds.length===10?'reference-10':'fictional-12',
   seedPolicy,rankedClubIds:[...rankedClubIds],dates,phase:'play-in',fixtures:[],results:[]};
 const start=byes(state),n=(rankedClubIds.length-start)/2;
 state.fixtures=Array.from({length:n},(_,i)=>fixture(state,'play-in',i,rankedClubIds[start+i],rankedClubIds[rankedClubIds.length-1-i]));
 return state;
}
export function pendingBritishCupFixtures(state:BritishCupState):BritishCupFixture[]{
 if(state.phase==='complete')return [];
 const done=new Set(state.results.map(r=>r.fixtureId));
 return state.fixtures.filter(f=>f.phase===state.phase&&!done.has(f.id));
}
function activeFixture(state:BritishCupState,id:string){return pendingBritishCupFixtures(state).find(f=>f.id===id);}
function firstLegResult(state:BritishCupState,f:BritishCupFixture){
 const prior=state.fixtures.find(x=>x.tieId===f.tieId&&x.leg===1&&x.phase==='semi-leg1');
 return prior&&state.results.find(r=>r.fixtureId===prior.id);
}
function aggregateClock(state:BritishCupState,f:BritishCupFixture):AggregateLegClock|undefined{
 if(f.phase==='semi-leg1')return {kind:'first',priorHomeMargin:0};
 if(f.phase==='semi-leg2'){
   const prior=firstLegResult(state,f);
   if(!prior||prior.homeTeamId!==f.awayTeamId||prior.awayTeamId!==f.homeTeamId)throw Error('Missing matching first cup leg');
   return {kind:'second',priorHomeMargin:prior.awayScore-prior.homeScore};
 }
}
const sameClock=(a?:AggregateLegClock,b?:AggregateLegClock)=>a===undefined&&b===undefined||a!==undefined&&b!==undefined&&a.kind===b.kind&&a.priorHomeMargin===b.priorHomeMargin;
export function startBritishCupLeg(state:BritishCupState,fixtureId:string,teams:readonly Team[],plans?:Pick<NonNullable<Parameters<typeof startMatch>[2]>,'homeTactics'|'awayTactics'|'homeRotation'|'awayRotation'|'homeWorkload'|'awayWorkload'>):BritishCupPending|undefined{
 const f=activeFixture(state,fixtureId);
 if(!f)return;
 const home=teams.find(t=>t.id===f.homeTeamId),away=teams.find(t=>t.id===f.awayTeamId);
 if(!home||!away||home===away||teams.filter(t=>t.id===home.id||t.id===away.id).length!==2)throw Error('Cup clubs unavailable');
 const match=startMatch(structuredClone(home),structuredClone(away),{...plans,tipOffOnly:true,competitionRulesId:BSBL_RULES.id,onCourtFatigue:true,collectSpots:true,...(f.neutralVenue?{neutralVenue:true as const}:{})});
 const clock=aggregateClock(state,f);
 if(clock)match.aggregateLeg=clock;
 return {fixtureId,match,live:startLiveCoaching(match,'home'),seed:seededDrawKey(state.seed,fixtureId),draws:0};
}
/** Saved seed/draw cursor; actual possessions only, no fabricated points. */
export function tickBritishCupLeg(pending:BritishCupPending,silent=true):BritishCupPending{
 if(liveTime(pending.live).finished)return pending;
 if(!validSeed(pending.seed)||!Number.isSafeInteger(pending.draws)||pending.draws<0||pending.draws>100_000_000||
   liveTime(pending.live).total>=200)throw Error('Invalid or exhausted cup clock');
 const match=structuredClone(pending.match),live=structuredClone(pending.live),stream=createSeededRng(pending.seed,pending.draws);
 let draws=pending.draws;
 const next=tickLiveCoaching(match,live,()=>{draws++;return stream()},silent);
 return {...pending,match,live:next,draws};
}
function stageWinners(state:BritishCupState,phase:PlayingPhase){
 return state.fixtures.filter(f=>f.phase===phase).map(f=>{
  const winner=state.results.find(r=>r.fixtureId===f.id)?.advanceTeamId;
  if(!winner)throw Error('Unresolved cup knockout tie');return winner;
 });
}
function nextStage(state:BritishCupState):BritishCupState{
 if(pendingBritishCupFixtures(state).length)return state;
 const next={...state};
 if(state.phase==='play-in'){
  const winners=stageWinners(state,'play-in');
  const q=state.rankedClubIds.filter(id=>state.rankedClubIds.indexOf(id)<byes(state)||winners.includes(id));
  if(q.length!==8)throw Error('Invalid cup quarter-final entrants');
  next.phase='quarter-final';
  next.fixtures=[...state.fixtures,...Array.from({length:4},(_,i)=>fixture(state,'quarter-final',i,q[i],q[7-i]))];
 }else if(state.phase==='quarter-final'){
  const draw=stageWinners(state,'quarter-final');
  const rng=createSeededRng(seededDrawKey(state.seed,`british-cup-s${state.season}-open-semi-draw`));
  for(let i=draw.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[draw[i],draw[j]]=[draw[j],draw[i]]}
  next.semifinalDraw=draw.slice();next.phase='semi-leg1';
  next.fixtures=[...state.fixtures,...[0,1].map(i=>fixture(state,'semi-leg1',i,draw[i*2],draw[i*2+1]))];
 }else if(state.phase==='semi-leg1'){
  const draw=state.semifinalDraw;
  if(!draw||draw.length!==4)throw Error('Missing committed open semifinal draw');
  next.phase='semi-leg2';
  next.fixtures=[...state.fixtures,...[0,1].map(i=>fixture(state,'semi-leg2',i,draw[i*2+1],draw[i*2],2))];
 }else if(state.phase==='semi-leg2'){
  const winners=stageWinners(state,'semi-leg2');next.phase='final';
  next.fixtures=[...state.fixtures,fixture(state,'final',0,winners[0],winners[1])];
 }else if(state.phase==='final'){
  next.championId=stageWinners(state,'final')[0];next.phase='complete';
 }
 return next;
}
export function settleBritishCupLeg(state:BritishCupState,pending:BritishCupPending):BritishCupState|undefined{
 const f=activeFixture(state,pending.fixtureId);
 if(!f||!datesValid(state.dates)||pending.seed!==seededDrawKey(state.seed,f.id)||
  pending.match.home.team.id!==f.homeTeamId||pending.match.away.team.id!==f.awayTeamId||
  pending.match.neutralVenue!==f.neutralVenue||pending.match.competitionRulesId!==BSBL_RULES.id||
  !sameClock(pending.match.aggregateLeg,aggregateClock(state,f))||!sameClock(pending.live.aggregateLeg,pending.match.aggregateLeg)||
  !validLiveCoaching(pending.live,pending.match,pending.match.home.team.id)||!liveTime(pending.live).finished)return;
 const raw=finishLiveCoaching(pending.match,pending.live);
 if(!raw)return;
 const {winnerTeamId:_individualWinner,secondHalfPace:_unusedPace,...played}=raw;void _individualWinner;void _unusedPace;
 const winnerTeamId=played.homeScore===played.awayScore?null:played.homeScore>played.awayScore?f.homeTeamId:f.awayTeamId;
 const prior=firstLegResult(state,f);
 const aggregate=f.phase==='semi-leg2'&&prior?{home:prior.awayScore+played.homeScore,away:prior.homeScore+played.awayScore}:undefined;
 const advanceTeamId=f.phase==='semi-leg1'?undefined:aggregate?
   aggregate.home===aggregate.away?undefined:aggregate.home>aggregate.away?f.homeTeamId:f.awayTeamId:winnerTeamId??undefined;
 if(f.phase!=='semi-leg1'&&!advanceTeamId)return;
 const summary=winnerTeamId===null?`Drawn cup leg, ${played.homeScore}–${played.awayScore}.`:played.summary;
 const result:BritishCupLegResult={...played,fixtureId:f.id,winnerTeamId,summary,minutes:liveTime(pending.live).total,
   ...(advanceTeamId?{advanceTeamId}:{}),...(aggregate?{aggregate}:{})};
 return nextStage({...state,results:[...state.results,result]});
}
/** Quick Sim and resumed minute paths share the identical possession stream. */
export function simulateBritishCupFixture(state:BritishCupState,fixtureId:string,teams:readonly Team[],plans?:Parameters<typeof startBritishCupLeg>[3]):BritishCupState|undefined{
 let pending=startBritishCupLeg(state,fixtureId,teams,plans);
 if(!pending)return;
 while(!liveTime(pending.live).finished)pending=tickBritishCupLeg(pending);
 return settleBritishCupLeg(state,pending);
}
