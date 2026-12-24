import type { CompetitionRulesId } from './competitionRules';
import { heldUp, isPause, type CourtFrame } from './courtTape';
import { isCourtHighlight } from './courtHighlights';
import { matchRates, playbackSpeeds, type PlaybackSpeed } from './liveMatchSettings';

export const coveragePreference = 'hardwood-live-court-coverage';
/** The whole match with the clock running, every play one after another, or only the key ones. */
export type Coverage = 'match' | 'all' | 'highlights';
export function courtCoverage(value: string | null): Coverage {
  return value === 'all' || value === 'match' ? value : 'highlights';
}

export function included(frame: CourtFrame, coverage: Coverage, rules?: CompetitionRulesId) {
  return coverage !== 'highlights' || isCourtHighlight(frame, rules);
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

/** How long to stay on a finished play before the next one starts. In real time a rebound follows its miss at once. */
export function rest(shown: CourtFrame | undefined, next: CourtFrame | undefined, follows: boolean, coverage: Coverage, speed: PlaybackSpeed) {
  // With the clock running, play goes straight on unless a whistle stopped it.
  if (coverage === 'match') return (shown?.beat?.whistle ?? 0) * 1000 / matchRates[speed];
  const { hold } = playbackSpeeds[speed];
  if (speed !== 'Real time' || !shown) return hold;
  if (next && !follows) return 1100;
  if (next?.action.kind === 'rebound') return 0;
  return ['make', 'freeThrows'].includes(shown.action.kind) ? 900 : hold;
}

/** Roughly how many minutes a whole match takes to watch. */
export function watchingMinutes(coverage: Coverage, speed: PlaybackSpeed, played: number) {
  // With the clock running, free throws, changes, timeouts and whistles add about a quarter to the clock itself.
  if (coverage === 'match') return Math.max(1, Math.round(played * 1.25 / matchRates[speed]));
  // Measured over whole recorded matches: plays in each minute of the game, and how long a real play and the rest after it last.
  const all = coverage === 'all', pace = playbackSpeeds[speed], { hold } = pace;
  const each = speed === 'Real time' ? all ? 7100 : 7350 : (all ? pace.event * .8 : pace.highlight) + hold;
  return Math.max(1, Math.round(played * ((all ? 8.9 : 1.95) * each + pace.gap + pace.skip) / 60000));
}

/** `real` is how long the play takes at the speed people move, where that is what someone asked to see. */
export function movementTime(frame: CourtFrame | undefined, coverage: Coverage, speed: PlaybackSpeed, real?: number) {
  if (real !== undefined && coverage === 'match') return Math.round(real * 1000 / matchRates[speed]);
  if (real !== undefined && speed === 'Real time') return Math.round(real * 1000);
  const pace = playbackSpeeds[speed];
  const duration = coverage === 'highlights' ? pace.highlight : pace.event;
  // Long enough to see both sides reach their coaches.
  if (frame?.action.kind === 'timeout') return Math.round(duration * 1.5);
  // A loose ball or a whistle is shorter than an entire trip down court.
  if (frame?.action.kind === 'rebound') return Math.round(duration * .53);
  if (frame && isPause(frame.action) || frame && heldUp(frame.action)) return Math.round(duration * .72);
  return duration;
}

// The engine has already resolved this minute. Expose skipped commentary and
// scores together, then stage the next selected play without revealing its
// outcome. Once its movement finishes, release that one line and its score.
export function nextCourtBeat(cursor: CourtCursor, frames: CourtFrame[], start: number, length: number,
  coverage: Coverage, speed: PlaybackSpeed, rules?: CompetitionRulesId, real?: number) {
  const { count, position, inFlight } = cursor;
  const pace = playbackSpeeds[speed];
  if (inFlight) {
    return { duration: movementTime(frames[position], coverage, speed, real),
      next: { ...cursor, count: count + 1, inFlight: false } };
  }
  if (!frames.length) {
    // Text-only match snapshots keep their original play-by-play.
    return { duration: pace.event, next: { ...cursor, count: count + 1 } };
  }
  const first = start + count;
  const event = frames.findIndex(frame => frame.index >= first && frame.index < start + length && included(frame, coverage, rules));
  // What is left of the minute is only words. With the clock running, the wait for a whistle comes once, at the end of the minute.
  if (event < 0) return { duration: coverage === 'match' ? 0 : rest(frames[position], undefined, false, coverage, speed), next: { ...cursor, count: length } };
  const duration = count > 0 ? rest(frames[position], frames[event], event === position + 1, coverage, speed) : coverage === 'match' ? 0 : pace.skip;
  return { duration, next: { ...cursor, count: frames[event].index - start,
    previous: position, position: event, inFlight: true } };
}
