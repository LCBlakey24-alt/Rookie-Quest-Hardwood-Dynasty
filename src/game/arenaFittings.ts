import type { Facility } from './arenaOperations';

// What a hall is fitted with on match night. The ten levels are the ones the arena office sells, so an upgrade can be seen
// on the court. A club's hall never shows less than a hall of its class would have on the day it opened.

const shown = ['baskets', 'lighting', 'seating', 'cameras'] as const satisfies readonly Facility[];
export type Fittings = Record<typeof shown[number], number>;
/** The least each of the five classes of venue has. */
const opening = [1, 3, 5, 7, 9];

/** What to draw. A neutral hall, a rival's hall and an older recording have no levels of their own. */
export function fittingsOf(grade = 1, levels?: Partial<Record<Facility, number>>): Fittings {
  const least = opening[Math.max(0, Math.min(opening.length - 1, Math.floor(grade) || 0))];
  return Object.fromEntries(shown.map(key => {
    const level = levels?.[key];
    return [key, Number.isInteger(level) ? Math.max(least, Math.min(10, level!)) : least];
  })) as Fittings;
}
/** The part of a club's levels a match record keeps, so that its replays show the hall as it was. */
export const fittedWith = (levels: Record<Facility, number>): Fittings => ({ baskets: levels.baskets, lighting: levels.lighting, seating: levels.seating, cameras: levels.cameras });
