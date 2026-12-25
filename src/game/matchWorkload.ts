import type { Player } from '../types/basketball';
import type { Pace } from './tactics';

export type CourtStrain = Record<string, number>;
const bounded = (value: number, max: number) => Math.max(0, Math.min(max, value));
const pregameFatigue = (player: Player) => bounded(player.fatigue ?? 0, 99);

/** Separate from persistent condition: bench time clears exertion, not the schedule debt. */
export function workRate(player: Player, pace: Pace) {
  return 1.35 + pregameFatigue(player) * .009 + (pace === 'Fast' ? .30 : pace === 'Slow' ? -.20 : 0)
    + (player.injury ? .20 : 0);
}

export function strainAfterMinute(player: Player, strain: number, minutes: number, pace: Pace) {
  return Math.round(bounded(strain + (minutes > 0 ? workRate(player, pace) : -1.7), 70) * 100) / 100;
}

/** One actual charged timeout provides a minute of rest to both sides.
 * It does not remove pre-game fatigue or add playing minutes. */
export function timeoutStrain(strain: number) { return Math.max(0,Math.round((strain-2)*100)/100); }

export function breakStrain(strain: number, halftime: boolean) {
  return Math.max(0, strain - (halftime ? 8 : 4));
}

export function courtRatingLoss(player: Player, strain: number) {
  return Math.round((Math.max(0, pregameFatigue(player) - 25) * .09 + strain * .16) * 10) / 10;
}

export function validCourtStrain(values: unknown, playerIds: ReadonlySet<string>) {
  return Boolean(values && typeof values === 'object' && !Array.isArray(values)
    && Object.entries(values).every(([id, value]) => playerIds.has(id)
      && typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 70));
}

/** Extra injury exposure is based on actual workload and time before this game, not league name. */
export function shortRestExposure(minutes: number, clearDays: number | undefined) {
  const congestion = clearDays === 0 ? .064 : clearDays === 1 ? .042 : clearDays === 2 ? .020 : 0;
  return congestion * bounded((minutes - 16) / 22, 1);
}

/** Match exertion uses the actual engine's capped strain; not a fabricated physical stamina percentage. */
export function remainingMatchEnergy(strain:number){return Math.round((1-bounded(strain,70)/70)*100);}
