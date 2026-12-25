import type { SimulatedGameResult } from './simulateGame';

type Game = Pick<SimulatedGameResult, 'homeTeamId' | 'awayTeamId' | 'homeScore' | 'awayScore' | 'winnerTeamId' | 'matchupLabel' | 'neutralVenue'>;
const bands = ['Strong advantage', 'Slight advantage', 'Even matchup', 'Risky matchup', 'Major underdog'] as const;
type Band = typeof bands[number];
type BandCount = { games: number; homeWins: number };
export type ResultBalance = {
  games: number; close: number; blowouts: number; totalPoints: number;
  nonNeutralGames: number; homeWins: number; neutralGames: number;
  forecastGames: number; upsets: number;
  forecasts: Record<Band, BandCount>;
  unclassified: number;
};
const newBand = (): BandCount => ({ games: 0, homeWins: 0 });
/** One observation per settled result. No inference from seed or nationality. */
export function resultBalance(games: readonly Game[]): ResultBalance {
  const summary: ResultBalance = {
    games: 0, close: 0, blowouts: 0, totalPoints: 0, nonNeutralGames: 0, homeWins: 0,
    neutralGames: 0, forecastGames: 0, upsets: 0, unclassified: 0,
    forecasts: { 'Strong advantage': newBand(), 'Slight advantage': newBand(), 'Even matchup': newBand(),
      'Risky matchup': newBand(), 'Major underdog': newBand() },
  };
  for (const game of games) {
    if (!Number.isSafeInteger(game.homeScore) || !Number.isSafeInteger(game.awayScore) ||
      game.homeScore < 0 || game.awayScore < 0 || game.homeScore === game.awayScore ||
      !game.homeTeamId || !game.awayTeamId || game.homeTeamId === game.awayTeamId) continue;
    const wonHome = game.homeScore > game.awayScore;
    if (game.winnerTeamId !== (wonHome ? game.homeTeamId : game.awayTeamId)) continue;
    summary.games++;
    summary.totalPoints += game.homeScore + game.awayScore;
    const margin = Math.abs(game.homeScore - game.awayScore);
    if (margin <= 5) summary.close++;
    if (margin >= 20) summary.blowouts++;
    if (game.neutralVenue) summary.neutralGames++;
    else {
      summary.nonNeutralGames++;
      if (wonHome) summary.homeWins++;
    }
    const band = bands.find(value => value === game.matchupLabel);
    if (!band) { summary.unclassified++; continue; }
    const entry = summary.forecasts[band];
    entry.games++;
    if (wonHome) entry.homeWins++;
    if (band !== 'Even matchup') {
      summary.forecastGames++;
      const expectedHome = band === 'Strong advantage' || band === 'Slight advantage';
      if (expectedHome !== wonHome) summary.upsets++;
    }
  }
  return summary;
}
/** Export counts only; no teams, player names, IDs, fixtures, dates, user details or device data. */
export function localResultBalanceExport(regular: readonly Game[], postseason: readonly Game[]) {
  return { schemaVersion: 1, scope: 'current career season', thresholds: { closeMargin: 5, blowoutMargin: 20 },
    regular: resultBalance(regular), postseason: resultBalance(postseason) };
}
