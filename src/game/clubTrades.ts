import { BSBL_RULES, usesIdentifiedFixtures } from './competitionRules';
import type { CareerHistory } from '../types/careerSave';
import type { Player, Team } from '../types/basketball';
import type { GMClock, GMMessage } from './gmCommunications';
import { careerRng, generatedPersonName } from './careerPipeline';
import { getPlayerContract, getTeamAnnualWages, MIN_ROSTER_SIZE } from './contracts';
import { availableMarket, replacementWageLimit } from './freeAgentMarket';
import { getSuggestedWageBudget } from './freeAgents';
import { applyRivalRosters } from './rivalMarket';
import { rivalCoreRoster, rivalWageBudget } from './rivalRollover';

export const starterTradeRules = { id: 'bsbl-domestic-v1', throughRound: BSBL_RULES.tradeThroughRound } as const;
export type TradeTerms = { rivalId: string; outgoingId: string; incomingId: string };
type RivalReply = { kind: 'accept' | 'reject'; reason: string }
  | { kind: 'counter'; reason: string; outgoingId: string; outgoingName: string };
export type ClubTradeOffer = TradeTerms & {
  number: number; sent: GMClock; reply: RivalReply; rivalName: string; rivalGM: string; outgoingName: string; incomingName: string;
  closed?: 'withdrawn' | 'completed';
};
export type CompletedClubTrade = TradeTerms & { season: number; round: number; rivalName: string; outgoingName: string; incomingName: string };
export type TradeContext = { team: Team; clubs: Team[]; history: CareerHistory; clock: GMClock; round?: number; busy?: boolean };

export function tradeWindowOpen({ round, busy, history }: TradeContext) {
  return !usesIdentifiedFixtures(history.competitionRulesId) && !busy && typeof round === 'number' && Number.isInteger(round) && round >= 1 && round <= starterTradeRules.throughRound;
}

function swap(from: Team, out: Player, other: Team, incoming: Player): Team {
  const moved = { ...incoming, contract: getPlayerContract(incoming, other), plannedMinutes: undefined };
  return { ...from, roster: from.roster.map((player) => player.id === out.id ? moved : player) };
}

export function tradePreview(context: TradeContext, terms: TradeTerms) {
  const { team, clubs, history, clock } = context;
  const fail = (reason: string) => ({ ok: false as const, reason });
  if (!tradeWindowOpen(context)) return fail('The domestic trade window is closed or a match is in progress.');
  const rivalBase = clubs.find(({ id }) => id === terms.rivalId && id !== team.id);
  if (!rivalBase) return fail('Only clubs registered in the BSBL can trade in this ruleset.');
  const core = rivalCoreRoster(history, rivalBase);
  const outgoing = team.roster.find(({ id }) => id === terms.outgoingId);
  const incoming = core.find(({ id }) => id === terms.incomingId);
  if (!outgoing || !incoming) return fail('One of those players is no longer eligible for this swap.');
  const rivals = applyRivalRosters(clubs.map((club) => club.id === team.id ? team : club), history, clock.season, team.id);
  const rivalsWithIds = (id: string) => rivals.filter((club) => club.roster.some((p) => p.id === id));
  if (rivalsWithIds(outgoing.id).length !== 1 || rivalsWithIds(incoming.id).length !== 1 || outgoing.id === incoming.id) {
    return fail('The player registrations are not unique.');
  }
  if (outgoing.nextSeasonContract || incoming.nextSeasonContract) return fail('A player with an agreed future contract cannot be traded in this first ruleset.');
  if (![getPlayerContract(outgoing, team), getPlayerContract(incoming, rivalBase)]
    .every((deal) => deal.annualWage > 0 && deal.yearsRemaining > 0)) return fail('Both players need an active paid contract.');
  const rival = rivals.find(({ id }) => id === rivalBase.id)!;
  const nextTeam = swap(team, outgoing, rivalBase, incoming);
  const nextRivalCore = swap({ ...rivalBase, roster: core }, incoming, team, outgoing);
  const nextRival = swap(rival, incoming, team, outgoing);
  if ([nextTeam, nextRival].some((club) => club.roster.length < MIN_ROSTER_SIZE || club.roster.length > 14)) {
    return fail('Both clubs must stay within the league roster limits.');
  }
  const homeLimit = Math.max(getSuggestedWageBudget(team), replacementWageLimit(history, team));
  const homeWages = getTeamAnnualWages(nextTeam), awayWages = getTeamAnnualWages(nextRival);
  if (homeWages > homeLimit) return fail('The swap would exceed your approved wage limit.');
  if (awayWages > rivalWageBudget(rivalBase)) return fail('The swap would exceed the other club’s wage limit.');
  return { ok: true as const, outgoing, incoming, rival, nextTeam, nextRivalCore, homeWages, homeLimit, awayWages };
}

type ValidTrade = Extract<ReturnType<typeof tradePreview>, { ok: true }>;

