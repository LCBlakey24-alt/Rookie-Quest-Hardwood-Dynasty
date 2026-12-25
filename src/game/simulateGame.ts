import { normaliseWorkload, workloadRotation, type FixtureWorkload, type WorkloadException } from './fixtureWorkload';
import { BSBL_RULES, usesCompetitionClock, quarterLength, regulationPeriods, seededDrawKey, type CompetitionRulesId } from './competitionRules';
import { createSeededRng } from './rng';
import { mergePlaybookReports, type PlaybookReport } from './playbookReport';
import { mergeImpact, type ImpactLedger, type ImpactLoss } from './playerImpact';
import { liveTime, mergeLivePeriods, quarterScores, startLiveCoaching, tickLiveCoaching, type LiveCoaching, type LiveReplay } from './liveCoaching';
import type { LiveTeamFouls } from './liveTeamFouls';
import type { PostgameLead } from './postgameStaff';
import { mergeAbilityCounts, type AbilityCounts } from './playerBadges';
import { mergeShotLines, type ShotLine } from './playerSkills';
import { isPossessionEngine, LATEST_POSSESSION_ENGINE, playPossessionPeriod, type PossessionEngineVersion } from './possessionEngine';
import type { PracticeEffect, PreparationEdge } from './managerRoutine';
import { defaultTactics, type Pace, type TacticalSettings } from './tactics';
import { calculateWinProbability } from './winProbability';
import { resolveGameRotation } from './rotation';
import { matchdayListLimit, matchdayTeam, selectFixtureRotation } from './matchdayList';
import type { Player, RotationPlan, Team } from '../types/basketball';

export type PlayerBoxScore = {
  playerId: string;
  playerName: string;
  // Only the managed game's final box carries the match-day portrait.
  position?: Player['position'];
  age?: number;
  appearance?: Player['appearance'];
  teamId: string;
  teamName: string;
  minutes: number;
  appeared?: true; // Explicit short stint when the whole-minute box score can show zero.
  isStarter?: boolean; // Saved games from earlier builds do not have this field.
  points: number;
  rebounds: number;
  assists: number;
  personalFouls?: number;
  shooting?: ShotLine;
  abilityEvidence?: AbilityCounts; // new engine only; old fixtures do not acquire evidence retroactively.
};

export type SimulatedGameResult = {
  postseasonCondition?: import('./postseasonCondition').PostseasonCondition;
  pressReply?: { teamId: string; line: import("./broadcast").PressLine; quote?: string };
  kits?: import('./fixtureUniforms').KitPair;
  presentation?: import('./matchPresentation').MatchPresentation;
  arenaNight?: import('./arenaOperations').ArenaReceipt;
  fixtureId?: string;
  neutralVenue?: true;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
  matchupLabel: string;
  homeBoxScore?: PlayerBoxScore[];
  awayBoxScore?: PlayerBoxScore[];
  topPerformers: PlayerBoxScore[];
  playerImpact?: ImpactLedger;
  playbookReport?: PlaybookReport;
  summary: string;
  playByPlay?: string[];
  liveReplay?: LiveReplay;
  recording?: import('./replayArchive').PackedRecording;
  managerPreparation?: PracticeEffect[];
  // Captured from the prepared routine, so a later appointment does not rewrite this report.
  postgameLead?: PostgameLead | null;
  staffReviewRules?: 1; // Explicit recurring reviewer only.
  requestedPostgameReviews?: PostgameLead[];
  firstHalf?: MatchPeriod;
  secondHalf?: MatchPeriod;
  overtime?: MatchPeriod;
  overtimePeriods?: { homeScore: number; awayScore: number }[];
  developmentalRules?:1;
  targetOvertime?: { score:number; simulatedMinuteBlocks:number };
  quarterScores?: { homeScore: number; awayScore: number }[];
  teamFouls?: LiveTeamFouls;
  competitionRulesId?: CompetitionRulesId;
  workloadExceptions?: WorkloadException[];
  timeoutGrants?: import('./liveTimeouts').TimeoutGrant[];
  intervalTalks?: import('./intervalTalks').IntervalTalk[];
  secondHalfPace?: { home: Pace; away: Pace };
};

import { workRate, type CourtStrain } from './matchWorkload';

