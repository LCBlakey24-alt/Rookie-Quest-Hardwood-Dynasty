import type { SimulatedGameResult } from './simulateGame';
import { resultBalance } from './resultBalance';

export type SimulationDiagnostics = {
  games: number;
  averageCombinedScore: number;
  homeWinRate: number;
  upsetRate: number;
  blowoutRate: number;
  /** Number of actual forecasts where either team was favoured. */
  forecastGames: number;
};

export function calculateSimulationDiagnostics(
  results: SimulatedGameResult[],
  userTeamId?: string,
): SimulationDiagnostics {
  const entire = resultBalance(results);
  const selected = userTeamId
    ? resultBalance(results.filter(game => game.homeTeamId === userTeamId || game.awayTeamId === userTeamId))
    : entire;
  return {
    games: entire.games,
    averageCombinedScore: ratio(entire.totalPoints, entire.games),
    homeWinRate: ratio(entire.homeWins, entire.nonNeutralGames),
    upsetRate: ratio(selected.upsets, selected.forecastGames),
    blowoutRate: ratio(entire.blowouts, entire.games), // 20-point threshold aligns with the analytics panel.
    forecastGames: selected.forecastGames,
  };
}

function ratio(numerator: number, denominator: number) {
  return denominator ? Math.round(numerator / denominator * 1000) / 1000 : 0;
}
