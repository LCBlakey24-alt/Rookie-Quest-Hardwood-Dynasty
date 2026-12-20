import { ArrowRight, Clock3 } from 'lucide-react';
import type { TradeContext } from '../game/clubTrades';
import type { TransferBook } from '../game/transferBook';
import { gamesLeft, timeLeft } from '../game/transferWindow';
import { transferAgent } from '../game/transferAgents';
import { useCurrency } from './useCurrency';

type Props = { context: TradeContext; book: TransferBook; onReview: (playerId?: string) => void };
const labels = { accepted: 'Terms agreed', declined: 'Declined', counter: 'Counteroffer', outbid: 'Rival bid leads' };

export function TransferDecisions({ context, book, onReview }: Props) {
  const { exact } = useCurrency();
  const { bids, offer } = book;
  const rows = context.team.roster.flatMap(player => {
    const offers = bids.filter(b => b.playerId === player.id);
    if (!offers.length) return [];
    const expires = Math.min(...offers.map(b => b.expires));
    const best = Math.max(...offers.map(b => b.fee));
    const count = offers.length;
    return [{ id: player.id, name: player.name, expires,
      detail: count === 1 ? offers[0].clubName + ' · ' + exact(best) : count + ' offers · Up to ' + exact(best),
      action: 'Compare offers' }];
  });
  if (offer) rows.push({ id: '', name: offer.playerName ?? 'Current negotiation', expires: offer.expires,
    detail: transferAgent({ id: offer.playerId }).name + ' · ' + labels[offer.status], action: 'Review negotiation' });
  if (!rows.length) return null;
  return <article className="panel market-decisions" aria-label="Transfer decisions">
    <h3>Transfer decisions</h3>
    {rows.sort((a,b) => a.expires - b.expires).map(row =>
      <button key={row.id || 'approach'} type="button" onClick={() => onReview(row.id || undefined)}>
        <span><strong>{row.name}</strong><small>{row.detail}</small></span>
        <span data-urgent={gamesLeft(context, row.expires) <= 1 || undefined}><Clock3 size={15}/>{timeLeft(context, row.expires)}</span>
        <span>{row.action}<ArrowRight size={16}/></span>
      </button>)}
  </article>;
}
