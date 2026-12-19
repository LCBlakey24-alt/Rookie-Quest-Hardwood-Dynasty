import { BSBL_RULES } from './competitionRules';
import type { LeagueKey } from '../data/competitions';
import type { CareerHistory } from '../types/careerSave';
import type { Player, Team } from '../types/basketball';
import type { GMClock, GMMessage } from './gmCommunications';
import { careerRng, generatedPersonName } from './careerPipeline';
import { getPlayerContract, getTeamAnnualWages, MIN_ROSTER_SIZE } from './contracts';
import { availableMarket, baseReplacementWageLimit, replacementWageLimit } from './freeAgentMarket';
import { getSuggestedWageBudget } from './freeAgents';
import { applyRivalRosters } from './rivalMarket';
import { rivalCoreRoster, rivalWageBudget } from './rivalRollover';
import { playerSkills } from './playerSkills';
import { MATCH_DAY, WEEK_DAYS } from './managerRoutine';

export const starterTradeRules = { id: 'bsbl-domestic-v1', throughRound: BSBL_RULES.tradeThroughRound } as const;

/** Last round a league's clubs can swap players. The BSBL keeps its published deadline; every other league
 * closes its window two-thirds of the way through its own regular season. */
export function tradeDeadlineRound(league: LeagueKey, regularSeasonRounds: number) {
  if (league === 'BSBL') return starterTradeRules.throughRound;
  return Math.max(1, Math.round(regularSeasonRounds * 2 / 3));
}
export type TradeTerms = { rivalId: string; outgoingId: string; incomingId: string };
type RivalReply = { kind: 'accept' | 'reject'; reason: string }
  | { kind: 'counter'; reason: string; outgoingId: string; outgoingName: string };
type ReviewStaff = { name: string; ability: number };
type RivalClaim = { point: 'creation' | 'shooting' | 'inside' | 'availability'; quote: string };
type TradeScoutReview = { by: string; read: string; confidence: 'limited' | 'good'; clock?: GMClock };
export type TradeMedicalReview = { by: string; kind: 'cleared' | 'failed' | 'refused'; clock: GMClock; report: string };
export type ClubTradeOffer = TradeTerms & {
  number: number; sent: GMClock; reply: RivalReply; rivalName: string; rivalGM: string; outgoingName: string; incomingName: string;
  closed?: 'withdrawn' | 'completed' | 'rival-withdrew';
  closedAt?: GMClock; // Older saves omit it; the conversation then shows the outcome undated.
  claim?: RivalClaim;
  scout?: TradeScoutReview;
  medical?: TradeMedicalReview;
  // Earlier reviews of these same terms stay on record, oldest first, once a newer one replaces them.
  medicalHistory?: TradeMedicalReview[];
};
export type TradeOutcome = 'declined' | 'countered' | 'agreed-unconfirmed' | 'awaiting-reply' | 'withdrawn' | 'completed' | 'rival-withdrew';
/** A replaced offer, kept read-only so the GM can see the negotiation without acting on it. */
export type ArchivedTradeOffer = {
  number: number; sent: GMClock; rivalId: string; rivalName: string; rivalGM: string; outgoingName: string; incomingName: string;
  outcome: TradeOutcome | 'expired'; replacedBy: number;
};
const ARCHIVE_LIMIT = 8;
export type CompletedClubTrade = TradeTerms & { season: number; round: number; rivalName: string; outgoingName: string; incomingName: string };
export type TradeContext = {
  team: Team; clubs: Team[]; history: CareerHistory; clock: GMClock; round?: number; busy?: boolean;
  /** From `tradeDeadlineRound`; older callers without one use the BSBL deadline. */
  throughRound?: number;
  reviewers?: { scout?: ReviewStaff; medic?: ReviewStaff };
  currentInjury?: (clubId: string, playerId: string) => Player['injury'];
};

export function tradeWindowOpen({ round, busy, throughRound = starterTradeRules.throughRound }: Pick<TradeContext, 'round' | 'busy' | 'throughRound'>) {
  return !busy && typeof round === 'number' && Number.isInteger(round) && round >= 1 && round <= throughRound;
}

