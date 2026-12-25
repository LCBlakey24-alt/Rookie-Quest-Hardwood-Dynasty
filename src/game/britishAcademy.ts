import type { Player, Position, Team } from '../types/basketball';
import { careerRng, generatedPersonName } from './careerPipeline';
import { entrantPortrait } from './portraitCohorts';
import type { CareerPortraits } from './careerPortraits';
import { canSubmitFreeAgentOffer } from './freeAgents';
import { playerSkills, seedShootingRatings, skillLabels, type Skill } from './playerSkills';
import { recruitmentScouts } from './recruitment';
import type { StaffDepartment } from './staffDepartment';
import { leagueForClub, type LeagueKey } from '../data/competitions';
import { academyName } from './peopleNames';
import { guardianEligible, guardianReviewHistory, progressGuardianDevelopment, type GuardianLedger } from './academyGuardians';

export const ACADEMY_SENIOR_MIN_AGE = 18;
export const ACADEMY_FINAL_AGE = 19;
export const ACADEMY_DEAL_WAGE = 22000;
export const ACADEMY_DEAL_YEARS = 1;
const positions: readonly Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
const archetypes = ['Floor General', 'Sharpshooter', 'Two-Way Wing', 'Stretch Big', 'Rim Protector'] as const;
const skills = Object.keys(skillLabels) as Skill[];

type AcademyProspect = { player: Player; intakeSeason: number };
type AcademyReport = { playerId: string; coach: string; season: number;
  bands: { skill: Skill; low: number; high: number }[] };
export type BritishAcademyState = {
  clubId: string;
  season: number;
  prospects: AcademyProspect[];
  reports: AcademyReport[];
  promotions: { playerId: string; name: string; season: number }[];
  guardians?: GuardianLedger;
};

/** First and last names an academy draws on, plus full names already taken in the league. */
export type AcademyNames = { given: string[]; family: string[]; taken: ReadonlySet<string> };

/** Every club in every league runs an academy. Outside the BSBL, prospects get fictional local names made by
 * recombining first and last names already in that league's stock rosters; the BSBL keeps its original list. */
export function academyNamesFor(league: LeagueKey, clubs: Team[]): AcademyNames | undefined {
  if (league === 'BSBL') return undefined;
  const given = new Set<string>(), family = new Set<string>(), taken = new Set<string>();
  for (const club of clubs) for (const { name: full } of club.roster) {
    taken.add(full);
    // Stock rosters mark repeated names with a trailing initial ("J."); it is not part of the family name.
    const name = full.replace(/ [A-Z]\.$/, '');
    const cut = name.indexOf(' ');
    if (cut <= 0 || cut === name.length - 1) continue;
    given.add(name.slice(0, cut));
    family.add(name.slice(cut + 1));
  }
  return given.size && family.size ? { given: [...given].sort(), family: [...family].sort(), taken } : undefined;
}

export function academyPathway(league: LeagueKey) {
  return league === 'BSBL' ? 'British development pathway' : 'Youth development pathway';
}

function clubIntake(team: Team, season: number, seed: number, portraits?: CareerPortraits, names?: AcademyNames): AcademyProspect[] {
  const rng = careerRng(`british-academy:${seed}:${team.id}:${season}`);
  const league = leagueForClub(team.id);
  const used = new Set<string>();
  const shift = Math.floor(rng() * positions.length);
  const draw = (list: string[]) => list[Math.floor(rng() * list.length)];
  return [16, 17, 18, 19].map((age, index) => {
    let name: string;
    let tries = 0;
    do name = names ? `${draw(names.given)} ${draw(names.family)}` : generatedPersonName(rng);
    while ((used.has(name) || names?.taken.has(name)) && ++tries < 60);
    // A league whose stock rosters use every combination follows the stock rule and adds an initial.
    if (names?.taken.has(name)) {
      const base = name;
      name = ['J', 'K', 'M', 'R', 'S', 'T'].map((initial) => `${base} ${initial}.`)
        .find((candidate) => !names.taken.has(candidate) && !used.has(candidate)) ?? base;
    }
    used.add(name);
    // The draws above still happen, so ratings and positions are the same whichever name is used.
    name = academyName(portraits, league, season, index) ?? name;
    const offset = (index + shift) % positions.length;
    const base = 50 + (age - 16) * 2 + Math.floor(rng() * 9);
    const id = `brit-academy-${team.id}-${season}-${index + 1}`;
    return { intakeSeason: season, player: seedShootingRatings({
      id, name, age, position: positions[offset], archetype: archetypes[offset], role: 'Prospect',
      overall: base, potential: Math.min(89, base + 10 + Math.floor(rng() * 15)),
      form: 65, morale: 69, fatigue: 0, ...entrantPortrait(id, season, portraits, `${seed}:${id}`),
    }) };
  });
}

