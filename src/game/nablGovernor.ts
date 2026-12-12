import { seededDrawKey } from './competitionRules';
import { projectOffseasonRoster } from './contractOffseason';
import { MATCH_DAY, PRACTICE_SLOTS } from './managerRoutine';
import type { CouncilAdvice } from './nablCouncil';
import type { Standing, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';

const priorities = ['Club standings','Roster outlook','League balance'] as const;
export { priorities as governorPriorities };
export type GovernorPriority = typeof priorities[number];
export type GovernorStance = Exclude<CouncilAdvice,'No recommendation'>;
export type GovernorSlot = { season: number; fixtureId: string; day: number; date: number };
type GovernorBrief = { stance: GovernorStance; priority: GovernorPriority };
type GovernorMeeting = GovernorSlot & { status: 'Attended'|'Delegated'|'Cancelled'|'Missed'; change: number; note: string;
  brief?: GovernorBrief; strength?: number };
export type GovernorOffice = { trust: number; booking?: GovernorSlot; last?: GovernorMeeting };
export type GovernorAction = 'Attend'|'Delegate'|'Cancel'|'Advance';
type SlotScope = Pick<GovernorSlot,'season'|'fixtureId'|'day'>;

const first = ['Renee','Avery','Morgan','Eli','Jordan','Marisol','Sasha','Mina','Luis','Riley'];
const last = ['Brooks','Hsu','Walker','Morales','Patel','Cole','Brown','Santos','Reed','Diaz'];
const styles = [
  { personality:'Club-first', priority:'Club standings' },
  { personality:'Roster planner', priority:'Roster outlook' },
  { personality:'Consensus builder', priority:'League balance' },
] as const;
const names = ['Attended','Delegated','Cancelled','Missed'] as const;
const validSlot = (value: unknown): value is GovernorSlot => {
  if (!value || typeof value!=='object') return false;
  const s=value as GovernorSlot;
  return Number.isSafeInteger(s.season)&&s.season>0&&s.season<7000&&Number.isInteger(s.day)&&s.day>=0&&s.day<MATCH_DAY
    && Number.isSafeInteger(s.date)&&s.date>=0&&s.date<3_000_000&&typeof s.fixtureId==='string'&&s.fixtureId.length>0&&s.fixtureId.length<=100;
};
const validBrief = (value: GovernorBrief | undefined): value is GovernorBrief =>
  Boolean(value && (value.stance==='Support'||value.stance==='Oppose') && priorities.includes(value.priority));
const clamp=(n:number, a:number, b:number)=>Math.min(b,Math.max(a,n));

export function governorFor(clubId:string) {
  const seed=seededDrawKey(clubId,'nabl governor');
  return {
    id:`nabl-governor:${clubId}`,
    name:`${first[seed%first.length]} ${last[Math.floor(seed/first.length)%last.length]}`,
    ...styles[Math.floor(seed/100)%styles.length],
  };
}
export function governorOffice(history: Pick<CareerHistory,'nablGovernors'>, clubId:string): GovernorOffice {
  const map=history.nablGovernors;
  const value=map&&Object.hasOwn(map,clubId)?map[clubId]:undefined;
  const last=value?.last;
  const record=last&&validSlot(last)&&names.includes(last.status)&&Number.isInteger(last.change)&&Math.abs(last.change)<=10
    &&typeof last.note==='string'&&last.note.length<=250?last:undefined;
  return {trust:Number.isInteger(value?.trust) ? clamp(value!.trust,0,100) : 50,
    ...(validSlot(value?.booking)?{booking:value.booking}:{}), ...(record?{last:record}:{})};
}
export function withGovernorOffice(history:CareerHistory, clubId:string, office:GovernorOffice) {
  return {...history,nablGovernors:{...history.nablGovernors,[clubId]:office}};
}

/** Use only real clear dates. Never insert a meeting on a back-to-back game day. */
export function governorSlots(season:number, fixtureId:string, dates:readonly number[], earliest=0) {
  const ordered=[...new Set(dates)].sort((a,b)=>a-b);
  return Array.from({length:MATCH_DAY},(_,day)=>{
    const start=Math.floor(day*ordered.length/MATCH_DAY);
    const end=Math.floor((day+1)*ordered.length/MATCH_DAY);
    return day>=earliest&&end>start?{season,fixtureId,day,date:ordered[start]}:null;
  }).filter(validSlot);
}

export function bookGovernorMeeting(office:GovernorOffice, target:GovernorSlot, candidates:readonly GovernorSlot[],
  current?:SlotScope): GovernorOffice | undefined {
  if (!validSlot(target)||!candidates.some(item=>item.season===target.season&&item.fixtureId===target.fixtureId&&item.day===target.day&&item.date===target.date)
    || (office.last?.season===target.season && office.last.status!=='Cancelled')) return undefined;
  const booking=office.booking;
  if (booking?.season===target.season && ((booking.fixtureId===target.fixtureId&&booking.day===target.day)
    || (booking.fixtureId===current?.fixtureId && current.day>=booking.day))) return undefined;
  if (office.last?.status==='Cancelled'&&office.last.season===target.season&&office.last.fixtureId===target.fixtureId&&office.last.day===target.day)
    return undefined;
  return {...office,booking:target};
}

export function governorEvidence(team:Team, standings:readonly Standing[]) {
  const row=standings.find(s=>s.teamId===team.id);
  const committed=projectOffseasonRoster(team).team.roster.length;
  const readyTable=standings.length===30&&standings.every(s=>s.played>=12&&Number.isFinite(s.winPercentage));
  const percentages=standings.map(s=>s.winPercentage);
  const gap=readyTable?Math.round((Math.max(...percentages)-Math.min(...percentages))*100):0;
  return {
    'Club standings': { ready:(row?.played??0)>=12, note:`${row?.wins??0} wins from ${row?.played??0} games; briefing needs 12 played.` },
    'Roster outlook': { ready:committed<14, note:`${committed} players currently projected under contract next season; 14 roster spots.` },
    'League balance': { ready:readyTable&&gap>=25, note:readyTable?`${gap} percentage-point gap from top to bottom; briefing needs 25.`
      :'League-wide comparison opens once all clubs have played 12 games.' },
  } satisfies Record<GovernorPriority,{ ready:boolean; note:string }>;
}

export const governorClashesWithPractice = (day:number) => PRACTICE_SLOTS.some(slot=>slot.day===day);

export function resolveGovernorMeeting(office:GovernorOffice, clubId:string, scope:SlotScope, action:GovernorAction,
  brief?:GovernorBrief, evidence?:ReturnType<typeof governorEvidence>):GovernorOffice|undefined {
  const booked=office.booking;
  if (!booked||booked.season!==scope.season||booked.fixtureId!==scope.fixtureId) return undefined;
  if (action==='Advance' ? scope.day<booked.day : action==='Cancel' ? scope.day>booked.day : scope.day!==booked.day) return undefined;
  if ((action==='Attend'||action==='Delegate')&&!validBrief(brief)) return undefined;
  const preferred=governorFor(clubId).priority;
  const ready=brief&&evidence?.[brief.priority].ready;
  const priority=brief?.priority===preferred;
  const {status,change,note,strength} = action==='Advance'
    ? {status:'Missed' as const,change:-5,note:'You moved past an accepted appointment.',strength:0}
    : action==='Cancel' ? {status:'Cancelled' as const,change:scope.day===booked.day?-1:0,note:'You cancelled the briefing.',strength:0}
    : action==='Delegate' ? {status:'Delegated' as const,change:ready?(priority?3:1):0,
      note:ready?'Your secretary presented the supporting figures.':'Your secretary attended without enough supporting evidence.',strength:ready?(priority?5:2):0}
    : {status:'Attended' as const,change:ready?(priority?8:3):priority?-2:0,
      note:ready?priority?'Your evidence addressed their main concern.':'They heard the case, but it was not their main concern.'
        :'The evidence was not strong enough to support the case.',strength:ready?(priority?12:5):0};
  const trust=clamp(office.trust+change,0,100);
  return {trust,last:{...booked,status,change:trust-office.trust,note,
    ...(brief&&(status==='Attended'||status==='Delegated')?{brief,strength}:{})}};
}

export function governorInfluence(office:GovernorOffice, season:number, advice:CouncilAdvice) {
  if (advice==='No recommendation') return { bonus:0, briefUsed:false };
  const meeting=office.last;
  const briefUsed=meeting?.season===season&&(meeting.status==='Attended'||meeting.status==='Delegated')&&validBrief(meeting.brief)
    &&meeting.brief.stance===advice&&Number.isInteger(meeting.strength)&&meeting.strength!>0&&meeting.strength!<=12;
  return {bonus:clamp(Math.round((office.trust-50)/3),-6,6)+(briefUsed?(meeting?.strength??0):0),briefUsed:Boolean(briefUsed)};
}