type SimulateGameOptions = {
  developmentalRules?:1; // Explicit reserve-only internal recipe.
  onCourtFatigue?: boolean;
  neutralVenue?: true;
  competitionRulesId?: CompetitionRulesId;
  collectShotQuality?: boolean;
  collectImpact?: boolean;
  collectSpots?: boolean;
  enablePlaybook?: boolean;
  collectPlaybook?: boolean;
  engineVersion?: PossessionEngineVersion;
  physicalMatchups?: false;
  rimFinishes?: false;
  tipOffOnly?: boolean;
  homeRolePreferences?: true;
  awayRolePreferences?: true;
  homeTactics?: TacticalSettings;
  awayTactics?: TacticalSettings;
  homeWorkload?: FixtureWorkload;
  awayWorkload?: FixtureWorkload;
  homeRotation?: RotationPlan | null;
  awayRotation?: RotationPlan | null;
  // Solo Career only: reserve a legal matchday place for the user’s eligible player.
  homeFeaturedPlayerId?: string;
  awayFeaturedPlayerId?: string;
  homePreparation?: PreparationEdge;
  awayPreparation?: PreparationEdge;
  rng?: () => number;
};

export type MatchPeriod = {
  homeScore: number;
  awayScore: number;
  homeBoxScore: PlayerBoxScore[];
  awayBoxScore: PlayerBoxScore[];
  impact?: ImpactLedger;
  nextImpactLoss?: ImpactLoss;
  playbook?: PlaybookReport;
};

type MatchSide = {
  /** Opt-in for new managed fixtures; absent in old pending snapshots and AI sides. */
  rolePreferenceVersion?: 1;
  talkSharpness?: Readonly<Record<string, number>>;
  workload?: FixtureWorkload;
  strain?: CourtStrain;
  team: Team;
  rotation: RotationPlan;
  tactics: TacticalSettings;
  preparation?: PreparationEdge;
  form?: number; // Engine 6: tonight's whole-game shooting touch, drawn once at tip-off.
};

export type MatchAtBreak = {
  aggregateLeg?: import('./liveCoaching').AggregateLegClock; // Separate optional cup clock only.
  developmentalRules?:1;
  postseasonCondition?: import('./postseasonCondition').PostseasonCondition;
  matchdayListVersion?: 1; // Frozen by tip-off; old pending fixtures remain unchanged.
  kits?: import('./fixtureUniforms').KitPair;
  presentation?: import('./matchPresentation').MatchPresentation;
  onCourtFatigue?: true; // Saved fixtures opt in at tip-off and keep their original rules on reload.
  neutralVenue?: true;
  quickClock?: LiveCoaching; // Only newly started BSBL Quick Sim fixtures use the shared clock.
  competitionRulesId?: CompetitionRulesId;
  collectSpots?: true;
  rimFinishes?: true; // Older paused fixtures finish without adding new finish-selection rolls.
  physicalMatchups?: true; // Only new fixtures use combine measurements in the engine.
  rareHands?: true; // Match snapshot: older engine-5 saves retain their original hand model.
  playbookEnabled?: true;
  collectPlaybook?: true;
  collectLivePair?: true;
  collectImpact?: true; // A fixture that began before this telemetry remains untracked.
  collectShotQuality?: false; // Omitted for managed fixtures and older saves.
  engineVersion?: 2 | PossessionEngineVersion; // Omitted in existing paused fixtures; finish those using their original rules.
  home: MatchSide;
  away: MatchSide;
  firstHalf: MatchPeriod;
  matchupLabel: string;
};

type PaceAdjustment = { side: 'home' | 'away'; pace: Pace };

