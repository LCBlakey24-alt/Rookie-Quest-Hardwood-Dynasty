import openingStaff from '../data/openingStaff.json';
import { careerRng, generatedPersonName, staffAptitude } from './careerPipeline';
import type { PlayerAppearance } from './clubVisuals';
import { getExpiringPlayers } from './contracts';
import type { Player, Team } from '../types/basketball';
import { staffOpeningDemand } from './staffWages';
import { playerSkills } from './playerSkills';
import { calculateStaffBudget, canHireStaffMember, starterStaffPool, type StaffMember, type StaffRole, type StaffTask } from './staffManagement';

export type StaffDuty = 'training' | 'lineup';
export type HiringRole = Exclude<StaffRole,'General Manager'>;
export type StaffTerms = { role: HiringRole; salary: number; years: number };
export type StaffEmploymentContract = { role: HiringRole; salary: number; startsIn: number; endsAfter: number };
export type StaffNegotiation = {
  candidateId: string; season: number; terms: StaffTerms; reply: 'Accepted'|'Counter'|'Declined';
  counter?: StaffTerms; renewal?: true; reason: string; wageModel?: 'role-demand-v1';
};
export type StaffDepartment = { openingClubV1?: string; hires: string[]; training?: string; lineup?: string; pipeline?: PipelineCandidate[];
  contracts?: Record<string,StaffEmploymentContract>; renewals?: Record<string,StaffEmploymentContract>; offer?: StaffNegotiation };
type Policy = 'attack' | 'defence' | 'recovery' | 'youth';
type Brief = {
  department: 'Coaching' | 'Scouting' | 'Performance' | 'Front office' | 'Media';
  description: string;
  duties: StaffDuty[];
  policy?: Policy;
};
export type StaffCandidate = StaffMember & Brief & { age?: number };
type Candidate = StaffCandidate;
type PipelineCandidate = Candidate & { age: number; arrived: number; formerPlayerId?: string; appearance?: PlayerAppearance };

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
    { department: 'Coaching', description: 'Runs attack sessions and flags shooting-zone strengths. Can lead eligible team drills.', duties: ['training'], policy: 'attack' }),
  candidate('staff-izzy-hughes', 'Izzy Hughes', 'Assistant Coach', 21000, 'Youth Focused',
    { evaluation: 69, development: 78, tacticalKnowledge: 72 },
    { department: 'Coaching', description: 'Breaks close lineup calls toward younger players with room to develop.', duties: ['lineup'], policy: 'youth' }),
  candidate('staff-asha-singh', 'Asha Singh', 'Strength & Conditioning Coach', 20000, 'Conservative',
    { medical: 78, development: 75, evaluation: 68 },
    { department: 'Performance', description: 'Calls for recovery sooner when players are carrying fatigue.', duties: ['training'], policy: 'recovery' }),
  candidate('staff-elin-morgan', 'Elin Morgan', 'Physio', 18000, 'Conservative',
    { medical: 90, evaluation: 82, scouting: 84, analytics: 77 },
    { department: 'Performance', description: 'Available for assessments and supervised recovery in the Medical Room.', duties: [] }),
  candidate('staff-lucia-costa', 'Lucia Costa', 'International Scout', 21000, 'Data Driven',
    { scouting: 87, evaluation: 73, analytics: 76 },
    { department: 'Scouting', description: 'Writes named scouting reports for eligible recruitment targets.', duties: [] }),
  candidate('staff-malik-barnes', 'Malik Barnes', 'Recruitment Scout', 18500, 'Win Now',
    { scouting: 80, evaluation: 75, negotiation: 63 },
    { department: 'Scouting', description: 'Can write free-agent reports and offers a win-now view of current players.', duties: [] }),
  candidate('staff-finn-murray', 'Finn Murray', 'Data Analyst', 17500, 'Data Driven',
    { analytics: 89, evaluation: 72 },
    { department: 'Front office', description: 'Reports your best available shooting zones. No automatic changes to tactics.', duties: [] }),
  candidate('staff-sophie-reed', 'Sophie Reed', 'Contracts Specialist', 19000, 'Balanced',
    { negotiation: 87, evaluation: 71, analytics: 73 },
    { department: 'Front office', description: 'Flags expiring player deals. Does not sign, sell or negotiate.', duties: [] }),
];

