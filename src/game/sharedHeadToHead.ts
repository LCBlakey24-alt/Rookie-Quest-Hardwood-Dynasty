import { startMatch, type MatchAtBreak, type SimulatedGameResult } from './simulateGame';
import { eligibleLivePlayers, selectLiveFive, finishLiveCoaching, liveTime, setLiveFive, startLiveCoaching, tickLiveCoaching, type LiveCoaching } from './liveCoaching';
import { createSeededRng } from './rng';
import { seededDrawKey } from './competitionRules';
import type { TacticalSettings } from './tactics';
import type { Team, RotationPlan } from '../types/basketball';
import type { WorldFixture } from './sharedLeagueWorld';
type Side='home'|'away';
const MAX_PAUSES=3;
const MIN_STEP_MS=1000;
export const FIXTURE_TICK_MS=4000;
export type HeadsUp = { key:string; phase:'waiting'|'playing'|'paused'|'complete'; ready:Record<Side,boolean>; pauseUsed:Record<Side,number>; lastStepAt:number; nextStepAt?:number|null; draws:number; match?:MatchAtBreak; live?:LiveCoaching; result?:SimulatedGameResult };
export type FixtureCommand = {kind:'fixture-ready'|'fixture-resume';fixture:string}
 | {kind:'fixture-pause'|'fixture-step';fixture:string}
 | {kind:'fixture-clock';fixture:string;due:number}
 | {kind:'fixture-five';fixture:string;five:string[]}
 | {kind:'fixture-tactics';fixture:string;tactics:TacticalSettings};
export const newHeadsUp=(key:string):HeadsUp=>({key,phase:'waiting',ready:{home:false,away:false},pauseUsed:{home:0,away:0},lastStepAt:0,nextStepAt:null,draws:0});
export function headsUpView(s:HeadsUp,side:Side){
 const time=s.live&&liveTime(s.live);
 const own=s.match&&s.live?{
  five:selectLiveFive(s.match,s.live,side),
  eligible:eligibleLivePlayers(s.match,{...s.live,sides:side}).map(p=>({id:p.id,name:p.name,position:p.position})),
  tactics:s.match[side].tactics,
 }:null;
 return {fixture:s.key,side,phase:s.phase,ready:s.ready,pauseRemaining:MAX_PAUSES-s.pauseUsed[side],clock:time??null,nextStepAt:s.nextStepAt,own};
}
/** One committed game minute at a time, from the persisted possession RNG stream.
 * Server-authenticated clients may request ticks; neither submits score nor time. */
export function changeHeadsUp(s:HeadsUp,actor:Side,command:FixtureCommand,at:number,seed:number,fixture:WorldFixture,home:Team,away:Team,homeTactics:TacticalSettings,awayTactics:TacticalSettings,homeRotation?:RotationPlan,awayRotation?:RotationPlan):HeadsUp|undefined {
 if(!Number.isSafeInteger(at)||at<0||command.fixture!==s.key||s.phase==='complete')return;
 if(command.kind==='fixture-ready'){
  if(s.phase!=='waiting'||s.ready[actor])return;
  const ready={...s.ready,[actor]:true};
  if(!ready.home||!ready.away)return {...s,ready};
  const match=startMatch(structuredClone(home),structuredClone(away),{tipOffOnly:true,competitionRulesId:fixture.rulesId,homeTactics,awayTactics,homeRotation,awayRotation,collectSpots:true,onCourtFatigue:true,...(fixture.game.neutralVenue?{neutralVenue:true as const}:{})});
  return {...s,ready,phase:'playing',lastStepAt:at,...(s.nextStepAt!==undefined?{nextStepAt:at+FIXTURE_TICK_MS}:{}),match,live:startLiveCoaching(match,'home')};
 }
 if(!s.match||!s.live)return;
 if(command.kind==='fixture-pause'){
  if(s.phase!=='playing'||s.pauseUsed[actor]>=MAX_PAUSES)return;
  return {...s,phase:'paused',...(s.nextStepAt!==undefined?{nextStepAt:null}:{}),ready:{home:false,away:false},pauseUsed:{...s.pauseUsed,[actor]:s.pauseUsed[actor]+1}};
 }
 if(command.kind==='fixture-resume'){
  if(s.phase!=='paused'||s.ready[actor])return;
  const ready={...s.ready,[actor]:true};
  return {...s,ready,phase:ready.home&&ready.away?'playing':'paused',lastStepAt:at,...(s.nextStepAt!==undefined?{nextStepAt:ready.home&&ready.away?at+FIXTURE_TICK_MS:null}:{})};
 }
 if(command.kind==='fixture-five'||command.kind==='fixture-tactics'){
  if(s.phase!=='paused'||s.ready[actor])return;
  const match=structuredClone(s.match),live=structuredClone(s.live);
  if(command.kind==='fixture-five'){
   const control={...live,sides:actor,manualFive:null};
   const changed=setLiveFive(match,control,command.five);
   if(changed===control)return;
   live.sharedFives={...live.sharedFives,[actor]:command.five.slice()};
  }else{
   match[actor].tactics=structuredClone(command.tactics);
   if(actor==='home')live.tactics=structuredClone(command.tactics);
  }
  return {...s,match,live};
 }
 if(command.kind==='fixture-step'||command.kind==='fixture-clock'){
  if(s.phase!=='playing')return;
  // Old snapshots retain manual stepping. Automatic matches accept only the
  // exact persisted due identity and trusted server clock; no client time.
  if(s.nextStepAt===undefined){if(command.kind!=='fixture-step'||at<s.lastStepAt+MIN_STEP_MS)return;}
  else if(command.kind!=='fixture-clock'||s.nextStepAt===null||command.due!==s.nextStepAt||at<s.nextStepAt)return;
  const match=structuredClone(s.match),base=createSeededRng(seededDrawKey(seed,s.key),s.draws);
  let draws=s.draws;
  const live=tickLiveCoaching(match,s.live,()=>{draws++;return base()},true);
  const result=finishLiveCoaching(match,live);
  if(result)result.fixtureId=fixture.game.id;
  return {...s,match,live,draws,lastStepAt:at,...(s.nextStepAt!==undefined?{nextStepAt:result?null:at+FIXTURE_TICK_MS}:{}),...(result?{phase:'complete' as const,result}:{})};
 }
}
