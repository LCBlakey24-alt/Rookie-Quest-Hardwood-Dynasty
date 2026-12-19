import type { LeagueKey } from '../data/competitions';
import type { Team } from '../types/basketball';
import type { Arena } from './arenaOperations';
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
export type VenueProject = {
  stage: 'discussion' | 'review' | 'planning' | 'approved' | 'declined' | 'building';
  target: number; delivery: Delivery; deadline: number; decision?: 'approval' | 'confidence' | 'funds' | 'access';
};
export type VenueSite = { grade: number; extraSeats: number; project?: VenueProject; opened?: number };

export function arenaTerms(target: number, delivery: Delivery) {
  const next = venueClasses[target];
  return { cost: delivery === 'phased' ? Math.round(next.cost * .8) : next.cost,
    days: next.days + (delivery === 'phased' ? 56 : 0), confidence: (delivery === 'phased' ? 30 : 42) + 2 * target };
}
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
  if (league === 'NABL') return team.reputation >= 80 ? 4 : 3;
  if (league === 'ECL') return 2;
  if (league === 'BSBL' || league === 'IB2') return team.reputation >= 74 ? 1 : 0;
  return team.reputation >= 74 ? 2 : 1;
}

// Resolve against the simulation date, including during batch simulation and after a season rollover.
export function venueAt(arena: Arena, team: Team, league: LeagueKey, day: number): Arena & { site: VenueSite } {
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
      return { ...arena, site: { grade: p.target, extraSeats: old.extraSeats + venueClasses[p.target].seats, opened: p.deadline } };
    }
  }
  return arena as Arena & { site: VenueSite };
}

/** The venue a club plays in: its developed site when the career tracks one, otherwise the grade it opens with. */
export function venueGrade(team: Team, league: LeagueKey, arena?: Arena, day = 0) {
  return arena ? venueAt(arena, team, league, day).site.grade : startingGrade(team, league);
}

/** Neutral courts and college games are staged in a large hall, whatever the home club usually plays in. */
export function matchVenueGrade(homeGrade: number, { neutral = false, college = false } = {}) {
  return college ? 3 : neutral ? Math.max(homeGrade, 3) : homeGrade;
}

type Action = 'discuss' | 'submit' | 'sign' | 'withdraw';
export function changeVenueProject(arena: Arena, action: Action, day: number, confidence: number, delivery: Delivery = 'phased', accessPlan = true): Arena {
  const site = arena.site;
  if (!site || !Number.isSafeInteger(day) || site.grade >= venueClasses.length-1) return arena;
  const target = site.grade+1;
  const p = site.project;
  const withProject = (project?: VenueProject) => ({ ...arena, site: { ...site, project } });
  if (action === 'discuss' && !p) return withProject({ stage: 'discussion', target, delivery, deadline: day });
  if (action === 'withdraw' && p && p.stage !== 'building') return withProject();
  if (action === 'submit' && p?.stage === 'discussion') {
    const terms = arenaTerms(target,delivery);
    const decision = arena.balance < terms.cost ? 'funds' : confidence < terms.confidence ? 'confidence' : delivery === 'standard' && !accessPlan ? 'access' : 'approval';
    return withProject({ stage: 'review', target, delivery, deadline: day + 14, decision });
  }
  if (action === 'sign' && p?.stage === 'approved' && day >= p.deadline) {
    const terms = arenaTerms(target,p.delivery);
    if (arena.balance < terms.cost) return arena;
    return { ...withProject({ ...p, stage:'building', deadline:day+terms.days }), balance:arena.balance-terms.cost };
  }
  return arena;
}

export function validSite(site: VenueSite) {
  if (!site || !Number.isInteger(site.grade) || !venueClasses[site.grade] || !Number.isSafeInteger(site.extraSeats) || site.extraSeats < 0) return false;
  const p = site.project;
  if (!p) return true;
  return p.target === site.grade+1 && Boolean(venueClasses[p.target]) && Number.isSafeInteger(p.deadline) &&
    (p.delivery === 'phased' || p.delivery === 'standard') &&
    (p.stage === 'discussion' || (['approved','building'].includes(p.stage) && p.decision === 'approval') ||
    (p.stage === 'declined' && (p.decision === 'funds' || p.decision === 'confidence' || p.decision === 'access')) ||
    (p.stage === 'planning' && (p.decision === 'access' || p.decision === 'approval')) ||
    (p.stage === 'review' && ['approval','funds','confidence','access'].includes(p.decision ?? '')));
}
