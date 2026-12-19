import { gateWageAllowance } from './matchdayFinance';
import type { Standing, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { getTeamAnnualWages } from './contracts';
import { getSigningWageLimit } from './freeAgents';
import { BSBL_RULES, ECL_RULES, IBL_RULES, IB2_RULES, NABL_RULES, isBSBLRules, type CompetitionRulesId } from './competitionRules';
import { nationalKeyForRules } from '../data/nationalFormats';
import type { SimulatedGameResult } from './simulateGame';

const marketFloor = (rules?: CompetitionRulesId) => {
  if (rules === NABL_RULES.id) return 2_550_000;
  if (rules === BSBL_RULES.id) return 1_590_000;
  if (rules === IB2_RULES.id) return 1_750_000;
  if (rules === ECL_RULES.id) return 2_230_000;
  if (rules === IBL_RULES.id) return 2_000_000;
  const key = nationalKeyForRules(rules);
  if (key === 'CPL' || key === 'JPL' || key === 'TSL') return 2_100_000;
  if (key === 'LPL' || key === 'APL') return 1_820_000;
  return 1_900_000;
};
const roundThousands = (value: number) => Math.round(value / 1_000) * 1_000;
const allowedGrowth = [0, 2, 4, 6, 8, 10] as const;
function growthFor(history: CareerHistory, rules: CompetitionRulesId) {
  const value = history.leagueBudgetGrowth?.[rules];
  return allowedGrowth.find(rate => rate === value) ?? 0;
}

function budgetModel(team: Team, rules?: CompetitionRulesId, growth = 0, earned = false) {
  const reputation = Math.max(45, Math.min(95, team.reputation));
  const base = marketFloor(rules) + (reputation - 60) * (rules === NABL_RULES.id ? 32_000 : 22_000);
  const leagueBacking = roundThousands(base * growth / 100);
  const performanceBonus = earned ? roundThousands(base * .04) : 0;
  return { base, growth, leagueBacking, performanceBonus, modelLimit: base + leagueBacking + performanceBonus };
}

export function activeClubBudget(team: Team, history: CareerHistory) {
  const rules = history.competitionRulesId;
  if (history.clubBudgetVersion !== 1 || !rules) return undefined;
  const award = history.clubBudgetAward;
  const model = budgetModel(team, rules, growthFor(history, rules), award?.clubId === team.id && award.rules === rules);
  const matchdayAllowance = rules === BSBL_RULES.id ? gateWageAllowance(history, team.id) : 0;
  return { ...model, matchdayAllowance, modelLimit: model.modelLimit + matchdayAllowance };
}

export function openingClubBudget(team: Team, rules?: CompetitionRulesId) {
  const payroll = getTeamAnnualWages(team);
  const model = budgetModel(team, rules);
  const limit = getSigningWageLimit(team, Math.max(payroll, model.modelLimit));
  return { ...model, payroll, limit, room: Math.max(0, limit - payroll) };
}

/** Careers outside the BSBL on the club-budget model show money in finance units. */
export function usesFinanceUnits(history: Pick<CareerHistory, 'clubBudgetVersion' | 'competitionRulesId'>) {
  return history.clubBudgetVersion === 1 && !isBSBLRules(history.competitionRulesId);
}

export function budgetMoney(value: number, prototypeUnits: boolean) {
  const units = new Intl.NumberFormat('en-GB').format(value);
  return prototypeUnits ? `${units} FU` : `£${units}`;
}

/** In-game commercial backing, not real league economics. Called only on completed rollover. */
export function settleClubBudget(history: CareerHistory, rules: CompetitionRulesId, clubId: string,
  table: readonly Standing[], games: readonly Pick<SimulatedGameResult, 'homeScore' | 'awayScore'>[]) {
  if (history.clubBudgetVersion !== 1) return history;
  const close = games.filter(g => Math.abs(g.homeScore - g.awayScore) >= 1 && Math.abs(g.homeScore - g.awayScore) <= 8).length;
  const growth = growthFor(history, rules);
  const nextGrowth = Math.min(10, growth + (games.length >= 40 && close * 100 >= games.length * 30 ? 2 : 0));
  const rank = table.findIndex(row => row.teamId === clubId);
  return { ...history, leagueBudgetGrowth: { ...history.leagueBudgetGrowth, [rules]: nextGrowth },
    clubBudgetAward: rank >= 0 && rank < Math.ceil(table.length / 4) ? { clubId, rules } : undefined };
}
