import { careerRng, generatedPersonName, staffAptitude } from './careerPipeline';
import { getExpiringPlayers } from './contracts';
import type { Player, Team } from '../types/basketball';
import { playerSkills } from './playerSkills';
import { calculateStaffBudget, canHireStaffMember, starterStaffPool, type StaffMember } from './staffManagement';

export type StaffDuty = 'training' | 'lineup';
export type StaffDepartment = { hires: string[]; training?: string; lineup?: string; pipeline?: PipelineCandidate[] };
type Policy = 'attack' | 'defence' | 'recovery' | 'youth';
type Brief = {
  department: 'Coaching' | 'Scouting' | 'Performance' | 'Front office';
  description: string;
  duties: StaffDuty[];
  policy?: Policy;
};
type Candidate = StaffMember & Brief;
type PipelineCandidate = Candidate & { age: number; arrived: number; formerPlayerId?: string };

function candidate(id: string, name: string, role: StaffMember['role'], salary: number,
  personality: StaffMember['personality'], ratings: Partial<StaffMember>, brief: Brief): Candidate {
  return {
    salary, contractYears: 1, evaluation: 60, development: 56, tacticalKnowledge: 54, medical: 38,
    scouting: 55, negotiation: 46, analytics: 58, ...ratings,
    id, name, role, personality, assignedTasks: [], ...brief,
  };
}

export const staffCandidates: Candidate[] = [
  candidate('staff-nia-okafor', 'Nia Okafor', 'Offensive Coordinator', 22000, 'Aggressive',
    { tacticalKnowledge: 84, development: 75, analytics: 72 },
    { department: 'Coaching', description: 'Plans attacking sessions and favours players who can create or finish shots.', duties: ['training', 'lineup'], policy: 'attack' }),
  candidate('staff-callum-shaw', 'Callum Shaw', 'Defensive Coordinator', 22000, 'Conservative',
    { tacticalKnowledge: 82, evaluation: 72, analytics: 67 },
    { department: 'Coaching', description: 'Runs defensive sessions and favours strong perimeter defenders and rim protectors.', duties: ['training', 'lineup'], policy: 'defence' }),
  candidate('staff-farah-ali', 'Farah Ali', 'Shooting Coach', 19000, 'Data Driven',
    { development: 83, tacticalKnowledge: 70, analytics: 76 },
    { department: 'Coaching', description: 'Runs attack sessions and flags shooting-zone strengths. Individual skill drills are future work.', duties: ['training'], policy: 'attack' }),
  candidate('staff-izzy-hughes', 'Izzy Hughes', 'Assistant Coach', 21000, 'Youth Focused',
    { evaluation: 69, development: 78, tacticalKnowledge: 72 },
    { department: 'Coaching', description: 'Breaks close lineup calls toward younger players with room to develop.', duties: ['lineup'], policy: 'youth' }),
  candidate('staff-asha-singh', 'Asha Singh', 'Strength & Conditioning Coach', 20000, 'Conservative',
    { medical: 78, development: 75, evaluation: 68 },
    { department: 'Performance', description: 'Calls for recovery sooner when players are carrying fatigue.', duties: ['training'], policy: 'recovery' }),
  candidate('staff-elin-morgan', 'Elin Morgan', 'Physio', 18000, 'Conservative',
    { medical: 90, evaluation: 82, scouting: 84, analytics: 77 },
    { department: 'Performance', description: 'Reports injuries and fatigue. Does not clear players or alter recovery time.', duties: [] }),
  candidate('staff-lucia-costa', 'Lucia Costa', 'International Scout', 21000, 'Data Driven',
    { scouting: 87, evaluation: 73, analytics: 76 },
    { department: 'Scouting', description: 'Offers a second opinion on club prospects now. Overseas scouting waits for playable international leagues.', duties: [] }),
  candidate('staff-malik-barnes', 'Malik Barnes', 'Recruitment Scout', 18500, 'Win Now',
    { scouting: 80, evaluation: 75, negotiation: 63 },
    { department: 'Scouting', description: 'Offers a win-now view of current players. External scouting assignments come later.', duties: [] }),
  candidate('staff-finn-murray', 'Finn Murray', 'Data Analyst', 17500, 'Data Driven',
    { analytics: 89, evaluation: 72 },
    { department: 'Front office', description: 'Reports your best available shooting zones. No automatic changes to tactics.', duties: [] }),
  candidate('staff-sophie-reed', 'Sophie Reed', 'Contracts Specialist', 19000, 'Balanced',
    { negotiation: 87, evaluation: 71, analytics: 73 },
    { department: 'Front office', description: 'Flags expiring player deals. Does not sign, sell or negotiate.', duties: [] }),
];

export function candidatesForDepartment(department?: StaffDepartment): Candidate[] {
  return [...staffCandidates, ...(department?.pipeline ?? [])];
}

