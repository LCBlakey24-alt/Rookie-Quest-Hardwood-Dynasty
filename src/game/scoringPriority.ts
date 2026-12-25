import { scoringPriority, selectedScoringIds, type TacticalSettings } from './tactics';
import type { PlayerSkills } from './playerSkills';
type Candidate={id:string;skills:PlayerSkills;wear?:number};
export function priorityScorers<T extends Candidate>(players:readonly T[],tactics:TacticalSettings):T[]{
 const mode=scoringPriority(tactics.scoringPriority);
 if(mode==='Team balance')return [];
 if(mode==='Selected players'){const ids=new Set(selectedScoringIds(tactics.scoringPlayerIds));return players.filter(p=>ids.has(p.id));}
 const rate=(p:T)=>{const s=p.skills;return (tactics.offensiveFocus==='Inside'?.6*s.finish+.4*s.paint:tactics.offensiveFocus==='Three-Point Heavy'?.6*s.above+.4*s.corner:.35*s.finish+.35*s.above+.15*s.mid+.15*s.handle)-(p.wear??0)};
 return [...players].sort((a,b)=>rate(b)-rate(a)||a.id.localeCompare(b.id)).slice(0,3);
}
export function priorityShotWeight(inPriority:boolean,anyPriority:boolean){return anyPriority&&inPriority?1.7:1;}