export function startMatch(homeTeam: Team, awayTeam: Team, options: SimulateGameOptions = {}): MatchAtBreak {
  const home: MatchSide = {
    team: homeTeam,
    ...(options.homeRolePreferences ? {rolePreferenceVersion:1 as const} : {}),
    rotation: resolveGameRotation(homeTeam, options.homeRotation),
    tactics: options.homeTactics ?? defaultTactics,
    preparation: options.homePreparation,
  };
  const away: MatchSide = {
    team: awayTeam,
    ...(options.awayRolePreferences ? {rolePreferenceVersion:1 as const} : {}),
    rotation: resolveGameRotation(awayTeam, options.awayRotation),
    tactics: options.awayTactics ?? defaultTactics,
    preparation: options.awayPreparation,
  };
  const effectiveRules = options.competitionRulesId
    ?? (options.homeWorkload !== undefined || options.awayWorkload !== undefined ? BSBL_RULES.id : undefined);
  if(options.developmentalRules!==undefined&&(options.developmentalRules!==1||effectiveRules!=='nabl-pro-v1'||options.tipOffOnly||
    (options.engineVersion!==undefined&&options.engineVersion<5)||![homeTeam.id,awayTeam.id].every(id=>id.startsWith('nabl-dev-'))))throw Error('Unsupported developmental game rules');
  const regulation = quarterLength(effectiveRules) * regulationPeriods(effectiveRules);
  for (const [side, supplied, featured] of [[home, options.homeWorkload, options.homeFeaturedPlayerId], [away, options.awayWorkload, options.awayFeaturedPlayerId]] as const) {
    if (supplied !== undefined) side.workload = normaliseWorkload(supplied, side.team, regulation);
    side.rotation = selectFixtureRotation(side.team, side.rotation, effectiveRules, side.workload, featured);
    if (side.workload !== undefined) side.rotation = workloadRotation(side.team, side.rotation, side.workload, regulation);
  }
  // New workload-aware fixtures always use the shared minute clock. An older
  // in-progress fixture, already snapshotted, still finishes by its original rules.
  const engineVersion = home.workload !== undefined || away.workload !== undefined
    ? LATEST_POSSESSION_ENGINE : options.engineVersion ?? LATEST_POSSESSION_ENGINE;
  const collectPlaybook = options.collectPlaybook === true && engineVersion >= 5;
  const collectSpots = options.collectSpots === true && engineVersion >= 5;
  const collectImpact = options.collectImpact === true && engineVersion >= 5;
  const rareHands = engineVersion >= 5;
  const physicalMatchups = engineVersion >= 5 && options.physicalMatchups !== false;
  const rimFinishes = physicalMatchups && options.rimFinishes !== false;
  const useQuickClock = engineVersion >= 5 && !options.tipOffOnly && usesCompetitionClock(effectiveRules);
  const rng = options.rng ?? Math.random;
  if (engineVersion >= 6 && !options.tipOffOnly && !useQuickClock) {
    // Teams run hot and cold for a whole night. A sum of two draws gives each
    // side a small bell-shaped shooting-touch offset shared by every shot of
    // this fixture, so an underdog whose threes keep falling can genuinely
    // take a game it would usually lose. Clock fixtures (Quick Sim and Coach
    // Live) draw this on their first minute instead, keeping both modes on
    // identical possession streams.
    home.form = (rng() + rng() - 1) * .05;
    away.form = (rng() + rng() - 1) * .05;
  }
  const firstHalf = options.tipOffOnly || useQuickClock ? { homeScore: 0, awayScore: 0, homeBoxScore: [], awayBoxScore: [] }
    : playPossessionPeriod(periodSide(home, 'first', options.onCourtFatigue), periodSide(away, 'first', options.onCourtFatigue), rng, false, engineVersion,
      options.collectShotQuality !== false, engineVersion >= 6 ? { gameScore: { home: 0, away: 0 } } : undefined, collectImpact ? {} : undefined, collectSpots, collectPlaybook, rareHands, physicalMatchups, rimFinishes);
  const match: MatchAtBreak = { engineVersion, home, away, firstHalf,
    ...(options.developmentalRules===1?{developmentalRules:1 as const}:{}),
    ...(options.onCourtFatigue ? { onCourtFatigue: true } : {}),
    matchupLabel: getOdds({ ...home, team: matchdayTeam(home.team, home.rotation) }, { ...away, team: matchdayTeam(away.team, away.rotation) }, false, options.neutralVenue).matchupLabel,
    ...(matchdayListLimit(effectiveRules) ? { matchdayListVersion: 1 as const } : {}),
    ...(options.neutralVenue ? { neutralVenue: true } : {}),
    ...(usesCompetitionClock(effectiveRules) ? { competitionRulesId: effectiveRules } : {}),
    ...(collectImpact ? { collectImpact: true } : {}),
    ...(rareHands ? { rareHands: true } : {}),
    ...(physicalMatchups ? { physicalMatchups: true } : {}),
    ...(rimFinishes ? { rimFinishes: true } : {}),
    ...(collectSpots ? { collectSpots: true } : {}),
    ...(collectPlaybook ? { collectPlaybook: true } : {}),
    ...(collectPlaybook && (options.tipOffOnly || useQuickClock) && options.enablePlaybook ? { collectLivePair: true } : {}),
    ...(options.enablePlaybook && engineVersion >= 5 ? { playbookEnabled: true } : {}),
    ...(options.collectShotQuality === false ? { collectShotQuality: false } : {}) };
  if (!useQuickClock) return match;
  let clock = startLiveCoaching(match, 'home');
  for (let tick = 0; tick < quarterLength(match.competitionRulesId) * regulationPeriods(match.competitionRulesId) / 2; tick++) clock = tickLiveCoaching(match, clock, rng, true);
  return { ...match, quickClock: clock, firstHalf: mergeLivePeriods(match, clock.periods) };
}

