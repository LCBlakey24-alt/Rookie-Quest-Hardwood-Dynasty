import { recordMinute, type CourtAction, type CourtMinute, type CourtTape } from './courtTape';
import { normaliseWorkload, workloadLimit, type FixtureWorkload, type WorkloadException } from './fixtureWorkload';
import { newPersonalFouls, newTeamFouls, personalFoulLimit, playerFoulCount, teamFoulBucket, validPersonalFouls, validTeamFouls, type LivePersonalFouls, type LiveTeamFouls, type PersonalFoulWindow } from './liveTeamFouls';
import { BSBL_RULES, NABL_RULES, isCollegeRules, regulationPeriods, isNABLRules, usesCompetitionClock, quarterLength, type CompetitionRulesId } from './competitionRules';
import { adjustmentPrepPenalty, maxAdjustment, nextPlanAdjustment, noAdjustment, recoverPlanAdjustment, type PlanAdjustment } from './liveMatchSettings';
import { detailedSkills } from './courtSkills';
import { physicalProfile } from './physicalProfile';
import { mergePlaybookReports } from './playbookReport';
import { mergeImpact } from './playerImpact';
import { playerSkills } from './playerSkills';
import { isPossessionEngine, playPossessionPeriod } from './possessionEngine';
import { assembleMatchResult, combineBoxScores, type MatchAtBreak, type MatchPeriod } from './simulateGame';
import { breakStrain, strainAfterMinute, validCourtStrain, type CourtStrain } from './matchWorkload';
import type { TacticalSettings } from './tactics';
import { afterMinute, canCallTimeout, coachesTimeout, momentumLift, newTimeouts, talkEdge, timeoutRest, timeoutTalks, validTimeouts, type DueTimeout, type TimeoutBook, type TimeoutTalk } from './timeouts';

type End = 'home' | 'away';
type Side = MatchAtBreak[End];
export type LiveQuarter = MatchPeriod & { minutes: number };
type MinuteEvent = { line: string; side?: End; points?: number };
export type LiveMinute = { fromHome: number; fromAway: number; events: MinuteEvent[] };
export type LiveReplay = { periods: number; lines: string[]; court?: CourtTape };

export function revealedScore(minute: LiveMinute, count: number) {
  const score = { home: minute.fromHome, away: minute.fromAway };
  for (const { side, points } of minute.events.slice(0, count)) if (side && points) score[side] += points;
  return score;
}

export function discardOlderLiveReplay(game: ReturnType<typeof assembleMatchResult>) {
  if (!game.liveReplay) return game;
  const { liveReplay, ...summary } = game;
  return { ...summary, playByPlay: game.playByPlay ?? [`Final · ${game.homeScore}–${game.awayScore}`] };
}

export type LiveCoaching = {
  sides: End;
  rules?: CompetitionRulesId;
  nablPenalty?: { period: number; counts: Record<End, number>; late: Record<End, number> };
  periods: LiveQuarter[];
  tactics: TacticalSettings;
  manualFive: string[] | null;
  workloadOverride?: FixtureWorkload;
  workloadExceptions?: WorkloadException[];
  strain?: Record<End, CourtStrain>;
  starters: Record<End, string[]>;
  feed: string[];
  court?: CourtTape;
  lastMinute?: LiveMinute;
  teamFouls?: LiveTeamFouls;
  personalFouls?: LivePersonalFouls;
  adjustment?: PlanAdjustment;
  appliedPlan?: { five: string[]; manual: boolean; tactics: TacticalSettings };
  /** Who finished the last minute on the floor. Engine 8 keeps them on for a stint. Matches begun before it lack this. */
  onCourt?: Record<End, string[]>;
  /** Timeouts, and which way the game is running. Matches begun before engine 8 lack it and have neither. */
  timeouts?: TimeoutBook;
  /** Who won the last jump ball and who has the ball next. Matches begun before engine 9 lack it, and there the home side always started. */
  ball?: { tip: End; next: End };
};

const blank = (): LiveQuarter => ({ homeScore: 0, awayScore: 0, homeBoxScore: [], awayBoxScore: [], minutes: 0 });
const box = (side: End) => side === 'home' ? 'homeBoxScore' : 'awayBoxScore';
const permitted = (side: Side) => {
  const healthy = side.team.roster.filter((p) => !p.injury);
  return healthy.length >= 5 ? healthy : side.team.roster;
};

export function liveTime(live: LiveCoaching) {
  const index = live.periods.length - 1;
  const minutes = live.periods[index].minutes;
  const remaining = (index < regulationPeriods(live.rules) ? quarterLength(live.rules) : BSBL_RULES.overtimeMinutes) - minutes;
  const total = live.periods.reduce((sum, p) => sum + p.minutes, 0);
  const home = live.periods.reduce((score, p) => score + p.homeScore, 0);
  const away = live.periods.reduce((score, p) => score + p.awayScore, 0);
  return { index, remaining, total, home, away, finished: !remaining && index >= regulationPeriods(live.rules) - 1 && home !== away };
}

export const foulOutAt = (live: LiveCoaching) => isNABLRules(live.rules) ? NABL_RULES.personalFoulLimit : personalFoulLimit;

