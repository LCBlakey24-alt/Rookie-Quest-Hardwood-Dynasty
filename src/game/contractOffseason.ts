import { returningTeam } from './loanReturns';
import { ageCareerPlayer, playerRetiresThisOffseason } from './careerPipeline';
import type { Player, Team } from '../types/basketball';
import { nextSeasonDeal, getTeamAnnualWages, MIN_ROSTER_SIZE } from './contracts';
import { signFreeAgent, type SigningRules } from './freeAgents';

export function projectOffseasonRoster(current: Team) {
  const team = returningTeam(current);
  const departing: Player[] = [];
  const retiring: Player[] = [];
  const roster = team.roster.flatMap((player) => {
    if (playerRetiresThisOffseason(player)) { retiring.push(player); return []; }
    const contract = nextSeasonDeal(player, team);
    if (!contract) { departing.push(player); return []; }
    const { nextSeasonContract: _agreed, ...carry } = ageCareerPlayer(player,true);
    return [{ ...carry, contract, fatigue: 0 }];
  });
  const nextTeam = { ...team, roster };
  return { team: nextTeam, departing, retiring, shortage: Math.max(0, MIN_ROSTER_SIZE - roster.length), projectedWages: getTeamAnnualWages(nextTeam) };
}

export function signOffseasonFreeAgent(team: Team, player: Player, rules?: SigningRules) {
  if (player.loan || team.roster.some(existing => existing.id === player.id) || team.loanedOut?.some(p => p.id === player.id)) return team;
  // Judge approval using next season's roster and wages, not players whose deals are ending.
  const signed = signFreeAgent(projectOffseasonRoster(team).team, player, true, rules).roster.find((candidate) => candidate.id === player.id);
  if (!signed?.contract) return team;
  return {
    ...team,
    roster: [...team.roster, {
      ...signed,
      nextSeasonContract: signed.contract,
      // This signing is not drawing a salary or occupying a match place in the completed year.
      contract: { annualWage: 0, yearsRemaining: 0, status: 'Secure' as const },
    }],
  };
}
