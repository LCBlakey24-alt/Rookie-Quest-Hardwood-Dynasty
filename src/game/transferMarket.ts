import { rivalryTradeObjection } from './worldSocial';
import type { Player } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import type { GMMessage } from './gmCommunications';
import { rivalManager, tradeWindowOpen, type TradeContext } from './clubTrades';
import { seededDrawKey } from './competitionRules';
import { gamesLeft } from './transferWindow';
import { bidders, openMarketBids, marketBidDue } from './transferBids';
import { transferRequested } from './dressingRoom';
import { transferAgent, transferInterest, transferPitch, transferPreference, transferResponse, type TransferKind } from './transferAgents';
import { healthBlocked, member, registerMove, registrationBlock, rivalTerms, saleBlock, transferBook,
  transferDesk, validTerms, type Approach, type Bid, type ClubBid, type Terms, type TransferBook, type TransferDesk } from './transferRegistry';
export { saleBlock, targetBlock, transferDesk, transferBook, type TransferDesk, type ClubBid, type Approach } from './transferRegistry';

export type TransferAction = { serial: number } & (
  | { type: 'invite'; playerId: string; kind: TransferKind }
  | { type: 'trade-block'; playerId: string; listed: boolean }
  | { type: 'accept' | 'reject'; id: number }
  | { type: 'negotiate'; id: number; terms?: Terms }
  | ({ type: 'offer'; clubId: string; playerId: string; kind: TransferKind } & Terms)
  | { type: 'sign' | 'medical' | 'withdraw' | 'concede'; id: number }
);
type Result = Pick<TradeContext, 'team' | 'history'>;
const save = (ctx: TradeContext, book: TransferBook): Result =>
  ({ team: ctx.team, history: { ...ctx.history, transferMarket: book } });

function requested(d: TransferDesk, player: Player) {
  return transferRequested(d.context.history, d.context.team, d.season, player.id);
}

export const callKey = (p: Player, kind: TransferKind) => p.id + ':' + kind;
export function callWait(d: TransferDesk, p: Player, kind: TransferKind) {
  const until = d.calls[callKey(p, kind)];
  return Number.isSafeInteger(until) ? Math.max(0, until - d.context.clock.clubGamesPlayed) : 0;
}

function invite(d: TransferDesk, p: Player, kind: TransferKind, book: TransferBook, auto = false) {
  if ((kind !== 'permanent' && kind !== 'loan') || saleBlock(d, p, kind) || callWait(d, p, kind)) return;
  const expires = d.context.clock.clubGamesPlayed + 3;
  const offers = bidders(d, p, member(d, d.clubId)!, kind, { wantsOut: requested(d, p), unsolicited: auto })
    .slice(0, auto ? 2 : 3);
  if (!offers.length && auto) return;
  book.calls = { ...book.calls, [callKey(p, kind)]: expires };
  const used = new Set(book.bids.filter(b => b.playerId === p.id).map(b => b.reason));
  book.bids = [...offers.map(({ clubId, clubName, fee, minutes }) => ({
    id: ++book.serial, playerId: p.id, kind, clubId, clubName, fee, minutes, expires, unsolicited: auto,leagueAware:true as const,
    reason: transferPitch(p, member(d, clubId)!.club, kind, minutes, used),
  })), ...book.bids];
  return book;
}

export function bidBlock(d: TransferDesk, bid: ClubBid) {
  const buyer = member(d, bid.clubId);
  const seller = member(d, d.clubId);
  const p = seller?.club.roster.find(p => p.id === bid.playerId);
  if (!buyer || !seller || !p || buyer === seller || bid.expires <= d.context.clock.clubGamesPlayed) return 'Offer no longer available.';
  const reason = registrationBlock(d, seller, buyer, p, bid.kind, bid);
  if (reason) return reason;
  const interest = transferInterest(p, seller.club, buyer.club, bid.kind, requested(d, p),bid.leagueAware?{from:seller.league,to:buyer.league}:undefined);
  const opening = bid.original ?? bid;
  if (!interest || opening.fee > counterFee(interest.fee) || opening.minutes !== interest.minutes
    || (bid.original && (!isImprovement(opening, bid) || !buyerAgrees(d, bid, opening, bid)))
    || transferResponse(p, seller.club, buyer.club, bid.kind, bid.fee, bid.minutes, requested(d, p),bid.leagueAware?{from:seller.league,to:buyer.league}:undefined).status !== 'accepted')
    return 'The club or agent needs new terms.';
}