export const livePeriodLabel = (i: number, rules?: CompetitionRulesId) => {
  const periods = regulationPeriods(rules);
  return i < periods ? `${isCollegeRules(rules) ? 'H' : 'Q'}${i + 1}` : `OT${i - periods + 1}`;
};

export function activeWorkload(match: MatchAtBreak, live: LiveCoaching, end: End): FixtureWorkload | undefined {
  const plan = match[end].workload;
  if (plan === undefined) return undefined;
  return end === live.sides && live.workloadOverride !== undefined ? live.workloadOverride : plan;
}

export function liveMinutesPlayed(live: LiveCoaching, end: End) {
  const played = new Map<string, number>();
  for (const period of live.periods) for (const row of period[box(end)]) played.set(row.playerId, (played.get(row.playerId) ?? 0) + row.minutes);
  return played;
}

const moment = (live: LiveCoaching) => ({ ...liveTime(live), rules: live.rules });

/** Who stops the game before the next minute, and what they tell their players. It depends on nothing but the match so far. */
export function dueTimeouts(match: MatchAtBreak, live: LiveCoaching): DueTimeout[] {
  const book = live.timeouts;
  if (!book || (match.engineVersion ?? 0) < 8) return [];
  const now = moment(live), minutes = live.periods.at(-1)!.minutes;
  if (now.finished) return [];
  return (['home', 'away'] as const).flatMap((side): DueTimeout[] => {
    const talk = side === live.sides && !book.staff ? canCallTimeout(book, side, now, minutes) ? book.called : undefined
      : coachesTimeout(book, side, now, minutes, side === 'home' ? now.home - now.away : now.away - now.home);
    return talk ? [{ side, talk }] : [];
  });
}

/** The manager asks for a timeout before the next minute, changes what they will say, or takes the request back. */
export function callTimeout(match: MatchAtBreak, live: LiveCoaching, talk: TimeoutTalk | null): LiveCoaching {
  const book = live.timeouts;
  if (!book || book.staff) return live;
  const { called: _called, ...rest } = book;
  void _called;
  if (!talk) return book.called ? { ...live, timeouts: rest } : live;
  return canCallTimeout(book, live.sides, moment(live), live.periods.at(-1)!.minutes) && Object.hasOwn(timeoutTalks, talk) ? { ...live, timeouts: { ...rest, called: talk } } : live;
}

/** Who decides when the manager's side stops the game. */
export function setTimeoutCaller(live: LiveCoaching, staff: boolean): LiveCoaching {
  if (!live.timeouts || live.timeouts.staff === staff) return live;
  const { called: _called, ...rest } = live.timeouts;
  void _called;
  return { ...live, timeouts: { ...rest, staff } };
}

function managedMinute(match: MatchAtBreak, live: LiveCoaching, end: End, ordered: string[]) {
  const plan = activeWorkload(match, live, end);
  if (!plan) return undefined;
  const time = liveTime(live);
  const regulation = regulationPeriods(live.rules) * quarterLength(live.rules);
  const horizon = time.total < regulation ? regulation - time.total : time.remaining || BSBL_RULES.overtimeMinutes;
  const played = liveMinutesPlayed(live, end);
  const players = new Map(match[end].team.roster.map((p) => [p.id,p]));
  const left = (id: string) => Math.max(0, workloadLimit(players.get(id)!, plan) - (played.get(id) ?? 0));
  const available = ordered.filter((id) => left(id) > 0);
  // Taking a capped player off is unsafe only if it consumes enough future
  // available capacity to leave the rotation short. Select enough long-minute
  // players to preserve a feasible five per remaining minute.
  const protectedIds = available.filter((id) => left(id) >= horizon);
  const slack = available.reduce((sum, id) => sum + Math.min(left(id), horizon), 0) - 5 * horizon;
  const required = Math.max(0, Math.min(5, protectedIds.length, protectedIds.length - Math.max(0, slack)));
  const requiredIds = new Set(protectedIds.slice(0, required));
  const emergency = ordered.filter((id) => !available.includes(id)).sort((a,b) => {
    const risk = (id: string) => {
      const p = players.get(id)!;
      return p.injury?.severity === 'Major' ? 5 : p.injury && !p.injury.medical ? 4 : p.injury ? 3 : plan[id] === 0 ? 2 : 1;
    };
    return risk(a) - risk(b) || (played.get(a) ?? 0) - (played.get(b) ?? 0);
  });
  const five = ordered.filter((id) => requiredIds.has(id));
  for (const id of [...available, ...emergency]) if (five.length < 5 && !five.includes(id)) five.push(id);
  return { available, five, emergency, isValid: (ids: string[]) =>
    ids.length === 5 && new Set(ids).size === 5 && ids.every((id) => available.includes(id))
      && ids.filter((id) => protectedIds.includes(id)).length >= required };
}

export function eligibleLivePlayers(match: MatchAtBreak, live: LiveCoaching) {
  const own = match[live.sides];
  const ordered = liveRotationOrder(match, live, live.sides);
  const use = managedMinute(match, live, live.sides, ordered);
  const ids = new Set(use ? [...use.available, ...use.five] : ordered);
  return own.team.roster.filter((p) => ids.has(p.id));
}

