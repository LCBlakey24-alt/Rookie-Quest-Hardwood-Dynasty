import type { StaffMember, StaffRole } from './staffManagement';

export const staffRatingGroups = [
  { name: 'Coaching & teaching', skills: {
    tacticalKnowledge: 'Game planning', offence: 'Offensive systems', defence: 'Defensive systems',
    development: 'Player development', shooting: 'Shooting mechanics', communication: 'Communication',
  } },
  { name: 'Scouting & analysis', skills: {
    evaluation: 'Current ability judgement', projection: 'Potential judgement', scouting: 'Player identification',
    network: 'Recruitment network', analytics: 'Data analysis',
  } },
  { name: 'Performance & front office', skills: {
    medical: 'Medical & rehab', workload: 'Workload planning', negotiation: 'Negotiation', contracts: 'Contract planning',
  } },
] as const;

export type StaffSkill = {
  [Index in 0 | 1 | 2]: keyof (typeof staffRatingGroups)[Index]['skills'];
}[0 | 1 | 2];
export type StaffRatings = Record<StaffSkill, number>;
type Department = 'Coaching' | 'Scouting' | 'Performance' | 'Front office' | 'Media';
type RoleProfile = { department: Department; weights: Partial<Record<StaffSkill, number>> };

export const staffRoleProfiles: Record<StaffRole, RoleProfile> = {
  'Assistant Coach': { department: 'Coaching', weights: { tacticalKnowledge: 35, evaluation: 25, communication: 20, offence: 10, defence: 10 } },
  'Offensive Coordinator': { department: 'Coaching', weights: { offence: 45, tacticalKnowledge: 25, analytics: 15, communication: 15 } },
  'Defensive Coordinator': { department: 'Coaching', weights: { defence: 45, tacticalKnowledge: 25, analytics: 15, communication: 15 } },
  'Development Coach': { department: 'Coaching', weights: { development: 45, projection: 20, communication: 25, workload: 10 } },
  'Shooting Coach': { department: 'Coaching', weights: { shooting: 45, development: 30, communication: 15, analytics: 10 } },
  'Strength & Conditioning Coach': { department: 'Performance', weights: { workload: 55, medical: 20, development: 15, communication: 10 } },
  'Physio': { department: 'Performance', weights: { medical: 65, workload: 20, communication: 15 } },
  'Head Scout': { department: 'Scouting', weights: { evaluation: 25, scouting: 25, projection: 25, network: 15, communication: 10 } },
  'Recruitment Scout': { department: 'Scouting', weights: { scouting: 30, evaluation: 30, projection: 20, analytics: 10, network: 10 } },
  'International Scout': { department: 'Scouting', weights: { network: 35, scouting: 30, projection: 20, evaluation: 15 } },
  'Data Analyst': { department: 'Front office', weights: { analytics: 55, evaluation: 20, tacticalKnowledge: 15, communication: 10 } },
  'Contracts Specialist': { department: 'Front office', weights: { contracts: 45, negotiation: 35, evaluation: 10, analytics: 10 } },
  'General Manager': { department: 'Front office', weights: { contracts: 30, negotiation: 25, evaluation: 20, network: 15, communication: 10 } },
  'Media Officer': { department: 'Media', weights: { communication: 45, analytics: 25, evaluation: 20, negotiation: 10 } },
  'Communications Director': { department: 'Media', weights: { communication: 45, negotiation: 30, evaluation: 15, analytics: 10 } },
};

export const staffRoles = Object.keys(staffRoleProfiles) as StaffRole[];
export const staffRatingLabels = Object.assign({}, ...staffRatingGroups.map(({ skills }) => skills)) as Record<StaffSkill, string>;

// Authored attributes are independent of job title. Flexibility is a preference, not a skill.
type Extra = [offence: number, defence: number, shooting: number, communication: number,
  projection: number, network: number, workload: number, contracts: number, flexibility: number];
const extras: Record<string, Extra> = {
  'staff-mara-owen': [77, 75, 64, 77, 64, 56, 67, 47, 68],
  'staff-jalen-reece': [48, 51, 40, 72, 85, 82, 39, 51, 52],
  'staff-elsie-ward': [66, 57, 72, 89, 84, 61, 70, 36, 80],
  'staff-tommy-kaur': [35, 48, 41, 76, 44, 36, 86, 40, 27],
  'staff-nia-okafor': [90, 58, 78, 76, 65, 63, 58, 47, 62],
  'staff-callum-shaw': [60, 90, 51, 73, 59, 53, 74, 53, 50],
  'staff-farah-ali': [76, 44, 91, 81, 73, 57, 64, 45, 71],
  'staff-izzy-hughes': [71, 73, 65, 85, 83, 64, 69, 49, 86],
  'staff-asha-singh': [33, 42, 37, 83, 67, 45, 93, 49, 59],
  'staff-elin-morgan': [42, 55, 43, 78, 87, 61, 86, 42, 43],
  'staff-lucia-costa': [52, 50, 46, 78, 88, 94, 45, 57, 70],
  'staff-malik-barnes': [55, 57, 44, 76, 68, 72, 43, 66, 53],
  'staff-finn-murray': [61, 68, 65, 69, 72, 51, 57, 68, 84],
  'staff-sophie-reed': [44, 43, 39, 83, 60, 79, 46, 92, 47],
};

function extraRatings(member: StaffMember): Extra {
  return extras[member.id] ?? [
    member.tacticalKnowledge, member.tacticalKnowledge, member.development, Math.round((member.evaluation + member.development) / 2),
    member.evaluation, member.scouting, member.medical, member.negotiation, 50,
  ];
}

export function staffRatings(member: StaffMember): StaffRatings {
  const [offence, defence, shooting, communication, projection, network, workload, contracts] = extraRatings(member);
  const { tacticalKnowledge, development, evaluation, scouting, analytics, medical, negotiation } = member;
  return { tacticalKnowledge, offence, defence, development, shooting, communication, evaluation, projection, scouting, network, analytics, medical, workload, negotiation, contracts };
}

export function roleFit(member: StaffMember, role: StaffRole) {
  const ratings = staffRatings(member);
  const { weights } = staffRoleProfiles[role];
  const factors = (Object.entries(weights) as [StaffSkill, number][])
    .map(([skill, weight]) => ({ skill, weight, rating: ratings[skill] }))
    .sort((a, b) => b.weight - a.weight);
  const divisor = factors.reduce((sum, factor) => sum + factor.weight, 0);
  return {
    score: Math.round(factors.reduce((sum, { weight, rating }) => sum + weight * rating, 0) / divisor),
    factors,
  };
}

export function roleInterest(member: StaffMember, target: StaffRole) {
  const flexibility = extraRatings(member)[8];
  if (member.role === target) return { level: 'Preferred role', flexibility, reason: 'This is their primary job, not an accepted offer.' };
  const sameDepartment = staffRoleProfiles[member.role].department === staffRoleProfiles[target].department;
  // A good match still cannot guarantee consent to a change of career.
  const interest = flexibility + (sameDepartment ? 18 : -15);
  const level = interest >= 65 ? 'Open to discussion' : interest >= 45 ? 'Would need convincing' : 'Likely to decline';
  return {
    level, flexibility,
    reason: sameDepartment ? 'Different job in their current department.' : 'Switching departments may not appeal to them, regardless of their fit score.',
  };
}