const marketProfiles: Record<Exclude<StaffMember['role'], 'General Manager'>, { brief: Brief; primary: (rating: number) => Partial<StaffMember> }> = {
  'Assistant Coach': { brief: { department: 'Coaching', description: 'Advises on lineups and leads eligible team sessions.', duties: ['training', 'lineup'] }, primary: (r) => ({ tacticalKnowledge: r, evaluation: r - 2 }) },
  'Offensive Coordinator': { brief: { department: 'Coaching', description: 'Plans attacking sessions and favours players who can create or finish shots.', duties: ['training', 'lineup'], policy: 'attack' }, primary: (r) => ({ tacticalKnowledge: r, development: r - 4 }) },
  'Defensive Coordinator': { brief: { department: 'Coaching', description: 'Runs defensive sessions and favours strong perimeter defenders and rim protectors.', duties: ['training', 'lineup'], policy: 'defence' }, primary: (r) => ({ tacticalKnowledge: r, evaluation: r - 6 }) },
  'Development Coach': { brief: { department: 'Coaching', description: 'Leads development sessions and favours younger players in close selection decisions.', duties: ['training', 'lineup'], policy: 'youth' }, primary: (r) => ({ development: r, evaluation: r - 5 }) },
  'Shooting Coach': { brief: { department: 'Coaching', description: 'Helps plan attacking sessions, leads team drills and reviews shooting-zone strengths.', duties: ['training'], policy: 'attack' }, primary: (r) => ({ development: r, tacticalKnowledge: r - 7 }) },
  'Strength & Conditioning Coach': { brief: { department: 'Performance', description: 'Plans physical preparation and recovery; eligible staff support supervised rehab.', duties: ['training'], policy: 'recovery' }, primary: (r) => ({ medical: r, development: r - 6 }) },
  'Physio': { brief: { department: 'Performance', description: 'Assesses injuries and supports supervised recovery in the Medical Room.', duties: [] }, primary: (r) => ({ medical: r, evaluation: r - 5 }) },
  'Head Scout': { brief: { department: 'Scouting', description: 'Writes named scouting reports with estimates of player strengths and weaknesses.', duties: [] }, primary: (r) => ({ scouting: r, evaluation: r - 2 }) },
  'Recruitment Scout': { brief: { department: 'Scouting', description: 'Writes named reports to compare available players before making an offer.', duties: [] }, primary: (r) => ({ scouting: r, evaluation: r - 6 }) },
  'International Scout': { brief: { department: 'Scouting', description: 'Writes named reports for eligible targets in the recruitment pool.', duties: [] }, primary: (r) => ({ scouting: r, evaluation: r - 4 }) },
  'Data Analyst': { brief: { department: 'Front office', description: 'Reports available shooting-zone strengths without changing lineups or tactics.', duties: [] }, primary: (r) => ({ analytics: r, evaluation: r - 5 }) },
  'Contracts Specialist': { brief: { department: 'Front office', description: 'Flags expiring player deals. The GM still makes the final contract decisions.', duties: [] }, primary: (r) => ({ negotiation: r, evaluation: r - 8 }) },
  'Media Officer': { brief: { department: 'Media', description: 'Produces official club social posts and accurate match updates.', duties: [] }, primary: r => ({ evaluation:r, negotiation:r-4, analytics:r-2 }) },
  'Communications Director': { brief: { department: 'Media', description: 'Leads club communications and improves the quality of public statements.', duties: [] }, primary: r => ({ evaluation:r, negotiation:r, analytics:r-5 }) },
};

