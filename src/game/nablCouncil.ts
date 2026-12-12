import { governorOffice, governorInfluence, resolveGovernorMeeting, withGovernorOffice } from './nablGovernor';
import { MATCH_DAY } from './managerRoutine';
import { nablTeams } from '../data/nabl';
import type { Standing } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { isNABLRules, seededDrawKey } from './competitionRules';

export type CouncilAdvice = 'Support' | 'Oppose' | 'No recommendation';
export type NablLotteryWeights = 'standard' | 'equal-weight-trial';
export type CouncilDecision = {
  season: number;
  effectiveSeason: number;
  clubId: string;
  advice: CouncilAdvice;
  briefingUsed?: true;
  relationshipShift?: number;
  votes: { clubId: string; support: boolean }[];
};
export const councilAdvice = ['Support', 'Oppose', 'No recommendation'] as const;
const clubs = new Set(nablTeams.map(team => team.id));
export const councilVotesNeeded = Math.floor(clubs.size / 2) + 1;
const validSeason = (n: number) => Number.isSafeInteger(n) && n > 0 && n < 7_000;
const validDecision = (d: CouncilDecision) => d && validSeason(d.season) && d.effectiveSeason === d.season + 1 &&
  clubs.has(d.clubId) && councilAdvice.includes(d.advice) && Array.isArray(d.votes) && d.votes.length === clubs.size &&
  new Set(d.votes.map(v => v?.clubId)).size === clubs.size && d.votes.every(v => v && clubs.has(v.clubId) && typeof v.support === 'boolean');
export function councilDecisions(value: CareerHistory['nablCouncil']) {
  if (!Array.isArray(value)) return [];
  const unique = new Map<number, CouncilDecision>();
  for (const decision of value.slice(-8)) {
    if (validDecision(decision) && !unique.has(decision.season)) unique.set(decision.season, decision);
  }
  return [...unique.values()].sort((a, b) => b.season - a.season);
}
export function tallyCouncil(decision: CouncilDecision) {
  const yes = decision.votes.filter(row => row.support).length;
  return { yes, no: decision.votes.length - yes, passed: yes >= councilVotesNeeded };
}
export function nablLotteryWeights(history: Pick<CareerHistory, 'nablCouncil'>, season: number): NablLotteryWeights {
  const decision = councilDecisions(history.nablCouncil).find(row => row.effectiveSeason === season);
  return decision && tallyCouncil(decision).passed ? 'equal-weight-trial' : 'standard';
}
export function resolveNablCouncil(history: CareerHistory, input: {
  season: number; seed: number; clubId: string; standings: readonly Standing[];
  seasonComplete: boolean; advice: CouncilAdvice;
}): CareerHistory {
  const { season, seed, clubId, standings, seasonComplete, advice } = input;
  if (!isNABLRules(history.competitionRulesId) || !seasonComplete || !validSeason(season) || !Number.isSafeInteger(seed) ||
      !clubs.has(clubId) || !councilAdvice.includes(advice) || standings.length !== clubs.size ||
      new Set(standings.map(x => x.teamId)).size !== clubs.size ||
      standings.some(x => !clubs.has(x.teamId) || x.played !== 82 || !Number.isFinite(x.winPercentage))) return history;
  const prior = councilDecisions(history.nablCouncil);
  if (prior.some(row => row.season >= season)) return history;
  let office = governorOffice(history,clubId);
  // Portable saves from an interrupted season may reach the ballot after skipping prep.
  const missed = office.booking?.season===season ? resolveGovernorMeeting(office,clubId,
    { ...office.booking,day:MATCH_DAY },'Advance') : undefined;
  if (missed) { office=missed; history=withGovernorOffice(history,clubId,office); }
  const influence = governorInfluence(office,season,advice);
  const order = [...standings].sort((a, b) => a.winPercentage - b.winPercentage || a.teamId.localeCompare(b.teamId));
  const weightTrialCurrentlyActive = nablLotteryWeights(history, season) === 'equal-weight-trial';
  const votes = order.map(({ teamId }, i) => {
    // Fictional incentives: the middle of the lottery tends to prefer current weighted odds.
    // A recommendation affects only the probability of one governor's support.
    const baseSupport = i >= 3 && i < 10 ? 43 : i < 3 ? 57 : 53;
    const adviceShift = teamId !== clubId ? 0 : advice === 'Support' ? 24+influence.bonus : advice === 'Oppose' ? -(24+influence.bonus) : 0;
    const draw = seededDrawKey(`${seed}:${season}:NABL council`, teamId) % 100;
    return { clubId: teamId, support: draw < baseSupport + adviceShift + (weightTrialCurrentlyActive ? 2 : 0) };
  });
  const decision: CouncilDecision = { season, effectiveSeason: season + 1, clubId, advice, votes,
    ...(influence.briefUsed ? { briefingUsed:true } : {}), ...(influence.bonus ? { relationshipShift:influence.bonus } : {}) };
  return { ...history, nablCouncil: [decision, ...prior].slice(0, 8).reverse() };
}
