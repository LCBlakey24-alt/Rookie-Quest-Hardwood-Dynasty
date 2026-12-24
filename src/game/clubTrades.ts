import { pruneRoom } from './dressingRoom';
import { isNABLRules, quarterLength, regulationPeriods } from './competitionRules';
import { competitions, leagueForRules } from '../data/competitions';
import { iberianMembership } from './iberianPyramid';
import { returningTeam } from './loanReturns';
import { replyIsVisible, tradeStamp, tradeWindowOpen } from './transferWindow';
import { reconcileRivalBids } from './transferRegistry';
import { squadForRound, swappedThisSeason, transferBook, transferMoves } from './transferBook';
import type { CareerHistory } from '../types/careerSave';
import type { CareerPortraits } from './careerPortraits';
import { clubManagerName } from './peopleNames';
import type { Fixture, Player, Team } from '../types/basketball';
import type { GMClock, GMMessage } from './gmCommunications';
import { careerRng, generatedPersonName } from './careerPipeline';
import { getPlayerContract, getTeamAnnualWages, MIN_ROSTER_SIZE } from './contracts';
import { availableMarket, baseReplacementWageLimit, replacementWageLimit } from './freeAgentMarket';
import { getSuggestedWageBudget, MAX_RECOMMENDED_ROSTER_SIZE } from './freeAgents';
import { applyRivalRosters } from './rivalMarket';
import { rivalCoreRoster, rivalWageBudget } from './rivalRollover';
import { playerSkills } from './playerSkills';
import { clockLabel } from './managerRoutine';

export { replyIsVisible, tradeDeadlineRound, tradeWindowOpen } from './transferWindow';
/** A rival's general manager. Careers that began with the shared name lists give every club a different one. */
export const rivalManager = (clubId: string, cohort?: CareerPortraits) =>
  clubManagerName(cohort, clubId) ?? generatedPersonName(careerRng('club-gm:' + clubId));
export type TradeTerms = { rivalId: string; outgoingId: string; incomingId: string };
type RivalReply = { kind: 'accept' | 'reject'; reason: string }
  | { kind: 'counter'; reason: string; outgoingId: string; outgoingName: string };
type ReviewStaff = { name: string; ability: number };
type RivalClaim = { point: 'creation' | 'shooting' | 'inside' | 'availability'; quote: string };
type TradeScoutReview = { by: string; read: string; confidence: 'limited' | 'good'; clock?: GMClock };
export type TradeMedicalReview = { by: string; kind: 'cleared' | 'failed' | 'refused'; clock: GMClock; report: string };
export type ClubTradeOffer = TradeTerms & {
  number: number; sent: GMClock; reply: RivalReply; rivalName: string; rivalGM: string; outgoingName: string; incomingName: string;
  closed?: 'withdrawn' | 'completed' | 'rival-withdrew' | 'registration-changed';
  closedAt?: GMClock; // Older saves omit it; the conversation then shows the outcome undated.
  claim?: RivalClaim;
  scout?: TradeScoutReview;
  medical?: TradeMedicalReview;
  // Earlier reviews of these same terms stay on record, oldest first, once a newer one replaces them.
  medicalHistory?: TradeMedicalReview[];
};
export type TradeOutcome = 'declined' | 'countered' | 'agreed-unconfirmed' | 'awaiting-reply' | NonNullable<ClubTradeOffer['closed']>;
/** A replaced offer, kept read-only so the GM can see the negotiation without acting on it. */
export type ArchivedTradeOffer = {
  number: number; sent: GMClock; rivalId: string; rivalName: string; rivalGM: string; outgoingName: string; incomingName: string;
  outcome: TradeOutcome | 'expired'; replacedBy: number;
};
const ARCHIVE_LIMIT = 8;
export type CompletedClubTrade = TradeTerms & { season: number; round: number; rivalName: string; outgoingName: string; incomingName: string };
export type TradeContext = {
  team: Team; clubs: Team[]; history: CareerHistory; clock: GMClock; round?: number; busy?: boolean;
  windowGames?: number;
  futureClubFixtures?: readonly Fixture[];
  reviewers?: { scout?: ReviewStaff; medic?: ReviewStaff };
  currentInjury?: (clubId: string, playerId: string) => Player['injury'];
};

