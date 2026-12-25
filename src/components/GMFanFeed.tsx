import { readGateLedger, isTicketPrice, standardTicketPrice } from '../game/matchdayFinance';
import { transferMoves } from '../game/transferBook';
import { useCurrency } from './useCurrency';
import { useState } from 'react';
import type { Team } from '../types/basketball';
import { SocialHighlights } from './SocialHighlights';
import { consultationPosts, currentFanConsultation, defaultFanProposal, eventOptions, matchFanFeed, parkingOptions, recentFanMoves,
  ticketOptions, type FanPost, type FanProposal } from '../game/fanFeed';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { CareerHistory } from '../types/careerSave';

export function GMFanFeed({ history, games, teamId, teamName, teams, season }: {
  history: CareerHistory; games: readonly SimulatedGameResult[]; teamId: string; teamName?: string; teams?: readonly Team[]; season: number;
}) {
  const [section, setSection] = useState<'Games' | 'Roster' | 'Matchday'>('Games');
  const gamesFeed = matchFanFeed(games, teamId);
  const rosterFeed = recentFanMoves(history, season);
  const transfers = transferMoves(history, season).filter(m => m.season === season && (m.to === teamId || m.from === teamId))
    .slice(-3).reverse();
  const trades = (Array.isArray(history.completedClubTrades) ? history.completedClubTrades : [])
    .filter((trade) => trade?.season === season).slice(-3).reverse();
  const { exact } = useCurrency();
  const plan = currentFanConsultation(history, season);
  const ticket = history.matchdayTicket;
  const confirmed = ticket?.clubId === teamId && ticket.season === season && isTicketPrice(ticket.price)
    && !(readGateLedger(history) ?? []).some(gate => gate.clubId === teamId && gate.season === season && gate.fixtureId === ticket.fixtureId) ? ticket : undefined;
  return <>
    <h3>Fan feed</h3>
    <p className="gm-phone-muted">Supporter opinions · Season {season}</p>
    <div className="gm-text-filters" role="group" aria-label="Fan feed topics">
      {(['Games', 'Roster', 'Matchday'] as const).map((topic) =>
        <button key={topic} type="button" aria-pressed={section === topic} onClick={() => setSection(topic)}>{topic}</button>)}
    </div>
    {section === 'Games' && teams && <SocialHighlights games={games} teamId={teamId} teamName={teamName ?? 'Club'} teams={teams} season={season} source="fan"/>}
    {section === 'Games' ? gamesFeed.length ? gamesFeed.map((row, index) =>
      <FanComment key={index} post={row.post} second={row.statsPost} headline={`${row.result} · ${row.label} · ${row.score}`} />
    ) : <p className="gm-phone-muted">Match comments appear after your club plays.</p> :
      section === 'Roster' ? rosterFeed.length || trades.length || transfers.length ? <>
        {transfers.map(m => {
          const incoming = m.to === teamId;
          const loan = m.kind === 'loan';
          const headline = (loan ? 'Loan' : 'Transfer') + (incoming ? ' in' : ' out') + ' · ' + m.playerName;
          const body = incoming
            ? loan ? 'Only here until the end of the season. Can we get ' + m.playerName + ' straight into the rotation?'
              : 'I’ve been watching ' + m.playerName + ' at ' + m.fromName + '. Looking forward to that first home game.'
            : loan ? 'I hope ' + m.toName + ' give ' + m.playerName + ' a proper run. I want to see what comes back next season.'
              : 'Good luck at ' + m.toName + '. I wonder who gets those minutes now.';
          return <FanComment key={m.playerId} headline={headline} post={{ author: incoming ? 'Lower Bowl Lou' : 'Away By Half Ten', body }}/>;
        })}
        {trades.map((trade, index) => <FanComment key={`trade-${index}`}
          headline={`Trade confirmed · ${trade.incomingName} in · ${trade.outgoingName} out`}
          post={{ author: 'Depth Chart Dan', body: `The deal with ${trade.rivalName} is official. Interested to see how the rotation changes.` }} />)}
        {rosterFeed.map((move, index) =>
          <FanComment key={`move-${index}`} headline={`${move.kind === 'signed' ? 'Signed' : 'Released'} · ${move.name} · ${move.position}`}
            post={{ author: 'Depth Chart Dan', body: move.kind === 'signed' ? 'Interested to see where the new signing fits into the rotation.'
              : 'That opens a roster spot. I’m curious whether we bring someone in or give our bench a chance.' }} />)}
      </> : <p className="gm-phone-muted">No confirmed trades, signings or releases this season.</p> :
      <>{confirmed && <FanComment headline={`Confirmed home ticket price · ${exact(confirmed.price)}`} post={{
        author: 'Two Seats and a Snack',
        body: confirmed.price < standardTicketPrice ? 'That is more affordable than the usual ticket. I might bring the family.'
          : confirmed.price > standardTicketPrice ? 'Tickets are above the usual price. I hope the basketball is worth it.'
          : 'The usual price is fine by me, especially for a close game.'
      }} />}{plan ? <>
        <p className="gm-phone-muted">Proposed: {exact(plan.ticket)} · {parkingOptions[plan.parking]} · {eventOptions[plan.event]}. Not confirmed.</p>
        {consultationPosts(plan, exact).map((post) => <FanComment post={post} key={post.author} />)}
      </> : <p className="gm-phone-muted">Run a fan consultation from Board &amp; Finance to see feedback here.</p>}</>}
  </>;
}

function FanComment({ post, second, headline }: { post: FanPost; second?: FanPost; headline?: string }) {
  return <article className="gm-media-card">
    {headline && <h4>{headline}</h4>}
    <strong>{post.author}</strong>
    <p>{post.body}</p>
    {second && <><strong>{second.author}</strong><p>{second.body}</p></>}
  </article>;
}

export function FanConsultationPanel({ history, season, onSave }: {
  history: CareerHistory; season: number; onSave: (plan: FanProposal) => void;
}) {
  const { exact } = useCurrency();
  const current = currentFanConsultation(history, season);
  const [plan, setPlan] = useState<FanProposal>(current ?? defaultFanProposal);
  const submitted = current && current.ticket === plan.ticket && current.parking === plan.parking && current.event === plan.event;
  return <article className="panel tactics-panel" aria-label="Matchday fan consultation">
    <h3>Matchday fan consultation</h3>
    <p className="muted">Preview fan reactions to a ticket price, parking plan and fan night. This won’t change prices or make a booking.</p>
    <div className="option-row">
      <label>Standard ticket price <select value={plan.ticket} onChange={(e) => setPlan({ ...plan, ticket: Number(e.target.value) as FanProposal['ticket'] })}>
        {ticketOptions.map((price) => <option key={price} value={price}>{exact(price)}</option>)}
      </select></label>
      <label>Arena parking and access <select value={plan.parking} onChange={(e) => setPlan({ ...plan, parking: e.target.value as FanProposal['parking'] })}>
        {Object.entries(parkingOptions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Promotional night <select value={plan.event} onChange={(e) => setPlan({ ...plan, event: e.target.value as FanProposal['event'] })}>
        {Object.entries(eventOptions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
    </div>
    <button className="secondary-action" type="button" onClick={() => onSave(plan)}>Preview fan reaction</button>
    {submitted && <p role="status">Feedback is ready in GM phone → News → Fan feed → Matchday.</p>}
  </article>;
}
