import { getTeamAnnualWages } from './contracts';
import { defaultRoutine, setDecisionOwners } from './managerRoutine';
import { normaliseReportLead } from './postgameStaff';
import { departmentMembers, openingDepartment } from './staffDepartment';
import { calculateStaffBudget, calculateUsedStaffBudget } from './staffManagement';
import type { Team } from '../types/basketball';

export const managementPresets = [
  { id: 'hands-on', label: 'Hands-on', detail: 'I choose the practices and rotation.', training: 'manager', lineup: 'manager' },
  { id: 'training-staff', label: 'Delegate training', detail: 'Staff run practice. I pick the rotation.', training: 'staff', lineup: 'manager' },
  { id: 'staff-led', label: 'Delegate training and lineup', detail: 'Staff prepare the team. I can override their choices.', training: 'staff', lineup: 'staff' },
] as const;
export type ManagementPreset = typeof managementPresets[number]['id'];

export function getSeasonObjective(reputation: number) {
  if (reputation >= 82) {
    return { title: 'Title Push', targetRank: 2, summary: 'Board expects a top-2 finish and deep playoff run.' };
  }
  if (reputation >= 74) {
    return { title: 'Playoff Lock', targetRank: 4, summary: 'Board expects a stable playoff seed and positive momentum.' };
  }
  return { title: 'Build Year', targetRank: 6, summary: 'Board expects competitive progress and squad development.' };
}

export function startingManagement(preset: ManagementPreset, reviewer?: string | null, clubId?: string) {
  const choice = managementPresets.find(({ id }) => id === preset) ?? managementPresets[0];
  const department = clubId && openingDepartment(clubId);
  const routine = setDecisionOwners(department ? { ...defaultRoutine, department } : defaultRoutine, { training: choice.training, lineup: choice.lineup });
  return { ...routine, reportLeadId: normaliseReportLead(routine.department, reviewer) ?? null };
}

export function clubOffer(team: Team) {
  const currentStaff = departmentMembers(openingDepartment(team.id));
  const staffBudget = calculateStaffBudget(team);
  const staffWages = calculateUsedStaffBudget(currentStaff);
  const sorted = [...team.roster].sort((a, b) => b.overall - a.overall);
  const prospect = [...team.roster].sort((a, b) => (b.potential - b.overall) - (a.potential - a.overall) || b.potential - a.potential)[0];
  return {
    ownerObjective: getSeasonObjective(team.reputation), staffBudget, currentStaff, staffWages,
    staffHeadroom: Math.max(0, staffBudget.annualBudget - staffWages),
    playerWages: getTeamAnnualWages(team), keyPlayers: sorted.slice(0, 2), prospect,
  };
}
