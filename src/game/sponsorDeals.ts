import type { Competition } from '../data/competitions';
import { isSponsor, sponsorFor, sponsors, type SponsorId } from '../data/sponsors';
import { seededDrawKey } from './competitionRules';
import { leaguePrestige } from './leaguePrestige';
import { kitSpots, spotsFor, type Held, type SponsorSpot } from './kitPlacement';

/** A company buys one place for its logo. It pays when the deal is signed, for every home game, and sometimes for a home win. */
export type SponsorTerms = { signing: number; perGame: number; winBonus: number; seasons: number };
export type SponsorOffer = SponsorTerms & { id: string; sponsor: SponsorId; spot: SponsorSpot };
export type SponsorDeal = Omit<SponsorOffer, 'seasons'> & { from: number; until: number; ended?: { season: number; round: number };
  /** Immutable when signed. Absent on old deals; never extend a legacy expiry. */
  agreed?: { version: 1; seasons: number; gamesPlayed: number; signedDay?: number } };
/** Fixed printed placements cannot be sold for only a partial season. */
export const fullSeasonPlacement = (spot: SponsorSpot) => ['front','badge','leg','centre','corners','apron'].includes(spot);
export const offerEndSeason = (offer: Pick<SponsorOffer,'spot'|'seasons'>, market: Pick<Market,'season'|'played'>) =>
  market.season + offer.seasons - 1 + (fullSeasonPlacement(offer.spot) && market.played > 0 ? 1 : 0);
export const offerTerm = (offer: Pick<SponsorOffer,'spot'|'seasons'>, market: Pick<Market,'played'>) =>
  fullSeasonPlacement(offer.spot)
    ? `${offer.seasons} full season${offer.seasons === 1 ? '' : 's'}${market.played > 0 ? ' + remainder' : ''}`
    : offer.seasons === 1 ? (market.played > 0 ? 'Rest of this season' : 'This season') : `${offer.seasons} seasons incl. this season`;
export type OfferAnswer = 'declined' | 'improved' | 'firm' | 'walked';
/** What a club has signed, and what it has said to the offers on the table now. */
export type SponsorNegotiation = {
  offer: SponsorOffer; season: number; sentDay: number; dueDay: number; expiresDay: number; reputation: number;
  reply?: Exclude<OfferAnswer,'declined'>; closed?: 'accepted'|'declined'|'expired';
};
export type PartnerBook = { deals: SponsorDeal[]; answers: Record<string, OfferAnswer>; negotiations?: SponsorNegotiation[] };

export const spotNames: Record<SponsorSpot, string> = {
  front: 'the front of the shirt', badge: 'the chest of the shirt', leg: 'the leg of the shorts', centre: 'both sides of centre court',
  corners: 'two corners of the floor', apron: 'the edge of the floor', boards: 'the courtside boards', table: 'the scorer’s table',
  baskets: 'the basket padding', banners: 'the arena’s signs', replays: 'every replay',
};

// What each company likes to be seen on. The first is its favourite.
const tastes: Record<SponsorId, readonly SponsorSpot[]> = {
  'full-timeout': ['centre', 'apron', 'front', 'replays'],
  'travel-dept': ['corners', 'apron', 'leg', 'banners'],
  bankshot: ['front', 'badge', 'leg', 'centre', 'table'],
  'third-whistle': ['replays', 'table', 'boards'],
  'glass-cleaner': ['baskets', 'table', 'badge', 'front'],
  'away-fare': ['front', 'badge', 'leg', 'banners', 'centre'],
  'box-and-one': ['boards', 'corners', 'apron', 'baskets'],
  overtime: ['replays', 'banners', 'boards', 'front'],
};
const worth: Record<SponsorSpot, number> = {
  front: 1, badge: .9, leg: .8, centre: .8, corners: .4, apron: .6, boards: .55, table: .35, baskets: .35, banners: .45, replays: .6,
};

