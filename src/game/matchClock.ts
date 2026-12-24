import { BSBL_RULES, quarterLength, regulationPeriods, type CompetitionRulesId } from './competitionRules';
import { attackOf } from './courtMotion';
import { isPause, type ClockBeat, type CourtAction, type CourtFrame, type CourtTape } from './courtTape';

// The engine settles a minute of basketball at a time and records what happened in order, without saying to the second when.
// To watch a match with the clock running, that minute has to be shared out: every trip up the floor gets the time a real
// one takes, and together they fill the period exactly. Nothing is added, left out or moved.

/** The shortest and longest a trip may last. Beyond the shot clock there is the time a side takes to bring the ball in. */
const quickest = 6, slowest = 28;
/** A rebound, and a second chance under the ring. */
const board = 1.3, putback = 3;

/** A steady number from 0 to 1 for an event, so the same recording always runs to the same clock. */
function chance(action: CourtAction, i: number, salt: number) {
  let hash = 2166136261 ^ salt;
  for (const letter of `${action.kind}/${action.playerId}/${i}`) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822519);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

const stopped = (action: CourtAction) => action.kind === 'freeThrows' || isPause(action);

/** What each event of a minute would like, in seconds, and how far it can bend. */
function wishes(actions: readonly CourtAction[], salt: number) {
  return actions.map((action, i) => {
    const before = actions.slice(0, i).filter(action => !isPause(action)).at(-1);
    if (stopped(action)) return { want: 0, low: 0, high: 0 };
    if (action.kind === 'rebound') return { want: board, low: board, high: board };
    const again = before && before.kind === 'rebound' && before.offensive && attackOf(before) === attackOf(action);
    const roll = chance(action, i, salt);
    if (again) return { want: putback + roll * 6, low: putback, high: 14 };
    // After a steal or a long rebound the floor is open. After a basket the ball has to come out of the net first.
    const open = before && (before.kind === 'steal' || before.kind === 'rebound');
    const early = action.kind === 'turnover' || action.kind === 'steal' || action.kind === 'foul';
    return { want: (open ? 11.5 : 15) * (.68 + roll * .64) * (early ? .85 : 1), low: open ? quickest - 1 : quickest, high: slowest };
  });
}

/** Shares one recorded minute between its events. `salt` tells one minute from another. A trip can run over the turn of a
 * minute, so what is shared goes from `start` to `end`, in seconds left. */
export function minuteClock(actions: readonly CourtAction[], salt = 0, start = 60, end = 0): ClockBeat[] {
  const minute = start - end, wants = wishes(actions, salt);
  const given = wants.map(({ want }) => want);
  // Stretch or squeeze the trips together until the minute is full. A trip that reaches its limit stays there.
  for (let round = 0; round < 12; round++) {
    const short = minute - given.reduce((sum, seconds) => sum + seconds, 0);
    if (Math.abs(short) < .001) break;
    const free = given.map((seconds, i) => short > 0 ? seconds < wants[i].high : seconds > wants[i].low);
    const share = given.reduce((sum, seconds, i) => sum + (free[i] ? seconds : 0), 0);
    if (!share) break;
    given.forEach((seconds, i) => {
      if (free[i]) given[i] = Math.max(wants[i].low, Math.min(wants[i].high, seconds + short * seconds / share));
    });
  }
  // A minute with too little or too much in it still has sixty seconds. The last resort is even-handed.
  const total = given.reduce((sum, seconds) => sum + seconds, 0);
  let left = start;
  return actions.map((action, i) => {
    const from = left;
    left = total ? Math.max(end, left - given[i] * minute / total) : left;
    return { from, to: i === actions.length - 1 && total ? end : left,
      whistle: action.kind === 'foul' || action.whistle ? 5.2 : action.kind === 'turnover' ? 1.4 : action.kind === 'freeThrows' ? .8 : 0 };
  });
}

