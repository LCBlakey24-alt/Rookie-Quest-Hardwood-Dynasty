import { returningTeam } from './loanReturns';
import { regulationRotationMinutes } from './rotation';
import { getPlayerContract, getTeamAnnualWages, MIN_ROSTER_SIZE, nextSeasonDeal } from './contracts';
import type { Player, Team } from '../types/basketball';

export const MAX_RECOMMENDED_ROSTER_SIZE = 14;
const MAX_EMERGENCY_COVER_WAGE = 75000;

export const contractMinutes = [8, 18, 28] as const;
export type ContractTerms = {
  annualWage: number; yearsRemaining: 1 | 2 | 3; promisedMinutes: typeof contractMinutes[number];
};
export type SigningRules = { replacementWageLimit?: number; lastWage?: number; negotiatedTerms?: ContractTerms };
export function validContractTerms(terms: ContractTerms) {
  return Number.isInteger(terms.annualWage) && terms.annualWage >= 1000 && terms.annualWage <= 1000000
    && terms.annualWage % 1000 === 0 && [1, 2, 3].includes(terms.yearsRemaining) && contractMinutes.includes(terms.promisedMinutes);
}

function signingContract(player: Player, team: Team, rules: SigningRules) {
  return { ...createFreeAgentContract(player, team, rules.lastWage), ...rules.negotiatedTerms };
}

export function createFreeAgentContract(player: Player, team: Team, lastWage?: number) {
  const marketContract = getPlayerContract(player, team);
  const priorWage = lastWage && lastWage > 0 ? lastWage : undefined;
  const baselineWage = marketContract.annualWage > 0 ? marketContract.annualWage
    : getPlayerContract({ ...player, contract: undefined }, team).annualWage;
  const yearsRemaining = player.age >= 32 ? 1 : player.role === 'Prospect' ? 2 : 1;
  const marketPremium = player.overall >= 72 ? 1.08 : player.potential - player.overall >= 10 ? 1.06 : 1;

  return {
    ...marketContract,
    annualWage: priorWage ?? Math.round((baselineWage * marketPremium) / 1000) * 1000,
    yearsRemaining,
    status: player.role === 'Prospect' ? 'Youth Deal' as const : 'Secure' as const,
  };
}

export function signFreeAgent(team: Team, player: Player, offseason = false, rules: SigningRules = {}): Team {
  if (!canSignFreeAgent(player, team, offseason, rules).approved) return team;
  if (team.roster.some((candidate) => candidate.id === player.id)) return team;

  const signedPlayer: Player = {
    ...player,
    contract: signingContract(player, team, rules),
  };

  return {
    ...team,
    roster: [...team.roster, signedPlayer],
  };
}

export function canSignFreeAgent(player: Player, team: Team, offseason = false, rules: SigningRules = {}) {
  const approval = canSubmitFreeAgentOffer(player, team, offseason, rules);
  return approval.approved && getFreeAgentInterest(player, team) === 'Unlikely'
    ? { ...approval, approved: false, reason: 'Player not interested' }
    : approval;
}

/** Contract previews expose only our squad and budget constraints, not private player interest. */
export function canSubmitFreeAgentOffer(player: Player, team: Team, offseason = false, rules: SigningRules = {}) {
  const contract = signingContract(player, team, rules);
  const currentWages = getTeamAnnualWages(team);
  const wageBudget = getSuggestedWageBudget(team);
  const projectedWages = currentWages + contract.annualWage;
  const standardLimit = Math.floor(wageBudget * 1.08);
  const wageLimit = getSigningWageLimit(team, rules.replacementWageLimit);
  const figures = { projectedWages, wageBudget, wageLimit };

  if (rules.negotiatedTerms && !validContractTerms(rules.negotiatedTerms)) {
    return { approved: false, reason: 'Offer requires a valid salary, term and playing-time promise', ...figures };
  }
  if (rules.negotiatedTerms) {
    const promised = team.roster.reduce<number>((sum, { contract: deal }) => sum + (deal?.promisedMinutes ?? 0), rules.negotiatedTerms.promisedMinutes);
    const available = regulationRotationMinutes(team) * 5;
    if (promised > available) return { approved: false, reason: `Your contracts would promise ${promised} minutes a game. A team has ${available}`, ...figures };
  }
  if (player.loan || team.loanedOut?.some(candidate => candidate.id === player.id)) {
    return { approved: false, reason: 'Player is under a loan agreement', ...figures };
  }
  if (team.roster.some((candidate) => candidate.id === player.id)) {
    return { approved: false, reason: 'Already signed', ...figures };
  }

  if (team.roster.length >= MAX_RECOMMENDED_ROSTER_SIZE) {
    return { approved: false, reason: 'Roster full', ...figures };
  }

  // A one-year replacement can cover a loanee's absence. A longer deal
  // must still leave room for everyone who is due back next season.
  if (contract.yearsRemaining > 1 && team.loanedOut?.length) {
    const returning = returningTeam(team);
    const commitments = returning.roster.flatMap(candidate => {
      const deal = nextSeasonDeal(candidate, returning);
      return deal ? [deal.annualWage] : [];
    });
    if (commitments.length >= MAX_RECOMMENDED_ROSTER_SIZE ||
      commitments.reduce((sum, wage) => sum + wage, contract.annualWage) > wageLimit) {
      return { approved: false, reason: 'Keep room for returning loans next season', ...figures };
    }
  }

  if (projectedWages > wageLimit) {
    if (offseason && team.roster.length < MIN_ROSTER_SIZE && contract.annualWage <= MAX_EMERGENCY_COVER_WAGE) {
      return { approved: true, reason: 'Board exception: low-cost cover for the league minimum', ...figures };
    }
    return { approved: false, reason: 'Board blocks wages above the signing limit', ...figures };
  }

  return { approved: true, reason: projectedWages > standardLimit ? 'Board approval: within the club’s signing allowance' : 'Board approval granted', ...figures };
}

export function getSigningWageLimit(team: Team, approvedLimit = 0) {
  return Math.max(Math.floor(getSuggestedWageBudget(team) * 1.08), approvedLimit);
}

export function getSuggestedWageBudget(team: Team) {
  return Math.round(240000 + team.reputation * 3900);
}

export function getFreeAgentFitLabel(player: Player, team: Team) {
  const positionCount = team.roster.filter((candidate) => candidate.position === player.position).length;
  const potentialGap = player.potential - player.overall;

  if (positionCount <= 1) return 'Fills need';
  if (player.overall >= 72) return 'Ready rotation';
  if (potentialGap >= 10) return 'Upside punt';
  if (player.age >= 32) return 'Veteran cover';
  return 'Depth option';
}

export function getFreeAgentInterest(player: Player, team: Team) {
  const reputationPull = team.reputation - 60;
  const roleFit = player.role === 'Prospect' ? 8 : player.role === 'Rotation' ? 4 : 0;
  const crowdedPenalty = Math.max(0, team.roster.filter((candidate) => candidate.position === player.position).length - 2) * 4;
  const score = Math.max(35, Math.min(95, 58 + reputationPull + roleFit - crowdedPenalty));

  if (score >= 78) return 'Very Interested';
  if (score >= 62) return 'Interested';
  if (score >= 48) return 'Open';
  return 'Unlikely';
}
