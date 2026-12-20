import { leagueKeys } from '../data/competitions';
import type { Player } from '../types/basketball';
import { seededDrawKey } from './competitionRules';
import { getPlayerContract, MIN_ROSTER_SIZE } from './contracts';
import { transferInterest, type TransferKind } from './transferAgents';
import { buyerBlock, core, healthBlocked, registrationBlock, type TransferBook, type TransferDesk } from './transferRegistry';
import { transferDeadline } from './transferWindow';
import type { TransferClub } from './transferWorld';

export function bidders(d: TransferDesk, p: Player, seller: TransferClub, kind: TransferKind, wantsOut = false) {
  const wage = getPlayerContract(p, seller.club).annualWage;
  const seed = d.context.history.talentSeed ?? 0;
  return d.world.flatMap(dest => {
    if (dest.club.id === d.clubId || dest.club.id === seller.club.id) return [];
    const interest = transferInterest(p, seller.club, dest.club, kind, wantsOut);
    if (!interest || buyerBlock(d, dest, p, wage, kind, interest)) return [];
    const variation = seededDrawKey(seed, [d.season, d.context.clock.clubGamesPlayed, dest.club.id, p.id, kind].join(':')) % 80 / 10;
    return [{ ...interest, score: interest.score + variation, clubId: dest.club.id, clubName: dest.club.name }];
  }).sort((a, b) => b.score - a.score || a.clubId.localeCompare(b.clubId));
}

// Three opportunities in a normal window. Pace them by the managed club's
// games so byes cannot suppress a round. A window may end before the last one.
const bidInterval = (rules?: string) => Math.max(4, Math.floor(transferDeadline(rules) / 4));
export function marketBidDue({ history, clock }: TransferDesk['context']) {
  const step = bidInterval(history.competitionRulesId);
  return clock.clubGamesPlayed > 0 && clock.clubGamesPlayed % step === 0 && clock.clubGamesPlayed <= step * 3;
}

// Rival clubs can initiate a deal without the manager making an approach.
// Move between source leagues over time. Use IDs for the draw, never a private
// shortlist, the displayed club names or the managed match random stream.
export function openMarketBid(d: TransferDesk): TransferBook['races'][number] | undefined {
  const { history, clock } = d.context;
  const seed = history.talentSeed ?? 0;
  const stage = d.season + ':' + clock.clubGamesPlayed;
  const step = bidInterval(history.competitionRulesId);
  const index = (seededDrawKey(seed, 'league-market') + (d.season - 1) * 3 + clock.clubGamesPlayed / step) % leagueKeys.length;
  const rank = (id: string) => seededDrawKey(seed, id + ':bid:' + stage);
  const occupied = new Set([...d.races.map(r => r.playerId), d.offer?.playerId,
    ...d.moves.filter(m => m.season === d.season).map(m => m.playerId)]);
  const swap = history.clubTradeOffer;
  if (swap && !swap.closed && swap.sent.season === d.season) occupied.add(swap.incomingId);
  const distance = (league: typeof leagueKeys[number]) => (leagueKeys.indexOf(league) - index + leagueKeys.length) % leagueKeys.length;
  const sellers = d.world.filter(row => row.club.id !== d.clubId && row.club.roster.length > MIN_ROSTER_SIZE)
    .sort((a, b) => distance(a.league) - distance(b.league) || rank(a.club.id) - rank(b.club.id) || a.club.id.localeCompare(b.club.id));

  for (const seller of sellers) {
    const roster = core(d, seller);
    if (roster.filter(p => !p.loan).length <= MIN_ROSTER_SIZE) continue;
    // An overloaded position or expiring deal is more likely to open up.
    const merit = (p: Player) => roster.filter(row => row.position === p.position).length * 4
      + (getPlayerContract(p, seller.club).yearsRemaining === 1 ? 4 : 0) + (rank(p.id) % 11);
    const available = roster.filter(p => !p.loan && !p.nextSeasonContract && !occupied.has(p.id)
      && !healthBlocked(d, seller, p)).sort((a, b) => merit(b) - merit(a) || a.id.localeCompare(b.id));
    for (const player of available) {
      const leader = bidders(d, player, seller, 'permanent')[0];
      if (!leader) continue;
      const buyer = d.world.find(row => row.club.id === leader.clubId)!;
      if (registrationBlock(d, seller, buyer, player, 'permanent', leader)) continue;
      const { clubId, clubName, fee, minutes } = leader;
      return { playerId: player.id, sellerId: seller.club.id, rival: { clubId, clubName, fee, minutes },
        expires: clock.clubGamesPlayed + 3, announced: true };
    }
  }
}