/** Seeded fictional academy cohort; never consumes the match random stream. */
export function academyFor(state: BritishAcademyState | undefined, team: Team, season: number, seed: number, portraits?: CareerPortraits, names?: AcademyNames): BritishAcademyState {
  const past = state?.clubId === team.id && Array.isArray(state.prospects) &&
    Array.isArray(state.promotions) && Array.isArray(state.reports) && state.season <= season ? state : undefined;
  const ownedIds = new Set(team.roster.map(({ id }) => id));
  const promotions = (past?.promotions ?? []).filter((row) => row?.season >= season - 3);
  for (const row of promotions) ownedIds.add(row.playerId);
  const prospects = past
    ? [...past.prospects.flatMap((prospect) => {
      if (!prospect?.player?.id || ownedIds.has(prospect.player.id)) return [];
      const age = prospect.player.age + season - past.season;
      return age <= ACADEMY_FINAL_AGE ? [{ ...prospect, player: { ...progressGuardianDevelopment(prospect.player, past, season), age } }] : [];
    }), ...(past.season < season ? clubIntake(team, season, seed, portraits, names) : [])]
    : clubIntake(team, season, seed, portraits, names);
  const available = prospects.filter(({ player }) => !ownedIds.has(player.id));
  const activeIds = new Set(available.map(({ player }) => player.id));
  const minorIds = new Set(available.filter(({ player }) => guardianEligible(player)).map(({ player }) => player.id));
  const reviews = past?.guardians ? guardianReviewHistory(past).filter((row) => minorIds.has(row.playerId)) : [];
  return { clubId: team.id, season, prospects: available, promotions,
    ...(reviews.length ? { guardians: { version: 1, reviews } } : {}),
    reports: (past?.reports ?? []).filter((row) => row?.season === season && activeIds.has(row.playerId)) };
}

export const academyScouts = recruitmentScouts;

export function scoutAcademyProspect(state: BritishAcademyState, id: string, scoutId: string, department?: StaffDepartment): BritishAcademyState {
  const prospect = state.prospects.find(({ player }) => player.id === id);
  const scout = academyScouts(department).find((row) => row.id === scoutId);
  if (!prospect || !scout) return state;
  const score = playerSkills(prospect.player);
  const spread = Math.max(4, Math.round((103 - scout.scouting) / 3.2));
  const drift = Math.max(1, Math.round((99 - scout.evaluation) / 10));
  const rng = careerRng(`academy-assessment:${state.season}:${id}:${scoutId}`);
  const bands = skills.map((skill) => {
    const estimate = Math.max(25, Math.min(99, score[skill] + Math.round((rng() * 2 - 1) * drift)));
    return { skill, low: Math.max(25, estimate - spread), high: Math.min(99, estimate + spread) };
  });
  return { ...state, reports: [...state.reports.filter((row) => row.playerId !== id),
    { playerId: id, coach: scout.name, season: state.season, bands }] };
}

/** Game registration policy, not UK employment, SLB rules, or federation clearance. */
export function academyPromotionStatus(state: BritishAcademyState, team: Team, id: string, season: number, wageLimit: number) {
  const prospect = state.prospects.find(({ player }) => player.id === id);
  if (!prospect || state.clubId !== team.id || state.season !== season ||
    !id.startsWith(`brit-academy-${team.id}-`) || state.promotions.some((row) => row.playerId === id)
    || !Number.isInteger(prospect.player.age) || prospect.player.age > ACADEMY_FINAL_AGE) {
    return { approved: false, reason: 'Not registered with this academy intake' };
  }
  if (prospect.player.age < ACADEMY_SENIOR_MIN_AGE) return { approved: false, reason: 'Eligible from age 18 in this game' };
  return canSubmitFreeAgentOffer(prospect.player, team, false, {
    replacementWageLimit: Number.isFinite(wageLimit) ? Math.max(wageLimit, 0) : 0, lastWage: ACADEMY_DEAL_WAGE,
  });
}

export function promoteAcademyProspect(state: BritishAcademyState, team: Team, id: string, season: number, wageLimit: number) {
  if (!academyPromotionStatus(state, team, id, season, wageLimit).approved) return null;
  const prospect = state.prospects.find(({ player }) => player.id === id)!;
  const promoted: Player = { ...prospect.player,
    contract: { annualWage: ACADEMY_DEAL_WAGE, yearsRemaining: ACADEMY_DEAL_YEARS, status: 'Youth Deal' } };
  return {
    team: { ...team, roster: [...team.roster, promoted] },
    academy: { ...state, prospects: state.prospects.filter(({ player }) => player.id !== id),
      reports: state.reports.filter((row) => row.playerId !== id),
      promotions: [...state.promotions, { playerId: id, name: promoted.name, season }] },
  };
}
