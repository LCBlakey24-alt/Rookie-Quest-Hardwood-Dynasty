import { courtSpots, type CourtSpotId } from './courtSkills';
import { tacticOptions, type DefensiveStyle } from './tactics';
import { shotZones, type ShotZone } from './playerSkills';
import { rimFinishLabels, type RimFinish } from './rimFinishing';
import { usablePlay, type RecordedPlay } from './courtActions';

type Side = 'home' | 'away';
const kinds = ['make', 'miss', 'block', 'rebound', 'turnover', 'steal', 'freeThrows', 'foul', 'substitution', 'timeout'] as const;

export type CourtAction = {
  kind: typeof kinds[number];
  /** The actor's side, including the defender on blocks, steals and fouls. */
  side: Side;
  playerId: string;
  /** Opponent on a block, steal or foul. Incoming teammate on a substitution. */
  secondaryId?: string;
  handlerId?: string;
  defenderId?: string;
  assistId?: string;
  defence?: DefensiveStyle;
  zone?: ShotZone;
  spot?: CourtSpotId;
  /** How a shot at the rim was taken, made or not. Plays recorded before this existed simply lack it. */
  finish?: RimFinish;
  points?: number;
  attempts?: number;
  /** Which free throws of the trip went in, in the order they were taken. Trips recorded before this existed lack it. */
  made?: boolean[];
  offensive?: boolean;
  /** A foul called on a play that has another name: the attacker's own on a turnover, or contact on a shot that still went
   * in. `team` says whether it counts towards the team's fouls. Matches before engine 9 have neither. */
  whistle?: { by: string; team: boolean };
  /** A change the bench makes as a matter of course, not one the manager asked for or a player fouling out. */
  routine?: true;
  /** The basketball play that led here: who ran it, what the defence showed and what was chosen. Matches recorded before
   * engine 7 lack it, and so does any trip with fewer than five on a side. */
  play?: RecordedPlay;
};

/** Nobody has the ball and the clock is stopped: people come and go, or stand at the bench. */
export const isPause = ({ kind }: Pick<CourtAction, 'kind'>) => kind === 'substitution' || kind === 'timeout';

/** Each free throw of a trip: in or out. An older recording kept only the total, so there the makes are shown first, which
 * is also the only order a one-and-one allows. */
export function throwsMade(a: Pick<CourtAction, 'attempts' | 'points' | 'made'>): boolean[] {
  const taken = a.attempts ?? 0, points = Math.min(taken, a.points ?? 0);
  if (Array.isArray(a.made) && a.made.length === taken && a.made.every(shot => typeof shot === 'boolean') && a.made.filter(Boolean).length === points) return a.made;
  return Array.from({ length: taken }, (_, i) => i < points);
}

/** Who was called for a foul on this play, if anybody. */
export function foulOn(a: CourtAction): { side: Side; id: string; team: boolean } | undefined {
  if (a.kind === 'foul') return { side: a.side, id: a.playerId, team: true };
  if (a.whistle) return { side: a.kind === 'make' ? a.side === 'home' ? 'away' : 'home' : a.side, id: a.whistle.by, team: a.whistle.team };
}

/** A foul stopped the play with the ball still in the attacker's hands, whichever side the foul was on. */
export const heldUp = (a: CourtAction) => a.kind === 'foul' || (a.kind === 'turnover' && !!a.whistle);

/** Whether the ball is dropping through the ring as the action ends. Points alone cannot say: a trip to the line may score
 * and still end with a miss. */
export const endsInTheNet = (a: CourtAction) => a.kind === 'freeThrows' ? !!throwsMade(a).at(-1) : a.kind === 'make';

type Lineups = { home: string[]; away: string[] };
type Play = { index: number; action: CourtAction };
export type CourtFrame = Lineups & Play & { period: number; homeScore: number; awayScore: number;
  /** Its part of the minute, when the match is watched with the clock running. */
  beat?: ClockBeat;
  /** Who came up with the ball after a missed or blocked shot, from the event that follows. It says where the ball comes down,
   * and nothing may show it before the ball has left the ring. */
  board?: { side: 'home' | 'away'; id: string } };

/** One recorded event on the running clock. */
export type ClockBeat = {
  /** Seconds left in the period when it starts and when it ends. They are equal while the clock is stopped. */
  from: number; to: number;
  /** Seconds to wait afterwards with the clock stopped. */
  whistle: number;
};

// One set of IDs per minute, with mid-minute changes recorded inline. Absolute
// feed indexes point at the existing text, including across a legacy save resume.
export type CourtMinute = Lineups & {
  period: number; fromHome: number; fromAway: number; plays: Play[];
};
export type CourtTape = { version: 1; minutes: CourtMinute[] };

export function recordMinute(previous: CourtTape | undefined, minute: CourtMinute): CourtTape {
  const prior = previous?.version === 1 && Array.isArray(previous.minutes) ? previous.minutes : [];
  return { version: 1, minutes: [...prior, minute] };
}

const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const five = (ids: string[]) => Array.isArray(ids) && ids.length <= 5 &&
  ids.every(id => typeof id === 'string' && id.length) && new Set(ids).size === ids.length;

