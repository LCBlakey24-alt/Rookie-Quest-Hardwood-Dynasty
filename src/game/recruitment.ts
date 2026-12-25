import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import type { GMClock } from './gmCommunications';
import { scoutAssessment, type ScoutAssessment } from './scoutAssessment';
import type { Player, Position } from '../types/basketball';
import {coreAttributeKeys,fullAttributeKeys,observeAttributes,physicalObservation,type AttributeBand,type PhysicalObservation} from './scoutingAttributes';
import { playerSkills, type Skill } from './playerSkills';
import { departmentMembers, type StaffDepartment } from './staffDepartment';

export const SHORTLIST_LIMIT = 8;
export const scoutFocus = {
  Spacing: ['corner', 'above', 'freeThrow'],
  Creation: ['handle', 'pass', 'finish'],
  Defence: ['perimeter', 'protect', 'defensiveBoard'],
  Complete: coreAttributeKeys,
} as const satisfies Record<string, readonly Skill[]>;
export type ScoutFocus = keyof typeof scoutFocus;
export type ShortlistEntry = { id: string; name: string };
export type ScoutReport = {
  playerId: string; focus: ScoutFocus; author: string; season: number; gamesPlayed: number;
  requestedAt?: GMClock;
  bands: { skill: Skill; low: number; high: number }[];
  attributes?:AttributeBand[]; physical?:PhysicalObservation;
  overallBand?: { low:number; high:number };
  potentialBand?: { low:number; high:number };
  assessment?:ScoutAssessment;
  background?: { role: string; club?: string; confidence: 'tentative' | 'moderate' };
  health?: { note: string; confidence: 'tentative' | 'moderate' };
};

export function recruitmentScouts(department?: StaffDepartment) {
  return departmentMembers(department).filter(({ role }) => ['Head Scout', 'International Scout', 'Recruitment Scout'].includes(role));
}

export function savedShortlist(history: CareerHistory): ShortlistEntry[] {
  const rows = Array.isArray(history.recruitmentShortlist) ? history.recruitmentShortlist : [];
  const valid = rows.filter((entry) => typeof entry?.id === 'string' && typeof entry.name === 'string');
  return [...new Map(valid.map((entry) => [entry.id, entry])).values()].slice(0, SHORTLIST_LIMIT);
}

export function shortlistIds(history: CareerHistory) {
  return savedShortlist(history).map(({ id }) => id);
}

export function toggleRecruitmentShortlist(history: CareerHistory, market: FreeAgentEntry[], id: string): CareerHistory {
  const current = savedShortlist(history);
  if (current.some((entry) => entry.id === id)) return { ...history, recruitmentShortlist: current.filter((entry) => entry.id !== id) };
  const player = market.find((entry) => entry.player.id === id)?.player;
  if (current.length >= SHORTLIST_LIMIT || !player) return history;
  return { ...history, recruitmentShortlist: [...current, { id, name: player.name }] };
}

export function filterRecruitmentMarket(market: FreeAgentEntry[], query: string, position: Position | 'All') {
  const term = query.trim().toLocaleLowerCase('en-GB');
  return market.filter(({ player, departure }) =>
    (position === 'All' || position === player.position)
    && [player.name, player.position, departure?.club ?? ''].join(' ').toLocaleLowerCase('en-GB').includes(term));
}

export function getScoutReport(history: CareerHistory, playerId: string, focus: ScoutFocus) {
  const reports = Array.isArray(history.recruitmentReports) ? history.recruitmentReports : [];
  return reports.find((report) => report?.playerId === playerId && report.focus === focus && Array.isArray(report.bands));
}

export function scoutReportArrived(report: ScoutReport, clock: GMClock) {
  const from = report.requestedAt;
  return !from || clock.season > from.season || (clock.season === from.season
    && (clock.clubGamesPlayed > from.clubGamesPlayed || (clock.clubGamesPlayed === from.clubGamesPlayed && clock.day > from.day)));
}

