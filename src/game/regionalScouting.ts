import { leagueForClub, competitions, type LeagueKey } from '../data/competitions';
import type { PublicRecruitmentLine } from './publicRecruitment';
import { currentScoutingEstimate } from './scoutingEvidence';
import { coreAttributeKeys } from './scoutingAttributes';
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
import { getPlayerContract, getTeamAnnualWages, publicRegisteredContract } from './contracts';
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
export type PublicFamiliarity = 'unknown'|'known'|'star';
const wageMedians = new Map<LeagueKey,number>();
function leagueMedianWage(league:LeagueKey) {
  const cached=wageMedians.get(league);if(cached!==undefined)return cached;
  const wages=competitions[league].teams.flatMap(team=>team.roster.map(player=>publicRegisteredContract(player,team)?.annualWage)).filter((n):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0).sort((a,b)=>a-b);
  const median=wages[Math.floor(wages.length/2)]??Infinity;wageMedians.set(league,median);return median;
}
/** Earned familiarity only uses appearances actually recorded by publicRecruitmentIndex.
 * A contract is a supporting signal, not a substitute for playing evidence. */
export function publicFamiliarity(player:Player,club:Team,lines:readonly PublicRecruitmentLine[], season:number, league:LeagueKey=leagueForClub(club.id)):PublicFamiliarity {
  const relevant=lines.filter(line=>line.playerId===player.id&&line.season>=season-2&&line.season<=season&&line.games>0&&line.minutes>0);
  const games=relevant.reduce((n,line)=>n+line.games,0);
  const minutes=relevant.reduce((n,line)=>n+line.minutes,0);
  const points=relevant.reduce((n,line)=>n+line.points,0);
  const wage=publicRegisteredContract(player,club)?.annualWage;
  const prominent=typeof wage==='number'&&wage>=leagueMedianWage(league);
  const regular=games>=4&&minutes/games>=15;
  const standout=games>=5&&minutes/games>=23&&points/games>=15;
  if(regular && (league==='NABL' && games>=8 || standout&&(club.reputation>=68||games>=12)))return 'star';
  if(regular&&(prominent||club.reputation>=70||games>=8||league==='NABL'))return 'known';
  // A prominent opening starter can be publicly familiar before the first match.
  // No ability or potential is used to decide who gets media coverage.
  if(club.roster.some(row=>row.id===player.id)&&player.role==='Starter'&&club.reputation>=85&&league==='NABL')return 'known';
  return 'unknown';
}
export type RecruitmentKnowledge = { publicLevel:PublicFamiliarity; publicOverall?:{low:number;high:number}; publicAttributes:AttributeBand[]; level:'unknown'|'known'|'star'|'scouted'; overall?: {low:number;high:number}; role?:string; author?:string; reports: ScoutReport[] };
/** Reputation is a public familiarity proxy, not a public copy of hidden player skills. */
export function recruitmentKnowledge(player: Player, club: Team, managedClubId: string, history: CareerHistory, clock: GMClock, lines:readonly PublicRecruitmentLine[]=[], league?:LeagueKey): RecruitmentKnowledge {
  const reports=(Array.isArray(history.recruitmentReports)?history.recruitmentReports:[]).filter(r=>r.playerId===player.id&&scoutReportArrived(r,clock));
  const found=missionsFor(history,managedClubId).filter(m=>m.completedDay!==undefined).sort((a,b)=>(b.completedDay??0)-(a.completedDay??0)).find(m=>m.findings?.some(f=>f.playerId===player.id));
  const finding=found?.findings?.find(f=>f.playerId===player.id);
  const level=club.id===managedClubId?'star':publicFamiliarity(player,club,lines,clock.season,league);
  const publicBand=level==='unknown'?undefined:ratingBand(player,level==='star'?6:12,`public:${player.id}`);
  // Broad core ranges only. No exact attributes, potential, detailed techniques,
  // physical traits or tendencies become public from a contract or reputation.
  const publicAttributes=level==='unknown'?[]:observeAttributes(player,coreAttributeKeys,level==='star'?14:20,`public:${player.id}`);
  const background={publicLevel:level,publicOverall:publicBand,publicAttributes};
  // Use the very same current evidence as the player profile. Old reports
  // do not masquerade as a new current estimate on the transfer desk.
  const currentRegional=missionsFor(history,managedClubId).filter(m=>m.season===clock.season&&m.completedDay!==undefined).flatMap(m=>m.findings?.filter(f=>f.playerId===player.id).map(f=>({band:{low:f.low,high:f.high},author:m.scout}))??[]);
  const currentNamed=reports.filter(r=>r.season===clock.season&&r.overallBand).map(r=>({band:r.overallBand!,author:r.author}));
  const evidence=[...currentRegional,...currentNamed], merged=currentScoutingEstimate(evidence.map(e=>e.band),publicBand);
  const overall=merged?{low:merged.low,high:merged.high}:undefined;
  const author=evidence.length>1?'Multiple observations':evidence[0]?.author;
  if(finding)return {...background,level:'scouted',overall,role:finding.role,author,reports};
  if(reports.length)return {...background,level:'scouted',overall,role:reports[0].background?.role??(level==='unknown'?undefined:player.archetype),author,reports};
  return {...background,level,overall:publicBand,role:level==='unknown'?undefined:player.archetype,reports};
}
