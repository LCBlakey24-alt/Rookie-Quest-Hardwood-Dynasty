import type { Team } from '../types/basketball';
import type { LeagueKey } from '../data/competitions';
import type { CareerHistory } from '../types/careerSave';
import type { TradeContext } from './clubTrades';
import type { TransferKind } from './transferAgents';
import { tradeWindowOpen } from './transferWindow';

export type Terms = { fee: number; minutes: number };
export type Bid = Terms & { clubId: string; clubName: string; leagueAware?:true };
export type ClubBid = Bid & {
  id: number; playerId: string; kind: TransferKind; reason: string; expires: number; unsolicited?: boolean; revised?: boolean;
  /** Opening terms behind a negotiated final offer. Older fixed increases have no snapshot. */
  original?: Terms;
};
export type Approach = Terms & {
  id: number; playerId: string; clubId: string; kind: TransferKind; expires: number;
  playerName?: string; sentGame?: number; leagueAware?:true;
  status: 'accepted' | 'declined' | 'counter' | 'outbid'; reason: string;
  counter?: Terms; rival?: Bid; medical?: { by: string; cleared: boolean; game: number; day: number };
};
export type TransferMove = Terms & {
  season: number; game: number; playerName: string; playerId: string; kind: TransferKind;
  from: string; to: string; fromName: string; toName: string; annualWage: number;
  /** Frozen at registration. A later promotion must not rewrite a transfer's competition. */
  fromLeague?: LeagueKey; toLeague?: LeagueKey;
  eligibleRound?: number; trainingCalendar?: number;
  loanReport?: LoanReport;
};
export type LoanReport = { sessions?: number; development?: number; games: number; minutes: number; points: number };
export type TransferBook = {
  version: 1; clubId: string; season: number; serial: number; bids: ClubBid[]; moves: TransferMove[];
  offer?: Approach; tradeBlock?: string[]; calls: Record<string, number>; lastGame?: number;
  races: { sellerId: string; playerId: string; rival: Bid; expires: number; announced?: boolean }[];
};
export const validTerms = (t: Terms) => !!t && Number.isInteger(t.fee) && t.fee >= 1000 && t.fee <= 1000000
  && t.fee % 1000 === 0 && Number.isInteger(t.minutes) && t.minutes >= 8 && t.minutes <= 28;
const validClub = (t: Bid) => validTerms(t) && typeof t.clubId === 'string' && typeof t.clubName === 'string';
const validOffer = (t: ClubBid | Approach) => validTerms(t) && Number.isSafeInteger(t.id)
  && typeof t.playerId === 'string' && typeof t.clubId === 'string' && typeof t.reason === 'string'
  && (t.kind === 'permanent' || t.kind === 'loan') && Number.isInteger(t.expires);