// Keep v1 generation order append-only so a saved staff ID keeps its original profile.
const extendedMarket = (() => {
  const rng = careerRng('staff-recruitment-market-v1');
  const used = new Set([...staffCandidates, ...starterStaffPool].map(({ name }) => name));
  const personalities = ['Balanced', 'Data Driven', 'Youth Focused', 'Win Now', 'Conservative', 'Aggressive'] as const;
  return (Object.entries(marketProfiles) as [keyof typeof marketProfiles, typeof marketProfiles[keyof typeof marketProfiles]][])
    .flatMap(([role, profile]) => [65, 74, 85].map((base, tier) => {
      let name: string;
      do name = generatedPersonName(rng); while (used.has(name));
      used.add(name);
      const rating = base + Math.floor(rng() * 8);
      const cost = [12500, 16500, 21500][tier] + 500 * Math.floor(rng() * 5);
      const id = `staff-market-v1-${role.toLowerCase().replace(/[^a-z]+/g, '-')}-${tier + 1}`;
      return candidate(id, name, role, cost, personalities[Math.floor(rng() * personalities.length)],
        { analytics: Math.min(95, rating - 6 + Math.floor(rng() * 9)), ...profile.primary(rating) }, profile.brief);
    }));
})();

const baseMarket = [...staffCandidates, ...extendedMarket];
export const staffRetirementAge = 67;
// Original candidates had no saved ages. Derive a stable opening age from their
// unchanged ID, so every older save keeps its names, appearance and role history.
function foundingStaffAge(id: string, season: number) {
  return 29 + Math.floor(careerRng(`staff-founding-age-v1:${id}`)() * 22) + Math.max(0, season - 1);
}


export const hiringRoles = Object.keys(marketProfiles) as HiringRole[];
export const staffSalaryValid = (n:unknown):n is number => typeof n==='number'&&Number.isSafeInteger(n)&&n>=10000&&n<=250000;
const seasonValid = (n:unknown):n is number => typeof n==='number'&&Number.isSafeInteger(n)&&n>=1&&n<7000;
export function staffTermsValid(terms?: StaffTerms): terms is StaffTerms {
  return Boolean(terms&&hiringRoles.includes(terms.role)&&staffSalaryValid(terms.salary)&&Number.isInteger(terms.years)&&terms.years>=1&&terms.years<=3);
}
function validContract(contract?: StaffEmploymentContract): contract is StaffEmploymentContract {
  return Boolean(contract&&hiringRoles.includes(contract.role)&&staffSalaryValid(contract.salary)&&seasonValid(contract.startsIn)
    &&seasonValid(contract.endsAfter)&&contract.endsAfter>=contract.startsIn&&contract.endsAfter<contract.startsIn+3);
}
function validOffer(offer:StaffNegotiation|undefined,candidates:Candidate[],hires:string[],contracts:Record<string,StaffEmploymentContract>,renewals:Record<string,StaffEmploymentContract>): offer is StaffNegotiation {
  return Boolean(offer&&seasonValid(offer.season)&&staffTermsValid(offer.terms)&&typeof offer.reason==='string'&&offer.reason.length<=180
    &&(offer.wageModel===undefined||offer.wageModel==='role-demand-v1')
    &&['Accepted','Counter','Declined'].includes(offer.reply)&&(!offer.counter&&offer.reply!=='Counter'
      || offer.reply==='Counter'&&staffTermsValid(offer.counter)&&offer.counter.role===offer.terms.role)
    &&(offer.renewal===true
      ? Boolean(hires.includes(offer.candidateId)&&contracts[offer.candidateId]?.endsAfter===offer.season-1&&!renewals[offer.candidateId])
      : offer.renewal===undefined&&!hires.includes(offer.candidateId))&&candidates.some(row=>row.id===offer.candidateId));
}

const tasksForRole: Record<HiringRole,StaffTask[]> = {
  'Assistant Coach':['Rotation Advice','Opponent Preview'],
  'Offensive Coordinator':['Training Plans','Opponent Preview'],
  'Defensive Coordinator':['Training Plans','Opponent Preview'],
  'Development Coach':['Training Plans','Player Evaluation'],
  'Shooting Coach':['Training Plans'],
  'Strength & Conditioning Coach':['Training Plans','Injury Management'],
  Physio:['Injury Management'],
  'Head Scout':['Player Evaluation','Scouting Reports','Free Agent Shortlist'],
  'Recruitment Scout':['Scouting Reports','Free Agent Shortlist'],
  'International Scout':['Scouting Reports','Free Agent Shortlist'],
  'Data Analyst':['Opponent Preview','Player Evaluation'],
  'Contracts Specialist':['Contract Recommendations'],
  'Media Officer':['Media Relations'],
  'Communications Director':['Media Relations'],
};

