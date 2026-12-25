import { hash } from './clubVisuals';
import type { CourtFrame } from './courtTape';
import { isCourtHighlight } from './courtHighlights';
import type { CompetitionRulesId } from './competitionRules';

export const cameraPreference = 'hardwood-court-camera';
export const courtCameras = { tactical:'Overhead', broadcast:'Sideline', corner:'Corner' };
/** Down among the players, where only the 3D court has anything to show. The first one cuts between them as a broadcast does. */
export const closeCameras = { television:'TV broadcast', courtside:'Courtside', basket:'Under the basket', reverse:'Reverse sideline', backboard:'Backboard' };
export type CourtCamera = keyof typeof courtCameras | keyof typeof closeCameras;

export function courtCamera(value: string | null): CourtCamera {
  return value && (Object.hasOwn(courtCameras, value) || Object.hasOwn(closeCameras, value)) ? value as CourtCamera : 'television';
}
/** The flat court shows the sideline to anyone who last watched 3D from close up. Their choice is kept for next time. */
export const flatCamera = (camera: CourtCamera) => Object.hasOwn(closeCameras, camera) ? 'broadcast' : camera;

// A stable visual signature follows the player through a transfer, a name
// change and an archive replay. It has no bearing on ratings or outcomes.
const gestures = ['salute','pump','point','flex','spread','double'] as const;
export type Gesture = typeof gestures[number];

export function playerSignature(playerId: string) {
  const seed = hash('court-gesture:'+playerId);
  return {
    gesture:gestures[seed % gestures.length],
    mirror:(seed & 8) !== 0,
    cadence:((seed >> 5) & 31)/31,
  };
}

export function courtReaction(frame: CourtFrame | undefined, pending: boolean, rules?: CompetitionRulesId) {
  if (!frame || pending) return;
  const { action } = frame;
  const { kind, side, playerId, points } = action;
  const stop = kind === 'block' || kind === 'steal';
  if (!points && !stop) return;
  const big = isCourtHighlight(frame,rules);
  // The bench can applaud a live turnover. Keep the ball carrier's hands
  // on the ball and reserve the individual poses for made field goals.
  const star = kind === 'make' && big ? playerSignature(playerId) : undefined;
  return { side, playerId, star, big, label:points ? '+'+points : kind === 'block' ? 'BLOCK' : 'STEAL' };
}

export type Reaction = ReturnType<typeof courtReaction>;
