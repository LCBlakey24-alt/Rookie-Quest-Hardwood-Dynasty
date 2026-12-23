import { useEffect, useState } from 'react';
import { runningClock } from '../game/matchClock';
import type { ClockBeat } from '../game/courtTape';

/** The game clock of a match watched as it runs. It ticks with the play on the floor and stops at every whistle. */
export function RunningClock({ beat, moving, ticking, gone }: {
  beat: ClockBeat; moving: boolean; ticking: boolean; gone: () => number;
}) {
  const now = runningClock(moving ? beat.from + (beat.to - beat.from) * gone() : beat.to);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!ticking || !moving) return;
    const timer = window.setInterval(() => tick(n => n + 1), 100);
    return () => window.clearInterval(timer);
  }, [ticking, moving]);
  return <strong className="running-clock" aria-label={`${now} on the game clock`}>{now}</strong>;
}
