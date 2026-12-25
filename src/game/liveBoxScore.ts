import type { CourtFrame, CourtTape } from './courtTape';
import type { Team } from '../types/basketball';
export type LiveBoxRow={id:string;name:string;minutes:number;points:number;rebounds:number;assists:number;steals:number;blocks:number;turnovers:number;fouls:number;plusMinus:number;fg:[number,number];three:[number,number];ft:[number,number]};
type End='home'|'away';
const opposite=(s:End):End=>s==='home'?'away':'home';
/** Whole-minute credits follow the engine's initial five; only completed minutes count.
 * Every other number comes from already revealed authoritative court actions. */
export function revealedBoxScore(teams:Record<End,Team>,frames:readonly CourtFrame[],tape:CourtTape|undefined,visibleCount:number,completedMinutes:number,totalMinutes:number,score:Record<End,number>){
 const rows={home:new Map<string,LiveBoxRow>(),away:new Map<string,LiveBoxRow>()};
 for(const side of ['home','away'] as const)for(const p of teams[side].roster)rows[side].set(p.id,{id:p.id,name:p.name,minutes:0,points:0,rebounds:0,assists:0,steals:0,blocks:0,turnovers:0,fouls:0,plusMinus:0,fg:[0,0],three:[0,0],ft:[0,0]});
 const complete=totalMinutes===0||!!tape&&tape.minutes.length===totalMinutes&&frames.length===tape.minutes.reduce((n,m)=>n+m.plays.length,0)&&tape.minutes[0]?.fromHome===0&&tape.minutes[0]?.fromAway===0;
 if(!complete)return undefined;
 for(const m of tape?.minutes.slice(0,completedMinutes)??[])for(const side of ['home','away'] as const)for(const id of m[side]){const r=rows[side].get(id);if(r)r.minutes++;}
 for(const f of frames){if(f.index>=visibleCount)break;const a=f.action,s=a.side,r=rows[s].get(a.playerId),other=rows[opposite(s)].get(a.secondaryId??'');if(!r)continue;
  const shooter=a.kind==='block'?other:r;
  if(shooter&&['make','miss','block'].includes(a.kind)){shooter.fg[1]++;if(a.zone==='corner'||a.zone==='above')shooter.three[1]++;if(a.kind==='make'){shooter.fg[0]++;if(a.zone==='corner'||a.zone==='above')shooter.three[0]++;}}
  if(a.kind==='make'&&a.assistId){const assist=rows[s].get(a.assistId);if(assist)assist.assists++;}
  if(a.kind==='freeThrows'){r.ft[0]+=a.points??0;r.ft[1]+=a.attempts??0;}
  if(a.kind==='rebound')r.rebounds++;
  if(a.kind==='block')r.blocks++;
  if(a.kind==='steal'){r.steals++;if(other)other.turnovers++;}
  if(a.kind==='turnover')r.turnovers++;
  if(a.kind==='foul')r.fouls++;
  if(a.points){r.points+=a.points;for(const side of ['home','away'] as const)for(const id of f[side]){const p=rows[side].get(id);if(p)p.plusMinus+=(side===s?1:-1)*a.points;}}
 }
 const result={home:[...rows.home.values()],away:[...rows.away.values()]};
 return result.home.reduce((n,p)=>n+p.points,0)===score.home&&result.away.reduce((n,p)=>n+p.points,0)===score.away?result:undefined;
}
