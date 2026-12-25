import type { Player, PlayerDevelopmentChange, RotationPlan, Team } from '../types/basketball';
import {ageCurveDevelopmentMultiplier} from './careerAging';
import {reviewPeakForecast} from './peakForecast';
import type { PlayerBoxScore } from './simulateGame';
import { getRotationEntry, normaliseRotation } from './rotation';

export function applyPostGameDevelopment(team: Team, rotation: RotationPlan, evidence?:{season:number;fixtureId:string;box?:readonly PlayerBoxScore[]}): { team: Team; changes: PlayerDevelopmentChange[] } {
  const normalisedRotation = normaliseRotation(team, rotation);
  const changes: PlayerDevelopmentChange[] = [];

  const roster = team.roster.map((player) => {
    const line=evidence?.box?.find(row=>row.playerId===player.id&&row.teamId===team.id);
    const minutes = evidence?line?.minutes??0:getRotationEntry(normalisedRotation, player.id)?.minutes ?? 0;
    const observed=evidence?reviewPeakForecast(player,{...evidence,line}):player;
    const { progressGain, overallAfter, nextProgress } = developmentAfterGame(observed, minutes);

    changes.push({
      playerId: player.id,
      playerName: player.name,
      minutes,
      progressGain,
      nextProgress,
      overallBefore: player.overall,
      overallAfter,
      potential: observed.potential,
      note: observed.potential!==player.potential?`Expected Peak revised ${player.potential} → ${observed.potential}. ${observed.peakForecast?.lastChange?.reason??''}.`:createDevelopmentNote(observed, minutes, progressGain, overallAfter),
    });

    return {
      ...observed,
      overall: overallAfter,
      developmentProgress: nextProgress,
    };
  });

  return {
    team: { ...team, roster },
    changes,
  };
}

/** Shared by postgame settlement and the deferred processing of rival appearances. */
export function developmentAfterGame(player: Player, minutes: number) {
  return applyProgress(player, calculateProgressGain(player, minutes));
}

/** An off-screen host can coach a loanee but cannot create match appearances.
 * Use the player's normal development factors at a reduced practice rate. */
export function developmentAfterLoanTraining(player: Player, roleMinutes: number) {
  return applyProgress(player, Math.round(.7 * calculateProgressGain(player, roleMinutes)));
}

function applyProgress(player: Player, progressGain: number) {
  const currentProgress = player.developmentProgress ?? 0;
  const rawNextProgress = currentProgress + progressGain;
  const canImprove = player.overall < player.potential;
  const overallGain = canImprove ? Math.floor(rawNextProgress / 100) : 0;
  const overallAfter = Math.min(player.potential, player.overall + overallGain);
  const nextProgress = canImprove ? rawNextProgress % 100 : 100;
  return { progressGain, overallAfter, nextProgress };
}

function calculateProgressGain(player: Player, minutes: number) {
  if (player.overall >= player.potential) return 0;

  const ageMultiplier = ageCurveDevelopmentMultiplier(player) ?? (player.age <= 20
    ? 1.45
    : player.age <= 23
      ? 1.25
      : player.age <= 26
        ? 0.9
        : player.age <= 30
          ? 0.45
          : 0.15);
  const potentialGap = Math.max(0, player.potential - player.overall);
  const potentialMultiplier = 1 + Math.min(0.55, potentialGap / 35);
  const minutesMultiplier = minutes >= 28
    ? 1.25
    : minutes >= 18
      ? 1
      : minutes >= 8
        ? 0.65
        : minutes > 0
          ? 0.35
          : 0.08;
  const roleMultiplier = player.role === 'Prospect'
    ? 1.2
    : player.role === 'Rotation'
      ? 1
      : player.role === 'Starter'
        ? 0.95
        : 0.75;
  const formMultiplier = player.form >= 78
    ? 1.18
    : player.form <= 60
      ? 0.75
      : 1;
  const moraleMultiplier = player.morale >= 78
    ? 1.15
    : player.morale <= 60
      ? 0.75
      : 1;
  const fatigueMultiplier = (player.fatigue ?? 0) >= 80
    ? 0.45
    : (player.fatigue ?? 0) >= 65
      ? 0.7
      : 1;
  const injuryMultiplier = player.injury
    ? 0.35
    : 1;

  return Math.max(0, Math.round(8 * ageMultiplier * potentialMultiplier * minutesMultiplier * roleMultiplier * formMultiplier * moraleMultiplier * fatigueMultiplier * injuryMultiplier));
}

function createDevelopmentNote(player: Player, minutes: number, progressGain: number, overallAfter: number) {
  if (overallAfter > player.overall) return `${player.name} improved to ${overallAfter} OVR after strong development progress.`;
  if (player.overall >= player.potential) return `${player.name} is currently at their Expected Peak; further sustained evidence can revise the forecast.`;
  if (player.injury) return `${player.name}'s development was slowed by injury management.`;
  if ((player.fatigue ?? 0) >= 75) return `${player.name}'s high fatigue slowed development.`;
  if (minutes >= 18 && progressGain > 0) return `${player.name} gained useful development from meaningful minutes.`;
  if (minutes <= 4) return `${player.name} gained little development due to limited minutes.`;

  return `${player.name} made steady development progress.`;
}
