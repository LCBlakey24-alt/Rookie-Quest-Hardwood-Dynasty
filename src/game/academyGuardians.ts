import type { Player, Team } from '../types/basketball';
import type { BritishAcademyState } from './britishAcademy';
import { careerRng } from './careerPipeline';
import { departmentMembers, type StaffDepartment } from './staffDepartment';
import { positionSkills } from './positionFamiliarity';
import { playerSkills, type Skill } from './playerSkills';

export const guardianConcerns = ['Playing time', 'Development', 'Education and travel', 'Wellbeing'] as const;
export const guardianPlans = ['balanced', 'development'] as const;
export type GuardianConcern = typeof guardianConcerns[number];
export type GuardianPlan = typeof guardianPlans[number];
export const GM_GUARDIAN_REVIEW_SLOTS = 2;
const clamp = (n: number, lower: number, upper: number) => Math.max(lower, Math.min(upper, n));

export type GuardianReview = {
  playerId: string;
  season: number;
  concern: GuardianConcern;
  plan: GuardianPlan;
  lead: string;
  trust: number;
  moraleChange: number;
  developmentSkill?: Skill;
};
export type GuardianLedger = { version: 1; reviews: GuardianReview[] };

/** All families are fictional abstractions. No guardian identity or contact details are generated. */
export function guardianConcern(playerId: string, season: number): GuardianConcern {
  return guardianConcerns[Math.floor(careerRng(`academy-guardian-v1:${playerId}:${season}`)() * guardianConcerns.length)];
}
export function guardianEligible(player: Player) {
  return Number.isInteger(player.age) && player.age >= 16 && player.age < 18;
}

export function guardianLeads(department?: StaffDepartment) {
  return departmentMembers(department).filter(member => member.role === 'Development Coach' ||
    (member.role === 'Assistant Coach' && member.personality === 'Youth Focused'));
}

export function guardianReviewHistory(state: BritishAcademyState): GuardianReview[] {
  const rows = state.guardians?.version === 1 && Array.isArray(state.guardians.reviews) ? state.guardians.reviews : [];
  const active = new Map(state.prospects.flatMap(prospect => prospect?.player?.id ? [[prospect.player.id, prospect.player] as const] : []));
  const seen = new Set<string>();
  return rows.filter(row => {
    if (!row || typeof row.playerId !== 'string' || !row.playerId.startsWith(`brit-academy-${state.clubId}-`) ||
      !Number.isSafeInteger(row.season) || row.season < 1 || row.season > state.season ||
      typeof row.lead !== 'string' || !row.lead.length || row.lead.length > 120 ||
      !Number.isInteger(row.trust) || row.trust < 0 || row.trust > 100 ||
      !Number.isInteger(row.moraleChange) || row.moraleChange < -4 || row.moraleChange > 6 ||
      !guardianPlans.includes(row.plan) || row.concern !== guardianConcern(row.playerId, row.season)) return false;
    const player = active.get(row.playerId);
    if (!player || !guardianEligible({ ...player, age: player.age - (state.season - row.season) })) return false;
    if (row.developmentSkill !== undefined && (row.plan !== 'development' || row.trust < 60 ||
      row.developmentSkill !== positionSkills[player.position][0])) return false;
    const key = `${row.playerId}:${row.season}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function guardianReviewStatus(state: BritishAcademyState, id: string) {
  const player = state.prospects.find(entry => entry.player.id === id)?.player;
  const history = guardianReviewHistory(state);
  const reviewed = history.find(row => row.playerId === id && row.season === state.season);
  const prior = history.filter(row => row.playerId === id).sort((a, b) => b.season - a.season)[0];
  const directRemaining = Math.max(0, GM_GUARDIAN_REVIEW_SLOTS - history.filter(row => row.season === state.season && row.lead === 'GM').length);
  return { eligible: !!player && guardianEligible(player), reviewed, trust: prior?.trust ?? 60,
    concern: guardianConcern(id, state.season), directRemaining };
}

/** Exactly one review per eligible prospect and season; rejected actions don't mutate state. */
export function reviewAcademyGuardian(state: BritishAcademyState, team: Team, id: string, season: number,
  plan: GuardianPlan, lead: string, department?: StaffDepartment): BritishAcademyState {
  if (state.clubId !== team.id || state.season !== season || !id.startsWith(`brit-academy-${team.id}-`) ||
    !guardianPlans.includes(plan)) return state;
  const status = guardianReviewStatus(state, id);
  const prospect = state.prospects.find(entry => entry.player.id === id);
  if (!status.eligible || status.reviewed || !prospect || team.roster.some(player => player.id === id)) return state;
  const member = lead === 'GM' ? undefined : guardianLeads(department).find(row => row.id === lead);
  if (lead === 'GM' ? !status.directRemaining : !member) return state;

  const needsBalance = status.concern === 'Education and travel' || status.concern === 'Wellbeing';
  // Both options protect education, rest and wellbeing. Families may prefer a lighter
  // schedule or a clearer supervised role-development plan; disagreement changes trust.
  const preferred = plan === (needsBalance ? 'balanced' : 'development');
  const staffAdjustment = member ? clamp(Math.round((member.development - 70) / 8), -2, 2) : 0;
  const trust = clamp(status.trust + (preferred ? 10 : -6) + staffAdjustment, 0, 100);
  const morale = clamp(prospect.player.morale + (preferred ? 4 : -2) + (staffAdjustment > 0 ? 1 : 0), 0, 100);
  const review: GuardianReview = { playerId: id, season, concern: status.concern, plan, lead, trust,
    moraleChange: morale - prospect.player.morale,
    ...(plan === 'development' && trust >= 60 ? { developmentSkill: positionSkills[prospect.player.position][0] } : {}) };
  return { ...state, prospects: state.prospects.map(entry => entry.player.id === id ? {
    ...entry, player: { ...entry.player, morale },
  } : entry), guardians: { version: 1, reviews: [...guardianReviewHistory(state), review] } };
}

/** A supervised plan gains at most one relevant skill only after the season has elapsed.
 * Called by academyFor using the pre-rollover state, so reloading cannot compound the gain. */
export function progressGuardianDevelopment(player: Player, state: BritishAcademyState, nextSeason: number): Player {
  if (nextSeason <= state.season || !guardianEligible(player)) return player;
  const review = guardianReviewHistory(state).find(row => row.playerId === player.id && row.season === state.season);
  const skill = review?.developmentSkill;
  if (!skill) return player;
  const current = playerSkills({ ...player, campSkillGains: undefined, teamTraining: undefined })[skill];
  return current < 99 ? { ...player, skills: { ...player.skills, [skill]: current + 1 } } : player;
}
