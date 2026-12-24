import { PlayerNameLink } from './WorldPlayerDirectory';
import { useState } from 'react';
import { ArrowRight, Bookmark, BookmarkCheck, ChevronDown, Clock3 } from 'lucide-react';
import type { LeagueKey } from '../data/competitions';
import type { Player } from '../types/basketball';
import { shortlistIds, SHORTLIST_LIMIT } from '../game/recruitment';
import { member, type TransferDesk } from '../game/transferRegistry';
import { gamesLeft, timeLeft } from '../game/transferWindow';
import { TeamLogo } from './TeamLogo';
import { useCurrency } from './useCurrency';

type Props = {
  desk: TransferDesk;
  onShortlist: (player: Player) => void;
  onApproach?: (id: string, name: string, league: LeagueKey) => void;
};

/** The GM's private shortlist and presentation order never influence which clubs bid. */
export function RivalBids({ desk, onShortlist, onApproach }: Props) {
  const [expanded, setExpanded] = useState(false);
  const { exact } = useCurrency();
  const saved = shortlistIds(desk.context.history);
  const rows = desk.races.slice().reverse().flatMap(race => {
    if (race.playerId === desk.offer?.playerId) return [];
    const seller = member(desk, race.sellerId);
    const buyer = member(desk, race.rival.clubId);
    const player = seller?.club.roster.find(p => p.id === race.playerId);
    if (!seller || !buyer || !player) return [];
    return [{ race, seller, buyer, player, listed: saved.includes(player.id) }];
  }).sort((a, b) => Number(!!a.race.announced) - Number(!!b.race.announced) || a.race.expires - b.race.expires);
  if (!rows.length) return null;
  const shown = expanded ? rows : rows.slice(0, onApproach ? 2 : 0);
  return <section className="ts-races" aria-label="Active rival bids">
    <header>
      <h3>Active rival bids <span>{rows.length}</span></h3>
      <p>{onApproach ? 'Clubs can sign these players at expiry.' : 'Shortlist a player now. Finish your current negotiation before bidding.'}</p>
      {(rows.length > 2 || !onApproach) && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Show less' : 'Show all bids'} <ChevronDown size={16} aria-hidden="true" />
      </button>}
    </header>
    {shown.length > 0 && <div className="ts-race-grid">
      {shown.map(({ race, seller, buyer, player, listed }) => {
        const action = race.announced ? 'Approach' : 'Revisit';
        const full = !listed && saved.length >= SHORTLIST_LIMIT;
        return <article key={player.id} aria-label={'Bid for ' + player.name}>
          <div className="ts-race-person">
            <TeamLogo club={seller.club} teamId={seller.club.id} teamName={seller.club.name} size={42} decorative/>
            <div><h4><PlayerNameLink id={player.id} name={player.name}/></h4><small>{player.position} · {seller.club.name} · {seller.league}</small></div>
            <button type="button" aria-label={(listed ? 'Remove rival target ' : 'Shortlist rival target ') + player.name}
              aria-pressed={listed} disabled={full} title={listed ? 'Remove from shortlist' : full ? 'Shortlist full' : 'Shortlist player'}
              onClick={() => onShortlist(player)}>
              {listed ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
            </button>
          </div>
          <p><b>{buyer.club.name}</b> offered <strong>{exact(race.rival.fee)}</strong> and {race.rival.minutes} min/game</p>
          <div className="ts-race-actions">
            <small data-urgent={gamesLeft(desk.context, race.expires) <= 1 || undefined}>
              <Clock3 size={15}/>{timeLeft(desk.context, race.expires)}
            </small>
            {onApproach && <button type="button" aria-label={action + ' ' + player.name}
              onClick={() => onApproach(player.id, player.name, seller.league)}>{action} <ArrowRight size={16} aria-hidden="true" /></button>}
          </div>
        </article>;
      })}
    </div>}
  </section>;
}
