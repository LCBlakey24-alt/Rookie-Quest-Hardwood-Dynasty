import { competitions, fixturesForLeague, leagueKeys, leagueForRules, type LeagueKey } from '../data/competitions';
import type { Standing, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { openingArena, validArena, type Arena } from './arenaOperations';
import { changeVenueProject, proposalTerms, supportKeys, supportFacilities, venueAt, venueClasses, type SupportFacility } from './arenaDevelopment';
import { stockStrength, worldFixtureScore } from './worldScoreModel';
import { ownerPriorityFor, type OwnerPriority } from './ownerPriority';
import { scheduledRoundDay } from './fixtureCalendar';
import { seededDrawKey } from './competitionRules';
import { iberianMembership } from './iberianPyramid';
import { getTeamAnnualWages } from './contracts';
import { rivalWageBudget } from './rivalRollover';

export type RivalVenueRecord = { strongYears: number; lastProjectSeason: number; wins: number; played: number; source: 'recorded' | 'background' };
export type RivalVenueLedger = { version: 1; through: number; clubs: Record<string, RivalVenueRecord> };
type RecordLine = Pick<RivalVenueRecord,'wins'|'played'|'source'>;
type Group = { league: LeagueKey; clubs: Team[]; results?: readonly Pick<Standing,'teamId'|'wins'|'played'>[] };
const clamp = (n:number, lo:number, hi:number) => Math.max(lo,Math.min(hi,n));
const whole = (n:unknown,lo:number,hi:number) => typeof n === 'number' && Number.isSafeInteger(n) && n >= lo && n <= hi;
const object = (n:unknown): n is Record<string,unknown> => !!n && typeof n === 'object' && !Array.isArray(n);

export function normaliseRivalVenueLedger(raw: unknown, maxSeason = 6999): RivalVenueLedger | undefined {
  if (!object(raw) || raw.version !== 1 || !whole(raw.through,1,maxSeason) || !object(raw.clubs)) return undefined;
  const through = raw.through as number;
  const clubs = Object.fromEntries(Object.entries(raw.clubs).slice(0,400).filter(([id, r]) =>
    id.length > 0 && id.length <= 120 && id !== '__proto__' && object(r) && whole(r.strongYears,0,12)
    && whole(r.lastProjectSeason,0,through) && whole(r.played,0,365) && whole(r.wins,0,r.played as number)
    && (r.source === 'recorded' || r.source === 'background')));
  return { version:1, through, clubs:clubs as Record<string,RivalVenueRecord> };
}

/** Every scheduled fixture has one winner. The same deterministic scores back World News;
 * no false player statistics, trophies or official archived league tables are created. */
export function backgroundVenueRecords(league: LeagueKey, season: number, seed: number, clubs: readonly Team[]) {
  const records = new Map<string,RecordLine>(clubs.map(c => [c.id,{ wins:0, played:0, source:'background' }]));
  const strength = new Map(clubs.map(c => [c.id,stockStrength(c)]));
  const schedule = fixturesForLeague(league,season,undefined,league==='IBL'||league==='IB2'?clubs.map(c=>c.id):undefined);
  for (const f of schedule) {
    const h=records.get(f.homeTeamId), a=records.get(f.awayTeamId);
    if (!h || !a || h === a) continue;
    const score=worldFixtureScore(league,season,seed,f,strength.get(f.homeTeamId)!,strength.get(f.awayTeamId)!);
    h.played++;a.played++;(score.homeScore>score.awayScore?h:a).wins++;
  }
  return records;
}

const scaleFor = (league:LeagueKey) => league==='NABL'?6:league==='ECL'?4:league==='BSBL'||league==='IB2'?1:2;
const priorityFactor: Record<OwnerPriority,number> = {'Facilities first':1.2,'Balanced investment':1,'Recruitment first':.7,'Reserves first':.55};
// A higher-profile league can support larger buildings. Never downgrade an existing venue,
// and do not grant a small-league rival a championship arena just because it has won repeatedly.
function gradeCeiling(league: LeagueKey, club: Team, grade: number) {
  const ceiling=league==='NABL'?4:league==='ECL'?4:league==='BSBL'||league==='IB2'?(club.reputation>=80?3:2):3;
  return Math.max(grade,ceiling);
}

function investment({ arena, club, league, record, previous, season, seed, history }: {
  arena:Arena;club:Team;league:LeagueKey;record:RecordLine;previous?:RivalVenueRecord;season:number;seed:number;history:CareerHistory;
}) {
  const day=scheduledRoundDay(league,season+1,1)!;
  if (!day) return {arena,record:{...record,strongYears:0,lastProjectSeason:previous?.lastProjectSeason??0}};
  const current=venueAt(arena,club,league,day);
  const priority=ownerPriorityFor(club.id), scale=scaleFor(league);
  const rate=record.played>=5?record.wins/record.played:.5;
  const years=clamp((previous?.strongYears??0)+(record.played>=5&&rate>=.56?1:rate<.4?-2:rate<.5?-1:0),0,12);
  const last=previous?.lastProjectSeason??0;
  const nextRecord:RivalVenueRecord={...record,strongYears:years,lastProjectSeason:last};
  const core=history.rivalRosters?.[club.id] ?? club.roster;
  const existing=new Set(core.map(p=>p.id));
  const committed=(history.rivalSignings??[]).filter(d=>d.teamId===club.id&&d.startsIn<=season&&d.endsAfter>=season&&d.player?.id&&!existing.has(d.player.id)).map(d=>d.player);
  const payroll=getTeamAnnualWages({...club,roster:[...core,...committed]});
  const fiscalRoom=rivalWageBudget(club,history)-payroll;
  // Explicit fictional annual retained operating surplus/owner backing, not money from the GM's club.
  // In bad seasons upkeep can consume reserves; wage overruns stop new discretionary grants.
  const base=(rate-.43)*42000 + 4500;
  const annual=Math.round((base>0?(fiscalRoom<0?0:base*priorityFactor[priority]):base)*scale/100)*100;
  const cap=750000*scale;
  const balance=annual>0?current.balance+Math.min(annual,Math.max(0,cap-current.balance)):Math.max(0,current.balance+annual);
  const funded={...current,balance};
  if (record.played<5 || funded.site.project || funded.cameraProject || fiscalRoom<0 || years<2 || (last && season-last<3+funded.site.grade)) return {arena:funded,record:nextRecord};
  const random=(key:string)=>seededDrawKey(`${seed}:${club.id}:${season}`,`rival-venue:${key}`)/0xffffffff;
  const grade=funded.site.grade, cautious=priority==='Reserves first'?2:priority==='Recruitment first'?1:0;
  const confidence=clamp(Math.round(38+rate*35+years*2),0,90);
  const reserve=Math.round((26000+grade*8000)*scale*priorityFactor[priority]);
  const room=Math.max(0,balance-reserve);
  const newGrade=grade+1;
  const venueEligible=newGrade<=gradeCeiling(league,club,grade)&&years>=3+grade+cautious;
  let selected:SupportFacility[]=[];
  let target=grade,retrofit=true;
  if(venueEligible && room>=proposalTerms(newGrade,'phased',[],priority).cost && random('new-venue')<(.55-.1*cautious)) {
    target=newGrade;retrofit=false;
  } else {
    if(years<2+cautious||random('retrofit')>=.28-.06*cautious) return {arena:funded,record:nextRecord};
    const options=supportKeys.filter(key=>supportFacilities[key].grade<=target&&funded.site.support?.[key]===undefined)
      .sort((a,b)=>random('support:'+a)-random('support:'+b)||a.localeCompare(b));
    const chosen=options.find(key=>proposalTerms(target,'phased',[key],priority,true).cost<=room);
    if(!chosen)return {arena:funded,record:nextRecord};
    selected=[chosen];
  }
  if(!retrofit) {
    const optional=supportKeys.find(key=>supportFacilities[key].grade<=target&&funded.site.support?.[key]===undefined
      && proposalTerms(target,'phased',[key],priority).cost<=room);
    if(optional && random('bundle')<.35)selected=[optional];
  }
  // Simulate the two-week board/planning process during the offseason, sign at the next opener,
  // and reuse precisely the GM construction timetable and quoted cost. No early visual upgrade.
  const discussion=changeVenueProject(funded,retrofit?'discuss-retrofit':'discuss',day-14,confidence);
  const submitted=changeVenueProject(discussion,'submit',day-14,confidence,'phased',true,{facilities:selected,priority});
  const approved=venueAt(submitted,club,league,day);
  const signed=changeVenueProject(approved,'sign',day,confidence);
  if(signed.site?.project?.stage!=='building'||signed.balance<reserve||!validArena(signed))return {arena:funded,record:nextRecord};
  return {arena:signed,record:{...nextRecord,strongYears:retrofit?Math.max(0,years-1):0,lastProjectSeason:season}};
}

/** Call only after a real completed GM season. One pass over each club ID, never the managed club. */
export function advanceRivalVenues(history:CareerHistory, closing:CareerHistory, season:number, team:Team, seed:number,
  actual:readonly Standing[], companion?:{league:LeagueKey;table:readonly Standing[]}, clubs?:readonly Team[]):CareerHistory {
  if(!whole(season,1,6999)||!Number.isSafeInteger(seed))return history;
  const prior=normaliseRivalVenueLedger(closing.rivalVenueDevelopment,season);
  if((normaliseRivalVenueLedger(history.rivalVenueDevelopment)?.through??0)>=season||(prior?.through??0)>=season)return history;
  const managedLeague=leagueForRules(closing.competitionRulesId);
  const membership=iberianMembership(closing.iberianPyramid?{...closing.iberianPyramid,season}:undefined,season);
  const byId=new Map(leagueKeys.flatMap(key=>competitions[key].teams.map(c=>[c.id,c] as const)));
  for(const c of clubs??[])byId.set(c.id,c);
  byId.set(team.id,team);
  const groups:Group[]=leagueKeys.map(league=>{
    const ids=league==='IBL'||league==='IB2'?membership[league]:competitions[league].teams.map(c=>c.id);
    const results=league===managedLeague?actual:league===companion?.league?companion.table:undefined;
    // The managed league may contain a replacement club or a real promoted club.
    const keys=results?.length?results.map(c=>c.teamId):ids;
    return {league,clubs:[...new Set(keys)].flatMap(id=>byId.get(id)??[]),results};
  });
  const next={...history.arenas};
  const records:Record<string,RivalVenueRecord>={...prior?.clubs};
  delete records[team.id]; // Human-controlled seasons never count toward an AI investment streak.
  const seen=new Set<string>([team.id]);
  for(const group of groups) {
    const results=group.results?new Map<string,RecordLine>(group.results.filter(r=>whole(r.wins,0,r.played)&&whole(r.played,1,365))
      .map(r=>[r.teamId,{wins:r.wins,played:r.played,source:'recorded'}])):backgroundVenueRecords(group.league,season,seed,group.clubs);
    for(const club of group.clubs){
      if(seen.has(club.id))continue;
      seen.add(club.id);
      const record=results.get(club.id);if(!record)continue;
      const priorArena=next[club.id];
      // A former user's existing building, fittings, projects and finances are preserved;
      // only the normal annual rules are applied while that club is under AI control.
      const arena=priorArena&&validArena(priorArena)?priorArena:openingArena();
      const moved=investment({arena,club,league:group.league,record,previous:records[club.id],season,seed,history:closing});
      next[club.id]=moved.arena;records[club.id]=moved.record;
    }
  }
  return {...history,arenas:next,rivalVenueDevelopment:{version:1,through:season,clubs:records}};
}
