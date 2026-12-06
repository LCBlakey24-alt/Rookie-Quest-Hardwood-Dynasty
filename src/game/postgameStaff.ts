import { departmentMembers, type StaffDepartment } from './staffDepartment';
import { staffRatings } from './staffRatings';
import type { StaffMember } from './staffManagement';

export const DEFAULT_REPORT_LEAD = 'staff-mara-owen';

export type PostgameLead = {
  id: string;
  name: string;
  analysis: number;
  planning: number;
  communication: number;
};

export const REPORT_SKILL_CUTOFF = { analysis: 72, planning: 75, communication: 75 } as const;

export function reportStaffSnapshot(staff: StaffMember): PostgameLead {
  const ratings = staffRatings(staff);
  return { id: staff.id, name: staff.name, analysis: ratings.analytics, planning: ratings.tacticalKnowledge, communication: ratings.communication };
}

export function normaliseReportLead(department: StaffDepartment | undefined, id: unknown) {
  if (id === null) return null; // User chose the box score only.
  return typeof id === 'string' && departmentMembers(department).some((member) => member.id === id)
    ? id : undefined;
}

export function resolveReportLead(department: StaffDepartment | undefined, id?: string | null): PostgameLead | null {
  const selected = normaliseReportLead(department, id);
  if (selected === null) return null;
  const staff = departmentMembers(department).find((member) => member.id === (selected ?? DEFAULT_REPORT_LEAD));
  return staff ? reportStaffSnapshot(staff) : null;
}

export function describeReportSkills(staff: PostgameLead) {
  const capabilities = [
    ...(staff.analysis >= REPORT_SKILL_CUTOFF.analysis ? ['statistical interpretation and shot quality'] : []),
    ...(staff.planning >= REPORT_SKILL_CUTOFF.planning ? ['tactical advice'] : []),
    ...(staff.communication >= REPORT_SKILL_CUTOFF.communication ? ['clear follow-up checks'] : []),
  ];
  return capabilities.length ? capabilities.join(' · ') : 'Basic notes';
}