function finishQuickClock(match: MatchAtBreak, clock: LiveCoaching, rng: () => number) {
  const periods = regulationPeriods(match.competitionRulesId);
  const regulation = periods * quarterLength(match.competitionRulesId);
  const maxMinutes = regulation + 32 * BSBL_RULES.overtimeMinutes;
  let state = { ...clock, tactics: match.home.tactics };
  let fallback: (() => number) | undefined;
  let time = liveTime(state);
  while (!time.finished && time.total < maxMinutes) {
    if (!fallback && time.total >= regulation + 8 * BSBL_RULES.overtimeMinutes) {
      fallback = createSeededRng(seededDrawKey(match.matchupLabel, `${time.home}:${time.away}:quick-overtime`));
    }
    state = tickLiveCoaching(match, state, fallback ?? rng, true);
    time = liveTime(state);
  }
  if (!time.finished) throw new Error('The fixture could not produce a valid overtime result. Check that both teams have a playable roster.');
  const overtime = state.periods.slice(periods);
  return {
    ...assembleMatchResult(match, match.home, match.away, match.firstHalf, mergeLivePeriods(match, state.periods.slice(periods / 2, periods)),
      overtime.length ? mergeLivePeriods(match, overtime) : undefined, overtime),
    ...(match.developmentalRules===1?{developmentalRules:1 as const,...(overtime.length?{targetOvertime:{score:state.periods.slice(0,periods).reduce((sum,p)=>sum+p.homeScore,0)+7,simulatedMinuteBlocks:overtime.reduce((sum,p)=>sum+p.minutes,0)}}:{})}:{}),
    quarterScores: quarterScores(state),
    teamFouls: state.teamFouls,
    ...(state.workloadExceptions?.length ? { workloadExceptions: state.workloadExceptions } : {}),
  };
}

/** League-wide box scores stay available; avoid storing duplicate split boxes in uncoached games. */
export function compactFixtureResult(game: SimulatedGameResult): SimulatedGameResult {
  const split = (period: MatchPeriod): MatchPeriod => ({
    homeScore: period.homeScore, awayScore: period.awayScore, homeBoxScore: [], awayBoxScore: [],
  });
  return { ...game,
    ...(game.firstHalf ? { firstHalf: split(game.firstHalf) } : {}),
    ...(game.secondHalf ? { secondHalf: split(game.secondHalf) } : {}),
    ...(game.overtime ? { overtime: split(game.overtime) } : {}),
  };
}

export function finishMatch(match: MatchAtBreak, rng: () => number, adjustment?: PaceAdjustment): SimulatedGameResult {
  const change = (side: 'home' | 'away') => adjustment?.side === side
    ? { ...match[side], tactics: { ...match[side].tactics, pace: adjustment.pace } }
    : match[side];
  const home = change('home');
  const away = change('away');
  if (match.quickClock) return finishQuickClock({ ...match, home, away }, match.quickClock, rng);
  const { firstHalf } = match;
  const legacyFullRosterFit = match.engineVersion === undefined;
  const version = match.engineVersion;
  const repeatedOvertime = usesCompetitionClock(match.competitionRulesId) && isPossessionEngine(version);
  const nextPeriod = (period: 'second' | 'overtime', draw = rng) => isPossessionEngine(version)
    ? playPossessionPeriod(periodSide(home, period, match.onCourtFatigue, firstHalf.homeBoxScore), periodSide(away, period, match.onCourtFatigue, firstHalf.awayBoxScore), draw, period === 'overtime', version, match.collectShotQuality !== false, version >= 6 ? { gameScore: period === 'second' ? { home: firstHalf.homeScore, away: firstHalf.awayScore } : { home: 0, away: 0 } } : undefined, match.collectImpact && version >= 5 ? {} : undefined, match.collectSpots, match.collectPlaybook, match.rareHands === true, match.physicalMatchups === true, match.rimFinishes === true, !repeatedOvertime)
    : playPeriod(home, away, rng, period, legacyFullRosterFit);
  const secondHalf = nextPeriod('second');
  const homeScore = firstHalf.homeScore + secondHalf.homeScore;
  const awayScore = firstHalf.awayScore + secondHalf.awayScore;
  if (homeScore !== awayScore) return assembleMatchResult(match, home, away, firstHalf, secondHalf);
  // Older saved fixtures retain their original one-period prototype ending.
  if (!repeatedOvertime) return assembleMatchResult(match, home, away, firstHalf, secondHalf, nextPeriod('overtime'));
  const parts: MatchPeriod[] = [];
  for (let index = 0; index < 32; index++) {
    // A degenerate injected RNG must not hang a sim or manufacture points.
    // After eight tied periods, use a fixture-specific stream for the remaining real possessions.
    const stream = index < 8 ? rng : createSeededRng(seededDrawKey(match.matchupLabel, `${homeScore}:${index}`));
    const period = nextPeriod('overtime', stream);
    parts.push(period);
    if (period.homeScore !== period.awayScore) {
      const combined = parts.slice(1).reduce((all, next) => ({
        homeScore: all.homeScore + next.homeScore, awayScore: all.awayScore + next.awayScore,
        homeBoxScore: combineBoxScores(all.homeBoxScore, next.homeBoxScore, [], home.rotation),
        awayBoxScore: combineBoxScores(all.awayBoxScore, next.awayBoxScore, [], away.rotation),
        impact: mergeImpact(all.impact, next.impact), playbook: mergePlaybookReports(all.playbook, next.playbook),
      }), parts[0]);
      return assembleMatchResult(match, home, away, firstHalf, secondHalf, combined, parts);
    }
  }
  throw new Error('The fixture could not produce a valid overtime result. Check that both teams have a playable roster.');
}

