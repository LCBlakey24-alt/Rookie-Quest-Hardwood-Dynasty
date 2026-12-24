import type { TacticalSettings } from './tactics';

export const playbackSpeeds = {
  // Each play lasts as long as its players need to run it, so `event` and `highlight` only stand in where nothing was recorded.
  'Real time': { event: 3500, highlight: 3500, hold: 300, gap: 300, skip: 200, grouped: 2550 },
  Slow:   { event: 2420, highlight: 3150, hold: 940, gap: 520, skip: 420, grouped: 2550 },
  Medium: { event: 1670, highlight: 2260, hold: 680, gap: 380, skip: 300, grouped: 1390 },
  Fast:   { event: 490,  highlight: 930,  hold: 240, gap: 140, skip: 100, grouped: 530 },
} as const;
export type PlaybackSpeed = keyof typeof playbackSpeeds;
/** With the clock running, a speed is how many times faster than life the match goes by. */
export const matchRates: Record<PlaybackSpeed, number> = { 'Real time': 1, Slow: 1.5, Medium: 2, Fast: 4 };
export const playbackPreference = 'hardwood-live-playback-speed';
/** Who decides when the player's side stops the game. */
export const timeoutPreference = 'hardwood-live-timeouts';
export function playbackSpeed(value: string | null, otherwise: PlaybackSpeed = 'Medium'): PlaybackSpeed {
  return value && Object.hasOwn(playbackSpeeds, value) ? value as PlaybackSpeed : otherwise;
}

export function displayMatchClock(remaining: number, revealed: number, total: number) {
  const seconds = remaining * 60 + (revealed < total ? 60 - Math.floor(60 * revealed / total) : 0);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export type PlanAdjustment = { attack: number; defence: number };
export const noAdjustment: PlanAdjustment = { attack: 0, defence: 0 };
export const maxAdjustment = 6;
const attackKeys = ['pace', 'offensiveFocus', 'usageFocus', 'setPlay'] as const;
const defenceKeys = ['defensiveStyle', 'reboundingFocus'] as const;

/** Compare the plan actually about to run with the last one applied, not UI edits. */
export function nextPlanAdjustment(start: TacticalSettings, previous: TacticalSettings, next: TacticalSettings,
  remaining: PlanAdjustment, familiarPlay?: TacticalSettings['setPlay']): PlanAdjustment {
  const debt = (keys: readonly (keyof TacticalSettings)[], carry: number) => {
    if (keys.every((key) => next[key] === start[key])) return 0;
    const unfamiliar = keys.filter((key) => next[key] !== previous[key] && next[key] !== start[key]
      && !(key === 'setPlay' && familiarPlay && next.setPlay === familiarPlay)).length;
    return Math.min(maxAdjustment, carry + unfamiliar * 2);
  };
  return { attack: debt(attackKeys, remaining.attack), defence: debt(defenceKeys, remaining.defence) };
}

export function recoverPlanAdjustment(value: PlanAdjustment): PlanAdjustment {
  return { attack: Math.max(0, value.attack - 1), defence: Math.max(0, value.defence - 1) };
}
export const adjustmentPrepPenalty = .6;
