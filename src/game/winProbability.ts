import type { PreparationEdge } from './managerRoutine';
import { defaultTactics, type TacticalSettings } from './tactics';
import { resolveGameRotation, rotationAverage } from './rotation';
import type { RotationPlan, Team } from '../types/basketball';

export type WinProbabilityBreakdown = {
  homeWinProbability: number;
  awayWinProbability: number;
  matchupLabel: string;
};

type WinProbabilityOptions = {
  neutralVenue?: boolean;
  legacyFullRosterFit?: boolean; // Preserve the continuation of a match saved before rotation-aware tactical fit.
  homeTactics?: TacticalSettings;
  awayTactics?: TacticalSettings;
  homeRotation?: RotationPlan | null;
  awayRotation?: RotationPlan | null;
  homePreparation?: PreparationEdge;
  awayPreparation?: PreparationEdge;
};

const MIN_WIN_CHANCE = 0.05;
const MAX_WIN_CHANCE = 0.95;

export function calculateWinProbability(
  homeTeam: Team,
  awayTeam: Team,
  options: WinProbabilityOptions = {},
): WinProbabilityBreakdown {
  const homeTactics = options.homeTactics ?? defaultTactics;
  const awayTactics = options.awayTactics ?? defaultTactics;
  const homeRotation = resolveGameRotation(homeTeam, options.homeRotation);
  const awayRotation = resolveGameRotation(awayTeam, options.awayRotation);
  const homeStrength = calculateBaseStrength(homeTeam, homeRotation) + (options.neutralVenue ? 0 : 3) + calculateTacticalFit(tacticalRoster(homeTeam, homeRotation, options.legacyFullRosterFit), homeTactics, awayTactics);
  const awayStrength = calculateBaseStrength(awayTeam, awayRotation) + calculateTacticalFit(tacticalRoster(awayTeam, awayRotation, options.legacyFullRosterFit), awayTactics, homeTactics);
  const prepStrength = (edge?: PreparationEdge) => (edge?.attack ?? 0) + (edge?.defence ?? 0);
  const strengthDifference = homeStrength + prepStrength(options.homePreparation) - awayStrength - prepStrength(options.awayPreparation);
  const rawHomeProbability = 1 / (1 + Math.exp(-strengthDifference / 10));
  const homeWinProbability = clamp(rawHomeProbability, MIN_WIN_CHANCE, MAX_WIN_CHANCE);
  const awayWinProbability = 1 - homeWinProbability;

  return {
    homeWinProbability,
    awayWinProbability,
    matchupLabel: getMatchupLabel(homeWinProbability),
  };
}

function calculateBaseStrength(team: Team, rotation: RotationPlan) {
  const overall = rotationAverage(team, rotation, (player) => player.overall);
  const starterOverall = rotationAverage(team, rotation, (player) => player.overall, true) || overall;
  const morale = rotationAverage(team, rotation, (player) => player.morale);
  const form = rotationAverage(team, rotation, (player) => player.form);
  return overall * 0.58 + starterOverall * 0.20 + morale * 0.10 + form * 0.08 + team.reputation * 0.04;
}

function tacticalRoster(team: Team, rotation: RotationPlan, legacy?: boolean) {
  if (legacy) return team.roster;
  const activeIds = new Set(rotation.filter(({ minutes }) => minutes > 0).map(({ playerId }) => playerId));
  return team.roster.filter(({ id }) => activeIds.has(id));
}

function calculateTacticalFit(roster: Team['roster'], ownTactics: TacticalSettings, opponentTactics: TacticalSettings) {
  let modifier = 0;
  const archetypes = roster.map((player) => player.archetype);

  if (ownTactics.pace === 'Fast') {
    modifier += countFits(archetypes, ['Slasher', 'Two-Way Wing', 'Floor General']) * 0.35;
    if (opponentTactics.reboundingFocus === 'Get Back' || opponentTactics.pace === 'Slow') modifier -= 1.5;
  }

  if (ownTactics.pace === 'Slow') {
    modifier += countFits(archetypes, ['Veteran Leader', 'Floor General', 'Rim Protector', 'Playmaking Big']) * 0.3;
    if (opponentTactics.defensiveStyle === 'Press') modifier -= 1;
  }

  if (ownTactics.offensiveFocus === 'Three-Point Heavy') {
    modifier += countFits(archetypes, ['Sharpshooter', 'Stretch Big', 'Floor General', 'Playmaking Big']) * 0.35;
    if (opponentTactics.defensiveStyle === 'Zone') modifier += 1.5;
  }

  if (ownTactics.offensiveFocus === 'Inside') {
    modifier += countFits(archetypes, ['Rim Protector', 'Glass Cleaner', 'Playmaking Big', 'Slasher']) * 0.35;
    if (opponentTactics.defensiveStyle === 'Zone') modifier -= 1.5;
  }

  if (ownTactics.defensiveStyle === 'Press') {
    modifier += countFits(archetypes, ['Lockdown Defender', 'Two-Way Wing', 'Slasher']) * 0.3;
    if (opponentTactics.pace === 'Slow') modifier -= 1;
  }

  if (ownTactics.defensiveStyle === 'Zone') {
    modifier += countFits(archetypes, ['Rim Protector', 'Glass Cleaner', 'Veteran Leader']) * 0.3;
    if (opponentTactics.offensiveFocus === 'Three-Point Heavy') modifier -= 1.5;
  }

  if (ownTactics.reboundingFocus === 'Crash Boards') {
    modifier += countFits(archetypes, ['Glass Cleaner', 'Rim Protector']) * 0.35;
    if (opponentTactics.pace === 'Fast' || opponentTactics.offensiveFocus === 'Transition') modifier -= 1.5;
  }

  if (ownTactics.usageFocus === 'Star Player') {
    const star = Math.max(...roster.map((player) => player.overall));
    if (star >= 80) modifier += 1.5;
    if (opponentTactics.defensiveStyle === 'Zone') modifier -= 0.75;
  }

  if (ownTactics.usageFocus === 'Guards') {
    modifier += countPositions(roster, ['PG', 'SG'], 74) * 0.4;
    if (opponentTactics.defensiveStyle === 'Press') modifier -= 0.75;
  }

  if (ownTactics.usageFocus === 'Bigs') {
    modifier += countPositions(roster, ['PF', 'C'], 74) * 0.4;
    if (opponentTactics.defensiveStyle === 'Zone') modifier -= 0.75;
  }

  return modifier;
}

function countFits(archetypes: string[], fits: string[]) {
  return archetypes.filter((archetype) => fits.includes(archetype)).length;
}

function countPositions(roster: Team['roster'], positions: string[], minimumOverall: number) {
  return roster.filter((player) => positions.includes(player.position) && player.overall >= minimumOverall).length;
}

function getMatchupLabel(homeWinProbability: number) {
  if (homeWinProbability >= 0.72) return 'Strong advantage';
  if (homeWinProbability >= 0.58) return 'Slight advantage';
  if (homeWinProbability >= 0.42) return 'Even matchup';
  if (homeWinProbability >= 0.28) return 'Risky matchup';
  return 'Major underdog';
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
