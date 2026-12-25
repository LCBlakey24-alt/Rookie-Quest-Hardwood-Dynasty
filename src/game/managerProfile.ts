import type { SimulatedGameResult } from './simulateGame';

export const managerSkills = ['communication','coaching','negotiation'] as const;
export type ManagerSkill = typeof managerSkills[number];
export type ManagerSkills = Record<ManagerSkill, number>;
export const skillLabels: Record<ManagerSkill,string> = {
  communication: 'Communication', coaching: 'Coaching', negotiation: 'Negotiation',
};
export const skillDetails: Record<ManagerSkill,string> = {
  communication: 'Trust from one-to-one player check-ins and challenges. The wrong approach can still upset someone.',
  coaching: 'Attack and defence preparation from offence or defence sessions you lead yourself. Delegated staff sessions are unaffected.',
  negotiation: 'Player asking prices in negotiated contract renewals. Budget, contract and playing-time rules still apply.',
};
export const managerBackgrounds = {
  rookie: { label:'Unknown rookie', detail:'Balanced starting skills; build your reputation on results.', base:{communication:3,coaching:3,negotiation:3} },
  player: { label:'Former player', detail:'Strong with players and on-court preparation; weaker at the negotiating table.', base:{communication:4,coaching:4,negotiation:1} },
  manager: { label:'Established manager', detail:'Organised and persuasive; less experienced at running court sessions.', base:{communication:3,coaching:1,negotiation:5} },
  owner: { label:'Club owner', detail:'Expert business dealings; inexperienced in the dressing room and on court.', base:{communication:1,coaching:2,negotiation:6} },
  custom: { label:'Custom background', detail:'Allocate the same nine starting points; no extra budget advantage.', base:{communication:3,coaching:3,negotiation:3} },
} as const;
export type ManagerBackground = keyof typeof managerBackgrounds;
export const startingPointBudget=9, startingSkillMax=6, skillMax=8, xpPerPoint=60;
const pointCap=managerSkills.length*skillMax-startingPointBudget;
type MatchCredit={clubId:string;fixtureId:string};
export type ManagerProfile={
  version:1; name:string; age:number; background:ManagerBackground; startSeason:number;
  base:ManagerSkills; growth:ManagerSkills; experience:number;
  ledgerSeason:number; credited:MatchCredit[]; lastArchivedSeason:number;
};
export type ManagerSetup={name:string; age:number; background:ManagerBackground; base:ManagerSkills};
const total=(skills:ManagerSkills)=>managerSkills.reduce((sum,key)=>sum+skills[key],0);
const object=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const integer=(v:unknown,lo:number,hi:number):v is number=>Number.isSafeInteger(v)&&Number(v)>=lo&&Number(v)<=hi;
const str=(v:unknown,max:number):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const emptySkills=():ManagerSkills=>({communication:0,coaching:0,negotiation:0});
const background=(v:unknown):v is ManagerBackground=>typeof v==='string'&&Object.hasOwn(managerBackgrounds,v);
const validSkills=(v:unknown,lo:number,hi:number):v is ManagerSkills=>object(v)&&Object.keys(v).length===3&&managerSkills.every(key=>integer(v[key],lo,hi));
const validSetup=(v:unknown):v is ManagerSetup & Record<string,unknown>=>object(v)&&str(v.name,48)&&integer(v.age,18,80)&&background(v.background)
  && (v.background==='rookie'||v.background==='custom'||v.age>=25)
  && validSkills(v.base,1,startingSkillMax)&&total(v.base)===startingPointBudget
  && (v.background==='custom'||managerSkills.every(key=>(v.base as ManagerSkills)[key]===managerBackgrounds[v.background as ManagerBackground].base[key]));

export function createManagerProfile(setup:unknown,season:number):ManagerProfile|undefined {
  if(!validSetup(setup)||!integer(season,1,10000))return;
  return {version:1,name:setup.name.trim(),age:setup.age,background:setup.background,startSeason:season,
    base:{...setup.base},growth:emptySkills(),experience:0,ledgerSeason:season,credited:[],lastArchivedSeason:season-1};
}

/** An optional profile is never silently created by importing older saves.
 * Reject only malformed profile data, leaving the rest of the career intact. */
