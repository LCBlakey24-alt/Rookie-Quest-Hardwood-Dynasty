import type { KitSpot } from '../game/kitPlacement';

/** Where a partner sits on the kit drawing, in its own units. */
export const kitPlaces: Record<KitSpot, { x: number; y: number; width: number; height: number }> = {
  front: { x: 102, y: 266, width: 76, height: 19 },
  badge: { x: 77, y: 108, width: 21, height: 17 },
  leg: { x: 153, y: 539, width: 64, height: 16 },
};
