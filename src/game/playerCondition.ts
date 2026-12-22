import type { Player, PlayerConditionChange, PlayerInjury, RotationPlan, Team } from '../types/basketball';
import type { PlayerBoxScore } from './simulateGame';
import { shortRestExposure } from './matchWorkload';
import type { TrainingFocus } from '../components/TrainingScreen';
import { advanceKneeCase, newKneeCase, RECOVERY_MINUTES } from './medicalRoom';
import { getRotationEntry, normaliseRotation } from './rotation';

type Workload = { clearDays?: number; recoverySlots: number; regulationMinutes?: number };

export function applyPostGameCondition(
  team: Team,
  rotation: RotationPlan,
  trainingFocus: TrainingFocus,
  playedMinutes?: ReadonlyMap<string, number>,
  workload?: Workload,
  box?: readonly PlayerBoxScore[],
): { team: Team; changes: PlayerConditionChange[] } {
  const normalisedRotation = normaliseRotation(team, rotation);
  const changes: PlayerConditionChange[] = [];

  const updatedRoster = team.roster.map((player) => {
    const entry = getRotationEntry(normalisedRotation, player.id);
    const minutes = (workload ? playedMinutes?.get(player.id) : undefined) ?? entry?.minutes ?? getRoleExpectedMinutes(player);
    const previousFatigue = player.fatigue ?? 0;
    const medicalCase = player.injury?.medical;
    const recoveryMinutes = medicalCase ? (playedMinutes?.get(player.id) ?? minutes) : minutes;
    const skippedRecovery = Boolean(medicalCase && workload?.clearDays === 0 && recoveryMinutes <= RECOVERY_MINUTES);
    const rehabBonus = workload && (workload.clearDays ?? 0) >= 3 && workload.recoverySlots >= 2 ? 1 : 0;
    const updatedExistingInjury = skippedRecovery ? player.injury! : progressInjury(player.injury ?? null, recoveryMinutes, rehabBonus);
    const fatigueChange = gameFatigueChange(minutes, trainingFocus, updatedExistingInjury, workload?.regulationMinutes);
    const moraleChange = getMoraleChange(player, minutes, updatedExistingInjury);
    const nextFatigue = clamp(previousFatigue + fatigueChange, 0, 99);
    const createdInjury = medicalCase || updatedExistingInjury || minutes === 0 ? null : maybeCreateInjury(player, minutes, nextFatigue, trainingFocus, workload);
    const nextInjury = createdInjury ?? updatedExistingInjury;
    const nextForm = postGameForm(player, minutes, box?.find(row => row.playerId === player.id),
      Boolean(updatedExistingInjury), Boolean(createdInjury));
    const nextMorale = clamp(player.morale + moraleChange + (createdInjury ? -1 : 0), 40, 99);

    changes.push({
      playerId: player.id,
      playerName: player.name,
      minutes,
      fatigueChange,
      formChange: nextForm - player.form,
      moraleChange: nextMorale - player.morale,
      nextFatigue,
      nextForm,
      nextMorale,
      injury: nextInjury,
      note: skippedRecovery ? 'No clear recovery day on this back-to-back.' : medicalCase && !nextInjury ? 'Sore knee recovery completed.'
        : createConditionNote(recoveryMinutes, fatigueChange, nextForm - player.form, nextMorale - player.morale, nextInjury, createdInjury),
    });

    return {
      ...player,
      fatigue: nextFatigue,
      form: nextForm,
      morale: nextMorale,
      injury: nextInjury,
    };
  });

  return {
    team: { ...team, roster: updatedRoster },
    changes,
  };
}

export function mergeManagedTeam(teams: Team[], managedTeam: Team): Team[] {
  return teams.map((team) => (team.id === managedTeam.id ? managedTeam : team));
}

export function getFitnessLabel(player: Player) {
  if (player.injury?.medical) return 'Minor: Sore knee · In recovery';
  if (player.injury) return `${player.injury.severity}: ${player.injury.type} (${player.injury.gamesRemaining})`;
  const fatigue = player.fatigue ?? 0;

  if (fatigue >= 80) return 'Exhausted';
  if (fatigue >= 65) return 'Tired';
  if (fatigue >= 45) return 'Managed';
  if (fatigue <= 15) return 'Fresh';
  return 'Fit';
}

export function gameFatigueChange(minutes: number, trainingFocus: TrainingFocus, injury: PlayerInjury | null, regulationMinutes?: number) {
  const conditioningReduction = trainingFocus === 'Conditioning' ? 2 : 0;
  const injuryPenalty = injury ? 2 : 0;

  const overtime = regulationMinutes === undefined ? 0 : Math.max(0, minutes - regulationMinutes);
  if (minutes >= 38) return 8 - conditioningReduction + injuryPenalty + Math.min(3, Math.floor(overtime / 4));
  if (minutes >= 32) return 5 - conditioningReduction + injuryPenalty;
  if (minutes >= 24) return 3 - conditioningReduction + injuryPenalty;
  if (minutes >= 12) return 1 - conditioningReduction;

  return injury ? -1 : -3;
}

