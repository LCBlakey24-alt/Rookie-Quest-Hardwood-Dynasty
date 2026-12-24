import { withReputation } from './clubReputation';
import type { Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry, MarketDecision, RivalSigning } from '../types/careerSave';
import { returningTeam } from './loanReturns';
import { getTeamAnnualWages } from './contracts';
import { canSignFreeAgent, createFreeAgentContract, signFreeAgent } from './freeAgents';
import { availableMarket, signFromMarket } from './freeAgentMarket';
import { rivalCoreRoster, rivalWageBudget } from './rivalRollover';
import { projectOffseasonRoster } from './contractOffseason';
import { freeAgentCareerTerms } from './freeAgentAmbition';

export const BENCH_OFFER_MINUTES = 8;
export const ROTATION_OFFER_MINUTES = 18;
type ManagerMinutes = typeof BENCH_OFFER_MINUTES | typeof ROTATION_OFFER_MINUTES;
export type MarketChoice = ManagerMinutes | 'Pass';
export type RivalBid = { club: Team; annualWage: number; minutes: number };

function activeDeals(history: CareerHistory, season: number) {
  const deals = Array.isArray(history.rivalSignings) ? history.rivalSignings : [];
  return deals.filter((row) => row?.player?.id && row.endsAfter >= season && row.startsIn <= season);
}

/** Use the same signed players for league, playoff, and manual match entry points. */
export function applyRivalRosters(clubs: Team[], history: CareerHistory, season: number, managedId: string): Team[] {
  const signings = new Map<string, RivalSigning[]>();
  for (const deal of activeDeals(history, season)) {
    const group = signings.get(deal.teamId);
    if (group) group.push(deal);
    else signings.set(deal.teamId, [deal]);
  }
  const cores = clubs.map((club) => club.id === managedId ? club : { ...withReputation(club, history), roster: rivalCoreRoster(history, club) });
  if (!signings.size) return cores;
  const used = new Set(cores.flatMap((club) => club.roster.map((player) => player.id)));
  return cores.map((club) => {
    const deals = signings.get(club.id);
    if (club.id === managedId || !deals) return club;
    const recruits = deals.filter((deal) => {
      if (used.has(deal.player.id)) return false;
      used.add(deal.player.id);
      return true;
    });
    return recruits.length ? { ...club, roster: [...club.roster, ...recruits.map(({ player }) => player)] } : club;
  });
}

export function getRivalBid(entry: FreeAgentEntry, clubs: Team[], managed: Team, history: CareerHistory, season: number,leagueAware=true): RivalBid | undefined {
  if (!entry.departure) return undefined;
  // Draft registrations consume wages and places, not the club's market bid.
  const occupied = new Set(activeDeals(history, season).filter(deal => {
    if (deal.source) return deal.source === 'market';
    if (deal.player.plannedMinutes || !Array.isArray(history.nablDraftArchive)) return true;
    return !history.nablDraftArchive.some(draft => draft?.season < deal.startsIn && Array.isArray(draft.selections)
      && draft.selections.some(pick => pick?.playerId === deal.player.id && pick.teamId === deal.teamId));
  })
    .map(({ teamId }) => teamId));
  const rivals = applyRivalRosters(clubs, history, season, managed.id);
  const bids = rivals.flatMap((club) => {
    if (club.id === managed.id || club.id === entry.departure?.clubId ||
      club.name === entry.departure?.club || occupied.has(club.id) || club.roster.length >= 14) return [];
    const depth = club.roster.filter(({ position }) => position === entry.player.position);
    // One opening per rival in this first market pass. They pay from a bounded recruiting reserve.
    if (depth.length >= 3) return [];
    const minutes = depth.length < 2 ? 16 : 12;
    const baseWage = createFreeAgentContract(entry.player, club, entry.departure?.annualWage).annualWage;
    const ambition=leagueAware?freeAgentCareerTerms(entry,club,minutes,baseWage):{premium:0,refusal:undefined};
    if(ambition.refusal)return [];
    const annualWage=baseWage+ambition.premium;
    const budgetBase = clubs.find(({ id }) => id === club.id) ?? club;
    const clubLimit = rivalWageBudget(budgetBase, history);
    const returning = returningTeam(club, history, managed);
    if (returning.roster.length >= 14 || getTeamAnnualWages(returning) + annualWage > clubLimit ||
      getTeamAnnualWages(club) + annualWage > clubLimit ||
      !canSignFreeAgent(entry.player, club, false, { lastWage: annualWage, replacementWageLimit: clubLimit }).approved) return [];
    return [{ club, minutes, annualWage }];
  });
  return bids.sort((a, b) => b.minutes - a.minutes || b.club.reputation - a.club.reputation || a.club.id.localeCompare(b.club.id))[0];
}

function managerWins(managed: Team, minutes: ManagerMinutes, annualWage: number, bid: RivalBid) {
  // Modest club pull makes similar roles matter, without a famous team overriding a much larger role.
  const score = (club: Team, playingTime: number, pay: number) =>
    playingTime + club.reputation * 0.06 + Math.log2(pay / 50000) * 4;
  return score(managed, minutes, annualWage) >= score(bid.club, bid.minutes, bid.annualWage);
}

