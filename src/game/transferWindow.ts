import type { ClubTradeOffer, TradeContext } from './clubTrades';
import type { GMClock } from './gmCommunications';
import { competitions, fixturesForLeague, leagueKeys, type LeagueKey } from '../data/competitions';
import { BSBL_RULES, usesIdentifiedFixtures } from './competitionRules';

// One calendar for loans, purchases and domestic swaps. Count scheduled rounds,
// including byes, rather than games played. Legacy careers used Britain's calendar.
export function tradeDeadlineRound(league: LeagueKey, regularSeasonRounds: number) {
  if (league === 'BSBL') return BSBL_RULES.tradeThroughRound;
  return Math.max(1, Math.round(regularSeasonRounds * 2 / 3));
}

const deadlines = new Map<string, number>();
export function transferDeadline(rules?: string) {
  if (rules === undefined) return BSBL_RULES.tradeThroughRound;
  const known = deadlines.get(rules);
  if (known !== undefined) return known;
  const league = leagueKeys.find(k => competitions[k].id === rules);
  if (!league) return 0;
  const last = fixturesForLeague(league, 1).at(-1)?.round;
  const cutoff = last ? tradeDeadlineRound(league, last) : 0;
  deadlines.set(rules, cutoff);
  return cutoff;
}

export function tradeWindowOpen({ round, busy, history }: Pick<TradeContext, 'round' | 'busy' | 'history'>) {
  return !busy && typeof round === 'number' && Number.isInteger(round) && round >= 1
    && round <= transferDeadline(history.competitionRulesId);
}

// A club with a bye may have fewer games to respond than the round number suggests.
export function gamesLeft(context: Pick<TradeContext, 'clock' | 'windowGames'>, expires: number) {
  return Math.max(0, Math.min(expires - context.clock.clubGamesPlayed, context.windowGames ?? 3));
}

export function timeLeft(context: Pick<TradeContext, 'clock' | 'windowGames'>, expires: number) {
  const count = gamesLeft(context, expires);
  return count === 1 ? 'Decide before your next game' : count + ' games left';
}

// Use the club's actual unplayed schedule. A league code alone cannot tell us
// whether the two clubs still meet this season or which side hosts the game.
export function nextMeeting({ team, futureClubFixtures }: Pick<TradeContext, 'team' | 'futureClubFixtures'>, rivalId: string) {
  const fixture = futureClubFixtures?.find(f => (f.homeTeamId === team.id && f.awayTeamId === rivalId)
    || (f.awayTeamId === team.id && f.homeTeamId === rivalId));
  if (!fixture) return;
  return { round: fixture.round, nextOpponent: fixture === futureClubFixtures?.[0],
    venue: fixture.neutralVenue ? 'Neutral venue' : fixture.homeTeamId === team.id ? 'Home' : 'Away' };
}

export function tradeStamp({ clock, history }: Pick<TradeContext, 'clock' | 'history'>): GMClock {
  return usesIdentifiedFixtures(history.competitionRulesId) ? { ...clock, prep: true } : { ...clock };
}

export function replyIsVisible(offer: ClubTradeOffer, clock: GMClock) {
  return clock.season > offer.sent.season || (clock.season === offer.sent.season &&
    (clock.clubGamesPlayed > offer.sent.clubGamesPlayed || (clock.clubGamesPlayed === offer.sent.clubGamesPlayed && clock.day > offer.sent.day)));
}

export function afterTransfer(context: TradeContext, playerId: string): ClubTradeOffer | undefined {
  const offer = context.history.clubTradeOffer;
  if (!offer || offer.closed || offer.sent.season !== context.clock.season) return offer;
  if (offer.reply.kind === 'reject' && replyIsVisible(offer, context.clock)) return offer;
  if (offer.incomingId !== playerId && offer.outgoingId !== playerId &&
    (offer.reply.kind !== 'counter' || offer.reply.outgoingId !== playerId)) return offer;
  return { ...offer, closed: 'registration-changed', closedAt: tradeStamp(context) };
}
