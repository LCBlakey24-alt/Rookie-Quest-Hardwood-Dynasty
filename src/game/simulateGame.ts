import type { PracticeEffect, PreparationEdge } from './managerRoutine';
import { defaultTactics, type TacticalSettings } from './tactics';
import { calculateWinProbability } from './winProbability';
import { resolveGameRotation, rotationAverage } from './rotation';
import type { Player, RotationPlan, Team } from '../types/basketball';

export type PlayerBoxScore = {
  playerId: string;
  playerName: string;
  teamId: string;
  teamName: string;
  minutes: number;
  isStarter?: boolean; // Saved games from earlier builds do not have this field.
  points: number;
  rebounds: number;
  assists: number;
};

export type SimulatedGameResult = {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
  matchupLabel: string;
  homeBoxScore?: PlayerBoxScore[];
  awayBoxScore?: PlayerBoxScore[];
  topPerformers: PlayerBoxScore[];
  summary: string;
  playByPlay?: string[];
  managerPreparation?: PracticeEffect[];
};

type SimulateGameOptions = {
  homeTactics?: TacticalSettings;
  awayTactics?: TacticalSettings;
  homeRotation?: RotationPlan | null;
  awayRotation?: RotationPlan | null;
  homePreparation?: PreparationEdge;
  awayPreparation?: PreparationEdge;
  rng?: () => number;
};

export function simulateGame(homeTeam: Team, awayTeam: Team, options: SimulateGameOptions = {}): SimulatedGameResult {
  const homeTactics = options.homeTactics ?? defaultTactics;
  const rng = options.rng ?? Math.random;
  const awayTactics = options.awayTactics ?? defaultTactics;
  const homeModifier = getTacticalModifier(homeTactics);
  const awayModifier = getTacticalModifier(awayTactics);
  const homeRotation = resolveGameRotation(homeTeam, options.homeRotation);
  const awayRotation = resolveGameRotation(awayTeam, options.awayRotation);
  const winProbability = calculateWinProbability(homeTeam, awayTeam, { homeTactics, awayTactics, homeRotation, awayRotation, homePreparation: options.homePreparation, awayPreparation: options.awayPreparation });
  homeModifier.scoreBonus += (options.homePreparation?.attack ?? 0) - (options.awayPreparation?.defence ?? 0);
  awayModifier.scoreBonus += (options.awayPreparation?.attack ?? 0) - (options.homePreparation?.defence ?? 0);
  const homeWins = rng() <= winProbability.homeWinProbability;
  const winnerTeamId = homeWins ? homeTeam.id : awayTeam.id;
  const homeStrength = calculateTeamStrength(homeTeam, homeRotation) + 3 + homeModifier.strengthBonus;
  const awayStrength = calculateTeamStrength(awayTeam, awayRotation) + awayModifier.strengthBonus;
  const scores = createProbabilityAwareScoreline({
    rng,
    awayModifier,
    awayStrength,
    awayTeam,
    homeModifier,
    homeStrength,
    homeTeam,
    homeWins,
  });

  const homeBoxScore = createTeamBoxScore(homeTeam, scores.homeScore, homeModifier, homeTactics, rng, homeRotation);
  const awayBoxScore = createTeamBoxScore(awayTeam, scores.awayScore, awayModifier, awayTactics, rng, awayRotation);
  const topPerformers = [...homeBoxScore, ...awayBoxScore]
    .sort((a, b) => b.points + b.rebounds + b.assists - (a.points + a.rebounds + a.assists))
    .slice(0, 5);

  return {
    homeTeamId: homeTeam.id,
    awayTeamId: awayTeam.id,
    homeScore: scores.homeScore,
    awayScore: scores.awayScore,
    winnerTeamId,
    matchupLabel: winProbability.matchupLabel,
    homeBoxScore,
    awayBoxScore,
    topPerformers,
    summary: createSummary(homeTeam, awayTeam, scores.homeScore, scores.awayScore, homeTactics, winProbability.matchupLabel),
    playByPlay: createPlayByPlay(homeTeam, awayTeam, scores.homeScore, scores.awayScore, winnerTeamId, topPerformers),
  };
}

function createPlayByPlay(
  homeTeam: Team,
  awayTeam: Team,
  homeScore: number,
  awayScore: number,
  winnerTeamId: string,
  topPerformers: PlayerBoxScore[],
) {
  const winnerName = winnerTeamId === homeTeam.id ? homeTeam.shortName : awayTeam.shortName;
  const loserName = winnerTeamId === homeTeam.id ? awayTeam.shortName : homeTeam.shortName;
  const star = topPerformers[0];
  const margin = Math.abs(homeScore - awayScore);

  return [
    `Tip-off: ${homeTeam.shortName} vs ${awayTeam.shortName} underway.`,
    `Q1: Fast start as both teams trade early runs.`,
    `Q2: ${star?.playerName ?? 'A key starter'} sparks a momentum swing.`,
    `Halftime: ${homeTeam.shortName} ${Math.round(homeScore * 0.48)} - ${Math.round(awayScore * 0.48)} ${awayTeam.shortName}.`,
    `Q3: Defensive pressure rises and transition chances increase.`,
    `Q4: ${winnerName} execute late possessions with composure.`,
    `Final: ${winnerName} beat ${loserName} by ${margin}.`,
  ];
}

