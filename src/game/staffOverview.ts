import { departmentMembers, hiringRoles, type StaffDepartment } from './staffDepartment';
import { calculateStaffBudget, calculateUsedStaffBudget } from './staffManagement';
import { staffMarketRows } from './staffMarket';
import { roleFit, staffRoleProfiles } from './staffRatings';
import type { Team } from '../types/basketball';

/** Read-only view of actual contracts, pooled posts and current eligible market. */
export function staffOverview(team: Team, department?: StaffDepartment, season?: number, employedElsewhere?: ReadonlySet<string>) {
  const members = departmentMembers(department);
  const budget = calculateStaffBudget(team);
  const committed = calculateUsedStaffBudget(members);
  const remaining = budget.annualBudget - committed;
  const slots = Math.max(0, budget.maxStaffSlots - members.length);
  const affordable = staffMarketRows(team, department, { hireableOnly: true, season, employedElsewhere, sort: 'primaryFit' });
  const vacancies = hiringRoles.filter(role => !members.some(member => member.role === role)).map(role => ({
    role, area: staffRoleProfiles[role].department,
    candidates: affordable.filter(row => row.candidate.role === role),
  }));
  // Give first priority to uncovered departments, then quality of the actual candidate.
  const recommendations = vacancies.flatMap(vacancy => vacancy.candidates.slice(0, 1).map(row => ({
    ...row, uncovered: !members.some(member => staffRoleProfiles[member.role].department === vacancy.area),
  }))).sort((a, b) => Number(b.uncovered) - Number(a.uncovered) || b.primaryFit - a.primaryFit || a.candidate.salary - b.candidate.salary);
  const adviser = members.filter(member => member.role === 'Contracts Specialist' || member.role === 'Assistant Coach')
    .sort((a, b) => Number(b.role === 'Contracts Specialist') - Number(a.role === 'Contracts Specialist')
      || roleFit(b, b.role).score - roleFit(a, a.role).score)[0];
  return { members, budget, committed, remaining, slots, vacancies, recommendations, adviser };
}
