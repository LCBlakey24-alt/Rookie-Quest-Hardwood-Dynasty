import { currencyFor } from './currency';
import type { SimulatedGameResult } from './simulateGame';
import type { Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';

export const ticketOptions = [12, 18, 26] as const;
export const parkingOptions = { regular: 'Usual car park', reservations: 'Reserved car park spaces', shuttle: 'Town-centre shuttle' } as const;
export const eventOptions = { regular: 'No promotion', family: 'Family night', retro: 'Retro night' } as const;
export type FanProposal = {
  ticket: typeof ticketOptions[number]; parking: keyof typeof parkingOptions; event: keyof typeof eventOptions;
};
export type FanConsultation = FanProposal & { season: number };
export type FanMove = { name: string; position: string; kind: 'signed' | 'released'; season: number };
export type FanPost = { author: string; body: string };
export const defaultFanProposal: FanProposal = { ticket: 18, parking: 'regular', event: 'regular' };

function validProposal(value: FanProposal): boolean {
  return !!value && ticketOptions.includes(value.ticket) && Object.hasOwn(parkingOptions, value.parking) && Object.hasOwn(eventOptions, value.event);
}

export function saveFanConsultation(history: CareerHistory, proposal: FanProposal, season: number): CareerHistory {
  if (!validProposal(proposal)) return history;
  const { ticket, parking, event } = proposal;
  const previous = history.fanConsultation;
  if (previous?.season === season && previous.ticket === ticket && previous.parking === parking && previous.event === event) return history;
  return { ...history, fanConsultation: { ticket, parking, event, season } };
}

export function currentFanConsultation(history: CareerHistory, season: number) {
  const plan = history.fanConsultation;
  return plan?.season === season && validProposal(plan) ? plan : undefined;
}

export function consultationPosts(plan: FanProposal, money = currencyFor('GBP').exact): FanPost[] {
  const price = plan.ticket === 12 ? `At ${money(plan.ticket)} I can bring the kids without making it a once-a-season trip.`
    : plan.ticket === 18 ? `${money(plan.ticket)} is fine for me, but two adults and two kids adds up. Any chance of a family ticket?`
      : `${money(plan.ticket)} each? I’d go less often at that price, even if there’s a promotion.`;
  const access = plan.parking === 'shuttle' ? 'A shuttle is useful if it runs after the final buzzer. Can we see the last departure time?'
    : plan.parking === 'reservations' ? 'I’d reserve a space, but please keep some bays available for people who need step-free access.'
      : 'Keeping the usual car park is fine, but I’d like a better exit plan when everyone leaves together.';
  const event = plan.event === 'family' ? 'I’d try family night if it starts early enough for school-age kids.'
    : plan.event === 'retro' ? 'I’m in for the old colours. I’d rather have a good throwback night than a giveaway.'
      : 'No theme is fine with me. I’m there for the basketball, not a promotion.';
  return [{ author: 'Two Seats and a Snack', body: price }, { author: 'Away By Half Ten', body: access }, { author: 'Row Six Regular', body: event }];
}

export function recordFanMove(history: CareerHistory, before: Team, after: Team, playerId: string, season: number): CareerHistory {
  const former = before.roster.find(({ id }) => id === playerId);
  const next = after.roster.find(({ id }) => id === playerId);
  if ((!former && !next) || (former && next)) return history;
  const player = former ?? next!;
  const records = Array.isArray(history.fanMoves) ? history.fanMoves : [];
  const move: FanMove = { name: player.name, position: player.position, kind: next ? 'signed' : 'released', season };
  return { ...history, fanMoves: [...records, move].slice(-6) };
}

export function recentFanMoves(history: CareerHistory, season: number) {
  return (Array.isArray(history.fanMoves) ? history.fanMoves : []).filter((move) => move?.season === season).slice(-3).reverse();
}

export function matchFanFeed(games: readonly SimulatedGameResult[], teamId: string) {
  return games.filter((game) => game.homeTeamId === teamId || game.awayTeamId === teamId).slice(-3).reverse()
    .map((game) => {
      const won = game.winnerTeamId === teamId;
      const close = Math.abs(game.homeScore - game.awayScore) <= 5;
      const side = game.homeTeamId === teamId ? game.homeBoxScore : game.awayBoxScore;
      const leadingScorer = side?.reduce<typeof side[number] | undefined>((leader, player) =>
        !leader || player.points > leader.points ? player : leader, undefined);
      return { label: game.matchupLabel, score: `${game.homeScore}–${game.awayScore}`, result: won ? 'Win' : 'Loss',
        post: { author: 'Row Six Regular',
          body: won
            ? close ? 'A win by five or fewer still counts. I couldn’t sit still down the stretch.'
              : 'Good win. I want to see us back it up next time, not put the season on one result.'
            : close ? 'That was a tough one to lose. A few possessions go the other way and we’re talking about a win.'
              : 'That defeat stings. I want to see what changes for the next game.' },
        statsPost: leadingScorer && leadingScorer.points > 0 ? { author: 'Box Score Beth',
          body: `${leadingScorer.playerName} led the club with ${leadingScorer.points} points. I’d like to see how often we can get them those looks.` } : undefined,
      };
    });
}