function validPlay(a: CourtAction, same: string[], other: string[]) {
  if (!kinds.includes(a.kind) || typeof a.playerId !== 'string') return false;
  if (a.kind === 'make') {
    if (a.points !== 2 && a.points !== 3) return false;
  } else if (a.kind === 'freeThrows') {
    if (!a.attempts || ![1,2,3].includes(a.attempts) || a.points === undefined || !count(a.points) || a.points > a.attempts) return false;
  } else if (a.points !== undefined) return false;
  if (a.defence !== undefined && !tacticOptions.defensiveStyle.includes(a.defence)) return false;
  if (a.zone !== undefined && !shotZones.includes(a.zone)) return false;
  if (a.finish !== undefined && !(a.zone === 'rim' && Object.hasOwn(rimFinishLabels, a.finish))) return false;
  if (a.spot !== undefined && !courtSpots.some(s => s.id === a.spot && s.zone === a.zone)) return false;
  if (a.whistle !== undefined && !(typeof a.whistle?.team === 'boolean' &&
    (a.kind === 'make' ? other.includes(a.whistle.by) : a.kind === 'turnover' && a.whistle.by === a.playerId))) return false;
  if (a.kind === 'timeout') return same.includes(a.playerId) && a.secondaryId === undefined;
  if (a.kind === 'substitution') {
    // A manual change is already applied at the start of the minute.
    return same.includes(a.playerId)
      ? a.secondaryId === undefined || (typeof a.secondaryId === 'string' && !!a.secondaryId && !same.includes(a.secondaryId))
      : !!a.secondaryId && same.includes(a.secondaryId);
  }
  if (a.handlerId !== undefined && !(a.kind === 'block' ? other : same).includes(a.handlerId)) return false;
  if (a.defenderId !== undefined && !other.includes(a.defenderId)) return false;
  if (a.assistId !== undefined && !same.includes(a.assistId)) return false;
  if (a.kind === 'rebound' && typeof a.offensive !== 'boolean') return false;
  if (['block', 'steal', 'foul'].includes(a.kind) && !a.secondaryId) return false;
  return same.includes(a.playerId) && (a.secondaryId === undefined || other.includes(a.secondaryId));
}

/** A play nobody can draw is left out and the event itself stays, exactly as an older recording would have it. */
function withUsablePlay(action: CourtAction, own: readonly string[], other: readonly string[]): CourtAction {
  if (action.play === undefined) return action;
  const defending = action.kind === 'block' || action.kind === 'steal' || action.kind === 'foul';
  const shoots = action.kind === 'make' || action.kind === 'miss' ? action.playerId : action.kind === 'block' || action.kind === 'foul' ? action.secondaryId : undefined;
  const drawn = ['make', 'miss', 'block'].includes(action.kind) ? action.play?.option !== undefined : ['turnover', 'steal', 'foul'].includes(action.kind);
  if (drawn && usablePlay(action.play, defending ? other : own, defending ? own : other, shoots)) return action;
  const { play: _play, ...rest } = action;
  void _play;
  return rest;
}

/** The optional tape is presentation only. Missing or unusable metadata falls
 *  back to text coverage without ever rejecting an otherwise playable save. */
export function courtFrames(tape: CourtTape | undefined, lines: readonly string[]): CourtFrame[] {
  if (tape?.version !== 1 || !Array.isArray(tape.minutes) || !Array.isArray(lines)) return [];
  const frames: CourtFrame[] = [];
  for (const minute of tape.minutes) {
    if (!minute || !count(minute.period) || !count(minute.fromHome) || !count(minute.fromAway) ||
      !five(minute.home) || !five(minute.away) || !Array.isArray(minute.plays)) return [];
    const { period, plays } = minute;
    const onCourt = { home: minute.home, away: minute.away };
    const scores = { home: minute.fromHome, away: minute.fromAway };
    const previous = frames.at(-1);
    if (previous && (period < previous.period || previous.homeScore !== scores.home || previous.awayScore !== scores.away)) return [];
    for (const play of plays) {
      if (!play || !count(play.index) || play.index <= (frames.at(-1)?.index ?? -1) || typeof lines[play.index] !== 'string') return [];
      const { index, action } = play;
      if (!action || (action.side !== 'home' && action.side !== 'away')) return [];
      const { side, playerId, secondaryId } = action;
      const own = onCourt[side];
      if (!validPlay(action, own, onCourt[side === 'home' ? 'away' : 'home'])) return [];
      if (action.kind === 'substitution' && own.includes(playerId)) {
        // A foul-out changes the lineup from this frame forward, never retroactively.
        onCourt[side] = own.flatMap(id => id !== playerId ? [id] : secondaryId ? [secondaryId] : []);
      }
      const shot = frames.at(-1);
      if (action.kind === 'rebound' && shot && shot.period === period && (['miss', 'block', 'freeThrows'].includes(shot.action.kind))) shot.board = { side, id: playerId };
      scores[side] += action.points ?? 0;
      frames.push({ index, period, ...onCourt, homeScore: scores.home, awayScore: scores.away, action: withUsablePlay(action, own, onCourt[side === 'home' ? 'away' : 'home']) });
    }
  }
  return frames;
}
