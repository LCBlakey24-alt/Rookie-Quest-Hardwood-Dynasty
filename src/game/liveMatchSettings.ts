import type { TacticalSettings } from './tactics';

export const playbackSpeeds = {
  Slow: { event: 2100, gap: 2200, grouped: 2550 },
  Medium: { event: 1150, gap: 1250, grouped: 1390 },
  Fast: { event: 380, gap: 440, grouped: 530 },
} as const;
export type PlaybackSpeed = keyof typeof playbackSpeeds;
export const playbackPreference = 'hardwood-live-playback-speed';
export function playbackSpeed(value: string | null): PlaybackSpeed {
  return value && Object.hasOwn(playbackSpeeds, value) ? value as PlaybackSpeed : 'Medium';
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
