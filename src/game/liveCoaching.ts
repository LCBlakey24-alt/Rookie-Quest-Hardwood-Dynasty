import { recordMinute, type CourtAction, type CourtMinute, type CourtTape } from './courtTape';
import { normaliseWorkload, workloadLimit, type FixtureWorkload, type WorkloadException } from './fixtureWorkload';
import { newPersonalFouls, newTeamFouls, personalFoulLimit, playerFoulCount, teamFoulBucket, validPersonalFouls, validTeamFouls, type LivePersonalFouls, type LiveTeamFouls, type PersonalFoulWindow } from './liveTeamFouls';
import { BSBL_RULES, NABL_RULES, isBSBLRules, isCollegeRules, regulationPeriods, isNABLRules, usesCompetitionClock, quarterLength, type CompetitionRulesId } from './competitionRules';
import { adjustmentPrepPenalty, maxAdjustment, nextPlanAdjustment, noAdjustment, recoverPlanAdjustment, type PlanAdjustment } from './liveMatchSettings';
import { mergePlaybookReports } from './playbookReport';
import { mergeImpact } from './playerImpact';
import { isPossessionEngine, playPossessionPeriod } from './possessionEngine';
import { assembleMatchResult, combineBoxScores, type MatchAtBreak, type MatchPeriod } from './simulateGame';
import { breakStrain, timeoutStrain, strainAfterMinute, validCourtStrain, type CourtStrain } from './matchWorkload';
import { describeIntervalTalk, intervalSharpness, makeIntervalTalk, talkOptions, validIntervalTalks, type IntervalTalk, type IntervalTone } from './intervalTalks';
import { openingTimeouts, requestTimeout, resolveTimeout, cancelTimeout, endTimeout, validTimeouts, type LiveTimeouts } from './liveTimeouts';
import type { GMCommunications } from './gmCommunications';
import type { TacticalSettings } from './tactics';
import { plannedFive } from './rotationTimeline';

type End = 'home' | 'away';
type Side = MatchAtBreak[End];
export type LiveQuarter = MatchPeriod & { minutes: number };
type MinuteEvent = { line: string; side?: End; points?: number };
export type LiveMinute = { fromHome: number; fromAway: number; events: MinuteEvent[]; strainBefore?: Record<End,CourtStrain> };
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

// Opt-in total-points cup tie. Legacy league clocks omit it.
export type AggregateLegClock = {kind:'first';priorHomeMargin:0}|{kind:'second';priorHomeMargin:number};
export const validAggregateLegClock=(v:unknown):v is AggregateLegClock=>{
  if(!v||typeof v!=='object'||Array.isArray(v))return false;
  const x=v as Partial<AggregateLegClock>;
  return Object.keys(x).length===2&&Number.isSafeInteger(x.priorHomeMargin)&&Math.abs(x.priorHomeMargin!)<=10_000&&
    (x.kind==='first'?x.priorHomeMargin===0:x.kind==='second');
};
export type LiveCoaching = {
  sides: End;
  aggregateLeg?: AggregateLegClock;
  rules?: CompetitionRulesId;
  developmentalRules?: 1; // Private reserve quick engine; not a public coaching/save mode.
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
  intervalTalks?: IntervalTalk[];
  timeouts?: LiveTimeouts;
  appliedPlan?: { five: string[]; manual: boolean; tactics: TacticalSettings };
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
  const target = live.developmentalRules===1 && index>=regulationPeriods(live.rules)
    ? live.periods.slice(0,regulationPeriods(live.rules)).reduce((n,p)=>n+p.homeScore,0)+7 : undefined;
  let remaining = (index < regulationPeriods(live.rules) ? quarterLength(live.rules) : BSBL_RULES.overtimeMinutes) - minutes;
  const total = live.periods.reduce((sum, p) => sum + p.minutes, 0);
  const home = live.periods.reduce((score, p) => score + p.homeScore, 0);
  const away = live.periods.reduce((score, p) => score + p.awayScore, 0);
  if(target!==undefined)remaining=Math.max(home,away)>=target?0:1; // continuation sentinel, not a game-clock countdown
  const decidingMargin=home-away+(live.aggregateLeg?.priorHomeMargin??0);
  const ending=live.aggregateLeg?.kind==='first'||decidingMargin!==0;
  return { index, remaining, total, home, away, finished: !remaining && index >= regulationPeriods(live.rules) - 1 && ending };
}