export function readManagerProfile(v:unknown):ManagerProfile|undefined {
  if(!object(v)||v.version!==1||!validSetup(v)||!integer(v.startSeason,1,10000)
    ||!integer(v.experience,0,10_000_000)||!validSkills(v.growth,0,skillMax-1)
    ||!managerSkills.every(key=>(v.base as ManagerSkills)[key]+(v.growth as ManagerSkills)[key]<=skillMax)
    ||total(v.growth)>Math.min(pointCap,Math.floor(v.experience/xpPerPoint))
    ||!integer(v.ledgerSeason,v.startSeason,10000)||!integer(v.lastArchivedSeason,v.startSeason-1,v.ledgerSeason)
    ||!Array.isArray(v.credited)||v.credited.length>256
    ||!v.credited.every(row=>object(row)&&str(row.clubId,128)&&str(row.fixtureId,256))
    ||new Set(v.credited.map(row=>JSON.stringify([row.clubId,row.fixtureId]))).size!==v.credited.length) return;
  if(v.ledgerSeason===v.lastArchivedSeason&&v.credited.length!==0)return;
  return v as unknown as ManagerProfile;
}
export function profileSkills(profile:unknown):ManagerSkills {
  const p=readManagerProfile(profile);
  return p?Object.fromEntries(managerSkills.map(key=>[key,p.base[key]+p.growth[key]])) as ManagerSkills : {communication:3,coaching:3,negotiation:3};
}
export function availableManagerPoints(profile:unknown) {
  const p=readManagerProfile(profile);
  return p?Math.min(pointCap,Math.floor(p.experience/xpPerPoint))-total(p.growth):0;
}
export function allocatedManagerPoints(profile:ManagerProfile){return total(profile.growth);}
export function managerRank(profile:ManagerProfile){
  const tiers=[[900,'Hall of Fame GM'],[600,'All-Star GM'],[360,'Veteran GM'],[180,'Pro GM'],[60,'Sophomore GM'],[0,'Rookie GM']] as const;
  return tiers.find(([xp])=>profile.experience>=xp)![1];
}
export function allocateManagerPoint(profile:unknown,skill:ManagerSkill,expectedSpent:number):ManagerProfile|undefined {
  const p=readManagerProfile(profile);
  if(!p||!managerSkills.includes(skill)||expectedSpent!==total(p.growth)||availableManagerPoints(p)<=0||p.base[skill]+p.growth[skill]>=skillMax)return;
  return {...p,growth:{...p.growth,[skill]:p.growth[skill]+1}};
}

type Score=Pick<SimulatedGameResult,'homeTeamId'|'awayTeamId'|'homeScore'|'awayScore'|'winnerTeamId'>;
/** Four XP per settled managed fixture, two more for a win. No XP for AI
 * games, merely watching another replay, repeated commits, or UI clicks. */
export function creditManagerFixture(profile:unknown,season:number,clubId:string,fixtureId:string,game:Score):ManagerProfile|undefined {
  const p=readManagerProfile(profile);
  if(!p)return;
  if(!integer(season,p.ledgerSeason,10000)||season<=p.lastArchivedSeason||!str(clubId,128)||!str(fixtureId,256)
    ||!game||!str(game.homeTeamId,128)||!str(game.awayTeamId,128)||game.homeTeamId===game.awayTeamId
    ||![game.homeTeamId,game.awayTeamId].includes(clubId)||!integer(game.homeScore,0,1000)||!integer(game.awayScore,0,1000)
    ||game.homeScore===game.awayScore||game.winnerTeamId!==(game.homeScore>game.awayScore?game.homeTeamId:game.awayTeamId))return p;
  const credited=season===p.ledgerSeason?p.credited:[];
  if(credited.some(row=>row.clubId===clubId&&row.fixtureId===fixtureId)||credited.length>=256)return p;
  return {...p,experience:Math.min(10_000_000,p.experience+4+Number(game.winnerTeamId===clubId)*2),
    ledgerSeason:season,credited:[...credited,{clubId,fixtureId}]};
}
/** Award archive XP exactly once after an actual completed season. This is
 * invoked by archiveCompletedSeason, not when opening the summary screen. */
export function creditManagerSeason(profile:unknown,season:number,champion:boolean):ManagerProfile|undefined {
  const p=readManagerProfile(profile);
  if(!p)return;
  if(!integer(season,p.ledgerSeason,10000)||season<=p.lastArchivedSeason)return p;
  return {...p,experience:Math.min(10_000_000,p.experience+20+(champion?25:0)),ledgerSeason:season,
    lastArchivedSeason:season,credited:[]};
}

/** No profile (or a balanced rookie) has the exact legacy effect. Training
 * improves bounded situational outcomes, not arbitrary win probability. */
export function managerTalkTrust(profile:unknown,baseTrust:number){
  const skill=profileSkills(profile).communication;
  const change=skill<3?-1:skill===3?0:skill<=5?1:2;
  return baseTrust>0?Math.max(0,baseTrust+change):baseTrust<0?Math.min(-1,baseTrust+change):0;
}
export const managerRenewalFactor=(profile:unknown)=>1-(profileSkills(profile).negotiation-3)*.012;
export const managerCoachingPractice=(profile:unknown)=>.75+(profileSkills(profile).coaching-3)*.08;

export function defaultNewProfile(season=1){
  return createManagerProfile({name:'New Manager',age:35,background:'rookie',base:{...managerBackgrounds.rookie.base}},season)!;
}
