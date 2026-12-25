import type { Player } from '../types/basketball';
import type { Skill } from './playerSkills';

/** Stored only when a player crosses an enabled professional offseason.
 * No recalculation of the previous career, no random draws during a match. */
export type CareerAging={version:1;peakAge:number;athleticPeakAge:number;technicalPeakAge:number;declineRate:number;overallLoss:number;overallCarry:number;athleticLoss:number;technicalLoss:number};
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
function hash(id:string,label:string){let x=2166136261;for(const c of id+':career-aging-v1:'+label)x=Math.imul(x^c.charCodeAt(0),16777619);return x>>>0;}
export function initialCurve(player:Player):CareerAging{
 const athletic=['Slasher','Rim Protector','Glass Cleaner','Lockdown Defender'].includes(player.archetype);
 const technical=['Floor General','Sharpshooter','Playmaking Big','Stretch Big','Veteran Leader'].includes(player.archetype);
 const centre=athletic?27:technical?29:28;
 const peakAge=clamp(centre+(hash(player.id,'peak')%5)-2,24,33);
 const athleticPeakAge=Math.max(23,peakAge-(1+hash(player.id,'athletic')%3));
 const technicalPeakAge=Math.min(35,peakAge+1+hash(player.id,'technical')%3);
 return {version:1,peakAge,athleticPeakAge,technicalPeakAge,declineRate:(80+hash(player.id,'rate')%41)/100,overallLoss:0,overallCarry:0,athleticLoss:0,technicalLoss:0};
}
export function validCurve(player:Player):CareerAging|undefined{
 const c=player.careerAging;
 if(!c||c.version!==1||!Number.isSafeInteger(c.peakAge)||c.peakAge<24||c.peakAge>33||
 !Number.isSafeInteger(c.athleticPeakAge)||c.athleticPeakAge<23||c.athleticPeakAge>=c.peakAge||
 !Number.isSafeInteger(c.technicalPeakAge)||c.technicalPeakAge<=c.peakAge||c.technicalPeakAge>35||
 !Number.isFinite(c.declineRate)||c.declineRate<.8||c.declineRate>1.2||
 !Number.isSafeInteger(c.overallLoss)||c.overallLoss<0||c.overallLoss>54||
 !Number.isFinite(c.overallCarry)||c.overallCarry<0||c.overallCarry>=1||
 ![c.athleticLoss,c.technicalLoss].every(v=>Number.isFinite(v)&&v>=0&&v<=50))return;
 return c;
}
const loss=(age:number,peak:number,base:number,step:number,ceiling:number,rate:number)=>age<=peak?0:Math.min(ceiling,base+step*(age-peak-1))*rate;
const precision=(n:number)=>Math.round(n*1000)/1000;
export function advanceCareerCurve(player:Player):Player{
 const c=validCurve(player)??initialCurve(player), age=player.age+1;
 const carry=c.overallCarry+loss(age,c.peakAge,.38,.28,2.7,c.declineRate);
 const requested=Math.floor(carry+1e-9);
 const overall=Math.max(Math.min(45,player.overall),player.overall-requested);
 const applied=player.overall-overall;
 const overallCarry=Math.min(.999,Math.max(0,precision(carry-requested)));
 const careerAging:CareerAging={...c,overallCarry,overallLoss:Math.min(54,c.overallLoss+applied),
  athleticLoss:Math.min(50,precision(c.athleticLoss+loss(age,c.athleticPeakAge,.65,.27,3.25,c.declineRate))),
  technicalLoss:Math.min(50,precision(c.technicalLoss+loss(age,c.technicalPeakAge,.18,.13,1.35,c.declineRate)))};
 return {...player,age,overall,potential:applied?Math.max(overall,player.potential-applied):player.potential,careerAging};
}
/** Compensate only the overall points actually lost through this new model.
 * Existing explicit ratings, previous legacy decline, and training stay intact. */
export const preCurveOverall=(p:Player)=>Math.min(99,p.overall+(validCurve(p)?.overallLoss??0));
export function agingSkillLoss(p:Player,key:Skill):number{
 const c=validCurve(p);if(!c)return 0;
 const athletic=['finish','perimeter','protect','offensiveBoard','defensiveBoard'].includes(key);
 return key==='handle'?.65*c.athleticLoss+.35*c.technicalLoss:athletic?c.athleticLoss:c.technicalLoss;
}
export const athleticLoss=(p:Player)=>validCurve(p)?.athleticLoss??0;
export const technicalLoss=(p:Player)=>validCurve(p)?.technicalLoss??0;
/** The model never promises the player's actual highest rating or birthday; form,
 * minutes, setbacks, training and actual forecast evidence still govern results. */
export function peakAgeEstimate(p:Player,ownClub:boolean):string|undefined{
 const c=ownClub?validCurve(p):undefined;
 return c?('Est. peak age '+Math.max(23,c.peakAge-1)+'–'+Math.min(35,c.peakAge+1)):undefined;
}
export function agingEnabledAt(startSeason:unknown,season:number){
 return typeof startSeason==='number'&&Number.isSafeInteger(startSeason)&&startSeason>=2&&season>=startSeason;
}
export function ageCurveDevelopmentMultiplier(p:Player):number|undefined{
 const c=validCurve(p);if(!c)return;
 if(p.age<=20)return 1.45;
 const years=c.peakAge-p.age;
 if(years>=5)return 1.25;
 if(years>=3)return .9;
 if(years>=1)return .6;
 if(years===0)return .35;
 return Math.max(.05,.20+.035*years);
}
