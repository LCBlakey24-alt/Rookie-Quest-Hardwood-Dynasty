import type { Team } from '../types/basketball';
import { getTeamAnnualWages } from './contracts';

const officeCosts = 320000, costPerPlayer = 12500, usualSquad = 12;

/** A season forecast, not cash. The board sets the wage budget from the income it expects, so a club that spends its
 *  budget and sits in the middle of the table roughly breaks even. Places in the table and past titles move it from there. */
export function seasonForecast(team: Team, { wageBudget, position, clubs }: { wageBudget: number; position: number; clubs: number }) {
  const titles = Math.min(team.championships, 8);
  const table = position > 0 && clubs > 1 ? ((clubs + 1) / 2 - position) / ((clubs - 1) / 2) : 0;
  const wages = getTeamAnnualWages(team);
  return {
    balance: Math.round(650000 + team.reputation * 12500 + titles * 35000),
    wages,
    revenue: Math.round(wageBudget * (1 + table * .08 + titles * .005) + officeCosts + usualSquad * costPerPlayer),
    costs: Math.round(wages + officeCosts + team.roster.length * costPerPlayer),
  };
}
