import type { Player, Position } from '../types/basketball';
import { playerSkills, type Skill } from './playerSkills';

export const courtPositions: readonly Position[] = ['PG','SG','SF','PF','C'];
export const positionSkills: Record<Position, readonly Skill[]> = {
  PG:['handle','pass','above','perimeter'],
  SG:['corner','above','mid','handle','perimeter'],
  SF:['finish','corner','mid','perimeter','defensiveBoard'],
  PF:['paint','finish','protect','offensiveBoard','defensiveBoard'],
  C:['finish','paint','protect','offensiveBoard','defensiveBoard'],
};
export const SECONDARY_POSITION_READY = 70;
export function adjacentPositions(primary: Position): Position[] {
  const index = courtPositions.indexOf(primary);
  return index < 0 ? [] : courtPositions.filter((_, i) => Math.abs(i-index) === 1);
}
/** This is experience with a role, separate from overall and shot ratings. */
export function positionFamiliarity(player: Player, position: Position): number {
  if (position === player.position) return 100;
  if (!adjacentPositions(player.position).includes(position)) return 0;
  const saved = player.positionFamiliarity?.[position];
  if (typeof saved === 'number' && Number.isFinite(saved)) return Math.max(0, Math.min(100, Math.round(saved*10)/10));
  const ratings = playerSkills(player);
  const skills = positionSkills[position];
  const fit = skills.reduce((sum, skill) => sum + ratings[skill], 0) / skills.length - player.overall;
  // Adjacent readiness is stable and conservative, not a new random attribute.
  return Math.max(20, Math.min(75, Math.round(48 + fit*1.4 +
    (player.archetype === 'Two-Way Wing' || player.archetype === 'Playmaking Big' ? 10 : 0))));
}
export function secondaryPositions(player: Player) {
  return adjacentPositions(player.position).filter(position => positionFamiliarity(player, position) >= SECONDARY_POSITION_READY);
}
export function practicePosition(player: Player, position: Position, coachFit = 50, intensity: 'Light'|'Normal'|'Hard' = 'Normal'): Player {
  if (!adjacentPositions(player.position).includes(position) || player.injury || (player.fatigue ?? 0) >= 96) return player;
  const prior = positionFamiliarity(player, position);
  const age = player.age <= 22 ? 1.2 : player.age <= 30 ? 1 : .75;
  const growth = (intensity === 'Light' ? .7 : intensity === 'Hard' ? 1.1 : 1) *
    (.6 + Math.max(0, Math.min(100, coachFit))/100) * age * Math.max(.25, 1-(player.fatigue ?? 0)/130);
  const after = Math.min(100, Math.round((prior + growth)*10)/10);
  if (after <= prior) return player;
  return { ...player, positionFamiliarity: {...player.positionFamiliarity,[position]:after} };
}