export function counterFee(fee: number) {
  return Math.min(1000000, fee + Math.ceil(fee * .08 / 1000) * 1000);
}

export function isImprovement(opening: Terms, ask: Terms) {
  return validTerms(ask) && ask.fee >= opening.fee && ask.minutes >= opening.minutes
    && (ask.fee > opening.fee || ask.minutes > opening.minutes);
}

// A club has a fixed negotiating limit for this player this season. Asking
// for a bigger role uses part of the same allowance as asking for more cash.
// The suggested fee is eight units, rounded up to a whole fee increment.
// A temporary role is less of a commitment than a permanent rotation change.
function buyerAgrees(d: TransferDesk, bid: ClubBid, opening: Terms, ask: Terms) {
  const draw = seededDrawKey(d.context.history.talentSeed ?? 0, 'raise:' + d.season + ':' + bid.playerId + ':' + bid.clubId);
  const flexibility = Math.floor(draw / 4);
  const limit = draw % 4 === 0 ? 3 + flexibility % 5 : 8 + flexibility % 9;
  const premium = 8 * (ask.fee - opening.fee) / Math.max(1000, counterFee(opening.fee) - opening.fee);
  return premium + (ask.minutes - opening.minutes) * (bid.kind === 'loan' ? 2 : 3) <= limit;
}

function replyToBid(d: TransferDesk, bid: ClubBid, action: 'accept' | 'reject' | 'negotiate', book: TransferBook, ask?: Terms) {
  book.bids = book.bids.filter(b => b.id !== bid.id);
  if (action === 'reject') return save(d.context, book);
  if (bidBlock(d, bid)) return null;
  const buyer = member(d, bid.clubId)!;
  const seller = member(d, d.clubId)!;
  const p = seller.club.roster.find(p => p.id === bid.playerId)!;
  if (action === 'accept') return registerMove(d, book, seller, buyer, p, bid.kind, bid);
  if (bid.revised) return null;
  const terms = ask === undefined ? { fee: counterFee(bid.fee), minutes: bid.minutes } : ask;
  if (!isImprovement(bid, terms)) return null;
  if (buyerAgrees(d, bid, bid, terms) && !registrationBlock(d, seller, buyer, p, bid.kind, terms)) {
    book.bids.unshift({ ...bid, id: ++book.serial, fee: terms.fee, minutes: terms.minutes, revised: true,
      original: { fee: bid.fee, minutes: bid.minutes }, reason: 'We can commit to these terms. This is our final offer.' });
  }
  return save(d.context, book);
}

function beaten(d: TransferDesk, target: Player, terms: Terms, rival?: Bid,leagueAware?:true) {
  const opponent = rival && member(d, rival.clubId);
  if (!opponent || !rival) return false;
  const preference = transferPreference(target, opponent.club, 'permanent', rival.minutes,leagueAware?opponent.league:undefined)
    - transferPreference(target, d.context.team, 'permanent', terms.minutes,leagueAware?member(d,d.clubId)?.league:undefined);
  // The seller favours the higher fee. A close race turns on the player's preferred role.
  return (rival.fee - terms.fee) / rival.fee * 100 + Math.max(-8, Math.min(8, preference)) > 0;
}

