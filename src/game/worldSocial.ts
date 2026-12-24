import type { StaffMember } from './staffManagement';
import { roleFit } from './staffRatings';
import type { CareerHistory } from '../types/careerSave';
import type { Team } from '../types/basketball';
import type { SimulatedGameResult, PlayerBoxScore } from './simulateGame';
import { seededDrawKey } from './competitionRules';

export type SocialStory = { id:string; season:number; fixtureId?:string; kind:'rivalry'|'social'|'opinion'|'performance'|'inquiry'|'official'|'rumour'; clubId?:string; quality?:number; supporterImpact?:number; title:string; body:string; author:string; reply?:{author:string;body:string}; playerIds?:string[] };
export type PlayerRivalry = { a:string; b:string; aName:string; bName:string; intensity:number; startedSeason:number; lastSeason:number; meetings:number };
export type WorldSocialState = { season:number; settled:string[]; rivals:PlayerRivalry[]; stories:SocialStory[] };
const pairKey=(a:string,b:string)=>[a,b].sort().join('|');
const clamp=(v:number)=>Math.max(1,Math.min(99,v));
export function socialState(history:Pick<CareerHistory,'worldSocial'>):WorldSocialState {
  const state=history.worldSocial;
  if(!state||!Array.isArray(state.rivals)||!Array.isArray(state.stories)||!Array.isArray(state.settled))return {season:0,settled:[],rivals:[],stories:[]};
  return {...state,rivals:state.rivals.filter(r=>r&&typeof r.a==='string'&&typeof r.b==='string'&&r.a!==r.b&&Number.isInteger(r.intensity)&&r.intensity>=1&&r.intensity<=5)};
}
export function rivalriesFor(history:Pick<CareerHistory,'worldSocial'>,ids:ReadonlySet<string>){return socialState(history).rivals.filter(r=>ids.has(r.a)||ids.has(r.b));}
export function teamRivalries(history:Pick<CareerHistory,'worldSocial'>,team:Team){const ids=new Set(team.roster.map(p=>p.id));return socialState(history).rivals.filter(r=>ids.has(r.a)&&ids.has(r.b));}
/** A real selection/trade objection only for severe unresolved hostility. */
export function rivalryTradeObjection(history:Pick<CareerHistory,'worldSocial'>,playerId:string,buyer:Team){
 const ids=new Set(buyer.roster.map(p=>p.id));const pair=socialState(history).rivals.find(r=>r.intensity>=4&&((r.a===playerId&&ids.has(r.b))||(r.b===playerId&&ids.has(r.a))));
 return pair ? `The player is unwilling to join while their unresolved rival ${pair.a===playerId?pair.bName:pair.aName} is at the club.` : undefined;
}
/** Pregame chemistry influences existing morale-weighted attributes, not fabricated box-score bonuses. */
export function applyRivalryChemistry(team:Team,history:Pick<CareerHistory,'worldSocial'>):Team {
 const rivals=teamRivalries(history,team);if(!rivals.length)return team;
 const penalty=new Map<string,number>();for(const r of rivals){penalty.set(r.a,Math.min(3,(penalty.get(r.a)??0)+Math.ceil(r.intensity/2)));penalty.set(r.b,Math.min(3,(penalty.get(r.b)??0)+Math.ceil(r.intensity/2)));}
 return {...team,roster:team.roster.map(p=>penalty.has(p.id)?{...p,morale:clamp(p.morale-penalty.get(p.id)!)}:p)};
}
const participants=(rows:PlayerBoxScore[]|undefined)=> (rows??[]).filter(p=>typeof p.playerId==='string'&&p.minutes>=10);
export function settleWorldSocial(history:CareerHistory,result:SimulatedGameResult,season:number,fixtureId:string,seed:number,clubs?:{home:Team;away:Team;managedId:string;staff:StaffMember[]}):CareerHistory {
 const old=socialState(history);const id=`${season}:${fixtureId}`;if(old.season===season&&old.settled.includes(id))return history;
 const settled=old.season===season?[...old.settled,id]:[id];
 let rivals=[...old.rivals];const stories:SocialStory[]=[];
 const h=participants(result.homeBoxScore),a=participants(result.awayBoxScore),home=new Map(h.map(p=>[p.playerId,p])),away=new Map(a.map(p=>[p.playerId,p]));
 const draw=(key:string)=>seededDrawKey(`${seed}:${season}:${fixtureId}`,key);
 const story=(kind:SocialStory['kind'],key:string,title:string,body:string,author:string,reply?:SocialStory['reply'],playerIds?:string[])=>stories.push({id:`${id}:${key}`,season,fixtureId,kind,title,body,author,reply,playerIds});
 const order=(rows:PlayerBoxScore[])=>[...rows].sort((x,y)=>y.points+y.rebounds+y.assists-x.points-x.rebounds-x.assists||x.playerId.localeCompare(y.playerId));
 const topH=order(h)[0],topA=order(a)[0];const margin=Math.abs(result.homeScore-result.awayScore);
 if(topH&&topA&&margin<=7&&draw('new-rivalry')%5===0){
   const k=pairKey(topH.playerId,topA.playerId);
   if(!rivals.some(r=>pairKey(r.a,r.b)===k)){
     rivals.push({a:topH.playerId,b:topA.playerId,aName:topH.playerName,bName:topA.playerName,intensity:2,startedSeason:season,lastSeason:season,meetings:0});
     story('social','new-rivalry','A new on-court rivalry',`Next time, it's personal. See you on the court.`,topH.playerName,{author:topA.playerName,body:'Good. Bring your best.'},[topH.playerId,topA.playerId]);
   }
 }
 for(const r of rivals){
   const x=home.get(r.a)??away.get(r.a),y=home.get(r.b)??away.get(r.b);if(!x||!y)continue;
   const opposed=x.teamId!==y.teamId;const heat=draw('rival:'+pairKey(r.a,r.b));
   if(opposed){
     const winner=x.teamId===result.winnerTeamId?x:y, loser=winner===x?y:x;
     const increased=margin<=5&&heat%3===0, cooled=heat%11===0;
     const intensity=Math.max(1,Math.min(5,r.intensity+(increased?1:cooled?-1:0)));
     const next={...r,intensity,lastSeason:season,meetings:r.meetings+1};rivals=rivals.map(v=>v===r?next:v);
     story('social','match:'+pairKey(r.a,r.b),'Rivals trade words',`A win speaks louder than any post. ${winner.points} points tonight.`,winner.playerName,{author:loser.playerName,body:'Remember this when we meet again.'},[r.a,r.b]);
     if(intensity>=4&&heat%4===0)story('rivalry','confrontation:'+pairKey(r.a,r.b),'Heated post-match confrontation',`${r.aName} and ${r.bName} exchanged heated words after the final buzzer. Staff intervened; no official sanction has been issued.`, 'League Desk',undefined,[r.a,r.b]);
   }else if(r.intensity>=3&&heat%4===0){
     story('social','teammates:'+pairKey(r.a,r.b),'Tension in the locker room','We need to play together, not for ourselves.',x.playerName,{author:y.playerName,body:'Take it up with the team, not online.'},[r.a,r.b]);
   }
 }
 if(clubs) for(const club of [clubs.home,clubs.away]){
   const staff=club.id===clubs.managedId?clubs.staff.filter(s=>s.role==='Media Officer'||s.role==='Communications Director'):[];
   const quality=club.id===clubs.managedId?Math.min(99,Math.max(48,...staff.map(s=>roleFit(s,s.role).score))+Math.max(0,staff.length-1)*4):Math.min(88,55+Math.floor(club.reputation/4));
   const won=result.winnerTeamId===club.id,side=club.id===result.homeTeamId?h:a;
   const leader=order(side)[0],other=club.id===result.homeTeamId?clubs.away:clubs.home;
   const us=club.id===result.homeTeamId?result.homeScore:result.awayScore,them=club.id===result.homeTeamId?result.awayScore:result.homeScore;
   const styles=['Our people. Our team.','Back at it together.','One game at a time.'];
   const message=quality>=72?`FINAL | ${club.name} ${us}–${them} ${other.name}. ${won?'A huge team effort.':'Not the result we wanted. We regroup.'}${leader?` ${leader.playerName}: ${leader.points} PTS, ${leader.rebounds} REB, ${leader.assists} AST.`:''} ${styles[seededDrawKey(club.id,'club-voice')%styles.length]} #${club.shortName}`:`Final score: ${us}–${them}. ${won?'Win.':'Loss.'}`;
   stories.push({id:`${id}:official:${club.id}`,season,fixtureId,kind:'official',author:`${club.name} · Official`,title:won?'Full time · Victory':'Full time · Defeat',body:message,clubId:club.id,quality,supporterImpact:quality>=80?2:quality>=70?1:won?0:-1});
 }
 const top=order([...h,...a])[0];if(top&&top.points>=25)story('performance','standout','Big scoring night',`${top.playerName} logged ${top.points} points, ${top.rebounds} rebounds and ${top.assists} assists for ${top.teamName}.`,'Basketball Wire',undefined,[top.playerId]);
 const quiet=[...h,...a].filter(p=>p.minutes>=22&&p.points<=4).sort((x,y)=>x.points-y.points||y.minutes-x.minutes||x.playerId.localeCompare(y.playerId))[0];
 if(quiet&&draw('critics')%3===0)story('opinion','critics','Analyst: a quiet offensive night',`${quiet.playerName} scored ${quiet.points} points in ${quiet.minutes} minutes. In my view the club needs better shot creation; the box score alone does not tell the whole story.`,'Morgan Ellis · Courtside Analysis',undefined,[quiet.playerId]);
 if(h.length&&a.length&&draw('integrity')%180===0)story('inquiry','inquiry','League opens routine integrity review','The fictional league is reviewing reports of unusual betting activity around this fixture. No player or club has been found responsible and no penalty has been issued.','League Integrity Office');
 return {...history,worldSocial:{season,settled,rivals:rivals.slice(-450),stories:[...stories.reverse(),...old.stories].slice(0,240)}};
}
/** Applied only after a newly settled fixture, preserving ordinary post-game condition changes. */
export function rivalryPostgame(team:Team,history:CareerHistory,result:SimulatedGameResult):Team {
 const own=team.id===result.homeTeamId?result.homeBoxScore:result.awayBoxScore;
 const other=team.id===result.homeTeamId?result.awayBoxScore:result.homeBoxScore;
 const mine=new Set(participants(own).map(p=>p.playerId)),theirs=new Set(participants(other).map(p=>p.playerId));
 const delta=new Map<string,number>();for(const r of socialState(history).rivals){
   const id=mine.has(r.a)&&theirs.has(r.b)?r.a:mine.has(r.b)&&theirs.has(r.a)?r.b:undefined;if(id)delta.set(id,Math.max(-3,Math.min(4,(delta.get(id)??0)+(team.id===result.winnerTeamId?Math.min(2,r.intensity):-1))));
 }
 return delta.size?{...team,roster:team.roster.map(p=>delta.has(p.id)?{...p,morale:clamp(p.morale+delta.get(p.id)!)}:p)}:team;
}
/** Staff or manager resolution is bounded and has no immediate reusable morale bonus. */
export function resolveRivalry(history:CareerHistory,team:Team,a:string,b:string,method:'manager'|'staff',ability:number,season:number,game:number):CareerHistory {
 const social=socialState(history);const relation=social.rivals.find(r=>pairKey(r.a,r.b)===pairKey(a,b));
 if(!relation||!teamRivalries(history,team).some(r=>pairKey(r.a,r.b)===pairKey(a,b)))return history;
 const id=`resolution:${team.id}:${season}:${game}:${pairKey(a,b)}`;
 if(social.stories.some(s=>s.id===id))return history;
 const decrease=method==='manager'?1:ability>=75?2:1,next=Math.max(1,relation.intensity-decrease);
 return {...history,worldSocial:{...social,rivals:social.rivals.map(r=>r===relation?{...r,intensity:next}:r),stories:[{id,season,kind:'rivalry' as const,author:'Club statement',title:'Club addresses a player dispute',body:`${method==='manager'?'The manager':'A member of staff'} spoke to the players. The tension has eased.`,playerIds:[a,b]},...social.stories].slice(0,240)}};
}