function remember(history: CareerHistory, entry: FreeAgentEntry, team: Team, season: number, wage: number, minutes: number, reason: MarketDecision['reason']) {
  const recent = Array.isArray(history.marketDecisions) ? history.marketDecisions : [];
  const decision: MarketDecision = {
    playerId: entry.player.id, playerName: entry.player.name, teamName: team.name, season, annualWage: wage, minutes, reason,
  };
  return { ...history, marketDecisions: [...recent.slice(-11), decision] };
}

function acceptRival(history: CareerHistory, entry: FreeAgentEntry, managed: Team, bid: RivalBid, season: number, reason: MarketDecision['reason']) {
  // getRivalBid already verified this exact salary against the stock club budget. Recomputing
  // a limit from today's cheaper payroll can make the winning offer impossible to accept.
  const limit = getTeamAnnualWages(bid.club) + bid.annualWage;
  const signed = signFreeAgent(bid.club, { ...entry.player, plannedMinutes: bid.minutes }, false,
    { lastWage: bid.annualWage, replacementWageLimit: limit });
  const player = signed === bid.club ? undefined : signed.roster.find(({ id }) => id === entry.player.id);
  if (!player?.contract) return null;
  const deal: RivalSigning = { source: 'market', teamId: bid.club.id, player, startsIn: season, endsAfter: season + player.contract.yearsRemaining - 1 };
  const next = {
    ...history,
    freeAgentMarket: availableMarket(history, managed).filter(({ player }) => player.id !== entry.player.id),
    rivalSignings: [...(Array.isArray(history.rivalSignings) ? history.rivalSignings : []), deal],
  };
  return remember(next, entry, bid.club, season, bid.annualWage, bid.minutes, reason);
}

export function decideMarketOffer(managed: Team, history: CareerHistory, playerId: string, clubs: Team[],
  season: number, offseason: boolean, minutes: MarketChoice | undefined) {
  const entry = availableMarket(history, managed).find(({ player }) => player.id === playerId);
  if (!entry) return null;
  const signingSeason = season + (offseason ? 1 : 0);
  const rival = getRivalBid(entry, clubs, managed, history, signingSeason);
  if (minutes === 'Pass') {
    const next = rival && acceptRival(history, entry, managed, rival, signingSeason, 'No counter-offer');
    return next ? { team: managed, history: next } : null;
  }
  if (rival && minutes === undefined) return null;
  const projected = offseason ? projectOffseasonRoster(managed).team : managed;
  const managerWage = createFreeAgentContract(entry.player, projected, entry.departure?.annualWage).annualWage;
  const transfer = signFromMarket(managed, history, playerId, offseason, minutes);
  // An invalid player offer cannot force a transfer or bypass budget, squad size, or interest checks.
  if (!transfer) return null;
  if (!rival || minutes === undefined) return transfer;
  if (managerWins(projected, minutes, managerWage, rival)) {
    return { ...transfer, history: remember(transfer.history, entry, managed, signingSeason, managerWage, minutes, 'Preferred rotation') };
  }
  const next = acceptRival(history, entry, managed, rival, signingSeason,
    rival.minutes > minutes ? 'Preferred rotation' : 'Preferred club');
  return next ? { team: managed, history: next } : null;
}

/** Unanswered bids are cleared in the same deterministic order before any fixture is started. */
export function clearUnansweredBids(history: CareerHistory, managed: Team, clubs: Team[], season: number) {
  const priority = availableMarket(history, managed).filter(({ departure }) => departure)
    .sort((a, b) => (b.rivalDepartureSeason ?? season) - (a.rivalDepartureSeason ?? season)
      || (a.departure?.annualWage ?? 0) - (b.departure?.annualWage ?? 0) || a.player.id.localeCompare(b.player.id));
  let next = history;
  for (const entry of priority) {
    const bid = getRivalBid(entry, clubs, managed, next, season);
    if (bid) next = acceptRival(next, entry, managed, bid, season, 'No counter-offer') ?? next;
  }
  return next;
}

export function expireRivalContracts(history: CareerHistory, clubs: Team[], season: number) {
  if (!Array.isArray(history.rivalSignings)) return history;
  const expired = history.rivalSignings.filter((row) => row?.player?.id && row.endsAfter < season);
  if (!expired.length) return history;
  const market = new Map((history.freeAgentMarket ?? []).map((entry) => [entry.player.id, entry]));
  for (const deal of expired) {
    const club = clubs.find(({ id }) => id === deal.teamId);
    if (!club) continue;
    market.set(deal.player.id, {
      player: { ...deal.player, contract: undefined, nextSeasonContract: undefined, plannedMinutes: undefined },
      departure: { club: club.name, clubId: club.id, kind: 'Expired', annualWage: deal.player.contract?.annualWage ?? 0 },
    });
  }
  return { ...history, rivalSignings: history.rivalSignings.filter((deal) => !expired.includes(deal)), freeAgentMarket: [...market.values()] };
}