function swap(from: Team, out: Player, other: Team, incoming: Player): Team {
  const moved = { ...incoming, contract: getPlayerContract(incoming, other), plannedMinutes: undefined };
  return { ...from, roster: from.roster.map((player) => player.id === out.id ? moved : player) };
}

export function tradePreview(context: TradeContext, terms: TradeTerms) {
  const { team, clubs, history, clock } = context;
  const fail = (reason: string) => ({ ok: false as const, reason });
  if (!tradeWindowOpen(context)) return fail('The trade window is closed or a match is in progress.');
  const rivalBase = clubs.find(({ id }) => id === terms.rivalId && id !== team.id);
  if (!rivalBase) return fail('Only clubs in your league can trade with you.');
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
  return { ...context.history, pastTradeOffers: archiveOffer(context.history, prior, number, context.clock),
    clubTradeOffer: { ...terms, number, sent: { ...context.clock }, reply,
    rivalName: preview.rival.name, rivalGM: generatedPersonName(careerRng(`club-gm:${preview.rival.id}`)),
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
  return { ...context.history, clubTradeOffer: { ...deal.offer, scout: { by: scout.name, read, confidence: scout.ability >= 75 ? 'good' : 'limited', clock: { ...context.clock } } } };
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
    ? { by: medic.name, kind: 'refused', clock: { ...context.clock }, report: `${offer.rivalGM} refused the inspection and withdrew the offer. No fitness conclusion can be drawn.` }
    : currentMedicalState(context, preview)
      ? { by: medic.name, kind: 'failed', clock: { ...context.clock }, report: 'Not cleared for a full workload now. I would not complete this trade on the present terms.' }
      : { by: medic.name, kind: 'cleared', clock: { ...context.clock }, report: 'Cleared for a normal workload today. This is not a guarantee of future fitness.' };
  const earlier = [...(Array.isArray(offer.medicalHistory) ? offer.medicalHistory : []), ...(offer.medical ? [offer.medical] : [])];
  return { ...context.history, clubTradeOffer: { ...offer, medical, ...(earlier.length ? { medicalHistory: earlier } : {}),
    ...(refused ? { closed: 'rival-withdrew' as const, closedAt: { ...context.clock } } : {}) } };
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
  return { team: moved, history: { ...history,
    rivalRosters: { ...history.rivalRosters, [rivalId]: preview.nextRivalCore.roster },
    freeAgentMarket: availableMarket(history, team).filter(({ player }) => player.id !== outgoingId && player.id !== incomingId),
    replacementWageLimit: baseReplacementWageLimit(history, team),
    completedClubTrades: [...recent, completed],
    clubTradeOffer: { ...offer, closed: 'completed' as const, closedAt: { ...clock } },
  } };
}

/** Walk away from the live offer. A stale, closed or already-declined offer is left exactly as it was,
 * so a decline is never recorded as the GM walking away. */
export function withdrawClubTrade(history: CareerHistory, clock: GMClock, offerNumber?: number): CareerHistory {
  const offer = history.clubTradeOffer;
  if (!offer || offer.closed || !isCurrentTradeOffer(history, offerNumber)) return history;
  if (offer.reply.kind === 'reject' && replyIsVisible(offer, clock)) return history;
  return { ...history, clubTradeOffer: { ...offer, closed: 'withdrawn', closedAt: { ...clock } } };
}

/** A readable date in the club's own calendar: weekdays in the BSBL, prep slots between games elsewhere. */
export function tradeClockLabel(clock: GMClock) {
  if (clock.prep) {
    const game = clock.clubGamesPlayed + 1;
    return clock.day === MATCH_DAY ? `Season ${clock.season} · Game ${game} match day`
      : `Season ${clock.season} · Prep slot ${clock.day + 1} before game ${game}`;
  }
  const day = WEEK_DAYS[clock.day] ?? `Day ${clock.day + 1}`;
  return `Season ${clock.season} · Week ${clock.clubGamesPlayed + 1} · ${day}`;
}

export function tradeEmail(history: CareerHistory, clock: GMClock): GMMessage | undefined {
  const offer = history.clubTradeOffer;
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
