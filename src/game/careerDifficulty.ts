import type { RotationPlan, Team } from '../types/basketball';
import { detailedSkills } from './courtSkills';
import { findPlayPair } from './playbook';
import { playerSkills } from './playerSkills';
import { resolveGameRotation, rotationAverage } from './rotation';
import { defaultTactics, legacySetPlays, type TacticalSettings } from './tactics';

export const careerDifficulties = ['Rookie','Sixth Man','All-Star','MVP','Hall of Fame'] as const;
export type CareerDifficulty = typeof careerDifficulties[number];
export const defaultCareerDifficulty:CareerDifficulty='Sixth Man';
export const difficultyDescriptions:Record<CareerDifficulty,string>={
  Rookie:'Basic, balanced rival game plans. No matchup scouting.',
  'Sixth Man':'Classic rival coaching, the original career experience.',
  'All-Star':'Rivals choose an offensive plan to suit their own lineup.',
  MVP:'Rivals consider lineup strengths and the opponent’s public club style to select a game plan.',
  'Hall of Fame':'Rivals compare more offensive and defensive combinations and choose a well-rounded matchup plan.',
};
export function careerDifficulty(value:unknown):CareerDifficulty {
  return careerDifficulties.find(v=>v===value)??defaultCareerDifficulty;
}
const balanced:TacticalSettings={pace:'Balanced',offensiveFocus:'Balanced',defensiveStyle:'Man-to-Man',reboundingFocus:'Balanced',usageFocus:'Balanced'};
type Profile={ shooting:number; inside:number; handle:number; pass:number; perimeter:number; rim:number; offBoard:number; defBoard:number; speed:number; strength:number; fatigue:number; guard:number; big:number; overall:number; star:number };
function profile(team:Team,rotation:RotationPlan):Profile {
  const ratings=new Map(team.roster.map(p=>{
    const s=playerSkills(p),d=detailedSkills(p,s);
    return [p.id,{shooting:(s.corner+s.above)/2,inside:(s.finish+s.paint)/2,handle:s.handle,pass:s.pass,perimeter:s.perimeter,rim:s.protect,offBoard:s.offensiveBoard,defBoard:s.defensiveBoard,speed:(d.speedOffBall+d.acceleration+d.lateral)/3,strength:d.strength,fatigue:p.fatigue??0,overall:p.overall}];
  }));
  const avg=(key:keyof NonNullable<ReturnType<typeof ratings.get>>)=>rotationAverage(team,rotation,p=>ratings.get(p.id)?.[key]??70);
  const active=team.roster.filter(p=>(rotation.find(r=>r.playerId===p.id)?.minutes??0)>0);
  const group=(positions:string[])=>{
    const list=active.filter(p=>positions.includes(p.position));
    const weight=list.reduce((n,p)=>n+(rotation.find(r=>r.playerId===p.id)?.minutes??0),0);
    return weight?list.reduce((n,p)=>n+p.overall*(rotation.find(r=>r.playerId===p.id)?.minutes??0),0)/weight:avg('overall');
  };
  return {shooting:avg('shooting'),inside:avg('inside'),handle:avg('handle'),pass:avg('pass'),perimeter:avg('perimeter'),rim:avg('rim'),offBoard:avg('offBoard'),defBoard:avg('defBoard'),speed:avg('speed'),strength:avg('strength'),fatigue:avg('fatigue'),overall:avg('overall'),star:Math.max(avg('overall'),...active.map(p=>p.overall)),guard:group(['PG','SG','SF']),big:group(['PF','C'])};
}
/** Opponent estimates use the public club identity and registered positions only.
 * The CPU never reads the managed player's actual tactical selections, precise attributes, fatigue or planned minutes. */
