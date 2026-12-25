import { privatePlayerContactAllowed } from './youthContactPolicy';
import type { Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import type { GMClock, GMMessage } from './gmCommunications';
import { canSubmitFreeAgentOffer, createFreeAgentContract, getFreeAgentInterest, validContractTerms, type ContractTerms } from './freeAgents';
import { availableMarket, replacementWageLimit, signFromMarket } from './freeAgentMarket';
import { projectOffseasonRoster } from './contractOffseason';
import { applyRivalRosters, getRivalBid, type RivalBid } from './rivalMarket';
import { formatMoney } from './contracts';
import { leagueForRules } from '../data/competitions';
import { freeAgentCareerTerms } from './freeAgentAmbition';

type NegotiatorReply = { kind: 'accept' | 'decline'; reason: string }
  | { kind: 'counter'; reason: string; terms: ContractTerms };
export type ContractOffer = {
  number: number; playerId: string; playerName: string; terms: ContractTerms; sent: GMClock;
  startsSeason: number; offseason: boolean; leagueAware?:true; reply: NegotiatorReply; closed?: 'signed' | 'withdrawn';
};
export type NegotiationContext = {
  team: Team; clubs: Team[]; history: CareerHistory; clock: GMClock; offseason: boolean; blocked?: boolean;
};
const roundUp = (n: number) => Math.ceil(n / 1000) * 1000;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const describe = ({ annualWage, yearsRemaining, promisedMinutes }: ContractTerms, money = formatMoney) =>
  `${money(annualWage)}/year · ${yearsRemaining} year${yearsRemaining === 1 ? '' : 's'} · ${promisedMinutes} min/game`;
export const offerTermsLabel = describe;

export function visibleContractReply(offer: ContractOffer, clock: GMClock) {
  return offer.offseason || clock.season > offer.sent.season || (clock.season === offer.sent.season &&
    (clock.clubGamesPlayed > offer.sent.clubGamesPlayed || (clock.clubGamesPlayed === offer.sent.clubGamesPlayed && clock.day > offer.sent.day)));
}

export function contractNegotiationOpen(offer: ContractOffer, clock: GMClock, market: FreeAgentEntry[]) {
  return !offer.closed && offer.sent.season === clock.season && market.some(({ player }) => player.id === offer.playerId);
}

export function contractTargets(context: NegotiationContext) {
  return availableMarket(context.history, context.team,
    applyRivalRosters(context.clubs, context.history, context.clock.season + Number(context.offseason), context.team.id));
}

function packageValue(wage: number, years: number, minutes: number, reputation: number, base: number, upside: number, age: number) {
  const security = age >= 30 ? .075 : age <= 24 ? .036 : .048;
  const playingTime = upside >= 10 ? .012 : .008;
  // Terms are valued against the same market wage so cheap players aren't all treated as interchangeable.
  return wage + base * (security * (years - 1) + playingTime * (minutes - 18) + (reputation - 65) * .0025);
}

function rivalPackage(bid: RivalBid | undefined, entry: FreeAgentEntry, base: number) {
  if (!bid) return undefined;
  const { player } = entry;
  const years = createFreeAgentContract(player, bid.club, entry.departure?.annualWage).yearsRemaining;
  return packageValue(bid.annualWage, years, bid.minutes, bid.club.reputation, base, player.potential - player.overall, player.age);
}

export function contractOfferPreview(context: NegotiationContext, id: string, terms: ContractTerms,leagueAware=true) {
  const { team, clubs, history, clock, offseason, blocked } = context;
  const entry = contractTargets(context).find(({ player }) => player.id === id);
  if (!entry || blocked || !validContractTerms(terms)) return null;
  const projected = offseason ? projectOffseasonRoster(team).team : team;
  const startsSeason = clock.season + Number(offseason);
  const offered = canSubmitFreeAgentOffer(entry.player, projected, offseason, {
    lastWage: entry.departure?.annualWage, replacementWageLimit: replacementWageLimit(history, team), negotiatedTerms: terms,
  });
  const rival = getRivalBid(entry, clubs, team, history, startsSeason,leagueAware);
  const openWage = createFreeAgentContract(entry.player, projected, entry.departure?.annualWage).annualWage;
  const base = Math.max(1000, openWage);
  const { player } = entry;
  const counted = packageValue(0, terms.yearsRemaining, terms.promisedMinutes, team.reputation, base, player.potential - player.overall, player.age);
  const competing = rivalPackage(rival, entry, base);
  const ambition=leagueAware?freeAgentCareerTerms(entry,team,terms.promisedMinutes,terms.annualWage,leagueForRules(history.competitionRulesId)):{premium:0,refusal:undefined,warning:undefined};
  const required = roundUp(Math.max(base * .72, Math.max(base, competing ?? base) - counted,ambition.premium?(entry.departure?.annualWage??base)+ambition.premium:0));
  return { entry, startsSeason, offered, rival, required, openWage,ambition };
}

export function makeContractOffer(context: NegotiationContext, id: string, terms: ContractTerms): CareerHistory | null {
  const { history, clock, team } = context;
  const old = history.contractOffer;
  const market = contractTargets(context);
  if (old && old.offseason === context.offseason && contractNegotiationOpen(old, clock, market)
    && (!visibleContractReply(old, clock) || old.reply.kind === 'accept')) return null;
  const preview = contractOfferPreview(context, id, terms);
  if (!preview?.offered.approved) return null;
  const { required, rival } = preview;
  const betterTerms = rival ? `I have competing interest from ${rival.club.name}. I’m weighing wages, years and the role.`
    : 'I’m weighing the wage against the length of the deal and my role.';
  const reply: NegotiatorReply = preview.ambition.refusal?{kind:'decline',reason:preview.ambition.refusal}:getFreeAgentInterest(preview.entry.player, team) === 'Unlikely'
    ? { kind: 'decline', reason: 'I’m not interested in a move to your club at the moment.' }
    : terms.annualWage >= required ? {
    kind: 'accept', reason: 'Those terms work for me. Let me know when the paperwork is ready.',
  } : terms.annualWage >= required * .78 && required <= 1000000 ? {
    kind: 'counter', reason: betterTerms, terms: { ...terms, annualWage: required },
  } : { kind: 'decline', reason: `That package is too far from what I’m looking for. ${betterTerms}` };
  return { ...history, contractOffer: { number: (Number.isSafeInteger(old?.number) ? old!.number : 0) + 1,
    playerId: id, playerName: preview.entry.player.name, startsSeason: preview.startsSeason, terms: { ...terms },
    sent: { ...clock }, offseason: context.offseason,leagueAware:true, reply } };
}

export function confirmContractOffer(context: NegotiationContext) {
  const { history, clock, team, offseason } = context;
  const offer = history.contractOffer;
  if (!offer || offer.reply.kind !== 'accept' || !contractNegotiationOpen(offer, clock, contractTargets(context))
    || offer.offseason !== offseason || !visibleContractReply(offer, clock)) return null;
  const preview = contractOfferPreview(context, offer.playerId, offer.terms,offer.leagueAware===true);
  if (!preview?.offered.approved || offer.terms.annualWage < preview.required) return null;
  const movement = signFromMarket(team, history, offer.playerId, offseason, offer.terms.promisedMinutes, offer.terms);
  if (!movement) return null;
  return { ...movement, history: { ...movement.history, contractOffer: { ...offer, closed: 'signed' as const } } };
}

export function contractEmail(history: CareerHistory, team: Team, clock: GMClock, money = formatMoney): GMMessage | undefined {
  const offer = history.contractOffer;
  if (!offer || offer.closed === 'withdrawn' || !visibleContractReply(offer, clock)) return;
  const expired = !contractNegotiationOpen(offer, clock, availableMarket(history, team)) && offer.closed !== 'signed';
  const status = offer.closed === 'signed' ? 'signed' : expired ? 'expired' : offer.reply.kind;
  const contact=team.roster.find(p=>p.id===offer.playerId)??availableMarket(history,team).find(e=>e.player.id===offer.playerId)?.player;
  const safeguarded=!privatePlayerContactAllowed(contact);
  const subject = status === 'signed' ? 'Contract signed' : status === 'expired' ? 'Contract offer expired'
    : offer.reply.kind === 'accept' ? 'Contract terms accepted' : offer.reply.kind === 'counter' ? 'Contract counteroffer' : 'Contract offer declined';
  return { id: `contract-offer-${offer.number}-${status}`, channel: 'Email', contractLink: true,
    sender: safeguarded?'Club registration office':offer.playerName, date: `Season ${offer.sent.season} · Contract correspondence`, subject,
    body: safeguarded? `${offer.playerName}: formal registration correspondence via club office. Status: ${subject}. ${describe(offer.terms,money)}.${offer.reply.kind==='counter'?' Counter terms: '+describe(offer.reply.terms,money)+'.':''} Any required guardian/approved representative review must be arranged by the office; this message is not private contact or approval.` : status === 'signed' ? `${describe(offer.terms, money)}. Starts Season ${offer.startsSeason}.`
      : status === 'expired' ? 'This offer is no longer active. No contract was signed with your club.'
        : `${offer.reply.reason} ${offer.reply.kind === 'counter' ? `Counter: ${describe(offer.reply.terms, money)}.` : 'No contract has been signed.'}` };
}

export function defaultNegotiatedTerms(entry: FreeAgentEntry, team: Team): ContractTerms {
  const { annualWage, yearsRemaining } = createFreeAgentContract(entry.player, team, entry.departure?.annualWage);
  return { annualWage: clamp(roundUp(annualWage), 1000, 1000000), yearsRemaining: yearsRemaining === 2 ? 2 : 1, promisedMinutes: 18 };
}
