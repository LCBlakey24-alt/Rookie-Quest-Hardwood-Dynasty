import { appearedInBoxScore } from './boxScoreAppearance';
import { mergeShotLines, type ShotLine } from './playerSkills';
import type { SimulatedGameResult } from './simulateGame';

export type SeasonPlayerRow = {
  teamId: string;
  playerId: string;
  playerName: string;
  games: number;
  minutes: number;
  points: number;
  assists: number;
  rebounds: number;
  trackedGames: number;
  shooting?: ShotLine;
};

/** Match lists must contain finished games only; call separately for league and playoffs. */
export function aggregateSeasonPlayers(results: SimulatedGameResult[], teamId: string): SeasonPlayerRow[] {
  const rows = new Map<string, SeasonPlayerRow>();
  for (const result of results) {
    const box = result.homeTeamId === teamId ? result.homeBoxScore
      : result.awayTeamId === teamId ? result.awayBoxScore : undefined;
    // Legacy top performers are not complete box scores: don't imply they cover the whole team.
    for (const player of box ?? []) {
      if (player.teamId !== teamId || !appearedInBoxScore(player)) continue;
      const row = rows.get(player.playerId) ?? {
        teamId, playerId: player.playerId, playerName: player.playerName,
        games: 0, minutes: 0, points: 0, assists: 0, rebounds: 0, trackedGames: 0,
      };
      row.games++;
      row.minutes += player.minutes;
      row.points += player.points;
      row.assists += player.assists;
      row.rebounds += player.rebounds;
      if (player.shooting) {
        row.trackedGames++;
        const zoneEvidence = { ...player.shooting };
        delete zoneEvidence.spots; // Keep historical season archives compact; exact spots belong to game logs.
        row.shooting = mergeShotLines(row.shooting, zoneEvidence);
      }
      rows.set(player.playerId, row);
    }
  }
  return [...rows.values()].sort((a, b) => b.minutes - a.minutes || a.playerId.localeCompare(b.playerId));
}