function opponentProfile(team:Team):Profile {
  const style=team.playStyle.toLowerCase(), rep=72+Math.max(-6,Math.min(6,(team.reputation-72)*.15));
  const behind=/defen|protect|rebound|paint|post/.test(style);
  const perimeter=/three|spacing|passing/.test(style);
  const running=/fast|transition|tempo|pressure/.test(style);
  const creator=/star|passing|half court/.test(style);
  const big=team.roster.filter(p=>p.position==='PF'||p.position==='C').length / Math.max(1,team.roster.length)>.4;
  return {shooting:rep+(perimeter?6:0),inside:rep+(behind||big?5:0),handle:rep+(creator||running?3:0),pass:rep+(creator?4:0),
    perimeter:rep+(running?3:0),rim:rep+(behind?6:0),offBoard:rep+(behind||big?4:0),defBoard:rep+(behind||big?4:0),
    speed:rep+(running?6:0),strength:rep+(behind?4:0),fatigue:0,guard:rep,big:rep,overall:rep,star:rep};
}
const mean=(a:number,b:number)=>(a+b)/2;
/** A coaching heuristic, not win probability or a game outcome. No match RNG, no hidden tactical instructions. */
function score(t:TacticalSettings,own:Profile,opp:Profile,counter:boolean) {
  const other=counter?opp:{...opp,shooting:72,inside:72,handle:72,pass:72,perimeter:72,rim:72,offBoard:72,defBoard:72,speed:72,overall:72};
  const attack=t.offensiveFocus==='Three-Point Heavy'?(own.shooting-72)*.18+(72-other.perimeter)*.065+(other.rim-72)*.045:
    t.offensiveFocus==='Inside'?(own.inside-72)*.18+(72-other.rim)*.075:
    t.offensiveFocus==='Transition'?(mean(own.speed,mean(own.handle,own.pass))-72)*.16+(72-other.speed)*.065:
    (mean(own.inside,own.shooting)-72)*.1+.3;
  const defend=t.defensiveStyle==='Press'?(mean(own.perimeter,own.speed)-72)*.13+(72-other.handle)*.1-(own.fatigue/100)*1.2:
    t.defensiveStyle==='Zone'?(own.rim-72)*.11+(other.inside-other.shooting)*.055+(72-other.shooting)*.045:
    (mean(own.rim,own.perimeter)-72)*.085+.25;
  const pace=t.pace==='Fast'?(own.speed-72)*.08-(own.fatigue/100)*1.1+(own.overall-other.overall)*.045:
    t.pace==='Slow'?(own.handle-72)*.035+(other.overall-own.overall)*.045+.1:.3;
  const boards=t.reboundingFocus==='Crash Boards'?(own.offBoard-other.defBoard)*.08-(other.speed-72)*.045:
    t.reboundingFocus==='Get Back'?(other.speed-72)*.075+(72-own.offBoard)*.035:.25;
  const usage=t.usageFocus==='Star Player'?(own.star-own.overall-7)*.08:t.usageFocus==='Guards'?(own.guard-own.overall)*.12:t.usageFocus==='Bigs'?(own.big-own.overall)*.12:.15;
  return attack+defend+pace+boards+usage;
}
const offence: TacticalSettings['offensiveFocus'][]=['Balanced','Transition','Inside','Three-Point Heavy'];
const defences:TacticalSettings['defensiveStyle'][]=['Man-to-Man','Zone','Press'];
const paces:TacticalSettings['pace'][]=['Balanced','Slow','Fast'];
const rebounds:TacticalSettings['reboundingFocus'][]=['Balanced','Get Back','Crash Boards'];
const usage:TacticalSettings['usageFocus'][]=['Balanced','Guards','Bigs','Star Player'];
const best=<T,>(values:readonly T[],quality:(v:T)=>number):T=>values.reduce((a,b)=>quality(b)>quality(a)+1e-9?b:a);
export function careerCpuTactics(level:unknown,team:Team,opponent:Team,rotation?:RotationPlan|null):TacticalSettings {
  const difficulty=careerDifficulty(level);
  if(difficulty==='Sixth Man')return {...defaultTactics}; // Includes old saves with no difficulty field.
  if(difficulty==='Rookie')return {...balanced};
  const ownRotation=resolveGameRotation(team,rotation);
  const own=profile(team,ownRotation),opp=opponentProfile(opponent);
  if(difficulty==='All-Star'){
    // Lineup-aware offence only; defence, usage and rebounding remain basic.
    const candidates=offence.map(offensiveFocus=>({...balanced,offensiveFocus}));
    return {...best(candidates,t=>score(t,own,opp,false))};
  }
  // Higher tiers use only actual roster data, not a user's selected tactics nor the live random stream.
  const mvpCandidates=offence.flatMap(offensiveFocus=>defences.map(defensiveStyle=>({...balanced,offensiveFocus,defensiveStyle})));
  let choice = {...best(mvpCandidates,t=>score(t,own,opp,true))};
  if(difficulty==='Hall of Fame'){
    // All plan dimensions, including fatigue/risk and team role balance, are considered.
    const candidates=offence.flatMap(offensiveFocus=>defences.flatMap(defensiveStyle=>paces.map(pace=>({...balanced,offensiveFocus,defensiveStyle,pace}))));
    choice={...best([choice,...candidates],t=>score(t,own,opp,true))};
    choice={...choice,reboundingFocus:best(rebounds,reboundingFocus=>score({...choice,reboundingFocus},own,opp,true))};
    choice={...choice,usageFocus:best(usage,usageFocus=>score({...choice,usageFocus},own,opp,true))};
    const order=choice.offensiveFocus==='Inside'?['High Pick-and-Roll','Early Outlet','Corner Kickout'] as const:
      choice.offensiveFocus==='Three-Point Heavy'?['Corner Kickout','High Pick-and-Roll','Early Outlet'] as const:
      choice.offensiveFocus==='Transition'?['Early Outlet','High Pick-and-Roll','Corner Kickout'] as const:legacySetPlays;
    const fit=order.find(play=>findPlayPair(play,team.roster,choice,ownRotation));
    if(fit)choice={...choice,setPlay:fit};
  }
  return choice;
}
