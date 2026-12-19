import { getTeamProfile } from '../data/teamProfiles';
import { arenaCapacity } from './arenaOperations';
import { ticketOptions } from './fanFeed';
import type { LeagueKey } from '../data/competitions';
import type { Fixture, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';

export type TicketPrice = (typeof ticketOptions)[number];
export type TicketSelection = { season: number; clubId: string; fixtureId: string; price: TicketPrice };
export type GateReceipt = TicketSelection & { opponent: string; seats: number; attendance: number; costs: number; parkingShare: 0 | 50 | 100 };
export const standardTicketPrice = 18;
export const gateReinvestmentLimit = 35_000;
// Seat bounds for a stored receipt: the smallest local hall up to the largest
// fully developed NABL bowl, with headroom so a valid gate is never rejected.
const minimumGateSeats = 1_200;
const maximumGateSeats = 80_000;
// Fictional terms for a few BSBL clubs. Shared is the standard venue deal everywhere else.
const parkingTerms: Record<string, 0 | 50 | 100> = {
  'nottingham-outlaws': 100, 'london-lionsgate': 0, 'brighton-waves': 0,
};
export const parkingFee = 6;
const rates = { 12: .975, 18: .8, 26: .49 } as const;

export function isTicketPrice(price: unknown): price is TicketPrice {
  return ticketOptions.some(option => option === price);
}
const validKey = (key: string) => typeof key === 'string' && key.length > 0 && key.length <= 160;
const validInt = (value: number, min: number, max: number) => Number.isSafeInteger(value) && value >= min && value <= max;
const validSelection = (selection: TicketSelection) =>
  selection && validKey(selection.clubId) && validKey(selection.fixtureId) &&
  validInt(selection.season, 1, 7000) && isTicketPrice(selection.price);

function sameFixture(a: TicketSelection, b: Omit<TicketSelection, 'price'>) {
  return a.season === b.season && a.clubId === b.clubId && a.fixtureId === b.fixtureId;
}

export function ticketPriceFor(selection: TicketSelection | undefined, fixture: Omit<TicketSelection, 'price'>) {
  return selection && validSelection(selection) && sameFixture(selection, fixture) ? selection.price : standardTicketPrice;
}

export function nextHomeGate(fixtures: readonly Fixture[], clubId: string) {
  return fixtures.find(fixture => !fixture.neutralVenue && fixture.homeTeamId === clubId);
}

export function confirmTicketPrice(history: CareerHistory, next: Fixture | undefined, season: number, clubId: string,
  fixtureId: string, price: TicketPrice, pendingFixtureId?: string) {
  if (!next || next.id !== fixtureId || next.id === pendingFixtureId || next.neutralVenue || next.homeTeamId !== clubId || !isTicketPrice(price)) return history;
  return { ...history, matchdayTicket: { season, fixtureId, clubId, price } };
}

/** Fictional demand and capacity: deterministic and independent of game simulation RNG. */
export function runGate(fixture: Fixture, season: number, club: Team, opponent: Team, price: TicketPrice, seating = 1, extraSeats = 0,
  league: LeagueKey = 'BSBL'): GateReceipt | undefined {
  if (fixture.neutralVenue || fixture.homeTeamId !== club.id || fixture.awayTeamId !== opponent.id || !isTicketPrice(price)) return undefined;
  const seats = arenaCapacity(club, league, seating, extraSeats);
  const homeInterest = Math.max(-.20, Math.min(.20, (club.reputation - 68) * .009));
  const awayInterest = Math.max(-.08, Math.min(.08, (opponent.reputation - 70) * .004));
  const attendance = Math.round(seats * Math.min(1, Math.max(.12, rates[price] + homeInterest + awayInterest)));
  return { season, fixtureId: fixture.id, clubId: club.id, price, opponent: opponent.name, seats, attendance,
    costs: 3_000 + Math.round(seats * 1.5), parkingShare: parkingTerms[club.id] ?? 50 };
}

export function normaliseGateReceipt(entry: GateReceipt | undefined) {
  return entry && validSelection(entry) && validKey(entry.opponent) && validInt(entry.seats, minimumGateSeats, maximumGateSeats) &&
    [0, 50, 100].includes(entry.parkingShare) && validInt(entry.attendance, 0, entry.seats) && entry.costs === 3000 + Math.round(entry.seats * 1.5) ? entry : undefined;
}

export function readGateLedger(history: CareerHistory) {
  if (!Array.isArray(history.matchdayReceipts)) return undefined;
  const seen = new Set<string>();
  const entries = history.matchdayReceipts.slice(-120).filter(row => {
    if (!normaliseGateReceipt(row)) return false;
    const key = JSON.stringify([row.season, row.clubId, row.fixtureId]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return entries.length === history.matchdayReceipts.length ? history.matchdayReceipts : entries;
}

export function settleGate(ledger: GateReceipt[] | undefined, gate: GateReceipt) {
  if (!normaliseGateReceipt(gate) || ledger?.some(receipt => sameFixture(receipt, gate))) return ledger;
  return [...(ledger ?? []), gate].slice(-120);
}

export function gateAmounts(gate: GateReceipt) {
  const income = gate.attendance * gate.price;
  const parkingSpaces = Math.floor(gate.seats / 6);
  const paidParking = Math.min(parkingSpaces, Math.floor(gate.attendance / 5));
  const parkingGross = paidParking * parkingFee;
  const parking = parkingGross * gate.parkingShare / 100;
  return { income, parking, parkingGross, paidParking, parkingSpaces, net: income + parking - gate.costs };
}

export function gateTotals(ledger: readonly GateReceipt[]) {
  return ledger.reduce((sum, row) => {
    const { income, parking, net } = gateAmounts(row);
    return { income: sum.income + income, parking: sum.parking + parking, costs: sum.costs + row.costs, net: sum.net + net };
  }, { income: 0, parking: 0, costs: 0, net: 0 });
}

/** Named BSBL arenas; elsewhere the club's city, as on the arena and match headers. */
export const matchdayVenue = (clubId: string, city?: string) => getTeamProfile(clubId)?.arena ?? city ?? 'Club arena';

export function gateReinvestment(net: number) {
  return Math.min(gateReinvestmentLimit, Math.floor(Math.max(0, net) * .15));
}

/** Every league on the club-budget model reinvests part of a positive matchday surplus. */
export function rollMatchdaySeason(history: CareerHistory, season: number, clubId: string): CareerHistory {
  const receipts = readGateLedger(history)?.filter(row => row.season === season);
  const net = gateTotals(receipts?.filter(row => row.clubId === clubId) ?? []).net;
  const amount = history.clubBudgetVersion === 1 ? gateReinvestment(net) : 0;
  return {
    ...history, matchdayReceipts: receipts, matchdayTicket: undefined,
    matchdayWageAward: amount ? { clubId, amount } : undefined,
  };
}

export function gateWageAllowance(history: CareerHistory, clubId: string) {
  const award = history.matchdayWageAward;
  return award?.clubId === clubId && validInt(award.amount, 0, gateReinvestmentLimit) ? award.amount : 0;
}
