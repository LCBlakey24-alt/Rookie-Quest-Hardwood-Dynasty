import type { Team } from '../types/basketball';
import type { SeasonResultArchive } from '../types/careerSave';
import { aggregateSeasonPlayers } from './seasonPlayerStats';
import type { SimulatedGameResult } from './simulateGame';

export type Competition = 'league' | 'playoffs';

export function profileGameLog(results: SimulatedGameResult[], team: Team, playerId: string, teamNames: ReadonlyMap<string, string>) {
  return results.flatMap((game, index) => {
    const home = game.homeTeamId === team.id;
    if (!home && game.awayTeamId !== team.id) return [];
    const box = home ? game.homeBoxScore : game.awayBoxScore;
    const line = box?.find((entry) => entry.teamId === team.id && entry.playerId === playerId && entry.minutes > 0);
    if (!line) return [];
    const opponentId = home ? game.awayTeamId : game.homeTeamId;
    const opponentBox = home ? game.awayBoxScore : game.homeBoxScore;
    return [{
      key: index,
      opponent: opponentBox?.[0]?.teamName ?? teamNames.get(opponentId) ?? opponentId,
      venue: home ? 'Home' : 'Away',
      won: game.winnerTeamId === team.id,
      clubScore: home ? game.homeScore : game.awayScore,
      opponentScore: home ? game.awayScore : game.homeScore,
      line,
    }];
  }).reverse();
}

export function profileSeasonLine(
  playerId: string, teamId: string, selectedSeason: number, currentSeason: number,
  competition: Competition, currentResults: SimulatedGameResult[], archive: SeasonResultArchive[],
) {
  const rows = selectedSeason === currentSeason
    ? aggregateSeasonPlayers(currentResults, teamId)
    : archive.find((entry) => entry.seasonNumber === selectedSeason)?.managedClubPlayers?.[competition];
  return rows?.find((row) => row.teamId === teamId && row.playerId === playerId);
}
