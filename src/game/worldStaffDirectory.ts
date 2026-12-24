import { allStockClubs } from '../data/competitions';
import type { CareerHistory } from '../types/careerSave';
import type { Team } from '../types/basketball';
import { formerClubDepartment, formerClubHireIds } from './clubAppointment';
import { departmentMembers, openingDepartment, type StaffDepartment } from './staffDepartment';
import type { StaffMember } from './staffManagement';
import { staffMarketRows } from './staffMarket';
import { staffRatings, roleFit } from './staffRatings';

export type StaffDirectoryStatus = 'available' | 'club' | 'elsewhere';
export type StaffDirectoryRow = { member: StaffMember; status: StaffDirectoryStatus; club?: string; canHire: boolean; source: string };
/** Only modeled opening teams and recorded appointments, never invented rival transfers. */
export function worldStaffDirectory(team: Team, department: StaffDepartment | undefined, history: CareerHistory, season: number): StaffDirectoryRow[] {
  const entries = new Map<string, StaffDirectoryRow>();
  for (const member of departmentMembers(department)) entries.set(member.id,{member,status:'club',club:team.name,canHire:false,source:'Your club'});
  const former = history.formerClubStaff ?? {};
  for (const club of allStockClubs) {
    if (club.id === team.id) continue;
    const prior = Object.hasOwn(former,club.id);
    const dept = formerClubDepartment(history,club.id,season) ?? openingDepartment(club.id);
    if (!dept) continue;
    for (const member of departmentMembers(dept)) if (!entries.has(member.id))
      entries.set(member.id,{member,status:'elsewhere',club:club.name,canHire:false,source:prior?'Recorded club department':'Opening club department'});
  }
  for (const row of staffMarketRows(team,department,{season,employedElsewhere:formerClubHireIds(history,team.id,season)})) {
    if (!entries.has(row.candidate.id)) entries.set(row.candidate.id,{member:row.candidate,status:'available',canHire:row.approval.canHire,source:'Current recruitment pool'});
  }
  return [...entries.values()];
}
export function directoryStaffRating(row:StaffDirectoryRow, skill:'fit'|'scouting'|'evaluation') {
  return skill==='fit'?roleFit(row.member,row.member.role).score:staffRatings(row.member)[skill];
}