/** From engine 8 nobody is taken off until somebody on the bench is this many minutes further behind their share than they
 * are, and a coach looks at the bench at the start of a period, every second minute after it and at a timeout. Before it the five furthest
 * behind played each minute, which changed about three of them every minute. */
const stintMargin = 2;

function liveRotationOrder(match: MatchAtBreak, live: LiveCoaching, end: End) {
  const side = match[end];
  const ids = new Set((side.workload === undefined ? permitted(side) : side.team.roster).map((p) => p.id));
  const played = liveMinutesPlayed(live, end);
  const { total } = liveTime(live);
  const staying = (match.engineVersion ?? 0) >= 8 ? live.onCourt?.[end] : undefined, settled = live.periods.at(-1)!.minutes % 2 === 1 && !dueTimeouts(match, live).length
    // A second overtime starts after five minutes of the first, which is an odd number and still a new period.
    && !((match.engineVersion ?? 0) >= 9 && !liveTime(live).remaining);
  const priority = (entry: Side['rotation'][number]) =>
    (entry.minutes / (regulationPeriods(live.rules) * quarterLength(live.rules))) * (total + 1) - (played.get(entry.playerId) ?? 0) + (!total && entry.isStarter ? 5 : 0)
    + (staying?.includes(entry.playerId) ? settled ? 1000 : stintMargin : 0);
  return side.rotation.filter(({ playerId }) => ids.has(playerId) && playerFoulCount(live.personalFouls, end, playerId) < foulOutAt(live))
    .sort((a, b) => priority(b) - priority(a)).map((p) => p.playerId);
}

export function setLiveWorkload(match: MatchAtBreak, live: LiveCoaching, next: FixtureWorkload): LiveCoaching {
  if (liveTime(live).finished || match[live.sides].workload === undefined) return live;
  const regulation = regulationPeriods(live.rules) * quarterLength(live.rules);
  const workloadOverride = normaliseWorkload(next, match[live.sides].team, Math.max(regulation, liveTime(live).total));
  const played = liveMinutesPlayed(live, live.sides);
  const plan = activeWorkload(match, live, live.sides) ?? {};
  if (Object.entries(workloadOverride).some(([id, cap]) =>
      plan[id] !== cap && cap < (played.get(id) ?? 0))) return live;
  return { ...live, workloadOverride, manualFive: null };
}

export function liveStrainForNextMinute(live: LiveCoaching, end: End): CourtStrain {
  const strain = live.strain?.[end] ?? {};
  const time = liveTime(live);
  if (time.finished || time.remaining) return strain;
  const halftime = time.index + 1 === regulationPeriods(live.rules) / 2;
  return Object.fromEntries(Object.entries(strain).map(([id, value]) => [id, breakStrain(value, halftime)]));
}

export function selectLiveFive(match: MatchAtBreak, live: LiveCoaching, end: End) {
  const ordered = liveRotationOrder(match, live, end);
  const managed = managedMinute(match, live, end, ordered);
  if (end === live.sides && live.manualFive && (!managed || managed.isValid(live.manualFive))) return live.manualFive;
  return managed?.five ?? ordered.slice(0, 5);
}

export function startLiveCoaching(match: MatchAtBreak, sides: End): LiveCoaching {
  return { sides, periods: [blank()], tactics: match[sides].tactics, manualFive: null, starters: { home: [], away: [] }, feed: [], adjustment: noAdjustment,
    ...((match.engineVersion ?? 0) >= 8 ? { timeouts: newTimeouts() } : {}),
    ...((isNABLRules(match.competitionRulesId) || isCollegeRules(match.competitionRulesId)) ? { rules: match.competitionRulesId } : {}),
    ...(usesCompetitionClock(match.competitionRulesId) ? { teamFouls: newTeamFouls(), personalFouls: newPersonalFouls() } : {}) };
}

export function setLiveFive(match: MatchAtBreak, live: LiveCoaching, five: string[] | null): LiveCoaching {
  if (liveTime(live).finished) return live;
  if (five && (five.length !== 5 || new Set(five).size !== 5 || !five.every((id) => eligibleLivePlayers(match, live).some((p) => p.id === id)))) return live;
  const managed = managedMinute(match, live, live.sides, liveRotationOrder(match, live, live.sides));
  if (five && managed && !managed.isValid(five)) return live;
  return { ...live, manualFive: five };
}

const paceWeight = { Slow: -5, Balanced: 0, Fast: 5 };

const across = (end: End): End => end === 'home' ? 'away' : 'home';
/** The taller, springier jumper is more likely to win a jump ball, never certain to. */
function jumpBall(match: MatchAtBreak, fives: Record<End, string[]>, rng: () => number): End {
  const reach = (end: End) => Math.max(0, ...match[end].team.roster.filter((p) => fives[end].includes(p.id)).map((p) => {
    const body = physicalProfile(p, detailedSkills(p, playerSkills(p)));
    return body.reach + body.standingJump * .5;
  }));
  return rng() < Math.max(.25, Math.min(.75, .5 + (reach('home') - reach('away')) * .015)) ? 'home' : 'away';
}

