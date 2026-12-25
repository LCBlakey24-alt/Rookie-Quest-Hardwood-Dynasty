import {validCurve} from './careerAging';
import type { Player } from '../types/basketball';
import type { PlayerBoxScore } from './simulateGame';

export type PeakForecastEvidence={version:1;original:number;season:number;observations:number;signal:number;injuryObservations:number;trainingBaseline:number;recentFixtures:string[];lastChange?:{season:number;from:number;to:number;reason:string}};
type Context={season:number;fixtureId:string;line?:PlayerBoxScore};
const bounded=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const points=(p:Player)=>Object.values(p.teamTraining?.gains??{}).concat(Object.values(p.campSkillGains??{}),[p.weakHandTraining??0])
 .reduce((sum,n)=>sum+(typeof n==='number'&&Number.isFinite(n)?bounded(n,0,8):0),0);
function previous(player:Player,season:number):PeakForecastEvidence{
 const prior=player.peakForecast;
 if(prior?.version===1&&Number.isInteger(prior.original)&&prior.original>=25&&prior.original<=99
   &&Number.isInteger(prior.observations)&&prior.observations>=0&&prior.observations<8
   &&Number.isFinite(prior.signal)&&Math.abs(prior.signal)<=32
   &&Number.isInteger(prior.injuryObservations)&&prior.injuryObservations>=0&&prior.injuryObservations<=prior.observations
   &&Number.isFinite(prior.trainingBaseline)&&prior.trainingBaseline>=0&&Array.isArray(prior.recentFixtures)
   &&Number.isSafeInteger(prior.season)&&prior.season>0)return prior;
 return {version:1,original:player.potential,season,observations:0,signal:0,injuryObservations:0,trainingBaseline:points(player),recentFixtures:[]};
}
export function seedForecastEvidence(player:Player,season:number):Player {
 return player.peakForecast?.version===1?player:{...player,peakForecast:previous(player,season)};
}
/** Record only settled appearance evidence or a recorded missed fixture through injury.
 * No stats are reconstructed, and one outstanding match cannot change Expected Peak.
 * Existing numeric potential becomes a forecast, revised in small eight-observation blocks. */
export function reviewPeakForecast(player:Player,{season,fixtureId,line}:Context):Player{
 if(!Number.isSafeInteger(season)||season<1||!fixtureId||player.age<16||player.overall>=99)return player;
 const prior=previous(player,season);
 if(season<prior.season||(season===prior.season&&prior.recentFixtures.includes(fixtureId)))return player;
 const played=!!line&&line.playerId===player.id&&line.minutes>=12&&!!line.shooting&&Number.isFinite(line.shooting.used)
   &&line.shooting.used>0&&[line.minutes,line.points,line.assists,line.rebounds].every(n=>Number.isFinite(n)&&n>=0);
 const injured=Boolean(player.injury&&(!line||line.minutes<12));
 if(!played&&!injured)return player;
 const impact=played?(line!.points-1.05*line!.shooting!.used+.6*line!.assists+.3*line!.rebounds-.12*line!.minutes)*24/line!.minutes:0;
 const evidence=injured?-1.4:bounded(impact/3.5,-2,2);
 const next:PeakForecastEvidence={...prior,season,observations:prior.observations+1,signal:prior.signal+evidence,
   injuryObservations:prior.injuryObservations+Number(injured),recentFixtures:[...(season===prior.season?prior.recentFixtures:[]),fixtureId].slice(-16)};
 if(next.observations<8)return {...player,peakForecast:next};
 const training=Math.max(0,points(player)-prior.trainingBaseline);
 const adjusted=next.signal+Math.min(4,training*.75);
 const curve=validCurve(player);
 const agePenalty=curve?(player.age>=curve.peakAge+1?2:player.age>=curve.peakAge-2?1:0):(player.age>=32?2:player.age>=28?1:0);
 const ceiling=Math.min(99,prior.original+12);
 let peak=player.potential;
 if(adjusted>=7+agePenalty&&next.injuryObservations<=2&&player.age<(curve?curve.peakAge+3:33))peak=Math.max(peak,Math.min(ceiling,peak+1));
 else if(adjusted<=-6||next.injuryObservations>=5)peak=Math.max(player.overall,peak-1);
 const updated={...next,observations:0,signal:0,injuryObservations:0,trainingBaseline:points(player),
  ...(peak!==player.potential?{lastChange:{season,from:player.potential,to:peak,
   reason:peak>player.potential?'Sustained match production and recorded training progress':next.injuryObservations>=5?'Repeated injury interruption':'Sustained below-forecast performance'}}:{})};
 return {...player,potential:peak,peakForecast:updated,
  ...(peak>player.potential&&player.overall>=player.potential?{developmentProgress:0}:{})};
}
