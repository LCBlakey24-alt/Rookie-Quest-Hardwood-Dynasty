import type { Player, Team } from '../types/basketball';
import { fixturesForLeague, leagueKeys } from '../data/competitions';
import type { CareerHistory } from '../types/careerSave';
import type { TradeContext } from './clubTrades';
import { afterTransfer, tradeWindowOpen } from './transferWindow';
import { getPlayerContract, getTeamAnnualWages, MIN_ROSTER_SIZE } from './contracts';
import { getSigningWageLimit, MAX_RECOMMENDED_ROSTER_SIZE } from './freeAgents';
import { availableMarket, baseReplacementWageLimit, replacementWageLimit } from './freeAgentMarket';
import { playerRetiresThisOffseason } from './careerPipeline';
import { pruneRoom } from './dressingRoom';
import { returningTeam } from './loanReturns';
import { rivalCoreRoster, rivalWageBudget } from './rivalRollover';
import { transferWorld, type TransferClub } from './transferWorld';
import { transferInterest, transferResponse, type TransferKind } from './transferAgents';
import { applyArgentineRegistration, argentineTransferApproval } from './argentineRegistration';
import { squadForRound, swappedThisSeason, transferBook, transferFinances, validTerms, type Terms, type TransferBook, type TransferMove } from './transferBook';

export { transferBook, validTerms, type Approach, type Bid, type ClubBid, type Terms, type TransferBook, type TransferMove } from './transferBook';

export type TransferDesk = TransferBook & {
  context: TradeContext; world: TransferClub[]; open: boolean; fund: number; wageRoom: number;
};

export function feeFund(book: TransferBook, team: Team) {
  return transferFinances(book, team).balance;
}

export function transferDesk(context: TradeContext): TransferDesk {
  const { team, history, clock, clubs } = context;
  const book = transferBook(context);
  const limit = getSigningWageLimit(team, replacementWageLimit(history, team));
  return { ...book, context, open: tradeWindowOpen(context), fund: feeFund(book, team),
    wageRoom: limit - getTeamAnnualWages(team), world: transferWorld(team, history, clock.season, clubs) };
}

export const member = (d: TransferDesk, id: string) => d.world.find(e => e.club.id === id);

// Early saves have no league stamps. Never guess an old Iberian tier from a
// club's current position in the pyramid.
export function dealLeague(d: TransferDesk, move: TransferMove, side: 'from' | 'to') {
  const recorded = side === 'from' ? move.fromLeague : move.toLeague;
  if (recorded && leagueKeys.includes(recorded)) return recorded;
  const current = member(d, move[side])?.league;
  if (move.season !== d.season && (current === 'IBL' || current === 'IB2')) return;
  return current;
}

export const core = (d: TransferDesk, entry: TransferClub) => entry.club.id === d.clubId
  ? entry.club.roster : rivalCoreRoster(d.context.history, entry.base);

function departureBlock(d: TransferDesk, entry: TransferClub, p: Player, kind: TransferKind) {
  const club = entry.club;
  if (!d.open) return 'The window is closed or there’s a game in progress.';
  const roster = core(d, entry);
  if (!roster.some(row => row.id === p.id)) return 'This player is outside the club’s transferable squad.';
  if (p.loan) return 'Already on loan until the end of the season.';
  if (p.nextSeasonContract) return 'Next season’s contract has already been signed.';
  const contract = getPlayerContract(p, club);
  if (!(contract.annualWage > 0 && contract.yearsRemaining > 0)) return 'A paid contract is required.';
  if (kind === 'loan' && (contract.yearsRemaining < 2 || playerRetiresThisOffseason(p)))
    return 'The contract must run beyond this season for a loan.';
  if (roster.filter(row => !row.loan).length <= MIN_ROSTER_SIZE) return 'The parent club needs at least eight players under its own contracts.';
  if (d.moves.some(m => m.season === d.season && m.playerId === p.id)
    || swappedThisSeason(d.context.history, d.season, p.id)) return 'Already transferred this season.';
  if (club.id !== d.clubId && d.context.round! > 1
    && squadForRound(club, d.context.history, d.season, d.context.round! - 1).roster.length <= 5)
    return 'The club must keep five players for its previous round.';
  if (club.id === d.clubId && (p.injury || club.roster.filter(row => !row.injury).length <= 5))
    return p.injury ? 'Wait for medical clearance before offering this player.' : 'Keep five fit players available.';
}

export function saleBlock(d: TransferDesk, p: Player, kind: TransferKind) {
  const home = member(d, d.clubId);
  return home ? departureBlock(d, home, p, kind) : 'This club is not registered.';
}

export function targetBlock(d: TransferDesk, clubId: string, p: Player, kind: TransferKind) {
  const seller = member(d, clubId);
  if (!seller || clubId === d.clubId) return 'Choose a player at another club.';
  const blocked = departureBlock(d, seller, p, kind);
  if (blocked) return blocked;
  if (kind === 'loan' && d.races.some(r => r.playerId === p.id))
    return 'A rival has offered a permanent deal. Switch to Permanent to compete.';
  if (p.age < 19 && member(d, d.clubId)?.league === 'NABL') return 'NABL players must be at least 19.';
  if (d.context.team.roster.length >= MAX_RECOMMENDED_ROSTER_SIZE) return 'Your roster is full.';
}