export function approachBlock(d: TransferDesk, offer: Approach) {
  const seller = member(d, offer.clubId);
  const home = member(d, d.clubId);
  const p = seller?.club.roster.find(row => row.id === offer.playerId);
  if (!seller || !p || !home || offer.expires <= d.context.clock.clubGamesPlayed) return 'The original offer has expired.';
  const invalid = registrationBlock(d, seller, home, p, offer.kind, offer);
  if (invalid) return invalid;
  const objection = rivalryTradeObjection(d.context.history,p.id,home.club);
  const reply = objection ? { status:'declined' as const, fee:offer.fee, minutes:offer.minutes, reason:objection } : transferResponse(p, seller.club, home.club, offer.kind, offer.fee, offer.minutes,false,offer.leagueAware?{from:seller.league,to:home.league}:undefined);
  if (reply.status !== 'accepted' || beaten(d, p, offer, offer.rival,offer.leagueAware)) return 'Terms have changed. Withdraw and approach the club again.';
}

function submit(d: TransferDesk, action: Extract<TransferAction, {type: 'offer'}>, book: TransferBook) {
  const { kind, fee, minutes, playerId, clubId } = action;
  const seller = member(d, clubId);
  const home = member(d, d.clubId);
  const p = seller?.club.roster.find(row => row.id === playerId);
  if (!home || !seller || seller === home || !p || !validTerms(action)
    || registrationBlock(d, seller, home, p, kind, action)) return null;
  const last = d.offer;
  if (last && (last.clubId !== clubId || last.playerId !== playerId || last.kind !== kind || last.status === 'accepted')) return null;
  const race = book.races.find(r => r.playerId === playerId);
  if (race && (kind === 'loan' || race.sellerId !== clubId || race.expires <= d.context.clock.clubGamesPlayed)) return null;
  const expires = last?.expires ?? race?.expires ?? d.context.clock.clubGamesPlayed + 3;
  const objection = rivalryTradeObjection(d.context.history,p.id,home.club);
  const reply = objection ? { status:'declined' as const, fee, minutes, reason:objection } : transferResponse(p, seller.club, home.club, kind, fee, minutes,false,{from:seller.league,to:home.league});
  let rival = race?.rival;
  // Only a serious permanent offer alerts rivals. A withdrawal never resets their deadline.
  if (!rival && kind === 'permanent' && reply.status !== 'declined' &&
    seededDrawKey(d.context.history.talentSeed ?? 0, 'interest:' + d.season + ':' + playerId) % 3 !== 0) {
    const bid = bidders(d, p, seller, kind)[0];
    if (bid) {
      rival = { clubId: bid.clubId, clubName: bid.clubName, fee: bid.fee, minutes: bid.minutes,leagueAware:true };
      book.races = [...book.races, { playerId, sellerId: clubId, rival, expires }];
    }
  }
  const outbid = reply.status === 'accepted' && beaten(d, p, action, rival,true);
  book.offer = { id: book.serial, kind, fee, minutes, clubId, playerId, expires, rival,leagueAware:true,
    playerName: p.name, sentGame: d.context.clock.clubGamesPlayed,
    status: outbid ? 'outbid' : reply.status,
    counter: reply.status === 'counter' ? { fee: reply.fee, minutes: reply.minutes } : undefined,
    reason: outbid ? 'A rival leads on fee and playing time combined. Improve the package to take the lead.' : reply.reason };
  return save(d.context, book);
}

function completeRival(d: TransferDesk, book: TransferBook, race: TransferBook['races'][number], eligibleRound?: number) {
  const terms = rivalTerms(d, race);
  return terms ? registerMove(d, book, terms.seller, terms.buyer, terms.player, 'permanent', race.rival, eligibleRound) : null;
}