/** Who starts a period. The world game and each college half take turns after the opening tip. In North America's league the
 * side that lost the tip has the second and third quarters, and the winner the fourth. There and in college an overtime has
 * a jump ball of its own. */
function periodStart(match: MatchAtBreak, live: LiveCoaching, index: number, fives: Record<End, string[]>, rng: () => number): { tip: End; next: End; jumped: boolean } {
  const { rules, ball } = live, pro = isNABLRules(rules);
  if (!index || !ball || ((pro || isCollegeRules(rules)) && index >= regulationPeriods(rules))) {
    const tip = jumpBall(match, fives, rng);
    return { tip, next: tip, jumped: true };
  }
  return { tip: ball.tip, next: (pro ? index === 3 : index % 2 === 0) ? ball.tip : across(ball.tip), jumped: false };
}

function addBox(match: MatchAtBreak, current: LiveQuarter, part: MatchPeriod) {
  const impact = mergeImpact(current.impact, part.impact);
  const playbook = mergePlaybookReports(current.playbook, part.playbook);
  return {
    ...(impact ? { impact } : {}),
    ...(playbook ? { playbook } : {}),
    ...(part.nextImpactLoss ? { nextImpactLoss: part.nextImpactLoss } : {}),
    minutes: current.minutes + 1,
    homeScore: current.homeScore + part.homeScore, awayScore: current.awayScore + part.awayScore,
    homeBoxScore: combineBoxScores(current.homeBoxScore, part.homeBoxScore, [], match.home.rotation),
    awayBoxScore: combineBoxScores(current.awayBoxScore, part.awayBoxScore, [], match.away.rotation),
  };
}

export function previewLiveAdjustment(match: MatchAtBreak, live: LiveCoaching) {
  // Explaining the plan is what a timeout is for, and both coaches get to.
  if (!live.adjustment || dueTimeouts(match, live).length) return noAdjustment;
  const side = match[live.sides];
  return nextPlanAdjustment(side.tactics, live.appliedPlan?.tactics ?? side.tactics, live.tactics,
    live.adjustment, side.preparation?.playCoach?.preferredPlay);
}

