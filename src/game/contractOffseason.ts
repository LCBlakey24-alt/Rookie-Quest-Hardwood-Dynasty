import { ageCareerPlayer, playerRetiresThisOffseason } from './careerPipeline';
import type { Player, Team } from '../types/basketball';
import { getPlayerContract, getTeamAnnualWages, MIN_ROSTER_SIZE } from './contracts';
import { signFreeAgent, type SigningRules } from './freeAgents';

export function projectOffseasonRoster(team: Team) {
  const departing: Player[] = [];
  const retiring: Player[] = [];
  const roster = team.roster.flatMap((player) => {
    if (playerRetiresThisOffseason(player)) { retiring.push(player); return []; }
    const { nextSeasonContract, ...carry } = ageCareerPlayer(player);
    const current = getPlayerContract(player, team);
    const yearsRemaining = nextSeasonContract?.yearsRemaining ?? current.yearsRemaining - 1;
    if (yearsRemaining <= 0) {
      departing.push(player);
      return [];
    }
    const contract = nextSeasonContract ?? {
      ...current, yearsRemaining,
      status: (player.role === 'Prospect' ? 'Youth Deal' : yearsRemaining === 1 ? 'Expiring' : 'Secure') as typeof current.status,
    };
    return [{ ...carry, contract, fatigue: 0 }];
  });
  const nextTeam = { ...team, roster };
  return { team: nextTeam, departing, retiring, shortage: Math.max(0, MIN_ROSTER_SIZE - roster.length), projectedWages: getTeamAnnualWages(nextTeam) };
}

export function signOffseasonFreeAgent(team: Team, player: Player, rules?: SigningRules) {
  if (team.roster.some((existing) => existing.id === player.id)) return team;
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
