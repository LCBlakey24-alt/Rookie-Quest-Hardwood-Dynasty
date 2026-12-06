import { createFinalMatchup, createQuarterFinalMatchups, createSemiFinalMatchups } from './playoffs';
import type { SimulatedGameResult } from './simulateGame';
import type { Fixture, Standing } from '../types/basketball';

export function coversFixture(result: SimulatedGameResult, fixture: Pick<Fixture, 'homeTeamId' | 'awayTeamId'>) {
  return result.homeTeamId === fixture.homeTeamId && result.awayTeamId === fixture.awayTeamId;
}

export function remainingFixtures(fixtures: Fixture[], results: SimulatedGameResult[]) {
  return fixtures.filter((fixture) => !results.some((result) => coversFixture(result, fixture)));
}

export function nextPlayoffStage(standings: Standing[], results: SimulatedGameResult[]): Fixture[] {
  const stages = [
    createQuarterFinalMatchups(standings),
    createSemiFinalMatchups(standings, results),
    [createFinalMatchup(standings, results)].filter((matchup) => matchup !== null),
  ];
  for (const [index, stage] of stages.entries()) {
    const pending = stage.map((matchup) => ({
      id: matchup.id, round: index + 1,
      homeTeamId: matchup.homeSeed.standing.teamId, awayTeamId: matchup.awaySeed.standing.teamId,
    })).filter((fixture) => !results.some((result) => coversFixture(result, fixture)));
    if (pending.length > 0) return pending;
  }
  return [];
}