export function tickLiveCoaching(match: MatchAtBreak, state: LiveCoaching, rng: () => number, silent = false): LiveCoaching {
  const time = liveTime(state);
  if (time.finished) return state;
  if ((match.engineVersion ?? 0) >= 6 && match.home.form === undefined) {
    // Engine 6 draws tonight's team shooting touch from the shared possession
    // stream on the first minute, so Quick Sim and Coach Live consume the same
    // draws and reconcile exactly. The values live on the fixture snapshot, so
    // a paused match resumes with the touch it tipped off with.
    match.home.form = (rng() + rng() - 1) * .05;
    match.away.form = (rng() + rng() - 1) * .05;
  }
  const periods = [...state.periods];
  if (!time.remaining) periods.push(blank());
  const index = periods.length - 1;
  const homeFive = selectLiveFive(match, state, 'home');
  const awayFive = selectLiveFive(match, state, 'away');
  const benchOrder = (end: End) => {
    const order = liveRotationOrder(match, state, end);
    return managedMinute(match, state, end, order)?.available ?? order;
  };
  const reserve = (end: End) => managedMinute(match, state, end, liveRotationOrder(match, state, end))?.emergency ?? [];
  const manualApplied = state.manualFive !== null && state.manualFive === (state.sides === 'home' ? homeFive : awayFive);
  const due = dueTimeouts(match, state), talkFor = (end: End) => due.find(({ side }) => side === end)?.talk ?? state.timeouts?.talks[end]?.talk;
  // A run counts for nothing once everybody has stood at the bench.
  const lift = due.length || !time.remaining ? undefined : state.timeouts;
  const rested = (strain: CourtStrain): CourtStrain => due.length ? Object.fromEntries(Object.entries(strain).map(([id, value]) => [id, Math.max(0, value - timeoutRest)])) : strain;
  const strainAtTip = match.onCourtFatigue ? {
    home: rested(liveStrainForNextMinute(state, 'home')), away: rested(liveStrainForNextMinute(state, 'away')),
  } : undefined;
  const starters = time.total ? state.starters : { home: homeFive, away: awayFive };
  const adjustment = previewLiveAdjustment(match, state);
  const useSide = (end: End, five: string[]): Side => {
    const learning = end === state.sides ? adjustment : noAdjustment, talk = talkFor(end), told = talk ? talkEdge[talk] : { attack: 0, defence: 0 };
    return {
    ...match[end],
    ...(lift?.momentum ? { form: (match[end].form ?? 0) + momentumLift(lift, end) } : {}),
    ...(strainAtTip ? { strain: strainAtTip[end] } : {}),
    tactics: end === state.sides ? state.tactics : match[end].tactics,
    ...(learning.attack || learning.defence || talk ? {
      preparation: {
        ...match[end].preparation,
        attack: (match[end].preparation?.attack ?? 0) + told.attack - learning.attack * adjustmentPrepPenalty,
        defence: (match[end].preparation?.defence ?? 0) + told.defence - learning.defence * adjustmentPrepPenalty,
      },
    } : {}),
    rotation: match[end].rotation.map((p) => ({
      ...p, minutes: Number(five.includes(p.playerId)), isStarter: starters[end].includes(p.playerId),
    })),
    };
  };
  const home = useSide('home', homeFive);
  const away = useSide('away', awayFive);
  const mark = `${livePeriodLabel(index, state.rules)} · ${(index < regulationPeriods(state.rules) ? quarterLength(state.rules) : BSBL_RULES.overtimeMinutes) - periods[index].minutes}:00`;
  const events: MinuteEvent[] = [];
  // Only live tip-offs own an animated replay. Older match snapshots with
  // a pre-simulated first half have no corresponding possession feed.
  const plays: CourtMinute['plays'] | undefined = !silent && !match.firstHalf?.homeBoxScore?.length ? [] : undefined;
  const report = (event: MinuteEvent, action?: CourtAction) => {
    if (action) plays?.push({ index: state.feed.length + events.length, action });
    events.push(event);
  };
  const appliedPlan = { five: state.sides === 'home' ? homeFive : awayFive, manual: manualApplied, tactics: state.tactics };
  if (!silent) {
    due.forEach(({ side, talk }, i) => {
      const five = side === 'home' ? homeFive : awayFive;
      // Two coaches with the same idea stop the game once.
      report({ line: `${mark} · Timeout, ${match[side].team.name}. ${timeoutTalks[talk].line}` }, i || !five.length ? undefined : { kind: 'timeout', side, playerId: five[0] });
    });
    const prior = state.appliedPlan;
    const own = match[state.sides];
    const oldTactics = prior?.tactics ?? own.tactics;
    const oldFive = prior?.five ?? (time.total ? appliedPlan.five : selectLiveFive(match, { ...state, manualFive: null }, state.sides));
    const players = (ids: string[]) => ids.map((id) => own.team.roster.find((p) => p.id === id)?.name ?? id).join(', ');
    const out = oldFive.filter((id) => !appliedPlan.five.includes(id));
    const entering = appliedPlan.five.filter((id) => !oldFive.includes(id));
    const manual = appliedPlan.manual && entering.length > 0;
    // Everybody who changes does it in the same stoppage, and at a timeout that is the timeout.
    let shown = due.length > 0;
    if (manual) {
      report({ line: `${mark} · Coaching change: ${players(entering)} in; ${players(out)} out.` },
        out.length && !shown ? { kind: 'substitution', side: state.sides, playerId: out[0], secondaryId: entering[0] } : undefined);
      shown ||= out.length > 0;
    }
    // From engine 8 players stay on for a stint, so the bench's own changes are worth telling. Between periods nobody sees them.
    const routine = time.remaining && state.onCourt ? (['home', 'away'] as const).filter(end => !(manual && end === state.sides)).flatMap(end => {
      const was = state.onCourt![end], five = end === 'home' ? homeFive : awayFive, on = five.filter(id => !was.includes(id)), off = was.filter(id => !five.includes(id));
      return on.length && off.length ? [{ end, on, off }] : [];
    }) : [];
    if (routine.length) {
      const named = (end: End, ids: string[]) => ids.map(id => match[end].team.roster.find(p => p.id === id)?.name ?? id).join(', ');
      report({ line: `${mark} · ${routine.map(({ end, on, off }) => `${match[end].team.name}: ${named(end, on)} on for ${named(end, off)}`).join('. ')}.` },
        shown ? undefined : { kind: 'substitution', side: routine[0].end, playerId: routine[0].off[0], secondaryId: routine[0].on[0], routine: true });
    }
    if (Boolean(prior?.manual) !== appliedPlan.manual) events.push({ line: `${mark} · Coaching change: ${appliedPlan.manual ? 'manual lineup' : 'automatic rotation'} takes over.` });
    const tacticKeys = { pace: 'Pace', offensiveFocus: 'Offence', defensiveStyle: 'Defence', reboundingFocus: 'Rebounding', usageFocus: 'Usage', setPlay: 'Set play' } as const;
    for (const key of Object.keys(tacticKeys) as (keyof typeof tacticKeys)[]) {
      if (oldTactics[key] !== appliedPlan.tactics[key]) events.push({ line: `${mark} · Coaching change: ${tacticKeys[key]} switched to ${appliedPlan.tactics[key] ?? 'No set play'}.` });
    }
    if ((adjustment.attack > (state.adjustment?.attack ?? 0)) || (adjustment.defence > (state.adjustment?.defence ?? 0))) {
      events.push({ line: `${mark} · Coaching change: the team is adjusting to unfamiliar instructions.` });
    }
  }
  const modern = (match.engineVersion ?? 0) >= 9, starting = !time.total || !time.remaining;
  const ball = !modern ? undefined : starting || !state.ball ? periodStart(match, state, index, { home: homeFive, away: awayFive }, rng) : { ...state.ball, jumped: false };
  if (ball?.jumped && !silent) events.push({ line: `${mark} · ${match[ball.tip].team.name} win the ${index ? 'jump ball' : 'tip-off'}.` });
  // One match-clock minute pulsed at a time. No future possession is rolled before this call.
  const possessionsPerSide = ball ? undefined : 2 + Number(rng() < (paceWeight[home.tactics.pace] + paceWeight[away.tactics.pace]) / 20)
    - Number(rng() < -(paceWeight[home.tactics.pace] + paceWeight[away.tactics.pace]) / 20);
  // Counted in trips by either side, a slow minute can hold three instead of two very long ones.
  const tempo = (paceWeight[home.tactics.pace] + paceWeight[away.tactics.pace]) / 10;
  const trips = ball ? 4 + Number(rng() < tempo) - Number(rng() < -tempo) : undefined;
  const bucket = isCollegeRules(state.rules) ? Math.min(1,index) : teamFoulBucket(index);
  const beforeFouls = state.teamFouls;
  const foulWindow = beforeFouls && { home: beforeFouls.home[bucket], away: beforeFouls.away[bucket] };
  const startPenalty = state.nablPenalty?.period === index ? state.nablPenalty : undefined;
  const penalty = isNABLRules(state.rules) ? { period: index,
    counts: { home: startPenalty?.counts.home ?? 0, away: startPenalty?.counts.away ?? 0 },
    late: { home: startPenalty?.late.home ?? 0, away: startPenalty?.late.away ?? 0 },
  } : undefined;
  const inLastTwo = (index < 4 ? quarterLength(state.rules) : BSBL_RULES.overtimeMinutes) - periods[index].minutes <= 2;
  const personal: PersonalFoulWindow | undefined = beforeFouls && state.personalFouls ? {
    limit: foulOutAt(state),
    counts: { home: { ...state.personalFouls.home }, away: { ...state.personalFouls.away } },
    benchOrder: { home: benchOrder('home'), away: benchOrder('away') },
    ...(modern ? { reserve: { home: reserve('home'), away: reserve('away') } } : {}),
    finalFive: { home: homeFive, away: awayFive },
  } : undefined;
  const part = playPossessionPeriod(home, away, rng, false, isPossessionEngine(match.engineVersion) && match.engineVersion >= 5 ? match.engineVersion : 4, match.collectShotQuality !== false, {
    possessionsPerSide, ...(ball ? { trips, first: ball.next, attackersCount: !isNABLRules(state.rules) } : {}), neutralVenue: match.neutralVenue, fouls: foulWindow, personal, collegeFouls: isCollegeRules(state.rules),
    gameScore: { home: time.home, away: time.away },
    penalty: penalty ? (side) => {
      const due = penalty.counts[side] >= (index < 4 ? 4 : 3) || (inLastTwo && penalty.late[side] >= 1);
      penalty.counts[side]++;
      if (inLastTwo) penalty.late[side]++;
      return due;
    } : undefined, trackOnCourtPair: match.collectLivePair, observe: silent ? undefined : (event, scoring, action) => report({ line: `${mark} · ${event}`, ...(scoring ? {
      side: scoring.teamId === home.team.id ? 'home' : 'away', points: scoring.points,
    } : {}) }, action),
  }, match.collectImpact && (match.engineVersion ?? 0) >= 5 ? { previous: periods[index].nextImpactLoss } : undefined, match.collectSpots, match.collectPlaybook, match.rareHands === true, match.physicalMatchups === true, match.rimFinishes === true);
  const updateStrain = (end: End, side: Side) => {
    const played = new Set(part[box(end)].filter((p) => p.minutes > 0 || p.appeared).map((p) => p.playerId));
    return Object.fromEntries(side.team.roster.map((p) => [p.id,
      strainAfterMinute(p, strainAtTip?.[end][p.id] ?? 0, Number(played.has(p.id)), side.tactics.pace)]));
  };
  const strain = strainAtTip ? { home: updateStrain('home', home), away: updateStrain('away', away) } : undefined;
  periods[index] = addBox(match, periods[index], part);
  if (!silent && !liveTime({ ...state, periods }).remaining) events.push({
    line: `${livePeriodLabel(index,state.rules)} ends · ${time.home + part.homeScore}–${time.away + part.awayScore}`,
  });
  const teamFouls = beforeFouls && foulWindow ? { home: [...beforeFouls.home], away: [...beforeFouls.away] } satisfies LiveTeamFouls : undefined;
  if (teamFouls && foulWindow) {
    teamFouls.home[bucket] = foulWindow.home;
    teamFouls.away[bucket] = foulWindow.away;
  }
  const exceptions = [...(state.workloadExceptions ?? [])];
  for (const end of ['home','away'] as const) {
    const plan = activeWorkload(match, state, end);
    if (!plan) continue;
    const played = liveMinutesPlayed(state, end);
    for (const row of part[box(end)]) {
      const p = match[end].team.roster.find(({id}) => id === row.playerId);
      if (!p) continue;
      const cap = workloadLimit(p, plan), minutes = row.minutes + (played.get(p.id) ?? 0);
      if ((!row.minutes && !row.appeared) || minutes <= cap) continue;
      const cause = index >= regulationPeriods(state.rules) ? 'Overtime' : 'Emergency';
      const slot = exceptions.findIndex((entry) => entry.playerId === p.id && entry.side === end && entry.cap === cap && entry.cause === cause);
      const entry: WorkloadException = {playerId: p.id, playerName: p.name, side: end, cap, minutes, cause};
      if (slot < 0) {
        exceptions.push(entry);
        if (!silent) events.push({line: `${mark} · ${cause} workload exception: ${p.name} exceeded the ${cap}-minute cap.`});
      } else exceptions[slot] = entry;
    }
  }
  const finalFive = personal?.finalFive[state.sides];
  const proposedManual = manualApplied && finalFive ? (finalFive.length === 5 ? finalFive : null) : manualApplied ? state.manualFive : null;
  const nextState = { ...state, ...(personal ? { personalFouls: personal.counts } : {}), periods, manualFive: proposedManual };
  const automatic = proposedManual && activeWorkload(match, nextState, state.sides)
    ? selectLiveFive(match, nextState, state.sides) !== proposedManual : false;
  const manualFive = automatic ? null : proposedManual;
  if (automatic && !silent) events.push({line: `${mark} · Workload cap: automatic rotation takes over for the next minute.`});
  const finalPlan = finalFive ? { ...appliedPlan, five: finalFive, manual: manualFive !== null } : appliedPlan;
  return { ...state, manualFive, ...((match.engineVersion ?? 0) >= 8 ? { onCourt: { home: personal?.finalFive.home ?? homeFive, away: personal?.finalFive.away ?? awayFive } } : {}),
    ...(ball ? { ball: { tip: ball.tip, next: part.nextBall ?? ball.next } } : {}),
    ...(state.timeouts ? { timeouts: afterMinute(state.timeouts, due, !time.remaining, time.total, part.homeScore - part.awayScore) } : {}), ...(exceptions.length ? { workloadExceptions: exceptions } : {}), ...(strain ? { strain } : {}), ...(penalty ? { nablPenalty: penalty } : {}), ...(personal ? { personalFouls: personal.counts } : {}), ...(teamFouls ? { teamFouls } : {}), ...(state.adjustment ? { adjustment: recoverPlanAdjustment(adjustment) } : {}), starters, periods, appliedPlan: finalPlan,
    ...(silent ? {} : {
      ...(plays && { court: recordMinute(state.court, { period: index, home: homeFive, away: awayFive, fromHome: time.home, fromAway: time.away, plays }) }),
      lastMinute: { fromHome: time.home, fromAway: time.away, events }, feed: [...state.feed, ...events.map(({ line }) => line)],
    }) };
}

