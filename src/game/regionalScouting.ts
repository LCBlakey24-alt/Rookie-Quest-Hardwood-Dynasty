import { leagueForClub, competitions, type LeagueKey } from '../data/competitions';
import type { PublicRecruitmentLine } from './publicRecruitment';
import { leaguePrestige } from './leaguePrestige';
import { currentScoutingEstimate } from './scoutingEvidence';
import { scoutAssessment, type ScoutAssessment } from './scoutAssessment';
import { ownerScoutingGrant } from './ownerFinance';
import type { CareerHistory } from '../types/careerSave';
import type { Nation, Player, Position, Team } from '../types/basketball';
import type { StaffDepartment } from './staffDepartment';
import type { StaffMember } from './staffManagement';
import { calculateStaffBudget } from './staffManagement';
import { recruitmentScouts, scoutReportArrived, type ScoutReport } from './recruitment';
import type { GMClock } from './gmCommunications';
import type { TransferClub } from './transferWorld';
import {observeAttributes,regionalAttributeKeys,physicalObservation,type AttributeBand,type PhysicalObservation} from './scoutingAttributes';
import { getPlayerContract, getTeamAnnualWages } from './contracts';
import { transferAsk } from './transferAgents';
import { hasScoutBrief, validateScoutBrief, scoutBriefEvidence, type ScoutBrief, type BriefEvidence } from './regionalScoutBrief';