export function assembleMatchResult(match: MatchAtBreak, home: MatchSide, away: MatchSide, firstHalf: MatchPeriod, secondHalf: MatchPeriod, overtime?: MatchPeriod, overtimeParts?: readonly MatchPeriod[]): SimulatedGameResult {
  const { matchupLabel } = match;
  let homeScore = firstHalf.homeScore + secondHalf.homeScore;
  let awayScore = firstHalf.awayScore + secondHalf.awayScore;
  homeScore += overtime?.homeScore ?? 0;
  awayScore += overtime?.awayScore ?? 0;
  const winnerTeamId = homeScore > awayScore ? home.team.id : away.team.id;
  const homeBoxScore = combineBoxScores(firstHalf.homeBoxScore, secondHalf.homeBoxScore, overtime?.homeBoxScore ?? [], home.rotation);
  const awayBoxScore = combineBoxScores(firstHalf.awayBoxScore, secondHalf.awayBoxScore, overtime?.awayBoxScore ?? [], away.rotation);
  const topPerformers = [...homeBoxScore, ...awayBoxScore]
    .sort((a, b) => b.points + b.rebounds + b.assists - (a.points + a.rebounds + a.assists))
    .slice(0, 5);
  const firstHalfLeader = [...firstHalf.homeBoxScore, ...firstHalf.awayBoxScore].sort((a, b) => b.points - a.points)[0];
  const impact = firstHalf.impact && secondHalf.impact && (!overtime || overtime.impact)
    ? mergeImpact(firstHalf.impact, secondHalf.impact, overtime?.impact) : undefined;
  const playbookReport = firstHalf.playbook && secondHalf.playbook && (!overtime || overtime.playbook)
    ? mergePlaybookReports(firstHalf.playbook, secondHalf.playbook, overtime?.playbook) : undefined;
  const scoreboard = (period: MatchPeriod) => {
    const copy = { ...period };
    delete copy.impact;
    delete copy.nextImpactLoss;
    delete copy.playbook;
    return copy;
  };
  return {
    homeTeamId: home.team.id, awayTeamId: away.team.id,
    ...(match.kits ? {kits:match.kits} : {}),
    ...(match.presentation && { presentation: match.presentation }),
    ...(match.neutralVenue ? { neutralVenue: true } : {}),
    homeScore, awayScore, winnerTeamId, matchupLabel, homeBoxScore, awayBoxScore, topPerformers,
    ...(usesCompetitionClock(match.competitionRulesId) ? { competitionRulesId: match.competitionRulesId } : {}),
    ...(overtimeParts?.length ? { overtimePeriods: overtimeParts.map(({ homeScore, awayScore }) => ({ homeScore, awayScore })) } : {}),
    ...(impact ? { playerImpact: impact } : {}),
    ...(playbookReport ? { playbookReport } : {}),
    firstHalf: firstHalf.impact || firstHalf.playbook ? scoreboard(firstHalf) : firstHalf,
    secondHalf: secondHalf.impact || secondHalf.playbook ? scoreboard(secondHalf) : secondHalf,
    ...(overtime ? { overtime: overtime.impact || overtime.playbook ? scoreboard(overtime) : overtime } : {}),
    secondHalfPace: { home: home.tactics.pace, away: away.tactics.pace },
    summary: createSummary(home.team, away.team, homeScore, awayScore),
    playByPlay: [
      `Tip-off: ${home.team.shortName} vs ${away.team.shortName}.`,
      `Half-time: ${home.team.shortName} ${firstHalf.homeScore}–${firstHalf.awayScore} ${away.team.shortName}.`,
      ...(firstHalfLeader ? [`First-half scoring leader: ${firstHalfLeader.playerName} (${firstHalfLeader.points} points).`] : []),
      `Second half: ${secondHalf.homeScore}–${secondHalf.awayScore}. Pace: ${home.team.shortName} ${home.tactics.pace.toLowerCase()}, ${away.team.shortName} ${away.tactics.pace.toLowerCase()}.`,
      ...(overtimeParts?.length ? overtimeParts.map((p, index) => `OT${index + 1}: ${p.homeScore}–${p.awayScore}.`)
        : overtime ? [`Overtime: ${overtime.homeScore}–${overtime.awayScore}.`] : []),
      `Final: ${home.team.shortName} ${homeScore}–${awayScore} ${away.team.shortName}.`,
    ],
  };
}

