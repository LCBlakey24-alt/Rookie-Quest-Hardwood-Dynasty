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
  // Who has led the club over those games: the best average of anyone who played in at least half of them.
  const lines = new Map<string, { name: string; played: number; points: number; rebounds: number; assists: number }>();
  for (const { game } of games) for (const row of (game.homeTeamId === teamId ? game.homeBoxScore : game.awayBoxScore) ?? []) {
    if (!row.minutes && !row.appeared) continue;
    const line = lines.get(row.playerId) ?? { name: row.playerName, played: 0, points: 0, rebounds: 0, assists: 0 };
    lines.set(row.playerId, { ...line, played: line.played + 1, points: line.points + row.points, rebounds: line.rebounds + row.rebounds, assists: line.assists + row.assists });
  }
  const leaders = (['points', 'rebounds', 'assists'] as const).flatMap(stat => {
    let best: { stat: typeof stat; playerId: string; playerName: string; value: number } | undefined;
    for (const [playerId, line] of lines) {
      const value = line[stat] / line.played;
      if (line.played * 2 >= games.length && value > (best?.value ?? 0)) best = { stat, playerId, playerName: line.name, value };
    }
    return best ? [{ ...best, value: games.length === 1 ? String(best.value) : best.value.toFixed(1) }] : [];
  });
  const wins = games.filter(g => g.won).length;
  const average = (key: 'scored' | 'allowed') => games.length
    ? (games.reduce((total, g) => total + g[key], 0) / games.length).toFixed(1) : undefined;
  return { games, wins, losses: games.length - wins, scored: average('scored'), allowed: average('allowed'), leaders };
}