export const continents = ['Europe', 'North America', 'South America', 'Asia', 'Oceania', 'Africa'] as const;
export type ScoutContinent = typeof continents[number];
export const scoutingWeeks = [1, 2, 4, 8] as const;
export type ScoutingWeeks = typeof scoutingWeeks[number];
const byContinent: Partial<Record<Nation, ScoutContinent>> = {
  'United States':'North America', Canada:'North America', Brazil:'South America', Argentina:'South America',
  China:'Asia', Japan:'Asia', 'South Korea':'Asia', Australia:'Oceania', 'New Zealand':'Oceania',
};
export const continentForNation = (nation: Nation): ScoutContinent => byContinent[nation] ?? 'Europe';
export type RegionalFinding = { playerId: string; clubId: string; name: string; club: string; age: number; position: Position; low: number; high: number; role: string; category?: string; annualWage?: number; estimatedFee?: number; attributes?:AttributeBand[]; physical?:PhysicalObservation; briefEvidence?:BriefEvidence; assessment?:ScoutAssessment };
export type RegionalScoutMission = {
  id: string; clubId: string; season: number; scoutId: string; scout: string; country: Nation;
  weeks: ScoutingWeeks; startDay: number; dueDay: number; wages: number; travel: number;
  quality: number; brief?:ScoutBrief; findings?: RegionalFinding[]; completedDay?: number;
};
export function missionsFor(history: CareerHistory, clubId: string): RegionalScoutMission[] {
  return (Array.isArray(history.regionalScouting) ? history.regionalScouting : [])
    .filter(m => m?.clubId === clubId && typeof m.id === 'string' && Number.isSafeInteger(m.startDay) && Number.isSafeInteger(m.dueDay)
      && m.dueDay > m.startDay && Number.isFinite(m.wages) && Number.isFinite(m.travel) && m.wages >= 0 && m.travel >= 0);
}
export function scoutingCountries(world: readonly TransferClub[], teamId: string): Nation[] {
  return [...new Set(world.filter(entry => entry.club.id !== teamId).map(entry => entry.club.nation))].sort();
}
/** An earmarked scouting operations allowance: supplements, not existing base payroll. */
export function scoutingAllowance(team: Team, history: CareerHistory, season: number) {
  const ownerGrant = ownerScoutingGrant(history, team.id, season);
  const limit = Math.round(calculateStaffBudget(team).annualBudget * .15 / 100) * 100 + ownerGrant;
  const committed = missionsFor(history, team.id).filter(m => m.season === season).reduce((sum, m) => sum + m.wages + m.travel, 0);
  return { limit, committed, remaining: Math.max(0, limit - committed), ownerGrant };
}
export function scoutTripCost(team: Team, scout: StaffMember, country: Nation, weeks: ScoutingWeeks) {
  const wages = Math.ceil(scout.salary * .5 / 52 * weeks / 10) * 10;
  const travel = team.nation === country ? 100 + 75 * weeks : continentForNation(team.nation) === continentForNation(country) ? 500 + 175 * weeks : 1300 + 300 * weeks;
  return { wages, travel, total: wages + travel };
}
export function regionalScoutQuote(args: { team: Team; history: CareerHistory; department?: StaffDepartment; world: readonly TransferClub[]; country: Nation; scoutId: string; weeks: ScoutingWeeks; season: number; today: number; busy?: boolean; brief?:ScoutBrief }) {
  const { team, history, department, world, country, scoutId, weeks, season, today, busy } = args;
  if(!validateScoutBrief(args.brief))return {ok:false as const,reason:'Check the scouting brief ranges and positions.'};
  const scout = recruitmentScouts(department).find(s => s.id === scoutId);
  if (!scout || !scoutingWeeks.includes(weeks) || !scoutingCountries(world, team.id).includes(country) || !Number.isSafeInteger(today) || !Number.isSafeInteger(season) || season < 1) return { ok:false as const, reason:'Choose an available scout, a represented country and a valid duration.' };
  const cost = scoutTripCost(team, scout, country, weeks);
  const allowance = scoutingAllowance(team, history, season);
  const dueDay = today + weeks * 7;
  const occupied = missionsFor(history, team.id).some(m => m.scoutId === scoutId && m.completedDay === undefined);
  const reason = busy ? 'Finish the current match before booking a scouting trip.' : occupied ? 'This scout is already on assignment.' : cost.total > allowance.remaining ? 'The trip exceeds the remaining scouting allowance.' : undefined;
  return { ok:!reason, reason, scout, cost, allowance, dueDay };
}
export function launchRegionalScout(args: Parameters<typeof regionalScoutQuote>[0]): CareerHistory {
  const q = regionalScoutQuote(args);
  if (!q.ok || !('scout' in q) || !q.scout || !q.cost || !q.dueDay) return args.history;
  const m: RegionalScoutMission = { id:`${args.team.id}:${args.today}:${q.scout.id}`, clubId:args.team.id, season:args.season,
    scoutId:q.scout.id, scout:q.scout.name, country:args.country, weeks:args.weeks, startDay:args.today, dueDay:q.dueDay,
    wages:q.cost.wages, travel:q.cost.travel, quality:Math.round((q.scout.scouting + q.scout.evaluation) / 2),
    ...(hasScoutBrief(args.brief)?{brief:{...args.brief}}:{}) };
  return { ...args.history, regionalScouting:[...(args.history.regionalScouting ?? []),m] };
}
function noise(key: string, span: number) {
  let n=0; for (const c of key) n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;
  return (n % (2*span+1))-span;
}
const ratingBand = (player: Player, width: number, key: string) => {
  const drift = noise(key, Math.max(1,Math.floor(width / 3)));
  const middle = player.overall + drift;
  return { low:Math.max(25,Math.min(99,middle-width)), high:Math.max(25,Math.min(99,middle+width)) };
};
export function settleRegionalScouts(history: CareerHistory, clubId: string, today: number, world: readonly TransferClub[]): CareerHistory {
  if (!Number.isSafeInteger(today) || !missionsFor(history,clubId).some(m=>m.completedDay===undefined && m.dueDay<=today)) return history;
  const missions = (history.regionalScouting ?? []).map(m=>{
    if (m.clubId!==clubId || m.completedDay!==undefined || m.dueDay>today) return m;
    const radius=Math.max(2,Math.round((100-m.quality)/4)+5-Math.floor(m.weeks/2));
    const players=world.filter(e=>e.club.nation===m.country && e.club.id!==clubId).flatMap(e=>e.club.roster.filter(p=>!p.loan && !p.nextSeasonContract).map(player=>({player,club:e.club})));
    const managed=world.find(entry=>entry.club.id===clubId)?.club;
    const reference=managed ? Math.max(1000,getTeamAnnualWages(managed)/Math.max(1,managed.roster.length)) : 50000;
    const scored=players.flatMap(row=>{
      const deal=getPlayerContract(row.player,row.club);
      if(deal.annualWage<=0||deal.yearsRemaining<1)return [];
      const evidence=m.brief?scoutBriefEvidence(row.player,deal.annualWage,m.weeks,m.brief):undefined;
      if(m.brief&&!evidence)return [];
      const fee=transferAsk(row.player,row.club,'permanent');
      const rank=row.player.overall+noise(m.id+row.player.id,Math.max(3,15-Math.floor(m.quality/8)));
      const cost=deal.annualWage+fee, value=rank-19*Math.log2(1+cost/reference);
      return [{...row,rank,value,wage:deal.annualWage,fee,cost,evidence}];
    });
    type Candidate=typeof scored[number];
    const seen=new Set<string>(), selected:{row:Candidate;category:string}[]=[];
    const cap=Math.min(12,m.weeks*3,scored.length);
    function pick(category:string,filter:(r:Candidate)=>boolean,compare:(a:Candidate,b:Candidate)=>number){
      if(selected.length>=cap)return;
      const row=scored.filter(r=>!seen.has(r.player.id)&&filter(r)).sort((a,b)=>(a.evidence?.status==='possible'?1:0)-(b.evidence?.status==='possible'?1:0)||compare(a,b)||a.player.id.localeCompare(b.player.id))[0];
      if(row){seen.add(row.player.id);selected.push({row,category});}
    }
    const byCost=(a:Candidate,b:Candidate)=>a.cost-b.cost||b.rank-a.rank;
    const byValue=(a:Candidate,b:Candidate)=>b.value-a.value||byCost(a,b);
    const byPotential=(a:Candidate,b:Candidate)=>(b.value+b.player.potential*.2)-(a.value+a.player.potential*.2);
    // Even a short report includes an affordable/value route and different
    // stages of a career, not only the highest overall-rated stars.
    pick('Low-cost target',()=>true,byCost);
    pick('Young prospect',r=>r.player.age<=22,byPotential);
    pick('Experienced player',r=>r.player.age>=29,byValue);
    pick('Prime-age rotation',r=>r.player.age>=23&&r.player.age<=28,byValue);
    pick('Value target',()=>true,byValue);
    pick('Standout',()=>true,(a,b)=>b.rank-a.rank);
    while(selected.length<cap){const before=selected.length;pick('Value target',()=>true,byValue);if(selected.length===before)break;}
    const findings: RegionalFinding[]=selected.map(({row:{player,club,wage,fee,evidence},category})=>{
      const attributes=observeAttributes(player,regionalAttributeKeys(player,m.weeks),radius+2,m.id+player.id);
      const assessment=scoutAssessment(attributes,m.quality,undefined,managed?.roster,player);
      return ({playerId:player.id, clubId:club.id, name:player.name, club:club.name, age:player.age, position:player.position,...ratingBand(player,radius,m.id+player.id),role:player.archetype,category,annualWage:wage,estimatedFee:fee,
      attributes, assessment,
      ...(m.weeks>=4?{physical:physicalObservation(player)}:{}),...(evidence?{briefEvidence:evidence}:{})})});
    return {...m, findings, completedDay:today};
  });
  return {...history,regionalScouting:missions};
}
export type PublicFamiliarity = 'unknown'|'registered'|'known'|'star';
function currentLeagueRegistration(player:Player,club?:Team,league?:LeagueKey) {
  // Explicit league comes from the current world registration; without it,
  // a club must be a recognised stock competition member, not a guessed label.
  return !!club && club.roster.some(row=>row.id===player.id) &&
    (league!==undefined || competitions[leagueForClub(club.id)].teams.some(t=>t.id===club.id));
}
const recentPublicLines=(player:Player,lines:readonly PublicRecruitmentLine[],season:number)=>lines.filter(line=>line.playerId===player.id&&line.season>=season-2&&line.season<=season&&line.games>0&&line.minutes>0);
/** Registered professional players have a basic public footprint. Fame requires
 * actual playing evidence or exceptional public club context; hidden abilities,
 * potential, health and private wages never establish that footprint. */