export function simulateGame(homeTeam: Team, awayTeam: Team, options: SimulateGameOptions = {}): SimulatedGameResult {
  const rng = options.rng ?? Math.random;
  return finishMatch(startMatch(homeTeam, awayTeam, { ...options, rng }), rng);
}

function getOdds(home: MatchSide, away: MatchSide, legacyFullRosterFit = false, neutral = false) {
  return calculateWinProbability(home.team, away.team, {
    legacyFullRosterFit, neutralVenue: neutral,
    homeTactics: home.tactics, awayTactics: away.tactics,
    homeRotation: home.rotation, awayRotation: away.rotation,
    homePreparation: home.preparation, awayPreparation: away.preparation,
  });
}

function splitRotation(rotation: RotationPlan, period: 'first' | 'second' | 'overtime'): RotationPlan {
  let odd = 0;
  const closingFive = period === 'overtime'
    ? new Set([...rotation].sort((a, b) => b.minutes - a.minutes).slice(0, 5).map((row) => row.playerId))
    : null;
  return rotation.map((row) => {
    if (closingFive) return { ...row, minutes: closingFive.has(row.playerId) ? BSBL_RULES.overtimeMinutes : 0 };
    const first = Math.floor(row.minutes / 2) + (row.minutes % 2 === 1 && odd++ % 2 === 0 ? 1 : 0);
    return { ...row, minutes: period === 'first' ? first : row.minutes - first };
  });
}

function periodSide(side: MatchSide, period: 'first' | 'second' | 'overtime', workload?: boolean,
  first: readonly PlayerBoxScore[] = []): MatchSide {
  const rotation = splitRotation(side.rotation, period);
  if (!workload) return { ...side, rotation };
  const strain = Object.fromEntries(side.team.roster.map((p) => {
    const rate = workRate(p, side.tactics.pace);
    const planned = rotation.find((row) => row.playerId === p.id)?.minutes ?? 0;
    const played = first.find((row) => row.playerId === p.id)?.minutes ?? 0;
    const carry = Math.max(0, rate * played - 1.7 * (20 - played) - 8);
    const second = period === 'overtime' ? Math.max(0, rate * ((side.rotation.find((row) => row.playerId === p.id)?.minutes ?? 0) - played) - 10) : 0;
    return [p.id, Math.min(70, carry + second + rate * planned / 2)];
  }));
  return { ...side, rotation, strain };
}

