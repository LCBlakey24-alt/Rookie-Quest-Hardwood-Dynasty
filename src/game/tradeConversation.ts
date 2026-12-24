import {
  medicalReviewIsCurrent, qualifiedTradeReviewer, tradeClockLabel, replyIsVisible, tradeMedicalBlock, tradeOutcome, tradePreview,
  type ArchivedTradeOffer, type ClubTradeOffer, type TradeContext, type TradeMedicalReview, type TradeOutcome,
} from './clubTrades';
import type { GMClock } from './gmCommunications';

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
  /** The same entry written as the email it was: who it went to, a greeting, the message and a sign-off. */
  email: TradeEmail;
};
export type TradeEmail = { to: string; greeting: string; body: string; signoff: string[] };
export type TradeActionKind = 'review' | 'load-counter' | 'request-scout' | 'request-medical' | 'confirm' | 'withdraw';
export type TradeAction = { kind: TradeActionKind; label: string; enabled: boolean; reason?: string; /** The reply this action sends, for actions that answer the other club. */ draft?: string };
export type TradeConversation = {
  offerNumber: number;
  title: string;
  status: TradeOutcome | 'expired';
  entries: TradeEntry[];
  actions: TradeAction[];
  earlier: ArchivedTradeOffer[];
};

export { tradeClockLabel };

const label = (clock: GMClock | undefined) => clock && Number.isFinite(clock.season) ? tradeClockLabel(clock) : undefined;

const firstName = (name: string) => name.split(/\s+/)[0] || name;

function medicalEntry(review: TradeMedicalReview, index: number, outOfDate: boolean, gm: string): TradeEntry {
  const verdict = review.kind === 'cleared' ? 'Cleared' : review.kind === 'failed' ? 'Not cleared' : 'Inspection refused';
  const stale = outOfDate && review.kind !== 'refused' ? ' This review no longer applies: the squad has played since it was given.' : '';
  return {
    id: `medical-${index}`, when: label(review.clock), author: review.by, role: 'Medical', standing: 'assessment',
    text: `${review.kind === 'cleared' ? '' : verdict + '. '}${review.report}${stale}`,
    email: { to: gm, greeting: 'Hi,', body: `Medical result: ${verdict.toLowerCase()}. ${review.report}${stale}`, signoff: ['Thanks,', review.by, 'Medical department'] },
    ...(outOfDate ? { outOfDate: true as const } : {}),
  };
}

