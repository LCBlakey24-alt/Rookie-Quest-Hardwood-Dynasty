import type { CareerHistory } from '../types/careerSave';
import type { Team } from '../types/basketball';
import { openingArena, validArena } from './arenaOperations';
import { seededDrawKey } from './competitionRules';
import { getTeamAnnualWages } from './contracts';
import { replacementWageLimit } from './freeAgentMarket';
import { getSigningWageLimit } from './freeAgents';
import { gateTotals, gateWageAllowance, readGateLedger } from './matchdayFinance';
import { transferFinances, transferMoves } from './transferBook';

const priorities = ['Facilities first', 'Recruitment first', 'Balanced investment', 'Reserves first'] as const;
type Priority = (typeof priorities)[number];
const decisions = ['approved', 'reduced', 'over-budget', 'no-board-budget', 'departed'] as const;
type Decision = (typeof decisions)[number];

export type OwnerFinanceLetter = {
  version: 1; clubId: string; season: number; priority: Priority; decision: Decision;
  gate: ReturnType<typeof gateTotals> & { fixtures: number };
  transfer: { received: number; paid: number; moves: number };
  closingPayroll: number; wageTarget?: number; wins: number; targetWins?: number;
  nextWageLimit: number; gateWageBonus: number;
  arenaGrant: number; scoutingGrant: number;
  prior?: { signingLimit: number; arenaGrant: number; scoutingGrant: number };
};

const validAmount = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const validSigned = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value);
const validOptional = (value: unknown) => value === undefined || validAmount(value);

