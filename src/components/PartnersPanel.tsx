import { useState } from 'react';
import { sponsorFor, type SponsorId } from '../data/sponsors';
import { clubStrip } from '../game/clubVisuals';
import { activeDeals, askForMore, declineOffer, gamesToNextRound, offerEndSeason, offerTerm, offersFor, renewalOf, requestLine, signOffer, spotNames, sponsorNegotiations,
  type Market, type PartnerBook } from '../game/sponsorDeals';
import { fixtureDate } from '../game/fixtureCalendar';
import type { Arena } from '../game/arenaOperations';
import { spotsFor, type Held, type SponsorSpot } from '../game/kitPlacement';
import type { Team } from '../types/basketball';
import { ClubWordmark } from './ClubWordmark';
import { kitPlaces } from './kitPlaces';
import { CourtFloor } from './CourtFloor';
import { useHeld } from './partnerDeals';
import { ReplayPartnerCard } from './ReplayPartner';
import { UniformImage } from './UniformImage';
import '../styles/partners.css';

const floorSpots: SponsorSpot[] = ['centre', 'corners', 'apron'];

/** The company's logo in the place it asked for, drawn with the club's own kit, floor and colours. */
function PlacePicture({ team, market, spot, sponsor, held }: { team: Team; market: Market; spot: SponsorSpot; sponsor: SponsorId; held: Held }) {
  const { name, artwork } = sponsorFor(team.id, sponsor);
  if (spot === 'front' || spot === 'badge' || spot === 'leg') {
    const { x, y, width, height } = kitPlaces[spot], light = clubStrip(team, 'home').text === '#030405', view = spot === 'badge' ? '0 0 48 49' : '0 0 196 49';
    return <svg className="partner-picture" data-spot={spot} viewBox={spot === 'leg' ? '-20 420 320 206' : spot === 'badge' ? '30 60 220 142' : '-20 130 320 206'} role="img" aria-label={`${name} on ${spotNames[spot]}`}>
      <UniformImage team={team} side="home" view="front" />
      <svg x={x} y={y} width={width} height={height} viewBox={view} overflow="hidden">
        {light && <rect width="196" height="49" rx="4" fill="#121923" opacity=".88" />}
        <image href={artwork} width="196" height="49" />
      </svg>
    </svg>;
  }
  if (floorSpots.includes(spot)) return <svg className="partner-picture" data-spot={spot} viewBox={spot === 'centre' ? '250 105 500 322' : spot === 'corners' ? '400 0 600 387' : '250 -80 500 322'}
    role="img" aria-label={`${name} on ${spotNames[spot]}`}>
    <CourtFloor home={team} competition={market.competition} held={{ ...held, [spot]: sponsor }} />
  </svg>;
  if (spot === 'replays') return <div className="partner-picture" data-spot={spot}><ReplayPartnerCard sponsor={sponsor} /></div>;
  const logo = <img src={artwork} alt="" width="196" height="49" />;
  return <div className="partner-picture partner-hall" data-spot={spot} role="img" aria-label={`${name} on ${spotNames[spot]}`}>
    {spot === 'baskets' ? <i>{logo}</i> : <><i>{logo}</i><i><ClubWordmark team={team} /></i><i>{logo}</i></>}
  </div>;
}