function playPeriod(home: MatchSide, away: MatchSide, rng: () => number, period: 'first' | 'second' | 'overtime', legacyFullRosterFit = false): MatchPeriod {
  const h = getTacticalModifier(home.tactics);
  const a = getTacticalModifier(away.tactics);
  const pace = (p: Pace) => p === 'Fast' ? 7 : p === 'Slow' ? -5 : 0;
  const tempo = (pace(home.tactics.pace) + pace(away.tactics.pace)) / 2;
  const homeRead = getOdds(home, away, legacyFullRosterFit).homeWinProbability;
  const edge = Math.log(homeRead / (1 - homeRead));
  const seconds = period === 'overtime' ? 300 : 1200;
  const share = seconds / 2400;
  const noise = () => rng() + rng() + rng() + rng() - 2;
  const span = (9 + (h.varianceBonus + a.varianceBonus) / 2) / 13;
  const margin = (7.5 * edge * share + noise() * 14 * Math.sqrt(share) * span);
  const homeBase = 84 + getPlayStyleScoreModifier(home.team.playStyle) + h.scoreBonus;
  const awayBase = 84 + getPlayStyleScoreModifier(away.team.playStyle) + a.scoreBonus;
  const centre = ((homeBase + awayBase) / 2 + tempo) * share + noise() * 6 * Math.sqrt(share);
  let homeScore = Math.max(1, Math.round(centre + margin / 2));
  let awayScore = Math.max(1, Math.round(centre - margin / 2));
  if (period === 'overtime' && homeScore === awayScore) {
    if (rng() < homeRead) homeScore += 2;
    else awayScore += 2;
  }
  return {
    homeScore, awayScore,
    homeBoxScore: createTeamBoxScore(home.team, homeScore, h, home.tactics, rng, splitRotation(home.rotation, period), legacyFullRosterFit),
    awayBoxScore: createTeamBoxScore(away.team, awayScore, a, away.tactics, rng, splitRotation(away.rotation, period), legacyFullRosterFit),
  };
}

export function combineBoxScores(first: PlayerBoxScore[], second: PlayerBoxScore[], overtime: PlayerBoxScore[], rotation: RotationPlan) {
  const rows = new Map<string, PlayerBoxScore>();
  for (const row of [...first, ...second, ...overtime]) {
    const prior = rows.get(row.playerId);
    const shooting = mergeShotLines(prior?.shooting, row.shooting);
    const abilityEvidence = mergeAbilityCounts(prior?.abilityEvidence, row.abilityEvidence);
    rows.set(row.playerId, prior ? {
      ...prior, minutes: prior.minutes + row.minutes, points: prior.points + row.points,
      rebounds: prior.rebounds + row.rebounds, assists: prior.assists + row.assists,
      ...(prior.appeared || row.appeared ? { appeared: true as const } : {}),
      ...(prior.personalFouls !== undefined || row.personalFouls !== undefined
        ? { personalFouls: (prior.personalFouls ?? 0) + (row.personalFouls ?? 0) } : {}),
      ...(shooting ? { shooting } : {}),
      ...(abilityEvidence ? { abilityEvidence } : {}),
    } : { ...row });
  }
  return rotation.flatMap(({ playerId }) => rows.get(playerId) ?? []);
}

type TacticalModifier = {
  scoreBonus: number;
  varianceBonus: number;
  assistBonus: number;
  reboundBonus: number;
  starUsageBonus: number;
  guardUsageBonus: number;
  bigUsageBonus: number;
};

function getTacticalModifier(tactics: TacticalSettings): TacticalModifier {
  const modifier: TacticalModifier = {
    scoreBonus: 0,
    varianceBonus: 0,
    assistBonus: 0,
    reboundBonus: 0,
    starUsageBonus: 0,
    guardUsageBonus: 0,
    bigUsageBonus: 0,
  };

  if (tactics.pace === 'Fast') {
    modifier.varianceBonus += 4;
  }

  if (tactics.pace === 'Slow') {
    modifier.varianceBonus -= 3;
  }

  if (tactics.offensiveFocus === 'Three-Point Heavy') {
    modifier.scoreBonus += 5;
    modifier.varianceBonus += 5;
    modifier.guardUsageBonus += 8;
  }

  if (tactics.offensiveFocus === 'Inside') {
    modifier.scoreBonus += 2;
    modifier.bigUsageBonus += 10;
    modifier.reboundBonus += 1;
  }

  if (tactics.offensiveFocus === 'Transition') {
    modifier.scoreBonus += 6;
    modifier.guardUsageBonus += 5;
  }

  if (tactics.defensiveStyle === 'Press') {
    modifier.scoreBonus += 3;
    modifier.varianceBonus += 4;
  }

  if (tactics.defensiveStyle === 'Zone') {
    modifier.scoreBonus -= 2;
  }

  if (tactics.reboundingFocus === 'Crash Boards') {
    modifier.reboundBonus += 3;
    modifier.scoreBonus += 1;
  }

  if (tactics.reboundingFocus === 'Get Back') {
    modifier.reboundBonus -= 1;
  }

  if (tactics.usageFocus === 'Star Player') modifier.starUsageBonus += 16;
  if (tactics.usageFocus === 'Guards') modifier.guardUsageBonus += 12;
  if (tactics.usageFocus === 'Bigs') modifier.bigUsageBonus += 12;

  return modifier;
}