export function ownerFinanceLetters(history: Pick<CareerHistory, 'ownerFinance'>): OwnerFinanceLetter[] {
  if (!Array.isArray(history.ownerFinance)) return [];
  const seen = new Set<string>();
  return history.ownerFinance.slice(-80).filter(row => {
    if (!row || row.version !== 1 || typeof row.clubId !== 'string' || !row.clubId || row.clubId.length > 120 ||
      !validAmount(row.season) || row.season < 1 || row.season >= 7000 || !priorities.includes(row.priority) ||
      !decisions.includes(row.decision) || !row.gate || !row.transfer ||
      ![row.gate.fixtures,row.gate.income,row.gate.parking,row.gate.costs,row.transfer.received,row.transfer.paid,row.transfer.moves,
        row.closingPayroll,row.wins,row.nextWageLimit,row.gateWageBonus,row.arenaGrant,row.scoutingGrant].every(validAmount) ||
      !validSigned(row.gate.net) || row.gate.net !== row.gate.income + row.gate.parking - row.gate.costs ||
      !validOptional(row.wageTarget) || !validOptional(row.targetWins) || row.arenaGrant + row.scoutingGrant > 30_000 ||
      (row.prior !== undefined && (!row.prior || ![row.prior.signingLimit, row.prior.arenaGrant, row.prior.scoutingGrant].every(validAmount)))) return false;
    const key = row.clubId + ':' + row.season;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function ownerScoutingGrant(history: Pick<CareerHistory, 'ownerFinance'>, clubId: string, season: number) {
  return ownerFinanceLetters(history).find(row => row.clubId === clubId && row.season + 1 === season)?.scoutingGrant ?? 0;
}

/** Adds new owner money once. Prior gate proceeds and transfer fees aren't diverted or duplicated. */
export function closeOwnerFinance({ before, after, closingTeam, nextTeam, season, wins, dismissed, champion = false }: {
  before: CareerHistory; after: CareerHistory; closingTeam: Team; nextTeam: Team; season: number; wins: number; dismissed: boolean; champion?: boolean;
}): CareerHistory {
  const clubId = closingTeam.id;
  if (clubId !== nextTeam.id || !validAmount(season) || season < 1 || season >= 7000) return after;
  const rows = ownerFinanceLetters(after);
  if (rows.some(row => row.clubId === clubId && row.season === season)) return after;
  const previous = rows.find(row => row.clubId === clubId && row.season === season - 1);
  const priority = previous?.priority ?? priorities[seededDrawKey(clubId, 'owner finance preference') % priorities.length];
  const gates = readGateLedger(before)?.filter(gate => gate.season === season && gate.clubId === clubId) ?? [];
  const transfers = transferMoves(before, season).filter(move => move.season === season && (move.from === clubId || move.to === clubId));
  const { received, paid } = transferFinances({ moves: transfers, season }, closingTeam);
  const priorBoard = before.boardEmployment;
  const wageTarget = priorBoard?.season === season && priorBoard.clubId === clubId && validAmount(priorBoard.wageBudget) ? priorBoard.wageBudget : undefined;
  const targetWins = priorBoard?.season === season && priorBoard.clubId === clubId && validAmount(priorBoard.targetWins) ? priorBoard.targetWins : undefined;
  const closingPayroll = getTeamAnnualWages(closingTeam);
  const decision: Decision = dismissed ? 'departed' : after.clubBudgetVersion !== 1 || wageTarget === undefined || targetWins === undefined ? 'no-board-budget'
    : closingPayroll > wageTarget ? 'over-budget' : champion || wins >= targetWins ? 'approved' : 'reduced';
  const budget = decision === 'approved' || decision === 'reduced'
    ? Math.max(8_000, Math.min(30_000, Math.round((wageTarget ?? 0) * .01 / 1000) * 1000)) : 0;
  const discretionary = priority === 'Reserves first' ? Math.floor(budget * .6 / 100) * 100 : budget;
  const grant = decision === 'reduced' ? Math.floor(discretionary / 2 / 100) * 100 : discretionary;
  const arenaGrant = Math.round(grant * (priority === 'Facilities first' ? .7 : priority === 'Recruitment first' ? .3 : .5) / 100) * 100;
  const scoutingGrant = grant - arenaGrant;
  const letter: OwnerFinanceLetter = {
    version: 1, clubId, season, priority, decision, wins, targetWins,
    gate: { ...gateTotals(gates), fixtures: gates.length }, transfer: { received, paid, moves: transfers.length },
    closingPayroll, wageTarget, nextWageLimit: getSigningWageLimit(nextTeam, replacementWageLimit(after, nextTeam)),
    gateWageBonus: gateWageAllowance(after, clubId), arenaGrant, scoutingGrant,
    ...(previous && { prior: { signingLimit: previous.nextWageLimit, arenaGrant: previous.arenaGrant, scoutingGrant: previous.scoutingGrant } }),
  };
  const previousArena = after.arenas?.[clubId];
  const arena = previousArena && validArena(previousArena) ? previousArena : openingArena();
  return {
    ...after, ownerFinance: [...rows, letter].slice(-80),
    ...(arenaGrant ? { arenas: { ...after.arenas, [clubId]: { ...arena, balance: arena.balance + arenaGrant } } } : {}),
  };
}

export function ownerLetterBody(row: OwnerFinanceLetter, money: (amount: number) => string): string {
  const target = row.wageTarget === undefined ? '' : ' against a board target of ' + money(row.wageTarget);
  const goal = row.targetWins === undefined ? '' : ' (target: ' + row.targetWins + ')';
  const gates = row.gate.fixtures > 0
    ? `Recorded regular-season home gates (${row.gate.fixtures}): ${money(row.gate.income)} ticket sales, ${money(row.gate.parking)} club parking income and ${money(row.gate.costs)} recorded costs. Matchday net: ${money(row.gate.net)}.`
    : 'No regular-season home gate receipts were recorded.';
  const fees = row.transfer.moves ? `Recorded transfer and loan fees: ${money(row.transfer.received)} received and ${money(row.transfer.paid)} paid.`
    : 'No transfer or loan fees were recorded.';
  const difference = (next: number, previous: number) => next === previous ? 'unchanged' : (next > previous ? 'up ' : 'down ') + money(Math.abs(next - previous));
  const comparison = row.prior
    ? `Compared with the Season ${row.season} allocations: player signing ceiling ${difference(row.nextWageLimit, row.prior.signingLimit)}; owner arena grant ${difference(row.arenaGrant, row.prior.arenaGrant)}; owner recruitment scouting grant ${difference(row.scoutingGrant, row.prior.scoutingGrant)}. These are like-for-like budget figures, not actual spend.`
    : 'No previous comparable owner statement is available.';
  const decision = row.decision === 'approved' ? row.wins >= (row.targetWins ?? 0)
    ? 'You met the wins and wage targets; we approved the full grant for our ownership policy.'
    : 'You won the title and stayed within the wage target; we approved the full grant for our ownership policy.'
    : row.decision === 'reduced' ? 'You kept within the wage target but missed the wins target; we approved half the grant for our ownership policy.'
    : row.decision === 'over-budget' ? 'The closing wage bill exceeded the board target, so there is no extra owner grant.'
    : row.decision === 'departed' ? 'There is no extra grant attached to your departing appointment.'
    : 'No extra owner grant applies to this career’s budget.';
  return [
    `Season ${row.season}: ${row.wins} league wins${goal}. The closing annual player wage bill was ${money(row.closingPayroll)}${target}. This is the contracted annual rate, not a record of wages paid.`,
    `${gates} ${fees} These records cover only part of the club’s finances; they are not total profit or loss.`,
    `Season ${row.season + 1} player signing ceiling: ${money(row.nextWageLimit)} per year${row.gateWageBonus ? ', including the existing matchday wage credit of ' + money(row.gateWageBonus) : ''}. Your board payroll target is separate; check Board & Finance.`,
    comparison,
    `Owner priority: ${row.priority}. ${decision}${row.priority === 'Reserves first' ? ' This owner limits discretionary grants to keep more flexibility. No reserve balance is tracked.' : ''}${row.arenaGrant || row.scoutingGrant
      ? ` New owner funding: ${money(row.arenaGrant)} added to the arena fund and ${money(row.scoutingGrant)} added to the recruitment scouting allowance for Season ${row.season + 1}. These are separate from the wage and transfer budgets.` : ''}`,
  ].join('\n');
}