/** Optional decision on an already committed interval, never on a running minute or final whistle. */
export function setIntervalTalk(match: MatchAtBreak, state: LiveCoaching, afterPeriod: number, tone: IntervalTone, communications?: GMCommunications): LiveCoaching {
  const time = liveTime(state);
  if (!Object.hasOwn(talkOptions, tone) || time.finished || time.remaining !== 0 || time.index !== afterPeriod ||
    state.intervalTalks?.some(talk => talk.afterPeriod === afterPeriod)) return state;
  const side = state.sides;
  const margin = side === 'home' ? time.home - time.away : time.away - time.home;
  const rows = state.periods[time.index][box(side)];
  const talk = makeIntervalTalk(match[side].team, afterPeriod, tone, margin, rows, communications);
  return { ...state, intervalTalks: [...(state.intervalTalks ?? []), talk] };
}

export type TimeoutControl = 'request' | 'boundary' | 'cancel' | 'end';
export function controlLiveTimeout(match: MatchAtBreak, live: LiveCoaching, action: TimeoutControl, revealed = false): LiveCoaching {
  if (!isBSBLRules(match.competitionRulesId) || !live.timeouts) return live;
  const ledger = live.timeouts, time = liveTime(live);
  const next = action === 'request' ? requestTimeout(ledger,time,live.sides,revealed,live.court)
    : action === 'boundary' && revealed ? resolveTimeout(ledger,time,live.sides,live.court)
    : action === 'cancel' ? cancelTimeout(ledger)
    : action === 'end' ? endTimeout(ledger) : ledger;
  if (next === ledger) return live;
  const rest = (strain: CourtStrain) => Object.fromEntries(Object.entries(strain).map(([id,value])=>[id,timeoutStrain(value)]));
  const strain = !ledger.active && next.active && live.strain
    ? {home:rest(live.strain.home),away:rest(live.strain.away)} : live.strain;
  return {...live,timeouts:next,...(strain && {strain})};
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

function liveRotationOrder(match: MatchAtBreak, live: LiveCoaching, end: End) {
  const side = match[end];
  const ids = new Set((side.workload === undefined ? permitted(side) : side.team.roster).map((p) => p.id));
  const played = liveMinutesPlayed(live, end);
  const { total } = liveTime(live);
  const priority = (entry: Side['rotation'][number]) =>
    (entry.minutes / (regulationPeriods(live.rules) * quarterLength(live.rules))) * (total + 1) - (played.get(entry.playerId) ?? 0) + (!total && entry.isStarter ? 5 : 0);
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
  const tactics=end===live.sides?live.tactics:match[end].tactics;
  const regulation=regulationPeriods(live.rules)*quarterLength(live.rules);
  const scheduled=plannedFive(tactics.rotationTimeline,match[end].rotation.map(p=>p.playerId),regulation,liveTime(live).total);
  if(scheduled&&scheduled.every(id=>ordered.includes(id))&&(!managed||managed.isValid(scheduled)))return scheduled;
  return managed?.five ?? ordered.slice(0, 5);
}

export function startLiveCoaching(match: MatchAtBreak, sides: End, enableTimeouts = false): LiveCoaching {
  return { sides, periods: [blank()], tactics: match[sides].tactics, manualFive: null, starters: { home: [], away: [] }, feed: [], adjustment: noAdjustment,
    ...(match.developmentalRules===1?{developmentalRules:1 as const}:{}),
    ...(enableTimeouts && isBSBLRules(match.competitionRulesId) ? {timeouts:openingTimeouts()} : {}),
    ...(isBSBLRules(match.competitionRulesId)&&validAggregateLegClock(match.aggregateLeg)?{aggregateLeg:{...match.aggregateLeg}}:{}),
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
  if (!live.adjustment) return noAdjustment;
  const side = match[live.sides];
  return nextPlanAdjustment(side.tactics, live.appliedPlan?.tactics ?? side.tactics, live.tactics,
    live.adjustment, side.preparation?.playCoach?.preferredPlay);
}

export function tickLiveCoaching(match: MatchAtBreak, state: LiveCoaching, rng: () => number, silent = false): LiveCoaching {
  if (state.timeouts?.active) return state;
  if (state.timeouts?.queued) {
    const next = controlLiveTimeout(match,state,'boundary',true);
    if (next.timeouts?.active) return next;
    state = next;
  }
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
  const manualApplied = state.manualFive !== null && state.manualFive === (state.sides === 'home' ? homeFive : awayFive);
  const strainAtTip = match.onCourtFatigue ? {
    home: liveStrainForNextMinute(state, 'home'), away: liveStrainForNextMinute(state, 'away'),
  } : undefined;
  const starters = time.total ? state.starters : { home: homeFive, away: awayFive };
  const adjustment = previewLiveAdjustment(match, state);
  const talkSharpness = intervalSharpness(state.intervalTalks, index, periods[index].minutes,
    index < regulationPeriods(state.rules) ? quarterLength(state.rules) : BSBL_RULES.overtimeMinutes);
  const useSide = (end: End, five: string[]): Side => ({
    ...match[end],
    ...(strainAtTip ? { strain: strainAtTip[end] } : {}),
    ...(end === state.sides && talkSharpness ? { talkSharpness } : {}),
    tactics: end === state.sides ? state.tactics : match[end].tactics,
    ...(end === state.sides && (adjustment.attack || adjustment.defence) ? {
      preparation: {
        ...match[end].preparation,
        attack: (match[end].preparation?.attack ?? 0) - adjustment.attack * adjustmentPrepPenalty,
        defence: (match[end].preparation?.defence ?? 0) - adjustment.defence * adjustmentPrepPenalty,
      },
    } : {}),
    rotation: match[end].rotation.map((p) => ({
      ...p, minutes: Number(five.includes(p.playerId)), isStarter: starters[end].includes(p.playerId),
    })),
  });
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
    const timeout = state.timeouts?.grants.at(-1);
    if (timeout?.total === time.total) report({line:`${mark} · Charged timeout completed · ${timeout.reason}; no playing time elapsed.`});
    const talk = !time.remaining && state.intervalTalks?.find(row => row.afterPeriod === time.index);
    if (talk && talk.tone !== 'skip') report({line: `${mark} · Team talk: ${talkOptions[talk.tone].label} · ${describeIntervalTalk(talk)}.`});
    const prior = state.appliedPlan;
    const own = match[state.sides];
    const oldTactics = prior?.tactics ?? own.tactics;
    const oldFive = prior?.five ?? (time.total ? appliedPlan.five : selectLiveFive(match, { ...state, manualFive: null }, state.sides));
    const players = (ids: string[]) => ids.map((id) => own.team.roster.find((p) => p.id === id)?.name ?? id).join(', ');
    const out = oldFive.filter((id) => !appliedPlan.five.includes(id));
    const entering = appliedPlan.five.filter((id) => !oldFive.includes(id));
    if (appliedPlan.manual && entering.length) report({ line: `${mark} · Coaching change: ${players(entering)} in; ${players(out)} out.` },
      out.length ? { kind: 'substitution', side: state.sides, playerId: out[0], secondaryId: entering[0] } : undefined);
    if (Boolean(prior?.manual) !== appliedPlan.manual) events.push({ line: `${mark} · Coaching change: ${appliedPlan.manual ? 'manual lineup' : 'automatic rotation'} takes over.` });
    const tacticKeys = { pace: 'Pace', offensiveFocus: 'Offence', defensiveStyle: 'Defence', reboundingFocus: 'Rebounding', usageFocus: 'Usage', setPlay: 'Set play', setPlayFrequency: 'Set-play frequency', offensiveRotation:'Default offensive rotation', scoringPriority:'Scoring priority' } as const;
    for (const key of Object.keys(tacticKeys) as (keyof typeof tacticKeys)[]) {
      if (oldTactics[key] !== appliedPlan.tactics[key]) events.push({ line: `${mark} · Coaching change: ${tacticKeys[key]} switched to ${appliedPlan.tactics[key] ?? (key==='setPlayFrequency'?'Auto':key==='offensiveRotation'?'Balanced read & react':key==='scoringPriority'?'Team balance':'No set play')}.` });
    }
    if ((adjustment.attack > (state.adjustment?.attack ?? 0)) || (adjustment.defence > (state.adjustment?.defence ?? 0))) {
      events.push({ line: `${mark} · Coaching change: the team is adjusting to unfamiliar instructions.` });
    }
  }
  // One match-clock minute pulsed at a time. No future possession is rolled before this call.
  const possessionsPerSide = 2 + Number(rng() < (paceWeight[home.tactics.pace] + paceWeight[away.tactics.pace]) / 20)
    - Number(rng() < -(paceWeight[home.tactics.pace] + paceWeight[away.tactics.pace]) / 20);
  const bucket = isCollegeRules(state.rules) ? Math.min(1,index) : teamFoulBucket(index);
  const beforeFouls = state.teamFouls;
  const foulWindow = beforeFouls && { home: beforeFouls.home[bucket], away: beforeFouls.away[bucket] };
  const startPenalty = state.nablPenalty?.period === index ? state.nablPenalty : undefined;
  const penalty = isNABLRules(state.rules) ? { period: index,
    counts: { home: startPenalty?.counts.home ?? 0, away: startPenalty?.counts.away ?? 0 },
    late: { home: startPenalty?.late.home ?? 0, away: startPenalty?.late.away ?? 0 },
  } : undefined;
  const targetScore=state.developmentalRules===1&&index>=4?periods.slice(0,4).reduce((n,p)=>n+p.homeScore,0)+7:undefined;
  const inLastTwo = targetScore===undefined&&(index < 4 ? quarterLength(state.rules) : BSBL_RULES.overtimeMinutes) - periods[index].minutes <= 2;
  const personal: PersonalFoulWindow | undefined = beforeFouls && state.personalFouls ? {
    limit: foulOutAt(state),
    counts: { home: { ...state.personalFouls.home }, away: { ...state.personalFouls.away } },
    benchOrder: { home: benchOrder('home'), away: benchOrder('away') },
    finalFive: { home: homeFive, away: awayFive },
  } : undefined;
  const part = playPossessionPeriod(home, away, rng, false, isPossessionEngine(match.engineVersion) && match.engineVersion >= 5 ? match.engineVersion : 4, match.collectShotQuality !== false, {
    possessionsPerSide, neutralVenue: match.neutralVenue, fouls: foulWindow, personal, collegeFouls: isCollegeRules(state.rules),
    // Aggregate margin affects decision context, never the actual score.
    gameScore: { home: time.home + Math.max(0,state.aggregateLeg?.priorHomeMargin??0), away: time.away + Math.max(0,-(state.aggregateLeg?.priorHomeMargin??0)) },
    ...(state.developmentalRules===1?{weightedFreeThrow:index<4&&(index<3||periods[index].minutes<10),...(targetScore===undefined?{}:{targetScore})}:{}),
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
  return { ...state, manualFive, ...(exceptions.length ? { workloadExceptions: exceptions } : {}), ...(strain ? { strain } : {}), ...(penalty ? { nablPenalty: penalty } : {}), ...(personal ? { personalFouls: personal.counts } : {}), ...(teamFouls ? { teamFouls } : {}), ...(state.adjustment ? { adjustment: recoverPlanAdjustment(adjustment) } : {}), starters, periods, appliedPlan: finalPlan,
    ...(silent ? {} : {
      ...(plays && { court: recordMinute(state.court, { period: index, home: homeFive, away: awayFive, fromHome: time.home, fromAway: time.away, plays }) }),
      lastMinute: { fromHome: time.home, fromAway: time.away, events, ...(strainAtTip && {strainBefore:strainAtTip}) }, feed: [...state.feed, ...events.map(({ line }) => line)],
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
    ...(live.timeouts?.grants.length ? { timeoutGrants: live.timeouts.grants } : {}),
    ...(live.intervalTalks?.length ? { intervalTalks: live.intervalTalks } : {}),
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
  if(match.aggregateLeg!==undefined||live.aggregateLeg!==undefined){
    if(!isBSBLRules(match.competitionRulesId)||!validAggregateLegClock(match.aggregateLeg)||!validAggregateLegClock(live.aggregateLeg)||
      live.aggregateLeg.kind!==match.aggregateLeg.kind||live.aggregateLeg.priorHomeMargin!==match.aggregateLeg.priorHomeMargin||
      live.periods.length>(live.aggregateLeg.kind==='first'?4:36))return false;
  }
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
  if(live.lastMinute?.strainBefore && (!match.onCourtFatigue || !(['home','away'] as const).every(side=>validCourtStrain(live.lastMinute?.strainBefore?.[side],new Set(match[side].team.roster.map(p=>p.id))))))return false;
  if (live.strain !== undefined && (!match.onCourtFatigue ||
    !(['home','away'] as const).every((side) => validCourtStrain(live.strain?.[side], new Set(match[side].team.roster.map((p) => p.id)))))) return false;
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
  const validPeriods = live.periods.every((p, i) => {
    const limit = i < regulationPeriods(live.rules) ? quarterLength(live.rules) : BSBL_RULES.overtimeMinutes;
    return p && Number.isInteger(p.minutes) && p.minutes >= 0 && p.minutes <= limit &&
      (i === live.periods.length - 1 || p.minutes === limit) &&
      [p.homeBoxScore, p.awayBoxScore].every((rows) => Array.isArray(rows) && rows.every((r) => r && Number.isInteger(r.points) && Number.isInteger(r.minutes) && (r.personalFouls === undefined ||
        (Number.isInteger(r.personalFouls) && r.personalFouls >= 0 && r.personalFouls <= foulOutAt(live))))) &&
      p.homeBoxScore.reduce((s, r) => s + r.points, 0) === p.homeScore &&
      p.awayBoxScore.reduce((s, r) => s + r.points, 0) === p.awayScore;
  });
  if (!validPeriods) return false;
  const clock = liveTime(live);
  const completed = clock.index + Number(clock.remaining === 0 && !clock.finished);
  if (live.timeouts !== undefined && (!isBSBLRules(match.competitionRulesId) || !validTimeouts(live.timeouts,clock,live.sides,live.court))) return false;
  return live.intervalTalks === undefined || validIntervalTalks(live.intervalTalks, match[live.sides].team, completed);
}