export function publicFamiliarity(player:Player,club:Team|undefined,lines:readonly PublicRecruitmentLine[],season:number,league?:LeagueKey):PublicFamiliarity {
  const registered=currentLeagueRegistration(player,club,league);
  const recent=recentPublicLines(player,lines,season);
  const games=recent.reduce((n,line)=>n+line.games,0),minutes=recent.reduce((n,line)=>n+line.minutes,0),points=recent.reduce((n,line)=>n+line.points,0);
  const competition=league??(club?leagueForClub(club.id):recent[0]?leagueForClub(recent[0].teamId):undefined);
  const regular=games>=4&&minutes/games>=15;
  const standout=games>=5&&minutes/games>=23&&points/games>=15;
  if(regular&&(competition==='NABL'&&games>=8||standout&&((club?.reputation??0)>=68||games>=12)))return 'star';
  if(regular)return 'known';
  if(registered&&player.role==='Starter'&&(club?.reputation??0)>=85&&competition==='NABL')return 'known';
  return registered?'registered':'unknown';
}
/** A contextual range, NOT a reading of the hidden overall. The role and
 * fictional league strength indicate likely opposition, not talent. A low
 * ceiling/floor is deliberately broad: elite newcomers and weak public stars
 * remain possible. Domestic familiarity and recorded coverage reduce width. */