export function PartnersPanel({ team, market, book, balance, locked, money, update }: {
  team: Team; market: Market; book?: PartnerBook; balance: number; locked: boolean; money: (amount: number) => string; update: (change: (arena: Arena) => Arena) => void;
}) {
  const [said, setSaid] = useState('');
  const held = useHeld(team.id), offers = offersFor(book, market), deals = activeDeals(book, market.season);
  const played = market.played >= market.total, wait = gamesToNextRound(market);
  const negotiations=sponsorNegotiations(book,market);
  const nightly = deals.reduce((sum, deal) => sum + deal.perGame, 0);
  const nameOf = (id: SponsorId) => sponsorFor(team.id, id).name;
  const free = spotsFor(market.competition).filter(spot => !deals.some(deal => deal.spot === spot));

  return <section className="partners" aria-label="Sponsors">
    <h3>Offers on the table</h3>
    {offers.length ? <div className="partner-offers">{offers.map(offer => {
      const negotiation=negotiations.find(row=>row.offer.id===offer.id);
      const answer = negotiation?.reply??book?.answers[offer.id], name = nameOf(offer.sponsor);
      return <article key={offer.id} data-spot={offer.spot} aria-label={name}>
        <PlacePicture team={team} market={market} spot={offer.spot} sponsor={offer.sponsor} held={held} />
        <h4>{name}{renewalOf(book,market.season,offer.sponsor,offer.spot) && <small> · Renewal offer</small>}</h4>
        <p>{requestLine(offer)}</p>
        <dl>
          <div><dt>On signing</dt><dd>{money(offer.signing)}</dd></div>
          <div><dt>Each home game</dt><dd>{money(offer.perGame)}</dd></div>
          {offer.winBonus > 0 && <div><dt>Home win bonus</dt><dd>{money(offer.winBonus)}</dd></div>}
          <div><dt>Term</dt><dd>{offerTerm(offer,market)}</dd></div>
          <div><dt>Ends</dt><dd>Season {offerEndSeason(offer,market)}</dd></div>
        </dl>
        {answer && <small>{answer === 'improved' ? 'They raised their offer.' : 'This is their final offer.'}</small>}
        <div className="partner-answers">
          <button type="button" className="venue-buy" disabled={locked} onClick={() => {
            update(arena => signOffer(arena, market, offer.id));
            setSaid(`Signed. ${name} is now on ${spotNames[offer.spot]}. ${money(offer.signing)} went into the arena fund. Committed until the end of season ${offerEndSeason(offer,market)}.`);
          }}>Sign</button>
          <button type="button" disabled={locked || Boolean(answer)} onClick={() => {
            // Work out the answer from the same facts the save will use.
            const proposed=askForMore({ balance, partners: book }, market, offer.id).partners;
            const pending=proposed?.negotiations?.find(row=>row.offer.id===offer.id);
            const now=proposed?.answers[offer.id];
            update(arena => askForMore(arena, market, offer.id));
            setSaid(pending? `Counteroffer sent to ${name}. Reply due ${fixtureDate(pending.dueDay,true)}.`:now === 'improved' ? `${name} raised its offer.` : now === 'walked' ? `${name} walked away.` : `${name} held to its offer.`);
          }}>Ask for more</button>
          <button type="button" disabled={locked} onClick={() => {
            update(arena => declineOffer(arena, market, offer.id));
            setSaid(`You turned down ${name}.`);
          }}>Turn down</button>
        </div>
      </article>;
    })}</div> : <p>{played ? 'Companies will be in touch when the new season starts.' : 'You have answered every company for now.'}</p>}
    <p role="status" className="partner-said">{said}</p>
    {negotiations.length>0&&<section className="partner-negotiations" aria-label="Sponsor correspondence"><h3>Negotiations &amp; replies</h3>
      <ul>{[...negotiations].reverse().map(row=><li key={row.offer.id}>
        <strong>{nameOf(row.offer.sponsor)}</strong> · {spotNames[row.offer.spot]}<br/>
        <small>Sent {fixtureDate(row.sentDay,true)} · Reply due {fixtureDate(row.dueDay,true)}</small>
        <p>{row.closed==='accepted'?'Signed':row.closed==='declined'?'Declined':row.closed==='expired'?'Offer expired; no deal signed':
          row.reply==='walked'?'Sponsor declined your counteroffer and walked away.':
          row.reply==='improved'?'Sponsor improved the offer. Review and sign or decline above.':
          row.reply==='firm'?'Sponsor held to its original terms. Review and sign or decline above.':'Awaiting reply. Advance the game calendar; no agreement yet.'}</p>
        {!row.closed&&(row.reply==='improved'||row.reply==='firm')&&<small>Available through {fixtureDate(row.expiresDay,true)}, unless the regular season ends first.</small>}
      </li>)}</ul></section>}
    <p className="venue-note">{!played && `New companies get in touch after ${wait === 1 ? 'your next game' : `${wait} more games`}. `}You can ask each one for more money once. Replies arrive after two to four game-calendar days; no terms are signed automatically. Shirt and floor placements run for at least one full season. Every agreement is fixed once signed.</p>

    <h3>Your sponsors</h3>
    {deals.length ? <><table><thead><tr><th scope="col">Company</th><th scope="col">Place</th><th scope="col">Each home game</th><th scope="col">From</th><th scope="col">Until</th></tr></thead>
      <tbody>{deals.map(deal => <tr key={deal.id}>
        <th scope="row"><img src={sponsorFor(team.id, deal.sponsor).artwork} alt={nameOf(deal.sponsor)} width="98" height="25" /></th>
        <td>{spotNames[deal.spot][0].toUpperCase() + spotNames[deal.spot].slice(1)}</td>
        <td>{money(deal.perGame)}{deal.winBonus > 0 && ` + ${money(deal.winBonus)} for a win`}</td>
        <td>{deal.agreed?.signedDay !== undefined ? fixtureDate(deal.agreed.signedDay,true) : `Season ${deal.from}`}</td>
        <td>End of season {deal.until}<br/><small>Fixed term</small></td>
      </tr>)}</tbody></table>
      <p>Together they pay {money(nightly)} into the arena fund for each home game. No early replacement; expired places return to market.</p></> : <p>No company has bought a place yet.</p>}
    {!!book?.deals.some(deal=>deal.ended||deal.until<market.season) && <details className="venue-history"><summary>Previous sponsorships</summary>
      <ul>{book.deals.filter(deal=>deal.ended||deal.until<market.season).slice(-8).reverse().map(deal=><li key={deal.id}>{nameOf(deal.sponsor)} · {spotNames[deal.spot]} · {deal.ended ? `Ended in season ${deal.ended.season}` : `Expired at end of season ${deal.until}`}</li>)}</ul>
    </details>}
    <p className="venue-note">{free.length ? `Still to sell: ${free.map(spot => spotNames[spot]).join(', ')}. Local partners fill these for now and pay nothing.` : 'Every place is sold.'}</p>
  </section>;
}
