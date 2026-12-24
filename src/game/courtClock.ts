import { pauseLayout, atLine, lineLayout, playerPath, reboundCatch, releaseAt, shot, type Scene } from './courtMotion';
import { drawnScript, scriptClock } from './courtScript';
import { isPause } from './courtTape';

// How long a recorded play would really take. Routes and cues are planned on a clock that runs from 0 to 1, and the quick
// speeds play that clock evenly in a second or two. Real people need six or seven seconds to change ends, so this file
// works out the seconds behind each moment: nobody outruns a human sprint, and a shot hangs in the air as long as a shot does.
// Nothing here changes who does what, in which order or how it ends.

const steps = 80;
const metre = 28 / 928;
/** Metres a second for the quickest player in a play, and how quickly they get there from a standing start. */
const sprint = 7.2, burst = 8;

export type NaturalClock = {
  /** The whole play in seconds. */
  seconds: number;
  /** Seconds gone at a point of the play, and the point of the play after some seconds. */
  at: (t: number) => number; of: (seconds: number) => number;
  /** The same thing for an animation that runs from 0 to 1. */
  easing: string;
};

/** Seconds the whole play would last if nobody had far to run. */
function unhurried(scene: Scene) {
  const a = scene.action;
  if (!a) return 1.6;
  return a.kind === 'rebound' ? 1.2 : shot(a) ? 3.5 : 3;
}

/** A trip to the line. Nobody runs to their place for one, and every throw is given its own time. */
function lineClock(from: Scene, to: Scene): NaturalClock {
  const { walk, turns } = lineLayout(to.action!.attempts);
  let far = 0;
  for (const token of to.tokens) {
    const was = from.tokens.find(t => t.side === token.side && t.id === token.id);
    if (was) far = Math.max(far, Math.hypot(was.at[0] - token.at[0], was.at[1] - token.at[1]) * metre);
  }
  const stroll = Math.max(Math.min(5.5, Math.max(atLine.walk, far / 2.3)), (to.seconds ?? 0) - turns), seconds = stroll + turns;
  const at = (t: number) => { const p = Math.max(0, Math.min(1, t)); return p < walk ? p / walk * stroll : stroll + (p - walk) / (1 - walk) * turns; };
  const of = (gone: number) => gone <= 0 ? 0 : gone >= seconds ? 1 : gone < stroll ? gone / stroll * walk : walk + (gone - stroll) / turns * (1 - walk);
  return { seconds, at, of, easing: bend(seconds, of) };
}

/** A stopped game keeps the time of day: nothing in it is hurried or held up. */
function pauseClock(from: Scene, to: Scene): NaturalClock {
  const { seconds } = pauseLayout(from, to), of = (gone: number) => Math.max(0, Math.min(1, gone / seconds));
  return { seconds, at: t => Math.max(0, Math.min(1, t)) * seconds, of, easing: 'linear' };
}

/** For an animation whose own line runs from 0 to 1. */
const bend = (seconds: number, of: (seconds: number) => number) => `linear(${Array.from({ length: steps + 1 }, (_, i) => +of(i / steps * seconds).toFixed(5)).join(', ')})`;

function clockFor(from: Scene, to: Scene): NaturalClock {
  const script = drawnScript(from, to);
  if (script) {
    // A drawn play is directed in seconds to begin with, and fills the time it was given.
    const { of, at } = scriptClock(script), { seconds } = script;
    return { seconds, of, at: t => at(t), easing: bend(seconds, of) };
  }
  if (to.action?.kind === 'freeThrows') return lineClock(from, to);
  if (to.action && isPause(to.action)) return pauseClock(from, to);
  // From the release on, there is always time for a long shot to rise, drop and come off the ring, and after a rebound for
  // the player who took it to come down.
  const base = unhurried(to), board = to.action?.kind === 'rebound', release = board ? reboundCatch : to.action && shot(to.action) ? releaseAt(from, to) : 1;
  const flight = (board ? .5 : 1.52) / (1 - release || 1);
  const rates = Array.from({ length: steps }, (_, i) => (i + .5) / steps > release ? Math.max(base, flight) : base);
  /** Metres the fastest runner would cover in the whole play at the pace of each step. */
  const pace = rates.map(() => 0);
  if (to.action) for (const token of to.tokens) {
    const path = playerPath(token, from, to), last = path.length - 1;
    for (let i = 0; i < steps; i++) {
      const p = Math.min(last - 1, Math.floor((i + .5) / steps * path.length)), a = path[p].at, b = path[p + 1].at;
      if ((i + .5) / steps * path.length > last) continue;
      pace[i] = Math.max(pace[i], Math.hypot(b[0] - a[0], b[1] - a[1]) * metre * path.length);
    }
  }
  if (to.step) {
    // The ball comes off the ring towards whoever got it, so they are only a step or two away.
    const far = (side: string, id: string) => {
      const a = from.tokens.find(t => t.side === side && t.id === id), b = to.tokens.find(t => t.side === side && t.id === id);
      return a && b ? Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) * metre : 0;
    };
    const { side, playerId } = to.action!, taken = Math.max(.6, .4 + far(side, playerId) / 4.2), whole = Math.max(1.3, taken + .55, ...to.tokens.map(t => far(t.side, t.id) / 1.9));
    rates.forEach((_, i) => { rates[i] = (i + .5) / steps < release ? taken / release : (whole - taken) / (1 - release); });
  } else {
    let gone = 0;
    rates.forEach((rate, i) => {
      rates[i] = Math.max(rate, pace[i] / Math.min(sprint, 1 + burst * gone));
      gone += rates[i] / steps;
    });
  }
  const smooth = rates.map((_, i) => {
    let sum = 0, weight = 0;
    for (let k = -4; k <= 4; k++) if (rates[i + k] !== undefined) { sum += rates[i + k] * (5 - Math.abs(k)); weight += 5 - Math.abs(k); }
    return sum / weight;
  });
  // Asked to last longer, a play nobody recorded in full takes its time before the finish.
  const needs = smooth.reduce((sum, rate) => sum + rate, 0) / steps, early = Math.round(release * .8 * steps);
  if (to.seconds && to.seconds > needs) for (let i = 0; i < early; i++) smooth[i] += (to.seconds - needs) * steps / early;
  const total = [0];
  smooth.forEach((rate, i) => total.push(total[i] + rate / steps));
  const seconds = total[steps];
  const at = (t: number) => {
    const p = Math.max(0, Math.min(1, t)) * steps, i = Math.min(steps - 1, Math.floor(p));
    return total[i] + (total[i + 1] - total[i]) * (p - i);
  };
  const of = (gone: number) => {
    if (gone <= 0) return 0;
    if (gone >= seconds) return 1;
    let low = 0, high = steps;
    while (high - low > 1) { const middle = (low + high) >> 1; if (total[middle] <= gone) low = middle; else high = middle; }
    return (low + (gone - total[low]) / (total[high] - total[low])) / steps;
  };
  return { seconds, at, of, easing: bend(seconds, of) };
}

const known = new WeakMap<Scene, { from: Scene; clock: NaturalClock }>();
export function naturalClock(from: Scene, to: Scene): NaturalClock {
  const seen = known.get(to);
  if (seen?.from === from) return seen.clock;
  const clock = clockFor(from, to);
  known.set(to, { from, clock });
  return clock;
}
