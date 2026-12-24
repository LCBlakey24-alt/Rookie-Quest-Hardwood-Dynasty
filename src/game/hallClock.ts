import type { ClockBeat } from './courtTape';
import { runningClock } from './matchClock';
import type { Code } from './officialSignals';

// The clocks in the hall, read from the same running clock as the page. They go dark rather than show a number nobody knows.

const limits: Record<Code, { full: number; again: number }> = { world: { full: 24, again: 14 }, college: { full: 30, again: 20 }, pro: { full: 24, again: 14 } };
export type HallClock = {
  /** What the game clock reads, or nothing. */
  time: string;
  /** Whole seconds left to shoot. Dark while nobody is on the attack. */
  shot?: number;
  /** The period has just run out. */
  over: boolean;
};

/** `gone` is how much of the play has run, and `shotGone` how much of it had run when the ball reached the ring or was lost.
 * `again` is a second chance after an offensive rebound. Without a beat only the minute is known. */
export function hallClock(beat: ClockBeat | undefined, code: Code, gone: number, shotGone: number, again: boolean, minute = ''): HallClock {
  if (!beat) return { time: minute, over: false };
  const long = beat.from - beat.to, run = long * gone, left = beat.from - run;
  const limit = again ? limits[code].again : limits[code].full;
  // The time a side takes to bring the ball in comes before the shot clock starts.
  const spare = Math.max(0, long * shotGone - limit + .5), shot = Math.ceil(Math.min(limit, limit - (run - spare)));
  return { time: runningClock(left), shot: long > 0 && gone < shotGone && shot > 0 && shot <= Math.ceil(left) ? shot : undefined, over: gone >= 1 && beat.to <= 0 && long > 0 };
}