export function tradeConversation(context: TradeContext): TradeConversation | undefined {
  const { history, clock } = context;
  const offer: ClubTradeOffer | undefined = history.clubTradeOffer;
  if (!offer) return undefined;
  const expired = offer.sent.season !== clock.season && offer.closed !== 'completed';
  const arrived = replyIsVisible(offer, offer.closed === 'registration-changed' ? offer.closedAt ?? clock : clock);
  // Emails between clubs are written as business correspondence; the GM signs for the club.
  const gm = `${context.team.name} GM`;
  const you = ['Regards,', 'General Manager', context.team.name];
  const rival = ['Regards,', offer.rivalGM, offer.rivalName];
  const dear = `Hi ${firstName(offer.rivalGM)},`;
  const entries: TradeEntry[] = [{
    id: 'offer', when: label(offer.sent), author: 'You', role: 'You', standing: 'fact',
    text: `Offered ${offer.outgoingName} to ${offer.rivalName} for ${offer.incomingName}. Both players keep their existing contracts.`,
    email: { to: `${offer.rivalGM}, ${offer.rivalName}`, greeting: dear,
      body: `We’d like to offer ${offer.outgoingName} in exchange for ${offer.incomingName}. Both players would move on their existing contracts. Let me know whether that works for ${offer.rivalName}.`,
      signoff: you },
  }];
  if (arrived) {
    const decision = offer.reply.kind === 'accept' ? 'Accepted in principle' : offer.reply.kind === 'counter' ? 'Counteroffer' : 'Declined';
    const counter = offer.reply.kind === 'counter' ? ` They would take ${offer.reply.outgoingName} instead.` : '';
    const body = offer.reply.kind === 'accept'
      ? `Thanks for the offer on ${offer.incomingName}. We’re happy to agree the swap in principle. ${offer.reply.reason} Nothing is final until you confirm.`
      : offer.reply.kind === 'counter'
        ? `Thanks for getting in touch about ${offer.incomingName}. ${offer.reply.reason} We would take ${offer.reply.outgoingName} instead of ${offer.outgoingName}, if that works for you.`
        : `Thanks for the offer, but we’ll pass on this one. ${offer.reply.reason}`;
    entries.push({ id: 'reply', author: offer.rivalGM, role: 'Rival GM', standing: 'decision',
      text: `${decision}: ${offer.reply.reason}${counter}`, email: { to: gm, greeting: 'Hi,', body, signoff: rival } });
    if (offer.claim) entries.push({ id: 'claim', author: offer.rivalGM, role: 'Rival GM', standing: 'claim',
      text: `“${offer.claim.quote}” Not independently verified.`,
      email: { to: gm, greeting: 'P.S.', body: `${offer.claim.quote} (Their claim. Not independently verified.)`, signoff: [offer.rivalGM] } });
  }
  if (offer.scout) entries.push({ id: 'scout', when: label(offer.scout.clock), author: offer.scout.by, role: 'Scout', standing: 'opinion',
    text: `${offer.scout.read} Confidence: ${offer.scout.confidence}.`,
    email: { to: gm, greeting: 'Hi,', body: `I’ve looked at ${offer.incomingName} against their manager’s claim. ${offer.scout.read} Confidence: ${offer.scout.confidence}.`,
      signoff: ['Thanks,', offer.scout.by, 'Scouting'] } });
  const earlierReviews = Array.isArray(offer.medicalHistory) ? offer.medicalHistory : [];
  earlierReviews.forEach((review, index) => entries.push(medicalEntry(review, index, true, gm)));
  if (offer.medical) entries.push(medicalEntry(offer.medical, earlierReviews.length,
    offer.closed !== 'completed' && offer.medical.kind !== 'refused' && !medicalReviewIsCurrent(offer, clock), gm));
  if (offer.closed === 'completed') {
    entries.push({ id: 'confirm', when: label(offer.closedAt), author: 'You', role: 'You', standing: 'fact',
      text: `Confirmed the swap of ${offer.outgoingName} for ${offer.incomingName}.`,
      email: { to: `${offer.rivalGM}, ${offer.rivalName}`, greeting: dear,
        body: `Happy to confirm ${offer.outgoingName} for ${offer.incomingName} on the agreed terms. We’ll register it with the league today.`, signoff: you } });
    entries.push({ id: 'outcome', when: label(offer.closedAt), author: 'League office', role: 'League office',
      standing: 'fact', text: `Trade registered. ${offer.incomingName} joined from ${offer.rivalName} and ${offer.outgoingName} moved the other way, both on their existing contracts.`,
      email: { to: gm, greeting: 'Dear General Manager,', body: `This confirms the trade is registered. ${offer.incomingName} has joined ${context.team.name} from ${offer.rivalName}, and ${offer.outgoingName} has moved the other way. Both players keep their existing contracts.`,
        signoff: ['Kind regards,', 'League Office'] } });
  } else if (offer.closed === 'withdrawn') entries.push({ id: 'outcome', when: label(offer.closedAt), author: 'You', role: 'You',
    standing: 'fact', text: 'You walked away from this offer. No player moved.',
    email: { to: `${offer.rivalGM}, ${offer.rivalName}`, greeting: dear,
      body: `Thanks for your time on this. We’ve decided not to go ahead with ${offer.outgoingName} for ${offer.incomingName}, so please treat our offer as withdrawn.`, signoff: you } });
  else if (offer.closed === 'rival-withdrew') entries.push({ id: 'outcome', when: label(offer.closedAt), author: 'League office',
    role: 'League office', standing: 'fact', text: `${offer.rivalName} withdrew after the inspection request. No player moved.`,
    email: { to: gm, greeting: 'Dear General Manager,', body: `${offer.rivalName} has withdrawn from the proposed swap after the inspection request. No player has moved and no contract has changed.`,
      signoff: ['Kind regards,', 'League Office'] } });
  else if (offer.closed === 'registration-changed') entries.push({ id: 'outcome', when: label(offer.closedAt),
    author: 'League office', role: 'League office', standing: 'fact', text: 'Swap cancelled because a player changed clubs.',
    email: { to: gm, greeting: 'Dear General Manager,', body: 'The proposed swap with ' + offer.rivalName + ' closed because a player changed clubs.',
      signoff: ['Kind regards,', 'League Office'] } });
  else if (expired) entries.push({ id: 'outcome', author: 'League office', role: 'League office', standing: 'fact',
    text: 'This offer lapsed when the season ended. No player moved.',
    email: { to: gm, greeting: 'Dear General Manager,', body: 'This offer lapsed when the season ended. No player moved and no contract changed.', signoff: ['Kind regards,', 'League Office'] } });

  const live = !offer.closed && !expired;
  const actions: TradeAction[] = [];
  if (live) {
    actions.push({ kind: 'review', label: 'Review in Trade Centre', enabled: true });
    if (!arrived) {
      actions.push({ kind: 'withdraw', label: 'Withdraw offer', enabled: true, draft: `${dear} Please treat our offer as withdrawn. Thanks for your time.` });
    } else if (offer.reply.kind === 'counter') {
      actions.push({ kind: 'load-counter', label: `Revisit terms with ${offer.reply.outgoingName}`, enabled: true });
      actions.push({ kind: 'withdraw', label: 'Walk away', enabled: true, draft: `${dear} Thanks, but we’ll leave it there. Please treat our offer as withdrawn.` });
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
        reason: blocked ?? medicalBlock ?? (offer.medical ? undefined : 'No medical on file: you accept the availability risk.'),
        draft: `${dear} Happy to confirm ${offer.outgoingName} for ${offer.incomingName} on the agreed terms.` });
      actions.push({ kind: 'withdraw', label: 'Walk away', enabled: true, draft: `${dear} We’ve decided not to go ahead. Please treat our offer as withdrawn.` });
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
  'registration-changed': 'Swap cancelled',
  expired: 'Lapsed',
};