export function advanceStaffPipeline(department: StaffDepartment | undefined, retiring: Player[], season: number, seed: number) {
  const rng = careerRng(`staff:${seed}:${season}`);
  const make = (id: string, name: string, scout: boolean, rating: number, age: number, formerPlayerId?: string): PipelineCandidate => ({
    ...candidate(id, name, scout ? 'Recruitment Scout' : 'Assistant Coach', 15000 + Math.max(0, rating - 66) * 350,
      scout ? 'Data Driven' : 'Youth Focused',
      scout ? { scouting: rating, evaluation: rating - 4, analytics: rating - 6 } : { development: rating, tacticalKnowledge: rating - 3 },
      scout
        ? { department: 'Scouting', description: 'Talent evaluation and a second opinion on your prospects.', duties: [] }
        : { department: 'Coaching', description: 'Supports lineup decisions with an eye for player development.', duties: ['lineup'], policy: 'youth' }),
    age, arrived: season, formerPlayerId,
  });
  const fresh = [false, true].map((scout, i) => make(`staff-intake-${season}-${i}`, generatedPersonName(rng), scout,
    65 + Math.floor(rng() * 18), 29 + Math.floor(rng() * 20)));
  const alumni = retiring.flatMap((player) => {
    const { teaching, spottingTalent } = staffAptitude(player);
    const scout = spottingTalent > teaching;
    const rating = Math.max(teaching, spottingTalent);
    return rating < 72 ? [] : [make(`staff-alumni-${player.id}`, player.name, scout, rating, player.age, player.id)];
  });
  const previous = (department?.pipeline ?? []).map((member) => ({ ...member, age: member.age + 1 }));
  const retiredStaff = previous.filter(({ age, id }) => age >= 67 && department?.hires.includes(id)).map(({ name }) => name);
  const pipeline = [...previous.filter(({ age, arrived, id }) => age < 67 && (department?.hires.includes(id) || season - arrived < 3)),
    ...fresh, ...alumni];
  return { department: normaliseDepartment({ ...department, hires: department?.hires ?? [], pipeline }), alumni, retiredStaff };
}

const starterLead: Record<StaffDuty, StaffMember> = { training: starterStaffPool[2], lineup: starterStaffPool[0] };

export function normaliseDepartment(value?: StaffDepartment | null): StaffDepartment | undefined {
  const ids = new Set(staffCandidates.map(({ id }) => id));
  const pipeline = Array.isArray(value?.pipeline) ? value.pipeline.filter((member) => {
    if (!member || typeof member.id !== 'string' || !/^staff-(intake|alumni)-/.test(member.id) || ids.has(member.id)
      || typeof member.name !== 'string' || !Number.isInteger(member.age) || !Number.isInteger(member.arrived)
      || !Number.isFinite(member.salary) || member.salary <= 0 || !Array.isArray(member.duties)
      || !['Assistant Coach', 'Recruitment Scout'].includes(member.role)) return false;
    ids.add(member.id);
    return true;
  }) : [];
  const candidates = [...staffCandidates, ...pipeline];
  const hires = Array.isArray(value?.hires) ? candidates.filter(({ id }) => value.hires.includes(id)).map(({ id }) => id) : [];
  if (!hires.length && !pipeline.length) return undefined;
  const next: StaffDepartment = { hires, ...(pipeline.length ? { pipeline } : {}) };
  for (const duty of ['training', 'lineup'] as const) {
    const id = value?.[duty];
    if (hires.includes(id ?? '') && candidates.some((member) => member.id === id && member.duties.includes(duty))) next[duty] = id;
  }
  return next;
}

export function departmentMembers(department?: StaffDepartment) {
  return [...starterStaffPool, ...candidatesForDepartment(department).filter(({ id }) => department?.hires.includes(id))];
}

export function dutyOptions(department: StaffDepartment | undefined, duty: StaffDuty) {
  return [starterLead[duty], ...candidatesForDepartment(department).filter(({ id, duties }) => department?.hires.includes(id) && duties.includes(duty))];
}

export function dutyLead(department: StaffDepartment | undefined, duty: StaffDuty) {
  const id = department?.[duty];
  const candidate = candidatesForDepartment(department).find((entry) => entry.id === id && department?.hires.includes(entry.id) && entry.duties.includes(duty));
  return { member: candidate ?? starterLead[duty], policy: candidate?.policy };
}

export function hireStaff(team: Team, department: StaffDepartment | undefined, candidateId: string) {
  const staff = departmentMembers(department);
  const target = candidatesForDepartment(department).find(({ id }) => id === candidateId);
  if (!target || staff.some(({ id }) => id === candidateId) || !canHireStaffMember(staff, target, calculateStaffBudget(team)).canHire) return department;
  return normaliseDepartment({ ...department, hires: [...(department?.hires ?? []), candidateId] });
}

export function releaseStaff(department: StaffDepartment | undefined, id: string) {
  if (!department?.hires.includes(id)) return department;
  return normaliseDepartment({ ...department, hires: department.hires.filter((hire) => hire !== id) });
}

export function assignStaff(department: StaffDepartment | undefined, duty: StaffDuty, id: string) {
  if (!department || !dutyOptions(department, duty).some((member) => member.id === id)) return department;
  return normaliseDepartment({ ...department, [duty]: id });
}

export function staffBriefForTeam(member: StaffMember, team: Team): string | undefined {
  if (member.role === 'Contracts Specialist') {
    const expiring = getExpiringPlayers(team);
    return expiring.length ? `Review these expiring deals: ${expiring.map(({ name }) => name).join(', ')}.` : 'No player contracts expire after this season.';
  }
  if (member.role === 'Physio') {
    const monitor = team.roster.filter((player) => player.injury || (player.fatigue ?? 0) >= 45);
    return monitor.length ? `Workload watch: ${monitor.map(({ name }) => name).join(', ')}.` : 'Nobody meets the injury or fatigue watch threshold.';
  }
  if (member.role === 'Data Analyst' || member.role === 'Shooting Coach') {
    const ratings = team.roster.filter((player) => !player.injury).map((player) => ({ player, skills: playerSkills(player) }));
    const top = (key: 'corner' | 'above' | 'mid') => [...ratings].sort((a, b) => b.skills[key] - a.skills[key])[0]?.player.name;
    return ratings.length ? `Best available options by rating: corner, ${top('corner')}; above the break, ${top('above')}; mid-range, ${top('mid')}.` : 'No healthy shooters to compare.';
  }
}