type TacticalModifier = {
  scoreBonus: number;
  strengthBonus: number;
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
    strengthBonus: 0,
    varianceBonus: 0,
    assistBonus: 0,
    reboundBonus: 0,
    starUsageBonus: 0,
    guardUsageBonus: 0,
    bigUsageBonus: 0,
  };

  if (tactics.pace === 'Fast') {
    modifier.scoreBonus += 7;
    modifier.varianceBonus += 4;
  }

  if (tactics.pace === 'Slow') {
    modifier.scoreBonus -= 5;
    modifier.varianceBonus -= 3;
    modifier.strengthBonus += 1;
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
    modifier.strengthBonus -= 1;
  }

  if (tactics.defensiveStyle === 'Zone') {
    modifier.scoreBonus -= 2;
    modifier.strengthBonus += 1;
  }

  if (tactics.reboundingFocus === 'Crash Boards') {
    modifier.reboundBonus += 3;
    modifier.scoreBonus += 1;
  }

  if (tactics.reboundingFocus === 'Get Back') {
    modifier.reboundBonus -= 1;
    modifier.strengthBonus += 1;
  }

  if (tactics.usageFocus === 'Star Player') modifier.starUsageBonus += 16;
  if (tactics.usageFocus === 'Guards') modifier.guardUsageBonus += 12;
  if (tactics.usageFocus === 'Bigs') modifier.bigUsageBonus += 12;

  return modifier;
}

function calculateTeamStrength(team: Team, rotation: RotationPlan) {
  const overall = rotationAverage(team, rotation, getEffectiveOverall);
  const morale = rotationAverage(team, rotation, (player) => player.morale);
  const form = rotationAverage(team, rotation, (player) => player.form);
  const fatigue = rotationAverage(team, rotation, (player) => player.fatigue ?? 0);
  return overall * 0.68 + morale * 0.14 + form * 0.14 + team.reputation * 0.08 - fatigue * 0.08;
}

type ScorelineInput = {
  awayModifier: TacticalModifier;
  awayStrength: number;
  awayTeam: Team;
  homeModifier: TacticalModifier;
  homeStrength: number;
  homeTeam: Team;
  homeWins: boolean;
  rng: () => number;
};

function createProbabilityAwareScoreline({
  awayModifier,
  awayStrength,
  awayTeam,
  homeModifier,
  homeStrength,
  homeTeam,
  homeWins,
  rng,
}: ScorelineInput) {
  let homeScore = createScore(homeStrength, awayStrength, homeTeam.playStyle, homeModifier, rng);
  let awayScore = createScore(awayStrength, homeStrength, awayTeam.playStyle, awayModifier, rng);

  if (homeWins && homeScore <= awayScore) {
    homeScore = awayScore + randomBetween(1, 9, rng);
  }

  if (!homeWins && awayScore <= homeScore) {
    awayScore = homeScore + randomBetween(1, 9, rng);
  }

  return { homeScore, awayScore };
}

function createScore(ownStrength: number, opponentStrength: number, playStyle: string, modifier: TacticalModifier, rng: () => number) {
  const styleBonus = getPlayStyleScoreModifier(playStyle);
  const strengthGap = (ownStrength - opponentStrength) * 0.9;
  const varianceRange = Math.max(3, 9 + modifier.varianceBonus);
  const variance = randomBetween(-varianceRange, varianceRange + 1, rng);
  const score = 84 + styleBonus + modifier.scoreBonus + strengthGap + variance;

  return Math.max(62, Math.round(score));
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
): PlayerBoxScore[] {
  const entries = new Map(rotation.map((entry) => [entry.playerId, entry]));
  const usageWeights = team.roster.map((player) => {
    const minutes = entries.get(player.id)?.minutes ?? 0;
    const starBoost = tactics.usageFocus === 'Star Player' && player.overall >= getTeamBestOverall(team) ? modifier.starUsageBonus : 0;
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

function getTeamBestOverall(team: Team) {
  return Math.max(...team.roster.map((player) => player.overall));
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

function createSummary(homeTeam: Team, awayTeam: Team, homeScore: number, awayScore: number, homeTactics: TacticalSettings, matchupLabel: string) {
  const winner = homeScore > awayScore ? homeTeam : awayTeam;
  const loser = homeScore > awayScore ? awayTeam : homeTeam;
  const margin = Math.abs(homeScore - awayScore);
  const tacticalNote = ` Matchup read: ${matchupLabel}. ${homeTeam.shortName} used ${homeTactics.pace.toLowerCase()} pace with ${homeTactics.offensiveFocus.toLowerCase()} offence.`;

  if (margin <= 3) {
    return `${winner.name} edged out ${loser.name} in a tense late-game finish.${tacticalNote}`;
  }

  if (margin >= 18) {
    return `${winner.name} controlled the game from early on and made a statement win.${tacticalNote}`;
  }

  return `${winner.name} found enough separation after half-time to beat ${loser.name}.${tacticalNote}`;
}



function randomBetween(min: number, max: number, rng: () => number) {
  return Math.floor(rng() * (max - min + 1)) + min;
}