function getPlayStyleScoreModifier(playStyle: string) {
  const lowered = playStyle.toLowerCase();

  if (lowered.includes('fast') || lowered.includes('transition') || lowered.includes('three')) {
    return 8;
  }

  if (lowered.includes('slow') || lowered.includes('defence') || lowered.includes('defense') || lowered.includes('rim protection')) {
    return -3;
  }

  return 2;
}

function createTeamBoxScore(
  team: Team,
  teamScore: number,
  modifier: TacticalModifier,
  tactics: TacticalSettings,
  rng: () => number,
  rotation: RotationPlan,
  legacyFullRosterFit: boolean,
): PlayerBoxScore[] {
  const entries = new Map(rotation.map((entry) => [entry.playerId, entry]));
  const bestOverall = tactics.usageFocus === 'Star Player'
    ? Math.max(...team.roster.filter((player) => legacyFullRosterFit || (entries.get(player.id)?.minutes ?? 0) > 0).map((player) => player.overall))
    : Infinity;
  const usageWeights = team.roster.map((player) => {
    const minutes = entries.get(player.id)?.minutes ?? 0;
    const starBoost = tactics.usageFocus === 'Star Player' && player.overall >= bestOverall ? modifier.starUsageBonus : 0;
    const guardBoost = ['PG', 'SG'].includes(player.position) ? modifier.guardUsageBonus : 0;
    const bigBoost = ['PF', 'C'].includes(player.position) ? modifier.bigUsageBonus : 0;
    const fatiguePenalty = (player.fatigue ?? 0) * 0.12;

    return minutes * Math.max(1, getEffectiveOverall(player) + player.form * 0.25 + starBoost + guardBoost + bigBoost - fatiguePenalty + randomBetween(-8, 8, rng));
  });
  const pointsByPlayer = splitTeamPoints(teamScore, usageWeights);

  return team.roster.map((player, index) => {
    const minutes = entries.get(player.id)?.minutes ?? 0;
    const points = pointsByPlayer[index];
    const injuryMultiplier = player.injury ? 0.86 : 1;

    return {
      playerId: player.id,
      playerName: player.name,
      teamId: team.id,
      teamName: team.name,
      minutes,
      isStarter: entries.get(player.id)?.isStarter ?? false,
      points,
      rebounds: minutes <= 0 ? 0 : Math.max(0, Math.round((createRebounds(player, rng) + modifier.reboundBonus) * minutes / 28 * injuryMultiplier)),
      assists: minutes <= 0 ? 0 : Math.max(0, Math.round((createAssists(player, rng) + modifier.assistBonus) * minutes / 28 * injuryMultiplier)),
    };
  }).filter((player) => player.minutes > 0 || player.points > 0);
}

function splitTeamPoints(teamScore: number, weights: number[]) {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total === 0) return weights.map(() => 0);
  const shares = weights.map((weight) => teamScore * weight / total);
  const points = shares.map(Math.floor);
  const unassigned = teamScore - points.reduce((sum, value) => sum + value, 0);
  const order = shares.map((share, index) => ({ index, remainder: share - points[index] }))
    .filter(({ index }) => weights[index] > 0)
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of order.slice(0, unassigned)) points[index]++;
  return points;
}

function getEffectiveOverall(player: Player) {
  const injuryPenalty = player.injury?.severity === 'Major'
    ? 12
    : player.injury?.severity === 'Minor'
      ? 7
      : player.injury?.severity === 'Knock'
        ? 3
        : 0;

  return Math.max(35, player.overall - injuryPenalty);
}

function createRebounds(player: Player, rng: () => number) {
  if (player.position === 'C') return randomBetween(7, 14, rng);
  if (player.position === 'PF') return randomBetween(6, 12, rng);
  if (player.position === 'SF') return randomBetween(4, 9, rng);
  return randomBetween(2, 6, rng);
}

function createAssists(player: Player, rng: () => number) {
  if (player.position === 'PG') return randomBetween(5, 12, rng);
  if (player.position === 'SG') return randomBetween(3, 8, rng);
  if (player.position === 'SF') return randomBetween(2, 6, rng);
  return randomBetween(1, 4, rng);
}

function createSummary(home: Team, away: Team, homeScore: number, awayScore: number) {
  const [winner, loser] = homeScore > awayScore ? [home, away] : [away, home];
  const margin = Math.abs(homeScore - awayScore);
  return `${winner.name} beat ${loser.name} by ${margin} ${margin === 1 ? 'point' : 'points'}.`;
}

function randomBetween(min: number, max: number, rng: () => number) {
  return Math.floor(rng() * (max - min + 1)) + min;
}
