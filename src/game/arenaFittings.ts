import type { Competition } from '../data/competitions';
import type { Facility } from './arenaOperations';
import type { CourtChoice } from './courtDesign';

// What a hall is fitted with on match night. The ten levels are the ones the arena office sells, so an upgrade can be seen
// on the court. A club's hall never shows less than a hall of its class would have on the day it opened.

const shown = ['baskets', 'lighting', 'seating', 'cameras', 'court'] as const satisfies readonly Facility[];
export type Fittings = Record<typeof shown[number], number> & { /** The share of the seats that were sold. */ filled: number };
/** What a match record keeps of the hall it was played in. */
export type FittedHall = Partial<Fittings> & { /** How the GM had the court painted. */ floor?: CourtChoice };
/** The least each of the five classes of venue has. */
const opening = [1, 3, 5, 7, 9];
/** How full a hall of each class usually is, for matches without a gate of their own. */
const usual = [.55, .7, .8, .86, .92];

/** What to draw. A neutral hall, a rival's hall and an older recording have no levels of their own. */
export function fittingsOf(grade = 1, levels?: Partial<Record<Facility | 'filled', number>>): Fittings {
  const venue = Math.max(0, Math.min(opening.length - 1, Math.floor(grade) || 0)), least = opening[venue], sold = levels?.filled;
  return { ...Object.fromEntries(shown.map(key => {
    const level = levels?.[key];
    return [key, Number.isInteger(level) ? Math.max(least, Math.min(10, level!)) : least];
  })) as Omit<Fittings, 'filled'>, filled: typeof sold === 'number' && sold >= 0 && sold <= 1 ? sold : usual[venue] };
}
/** The part of a club's levels a match record keeps, so that its replays show the hall as it was. */
export const fittedWith = (levels: Record<Facility, number>, filled?: number, floor?: CourtChoice): FittedHall =>
  ({ baskets: levels.baskets, lighting: levels.lighting, seating: levels.seating, cameras: levels.cameras, court: levels.court, ...(filled !== undefined && { filled: Math.round(filled * 1000) / 1000 }), ...(floor && { floor }) });
/** In the British league, lit boards run right round the court and the substitutes sit behind them. */
export const boardsAllRound = (competition: Competition) => competition === 'BSBL';
