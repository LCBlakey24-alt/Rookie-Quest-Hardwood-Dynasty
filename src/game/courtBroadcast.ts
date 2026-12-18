import { hash } from './clubVisuals';
import type { CourtFrame } from './courtTape';
import { isCourtHighlight } from './courtHighlights';
import type { CompetitionRulesId } from './competitionRules';

export const cameraPreference = 'hardwood-court-camera';
export const courtCameras = { tactical:'Overhead', broadcast:'Sideline', corner:'Corner' };

export function courtCamera(value: string | null) {
  return value === 'tactical' || value === 'corner' ? value : 'broadcast';
}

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