function bias(key: string, width: number) {
  let hash = 0;
  for (const char of key) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return (hash % (width * 2 + 1)) - width;
}

export function requestRecruitmentReport(history: CareerHistory, args: {
  market: FreeAgentEntry[]; playerId: string; scoutId: string; focus: ScoutFocus; department?: StaffDepartment; season: number; gamesPlayed: number; requestedAt?: GMClock; comparisonRoster?:readonly Player[];
}): CareerHistory {
  const entry = args.market.find(({ player }) => player.id === args.playerId);
  const player = entry?.player;
  const scout = recruitmentScouts(args.department).find(({ id }) => id === args.scoutId);
  if (!player || !scout || !shortlistIds(history).includes(player.id) || !Object.hasOwn(scoutFocus, args.focus)) return history;
  const pending = getScoutReport(history, player.id, args.focus);
  if (pending && args.requestedAt && !scoutReportArrived(pending, args.requestedAt)) return history;
  if(pending && !args.requestedAt && pending.season===args.season && pending.gamesPlayed===args.gamesPlayed && pending.author===scout.name) return history;
  const radius = Math.max(3, Math.round((100 - scout.scouting) / 3)) + (args.focus==='Complete'?4:0);
  const drift = Math.max(1, Math.round((95 - scout.evaluation) / 10));
  const bounds = (n: number) => Math.min(99, Math.max(25, n));
  const skills = playerSkills(player);
  const bands = scoutFocus[args.focus].map((skill) => {
    const midpoint = skills[skill] + bias(`${player.id}:${scout.id}:${args.season}:${args.gamesPlayed}:${args.requestedAt?.day??0}:${skill}`, drift);
    return { skill, low: bounds(midpoint - radius), high: bounds(midpoint + radius) };
  });
  const overallMid = player.overall + bias(`${player.id}:${scout.id}:${args.season}:${args.gamesPlayed}:overall`,drift);
  const potentialMid = player.potential + bias(`${player.id}:${scout.id}:${args.season}:${args.gamesPlayed}:potential`,drift);
  const overallBand = {low:bounds(overallMid-radius),high:bounds(overallMid+radius)};
  const potentialBand = {low:bounds(potentialMid-radius-3),high:bounds(potentialMid+radius+3)};
  const confidence = scout.evaluation >= 75 ? 'moderate' : 'tentative';
  const availabilityCertainty = scout.scouting + bias(`${player.id}:${scout.id}:health`, 15);
  const healthNote = player.injury?.gamesRemaining && availabilityCertainty >= 57
    ? 'The scout flagged a possible current injury concern.'
    : availabilityCertainty >= 67 ? 'No current concern was reported to the scout.' : 'Current fitness could not be verified.';
  const observed= args.focus==='Complete'?observeAttributes(player,fullAttributeKeys.filter(key=>!coreAttributeKeys.includes(key as Skill)),radius,`${player.id}:${scout.id}:${args.season}:${args.gamesPlayed}:${args.requestedAt?.day??0}`):[];
  const assessment=scoutAssessment([...bands.map(({skill:key,low,high})=>({key,low,high})),...observed],Math.round((scout.scouting+scout.evaluation)/2),potentialBand,args.comparisonRoster,player);
  const report: ScoutReport = { playerId: player.id, focus: args.focus, author: scout.name,
    season: args.season, gamesPlayed: args.gamesPlayed, bands, overallBand, potentialBand, assessment,
    ...(args.focus==='Complete'?{attributes:observed,
      physical:physicalObservation(player)}:{}),
    ...(args.requestedAt ? { requestedAt: args.requestedAt } : {}),
    background: { role: scout.scouting + bias(`${player.id}:${scout.id}:role`, 9) >= 50 ? player.archetype : 'Role not established', ...(entry?.departure?.club ? { club: entry.departure.club } : {}), confidence },
    health: { note: healthNote, confidence },
  };
  const prior = Array.isArray(history.recruitmentReports) ? history.recruitmentReports : [];
  return { ...history, recruitmentReports: [report, ...prior].slice(0, 192) };
}
