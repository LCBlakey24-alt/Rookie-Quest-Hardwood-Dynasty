import {
  medicalReviewIsCurrent, qualifiedTradeReviewer, replyIsVisible, tradeMedicalBlock, tradeOutcome, tradePreview,
  type ArchivedTradeOffer, type ClubTradeOffer, type TradeContext, type TradeMedicalReview, type TradeOutcome,
} from './clubTrades';
import type { GMClock } from './gmCommunications';
import { WEEK_DAYS } from './managerRoutine';

// One trade, one dated conversation. Every entry says who said it and what
// kind of statement it is, so a rival manager's sales pitch, a scout's opinion
// and a medical assessment are never presented as the same thing. Actions are
// derived from the same rules the Trade Centre enforces and always carry the
// offer number, so a stale message can never act on a newer offer.

export type TradeStanding = 'fact' | 'decision' | 'claim' | 'opinion' | 'assessment';
export type TradeEntry = {
  id: string;
  when?: string; // Omitted when an older save never recorded the moment.
  author: string;
  role: 'You' | 'Rival GM' | 'Scout' | 'Medical' | 'League office';
  standing: TradeStanding;
  text: string;
  outOfDate?: true;
};
export type TradeActionKind = 'review' | 'load-counter' | 'request-scout' | 'request-medical' | 'confirm' | 'withdraw';
export type TradeAction = { kind: TradeActionKind; label: string; enabled: boolean; reason?: string };
export type TradeConversation = {
  offerNumber: number;
  title: string;
  status: TradeOutcome | 'expired';
  entries: TradeEntry[];
  actions: TradeAction[];
  earlier: ArchivedTradeOffer[];
};

/** Trades are BSBL-only, so the club's weekly calendar gives an exact, readable date. */
export function tradeClockLabel(clock: GMClock) {
  const day = WEEK_DAYS[clock.day] ?? `Day ${clock.day + 1}`;
  return `Season ${clock.season} · Week ${clock.clubGamesPlayed + 1} · ${day}`;
}

const label = (clock: GMClock | undefined) => clock && Number.isFinite(clock.season) ? tradeClockLabel(clock) : undefined;

function medicalEntry(review: TradeMedicalReview, index: number, outOfDate: boolean): TradeEntry {
  const verdict = review.kind === 'cleared' ? 'Cleared' : review.kind === 'failed' ? 'Not cleared' : 'Inspection refused';
  return {
    id: `medical-${index}`, when: label(review.clock), author: review.by, role: 'Medical', standing: 'assessment',
    text: `${verdict}. ${review.report}${outOfDate && review.kind !== 'refused' ? ' This review no longer applies: the squad has played since it was given.' : ''}`,
    ...(outOfDate ? { outOfDate: true as const } : {}),
  };
}