function hiredProfile(candidate:Candidate, contract?:StaffEmploymentContract):Candidate {
  if (!validContract(contract)) return candidate;
  const { policy: _previousPolicy, ...original } = candidate;
  void _previousPolicy;
  return {...original,...marketProfiles[contract.role].brief,role:contract.role,salary:contract.salary,
    contractYears:contract.endsAfter-contract.startsIn+1,assignedTasks:tasksForRole[contract.role]};
}

export function employedStaffCandidates(department?: StaffDepartment) {
  return candidatesForDepartment(department).filter(({id})=>department?.hires.includes(id))
    .map(row=>hiredProfile(row,department?.contracts?.[row.id]));
}

export function staffDealsEnding(department:StaffDepartment|undefined,season:number) {
  return employedStaffCandidates(department)
    .filter(({id})=>department?.contracts?.[id]?.endsAfter===season&&!department?.renewals?.[id]);
}

export function expireStaffContracts(department:StaffDepartment|undefined,season:number) {
  if (!department?.contracts) return { department, expired:[] as string[] };
  const expired:string[]=[];
  const hires:string[]=[];
  const contracts={...department.contracts};
  const renewals={...department.renewals};
  let changed=false;
  for (const member of employedStaffCandidates(department)) {
    const id=member.id, renewal=renewals[id];
    if (renewal && renewal.startsIn<=season) {
      contracts[id]=renewal;
      delete renewals[id];
      changed=true;
    }
    if ((contracts[id]?.endsAfter??Infinity)<season) {
      expired.push(member.name);
      changed=true;
    } else hires.push(id);
  }
  return {department:changed?normaliseDepartment({...department,hires,contracts,renewals}):department,expired};
}


export function candidatesForDepartment(department?: StaffDepartment, season?: number): Candidate[] {
  const existing = [...baseMarket, ...(department?.pipeline ?? [])];
  if (!Number.isSafeInteger(season) || (season ?? 0) < 1) return existing;
  return [...baseMarket.map(member => ({ ...member, age: foundingStaffAge(member.id, season!) })),
    ...(department?.pipeline ?? [])].filter(member => (member.age ?? 0) < staffRetirementAge);
}

