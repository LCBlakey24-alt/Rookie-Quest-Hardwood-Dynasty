import { useLayoutEffect, useRef } from 'react';
import type { NaturalClock } from '../game/courtClock';

// Keep the current moment of a movement (or of the hold after it) across a pause, a speed change or a parent redraw. The
// game clock advances only in the caller. A play in real time does not run evenly, so `clock` says where its moments fall.
export function usePlayClock(step: string, playing: boolean, duration: number, onFinish: () => void, clock?: NaturalClock) {
  const moment = useRef(0);
  const finish = useRef(onFinish);
  useLayoutEffect(() => { finish.current = onFinish; });
  useLayoutEffect(() => { moment.current = 0; }, [step]);
  useLayoutEffect(() => {
    if (!playing) return;
    const start = performance.now(), gone = clock ? clock.at(moment.current) / clock.seconds : moment.current;
    const timer = window.setTimeout(() => finish.current(), duration * (1 - gone));
    return () => {
      window.clearTimeout(timer);
      const share = duration ? Math.min(1, gone + (performance.now() - start) / duration) : 1;
      moment.current = clock ? clock.of(share * clock.seconds) : share;
    };
  }, [step, playing, duration, clock]);
}
