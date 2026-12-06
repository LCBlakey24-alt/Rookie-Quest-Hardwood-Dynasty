import { resolveGameRotation } from './rotation';
import { recommendLineup } from './managerRoutine';
import type { StaffDepartment } from './staffDepartment';
import type { Fixture, RotationPlan, Team } from '../types/basketball';
import type { SimulatedGameResult } from './simulateGame';

type Move = { playerId: string; fromId: string; add: number };
export type FirstWeekChoice = { fixtureId: string; choice: 'manager' | 'staff' | 'prospect' | 'skip'; move?: Move; reviewed?: boolean };

export function openingFixture(fixtures: Fixture[], clubId: string) {
  return fixtures.find((fixture) => [fixture.homeTeamId, fixture.awayTeamId].includes(clubId));
}

export function suggestedProspectMove(team: Team, lineup: RotationPlan): Move | null {
  const byId = new Map(lineup.map((row) => [row.playerId, row]));
  const prospects = team.roster.filter((p) => !p.injury && (p.role === 'Prospect' || p.age <= 22)
    && byId.has(p.id) && !byId.get(p.id)?.isStarter && (byId.get(p.id)?.minutes ?? 40) <= 18)
    .sort((a, b) => b.potential - a.potential || a.age - b.age);
  for (const prospect of prospects) {
    const donor = team.roster.filter((p) => p.id !== prospect.id && !p.injury && (byId.get(p.id)?.minutes ?? 0) >= 14)
      .sort((a, b) => Number(b.position === prospect.position) - Number(a.position === prospect.position)
        || (byId.get(b.id)?.minutes ?? 0) - (byId.get(a.id)?.minutes ?? 0))[0];
    if (donor) return { playerId: prospect.id, fromId: donor.id, add: 6 };
  }
  return null;
}

export function lineupForOpeningChoice(
  team: Team, defaultPlan: RotationPlan, fixtureId: string, choice: FirstWeekChoice | undefined,
  department?: StaffDepartment, managerPlan: RotationPlan = defaultPlan,
): RotationPlan {
  if (choice?.fixtureId !== fixtureId) return defaultPlan;
  if (choice.choice === 'staff') return recommendLineup(team, department);
  if (choice.choice === 'manager') return resolveGameRotation(team, managerPlan);
  if (choice.choice !== 'prospect' || !choice.move) return defaultPlan;
  const plan = resolveGameRotation(team, managerPlan);
  const { playerId, fromId, add } = choice.move;
  const target = plan.find((row) => row.playerId === playerId);
  const donor = plan.find((row) => row.playerId === fromId);
  if (add !== 6 || playerId === fromId || !target || !donor || donor.minutes < 14 || target.minutes > 18 || target.isStarter
    || ![playerId, fromId].every((id) => team.roster.some((p) => p.id === id && !p.injury))) return defaultPlan;
  return plan.map((row) => row.playerId === playerId ? { ...row, minutes: row.minutes + add }
    : row.playerId === fromId ? { ...row, minutes: row.minutes - add } : row);
}

export function openingDecisionRead(game: SimulatedGameResult, teamId: string, decision: FirstWeekChoice) {
  const home = game.homeTeamId === teamId;
  const ours = home ? game.homeScore : game.awayScore;
  const theirs = home ? game.awayScore : game.homeScore;
  const rows = (home ? game.homeBoxScore : game.awayBoxScore) ?? [];
  const player = decision.choice === 'prospect' ? rows.find((row) => row.playerId === decision.move?.playerId) : undefined;
  const donor = decision.choice === 'prospect' ? rows.find((row) => row.playerId === decision.move?.fromId) : undefined;
  const starters = rows.filter(({ isStarter }) => isStarter).map(({ playerName }) => playerName);
  return { ours, theirs, player, donor, starters };
}