function publicContextBand(level:PublicFamiliarity,player:Player,club:Team|undefined,lines:readonly PublicRecruitmentLine[],season:number,league:LeagueKey|undefined,managedClubId:string) {
  if(level==='unknown')return undefined;
  const recent=recentPublicLines(player,lines,season), competition=league??(club?leagueForClub(club.id):recent[0]?leagueForClub(recent[0].teamId):undefined);
  const prestige=competition?leaguePrestige[competition]:60;
  const domestic=competition===leagueForClub(managedClubId);
  const exposure=level==='star'?12:level==='known'?6:0;
  const role=currentLeagueRegistration(player,club,league)?player.role:undefined;
  const starter=role==='Starter'?4:0;
  // Academy/prospect, very low exposure and foreign registrations start wider.
  // No hidden injury field changes the public estimate; a public lack of minutes
  // is the only relevant signal of low visibility.
  const lowExposure=role==='Prospect'||recent.reduce((n,l)=>n+l.minutes,0)<60;
  const centre=52+Math.round((prestige-60)*.16)+starter;
  const width=37-exposure-(domestic?3:0)+(lowExposure?7:0);
  return {low:Math.max(25,Math.min(45,centre-width)),high:Math.min(99,Math.max(90,centre+width))};
}
type PublicAttributeBand=AttributeBand&{source:string};
/** Broad performance proxies use only actual public stat categories. Assists
 * do not measure passing exactly; total rebounds do not distinguish either end;
 * combined three-point percentages never imply precise location ratings. */