export function advanceStaffPipeline(department: StaffDepartment | undefined, retiring: Player[], season: number, seed: number) {
  const rng = careerRng(`staff:${seed}:${season}`);
  const make = (id: string, name: string, scout: boolean, rating: number, age: number, formerPlayerId?: string, appearance?: PlayerAppearance): PipelineCandidate => ({
    ...candidate(id, name, scout ? 'Recruitment Scout' : 'Assistant Coach', 15000 + Math.max(0, rating - 66) * 350,
      scout ? 'Data Driven' : 'Youth Focused',
      scout ? { scouting: rating, evaluation: rating - 4, analytics: rating - 6 } : { development: rating, tacticalKnowledge: rating - 3 },
      scout
        ? { department: 'Scouting', description: 'Talent evaluation and a second opinion on your prospects.', duties: [] }
        : { department: 'Coaching', description: 'Supports lineup decisions with an eye for player development.', duties: ['lineup'], policy: 'youth' }),
    age, arrived: season, formerPlayerId, ...(appearance ? { appearance } : {}),
  });
  // Preserve the exact two legacy intake faces, names and IDs. Extra specialists
  // are appended after their original RNG draws so old saved careers do not drift.
  const fresh = [false, true].map((scout, i) => make(`staff-intake-${season}-${i}`, generatedPersonName(rng), scout,
    65 + Math.floor(rng() * 18), 29 + Math.floor(rng() * 20)));
  const alumni = retiring.flatMap((player) => {
    const { teaching, spottingTalent } = staffAptitude(player);
    const scout = spottingTalent > teaching;
    const rating = Math.max(teaching, spottingTalent);
    return rating < 72 ? [] : [make(`staff-alumni-${player.id}`, player.name, scout, rating, player.age, player.id, player.appearance)];
  });
  const isMedia=(member:Candidate)=>member.role==='Media Officer'||member.role==='Communications Director';
  const usedNames = new Set([...baseMarket, ...(department?.pipeline ?? []), ...fresh, ...alumni].filter(member=>!isMedia(member)).map(member => member.name));
  const newName = () => {
    for (let i = 0; i < 100; i++) {
      const name = generatedPersonName(rng);
      if (!usedNames.has(name)) { usedNames.add(name); return name; }
    }
    throw new Error('Staff name pool exhausted');
  };
  // Six additional hires per season rotate through every specialist profession
  // across two intakes. All uniforms and likenesses remain locally generated.
  const legacyRoles=hiringRoles.filter(role=>role!=='Media Officer'&&role!=='Communications Director');
  const specialists: PipelineCandidate[] = Array.from({ length: 6 }, (_, slot) => {
    const role = legacyRoles[((season - 1) * 6 + slot) % legacyRoles.length];
    const profile = marketProfiles[role];
    const rating = 65 + Math.floor(rng() * 20);
    const specialist = candidate(`staff-intake-${season}-${slot + 2}`, newName(), role,
      13000 + Math.max(0, rating - 65) * 400,
      role === 'Physio' || role === 'Strength & Conditioning Coach' ? 'Conservative' : 'Data Driven',
      profile.primary(rating), profile.brief);
    return { ...specialist, age: 27 + Math.floor(rng() * 26), arrived: season };
  });
  // Append media hires without changing the original six specialist IDs or role cycle.
  for(const member of [...baseMarket,...(department?.pipeline??[])].filter(isMedia))usedNames.add(member.name);
  for(const [index,role] of (['Media Officer','Communications Director'] as const).entries()){
    const profile=marketProfiles[role],rating=65+Math.floor(rng()*20);
    specialists.push({...candidate(`staff-intake-${season}-${8+index}`,newName(),role,
      13000+Math.max(0,rating-65)*400,'Data Driven',profile.primary(rating),profile.brief),
      age:27+Math.floor(rng()*26),arrived:season});
  }
  const expiring = expireStaffContracts(department, season);
  department = expiring.department;
  const previous = (department?.pipeline ?? []).map(member => ({ ...member, age: member.age + 1 }));
  const retiringPipeline = previous.filter(member => member.age >= staffRetirementAge);
  const retiringFounders = baseMarket.filter(member => department?.hires.includes(member.id)
    && foundingStaffAge(member.id, season) >= staffRetirementAge);
  const retiringIds = new Set([...retiringPipeline, ...retiringFounders].map(member => member.id));
  const retiredStaff = [...retiringPipeline, ...retiringFounders]
    .filter(member => department?.hires.includes(member.id)).map(member => member.name);
  const pipeline = [...previous.filter(member => member.age < staffRetirementAge
      && (department?.hires.includes(member.id) || season - member.arrived < 3)),
    ...fresh, ...specialists, ...alumni];
  const hires = (department?.hires ?? []).filter(id => !retiringIds.has(id));
  const contracts = Object.fromEntries(Object.entries(department?.contracts ?? {}).filter(([id]) => !retiringIds.has(id)));
  const renewals = Object.fromEntries(Object.entries(department?.renewals ?? {}).filter(([id]) => !retiringIds.has(id)));
  const offer = department?.offer?.season === season && !retiringIds.has(department.offer.candidateId)
    ? department.offer : undefined;
  return { department: normaliseDepartment({ ...department, hires, contracts, renewals, pipeline, offer }),
    alumni, retiredStaff, expiredStaff: expiring.expired };
}

// Unversioned saves and Bristol use the original four IDs. Appointments at
// other clubs retain the same local team even when every extra hire leaves.
const founders: Record<string, { name: string; portrait: number }[]> = openingStaff;
export function openingDepartment(clubId: string): StaffDepartment | undefined {
  return Object.hasOwn(founders, clubId) ? { openingClubV1: clubId, hires: [] } : undefined;
}

function foundingStaff(department?: StaffDepartment): StaffMember[] {
  const club = department?.openingClubV1;
  if (!club || !Object.hasOwn(founders, club)) return starterStaffPool;
  return starterStaffPool.map((role, i) => ({
    ...role, ...founders[club][i], id: 'staff-club-' + club + '-' + i,
  }));
}

const starterLead = (department: StaffDepartment | undefined, duty: StaffDuty) =>
  foundingStaff(department)[duty === 'training' ? 2 : 0];

