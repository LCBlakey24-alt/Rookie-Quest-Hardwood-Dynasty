import { isPlayInGame } from './competitionRules';
import type { PlayoffView } from './playoffView';
import type { PlayerBoxScore, SimulatedGameResult } from './simulateGame';
import type { Standing } from '../types/basketball';

/** Read-only: everything here is worked out from games that have already been played. */
export type TitleStep = { round: string; opponent: Standing; score: [number, number]; series: boolean; won: boolean };

/** Each meeting of a club's postseason in the order it was played, with the club's own score first. */
export function playoffRun(view: Pick<PlayoffView, 'stages'>, clubId: string): TitleStep[] {
  return view.stages.flatMap(({ title, ties }) => ties.flatMap((tie): TitleStep[] => {
    const home = tie.home.standing.teamId === clubId;
    if (!tie.score || !tie.winnerId || !home && tie.away.standing.teamId !== clubId) return [];
    return [{ round: title, opponent: (home ? tie.away : tie.home).standing, series: tie.series, won: tie.winnerId === clubId,
      score: home ? tie.score : [tie.score[1], tie.score[0]] }];
  }));
}

export type FinalsMvp = { line: PlayerBoxScore; games: number; points: number; rebounds: number; assists: number };

/** The champions' best player across the final: points, rebounds and assists added up, the same measure as the player
 *  of the game. Nobody is named when a game of the final has no complete box score. */
export function finalsMvp(results: SimulatedGameResult[], championId: string, runnerUpId?: string): FinalsMvp | undefined {
  const final = results.filter((game) => !isPlayInGame(game)
    && [game.homeTeamId, game.awayTeamId].includes(championId) && [game.homeTeamId, game.awayTeamId].includes(runnerUpId ?? ''));
  const boxes = final.map((game) => game.homeTeamId === championId ? game.homeBoxScore : game.awayBoxScore);
  if (!final.length || boxes.some((box) => !box?.length)) return undefined;
  const totals = new Map<string, FinalsMvp>();
  for (const line of boxes.flatMap((box) => box ?? [])) {
    if (line.teamId !== championId || !(line.minutes || line.appeared)) continue;
    const sum = totals.get(line.playerId) ?? { line, games: 0, points: 0, rebounds: 0, assists: 0 };
    totals.set(line.playerId, { line, games: sum.games + 1, points: sum.points + line.points,
      rebounds: sum.rebounds + line.rebounds, assists: sum.assists + line.assists });
  }
  const worth = (row: FinalsMvp) => row.points + row.rebounds + row.assists;
  return [...totals.values()].sort((a, b) => worth(b) - worth(a) || b.points - a.points || b.assists - a.assists)[0];
}