/** Where the turn of a minute really falls: a few seconds either side, as nobody plays to the minute. Never at the ends of a period. */
function turn(period: number, left: number, length: number) {
  return left <= 0 || left >= length ? left * 60 : left * 60 + Math.round(Math.sin((period + 1) * 12.9898 + left * 78.233) * 50) / 10;
}

/** A trip that lasts longer than this would run out the shot clock, and `borrow` is how far a minute may move to avoid one. */
const easy = 23, borrow = 24;
/** Where a minute that began at `start` ends. One with too few trips in it to fill the time stops early and leaves the rest to
 * the next, and one with too many runs over. It only looks back, because the next minute may not have been played yet. */
function closing(actions: readonly CourtAction[], salt: number, start: number, usual: number, left: number) {
  if (left <= 0) return 0;
  // The last minute of a period has nobody to pass spare time on to.
  const early = Math.min(borrow, left * 8), late = Math.min(borrow, left * 20);
  const wants = wishes(actions, salt), most = wants.reduce((sum, { high }) => sum + Math.min(high, easy), 0), least = wants.reduce((sum, { low }) => sum + low, 0);
  return Math.max(left * 60 - late, Math.min(left * 60 + early, Math.max(start - most, Math.min(start - least, usual))));
}

const known = new WeakMap<CourtTape['minutes'][number], ClockBeat[]>();
/** The same recorded plays, each with its own part of the running clock. `lines` is the play-by-play they belong to. */
export function timedFrames(tape: CourtTape | undefined, frames: readonly CourtFrame[], lines: readonly string[], rules?: CompetitionRulesId): CourtFrame[] {
  const beats = new Map<number, ClockBeat>();
  let edge: { period: number; left: number; at: number } | undefined;
  for (const recorded of tape?.minutes ?? []) {
    const { plays, period } = recorded;
    // The line of every play says which minute it was in: "Q1 \u00b7 9:00".
    const left = plays.length ? Number(/ \u00b7 (\d+):00 \u00b7 /.exec(lines[plays[0].index] ?? '')?.[1]) : 0;
    if (!left) continue;
    if (!known.has(recorded)) {
      const length = period < regulationPeriods(rules) ? quarterLength(rules) : BSBL_RULES.overtimeMinutes;
      const actions = plays.map(({ action }) => action), salt = plays[0].index, start = edge?.period === period && edge.left === left ? edge.at : turn(period, left, length);
      known.set(recorded, minuteClock(actions, salt, start, closing(actions, salt, start, turn(period, left - 1, length), left - 1)));
    }
    edge = { period, left: left - 1, at: known.get(recorded)!.at(-1)!.to };
    known.get(recorded)!.forEach((beat, i) => beats.set(plays[i].index, beat));
  }
  return frames.map(frame => ({ ...frame, beat: beats.get(frame.index) }));
}

/** The play-by-play with the time each play ended, instead of the minute it was in. */
export function timedLines(lines: readonly string[], frames: readonly CourtFrame[]): string[] {
  const times = new Map(frames.map(({ index, beat }) => [index, beat]));
  const minuteOf = (line?: string) => / \u00b7 \d+:00 \u00b7 /.exec(line ?? '')?.[0];
  return lines.map((line, i) => {
    const minute = minuteOf(line);
    if (!minute) return line;
    // A coach's change has no play of its own. It belongs where the next one starts.
    let next = i;
    while (next < lines.length && !times.get(next) && minuteOf(lines[next]) === minute) next++;
    const beat = minuteOf(lines[next]) === minute ? times.get(next) : undefined;
    return beat ? line.replace(minute, ` \u00b7 ${runningClock(next === i ? beat.to : beat.from)} \u00b7 `) : line;
  });
}

/** "9:07", or tenths in the last ten seconds of a period, as arena clocks show them. */
export function runningClock(seconds: number) {
  const left = Math.max(0, seconds);
  if (left < 10) return (Math.ceil(left * 10 - 1e-6) / 10).toFixed(1);
  const whole = Math.ceil(left - 1e-6);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
