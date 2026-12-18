import type { CompetitionRulesId } from './competitionRules';
import type { CourtFrame } from './courtTape';
import { isCourtHighlight } from './courtHighlights';
import { playbackSpeeds, type PlaybackSpeed } from './liveMatchSettings';

export const coveragePreference = 'hardwood-live-court-coverage';
export type Coverage = 'highlights' | 'all';
export function courtCoverage(value: string | null): Coverage {
  return value === 'all' ? 'all' : 'highlights';
}

export function included(frame: CourtFrame, coverage: Coverage, rules?: CompetitionRulesId) {
  return coverage === 'all' || isCourtHighlight(frame, rules);
}

// Frame positions and feed indexes differ. Coaching messages have text only.
// The cursor contains presentation state only, never part of a career save.
export type CourtCursor = {
  minute: number;
  count: number;
  position: number;
  previous: number;
  inFlight: boolean;
};

export function settledCursor(minute: number, count: number, frames: CourtFrame[], coverage: Coverage, rules?: CompetitionRulesId): CourtCursor {
  let position = frames.length - 1;
  while (position >= 0 && !included(frames[position], coverage, rules)) position--;
  return { minute, count, position, previous: position - 1, inFlight: false };
}

export function movementTime(frame: CourtFrame | undefined, coverage: Coverage, speed: PlaybackSpeed) {
  const pace = playbackSpeeds[speed];
  const duration = coverage === 'highlights' ? pace.highlight : pace.event;
  // A loose ball or a whistle is shorter than an entire trip down court.
  if (frame?.action.kind === 'rebound') return Math.round(duration * .53);
  if (frame?.action.kind === 'substitution' || frame?.action.kind === 'foul') return Math.round(duration * .72);
  return duration;
}

// The engine has already resolved this minute. Expose skipped commentary and
// scores together, then stage the next selected play without revealing its
// outcome. Once its movement finishes, release that one line and its score.
export function nextCourtBeat(cursor: CourtCursor, frames: CourtFrame[], start: number, length: number,
  coverage: Coverage, speed: PlaybackSpeed, rules?: CompetitionRulesId) {
  const { count, position, inFlight } = cursor;
  const pace = playbackSpeeds[speed];
  if (inFlight) {
    return { duration: movementTime(frames[position], coverage, speed),
      next: { ...cursor, count: count + 1, inFlight: false } };
  }
  if (!frames.length) {
    // Text-only match snapshots keep their original play-by-play.
    return { duration: pace.event, next: { ...cursor, count: count + 1 } };
  }
  const first = start + count;
  const event = frames.findIndex(frame => frame.index >= first && frame.index < start + length && included(frame, coverage, rules));
  if (event < 0) return { duration: pace.hold, next: { ...cursor, count: length } };
  const duration = count > 0 ? pace.hold : pace.skip;
  return { duration, next: { ...cursor, count: frames[event].index - start,
    previous: position, position: event, inFlight: true } };
}