// One gate for the managed club, all competing bidders and final settlement.
export function buyerBlock(d: TransferDesk, buyer: TransferClub, p: Player, wage: number, kind: TransferKind, t: Terms) {
  const { club } = buyer;
  const { team, history } = d.context;
  const managed = club.id === d.clubId;
  if (!validTerms(t) || (kind !== 'loan' && kind !== 'permanent')) return 'Check the fee and playing time.';
  if (p.age < 19 && buyer.league === 'NABL') return 'NABL players must be at least 19.';
  if (club.roster.length >= MAX_RECOMMENDED_ROSTER_SIZE) return 'The receiving roster is full.';
  if (club.roster.some(row => row.id === p.id)) return 'This player is already registered.';
  if (feeFund(d, club) < t.fee) return 'The fee exceeds the available transfer fund.';
  const ceiling = managed ? getSigningWageLimit(team, replacementWageLimit(history, team)) : rivalWageBudget(buyer.base, history);
  if (getTeamAnnualWages(club) + wage > ceiling) return 'The salary exceeds the receiving club’s wage limit.';
  const after = returningTeam(club, history, team);
  if (kind === 'permanent' && (after.roster.length >= MAX_RECOMMENDED_ROSTER_SIZE || getTeamAnnualWages(after) + wage > ceiling))
    return 'Reserve a place and wages for returning loans.';
  const fits = (roster: Player[]) => roster.reduce((n, row) => n + (row.contract?.promisedMinutes ?? 0), t.minutes)
    <= (buyer.league === 'NABL' ? 240 : 200);
  if (!fits(club.roster) || (kind === 'permanent' && !fits(after.roster))) return 'Too many minutes have already been promised.';
}

export function registrationBlock(d: TransferDesk, seller: TransferClub, buyer: TransferClub, p: Player, kind: TransferKind, t: Terms) {
  if (buyer.club.id === seller.club.id || (kind === 'loan' && buyer.club.id !== d.clubId && seller.club.id !== d.clubId))
    return 'The proposed registration is not available.';
  const departure = departureBlock(d, seller, p, kind);
  if (departure) return departure;
  if (d.world.filter(e => e.club.roster.some(row => row.id === p.id)).length !== 1
    || seller.club.roster.filter(row => row.id === p.id).length !== 1) return 'Player registrations do not match.';
  // Draft-only opt-in: legacy careers have no verified season policy and keep
  // their existing engine semantics. Never activate this from an estimated date.
  const adc=d.context.history.argentineRegistration?.[d.season];
  if(buyer.league==='APL'&&adc){
    const verdict=argentineTransferApproval(adc,d.context.clock,{playerId:p.id,clubId:buyer.club.id,sourceClubId:seller.club.id,sourceLeague:seller.league,kind});
    if('reason' in verdict)return verdict.reason;
    if(buyer.club.roster.some(row=>row.id===verdict.proof.replacedPlayerId))return 'The outgoing Argentine registration is still active.';
  }
  return buyerBlock(d, buyer, p, getPlayerContract(p, seller.club).annualWage, kind, t);
}

export function healthBlocked(d: TransferDesk, seller: TransferClub, p: Player) {
  const check = d.context.currentInjury?.(seller.club.id, p.id);
  return Boolean(check === undefined ? p.injury : check);
}

// Public eligibility only. Never signal a rival's private medical result by
// removing their bid early. The registration itself still requires clearance.
export function rivalTerms(d: TransferDesk, race: TransferBook['races'][number]) {
  const seller = member(d, race.sellerId);
  const buyer = member(d, race.rival.clubId);
  const player = seller?.club.roster.find(row => row.id === race.playerId);
  if (!buyer || !seller || !player || buyer.club.id === d.clubId || seller.club.id === d.clubId) return;
  const bid = transferInterest(player, seller.club, buyer.club, 'permanent',false,race.rival.leagueAware?{from:seller.league,to:buyer.league}:undefined);
  if (bid && bid.fee === race.rival.fee && bid.minutes === race.rival.minutes) return { seller, buyer, player };
}

type Registration = Pick<TradeContext, 'team' | 'history'>;

/** A club may fill its last place, change position needs or spend the same
 * money elsewhere. Don't make the manager outbid a club that has dropped out.
 * Keep the original deadline, medical requirement and uncommitted balance. */
