import { RECOVERY_MINUTES } from './medicalRoom';
import type { Player, RotationPlan, Team } from '../types/basketball';
import type { SimulatedGameResult } from './simulateGame';

export type FixtureWorkload = Record<string, number>;
type End = 'home' | 'away';
export type WorkloadException = { playerId: string; playerName: string; side: End; cap: number; minutes: number; cause: 'Emergency' | 'Overtime' };

export function normaliseWorkload(value: unknown, team: Team, regulation: number): FixtureWorkload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const data = value as Record<string, unknown>;
  return Object.fromEntries(team.roster.flatMap(({id}) => {
    const cap = Object.hasOwn(data, id) ? data[id] : undefined;
    return typeof cap === 'number' && Number.isInteger(cap) && cap >= 0 && cap <= regulation ? [[id, cap]] : [];
  }));
}

/** Staff instructions may be replaced by the GM, but not an active medical recommendation. */
export function workloadLimit(player: Player, plan: FixtureWorkload): number {
  const medical = player.injury ? (player.injury.medical ? RECOVERY_MINUTES : 0) : Infinity;
  return Math.min(Object.hasOwn(plan, player.id) ? plan[player.id] : Infinity, medical);
}

export const workloadCapacity = (team: Team, plan: FixtureWorkload, regulation: number) =>
  team.roster.reduce((sum, p) => sum + Math.min(workloadLimit(p, plan), regulation), 0);

export function workloadRotation(team: Team, rotation: RotationPlan, plan: FixtureWorkload, regulation: number): RotationPlan {
  const ratings = new Map(team.roster.map((p) => [p.id, workloadLimit(p, plan)]));
  const rows = rotation.map((row) => ({...row, minutes: Math.min(row.minutes, ratings.get(row.playerId) ?? 0)}));
  let remaining = regulation * 5 - rows.reduce((sum, row) => sum + row.minutes, 0);
  while (remaining > 0) {
    const candidates = rows.filter((row) => row.minutes < Math.min(regulation, ratings.get(row.playerId) ?? 0));
    candidates.sort((a,b) => (b.minutes > 0 ? 1 : 0) - (a.minutes > 0 ? 1 : 0)
      || a.minutes - b.minutes || a.benchOrder - b.benchOrder);
    if (!candidates.length) break;
    candidates[0].minutes++;
    remaining--;
  }
  const ordered = [...rows].sort((a,b) => Number(b.minutes > 0) - Number(a.minutes > 0)
    || Number(b.isStarter) - Number(a.isStarter) || b.minutes - a.minutes);
  const starters = new Set(ordered.slice(0,5).map(({playerId}) => playerId));
  return rows.map((row) => ({...row, isStarter: starters.has(row.playerId)}));
}

export function recentWorkload(team: Team, results: readonly SimulatedGameResult[]) {
  const rows = results.filter((g) => g.homeTeamId === team.id || g.awayTeamId === team.id).slice(-3);
  const totals = new Map<string, number>();
  rows.forEach((game) => {
    const box = game.homeTeamId === team.id ? game.homeBoxScore : game.awayBoxScore;
    box?.forEach((line) => totals.set(line.playerId, (totals.get(line.playerId) ?? 0) + line.minutes));
  });
  return {games: rows.length, totals};
}