// Form is short-term readiness. Preparation already affected today's match.
// Retain part of it, then respond to the same box score for either club.
// This leaves long-term improvement to player development.
export function postGameForm(player: Pick<Player, 'form' | 'fatigue'>, minutes: number,
  line?: PlayerBoxScore, recovering = false, injured = false) {
  const recent = Math.trunc((player.form - 70) * .6);
  const tired = minutes >= 38 || (player.fatigue ?? 0) >= 75;
  const rhythm = tired ? -2 : minutes >= 18 && minutes <= 34 ? 1 : 0;
  let performance = 0;
  // Avoid magnifying brief stints. Used possessions include turnovers.
  if (minutes >= 8 && line?.shooting && line.shooting.used > 0) {
    const impact = line.points - 1.05 * line.shooting.used
      + .6 * line.assists + .3 * line.rebounds - .12 * minutes;
    if (Number.isFinite(impact)) performance = clamp(Math.round(impact / 2), -4, 4);
  }
  return clamp(70 + recent + rhythm + performance - (injured ? 2 : recovering ? 1 : 0), 40, 99);
}

function getMoraleChange(player: Player, minutes: number, injury: PlayerInjury | null) {
  const promised = player.contract?.promisedMinutes;
  const negotiated = typeof promised === 'number' && promised >= 8 && promised <= 28;
  const expectedMinutes = negotiated ? promised : getRoleExpectedMinutes(player);
  if (negotiated && player.injury && minutes === 0) return 0;

  if (injury && minutes >= 24) return -1;
  if (minutes >= expectedMinutes + 6) return 1;
  if (minutes <= expectedMinutes - 10) return -2;
  if (minutes <= expectedMinutes - 6) return -1;

  return 0;
}

export function workloadInjuryRisk(minutes: number, fatigue: number, trainingFocus: TrainingFocus, workload?: Workload) {
  const baseRisk = fatigue >= 85 ? 0.18 : fatigue >= 72 ? 0.1 : fatigue >= 60 ? 0.05 : 0.015;
  const minutesRisk = minutes >= 38 ? 0.08 : minutes >= 32 ? 0.04 : 0;
  const conditioningReduction = trainingFocus === 'Conditioning' ? 0.04 : 0;
  const congested = shortRestExposure(minutes, workload?.clearDays)
    * (workload?.recoverySlots ? (workload.recoverySlots >= 2 ? .6 : .8) : 1);
  const overtime = Math.min(.035, Math.max(0, minutes - (workload?.regulationMinutes ?? Infinity)) * .003);
  return clamp(baseRisk + minutesRisk + congested + overtime - conditioningReduction, .005, .34);
}

function maybeCreateInjury(player: Player, minutes: number, fatigue: number, trainingFocus: TrainingFocus, workload?: Workload): PlayerInjury | null {
  const risk = workloadInjuryRisk(minutes, fatigue, trainingFocus, workload);
  const roll = deterministicRiskRoll(player.id, minutes, fatigue, player.form, player.morale);

  if (roll > risk) return null;

  if (fatigue >= 88 && minutes >= 34) {
    return { type: 'Strained hamstring', severity: 'Minor', gamesRemaining: 3 };
  }

  if (fatigue >= 75) {
    return newKneeCase(roll);
  }

  return { type: 'Heavy knock', severity: 'Knock', gamesRemaining: 1 };
}

function progressInjury(injury: PlayerInjury | null, minutes: number, rehabBonus: number): PlayerInjury | null {
  if (!injury) return null;
  if (injury.medical) return advanceKneeCase(injury, minutes, rehabBonus);

  const recovery = minutes <= 8 ? 1 : 0;
  const nextGamesRemaining = injury.gamesRemaining - recovery;

  if (nextGamesRemaining <= 0) return null;

  return { ...injury, gamesRemaining: nextGamesRemaining };
}

function getRoleExpectedMinutes(player: Player) {
  if (player.role === 'Starter') return 28;
  if (player.role === 'Rotation') return 16;
  if (player.role === 'Depth') return 7;
  return 4;
}

function createConditionNote(
  minutes: number,
  fatigueChange: number,
  formChange: number,
  moraleChange: number,
  injury: PlayerInjury | null,
  createdInjury: PlayerInjury | null,
) {
  if (createdInjury?.medical) return 'New sore knee case. Open the Medical Room to review options.';
  if (injury?.medical) return minutes > RECOVERY_MINUTES ? `Sore knee: no recovery progress after more than ${RECOVERY_MINUTES} minutes.` : 'Sore knee: completed a recovery game.';
  if (createdInjury) return `${createdInjury.severity} injury: ${createdInjury.type}. Reduce minutes to help recovery.`;
  if (injury) return `${injury.type} still needs managing for ${injury.gamesRemaining} game${injury.gamesRemaining === 1 ? '' : 's'}.`;
  if (fatigueChange >= 6) return `Heavy ${minutes}-minute workload increased fatigue.`;
  if (moraleChange < 0) return `Limited role affected morale.`;
  if (formChange > 0 && minutes >= 8) return 'Form picked up after the game.';
  if (formChange < 0 && minutes >= 8) return 'Form eased after the game. Practice boosts fade between fixtures.';
  if (fatigueChange < 0) return `Low minutes allowed recovery.`;

  if (formChange !== 0) return 'Recent form settled toward normal.';
  return 'Condition stayed steady.';
}

function deterministicRiskRoll(...values: Array<string | number>) {
  const text = values.join(':');
  let hash = 0;

  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 100000;
  }

  return (hash % 1000) / 1000;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