export function applyTransfer(context: TradeContext, action: TransferAction): Result | null {
  if (!tradeWindowOpen(context)) return null;
  const d = transferDesk(context);
  if (action.serial !== d.serial) return null;
  const book = transferBook(context);
  book.serial++;
  if (action.type === 'trade-block') {
    const p = context.team.roster.find(p => p.id === action.playerId);
    if (!p || typeof action.listed !== 'boolean') return null;
    const listed = new Set(book.tradeBlock ?? []);
    if (action.listed) {
      if (listed.has(p.id) || saleBlock(d, p, 'permanent')) return null;
      listed.add(p.id);
      // Listing is an invitation, never a transfer request from the player or consent.
      if (!book.bids.some(b => b.playerId === p.id && b.kind === 'permanent'))
        invite(d, p, 'permanent', book);
    } else if (!listed.delete(p.id)) return null;
    book.tradeBlock = [...listed];
    return save(context, book);
  }
  if (action.type === 'invite') {
    const p = context.team.roster.find(p => p.id === action.playerId);
    return p && invite(d, p, action.kind, book) ? save(context, book) : null;
  }
  if (action.type === 'offer') return submit(d, action, book);
  if (action.type === 'accept' || action.type === 'reject' || action.type === 'negotiate') {
    const bid = d.bids.find(b => b.id === action.id);
    return bid ? replyToBid(d, bid, action.type, book, action.type === 'negotiate' ? action.terms : undefined) : null;
  }
  const offer = d.offer;
  if (!offer || action.id !== offer.id) return null;
  if (action.type === 'withdraw') return save(context, { ...book, offer: undefined });
  if (action.type === 'concede') {
    const race = book.races.find(r => r.playerId === offer.playerId && r.sellerId === offer.clubId);
    return race ? completeRival(d, book, race) : null;
  }
  if (offer.status !== 'accepted' || approachBlock(d, offer)) return null;
  const seller = member(d, offer.clubId)!;
  const player = seller.club.roster.find(p => p.id === offer.playerId)!;
  const { day, clubGamesPlayed: game } = context.clock;
  const current = offer.medical?.game === game && offer.medical.day === day;
  if (action.type === 'medical' && !current) {
    book.offer = { ...offer, medical: { by: context.reviewers?.medic?.name ?? 'League medical office',
      game, day, cleared: !healthBlocked(d, seller, player) } };
    return save(context, book);
  }
  if (action.type !== 'sign' || !current || offer.medical?.cleared !== true) return null;
  return registerMove(d, book, seller, member(d, d.clubId)!, player, offer.kind, offer);
}

// Called once at the final whistle, including live play and multi-game simulations.
// A bid can lapse without consent. An AI club can never take a managed player automatically.
export function advanceTransfers(context: TradeContext, closing = false): CareerHistory {
  const { clock, team, history } = context;
  if (!tradeWindowOpen(context)) return history;
  const game = clock.clubGamesPlayed;
  if (game < 1) return history;
  let book = transferBook(context);
  if (book.lastGame !== undefined && book.lastGame >= game) return history;
  book.lastGame = game;
  let next = history;
  // Settle each due bid once. Later registrations recheck the actual
  // post-deal rosters, even if two legacy bids share a buyer.
  const due = book.races.filter(r => closing || r.expires <= game);
  book.races = book.races.filter(r => !closing && r.expires > game);
  for (const race of due) {
    const result = completeRival(transferDesk({ ...context, history: next }), book, race, context.round! + 1);
    if (result) {
      next = result.history;
      book = next.transferMarket!;
    }
  }
  if (closing) return { ...next, transferMarket: { ...book, serial: book.serial + 1, bids: [], offer: undefined, races: [], calls: {}, tradeBlock: [] } };
  const requests = team.roster.filter(p => transferRequested(next, team, clock.season, p.id)
    && !book.calls[callKey(p, 'permanent')]);
  const listed = team.roster.filter(p => book.tradeBlock?.includes(p.id)
    && !requests.includes(p) && !book.bids.some(b => b.playerId === p.id && b.kind === 'permanent')
    && !book.calls[callKey(p, 'permanent')]);
  const marketDay = marketBidDue(context);
  if (game % 4 === 1 || requests.length || listed.length || marketDay) {
    const d = transferDesk({ ...context, history: { ...next, transferMarket: book } });
    if (marketDay) book.races = [...book.races, ...openMarketBids(d)];
    if (game % 4 !== 1 && !requests.length && !listed.length) {
      return { ...next, transferMarket: { ...book, serial: book.serial + 1 } };
    }
    const kind = game % 8 === 5 ? 'loan' : 'permanent';
    // Give in-form players more exposure and seek loans for younger depth.
    // The draw changes by save, game and season, independently of roster order.
    const exposure = (p: Player) => {
      const draw = seededDrawKey(history.talentSeed ?? 0, [p.id, clock.season, game].join(':')) % 100;
      const youth = kind === 'loan' && p.age <= 24 && p.role !== 'Starter' ? 35 : 0;
      return draw + youth + (p.form - 70) * .8 + (kind === 'permanent' ? p.overall - 65 : 0);
    };
    const candidates = team.roster.filter(p => !requests.includes(p) && !listed.includes(p) && !book.bids.some(b => b.playerId === p.id))
      .sort((a, b) => exposure(b) - exposure(a) || a.id.localeCompare(b.id));
    for (const p of [...requests, ...listed, ...(game % 4 === 1 ? candidates : [])]) {
      if (invite(d, p, requests.includes(p) || listed.includes(p) ? 'permanent' : kind, book, true)) break;
    }
  }
  return { ...next, transferMarket: { ...book, serial: book.serial + 1 } };
}