export const gamesPerRound = 6;
export const dealsPerCompany = 2;
const offersPerRound = 3;
const longest = 3;
const keep = 40;

export type Market = { seed: number; season: number; clubId: string; competition: Competition; seats: number; reputation: number;
  /** Games the club has played this season. New offers arrive as the season goes on. */
  played: number; total: number; today?: number; /** Most recent actual home attendance, if known. */ attendance?: number };

const roundOf = ({ played }: Pick<Market, 'played'>) => Math.floor(played / gamesPerRound);
/** Games left until the next offers come in. */
export const gamesToNextRound = ({ played }: Pick<Market, 'played'>) => gamesPerRound - played % gamesPerRound;
const tidy = (amount: number) => Math.max(10, Math.round(amount / 10) * 10);
export const emptyBook = (): PartnerBook => ({ deals: [], answers: {} });
export const running = (deal: SponsorDeal, season: number) => !deal.ended && season >= deal.from && season <= deal.until;
export const activeDeals = (book: PartnerBook | undefined, season: number) => {
  // An imported malformed book must not sell or pay the same place twice. The earliest recorded active contract wins.
  const occupied = new Set<SponsorSpot>();
  return (book?.deals ?? []).filter(deal => running(deal,season) && !occupied.has(deal.spot) && occupied.add(deal.spot));
};

/** The places a club has sold this season, and to whom. */
export const heldSpots = (book: PartnerBook | undefined, season: number): Held =>
  Object.fromEntries(activeDeals(book, season).map(deal => [deal.spot, deal.sponsor]));

function terms(market: Market, id: string, spot: SponsorSpot): SponsorTerms {
  const roll = (name: string) => seededDrawKey(`${market.seed}/${market.clubId}/${id}`, name) / 0xffffffff;
  // Indicative first full-season package value, based on audience, fictional league/club reputation and placement.
  // A venue extension alone is not assumed to fill new seats. Without actual attendance use a conservative 55% estimate.
  const capacity = Math.max(1,market.seats), attendance = Number.isFinite(market.attendance)
    ? Math.max(0,Math.min(capacity,market.attendance!)) : capacity * .55;
  const audience = Math.max(100,attendance), prestige = market.competition === 'college' ? 58 : leaguePrestige[market.competition];
  const leagueScale = Math.pow(2,(prestige-59)/9);
  const standing = Math.max(.5,Math.min(2.2,Math.pow(1.045,market.reputation-68)));
  const smaller = kitSpots(market.competition)[1] === spot ? .5 : 1;
  const value = Math.min(market.competition==='NABL' ? 2000000 : prestige>=80 ? 750000 : 75000,
    Math.max(300,audience * 3.1 * leagueScale * worth[spot] * smaller * standing * (.88+.3*roll('fee'))));
  const late = roundOf(market) * gamesPerRound > market.total * .6;
  const seasons = Math.min(longest, 1 + Math.floor(roll('length') * longest) + (late ? 1 : 0));
  const [upfront, bonus] = ([[.12,0],[.25,0],[.12,.4]] as const)[Math.floor(roll('shape')*2.999)];
  const homeGames = Math.max(1,Math.round(market.total/2));
  const remaining = Math.max(.25,1-roundOf(market)*gamesPerRound/Math.max(1,market.total));
  const perGame = tidy(value * (1-upfront)/homeGames);
  return { signing: tidy(value*upfront*remaining), perGame, winBonus: bonus ? tidy(perGame*bonus) : 0, seasons };
}

const better = (offer: SponsorOffer): SponsorOffer => ({ ...offer, signing: tidy(offer.signing * 1.15), perGame: tidy(offer.perGame * 1.15),
  winBonus: offer.winBonus && tidy(offer.winBonus * 1.15) });

const validDay = (market: Market): market is Market & {today:number} => Number.isSafeInteger(market.today);
const openNegotiation = (row:SponsorNegotiation, market:Market) => validDay(market) && row.season===market.season &&
  market.today<=row.expiresDay && market.played<market.total && !row.closed && row.reply!=='walked';
