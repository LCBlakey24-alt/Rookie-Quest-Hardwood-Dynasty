import type { Fixture, Standing } from '../types/basketball';
import type { SeriesPostseason, SeriesRow } from './europePostseason';
import type { PlayoffSeed } from './playoffs';
import type { SimulatedGameResult } from './simulateGame';

export const IBERIAN_PROMOTION_CLUBS = 18;
export const IBERIAN_PROMOTION_GAMES_PER_CLUB = 34;

export type IberianPromotion = SeriesPostseason & {
  promoted: string[];
  automaticPromotion: PlayoffSeed | null;
  finalFourRunnerUp: PlayoffSeed | null;
};

const noPromotion = (): IberianPromotion => ({
  next: [], round: 'Awaiting final standings', series: [], champion: null, runnerUp: null,
  promoted: [], automaticPromotion: null, finalFourRunnerUp: null,
});

/** Primera FEB-inspired promotion: regular-season title plus a separate second promotion place. */
export function iberianPromotion(standings: Standing[], results: SimulatedGameResult[]): IberianPromotion {
  if (standings.length !== IBERIAN_PROMOTION_CLUBS
    || standings.some(({ played }) => played !== IBERIAN_PROMOTION_GAMES_PER_CLUB)
    || new Set(standings.map(({ teamId }) => teamId)).size !== IBERIAN_PROMOTION_CLUBS) return noPromotion();
  const seeds = standings.map((standing, i) => ({ seed: i + 1, standing }));
  const automaticPromotion = seeds[0];
  const promoted = [automaticPromotion.standing.teamId];
  const next: Fixture[] = [];
  const series: SeriesRow[] = [];
  let round = 'Promotion · Quarterfinals';
  const pending = (): IberianPromotion => ({
    next, round, series, promoted, automaticPromotion, champion: null, runnerUp: null, finalFourRunnerUp: null,
  });
  const recorded = new Map(results.flatMap((r) => r.fixtureId ? [[r.fixtureId, r] as const] : []));

  function pair(key: string, home: PlayoffSeed, away: PlayoffSeed, bestOf: 1 | 5, openingRound: 35 | 40 | 41, neutral?: true) {
    const row: SeriesRow = { id: key, home, away, label: round, wins: [0, 0], bestOf, ...(neutral ? { neutral } : {}) };
    series.push(row);
    const initialHome = home.standing.teamId;
    const initialAway = away.standing.teamId;
    // Better seed hosts the first two, then the other club hosts the next two, then back for Game 5.
    const venues = bestOf === 5 ? [true, true, false, false, true] : [true];
    for (const [index, higherHosts] of venues.entries()) {
      const id = `ib2-post-${key}-${index + 1}`;
      const homeTeamId = higherHosts ? initialHome : initialAway;
      const awayTeamId = higherHosts ? initialAway : initialHome;
      const result = recorded.get(id);
      if (!result || result.homeTeamId !== homeTeamId || result.awayTeamId !== awayTeamId
        || (result.winnerTeamId !== homeTeamId && result.winnerTeamId !== awayTeamId)) {
        next.push({ id, round: openingRound + index, homeTeamId, awayTeamId, ...(neutral ? { neutralVenue: true } : {}) });
        break;
      }
      const side = result.winnerTeamId === initialHome ? 0 : 1;
      if (++row.wins[side] === (bestOf === 5 ? 3 : 1)) {
        row.winner = side === 0 ? home : away;
        break;
      }
    }
    return row;
  }

  const [a, b, c, d] = [2, 3, 4, 5].map((seed, index) =>
    pair(`qf-${'abcd'[index]}`, seeds[seed - 1], seeds[10 - seed], 5, 35));
  if (!a.winner || !b.winner || !c.winner || !d.winner) return pending();

  // Fixed crossover: even if a lower seed wins its tie, it remains in the original bracket slot.
  round = 'Promotion Final Four · Semifinals';
  const first = pair('semi-1', a.winner, d.winner, 1, 40, true);
  const second = pair('semi-2', b.winner, c.winner, 1, 40, true);
  if (!first.winner || !second.winner) return pending();

  round = 'Promotion Final Four · Final';
  const final = pair('final', first.winner, second.winner, 1, 41, true);
  if (!final.winner) return pending();
  const finalFourRunnerUp = final.winner === final.home ? final.away : final.home;
  return { ...pending(), champion: automaticPromotion, runnerUp: final.winner, finalFourRunnerUp,
    promoted: [...promoted, final.winner.standing.teamId] };
}
