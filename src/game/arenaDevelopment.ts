import { ownerPriorities, type OwnerPriority } from './ownerPriority';
import { openingReputation } from './clubReputation';
import type { LeagueKey } from '../data/competitions';
import type { Team } from '../types/basketball';
import type { Arena } from './arenaOperations';
import { cameraProjectAt } from './broadcastEquipment';
import { directorFor } from './boardDirectors';
import { governorFor } from './nablGovernor';

export const venueClasses = [
  { name: 'Sports hall', cap: 3, seats: 0, cost: 0, days: 0 },
  { name: 'Community arena', cap: 5, seats: 650, cost: 45000, days: 112 },
  { name: 'Regional arena', cap: 7, seats: 1800, cost: 110000, days: 196 },
  { name: 'Major arena', cap: 9, seats: 4000, cost: 250000, days: 315 },
  { name: 'Championship arena', cap: 10, seats: 7000, cost: 520000, days: 476 },
] as const;
export type Delivery = 'phased' | 'standard';
export const supportFacilities = {
  gym: { name: 'Training gym', grade: 1, cost: 24000, days: 35 },
  locker: { name: 'Changing rooms', grade: 1, cost: 12000, days: 21 },
  office: { name: 'Front office', grade: 2, cost: 18000, days: 28 },
} as const;
export type SupportFacility = keyof typeof supportFacilities;
export const supportKeys = Object.keys(supportFacilities) as SupportFacility[];
export type VenueQuote = { version: 1; facilities: SupportFacility[]; priority: OwnerPriority; cost: number; days: number; confidence: number };

export type VenueProject = {
  stage: 'discussion' | 'review' | 'planning' | 'approved' | 'declined' | 'building';
  target: number; delivery: Delivery; deadline: number; quote?: VenueQuote; retrofit?: true; decision?: 'approval' | 'confidence' | 'funds' | 'access';
};
export type VenueSite = { grade: number; extraSeats: number; project?: VenueProject; opened?: number; support?: Partial<Record<SupportFacility, number>> };

export function arenaTerms(target: number, delivery: Delivery) {
  const next = venueClasses[target];
  return { cost: delivery === 'phased' ? Math.round(next.cost * .8) : next.cost,
    days: next.days + (delivery === 'phased' ? 56 : 0), confidence: (delivery === 'phased' ? 30 : 42) + 2 * target };
}
export function proposalTerms(target: number, delivery: Delivery, selected: readonly SupportFacility[], priority: OwnerPriority, retrofit = false): VenueQuote {
  const base = retrofit ? { cost:0, days:delivery === 'phased' ? 14 : 0, confidence:(delivery === 'phased' ? 30 : 42) + 2*target } : arenaTerms(target, delivery);
  const facilities = supportKeys.filter(k => selected.includes(k) && supportFacilities[k].grade <= target);
  const cost = base.cost + facilities.reduce((sum,k) => sum + supportFacilities[k].cost, 0);
  const days = base.days + facilities.reduce((sum,k) => sum + supportFacilities[k].days, 0);
  const confidence = base.confidence + (facilities.length ? facilities.length * 2 +
    (priority === 'Reserves first' ? 10 : priority === 'Recruitment first' ? 5 : priority === 'Facilities first' ? -2 : 0) : 0);
  return { version:1, facilities, priority, cost, days, confidence };
}
export const projectTerms = (project: VenueProject) => project.quote ?? arenaTerms(project.target, project.delivery);

export function arenaBoard(team: Team, league: LeagueKey) {
  return league === 'NABL' ? team.name + ' ownership board · Governor ' + governorFor(team.id).name
    : team.name + ' board of directors · Finance director ' + directorFor(team.id, 'finance').name;
}
export function planningBoard(team: Team) {
  return team.city + ' venue planning committee';
}
export const confidenceReason = 'The board needs more confidence in the project.';
export const fundsReason = 'The arena fund cannot cover the quoted contract.';

export function startingGrade(team: Team, league: LeagueKey) {
  // The building a club opened with. Results change its name in the game, not its bricks.
  const reputation = openingReputation(team);
  if (league === 'NABL') return reputation >= 80 ? 4 : 3;
  if (league === 'ECL') return 2;
  if (league === 'BSBL' || league === 'IB2') return reputation >= 74 ? 1 : 0;
  return reputation >= 74 ? 2 : 1;
}

// Resolve against the simulation date, including during batch simulation and after a season rollover.
export function venueAt(arena: Arena, team: Team, league: LeagueKey, day: number): Arena & { site: VenueSite } {
  return cameraProjectAt(venueBuildingAt(arena,team,league,day),day);
}
function venueBuildingAt(arena: Arena, team: Team, league: LeagueKey, day: number): Arena & { site: VenueSite } {
  const old = arena.site;
  if (!old) {
    const highest = Math.max(...Object.values(arena.levels));
    const grade = Math.max(startingGrade(team, league), venueClasses.findIndex(v => v.cap >= highest));
    return { ...arena, site: { grade, extraSeats: 0 } };
  }
  const p = old.project;
  if (p && (p.stage === 'review' || p.stage === 'planning') && day >= p.deadline - 7) {
    const clubDeclined = p.decision === 'confidence' || p.decision === 'funds';
    const stage = clubDeclined ? 'declined' : day < p.deadline ? 'planning' : p.decision === 'access' ? 'declined' : 'approved';
    if (stage !== p.stage) return { ...arena, site: { ...old, project: { ...p, stage } } };
  }
  if (p && day >= p.deadline) {
    if (p.stage === 'building') {
      const completed = p.quote?.facilities ?? [];
      return { ...arena, site: { grade: p.target, extraSeats: old.extraSeats + (p.retrofit ? 0 : venueClasses[p.target].seats), opened: p.retrofit ? old.opened : p.deadline,
        ...(old.support || completed.length ? { support: { ...old.support, ...Object.fromEntries(completed.map(k => [k,p.deadline])) } } : {}) } };
    }
  }
  return arena as Arena & { site: VenueSite };
}

