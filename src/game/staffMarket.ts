import { candidatesForDepartment, departmentMembers, expireStaffContracts, type StaffCandidate, type StaffDepartment } from './staffDepartment';
import { calculateStaffBudget, canHireStaffMember, type StaffRole } from './staffManagement';
import { staffOpeningDemand } from './staffWages';
import { roleFit, staffRatings, type StaffSkill } from './staffRatings';
import type { Team } from '../types/basketball';

export type StaffMarketSort = 'wage' | 'name' | 'primaryFit' | 'scoutFit' | StaffSkill;
export type StaffMarketFilters = {
  query?: string;
  department?: StaffCandidate['department'];
  role?: StaffRole;
  skill?: StaffSkill;
  minimum?: number;
  hireableOnly?: boolean;
  employedElsewhere?: ReadonlySet<string>;
  sort?: StaffMarketSort;
  season?:number;
};

export function staffMarketRows(team: Team, department?: StaffDepartment, filters: StaffMarketFilters = {}) {
  const staff = departmentMembers(department);
  const projected=filters.season===undefined?staff:departmentMembers(expireStaffContracts(department,filters.season).department);
  const hired = new Set(staff.map(({ id }) => id));
  const budget = calculateStaffBudget(team);
  const term = filters.query?.trim().toLocaleLowerCase('en-GB');
  const rows = candidatesForDepartment(department, filters.season).flatMap((source) => {
    const candidate=filters.season===undefined?source:{...source,salary:staffOpeningDemand(source,team)};
    if (hired.has(candidate.id) || filters.employedElsewhere?.has(candidate.id) || (filters.department && filters.department !== candidate.department)
      || (filters.role && filters.role !== candidate.role)
      || (term && ![candidate.name, candidate.role, candidate.department].join(' ').toLocaleLowerCase('en-GB').includes(term))) return [];
    const ratings = staffRatings(candidate);
    if (filters.skill && typeof filters.minimum === 'number' && ratings[filters.skill] < filters.minimum) return [];
    const today=canHireStaffMember(staff,candidate,budget);
    const next=canHireStaffMember(projected,candidate,budget);
    const approval=today.canHire?next:today;
    if (filters.hireableOnly && !approval.canHire) return [];
    return [{ candidate, ratings, approval, primaryFit: roleFit(candidate, candidate.role).score,
      scoutFit: roleFit(candidate, 'Recruitment Scout').score }];
  });
  const sort = filters.sort ?? 'wage';
  return rows.sort((a, b) => {
    const order = sort === 'wage' ? a.candidate.salary - b.candidate.salary
      : sort === 'name' ? 0
        : sort === 'primaryFit' || sort === 'scoutFit' ? b[sort] - a[sort] : b.ratings[sort] - a.ratings[sort];
    return order || a.candidate.name.localeCompare(b.candidate.name, 'en-GB') || a.candidate.id.localeCompare(b.candidate.id);
  });
}
