import { analyseMatch,buildStaffMatchNotes } from './matchAnalysis';
import { departmentMembers,type StaffDepartment } from './staffDepartment';
import { reportStaffSnapshot } from './postgameStaff';
import { presentStaffReview } from './reviewConversation';
import type { ArchivedGame,SeasonResultArchive } from '../types/careerSave';
import type { SimulatedGameResult } from './simulateGame';
import type { Team } from '../types/basketball';

export type RematchAdvice={season:number;score:string;notes:{staff:string;role:string;message:string;reason?:string;test?:string}[];archiveOnly:boolean};
export function rematchAdvice({team,opponent,season,games,archive,department}:{team:Team;opponent:Team;season:number;games:SimulatedGameResult[];archive:SeasonResultArchive[];department?:StaffDepartment}):RematchAdvice|undefined{
  const matches=(g:ArchivedGame)=>(g.homeTeamId===team.id&&g.awayTeamId===opponent.id)||(g.awayTeamId===team.id&&g.homeTeamId===opponent.id);
  const current=games.filter(matches).at(-1);
  const historic=[...archive].filter(a=>a.seasonNumber<season).sort((a,b)=>b.seasonNumber-a.seasonNumber).flatMap(a=>[...a.regularSeasonResults,...(a.playInResults??[]),...a.playoffResults].filter(matches).reverse().map(game=>({game,season:a.seasonNumber})))[0];
  const last=current??historic?.game;
  if(!last)return;
  const ours=last.homeTeamId===team.id;
  const score=(ours?last.homeScore:last.awayScore)+'–'+(ours?last.awayScore:last.homeScore);
  const report=current?analyseMatch(current,team.id):undefined;
  const members=departmentMembers(department).filter(s=>['Assistant Coach','Offensive Coordinator','Defensive Coordinator','Data Analyst','Recruitment Scout','International Scout','Head Scout','Development Coach'].includes(s.role));
  const staff=members.map(s=>({s,snapshot:reportStaffSnapshot(s)})).sort((a,b)=>b.snapshot.review-a.snapshot.review||a.s.id.localeCompare(b.s.id)).slice(0,2);
  const notes=staff.map(({s,snapshot})=>{
    if(!current||!report?.details)return {staff:s.name,role:s.role,message:'Only the previous score is available. Scout their current lineup and compare recent form before changing the plan.'};
    const advice=presentStaffReview(buildStaffMatchNotes(current,report,snapshot),snapshot.temperament,Boolean(report.details));
    return {staff:s.name,role:s.role,message:advice.adjustment?.title??advice.interpretation??advice.personalRead??'Review the previous game before changing tactics.',
      ...(advice.adjustment?{reason:advice.adjustment.reason,test:advice.adjustment.test}:{}),};
  });
  return {season:current?season:historic!.season,score,notes,archiveOnly:!current||!report?.details};
}