type Action = 'discuss' | 'discuss-retrofit' | 'submit' | 'sign' | 'withdraw';
export function changeVenueProject(arena: Arena, action: Action, day: number, confidence: number, delivery: Delivery = 'phased', accessPlan = true, options?: { facilities: SupportFacility[]; priority: OwnerPriority }): Arena {
  const site = arena.site;
  if (!site || !Number.isSafeInteger(day)) return arena;
  const p = site.project;
  const retrofit = p?.retrofit === true || action === 'discuss-retrofit';
  if (!retrofit && site.grade >= venueClasses.length-1) return arena;
  const target = retrofit ? site.grade : site.grade+1;
  const withProject = (project?: VenueProject) => ({ ...arena, site: { ...site, project } });
  if (action === 'discuss' && !p) return withProject({ stage: 'discussion', target, delivery, deadline: day });
  if (action === 'discuss-retrofit' && !p && supportKeys.some(k => supportFacilities[k].grade <= target && site.support?.[k] === undefined))
    return withProject({stage:'discussion',target,delivery,deadline:day,retrofit:true});
  if (action === 'withdraw' && p && p.stage !== 'building') return withProject();
  if (action === 'submit' && p?.stage === 'discussion') {
    if (options && (!ownerPriorities.includes(options.priority) || !Array.isArray(options.facilities) ||
      new Set(options.facilities).size !== options.facilities.length || options.facilities.some(k =>
        !supportKeys.includes(k) || supportFacilities[k].grade > target || site.support?.[k] !== undefined))) return arena;
    if (retrofit && !options?.facilities.length) return arena;
    const quote = options ? proposalTerms(target,delivery,options.facilities,options.priority,retrofit) : undefined;
    const terms = quote ?? arenaTerms(target,delivery);
    const decision = arena.balance < terms.cost ? 'funds' : confidence < terms.confidence ? 'confidence' : delivery === 'standard' && !accessPlan ? 'access' : 'approval';
    return withProject({ stage: 'review', target, delivery, deadline: day + 14, decision, ...(retrofit && { retrofit:true as const }), ...(quote && { quote }) });
  }
  if (action === 'sign' && p?.stage === 'approved' && day >= p.deadline) {
    const terms = projectTerms(p);
    if (arena.balance < terms.cost) return arena;
    return { ...withProject({ ...p, stage:'building', deadline:day+terms.days }), balance:arena.balance-terms.cost };
  }
  return arena;
}

export function validSite(site: VenueSite) {
  if (!site || !Number.isInteger(site.grade) || !venueClasses[site.grade] || !Number.isSafeInteger(site.extraSeats) || site.extraSeats < 0) return false;
  if (site.support !== undefined && (!site.support || typeof site.support !== 'object' || Array.isArray(site.support) ||
    Object.entries(site.support).some(([k,day]) => !supportKeys.includes(k as SupportFacility) || supportFacilities[k as SupportFacility].grade > site.grade || !Number.isSafeInteger(day) || day < 0))) return false;
  const p = site.project;
  if (!p) return true;
  if (p.quote !== undefined) {
    const q = p.quote;
    if (!q || !venueClasses[p.target] || q.version !== 1 || !ownerPriorities.includes(q.priority) || !Array.isArray(q.facilities) ||
      q.facilities.some(k => !supportKeys.includes(k) || site.support?.[k] !== undefined) || new Set(q.facilities).size !== q.facilities.length) return false;
    const expected = proposalTerms(p.target,p.delivery,q.facilities,q.priority,p.retrofit === true);
    if (p.retrofit && !q.facilities.length) return false;
    if (q.facilities.join('/') !== expected.facilities.join('/') || q.cost !== expected.cost || q.days !== expected.days || q.confidence !== expected.confidence) return false;
  }
  if (p.retrofit && p.stage !== 'discussion' && !p.quote) return false;
  return (p.retrofit === true ? p.target === site.grade : p.target === site.grade+1) && Boolean(venueClasses[p.target]) && Number.isSafeInteger(p.deadline) &&
    (p.delivery === 'phased' || p.delivery === 'standard') &&
    (p.stage === 'discussion' || (['approved','building'].includes(p.stage) && p.decision === 'approval') ||
    (p.stage === 'declined' && (p.decision === 'funds' || p.decision === 'confidence' || p.decision === 'access')) ||
    (p.stage === 'planning' && (p.decision === 'access' || p.decision === 'approval')) ||
    (p.stage === 'review' && ['approval','funds','confidence','access'].includes(p.decision ?? '')));
}