export function transferMoves(history: Pick<CareerHistory, 'transferMarket'>, season?: number): TransferMove[] {
  const book = history.transferMarket;
  if (!book || book.version !== 1 || !Array.isArray(book.moves)) return [];
  const seen = new Set<string>();
  return book.moves.filter(m => {
    if (!validTerms(m) || typeof m.playerId !== 'string' || typeof m.playerName !== 'string'
      || typeof m.from !== 'string' || typeof m.to !== 'string' || m.from === m.to
      || typeof m.fromName !== 'string' || typeof m.toName !== 'string'
      || !Number.isSafeInteger(m.annualWage) || m.annualWage < 1 || (m.kind !== 'loan' && m.kind !== 'permanent')
      || !Number.isInteger(m.game) || m.game < 0 || !Number.isInteger(m.season) || m.season < 1
      || (season !== undefined && (m.season < season - 2 || m.season > season))) return false;
    const key = m.season + ':' + m.playerId;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(m => {
    const report = m.loanReport;
    if (report !== undefined && (!report || ![report.games, report.minutes, report.points].every(n => Number.isFinite(n) && n >= 0)
      || ![report.sessions ?? 0, report.development ?? 0].every(n => Number.isSafeInteger(n) && n >= 0))) {
      return { ...m, loanReport: undefined };
    }
    return m;
  });
}

/** Quick sim stops at the managed club's final whistle. Other fixtures from
 * that round can still be waiting when a transfer is agreed for the next one.
 * Keep arrivals out of those earlier fixtures, including after a save/reload.
 * Playoffs do not reuse the regular-season registration calendar. */
export function squadForRound(team: Team, history: CareerHistory, season: number, round?: number): Team {
  if (round === undefined) return team;
  const unavailable = new Set<string>();
  for (const m of transferMoves(history, season)) {
    if (m.season === season && m.to === team.id && Number.isSafeInteger(m.eligibleRound) && m.eligibleRound! > round) {
      unavailable.add(m.playerId);
    }
  }
  if (Array.isArray(history.completedClubTrades)) for (const swap of history.completedClubTrades) {
    if (swap?.season === season && swap.rivalId === team.id && swap.round > round) unavailable.add(swap.outgoingId);
  }
  if (!unavailable.size) return team;
  const roster = team.roster.filter(p => !unavailable.has(p.id));
  return { ...team, roster };
}

export function swappedThisSeason(history: CareerHistory, season: number, playerId: string) {
  return Array.isArray(history.completedClubTrades) && history.completedClubTrades.some(t => t?.season === season
    && (t.incomingId === playerId || t.outgoingId === playerId));
}

// Older careers have no transfer book. Keep valid registrations independently
// of volatile enquiries, which never carry over into another season.
export function transferBook({ team, history, clock, round }: Pick<TradeContext, 'team' | 'history' | 'clock' | 'round'>): TransferBook {
  const prior = history.transferMarket;
  const fresh: TransferBook = { version: 1, clubId: team.id, season: clock.season, serial: 0,
    moves: [], bids: [], calls: {}, races: [] };
  if (!prior || prior.version !== 1 || prior.clubId !== team.id || !Number.isSafeInteger(prior.serial)
    || prior.serial < 0 || !Number.isInteger(prior.season) || prior.season > clock.season) return fresh;
  fresh.serial = prior.serial;
  fresh.moves = transferMoves(history, clock.season);
  if (prior.season !== clock.season || !tradeWindowOpen({ history, round })) return fresh;
  const running = (item: { id: number; expires: number }) => item.id > 0 && item.id <= prior.serial
    && item.expires > clock.clubGamesPlayed && item.expires <= clock.clubGamesPlayed + 3;
  const offer = prior.offer;
  if (offer && validOffer(offer) && running(offer) && (!offer.rival || validClub(offer.rival))
    && (offer.playerName === undefined || typeof offer.playerName === 'string')
    && (offer.sentGame === undefined || (Number.isInteger(offer.sentGame) && offer.sentGame >= 0 && offer.sentGame <= clock.clubGamesPlayed))
    && (!offer.counter || validTerms(offer.counter)) && (!offer.medical || (typeof offer.medical.by === 'string'
      && Number.isInteger(offer.medical.game) && Number.isInteger(offer.medical.day) && typeof offer.medical.cleared === 'boolean'))
    && ['accepted','declined','counter','outbid'].includes(offer.status)) fresh.offer = offer;
  fresh.bids = Array.isArray(prior.bids) ? prior.bids.filter(b => validOffer(b) && validClub(b) && running(b)
    && (b.original === undefined || (b.revised === true && validTerms(b.original)))
    && team.roster.some(p => p.id === b.playerId && !p.loan && !p.nextSeasonContract)) : [];
  fresh.tradeBlock = [...new Set(Array.isArray(prior.tradeBlock) ? prior.tradeBlock.filter(id =>
    typeof id === 'string' && team.roster.some(p => p.id === id && !p.loan && !p.nextSeasonContract)) : [])];
  fresh.calls = prior.calls && typeof prior.calls === 'object'
    ? Object.fromEntries(Object.entries(prior.calls).filter(([, until]) => Number.isInteger(until) && until > clock.clubGamesPlayed
      && until <= clock.clubGamesPlayed + 3)) : {};
  fresh.races = Array.isArray(prior.races) ? prior.races.filter(r => r && validClub(r.rival)
    && typeof r.playerId === 'string' && typeof r.sellerId === 'string' && Number.isInteger(r.expires)) : [];
  if (Number.isInteger(prior.lastGame) && prior.lastGame! <= clock.clubGamesPlayed) fresh.lastGame = prior.lastGame;
  return fresh;
}

/** A fresh allocation each season. Confirmed sales and loan fees can be
 * reinvested straight away. No inbox action holds or spends funds. */
export function transferFinances({ moves, season }: Pick<TransferBook, 'moves' | 'season'>, club: Pick<Team, 'id' | 'reputation'>) {
  const allocation = 1000 * (60 + 2 * Math.round(club.reputation));
  let received = 0, paid = 0;
  for (const m of moves) {
    if (m.season !== season) continue;
    if (m.from === club.id) received += m.fee;
    if (m.to === club.id) paid += m.fee;
  }
  return { allocation, received, paid, balance: allocation + received - paid };
}
