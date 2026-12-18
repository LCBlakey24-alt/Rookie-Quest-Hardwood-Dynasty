import type { SimulatedGameResult } from './simulateGame';

// The save records games in completion order. Retain each game object so two
// meetings with the same opponent (including older saves without IDs) stay distinct.
export function clubForm(teamId: string, results: SimulatedGameResult[]) {
  const games = results.filter(g => g.homeTeamId === teamId || g.awayTeamId === teamId)
    .slice(-5).reverse().map(game => {
      const home = game.homeTeamId === teamId;
      return {
        game, won: game.winnerTeamId === teamId, opponentId: home ? game.awayTeamId : game.homeTeamId,
        venue: game.neutralVenue ? 'Neutral' : home ? 'Home' : 'Away',
        scored: home ? game.homeScore : game.awayScore, allowed: home ? game.awayScore : game.homeScore,
      };
    });
  const wins = games.filter(g => g.won).length;
  const average = (key: 'scored' | 'allowed') => games.length
    ? (games.reduce((total, g) => total + g[key], 0) / games.length).toFixed(1) : undefined;
  return { games, wins, losses: games.length - wins, scored: average('scored'), allowed: average('allowed') };
}