export function transferEmails(ctx: TradeContext, money: (n: number) => string) {
  const book = transferBook(ctx);
  const stamp = (game: number) => 'Season ' + book.season + (game ? ' · After game ' + game : ' · Opening week');
  const due = (expires: number) => 'Please respond before game ' + (ctx.clock.clubGamesPlayed + gamesLeft(ctx, expires)) + '.';
  const mail: GMMessage[] = book.bids.map(bid => {
    const p = ctx.team.roster.find(p => p.id === bid.playerId)!;
    return { id: 'bid-' + book.clubId + '-' + book.season + '-' + bid.id, channel: 'Email' as const,
      sender: rivalManager(bid.clubId, ctx.history.portraitCohort) + ' · ' + bid.clubName, date: stamp(bid.expires - 3),
      subject: (bid.revised ? 'Revised offer for ' : bid.kind === 'loan' ? 'Loan bid for ' : 'Transfer bid for ') + p.name,
      body: bid.clubName + (bid.revised ? ' have agreed to ' : ' would like to offer ') + money(bid.fee) + ' and ' + bid.minutes + ' minutes per game. ' + bid.reason
        + ' ' + transferAgent(p).name + ' represents the player. ' + due(bid.expires),
      transferLink: p.id, quiet: !bid.unsolicited || bid.revised };
  });
  // Keep the current agent reply available when the GM leaves the transfer screen.
  // Replacing or closing the offer also removes the old action from the phone.
  const offer = book.offer;
  if (offer?.playerName) {
    const subject = { counter: 'Counteroffer', outbid: 'Rival bid leads', declined: 'Offer declined', accepted: 'Terms agreed' };
    const terms = (t: Terms) => money(t.fee) + ' and ' + t.minutes + ' minutes per game';
    const { rival, counter } = offer;
    mail.unshift({ id: 'agent-' + book.clubId + '-' + book.season + '-' + offer.id, channel: 'Email',
      sender: transferAgent({ id: offer.playerId }).name + ' · Player agent', date: stamp(offer.sentGame ?? offer.expires - 3),
      subject: subject[offer.status] + ' · ' + offer.playerName,
      body: [offer.reason, 'Your terms are ' + terms(offer) + '.',
        counter && 'We would agree to ' + terms(counter) + '.',
        rival && rival.clubName + ' have offered ' + terms(rival) + '.',
        offer.status === 'accepted' && 'You’ll need medical clearance on the day you confirm.',
        due(offer.expires),
      ].filter(Boolean).join(' '), agentOffer: offer.id, quiet: true });
  }
  return mail;
}
