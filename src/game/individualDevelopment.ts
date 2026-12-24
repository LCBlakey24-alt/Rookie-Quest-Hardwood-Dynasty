import type { Player, Team } from '../types/basketball';
import { handSkills } from './courtSkills';
import { playerSkills } from './playerSkills';
import { projectOffseasonRoster } from './contractOffseason';

export const WEAK_HAND_CAMP_FATIGUE = 18;
export function weakHandCampCandidate(player: Player) {
  const hands = handSkills(player, playerSkills(player).handle);
  const hand: 'left' | 'right' = hands.dominant === 'left' ? 'right' : 'left';
  const gap = Math.abs(hands.left - hands.right);
  const current = typeof player.weakHandTraining === 'number' && Number.isFinite(player.weakHandTraining)
    ? Math.max(0, Math.min(8, Math.floor(player.weakHandTraining))) : 0;
  const gain = player.injury ? 0 : Math.max(0, Math.min(player.age <= 24 ? 3 : player.age <= 31 ? 2 : 1, gap - 1, 8 - current));
  return { hand, before: hands[hand], after: hands[hand] + gain, gain, current };
}

export function campOptions(team: Team) {
  const projection = projectOffseasonRoster(team);
  // The camp opens the day after the last game, so nobody who ended the season hurt can take part.
  const incumbents = new Set(team.roster.filter((player) => player.contract?.annualWage !== 0 && !player.injury).map(({ id }) => id));
  return projection.team.roster.filter((player) => incumbents.has(player.id))
    .map((player) => ({ player, ...weakHandCampCandidate(player) })).filter(({ gain }) => gain > 0);
}

export function completeOffseasonCamp(team: Team, returning: Team, selectedId: string | undefined, completedSeason: number): Team {
  if (!selectedId || !team.roster.some((p) => p.id === selectedId && p.contract?.annualWage !== 0 && !p.injury)) return returning;
  const player = returning.roster.find((p) => p.id === selectedId);
  if (!player || (player.lastHandCamp?.season ?? 0) >= completedSeason) return returning;
  const { hand, before, after, current, gain } = weakHandCampCandidate(player);
  if (!gain) return returning;
  return { ...returning, roster: returning.roster.map((p) => p.id !== selectedId ? p : {
    ...p, weakHandTraining: current + gain, fatigue: WEAK_HAND_CAMP_FATIGUE,
    lastHandCamp: { season: completedSeason, hand, before, after },
  }) };
}