export function normaliseDepartment(value?: StaffDepartment | null): StaffDepartment | undefined {
  const ids = new Set(baseMarket.map(({ id }) => id));
  const pipeline = Array.isArray(value?.pipeline) ? value.pipeline.filter((member) => {
    if (!member || typeof member.id !== 'string' || !/^staff-(intake|alumni)-/.test(member.id) || ids.has(member.id)
      || typeof member.name !== 'string' || !Number.isInteger(member.age) || !Number.isInteger(member.arrived)
      || !Number.isFinite(member.salary) || member.salary <= 0 || !Array.isArray(member.duties)
      || !hiringRoles.includes(member.role as HiringRole)) return false;
    ids.add(member.id);
    return true;
  }) : [];
  const candidates = [...baseMarket, ...pipeline];
  const hires = Array.isArray(value?.hires) ? candidates.filter(({ id }) => value.hires.includes(id)
    &&(!value.contracts||!Object.hasOwn(value.contracts,id)||validContract(value.contracts[id]))).map(({ id }) => id) : [];
  const contracts=Object.fromEntries(hires.flatMap(id=>validContract(value?.contracts?.[id])?[[id,value.contracts[id]]]:[]));
  const renewals=Object.fromEntries(hires.flatMap(id=>{
    const renewal=value?.renewals?.[id];
    return validContract(renewal)&&contracts[id]?.endsAfter===renewal.startsIn-1?[[id,renewal]]:[];
  }));
  const offer=validOffer(value?.offer,candidates,hires,contracts,renewals)?value.offer:undefined;
  const openingClubV1 = value?.openingClubV1;
  const opening = typeof openingClubV1 === 'string' && Object.hasOwn(founders, openingClubV1) ? { openingClubV1 } : undefined;
  if (!hires.length && !pipeline.length && !offer && !opening) return undefined;
  const next: StaffDepartment = { ...opening, hires, ...(pipeline.length ? { pipeline } : {}),
    ...(Object.keys(contracts).length?{contracts}:{}),...(Object.keys(renewals).length?{renewals}:{}),...(offer?{offer}:{}) };
  for (const duty of ['training', 'lineup'] as const) {
    const id = value?.[duty];
    if (hires.includes(id ?? '') && employedStaffCandidates(next).some((member) => member.id === id && member.duties.includes(duty))) next[duty] = id;
  }
  return next;
}

export function departmentMembers(department?: StaffDepartment) {
  return [...foundingStaff(department), ...employedStaffCandidates(department)];
}

export function dutyOptions(department: StaffDepartment | undefined, duty: StaffDuty) {
  return [starterLead(department, duty), ...employedStaffCandidates(department).filter(({ duties }) => duties.includes(duty))];
}

export function dutyLead(department: StaffDepartment | undefined, duty: StaffDuty) {
  const id = department?.[duty];
  const candidate = employedStaffCandidates(department).find((entry) => entry.id === id && entry.duties.includes(duty));
  return { member: candidate ?? starterLead(department, duty), policy: candidate?.policy };
}

export function hireStaff(team: Team, department: StaffDepartment | undefined, candidateId: string,
  employedElsewhere?: ReadonlySet<string>, startsIn?: number) {
  if (employedElsewhere?.has(candidateId) || startsIn !== undefined && !seasonValid(startsIn)) return department;
  const staff = departmentMembers(department);
  const projected = startsIn===undefined ? staff : departmentMembers(expireStaffContracts(department,startsIn).department);
  const source = candidatesForDepartment(department, startsIn).find(({ id }) => id === candidateId);
  const target = source&&startsIn!==undefined?{...source,salary:staffOpeningDemand(source,team)}:source;
  if (!target || staff.some(({ id }) => id === candidateId) || !canHireStaffMember(staff, target, calculateStaffBudget(team)).canHire
    || !canHireStaffMember(projected, target, calculateStaffBudget(team)).canHire) return department;
  const contract = startsIn !== undefined && target.role !== 'General Manager'
    ? { role: target.role, salary: target.salary, startsIn, endsAfter: startsIn } : undefined;
  return normaliseDepartment({
    ...department, hires: [...(department?.hires ?? []), candidateId],
    ...(contract ? { contracts: { ...department?.contracts, [candidateId]: contract } } : {}),
  });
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
