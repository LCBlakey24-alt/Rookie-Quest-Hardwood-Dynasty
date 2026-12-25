import { ArrowRight, Clock3 } from 'lucide-react';
import { useState } from 'react';
import { pageWindow } from '../singleScreen';
import type { TradeContext } from '../game/clubTrades';
import type { TransferBook } from '../game/transferBook';
import { gamesLeft, timeLeft } from '../game/transferWindow';
import { transferAgent } from '../game/transferAgents';
import { useCurrency } from './useCurrency';

type Props = { context: TradeContext; book: TransferBook; onReview: (playerId?: string) => void; pageCapacity?:number };
const labels = { accepted: 'Terms agreed', declined: 'Declined', counter: 'Counteroffer', outbid: 'Rival bid leads' };

export function TransferDecisions({ context, book, onReview, pageCapacity=0 }: Props) {
  const { exact } = useCurrency();
  const [requestedPage,setRequestedPage]=useState(0);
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
  if (!rows.length && !pageCapacity) return null;
  const ordered=rows.sort((a,b)=>a.expires-b.expires);
  const page=pageWindow(ordered.length,requestedPage,pageCapacity || Math.max(1,ordered.length));
  const shown=ordered.slice(page.start,page.end);
  return <article className="panel market-decisions" aria-label="Transfer decisions">
    <h3>Transfer decisions</h3>
    {!rows.length&&<p>No outstanding transfer decisions.</p>}
    {shown.map(row =>
      <button key={row.id || 'approach'} type="button" onClick={() => onReview(row.id || undefined)}>
        <span><strong>{row.name}</strong><small>{row.detail}</small></span>
        <span data-urgent={gamesLeft(context, row.expires) <= 1 || undefined}><Clock3 size={15}/>{timeLeft(context, row.expires)}</span>
        <span>{row.action}<ArrowRight size={16}/></span>
      </button>)}
    {!!pageCapacity&&rows.length>0&&<nav className="viewport-pages" aria-label="Transfer decision pages">
      <button type="button" className="option-button" disabled={page.page===0} onClick={()=>setRequestedPage(page.page-1)}>Previous decisions</button>
      <span role="status">{page.start+1}–{page.end} of {rows.length} decisions</span>
      <button type="button" className="option-button" disabled={page.page+1>=page.count} onClick={()=>setRequestedPage(page.page+1)}>Next decisions</button>
    </nav>}
  </article>;
}