export function reconcileRivalBids(context: TradeContext, result: Registration): Registration {
  const book = result.history.transferMarket;
  if (!book?.races.length) return result;
  const d = transferDesk({ ...context, ...result });
  const races = book.races.filter(race => {
    const terms = rivalTerms(d, race);
    return terms && !registrationBlock(d, terms.seller, terms.buyer, terms.player, 'permanent', race.rival);
  });
  if (races.length === book.races.length) return result;
  let { offer, serial } = book;
  if (offer?.rival && !races.some(r => r.playerId === offer?.playerId)) {
    const seller = member(d, offer.clubId);
    const player = seller?.club.roster.find(row => row.id === offer?.playerId);
    const reply = seller && player && transferResponse(player, seller.club, result.team, offer.kind, offer.fee, offer.minutes,false,offer.leagueAware?{from:seller.league,to:member(d,d.clubId)!.league}:undefined);
    const reason = offer.rival.clubName + ' withdrew. ' + (reply?.reason ?? 'The registration has changed.');
    offer = { ...offer, rival: undefined, id: ++serial, sentGame: context.clock.clubGamesPlayed,
      status: reply?.status ?? 'declined', reason,
      counter: reply?.status === 'counter' ? { fee: reply.fee, minutes: reply.minutes } : undefined };
  }
  return { ...result, history: { ...result.history, transferMarket: { ...book, races, offer, serial } } };
}

/** All three directions share a single atomic move. Retain the original permanent
 * ID and wage. Active free-agent and draft deals are separate from the core. */
export function registerMove(d: TransferDesk, book: TransferBook, seller: TransferClub, buyer: TransferClub,
  p: Player, kind: TransferKind, t: Terms, eligibleRound = d.context.round) {
  if (registrationBlock(d, seller, buyer, p, kind, t) || healthBlocked(d, seller, p)) return null;
  const { team, history, clock } = d.context;
  const from = seller.club, to = buyer.club;
  let argentineRegistration=history.argentineRegistration;
  const adc=argentineRegistration?.[d.season];
  if(buyer.league==='APL'&&adc){
    const verdict=argentineTransferApproval(adc,clock,{playerId:p.id,clubId:to.id,sourceClubId:from.id,sourceLeague:seller.league,kind});
    if('reason' in verdict)return null;
    const applied=applyArgentineRegistration(adc,verdict.proof,verdict.today);
    if(!applied.decision.ok)return null;
    argentineRegistration={...argentineRegistration,[d.season]:applied.season};
  }
  const contract = getPlayerContract(p, from);
  const borrowed = kind === 'loan';
  const arrival: Player = { ...p, injury: null, plannedMinutes: t.minutes,
    role: t.minutes >= 24 ? 'Starter' : t.minutes >= 13 ? 'Rotation' : 'Depth',
    contract: { ...contract, promisedMinutes: t.minutes },
    ...(borrowed && { loan: { parentId: from.id, parentName: from.name, borrowerId: to.id, borrowerName: to.name,
      parentMinutes: contract.promisedMinutes, parentRole: p.role, season: d.season } }) };
  const departing = core(d, seller).filter(row => row.id !== p.id);
  const incoming = [...core(d, buyer), arrival];
  const rivalRosters = { ...history.rivalRosters };
  if (from.id !== team.id) rivalRosters[from.id] = departing;
  if (to.id !== team.id) rivalRosters[to.id] = incoming;
  const managed = from.id === team.id ? { ...team, roster: departing,
    ...(borrowed && { loanedOut: [...(team.loanedOut ?? []), { ...p, contract }] }) }
    : to.id === team.id ? { ...team, roster: incoming } : team;
  // Anchor the external training programme to the parent's season when the loan
  // is signed. The two schedules can be very different lengths (e.g. 22 vs 82).
  const outside = borrowed && from.id === team.id && seller.league !== buyer.league;
  const homeIds = outside ? d.world.filter(c => c.league === seller.league).map(c => c.club.id) : [];
  const move: TransferMove = { season: d.season, game: clock.clubGamesPlayed, kind, eligibleRound,
    ...(outside && { trainingCalendar: fixturesForLeague(seller.league, d.season, undefined, homeIds)
      .filter(f => f.homeTeamId === from.id || f.awayTeamId === from.id).length }),
    playerId: p.id, playerName: p.name, from: from.id, to: to.id, fromName: from.name, toName: to.name,
    fromLeague: seller.league, toLeague: buyer.league,
    fee: t.fee, minutes: t.minutes, annualWage: contract.annualWage };
  const transferMarket = { ...book, moves: [...book.moves, move],
    tradeBlock: book.tradeBlock?.filter(id => id !== p.id),
    bids: book.bids.filter(b => b.playerId !== p.id), races: book.races.filter(r => r.playerId !== p.id),
    offer: book.offer?.playerId === p.id ? undefined : book.offer };
  return reconcileRivalBids(d.context, { team: managed, history: { ...pruneRoom(history, managed), rivalRosters,
    clubTradeOffer: afterTransfer(d.context, p.id),
    freeAgentMarket: availableMarket(history, team).filter(entry => entry.player.id !== p.id),
    replacementWageLimit: baseReplacementWageLimit(history, team), transferMarket,
    ...(argentineRegistration?{argentineRegistration}:{}) } });
}