export const sponsorNegotiations = (book:PartnerBook|undefined, market:Market) => (book?.negotiations??[]).filter(row=>row.season===market.season);
const availableSpace = (book:PartnerBook|undefined, market:Market, offer:SponsorOffer) => spotsFor(market.competition).includes(offer.spot)
  && !activeDeals(book,market.season).some(deal=>deal.spot===offer.spot)
  && activeDeals(book,market.season).filter(deal=>deal.sponsor===offer.sponsor).length<dealsPerCompany;
const resolvedOffer = (row:SponsorNegotiation, market:Market) => openNegotiation(row,market) && validDay(market) &&
  market.today>=row.dueDay && (row.reply==='improved'||row.reply==='firm');

function answerTo(market: Market, id:string, reputation=market.reputation): Exclude<OfferAnswer,'declined'> {
  const roll = seededDrawKey(`${market.seed}/${market.clubId}/${id}`, 'more') / 0xffffffff;
  const improves = Math.max(.3, Math.min(.65, .45 + (reputation - 68) * .01));
  return roll < improves ? 'improved' : roll < .82 ? 'firm' : 'walked';
}
/** Advance only using world game days. A skipped reply window records the dated answer but never pays or signs. */
export function settleSponsorNegotiations(book:PartnerBook|undefined,market:Market):PartnerBook|undefined {
  if(!book?.negotiations?.length||!validDay(market))return book;
  let changed=false;
  const negotiations=book.negotiations.map(row=>{
    if(row.closed||row.reply==='walked')return row;
    const reply=row.reply??(market.today>=row.dueDay?answerTo(market,row.offer.id,row.reputation):undefined);
    const expired=row.season!==market.season||market.today>row.expiresDay||market.played>=market.total;
    if(reply===row.reply&&!expired)return row;
    changed=true;
    return {...row,...(reply?{reply}:{}),...(expired?{closed:'expired' as const}:{})};
  });
  return changed?{...book,negotiations}:book;
}

/** Who is asking for a place now. The same moment of the same career always gives the same offers, and answering one never brings another. */
export const renewalOf = (book: PartnerBook | undefined, season:number, sponsor:SponsorId, spot:SponsorSpot) =>
  book?.deals.find(deal=>!deal.ended && deal.until===season-1 && deal.sponsor===sponsor && deal.spot===spot);

export function offersFor(book: PartnerBook | undefined, market: Market): SponsorOffer[] {
  if (market.played >= market.total) return [];
  const { season } = market, round = roundOf(market), stamp = `${season}-${round}-`;
  // Judge the free places as they were when this round began.
  const before = (book?.deals ?? []).filter(deal => !deal.id.startsWith(stamp)
    && (running(deal, season) || deal.ended?.season === season && deal.ended.round === round));
  // Older negotiations keep their requested position reserved across a normal market refresh.
  // Same-round negotiations retain the original offer set: no replacement for an answered company.
  const waiting = sponsorNegotiations(book,market).filter(row=>openNegotiation(row,market)&&!row.offer.id.startsWith(stamp));
  const free = spotsFor(market.competition).filter(spot => !before.some(deal => deal.spot === spot) && !waiting.some(row=>row.offer.spot===spot));
  const main = kitSpots(market.competition)[0];
  const asks = sponsors.flatMap(([sponsor]) => waiting.some(row=>row.offer.sponsor===sponsor)||before.filter(deal => deal.sponsor === sponsor).length >= dealsPerCompany ? []
    : tastes[sponsor].filter(spot => free.includes(spot)).map((spot, rank) => ({ sponsor, spot,
      // An unsold shirt always draws a company. After that a favourite place comes first more often than not.
      order: (spot === main ? -4 : 0) - (round === 0 && renewalOf(book,season,sponsor,spot) ? 2 : 0) + seededDrawKey(`${market.seed}/${market.clubId}/${stamp}`, `${sponsor}/${spot}`) / 0xffffffff + rank * .18 })));
  asks.sort((a, b) => a.order - b.order);
  const picked: typeof asks = [];
  for (const ask of asks) {
    if (picked.length < offersPerRound && !picked.some(({ sponsor, spot }) => sponsor === ask.sponsor || spot === ask.spot)) picked.push(ask);
  }
  const ordinary=picked.flatMap(({ sponsor, spot }) => {
    const id = `${stamp}${sponsor}-${spot}`, answer = book?.answers[id];
    if (answer === 'declined' || answer === 'walked' || book?.deals.some(deal => deal.id === id) || book?.negotiations?.some(row=>row.offer.id===id)) return [];
    const offer = { id, sponsor, spot, ...terms(market, id, spot) };
    return availableSpace(book,market,offer) ? [answer === 'improved' ? better(offer) : offer] : [];
  });
  const returned=sponsorNegotiations(book,market).filter(row=>resolvedOffer(row,market)&&availableSpace(book,market,row.offer))
    .map(row=>row.reply==='improved'?better(row.offer):row.offer);
  return [...ordinary,...returned];
}

