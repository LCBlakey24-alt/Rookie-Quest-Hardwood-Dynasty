import { useState } from 'react';
import { TradeConversationView } from './TradeConversationView';
import type { TradeConversation } from '../game/tradeConversation';
import { formatMoney, getPlayerContract, getTeamAnnualWages } from '../game/contracts';
import { medicalReviewIsCurrent, qualifiedTradeReviewer, replyIsVisible, tradeMedicalBlock, starterTradeRules, tradePreview, tradeWindowOpen, type TradeContext, type TradeTerms } from '../game/clubTrades';
import { isBSBLRules } from '../game/competitionRules';
import type { LeagueKey } from '../data/competitions';
import { rivalCoreRoster } from '../game/rivalRollover';

export function TradeCentre({ context, league = 'BSBL', onOffer, onConfirm, onWithdraw, onScout, onMedical, prefill, conversation }: {
  context: TradeContext; league?: LeagueKey; onOffer: (terms: TradeTerms) => void;
  // Every offer action names the offer it was shown for, so it cannot land on a replacement.
  onConfirm: (offerNumber: number) => void; onWithdraw: (offerNumber: number) => void;
  onScout?: (offerNumber: number) => void; onMedical?: (offerNumber: number) => void;
  prefill?: TradeTerms; conversation?: TradeConversation;
}) {
  const [rivalId, setRival] = useState(prefill?.rivalId ?? '');
  const [outgoingId, setOutgoing] = useState(prefill?.outgoingId ?? '');
  const [incomingId, setIncoming] = useState(prefill?.incomingId ?? '');
  const { team, clubs, history, clock } = context;
  const windowOpen = tradeWindowOpen(context);
  const offer = history.clubTradeOffer;
  const active = offer && !offer.closed && offer.sent.season === clock.season ? offer : undefined;
  const refused = offer?.closed === 'rival-withdrew' && offer.sent.season === clock.season ? offer : undefined;
  const arrived = Boolean(active && replyIsVisible(active, clock));
  const isWaiting = Boolean(active && !arrived);
  const approved = Boolean(active && arrived && active.reply.kind === 'accept');
  const rival = clubs.find(({ id }) => id === rivalId && id !== team.id);
  const terms = { rivalId, incomingId, outgoingId };
  const preview = rival && outgoingId && incomingId ? tradePreview(context, terms) : null;
  const finalCheck = approved && active ? tradePreview(context, active) : null;
  const medicalBlock = active ? tradeMedicalBlock(active, clock) : undefined;
  const eligibleScout = qualifiedTradeReviewer(context.reviewers?.scout);
  const eligibleMedic = qualifiedTradeReviewer(context.reviewers?.medic);
  // Wages read in the same units as the league's contract offers.
  const units = history.clubBudgetVersion === 1 && !isBSBLRules(history.competitionRulesId);
  const money = (value: number) => units ? `${new Intl.NumberFormat('en-GB').format(value)} FU` : formatMoney(value);
  return <section className="panel trade-centre">
    <h3>Trade Centre</h3>
    <p className="muted">{league} · One contracted player each · Through Round {context.throughRound ?? starterTradeRules.throughRound}. No cash, draft picks or cross-league deals.</p>
    {!windowOpen && <p role="status">The trade window is closed or a match is underway.</p>}
    {refused && <article className="panel" aria-label="Refused medical inspection">
      <h4>Medical inspection refused</h4>
      <p>{refused.medical?.by}: {refused.medical?.report}</p>
      <p role="status">The proposed swap is closed. Both rosters are unchanged.</p>
    </article>}
    {active && <article className="panel" aria-label="Current offer">
      <h4>{active.rivalName} · {active.rivalGM}</h4>
      <p>{active.outgoingName} for {active.incomingName}</p>
      {isWaiting ? <p role="status">Awaiting their reply · Next simulated day</p> : <>
        <p role="status">{active.reply.kind === 'accept' ? 'Accepted in principle' : active.reply.kind === 'counter' ? 'Counteroffer' : 'Declined'}: {active.reply.reason}</p>
        {active.reply.kind === 'counter' && <p>They asked for {active.reply.outgoingName} instead.</p>}
        {active.claim && <div>
          <h5>Rival manager’s claim · Unverified</h5>
          <p>{active.rivalGM}: “{active.claim.quote}”</p>
        </div>}
      </>}
      {approved && <div className="assistant-notes" aria-label="Trade due diligence">
        {active.scout ? <div className="assistant-note">
          <strong>Scout report · {active.scout.by}</strong>
          <span>{active.scout.read} Confidence: {active.scout.confidence}.</span>
        </div> : onScout && <div className="assistant-note">
          <strong>Independent scouting</strong>
          <span>{eligibleScout ? `Ask ${context.reviewers?.scout?.name} to review the claim.` : 'A qualified scout is unavailable.'}</span>
          <button type="button" className="secondary-action" disabled={!finalCheck?.ok || !eligibleScout} onClick={() => onScout(active.number)}>Request scout report</button>
        </div>}
        <div className="assistant-note">
          <strong>Medical inspection{active.medical ? ` · ${active.medical.by}` : ''}</strong>
          <span>{active.medical?.report ?? 'No inspection. Confirming means you accept the risk of a player arriving with an unknown availability issue.'}</span>
          {!medicalReviewIsCurrent(active, clock) && onMedical && <>
            <span>{eligibleMedic
              ? `Ask ${context.reviewers?.medic?.name} to review readiness. The rival manager can refuse and walk away.`
              : 'A qualified medical reviewer is unavailable.'}</span>
            <button type="button" className="secondary-action" disabled={!finalCheck?.ok || !eligibleMedic} onClick={() => onMedical(active.number)}>Request medical inspection</button>
          </>}
        </div>
        {medicalBlock && <p className="warning" role="status">{medicalBlock}</p>}
      </div>}
      <div className="action-row">
        {approved && <button className="primary-action" type="button" disabled={!finalCheck?.ok || Boolean(medicalBlock)} onClick={() => onConfirm(active.number)}>Confirm player swap</button>}
        {arrived && active.reply.kind === 'counter' && <button className="secondary-action" type="button" disabled={!windowOpen} onClick={() => {
          if (active.reply.kind !== 'counter') return;
          setRival(active.rivalId); setIncoming(active.incomingId); setOutgoing(active.reply.outgoingId);
        }}>Load counteroffer</button>}
        {!(arrived && active.reply.kind === 'reject') && <button className="secondary-action" type="button" onClick={() => onWithdraw(active.number)}>Withdraw offer</button>}
      </div>
      {finalCheck && !finalCheck.ok && <p className="warning">{finalCheck.reason}</p>}
    </article>}
    <fieldset disabled={!windowOpen || isWaiting || approved} className="trade-form">
      <legend>Propose a player swap</legend>
      <div className="option-row">
        <label>Other club <select value={rivalId} onChange={(event) => { setRival(event.target.value); setIncoming(''); }}>
          <option value="">Choose a club</option>
          {clubs.filter(({ id }) => id !== team.id).map((club) => <option key={club.id} value={club.id}>{club.name}</option>)}
        </select></label>
        <label>Offer player <select value={outgoingId} onChange={(event) => setOutgoing(event.target.value)}>
          <option value="">Choose your player</option>
          {team.roster.map((player) => <option key={player.id} value={player.id} disabled={!!player.nextSeasonContract}>
            {player.name} · {player.position} · {money(getPlayerContract(player, team).annualWage)}
          </option>)}
        </select></label>
        <label>Request player <select value={incomingId} disabled={!rival} onChange={(event) => setIncoming(event.target.value)}>
          <option value="">Choose their player</option>
          {rival && rivalCoreRoster(history, rival).map((player) => <option key={player.id} value={player.id} disabled={!!player.nextSeasonContract}>
            {player.name} · {player.position} · {money(getPlayerContract(player, rival).annualWage)}
          </option>)}
        </select></label>
      </div>
      {preview && <p className="muted">{preview.ok
        ? `Your annual wages: ${money(getTeamAnnualWages(team))} → ${money(preview.homeWages)} (limit ${money(preview.homeLimit)}).`
        : preview.reason}</p>}
      <button className="option-button" type="button" disabled={!preview?.ok} onClick={() => onOffer(terms)}>Send trade offer</button>
    </fieldset>
    {conversation && <details className="panel trade-correspondence" open={!active}>
      <summary>Correspondence for offer {conversation.offerNumber}</summary>
      <TradeConversationView conversation={conversation} showActions={false} />
    </details>}
    {history.completedClubTrades?.length ? <article className="panel" aria-label="Trade history">
      <h4>Completed trades</h4>
      <ul>{history.completedClubTrades.slice(-5).reverse().map((trade, index) => <li key={index}>
        Season {trade.season} · Round {trade.round}: {trade.incomingName} arrived from {trade.rivalName}; {trade.outgoingName} went the other way.
      </li>)}</ul>
    </article> : null}
  </section>;
}
