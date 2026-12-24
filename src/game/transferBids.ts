import { competitions, leagueKeys, type LeagueKey } from '../data/competitions';
import type { Player } from '../types/basketball';
import { seededDrawKey } from './competitionRules';
import { getPlayerContract, MIN_ROSTER_SIZE } from './contracts';
import { transferInterest, transferPreference, type TransferKind } from './transferAgents';
import { buyerBlock, core, healthBlocked, registrationBlock, type TransferBook, type TransferDesk } from './transferRegistry';
import { transferDeadline } from './transferWindow';
import type { TransferClub } from './transferWorld';

// Scouts see more of their own competition, the other tier in the Iberian
// pyramid, then their region. Use current divisions, including promotions.
function familiarity(from: LeagueKey, to: LeagueKey) {
  if (from === to) return 8;
  if ((from === 'IBL' && to === 'IB2') || (from === 'IB2' && to === 'IBL')) return 5;
  return competitions[from].zone === competitions[to].zone ? 2 : 0;
}

// Gumbel top-k samples distinct approaches without excluding distant clubs.
// Every 3.5 points multiplies the relative odds by e. Keep the 32-bit draw
// strictly inside (0, 1) so even the extreme seeds produce finite scores.
function scoutingDraw(key: number) {
  const u = (key + 1) / (2 ** 32 + 1);
  return -3.5 * Math.log(-Math.log(u));
}

type Enquiry = { wantsOut?: boolean; unsolicited?: boolean };
export function bidders(d: TransferDesk, p: Player, seller: TransferClub, kind: TransferKind,
  { wantsOut = false, unsolicited = false }: Enquiry = {}) {
  const wage = getPlayerContract(p, seller.club).annualWage;
  const seed = d.context.history.talentSeed ?? 0;
  return d.world.flatMap(dest => {
    if (dest.club.id === d.clubId || dest.club.id === seller.club.id) return [];
    const interest = transferInterest(p, seller.club, dest.club, kind, wantsOut,{from:seller.league,to:dest.league});
    if (!interest || buyerBlock(d, dest, p, wage, kind, interest)) return [];
    const draw = seededDrawKey(seed, [d.season, d.context.clock.clubGamesPlayed, dest.club.id, p.id, kind].join(':'));
    // When no offers were invited, weight the likelihood of first contact by
    // both the scout's reach and the player's appetite for the proposed role.
    // Eligibility, the actual terms and open bidding stay independent of this.
    const variation = unsolicited
      ? familiarity(seller.league, dest.league) + transferPreference(p, dest.club, kind, interest.minutes,dest.league) + scoutingDraw(draw)
      : draw % 80 / 10;
    return [{ ...interest, score: interest.score + variation, clubId: dest.club.id, clubName: dest.club.name,leagueAware:true as const }];
  }).sort((a, b) => b.score - a.score || a.clubId.localeCompare(b.clubId));
}

// Three groups in a normal window. Use games played so byes cannot
// suppress a round. A window may end before the last group.
const bidInterval = (rules?: string) => Math.max(4, Math.floor(transferDeadline(rules) / 4));
export function marketBidDue({ history, clock }: TransferDesk['context']) {
  const step = bidInterval(history.competitionRulesId);
  return clock.clubGamesPlayed > 0 && clock.clubGamesPlayed % step === 0 && clock.clubGamesPlayed <= step * 3;
}

// Distribute every competition across three dates. Shift the starting point
// each season and draw from stable IDs, independent of presentation, private
// shortlists and the random stream used by matches.
export function openMarketBids(d: TransferDesk): TransferBook['races'] {
  if (!d.open || !marketBidDue(d.context)) return [];
  const { history, clock } = d.context;
  const seed = history.talentSeed ?? 0;
  const stage = d.season + ':' + clock.clubGamesPlayed;
  const phase = clock.clubGamesPlayed / bidInterval(history.competitionRulesId);
  const start = seededDrawKey(seed, 'league-market') + (d.season - 1) * 3 + 1;
  const rank = (id: string) => seededDrawKey(seed, id + ':bid:' + stage);
  const occupied = new Set([...d.races.map(r => r.playerId), d.offer?.playerId,
    ...d.moves.filter(m => m.season === d.season).map(m => m.playerId)]);
  const swap = history.clubTradeOffer;
  if (swap && !swap.closed && swap.sent.season === d.season) occupied.add(swap.incomingId);
  // A club can only make one of these bids at a time. Don't let a second
  // signing spend the same allocation or change its first player's role.
  const committed = new Set([d.clubId, ...d.races.flatMap(r => [r.rival.clubId, r.sellerId])]);
  const leagues = new Map(d.world.map(entry => [entry.club.id, entry.league]));
  const bids: TransferBook['races'] = [];
  function approach(seller: TransferClub) {
    const roster = core(d, seller);
    if (roster.filter(p => !p.loan).length <= MIN_ROSTER_SIZE) return;
    // An overloaded position or expiring deal is more likely to open up.
    const merit = (p: Player) => roster.filter(row => row.position === p.position).length * 4
      + (getPlayerContract(p, seller.club).yearsRemaining === 1 ? 4 : 0) + (rank(p.id) % 11);
    const available = roster.filter(p => !p.loan && !p.nextSeasonContract && !occupied.has(p.id)
      && !healthBlocked(d, seller, p)).sort((a, b) => merit(b) - merit(a) || a.id.localeCompare(b.id));
    for (const player of available) {
      const interested = bidders(d, player, seller, 'permanent').filter(b => !committed.has(b.clubId));
      // Prefer a domestic move when a home bidder is close on sporting fit.
      const leader = interested.find(b => leagues.get(b.clubId) === seller.league && b.score >= interested[0].score - 4)
        ?? interested[0];
      if (!leader) continue;
      const buyer = d.world.find(row => row.club.id === leader.clubId)!;
      if (registrationBlock(d, seller, buyer, player, 'permanent', leader)) continue;
      const { clubId, clubName, fee, minutes } = leader;
      committed.add(seller.club.id);
      committed.add(clubId);
      occupied.add(player.id);
      bids.push({ playerId: player.id, sellerId: seller.club.id, rival: { clubId, clubName, fee, minutes,leagueAware:true },
        expires: clock.clubGamesPlayed + 3, announced: true });
      return true;
    }
  }
  for (let slot = phase - 1; slot < leagueKeys.length; slot += 3) {
    const league = leagueKeys[(start + slot) % leagueKeys.length];
    const sellers = d.world.filter(row => row.league === league && !committed.has(row.club.id)
      && row.club.roster.length > MIN_ROSTER_SIZE)
      .sort((a, b) => rank(a.club.id) - rank(b.club.id) || a.club.id.localeCompare(b.club.id));
    sellers.some(approach);
  }
  return bids;
}