type Funded = { balance: number; partners?: PartnerBook };
const live = (club: Funded, market: Market, id: string) => offersFor(club.partners, market).find(offer => offer.id === id);

function answered<T extends Funded>(club: T, market: Market, id: string, answer: OfferAnswer): T {
  const { deals, answers } = club.partners ?? emptyBook(), stamp = `${market.season}-${roundOf(market)}-`;
  // Answers matter only while their offers are on the table.
  const current = Object.fromEntries(Object.entries(answers).filter(([key]) => key.startsWith(stamp)));
  return { ...club, partners: { ...club.partners, deals, answers: { ...current, [id]: answer } } };
}

/** Only the oldest finished deals are ever forgotten. */
const trimmed = (deals: SponsorDeal[], season: number) => {
  let spare = deals.length - keep;
  return deals.filter(deal => running(deal, season) || spare-- <= 0);
};

/** Signing pays the signing fee once and gives the company its place at once. An offer that is no longer there changes nothing. */
export function signOffer<T extends Funded>(club: T, market: Market, id: string): T {
  const offer = live(club, market, id);
  if (!offer || !availableSpace(club.partners,market,offer)) return club;
  const { seasons, ...rest } = offer, book = club.partners ?? emptyBook();
  const deal: SponsorDeal = { ...rest, from: market.season, until: offerEndSeason(offer,market),
    agreed: { version:1, seasons, gamesPlayed:market.played, ...(validDay(market) ? {signedDay:market.today} : {}) } };
  return { ...club, balance: club.balance + deal.signing, partners: { ...book, deals: trimmed([...book.deals, deal], market.season), ...(book.negotiations?{negotiations:book.negotiations.map(row=>row.offer.id===id?{...row,closed:'accepted' as const}:row)}:{}) } };
}

export function declineOffer<T extends Funded>(club: T, market: Market, id: string): T {
  if(!live(club,market,id))return club;
  const next=answered(club,market,id,'declined');
  const book=next.partners;
  return book?.negotiations?{...next,partners:{...book,negotiations:book.negotiations.map(row=>row.offer.id===id?{...row,closed:'declined' as const}:row)}}:next;
}

/** One try for a better price. A company may improve its offer, hold to it, or walk away. A bigger name is pushed around less. */
export function askForMore<T extends Funded>(club: T, market: Market, id: string): T {
  const offer=live(club,market,id),book=club.partners??emptyBook();
  if(!offer||book.answers[id]||book.negotiations?.some(row=>row.offer.id===id))return club;
  // Old code callers without a calendar retain their original immediate semantics.
  if(!validDay(market))return answered(club,market,id,answerTo(market,id));
  const delay=2+seededDrawKey(`${market.seed}/${market.clubId}/${id}`,'reply-day')%3;
  const dueDay=market.today+delay;
  const row:SponsorNegotiation={offer:{...offer},season:market.season,sentDay:market.today,dueDay,expiresDay:dueDay+14,reputation:market.reputation};
  const retained=(book.negotiations??[]).filter(previous=>previous.season>=market.season-1);
  return {...club,partners:{...book,negotiations:[...retained,row]}};
}

