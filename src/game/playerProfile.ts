import { appearedInBoxScore } from './boxScoreAppearance';
import type { Team } from '../types/basketball';
import type { SeasonResultArchive } from '../types/careerSave';
import { aggregateSeasonPlayers } from './seasonPlayerStats';
import type { SimulatedGameResult } from './simulateGame';

export type Competition = 'league' | 'playIn' | 'playoffs';

export function profileGameLog(results: SimulatedGameResult[], team: Team, playerId: string, teamNames: ReadonlyMap<string, string>) {
  return results.flatMap((game, index) => {
    const appeared = (rows: SimulatedGameResult['homeBoxScore'], clubId: string) =>
      rows?.find((entry) => entry.teamId === clubId && entry.playerId === playerId && appearedInBoxScore(entry));
    const homeLine = appeared(game.homeBoxScore, game.homeTeamId);
    const line = homeLine ?? appeared(game.awayBoxScore, game.awayTeamId);
    if (!line) return [];
    const home = Boolean(homeLine);
    const clubId = home ? game.homeTeamId : game.awayTeamId;
    const opponentId = home ? game.awayTeamId : game.homeTeamId;
    const opponentBox = home ? game.awayBoxScore : game.homeBoxScore;
    return [{
      key: index,
      opponent: opponentBox?.[0]?.teamName ?? teamNames.get(opponentId) ?? opponentId,
      venue: game.neutralVenue ? 'Neutral' : home ? 'Home' : 'Away',
      ...(clubId !== team.id ? { clubName: line.teamName || (teamNames.get(clubId) ?? clubId) } : {}),
      won: game.winnerTeamId === clubId,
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