function registeredTogether({ history, clock, team }: TradeContext, rivalId: string) {
  const league = leagueForRules(history.competitionRulesId);
  const membership = league === 'IBL' || league === 'IB2'
    ? iberianMembership(history.iberianPyramid, clock.season)[league]
    : competitions[league].teams.map(club => club.id);
  return membership.includes(team.id) && membership.includes(rivalId);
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
  if (!rivalBase || !registeredTogether(context, terms.rivalId)) return fail('Both clubs must be registered in the same league to swap players.');
  const core = rivalCoreRoster(history, rivalBase);
  const outgoing = team.roster.find(({ id }) => id === terms.outgoingId);
  const incoming = core.find(({ id }) => id === terms.incomingId);
  if (!outgoing || !incoming) return fail('One of those players is no longer eligible for this swap.');
  const rivals = applyRivalRosters(clubs.map((club) => club.id === team.id ? team : club), history, clock.season, team.id);
  const registrations = (id: string) => rivals.reduce((total, club) =>
    total + club.roster.filter(p => p.id === id).length, 0);
  if (registrations(outgoing.id) !== 1 || registrations(incoming.id) !== 1 || outgoing.id === incoming.id) {
    return fail('The player registrations are not unique.');
  }
  if (isNABLRules(history.competitionRulesId) && (outgoing.age < 19 || incoming.age < 19)) {
    return fail('Both players must be at least 19 for an NABL swap.');
  }
  if (transferMoves(history).some(m => m.season === clock.season && [incoming.id, outgoing.id].includes(m.playerId)))
    return fail('A player who moved through the transfer market must wait until next season.');
  if ([incoming.id, outgoing.id].some(id => swappedThisSeason(history, clock.season, id)))
    return fail('A player who already swapped clubs must wait until next season.');
  if (outgoing.injury) return fail('Wait for medical clearance before offering this player.');
  if (outgoing.loan || incoming.loan) return fail('A player on loan must return to their parent club before a swap.');
  if (outgoing.nextSeasonContract || incoming.nextSeasonContract) return fail('A player with an agreed future contract cannot be traded.');
  if (![getPlayerContract(outgoing, team), getPlayerContract(incoming, rivalBase)]
    .every((deal) => Number.isFinite(deal.annualWage) && deal.annualWage > 0 && Number.isInteger(deal.yearsRemaining) && deal.yearsRemaining > 0)) return fail('Both players need an active paid contract.');
  const rival = rivals.find(({ id }) => id === rivalBase.id)!;
  if (context.round! > 1 && squadForRound(rival, history, clock.season, context.round! - 1).roster.length <= 5)
    return fail('The other club needs five players for its previous round.');
  const nextTeam = swap(team, outgoing, rivalBase, incoming);
  const nextRivalCore = swap({ ...rivalBase, roster: core }, incoming, team, outgoing);
  const nextRival = swap(rival, incoming, team, outgoing);
  const homeReturning = returningTeam(nextTeam);
  const awayReturning = returningTeam(nextRival, history, nextTeam);
  const rosters = [nextTeam, nextRival, homeReturning, awayReturning];
  if (rosters.some((club) => club.roster.length < MIN_ROSTER_SIZE || club.roster.length > MAX_RECOMMENDED_ROSTER_SIZE)) {
    return fail('Both clubs must stay within the league roster limits, including loan returns.');
  }
  const minutes = 5 * regulationPeriods(history.competitionRulesId) * quarterLength(history.competitionRulesId);
  if (rosters.some(club => club.roster.reduce((sum, p) => sum + (p.contract?.promisedMinutes ?? 0), 0) > minutes)) {
    return fail('The swap would commit more playing time than a team can offer.');
  }
  const homeLimit = Math.max(getSuggestedWageBudget(team), replacementWageLimit(history, team));
  const homeWages = getTeamAnnualWages(nextTeam), awayWages = getTeamAnnualWages(nextRival);
  if (homeWages > homeLimit) return fail('The swap would exceed your approved wage limit.');
  const awayLimit = rivalWageBudget(rivalBase, history);
  if (awayWages > awayLimit) return fail('The swap would exceed the other club’s wage limit.');
  if (getTeamAnnualWages(homeReturning) > homeLimit || getTeamAnnualWages(awayReturning) > awayLimit) {
    return fail('The swap leaves too little wage room for returning loans.');
  }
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

/** True only when this exact offer is the live one; an action from an older message must not touch its replacement. */
export function isCurrentTradeOffer(history: CareerHistory, number: number | undefined) {
  return number === undefined || history.clubTradeOffer?.number === number;
}

export function tradeOutcome(offer: ClubTradeOffer, clock: GMClock): TradeOutcome {
  if (offer.closed) return offer.closed;
  if (!replyIsVisible(offer, clock)) return 'awaiting-reply';
  return offer.reply.kind === 'accept' ? 'agreed-unconfirmed' : offer.reply.kind === 'counter' ? 'countered' : 'declined';
}

function archiveOffer(history: CareerHistory, offer: ClubTradeOffer | undefined, replacedBy: number, clock: GMClock) {
  const past = Array.isArray(history.pastTradeOffers) ? history.pastTradeOffers : [];
  if (!offer) return past;
  const { number, sent, rivalId, rivalName, rivalGM, outgoingName, incomingName } = offer;
  return [...past, { number, sent, rivalId, rivalName, rivalGM, outgoingName, incomingName,
    // An open offer from an earlier season lapsed when that season ended, whatever its reply said.
    outcome: !offer.closed && offer.sent.season !== clock.season ? 'expired' as const : tradeOutcome(offer, clock), replacedBy }].slice(-ARCHIVE_LIMIT);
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
  return { ...context.history, pastTradeOffers: archiveOffer(context.history, prior, number, context.clock),
    clubTradeOffer: { ...terms, number, sent: tradeStamp(context), reply,
    rivalName: preview.rival.name, rivalGM: rivalManager(preview.rival.id, context.history.portraitCohort),
    outgoingName: preview.outgoing.name, incomingName: preview.incoming.name,
    ...(reply.kind !== 'reject' ? { claim: rivalSellingPoint(preview, context.clock.season) } : {}) } };
}

function rivalSellingPoint({ rival, incoming }: ValidTrade, season: number): RivalClaim {
  // A sales line is a negotiation choice, not a signal that can be inverted to learn medical truth.
  const roll = careerRng(`trade-claim:${rival.id}:${incoming.id}:${season}`)();
  if (roll < .25) return { point: 'availability', quote: 'I expect a full rotation workload from day one.' };
  if (roll < .5) return { point: 'shooting', quote: 'You can count on their shooting to open up the floor.' };
  if (roll < .75) return { point: 'creation', quote: 'They can take pressure off your lead ball-handler.' };
  return { point: 'inside', quote: 'They can anchor your interior defence and rebounding.' };
}

function currentMedicalState(context: TradeContext, preview: ValidTrade) {
  const current = context.currentInjury?.(preview.rival.id, preview.incoming.id);
  return current === undefined ? preview.incoming.injury : current;
}

export function qualifiedTradeReviewer(staff: ReviewStaff | undefined): staff is ReviewStaff {
  return Boolean(typeof staff?.name === 'string' && staff.name.trim() && Number.isFinite(staff.ability) && staff.ability >= 60);
}

function agreedTrade(context: TradeContext) {
  const { history, clock } = context;
  const offer = history.clubTradeOffer;
  if (!offer || offer.closed || offer.reply.kind !== 'accept' || offer.sent.season !== clock.season || !replyIsVisible(offer, clock)) return null;
  const preview = tradePreview(context, offer);
  return preview.ok ? { offer, preview } : null;
}

export function requestTradeScout(context: TradeContext, offerNumber?: number): CareerHistory | null {
  if (!isCurrentTradeOffer(context.history, offerNumber)) return null;
  const deal = agreedTrade(context);
  const scout = context.reviewers?.scout;
  if (!deal || deal.offer.scout || !qualifiedTradeReviewer(scout)) return null;
  const { incoming } = deal.preview;
  const skills = playerSkills(incoming);
  const point = deal.offer.claim?.point;
  const score = point === 'creation' ? (skills.pass + skills.handle) / 2 :
    point === 'shooting' ? (skills.corner + skills.above) / 2 :
    point === 'inside' ? (skills.protect + skills.defensiveBoard) / 2 : null;
  const uncertainty = scout.ability < 75
    ? (careerRng(`trade-scout:${incoming.id}:${scout.name}`)() - .5) * 12 : 0;
  const observed = score === null ? null : score + uncertainty;
  const read = (point === 'availability' ? 'Film cannot verify medical readiness. Ask for an inspection if availability matters.' :
    observed === null ? 'There is no specific claim to check. Judge the role and contract on their merits.' :
    observed >= 78 ? 'My scouting read supports that basketball claim, but performance can vary by role.' :
    observed >= 71 ? 'I see a usable skill in the right role. I would not pay a premium on that claim alone.' :
    'I would not plan a role around that claim. My scouting read does not support it.') +
    ' This is a scouting opinion, not a medical clearance.';
  return { ...context.history, clubTradeOffer: { ...deal.offer, scout: { by: scout.name, read, confidence: scout.ability >= 75 ? 'good' : 'limited', clock: tradeStamp(context) } } };
}

export function medicalReviewIsCurrent(offer: ClubTradeOffer, clock: GMClock) {
  return offer.medical?.clock?.season === clock.season && offer.medical.clock?.clubGamesPlayed === clock.clubGamesPlayed;
}

export function tradeMedicalBlock(offer: ClubTradeOffer, clock: GMClock): string | undefined {
  if (!offer.medical) return;
  if (offer.medical.kind === 'refused') return 'The other club has walked away. No player has moved.';
  if (!medicalReviewIsCurrent(offer, clock)) return 'The medical review is out of date. Request another before confirming.';
  if (offer.medical.kind === 'failed') return 'The player did not clear their medical. This offer cannot be confirmed.';
}

export function requestTradeMedical(context: TradeContext, offerNumber?: number): CareerHistory | null {
  if (!isCurrentTradeOffer(context.history, offerNumber)) return null;
  const deal = agreedTrade(context);
  const medic = context.reviewers?.medic;
  if (!deal || medicalReviewIsCurrent(deal.offer, context.clock) || !qualifiedTradeReviewer(medic)) return null;
  const { offer, preview } = deal;
  const interest = rivalInterest(preview).score;
  // Stable for these terms across retries; willingness depends on negotiation, not hidden medical truth.
  const roll = careerRng(`trade-medical:${offer.rivalId}:${offer.incomingId}:${offer.outgoingId}:${context.clock.season}`)();
  const refused = roll < (interest < 3 ? .34 : .1);
  const medical: TradeMedicalReview = refused
    ? { by: medic.name, kind: 'refused', clock: tradeStamp(context), report: `${offer.rivalGM} refused the inspection and withdrew the offer. No fitness conclusion can be drawn.` }
    : currentMedicalState(context, preview)
      ? { by: medic.name, kind: 'failed', clock: tradeStamp(context), report: 'Not cleared for a full workload now. I would not complete this trade on the present terms.' }
      : { by: medic.name, kind: 'cleared', clock: tradeStamp(context), report: 'Cleared for a normal workload today. This is not a guarantee of future fitness.' };
  const earlier = [...(Array.isArray(offer.medicalHistory) ? offer.medicalHistory : []), ...(offer.medical ? [offer.medical] : [])];
  return { ...context.history, clubTradeOffer: { ...offer, medical, ...(earlier.length ? { medicalHistory: earlier } : {}),
    ...(refused ? { closed: 'rival-withdrew' as const, closedAt: tradeStamp(context) } : {}) } };
}

export function confirmClubTrade(context: TradeContext, offerNumber?: number) {
  const { team, clock, history } = context;
  if (!isCurrentTradeOffer(history, offerNumber)) return null;
  const deal = agreedTrade(context);
  if (!deal || tradeMedicalBlock(deal.offer, clock)) return null;
  const { offer, preview } = deal;
  const injury = currentMedicalState(context, preview);
  const moved = injury === undefined ? preview.nextTeam : { ...preview.nextTeam,
    roster: preview.nextTeam.roster.map((player) => player.id === preview.incoming.id ? { ...player, injury } : player) };
  const { rivalId, outgoingId, incomingId, rivalName, outgoingName, incomingName } = offer;
  const completed: CompletedClubTrade = { rivalId, outgoingId, incomingId, rivalName, outgoingName, incomingName,
    season: clock.season, round: context.round! };
  const recent = Array.isArray(history.completedClubTrades) ? history.completedClubTrades : [];
  const market = history.transferMarket && transferBook(context);
  const changed = (id: string) => id === incomingId || id === outgoingId;
  return reconcileRivalBids(context, { team: moved, history: { ...pruneRoom(history, moved),
    ...(market?.season === clock.season && { transferMarket: { ...market, serial: market.serial + 1,
      bids: market.bids.filter(b => !changed(b.playerId)), races: market.races.filter(r => !changed(r.playerId)),
      offer: market.offer && !changed(market.offer.playerId) ? market.offer : undefined } }),
    rivalRosters: { ...history.rivalRosters, [rivalId]: preview.nextRivalCore.roster },
    freeAgentMarket: availableMarket(history, team).filter(({ player }) => player.id !== outgoingId && player.id !== incomingId),
    replacementWageLimit: baseReplacementWageLimit(history, team),
    completedClubTrades: [...recent, completed],
    clubTradeOffer: { ...offer, closed: 'completed' as const, closedAt: tradeStamp(context) },
  } });
}

/** Walk away from the live offer. A stale, closed or already-declined offer is left exactly as it was,
 * so a decline is never recorded as the GM walking away. */
export function withdrawClubTrade(history: CareerHistory, clock: GMClock, offerNumber?: number): CareerHistory {
  const offer = history.clubTradeOffer;
  if (!offer || offer.closed || !isCurrentTradeOffer(history, offerNumber)) return history;
  if (offer.reply.kind === 'reject' && replyIsVisible(offer, clock)) return history;
  return { ...history, clubTradeOffer: { ...offer, closed: 'withdrawn', closedAt: tradeStamp({ history, clock }) } };
}

/** A week can include multiple games outside Britain. Keep the original clock on archived mail. */
export function tradeClockLabel(clock: GMClock) {
  return clockLabel(clock, clock.prep ? 'fixture' : 'weekly');
}

export function tradeEmail(history: CareerHistory, clock: GMClock): GMMessage | undefined {
  const offer = history.clubTradeOffer;
  if (offer?.closed === 'registration-changed') return {
    id: 'club-trade-' + offer.number + '-moved', channel: 'Email', tradeLink: true,
    sender: 'League office', date: tradeClockLabel(offer.closedAt ?? offer.sent), subject: 'Swap cancelled',
    body: 'The proposed swap with ' + offer.rivalName + ' closed because a player changed clubs.',
  };
  if (!offer || offer.closed === 'withdrawn' || !replyIsVisible(offer, clock)) return;
  const expired = offer.sent.season !== clock.season && offer.closed !== 'completed';
  const counter = offer.reply.kind === 'counter' ? ` They asked for ${offer.reply.outgoingName} instead.` : '';
  const subject = offer.closed === 'completed' ? 'Player swap confirmed' : offer.closed === 'rival-withdrew' ? 'Medical inspection refused'
    : offer.medical?.kind === 'failed' ? 'Player did not clear the medical' : offer.medical?.kind === 'cleared' ? 'Trade medical completed' : offer.reply.kind === 'accept' ? 'Trade accepted in principle'
    : offer.reply.kind === 'counter' ? 'Counteroffer received' : 'Trade declined';
  return { id: `club-trade-${offer.number}${offer.closed === 'completed' ? '-completed' : offer.medical ? `-medical-${offer.medical.clock?.clubGamesPlayed ?? 0}` : ''}`, channel: 'Email', tradeLink: true,
    sender: `${offer.rivalGM} · ${offer.rivalName}`, date: tradeClockLabel(offer.closedAt ?? offer.medical?.clock ?? offer.scout?.clock ?? offer.sent), subject,
    body: offer.closed === 'completed' ? `${offer.incomingName} and ${offer.outgoingName} have changed clubs on their existing contracts.`
      : offer.medical ? `${offer.medical.by}: ${offer.medical.report}${expired ? ' This offer has expired.' : ' No players have moved.'}`
      : `${offer.reply.reason}${counter}${offer.claim ? ` Their manager’s claim: “${offer.claim.quote}” This is not independently verified.` : ''}${expired ? ' This offer has expired.' : ' No players have moved.'}` };
}