export function mergeLivePeriods(match: MatchAtBreak, periods: LiveQuarter[]): MatchPeriod {
  const { minutes: _minutes, nextImpactLoss: _nextImpactLoss, ...merged } = periods.reduce((total, p) => addBox(match, total, p), blank());
  void _minutes; void _nextImpactLoss;
  return merged;
}

export const quarterScores = (live: LiveCoaching) => live.periods.slice(0, regulationPeriods(live.rules))
  .map(({ homeScore, awayScore }) => ({ homeScore, awayScore }));

export function finishLiveCoaching(match: MatchAtBreak, live: LiveCoaching) {
  if (!liveTime(live).finished) return null;
  const merge = (periods: LiveQuarter[]) => mergeLivePeriods(match, periods);
  const periods = regulationPeriods(live.rules), midpoint = periods / 2;
  const result = assembleMatchResult(match, match.home, match.away, merge(live.periods.slice(0, midpoint)),
    merge(live.periods.slice(midpoint, periods)), live.periods.length > periods ? merge(live.periods.slice(periods)) : undefined,
    usesCompetitionClock(match.competitionRulesId) ? live.periods.slice(periods) : undefined);
  return {
    ...result,
    secondHalfPace: undefined,
    ...(live.workloadExceptions?.length ? { workloadExceptions: live.workloadExceptions } : {}),
    ...(live.teamFouls ? { teamFouls: live.teamFouls, quarterScores: quarterScores(live) } : {}),
    liveReplay: { periods: live.periods.length, lines: live.feed, ...(live.court && { court: live.court }) },
    playByPlay: [...live.periods.map((p, i) => `${livePeriodLabel(i, live.rules)} scoring · ${p.homeScore}–${p.awayScore}`),
      `Final · ${result.homeScore}–${result.awayScore}`],
  };
}

