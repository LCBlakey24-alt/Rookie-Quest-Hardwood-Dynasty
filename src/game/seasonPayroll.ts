import { returningTeam } from './loanReturns';
import { isNABLRules } from './competitionRules';
import { projectOffseasonRoster } from './contractOffseason';
import { getTeamAnnualWages, MIN_ROSTER_SIZE } from './contracts';
import { replacementWageLimit } from './freeAgentMarket';
import { getSigningWageLimit, MAX_RECOMMENDED_ROSTER_SIZE } from './freeAgents';
import { draftComplete } from './nablDraft';
import { availableRookieRights, rosterWithRookies } from './nablDraftRoster';
import type { Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';

/** Compare next year's signed squad with the allowance in force for offers today.
 * Rollover changes to league funding, gate receipts or promotion aren't guaranteed. */
export function seasonPayroll(team: Team, history: CareerHistory, season: number, target?: number) {
  const projection = projectOffseasonRoster(team);
  const drafting = isNABLRules(history.competitionRulesId);
  const opening = drafting
    ? rosterWithRookies(projection.team, availableRookieRights(history, season), season + 1)
    : projection.team;
  const draftPlayers = opening.roster.length - projection.team.roster.length;
  const wages = getTeamAnnualWages(opening);
  const budget = getSigningWageLimit(team, replacementWageLimit(history, team));
  const room = budget - wages;
  // A new offseason signing fills an existing vacancy rather than raising the default target.
  const currentSize = returningTeam(team).roster.filter(player => player.contract?.yearsRemaining !== 0).length;
  const size = Math.min(MAX_RECOMMENDED_ROSTER_SIZE, Math.max(MIN_ROSTER_SIZE, target ?? currentSize));
  const places = Math.max(0, size - opening.roster.length);
  return {
    size, places, budget, room, wages, players: opening.roster.length,
    required: Math.max(0, MIN_ROSTER_SIZE - opening.roster.length),
    perPlace: places ? Math.floor(Math.max(0, room) / places) : undefined,
    committed: projection.projectedWages, draftPlayers, draftWages: wages - projection.projectedWages,
    draftPending: drafting && history.nablDraft?.season === season && !draftComplete(history.nablDraft),
    expiring: projection.departing.length, retiring: projection.retiring.length,
  };
}
