import type { PlayerBoxScore } from './simulateGame';

/** A player can enter during a clock pulse without receiving credit for a full minute. */
export function appearedInBoxScore(row: PlayerBoxScore) {
  return row.minutes > 0 || row.appeared === true;
}