/** Stale callers cannot void a binding sponsorship. A place becomes free at its agreed expiry. */
export function endDeal<T extends Funded>(club:T, _market:Market, _id:string):T {
  return club;
}

/** What a club's partners pay for one home game. */
export const partnerIncome = (book: PartnerBook | undefined, season: number, won: boolean) =>
  activeDeals(book, season).reduce((sum, deal) => sum + deal.perGame + (won ? deal.winBonus : 0), 0);

/** Keep every deal that makes sense, and drop only what does not. */
export function normalisePartners(book: unknown): PartnerBook | undefined {
  if (!book || typeof book !== 'object') return undefined;
  const { deals, answers, negotiations } = book as Partial<PartnerBook>, whole = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0;
  const seen = new Set<string>();
  const validTerm = (deal:SponsorDeal) => {
    if (!deal.agreed) return deal.until < deal.from + longest;
    const {version,seasons,gamesPlayed,signedDay} = deal.agreed;
    return version===1 && whole(seasons) && seasons>=1 && seasons<=longest && whole(gamesPlayed)
      && (signedDay===undefined || whole(signedDay)&&signedDay<=3000000)
      && deal.until===offerEndSeason({spot:deal.spot,seasons},{season:deal.from,played:gamesPlayed});
  };
  const negotiationIds=new Set<string>();
  const validNegotiations=(Array.isArray(negotiations)?negotiations:[]).filter(row=>row&&row.offer&&typeof row.offer.id==='string'
    &&!negotiationIds.has(row.offer.id)&&isSponsor(row.offer.sponsor)&&Object.hasOwn(spotNames,row.offer.spot)
    &&[row.offer.signing,row.offer.perGame,row.offer.winBonus,row.offer.seasons,row.season,row.sentDay,row.dueDay,row.expiresDay,row.reputation].every(whole)
    &&row.offer.signing>0&&row.offer.perGame>0&&row.offer.seasons>=1&&row.offer.seasons<=longest&&row.season>0
    &&row.offer.id.startsWith(`${row.season}-`)&&row.dueDay>=row.sentDay+2&&row.dueDay<=row.sentDay+4&&row.expiresDay===row.dueDay+14&&row.reputation<=100
    &&(row.reply===undefined||['improved','firm','walked'].includes(row.reply))
    &&(row.closed===undefined||['accepted','declined','expired'].includes(row.closed))&&negotiationIds.add(row.offer.id));
  return {
    ...(validNegotiations.length?{negotiations:validNegotiations}:{}),
    deals: (Array.isArray(deals) ? deals : []).filter(deal => deal && typeof deal.id === 'string' && !seen.has(deal.id)
      && isSponsor(deal.sponsor) && Object.hasOwn(spotNames, deal.spot) && [deal.signing, deal.perGame, deal.winBonus, deal.from, deal.until].every(whole)
      && deal.from > 0 && deal.until >= deal.from && validTerm(deal) && (!deal.ended || whole(deal.ended.season) && whole(deal.ended.round)) && seen.add(deal.id)),
    answers: Object.fromEntries(Object.entries(answers && typeof answers === 'object' ? answers : {})
      .filter(([, answer]) => ['declined', 'improved', 'firm', 'walked'].includes(answer))),
  };
}

/** The request in the company's own terms: "Third Whistle Audio wants its logo on every replay." */
export const requestLine = ({ sponsor, spot }: Pick<SponsorOffer, 'sponsor' | 'spot'>) => `${sponsorFor('', sponsor).name} wants its logo on ${spotNames[spot]}.`;
