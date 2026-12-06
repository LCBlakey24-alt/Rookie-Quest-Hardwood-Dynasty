import { useState } from 'react';
import { formatMoney, getPlayerContract, getTeamAnnualWages } from '../game/contracts';
import { replyIsVisible, starterTradeRules, tradePreview, tradeWindowOpen, type TradeContext, type TradeTerms } from '../game/clubTrades';
import { rivalCoreRoster } from '../game/rivalRollover';

export function TradeCentre({ context, onOffer, onConfirm, onWithdraw }: {
  context: TradeContext; onOffer: (terms: TradeTerms) => void; onConfirm: () => void; onWithdraw: () => void;
}) {
  const [rivalId, setRival] = useState('');
  const [outgoingId, setOutgoing] = useState('');
  const [incomingId, setIncoming] = useState('');
  const { team, clubs, history, clock } = context;
  const windowOpen = tradeWindowOpen(context);
  const offer = history.clubTradeOffer;
  const active = offer && !offer.closed && offer.sent.season === clock.season ? offer : undefined;
  const arrived = Boolean(active && replyIsVisible(active, clock));
  const isWaiting = Boolean(active && !arrived);
  const approved = Boolean(active && arrived && active.reply.kind === 'accept');
  const rival = clubs.find(({ id }) => id === rivalId && id !== team.id);
  const terms = { rivalId, incomingId, outgoingId };
  const preview = rival && outgoingId && incomingId ? tradePreview(context, terms) : null;
  const finalCheck = approved && active ? tradePreview(context, active) : null;
  return <section className="panel trade-centre">
    <h3>Trade Centre</h3>
    <p className="muted">BSBL · One contracted player each · Through Round {starterTradeRules.throughRound}. No cash, draft picks or cross-league deals.</p>
    {!windowOpen && <p role="status">The trade window is closed or a match is underway.</p>}
    {active && <article className="panel" aria-label="Current offer">
      <h4>{active.rivalName} · {active.rivalGM}</h4>
      <p>{active.outgoingName} for {active.incomingName}</p>
      {isWaiting ? <p role="status">Awaiting their reply · Next simulated day</p> : <>
        <p role="status">{active.reply.kind === 'accept' ? 'Accepted in principle' : active.reply.kind === 'counter' ? 'Counteroffer' : 'Declined'}: {active.reply.reason}</p>
        {active.reply.kind === 'counter' && <p>They asked for {active.reply.outgoingName} instead.</p>}
      </>}
      <div className="action-row">
        {approved && <button className="primary-action" type="button" disabled={!finalCheck?.ok} onClick={onConfirm}>Confirm player swap</button>}
        {arrived && active.reply.kind === 'counter' && <button className="secondary-action" type="button" disabled={!windowOpen} onClick={() => {
          if (active.reply.kind !== 'counter') return;
          setRival(active.rivalId); setIncoming(active.incomingId); setOutgoing(active.reply.outgoingId);
        }}>Load counteroffer</button>}
        <button className="secondary-action" type="button" onClick={onWithdraw}>Withdraw offer</button>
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
            {player.name} · {player.position} · {formatMoney(getPlayerContract(player, team).annualWage)}
          </option>)}
        </select></label>
        <label>Request player <select value={incomingId} disabled={!rival} onChange={(event) => setIncoming(event.target.value)}>
          <option value="">Choose their player</option>
          {rival && rivalCoreRoster(history, rival).map((player) => <option key={player.id} value={player.id} disabled={!!player.nextSeasonContract}>
            {player.name} · {player.position} · {formatMoney(getPlayerContract(player, rival).annualWage)}
          </option>)}
        </select></label>
      </div>
      {preview && <p className="muted">{preview.ok
        ? `Your annual wages: ${formatMoney(getTeamAnnualWages(team))} → ${formatMoney(preview.homeWages)} (limit ${formatMoney(preview.homeLimit)}).`
        : preview.reason}</p>}
      <button className="option-button" type="button" disabled={!preview?.ok} onClick={() => onOffer(terms)}>Send trade offer</button>
    </fieldset>
    {history.completedClubTrades?.length ? <article className="panel" aria-label="Trade history">
      <h4>Completed trades</h4>
      <ul>{history.completedClubTrades.slice(-5).reverse().map((trade, index) => <li key={index}>
        Season {trade.season} · Round {trade.round}: {trade.incomingName} arrived from {trade.rivalName}; {trade.outgoingName} went the other way.
      </li>)}</ul>
    </article> : null}
  </section>;
}
