// Which camera is on air. It works like the gallery of a television broadcast: the wide shot while the ball is live, a close
// look at whoever has just scored while the other side walks the ball up, a tight one of a player at the line, and another
// angle for a replay. It is told what has happened so far and nothing else, so a cut can never give away a result.

export type Take = {
  /** `close` and `line` look at one player: from the side of the court, and from under the basket they are shooting at. */
  view: 'wide' | 'courtside' | 'basket' | 'close' | 'line' | 'huddle';
  /** The player in a `close` or `line` shot. */
  key?: string;
  /** Whose bench a `huddle` shot looks at. */
  side?: 'home' | 'away';
};
export type Gallery = {
  /** The match clock is running from one play into the next. Otherwise each play stands on its own, as in a reel. */
  running: boolean; replay: boolean;
  /** Where the play is in the match, so the same play always gets the same cameras. */
  position: number; kind?: string;
  /** The attempt is at the rim. Only used where every play is a chosen highlight. */
  rim: boolean;
  /** Seconds of the play gone, when the ball leaves the hand, and how long the whole play lasts. */
  gone: number; launch: number; seconds: number;
  /** Seconds since the play finished, or nothing while it is going on. */
  after?: number;
  /** Who stopped the game, and the second at which their players have reached the coach. */
  timeout?: { side: 'home' | 'away'; gathered: number };
  /** Who takes the free throws. */
  shooter?: string;
  /** Who the finished play was about. */
  star?: string;
  /** The basket just before this play, if there was one: who scored it and whether it was worth a second look. */
  basket?: { key: string; big: boolean };
};

/** A cut shorter than this is a flicker, not a shot. */
const shortest = 1.3;

export function directorTake({ running, replay, position, kind, rim, gone, launch, seconds, after, shooter, star, basket, timeout }: Gallery): Take {
  // Wide while they walk off, then in on the side that asked for it.
  if (timeout) return gone > timeout.gathered - .7 ? { view: 'huddle', side: timeout.side } : { view: 'wide' };
  if (replay) return { view: rim ? 'basket' : 'courtside' };
  if (kind === 'freeThrows' && after === undefined && shooter) {
    // On the shooter's face until just before the ball goes up, then wide to see where it lands.
    const from = Math.max(0, launch - 2.6), to = launch - .45;
    if (to - from >= shortest && gone >= from && gone < to) return { view: 'line', key: shooter };
  }
  if (!running) return { view: rim && position % 3 === 0 ? 'basket' : position % 4 === 2 ? 'courtside' : 'wide' };
  if (after !== undefined) {
    // A foul has stopped play: whose it was, between the referee's raised fist and the report to the table.
    const since = gone + after - launch;
    return star && kind === 'foul' && since > 1.1 && since < 2.45 ? { view: 'close', key: star } : { view: 'wide' };
  }
  // After a basket the ball is taken out and walked up. Never while a quick break could be on.
  if (basket && (basket.big || position % 3 === 0) && seconds > 8.5 && gone > .35 && gone < 2.6) return { view: 'close', key: basket.key };
  return { view: 'wide' };
}
