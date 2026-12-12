import { shotZones } from './playerSkills';
import { appearedInBoxScore } from './boxScoreAppearance';
import type { SimulatedGameResult } from './simulateGame';
import type { Standing } from '../types/basketball';

// League leaders and the MVP race are read straight out of stored box scores,
// so every simulated fixture counts, the numbers always match the Results
// screen, and nothing new has to be saved. A traded player's season counts
// under the club they played each game for; the row shows the latest club.

export type PlayerSeasonLine = {
  playerId: string;
  name: string;
  teamId: string; // The club of the player's most recent appearance.
  teamName: string;
  games: number;
  minutes: number;
  points: number;
  rebounds: number;
  assists: number;
  fgm: number;
  fga: number;
  threesMade: number;
};

export function aggregatePlayerSeasons(results: readonly SimulatedGameResult[]): PlayerSeasonLine[] {
  const players = new Map<string, PlayerSeasonLine>();
  for (const game of results) {
    for (const rows of [game.homeBoxScore, game.awayBoxScore]) {
      for (const row of rows ?? []) {
        if (!appearedInBoxScore(row)) continue;
        let line = players.get(row.playerId);
        if (!line) {
          line = { playerId: row.playerId, name: row.playerName, teamId: row.teamId, teamName: row.teamName,
            games: 0, minutes: 0, points: 0, rebounds: 0, assists: 0, fgm: 0, fga: 0, threesMade: 0 };
          players.set(row.playerId, line);
        }
        line.teamId = row.teamId;
        line.teamName = row.teamName;
        line.games++;
        line.minutes += row.minutes;
        line.points += row.points;
        line.rebounds += row.rebounds;
        line.assists += row.assists;
        if (row.shooting) for (const zone of shotZones) {
          const [made, attempts] = row.shooting.zones[zone];
          line.fgm += made;
          line.fga += attempts;
          if (zone === 'corner' || zone === 'above') line.threesMade += made;
        }
      }
    }
  }
  return [...players.values()];
}

/** Appearances needed to qualify for rate leaderboards: half the busiest schedule so far, at least one. */
export function qualifyingGames(lines: readonly PlayerSeasonLine[]) {
  return Math.max(1, Math.ceil(Math.max(0, ...lines.map((line) => line.games)) / 2));
}

export type LeaderRow = PlayerSeasonLine & { value: number };

const perGame = (line: PlayerSeasonLine, total: number) => total / line.games;

export function leagueLeaders(results: readonly SimulatedGameResult[], count = 5) {
  const lines = aggregatePlayerSeasons(results);
  const needed = qualifyingGames(lines);
  const qualified = lines.filter((line) => line.games >= needed);
  const top = (value: (line: PlayerSeasonLine) => number): LeaderRow[] => [...qualified]
    .map((line) => ({ ...line, value: value(line) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, count);
  return {
    qualifyingGames: needed,
    scoring: top((line) => perGame(line, line.points)),
    rebounds: top((line) => perGame(line, line.rebounds)),
    assists: top((line) => perGame(line, line.assists)),
    // Eight attempts a night keeps tiny hot streaks (which can read over 100%) off the board.
    efficiency: top((line) => line.fga >= 8 * line.games ? (line.fgm + .5 * line.threesMade) / line.fga : 0),
  };
}

export type MvpCandidate = PlayerSeasonLine & {
  production: number; // Points + 1.2 rebounds + 1.7 assists, per game.
  winShare: number; // The club's winning percentage when known.
  score: number; // Production scaled by team success.
};

/**
 * The MVP race rewards all-round production on teams that win: nightly
 * points, rebounds and assists (weighted toward the harder-to-get stats),
 * scaled by the club's winning percentage so a great season on a bad team
 * still places but rarely wins — the classic shape of the real award.
 */
export function mvpRace(results: readonly SimulatedGameResult[], standings: readonly Standing[], count = 5): MvpCandidate[] {
  const lines = aggregatePlayerSeasons(results);
  const needed = qualifyingGames(lines);
  const winShare = new Map(standings.map((standing) => [standing.teamId,
    standing.wins + standing.losses ? standing.wins / (standing.wins + standing.losses) : .5]));
  return lines.filter((line) => line.games >= needed)
    .map((line) => {
      const production = perGame(line, line.points + 1.2 * line.rebounds + 1.7 * line.assists);
      const share = winShare.get(line.teamId) ?? .5;
      return { ...line, production, winShare: share, score: production * (.7 + .6 * share) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
}