function publicPerformanceBands(player:Player,lines:readonly PublicRecruitmentLine[],season:number):PublicAttributeBand[] {
  const recent=recentPublicLines(player,lines,season),games=recent.reduce((n,l)=>n+l.games,0),minutes=recent.reduce((n,l)=>n+l.minutes,0);
  if(games<4||minutes<60)return [];
  const range=(key:AttributeBand['key'],centre:number,width:number,source:string):PublicAttributeBand=>{
    const mid=Math.max(40,Math.min(85,Math.round(centre)));
    return {key,low:Math.max(25,mid-width),high:Math.min(99,mid+width),source};
  };
  const assist=recent.reduce((n,l)=>n+l.assists,0)*36/minutes,reb=recent.reduce((n,l)=>n+l.rebounds,0)*36/minutes;
  const width=minutes>=300?24:30;
  const result:PublicAttributeBand[]=[range('pass',62+(assist-4)*2,width,'public assist proxy'),range('offensiveBoard',62+(reb-6)*2,width+4,'public total-rebound proxy'),range('defensiveBoard',62+(reb-6)*2,width+4,'public total-rebound proxy')];
  const sample=recent.reduce((sum,l)=>({made:sum.made+(l.shootingSample?.threesMade??0),attempts:sum.attempts+(l.shootingSample?.threes??0)}),{made:0,attempts:0});
  if(sample.attempts>=20&&sample.made>=0&&sample.made<=sample.attempts){
    const centre=62+(sample.made/sample.attempts-.33)*80;
    result.push(range('corner',centre,width+3,'public combined 3P proxy'),range('above',centre,width+3,'public combined 3P proxy'));
  }
  return result;
}
export type RecruitmentKnowledge = { publicLevel:PublicFamiliarity; publicOverall?:{low:number;high:number}; publicAttributes:PublicAttributeBand[]; publicSource?:string; level:PublicFamiliarity|'scouted'; overall?: {low:number;high:number}; role?:string; author?:string; reports: ScoutReport[] };
/** Contextual public familiarity never reads exact external attributes. A free
 * agent can retain recent recorded career evidence even without a current club. */
export function recruitmentKnowledge(player: Player, club: Team|undefined, managedClubId: string, history: CareerHistory, clock: GMClock, lines:readonly PublicRecruitmentLine[]=[], league?:LeagueKey): RecruitmentKnowledge {
  const reports=(Array.isArray(history.recruitmentReports)?history.recruitmentReports:[]).filter(r=>r.playerId===player.id&&scoutReportArrived(r,clock));
  const found=missionsFor(history,managedClubId).filter(m=>m.completedDay!==undefined).sort((a,b)=>(b.completedDay??0)-(a.completedDay??0)).find(m=>m.findings?.some(f=>f.playerId===player.id));
  const finding=found?.findings?.find(f=>f.playerId===player.id);
  const own=club?.id===managedClubId;
  const level=own?'star':publicFamiliarity(player,club,lines,clock.season,league);
  const publicBand=publicContextBand(level,player,club,lines,clock.season,league,managedClubId);
  // Public performance proxies use covered categories only; detailed or
  // unobserved abilities remain unknown until scouting.
  const publicAttributes=level==='unknown'||level==='registered'?[]:publicPerformanceBands(player,lines,clock.season);
  const registered=currentLeagueRegistration(player,club,league);
  const publicRole=own?player.archetype:registered?player.role:undefined;
  const publicSource=level==='registered'?'Registration context':level==='known'||level==='star'?'Public career context':undefined;
  const background={publicLevel:level,publicOverall:publicBand,publicAttributes,publicSource};
  // Use the very same current evidence as the player profile. Old reports
  // do not masquerade as a new current estimate on the transfer desk.
  const currentRegional=missionsFor(history,managedClubId).filter(m=>m.season===clock.season&&m.completedDay!==undefined).flatMap(m=>m.findings?.filter(f=>f.playerId===player.id).map(f=>({band:{low:f.low,high:f.high},author:m.scout}))??[]);
  const currentNamed=reports.filter(r=>r.season===clock.season&&r.overallBand).map(r=>({band:r.overallBand!,author:r.author}));
  const evidence=[...currentRegional,...currentNamed], merged=currentScoutingEstimate(evidence.map(e=>e.band),publicBand);
  const overall=merged?{low:merged.low,high:merged.high}:undefined;
  const author=evidence.length>1?'Multiple observations':evidence[0]?.author;
  if(finding)return {...background,level:'scouted',overall,role:finding.role,author,reports};
  if(reports.length)return {...background,level:'scouted',overall,role:reports[0].background?.role??publicRole,author,reports};
  return {...background,level,overall,role:publicRole,reports};
}