export function validLiveCoaching(live: LiveCoaching, match: MatchAtBreak, selected: string) {
  if (!['home', 'away'].includes(live.sides) || match[live.sides].team.id !== selected ||
    !Array.isArray(live.periods) || !live.periods.length || !Array.isArray(live.feed) ||
    !live.feed.every((line) => typeof line === 'string') ||
    !Array.isArray(live.starters?.home) || !Array.isArray(live.starters?.away) ||
    !live.tactics || !Object.hasOwn(paceWeight, live.tactics.pace)) return false;
  if (isNABLRules(match.competitionRulesId) !== isNABLRules(live.rules) || isCollegeRules(match.competitionRulesId) !== isCollegeRules(live.rules)) return false;
  if (live.nablPenalty && (!isNABLRules(live.rules) || live.nablPenalty.period !== live.periods.length - 1 ||
    !(['home', 'away'] as const).every((side) => {
      const count = live.nablPenalty!.counts?.[side], late = live.nablPenalty!.late?.[side];
      return Number.isSafeInteger(count) && count >= 0 && Number.isSafeInteger(late) && late >= 0 && late <= count;
    }, foulOutAt(live)))) return false;
  if (live.teamFouls !== undefined && (!usesCompetitionClock(match.competitionRulesId) ||
    !validTeamFouls(live.teamFouls, live.periods.length - 1))) return false;
  if (live.personalFouls !== undefined && (!live.teamFouls || !validPersonalFouls(live.personalFouls, {
    home: new Set(match.home.team.roster.map((p) => p.id)), away: new Set(match.away.team.roster.map((p) => p.id)),
  }, foulOutAt(live)))) return false;
  if (live.lastMinute && (!Array.isArray(live.lastMinute.events) || !Number.isFinite(live.lastMinute.fromHome) ||
    !Number.isFinite(live.lastMinute.fromAway) || !live.lastMinute.events.every((event) => event && typeof event.line === 'string'
      && (event.side === undefined || ['home', 'away'].includes(event.side))
      && (event.points === undefined || ([0, 1, 2, 3].includes(event.points) && !!event.side))))) return false;
  if (live.strain !== undefined && (!match.onCourtFatigue ||
    !(['home','away'] as const).every((side) => validCourtStrain(live.strain?.[side], new Set(match[side].team.roster.map((p) => p.id)))))) return false;
  if (live.onCourt !== undefined && !(['home','away'] as const).every((side) => {
    const five = live.onCourt?.[side], roster = new Set(match[side].team.roster.map((p) => p.id));
    return Array.isArray(five) && five.length <= 5 && new Set(five).size === five.length && five.every((id) => roster.has(id));
  })) return false;
  if (live.timeouts !== undefined && ((match.engineVersion ?? 0) < 8 || !validTimeouts(live.timeouts, liveTime(live).total))) return false;
  if (live.ball !== undefined && ((match.engineVersion ?? 0) < 9 || !['home', 'away'].includes(live.ball?.tip) || !['home', 'away'].includes(live.ball?.next))) return false;
  if (live.adjustment !== undefined && (!live.adjustment ||
    ![live.adjustment.attack, live.adjustment.defence].every((n) => Number.isInteger(n) && n >= 0 && n <= maxAdjustment))) return false;
  const regulation = regulationPeriods(live.rules) * quarterLength(live.rules);
  const validWorkload = (value: unknown, side: End, maximum: number) =>
    !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === Object.keys(normaliseWorkload(
      value, match[side].team, maximum)).length;
  if ((['home', 'away'] as const).some((side) => match[side].workload !== undefined
      && !validWorkload(match[side].workload, side, regulation))) return false;
  if (live.workloadOverride !== undefined &&
    (match[live.sides].workload === undefined || !validWorkload(live.workloadOverride, live.sides, Math.max(regulation, liveTime(live).total)))) return false;
  if (live.workloadExceptions !== undefined && (!Array.isArray(live.workloadExceptions) || !live.workloadExceptions.every((entry) =>
    entry && (entry.side === 'home' || entry.side === 'away') && match[entry.side].team.roster.some((player) => player.id === entry.playerId)
      && typeof entry.playerName === 'string' && Number.isSafeInteger(entry.cap) && entry.cap >= 0
      && Number.isSafeInteger(entry.minutes) && entry.minutes > entry.cap && (entry.cause === 'Emergency' || entry.cause === 'Overtime')))) return false;
  if (live.appliedPlan && (!Array.isArray(live.appliedPlan.five) || !live.appliedPlan.tactics || typeof live.appliedPlan.manual !== 'boolean')) return false;
  if (live.manualFive !== null && (!Array.isArray(live.manualFive) || live.manualFive.length !== 5 ||
    new Set(live.manualFive).size !== 5 || !live.manualFive.every((id) => eligibleLivePlayers(match, live).some((p) => p.id === id)))) return false;
  return live.periods.every((p, i) => {
    const limit = i < regulationPeriods(live.rules) ? quarterLength(live.rules) : BSBL_RULES.overtimeMinutes;
    return p && Number.isInteger(p.minutes) && p.minutes >= 0 && p.minutes <= limit &&
      (i === live.periods.length - 1 || p.minutes === limit) &&
      [p.homeBoxScore, p.awayBoxScore].every((rows) => Array.isArray(rows) && rows.every((r) => r && Number.isInteger(r.points) && Number.isInteger(r.minutes) && (r.personalFouls === undefined ||
        (Number.isInteger(r.personalFouls) && r.personalFouls >= 0 && r.personalFouls <= foulOutAt(live))))) &&
      p.homeBoxScore.reduce((s, r) => s + r.points, 0) === p.homeScore &&
      p.awayBoxScore.reduce((s, r) => s + r.points, 0) === p.awayScore;
  });
}
