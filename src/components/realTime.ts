import { naturalClock, type NaturalClock } from '../game/courtClock';
import type { Transition } from '../game/courtMotion';

const bends = typeof CSS !== 'undefined' && CSS.supports('transition-timing-function', 'linear(0, 1)');
const plain = new WeakMap<NaturalClock, NaturalClock>();

/** The clock for a play at the speed people really move. A browser too old to bend time plays it evenly, over the same seconds. */
export function realTime({ from, scene }: Transition): NaturalClock {
  const clock = naturalClock(from, scene);
  if (bends) return clock;
  if (!plain.has(clock)) {
    const { seconds } = clock;
    plain.set(clock, { seconds, at: t => t * seconds, of: s => s / seconds, easing: 'linear' });
  }
  return plain.get(clock)!;
}
