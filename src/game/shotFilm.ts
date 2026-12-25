import type { CourtFrame } from './courtTape';
import type { CourtSpotId } from './courtSkills';

export type RecordedShot = {
  position: number;
  side: 'home' | 'away';
  playerId: string;
  made: boolean;
  spot?: CourtSpotId;
  release?: [number,number];
};

export type ShotReel = { shots: RecordedShot[]; start: number };

/** Keep frame positions in the full replay, not the (often sparse) feed indexes.
 * A block is recorded against the defender, but belongs on the shooter's map. */
export function shotFilm(frames: readonly CourtFrame[], side: RecordedShot['side'], shooter?: string): RecordedShot[] {
  return frames.flatMap(({ action }, position) => {
    const blocked = action.kind === 'block';
    if (!blocked && action.kind !== 'make' && action.kind !== 'miss') return [];
    const playerId = blocked ? action.secondaryId : action.playerId;
    if (!playerId || (shooter && shooter !== playerId) || (blocked ? action.side === side : action.side !== side)) return [];
    return [{ position, side, playerId, made: action.kind === 'make', spot: action.spot, ...(action.release && {release:action.release}) }];
  });
}

/** The map groups makes before misses. Link individual markers only when
 * the recording covers the whole spot, e.g. a legacy save resumed mid-game
 * can have more attempts on the map than are available to replay. */
export function markerShots(shots: RecordedShot[], made: number, attempts: number): RecordedShot[] {
  if (shots.length !== attempts) return [];
  const makes = shots.filter(shot => shot.made);
  return makes.length === made ? [...makes, ...shots.filter(shot => !shot.made)] : [];
}
