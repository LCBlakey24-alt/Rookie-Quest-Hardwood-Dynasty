import type { CareerHistory } from '../types/careerSave';
import type { Team } from '../types/basketball';
import { leagueKeys, type LeagueKey } from '../data/competitions';
import type { GMClock } from './gmCommunications';
import { departmentMembers, type StaffDepartment } from './staffDepartment';

export type TitleCelebration = {
  id: string; kind: 'championship'; season: number; clubId: string; clubName: string; league: LeagueKey;
  competitionName: string; clock: GMClock; coaches: { id: string; name: string; role: string }[];
};
export const titleCelebrationId=(season:number,league:LeagueKey,clubId:string)=>`title:championship:${season}:${league}:${clubId}`;
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const text=(value:unknown,max=180):value is string=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const number=(value:unknown,min=0):value is number=>Number.isSafeInteger(value)&&Number(value)>=min&&Number(value)<=100000;
const league=(value:unknown):value is LeagueKey=>typeof value==='string'&&leagueKeys.includes(value as LeagueKey);
const coachingRoles=['Assistant Coach','Development Coach','Shooting Coach','Strength & Conditioning Coach','Offensive Coordinator','Defensive Coordinator'];
function validReceipt(row:unknown):row is TitleCelebration {
  if(!object(row)||row.kind!=='championship'||!number(row.season,1)||!text(row.clubId,128)||!text(row.clubName)||!league(row.league)||!text(row.competitionName)
    ||row.id!==titleCelebrationId(row.season,row.league,row.clubId)||!object(row.clock)||row.clock.season!==row.season
    ||!number(row.clock.day)||!number(row.clock.clubGamesPlayed)||!(row.clock.prep===undefined||typeof row.clock.prep==='boolean')
    ||!Array.isArray(row.coaches)||row.coaches.length>3)return false;
  return row.coaches.every(c=>object(c)&&text(c.id,128)&&text(c.name)&&typeof c.role==='string'&&coachingRoles.includes(c.role))
    &&new Set(row.coaches.map(c=>c.id)).size===row.coaches.length;
}
/** Import-safe read; an invalid optional receipt cannot crash inbox/cabinet or
 * suppress a genuine current-title event. Valid receipts are never rewritten. */
export function titleCelebrations(history: Pick<CareerHistory,'titleCelebrations'>): TitleCelebration[] {
  const seen=new Set<string>();
  return Array.isArray(history.titleCelebrations) ? history.titleCelebrations.filter(row=>{
    if(!validReceipt(row)||seen.has(row.id))return false;
    seen.add(row.id);return true;
  }) : [];
}

/** Only callers with a settled championship winner may create a receipt. Never infer
 * a championship from a single match, league-table position or a runner-up result. */
export function recordTitleCelebration(history: CareerHistory, team: Team, winnerId: string | undefined,
  league: LeagueKey, competitionName: string, clock: GMClock, department?: StaffDepartment): CareerHistory {
  if (winnerId!==team.id || history.champions.some(row=>row.seasonNumber===clock.season)) return history;
  const id=titleCelebrationId(clock.season,league,team.id);
  const records=titleCelebrations(history);
  if(records.some(row=>row.id===id))return history;
  const coaches=departmentMembers(department).filter(s=>coachingRoles.includes(s.role))
    .slice(0,3).map(s=>({id:s.id,name:s.name,role:s.role}));
  const receipt:TitleCelebration={id,kind:'championship',season:clock.season,clubId:team.id,clubName:team.name,league,competitionName,clock:{...clock},coaches};
  return {...history,titleCelebrations:[receipt,...records]};
}