export function tradeConversation(context: TradeContext): TradeConversation | undefined {
  const { history, clock } = context;
  const offer: ClubTradeOffer | undefined = history.clubTradeOffer;
  if (!offer) return undefined;
  const expired = offer.sent.season !== clock.season && offer.closed !== 'completed';
  const arrived = replyIsVisible(offer, clock);
  const entries: TradeEntry[] = [{
    id: 'offer', when: label(offer.sent), author: 'You', role: 'You', standing: 'fact',
    text: `Offered ${offer.outgoingName} to ${offer.rivalName} for ${offer.incomingName}. Both players keep their existing contracts.`,
  }];
  if (arrived) {
    const decision = offer.reply.kind === 'accept' ? 'Accepted in principle' : offer.reply.kind === 'counter' ? 'Counteroffer' : 'Declined';
    const counter = offer.reply.kind === 'counter' ? ` They would take ${offer.reply.outgoingName} instead.` : '';
    entries.push({ id: 'reply', author: offer.rivalGM, role: 'Rival GM', standing: 'decision',
      text: `${decision}: ${offer.reply.reason}${counter}` });
    if (offer.claim) entries.push({ id: 'claim', author: offer.rivalGM, role: 'Rival GM', standing: 'claim',
      text: `“${offer.claim.quote}” Not independently verified.` });
  }
  if (offer.scout) entries.push({ id: 'scout', when: label(offer.scout.clock), author: offer.scout.by, role: 'Scout', standing: 'opinion',
    text: `${offer.scout.read} Confidence: ${offer.scout.confidence}.` });
  const earlierReviews = Array.isArray(offer.medicalHistory) ? offer.medicalHistory : [];
  earlierReviews.forEach((review, index) => entries.push(medicalEntry(review, index, true)));
  if (offer.medical) entries.push(medicalEntry(offer.medical, earlierReviews.length,
    offer.closed !== 'completed' && offer.medical.kind !== 'refused' && !medicalReviewIsCurrent(offer, clock)));
  if (offer.closed === 'completed') entries.push({ id: 'outcome', when: label(offer.closedAt), author: 'League office', role: 'League office',
    standing: 'fact', text: `Trade registered. ${offer.incomingName} joined from ${offer.rivalName} and ${offer.outgoingName} moved the other way, both on their existing contracts.` });
  else if (offer.closed === 'withdrawn') entries.push({ id: 'outcome', when: label(offer.closedAt), author: 'You', role: 'You',
    standing: 'fact', text: 'You walked away from this offer. No player moved.' });
  else if (offer.closed === 'rival-withdrew') entries.push({ id: 'outcome', when: label(offer.closedAt), author: 'League office',
    role: 'League office', standing: 'fact', text: `${offer.rivalName} withdrew after the inspection request. No player moved.` });
  else if (expired) entries.push({ id: 'outcome', author: 'League office', role: 'League office', standing: 'fact',
    text: 'This offer lapsed when the season ended. No player moved.' });

  const live = !offer.closed && !expired;
  const actions: TradeAction[] = [];
  if (live) {
    actions.push({ kind: 'review', label: 'Review in Trade Centre', enabled: true });
    if (!arrived) {
      actions.push({ kind: 'withdraw', label: 'Withdraw offer', enabled: true });
    } else if (offer.reply.kind === 'counter') {
      actions.push({ kind: 'load-counter', label: `Revisit terms with ${offer.reply.outgoingName}`, enabled: true });
      actions.push({ kind: 'withdraw', label: 'Walk away', enabled: true });
    } else if (offer.reply.kind === 'reject') {
      // Nothing to close: the decline is the outcome, and a new offer can be sent from the Trade Centre.
    } else {
      const check = tradePreview(context, offer);
      const blocked = check.ok ? undefined : check.reason;
      if (!offer.scout) {
        const scout = context.reviewers?.scout;
        const ready = qualifiedTradeReviewer(scout);
        actions.push({ kind: 'request-scout', label: ready ? `Ask ${scout.name} to check the claim` : 'Request scout report',
          enabled: ready && !blocked, reason: blocked ?? (ready ? undefined : 'No qualified scout is available.') });
      }
      if (!medicalReviewIsCurrent(offer, clock)) {
        const medic = context.reviewers?.medic;
        const ready = qualifiedTradeReviewer(medic);
        actions.push({ kind: 'request-medical', label: ready ? `Ask ${medic.name} for a medical` : 'Request medical',
          enabled: ready && !blocked, reason: blocked ?? (ready ? 'The other club may refuse and walk away.' : 'No qualified medical reviewer is available.') });
      }
      const medicalBlock = tradeMedicalBlock(offer, clock);
      actions.push({ kind: 'confirm', label: 'Confirm player swap', enabled: !blocked && !medicalBlock,
        reason: blocked ?? medicalBlock ?? (offer.medical ? undefined : 'No medical on file: you accept the availability risk.') });
      actions.push({ kind: 'withdraw', label: 'Walk away', enabled: true });
    }
  }
  const earlier = (Array.isArray(history.pastTradeOffers) ? history.pastTradeOffers : [])
    .filter((past) => past && past.number !== offer.number).slice().reverse();
  return {
    offerNumber: offer.number,
    title: `${offer.outgoingName} for ${offer.incomingName} · ${offer.rivalName}`,
    status: expired ? 'expired' : tradeOutcome(offer, clock),
    entries, actions, earlier,
  };
}

export const tradeOutcomeLabel: Record<TradeOutcome | 'expired', string> = {
  'awaiting-reply': 'Awaiting reply',
  declined: 'Declined',
  countered: 'Counteroffer',
  'agreed-unconfirmed': 'Agreed in principle',
  withdrawn: 'Withdrawn',
  completed: 'Completed',
  'rival-withdrew': 'Rival withdrew',
  expired: 'Lapsed',
};
