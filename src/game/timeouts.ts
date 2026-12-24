import { BSBL_RULES, isCollegeRules, isNABLRules, quarterLength, regulationPeriods, type CompetitionRulesId } from './competitionRules';

// Timeouts, from possession engine 8. Every number here is a rule or a fixed value: nothing is drawn at random, so whether a
// rival coach is about to stop the game can be worked out from the match as it stands, before the next minute is played.

type End = 'home' | 'away';
export const timeoutTalks = {
  attack: { label: 'Draw up a play', effect: 'Better shots for the next two minutes.', line: 'The coach draws up a play.' },
  defend: { label: 'Demand stops', effect: 'Harder shots for them for the next two minutes.', line: 'The coach demands stops.' },
  steady: { label: 'Steady the team', effect: 'Half as much of each, at both ends.', line: 'The coach steadies the team.' },
} as const;
export type TimeoutTalk = keyof typeof timeoutTalks;
export type TimeoutBook = {
  /** The match minutes at which each side stopped the game. A minute is counted from tip-off. */
  used: Record<End, number[]>;
  /** Which way the game is running: points in the home side's favour, the last minute weighing most. */
  momentum: number;
  /** The coaching staff decide when to stop the game. Otherwise the manager does. */
  staff: boolean;
  /** The manager has asked for one before the next minute, and what they will say. */
  called?: TimeoutTalk;
  /** What each side was last told, and for how many more minutes it helps. */
  talks: Partial<Record<End, { talk: TimeoutTalk; left: number }>>;
};
export type DueTimeout = { side: End; talk: TimeoutTalk };

export const newTimeouts = (): TimeoutBook => ({ used: { home: [], away: [] }, momentum: 0, staff: true, talks: {} });

/** Added to a side's preparation while the talk lasts, on the scale the weekly preparation uses. */
export const talkEdge: Record<TimeoutTalk, { attack: number; defence: number }> = {
  attack: { attack: 4, defence: 0 }, defend: { attack: 0, defence: 4 }, steady: { attack: 2, defence: 2 },
};
export const talkMinutes = 2;
/** Strain everybody on both sides loses while they stand at the bench. A break between periods is worth twice as much. */
export const timeoutRest = 2;

export type MatchMoment = { rules?: CompetitionRulesId; index: number; remaining: number; total: number };

/** How many timeouts a side has left, by the rule book its league plays to.
 *  FIBA 2026, article 18: two in the first half, three in the second with no more than two of them in the last two minutes, one
 *  in each overtime, and none carried over. NCAA men 2025-26, rule 5-14.10: four in the game, three at most after half-time,
 *  one more for each overtime, unused ones kept. NBA, rule 5: seven, no more than four in the last quarter and two in its last
 *  three minutes, and two in each overtime. */
export function timeoutsLeft(used: readonly number[], { rules, index, remaining, total }: MatchMoment) {
  const length = quarterLength(rules), periods = regulationPeriods(rules), regulation = periods * length;
  const since = (minute: number) => used.filter(at => at >= minute).length;
  const last = index === periods - 1, overtime = index >= periods, begun = regulation + (index - periods) * BSBL_RULES.overtimeMinutes;
  if (isCollegeRules(rules)) {
    const early = used.filter(at => at < length).length;
    if (total < length && index === 0) return 4 - early;
    return Math.min(3, 4 - early) - since(length) + Math.max(0, index - periods + 1);
  }
  if (isNABLRules(rules)) {
    if (overtime) return 2 - since(begun);
    return Math.min(7 - used.length, last ? 4 - since(regulation - length) : 7, last && remaining <= 3 ? 2 - since(regulation - 3) : 7);
  }
  if (overtime) return 1 - since(begun);
  if (index < periods / 2) return 2 - used.length;
  return Math.min(3 - since(regulation / 2), last && remaining <= 2 ? 2 - since(regulation - 2) : 3);
}

/** A break between periods is a rest already, so the game can only be stopped while a period is being played. */
export const canCallTimeout = (book: TimeoutBook, side: End, now: MatchMoment, minutes: number) =>
  now.remaining > 0 && minutes > 0 && timeoutsLeft(book.used[side], now) > 0;

/** When a coach with nobody telling them what to do stops the game. `margin` is their own lead. */
export function coachesTimeout(book: TimeoutBook, side: End, now: MatchMoment, minutes: number, margin: number): TimeoutTalk | undefined {
  if (!canCallTimeout(book, side, now, minutes)) return undefined;
  const against = side === 'home' ? -book.momentum : book.momentum, final = now.index >= regulationPeriods(now.rules) - 1;
  // Under international rules the first half's timeouts are lost at half-time, so coaches part with the last ones more easily.
  const spare = !isNABLRules(now.rules) && !isCollegeRules(now.rules) && now.index === regulationPeriods(now.rules) / 2 - 1 && now.remaining <= 4;
  // Close and late, and the ball has to go to the right person.
  if (final && now.remaining <= 2 && margin <= 0 && margin >= -6) return 'attack';
  // The other side is running away with it. One with a break coming, or that has just had a talk, plays on.
  if (against >= (spare ? 2.5 : 4.5) && now.remaining >= 2 && !book.talks[side]) return staffTalk(now, margin);
  return undefined;
}

/** What the staff would say if the manager stopped the game now. */
export function staffTalk({ index, rules, remaining }: MatchMoment, margin: number): TimeoutTalk {
  if (index >= regulationPeriods(rules) - 1 && remaining <= 2 && margin <= 0) return 'attack';
  return margin >= 0 ? 'defend' : margin <= -12 ? 'attack' : 'steady';
}

/** What a side's run is worth to its shooting. It is small: a hot spell leans on the next few possessions and never decides them. */
export const momentumLift = (book: TimeoutBook | undefined, side: End) =>
  Math.max(-.03, Math.min(.03, (book?.momentum ?? 0) * .003)) * (side === 'home' ? 1 : -1);

/** The book once a minute has been played. */
export function afterMinute(book: TimeoutBook, due: readonly DueTimeout[], fresh: boolean, minute: number, margin: number): TimeoutBook {
  const used = { home: [...book.used.home], away: [...book.used.away] }, talks: TimeoutBook['talks'] = {};
  for (const { side } of due) used[side].push(minute);
  for (const side of ['home', 'away'] as const) {
    const given = due.find(call => call.side === side), talk = given ? { talk: given.talk, left: talkMinutes } : book.talks[side];
    if (talk && talk.left > 1) talks[side] = { ...talk, left: talk.left - 1 };
  }
  // A timeout or a break lets everybody start again.
  const carried = due.length || fresh ? 0 : book.momentum * .6;
  return { used, talks, staff: book.staff, momentum: Math.round((carried + margin) * 100) / 100 };
}

export function validTimeouts(book: unknown, total: number): book is TimeoutBook {
  const value = book as TimeoutBook | null;
  if (!value || typeof value !== 'object' || typeof value.staff !== 'boolean' || !Number.isFinite(value.momentum) || !value.talks || typeof value.talks !== 'object') return false;
  if (value.called !== undefined && !Object.hasOwn(timeoutTalks, value.called)) return false;
  return (['home', 'away'] as const).every(side => {
    const used = value.used?.[side], talk = value.talks[side];
    return Array.isArray(used) && used.every((at, i) => Number.isSafeInteger(at) && at > 0 && at < total && (!i || at > used[i - 1]))
      && (talk === undefined || (Object.hasOwn(timeoutTalks, talk?.talk) && Number.isSafeInteger(talk.left) && talk.left > 0 && talk.left <= talkMinutes));
  });
}