function rivalInterest({ outgoing, incoming, rival, awayWages }: ValidTrade) {
  const depth = (position: Player['position']) => rival.roster.filter((player) => player.id !== incoming.id && player.position === position).length;
  const samePosition = outgoing.position === incoming.position;
  const need = samePosition ? 0 : depth(outgoing.position) === 0 ? 12 : depth(outgoing.position) === 1 ? 7 : depth(outgoing.position) === 2 ? 2 : -3;
  const cost = !samePosition && depth(incoming.position) === 0 ? 15 : !samePosition && depth(incoming.position) === 1 ? 5 : 0;
  const value = (p: Player) => p.overall + Math.max(0, p.potential - p.overall) * .28 - Math.max(0, p.age - 31) * .65;
  // Measure payroll on the preserved contracts, not hypothetical new salaries.
  const savings = Math.max(-5, Math.min(5, (getTeamAnnualWages(rival) - awayWages) / 25000));
  return { need, score: value(outgoing) - value(incoming) + need - cost + savings };
}

export function replyIsVisible(offer: ClubTradeOffer, clock: GMClock) {
  return clock.season > offer.sent.season || (clock.season === offer.sent.season &&
    (clock.clubGamesPlayed > offer.sent.clubGamesPlayed || (clock.clubGamesPlayed === offer.sent.clubGamesPlayed && clock.day > offer.sent.day)));
}

export function submitClubTrade(context: TradeContext, terms: TradeTerms): CareerHistory | null {
  const prior = context.history.clubTradeOffer;
  if (prior && !prior.closed && prior.sent.season === context.clock.season &&
    (!replyIsVisible(prior, context.clock) || prior.reply.kind === 'accept')) return null;
  const preview = tradePreview(context, terms);
  if (!preview.ok) return null;
  const interest = rivalInterest(preview);
  let reply: RivalReply = interest.score >= -2 ? { kind: 'accept', reason: interest.need >= 7 ?
    'We need depth at that position. The swap works for us.' : 'The players and payroll fit what we can offer.' } :
    { kind: 'reject', reason: 'This leaves us weaker for the role we need. We’ll keep our player.' };
  if (reply.kind === 'reject') {
    const counter = context.team.roster.filter(({ id }) => id !== terms.outgoingId).flatMap((player) => {
      const choice = tradePreview(context, { ...terms, outgoingId: player.id });
      if (!choice.ok) return [];
      const { score } = rivalInterest(choice);
      return score >= -2 ? [{ player, score }] : [];
    }).sort((a, b) => a.score - b.score || a.player.id.localeCompare(b.player.id))[0]?.player;
    if (counter) reply = { kind: 'counter', reason: 'Not on those terms. We would consider a different player in return.',
      outgoingId: counter.id, outgoingName: counter.name };
  }
  const number = (Number.isSafeInteger(prior?.number) ? prior!.number : 0) + 1;
  return { ...context.history, clubTradeOffer: { ...terms, number, sent: { ...context.clock }, reply,
    rivalName: preview.rival.name, rivalGM: generatedPersonName(careerRng(`club-gm:${preview.rival.id}`)),
    outgoingName: preview.outgoing.name, incomingName: preview.incoming.name } };
}

export function confirmClubTrade(context: TradeContext) {
  const { team, clock, history } = context;
  const offer = history.clubTradeOffer;
  if (!offer || offer.closed || offer.reply.kind !== 'accept' || offer.sent.season !== clock.season || !replyIsVisible(offer, clock)) return null;
  const preview = tradePreview(context, offer);
  if (!preview.ok) return null;
  const { rivalId, outgoingId, incomingId, rivalName, outgoingName, incomingName } = offer;
  const completed: CompletedClubTrade = { rivalId, outgoingId, incomingId, rivalName, outgoingName, incomingName,
    season: clock.season, round: context.round! };
  const recent = Array.isArray(history.completedClubTrades) ? history.completedClubTrades : [];
  return { team: preview.nextTeam, history: { ...history,
    rivalRosters: { ...history.rivalRosters, [rivalId]: preview.nextRivalCore.roster },
    freeAgentMarket: availableMarket(history, team).filter(({ player }) => player.id !== outgoingId && player.id !== incomingId),
    replacementWageLimit: replacementWageLimit(history, team),
    completedClubTrades: [...recent, completed],
    clubTradeOffer: { ...offer, closed: 'completed' as const },
  } };
}

export function tradeEmail(history: CareerHistory, clock: GMClock): GMMessage | undefined {
  const offer = history.clubTradeOffer;
  if (!offer || offer.closed === 'withdrawn' || !replyIsVisible(offer, clock)) return;
  const expired = offer.sent.season !== clock.season && offer.closed !== 'completed';
  const counter = offer.reply.kind === 'counter' ? ` They asked for ${offer.reply.outgoingName} instead.` : '';
  const subject = offer.closed === 'completed' ? 'Player swap confirmed' : offer.reply.kind === 'accept' ? 'Trade accepted in principle'
    : offer.reply.kind === 'counter' ? 'Counteroffer received' : 'Trade declined';
  return { id: `club-trade-${offer.number}${offer.closed === 'completed' ? '-completed' : ''}`, channel: 'Email', tradeLink: true,
    sender: `${offer.rivalGM} · ${offer.rivalName}`, date: `Season ${offer.sent.season} · Trade correspondence`, subject,
    body: offer.closed === 'completed' ? `${offer.incomingName} and ${offer.outgoingName} have changed clubs on their existing contracts.`
      : `${offer.reply.reason}${counter}${expired ? ' This offer has expired.' : ' No players have moved.'}` };
}
