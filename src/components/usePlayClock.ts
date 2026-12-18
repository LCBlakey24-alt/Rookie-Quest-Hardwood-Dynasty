import { useLayoutEffect, useRef } from 'react';

// Keep a fraction of the current movement (or the hold after it) across a pause,
// speed change, or parent redraw. The game clock advances only in the caller.
export function usePlayClock(step: string, playing: boolean, duration: number, onFinish: () => void) {
  const progress = useRef(0);
  const finish = useRef(onFinish);
  useLayoutEffect(() => { finish.current = onFinish; });
  useLayoutEffect(() => { progress.current = 0; }, [step]);
  useLayoutEffect(() => {
    if (!playing) return;
    const start = performance.now();
    const timer = window.setTimeout(() => finish.current(), duration * (1 - progress.current));
    return () => {
      window.clearTimeout(timer);
      progress.current = Math.min(1, progress.current + (performance.now() - start) / duration);
    };
  }, [step, playing, duration]);
}
