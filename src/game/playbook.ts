import type { Player, Position, RotationPlan } from '../types/basketball';
import { resolvedRole, type OffensiveRole, type ShotZone } from './playerSkills';
import { dutyLead, type StaffDepartment } from './staffDepartment';
import { setPlays, type SetPlay, type TacticalSettings } from './tactics';

export type CoachPlayProfile = {
  name: string;
  style: 'Drive and kick' | 'Half-court organiser' | 'Run and space';
  preferredPlay: SetPlay;
  knowledge: number;
};

export const playNotes: Record<SetPlay, { description: string; fit: string }> = {
  'Corner Kickout': { description: 'Put a creator on the ball and look for a corner catch.', fit: 'Lead Creator → Corner Spacer' },
  'High Pick-and-Roll': { description: 'Run through a creator and target the rolling big near the basket.', fit: 'Lead Creator → Roll Big' },
  'Early Outlet': { description: 'Find a guard or wing early for a rim run or an above-the-break three.', fit: 'Lead Creator → PG, SG or SF' },
};

export function playbookCall(value: unknown): SetPlay | undefined {
  return setPlays.find((play) => value === play);
}

export function coachPlayProfile(department?: StaffDepartment): CoachPlayProfile {
  const { member } = dutyLead(department, 'lineup');
  const name = member.name;
  const knowledge = Number.isFinite(member.tacticalKnowledge) ? member.tacticalKnowledge : 0;
  if (member.role === 'Offensive Coordinator') return { name, knowledge, style: 'Drive and kick', preferredPlay: 'Corner Kickout' };
  if (member.personality === 'Youth Focused') return { name, knowledge, style: 'Run and space', preferredPlay: 'Early Outlet' };
  return { name, knowledge, style: 'Half-court organiser', preferredPlay: 'High Pick-and-Roll' };
}

function receiverFits(play: SetPlay, role: OffensiveRole, position: Position) {
  if (play === 'Corner Kickout') return role === 'Corner Spacer';
  if (play === 'High Pick-and-Roll') return role === 'Roll Big';
  return position === 'PG' || position === 'SG' || position === 'SF';
}
function zoneFits(play: SetPlay, zone: ShotZone) {
  if (play === 'Corner Kickout') return zone === 'corner';
  if (play === 'High Pick-and-Roll') return zone === 'rim' || zone === 'paint';
  return zone === 'rim' || zone === 'above';
}

export function playHandlerWeight(play: SetPlay | undefined, role: OffensiveRole) {
  return play && role === 'Lead Creator' ? 1.5 : 1;
}
export function playShooterWeight(play: SetPlay | undefined, role: OffensiveRole, position: Position) {
  if (!play || !receiverFits(play, role, position)) return 1;
  return play === 'Early Outlet' ? 1.65 : 2.2;
}
export function playZoneWeight(play: SetPlay | undefined, zone: ShotZone) {
  if (!play) return 1;
  return zoneFits(play, zone) ? (play === 'Corner Kickout' ? 2.35 : play === 'High Pick-and-Roll' ? 2.05 : 1.8) : 1;
}

export function playExecutionEdge(
  play: SetPlay | undefined, coach: CoachPlayProfile | undefined,
  handlerRole: OffensiveRole, shooterRole: OffensiveRole, shooterPosition: Position,
  zone: ShotZone, distinctPlayers: boolean,
) {
  if (!play || coach?.preferredPlay !== play || !Number.isFinite(coach.knowledge) || !distinctPlayers
    || handlerRole !== 'Lead Creator' || !receiverFits(play, shooterRole, shooterPosition) || !zoneFits(play, zone)) return 0;
  return .025 * Math.max(0, Math.min(1, (coach.knowledge - 50) / 45));
}

export function findResolvedPlayPair<T>(play: SetPlay, players: readonly T[], describe: (player: T) => {
  id: string; role: OffensiveRole; position: Position;
}) {
  const candidates = players.map((player) => ({ player, ...describe(player) }));
  for (const handler of candidates) {
    if (handler.role !== 'Lead Creator') continue;
    const receiver = candidates.find((entry) => entry.id !== handler.id && receiverFits(play, entry.role, entry.position));
    if (receiver) return { handler: handler.player, receiver: receiver.player };
  }
  return undefined;
}

export function livePlayPair(play: SetPlay, roster: Player[], five: readonly string[], tactics: TacticalSettings, respectPreference = false) {
  const players = five.flatMap((id) => {
    const player = roster.find((entry) => entry.id === id);
    return player ? [player] : [];
  });
  return playerPlayPair(play, players, tactics, respectPreference);
}

function playerPlayPair(play: SetPlay, players: Player[], tactics: TacticalSettings, respectPreference: boolean) {
  return findResolvedPlayPair(play, players, (player) => ({
    id: player.id, role: resolvedRole(player, tactics.playerRoles?.[player.id],respectPreference), position: player.position,
  }));
}

export function findPlayPair(play: SetPlay, players: Player[], tactics: TacticalSettings, rotation: RotationPlan, respectPreference = false) {
  const plannedMinutes = new Map(rotation.map(({ playerId, minutes }) => [playerId, minutes]));
  const eligible = players.filter(({ id, injury }) => (plannedMinutes.get(id) ?? 0) > 0 && !injury)
    .sort((a, b) => (plannedMinutes.get(b.id) ?? 0) - (plannedMinutes.get(a.id) ?? 0));
  return playerPlayPair(play, eligible, tactics, respectPreference);
}
