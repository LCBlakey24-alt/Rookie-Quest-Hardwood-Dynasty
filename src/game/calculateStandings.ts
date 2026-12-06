import { seededDrawKey } from './competitionRules';
import type { Standing, Team } from '../types/basketball';
import type { SimulatedGameResult } from './simulateGame';

export function calculateStandings(teams: Team[], results: SimulatedGameResult[], finalHeadToHead?: { drawSeed: string }): Standing[] {
  const standings = teams.map<Standing>((team) => {
    const teamResults = results.filter(
      (result) => result.homeTeamId === team.id || result.awayTeamId === team.id,
    );

    const wins = teamResults.filter((result) => result.winnerTeamId === team.id).length;
    const losses = teamResults.length - wins;
    const pointsFor = teamResults.reduce((total, result) => total + getPointsFor(team.id, result), 0);
    const pointsAgainst = teamResults.reduce((total, result) => total + getPointsAgainst(team.id, result), 0);
    const played = teamResults.length;

    return {
      teamId: team.id,
      teamName: team.name,
      shortName: team.shortName,
      nation: team.nation,
      primaryColor: team.primaryColor,
      played,
      wins,
      losses,
      pointsFor,
      pointsAgainst,
      pointDifference: pointsFor - pointsAgainst,
      winPercentage: played === 0 ? 0 : wins / played,
    };
  });

  if (finalHeadToHead) {
    const levels = new Map<number, Standing[]>();
    for (const row of standings) levels.set(row.wins, [...(levels.get(row.wins) ?? []), row]);
    return [...levels.entries()].sort(([a], [b]) => b - a)
      .flatMap(([, group]) => rankTied(group, results, finalHeadToHead.drawSeed));
  }
  return standings.sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.pointDifference !== a.pointDifference) return b.pointDifference - a.pointDifference;
    if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
    return a.teamName.localeCompare(b.teamName);
  });
}

function getPointsFor(teamId: string, result: SimulatedGameResult) {
  return result.homeTeamId === teamId ? result.homeScore : result.awayScore;
}

function getPointsAgainst(teamId: string, result: SimulatedGameResult) {
  return result.homeTeamId === teamId ? result.awayScore : result.homeScore;
}


/** Final equal-record groups only. Restart the mini-table for any sub-group still tied. */
function rankTied(group: Standing[], games: SimulatedGameResult[], drawSeed: string): Standing[] {
  if (group.length < 2) return group;
  const ids = new Set(group.map(({ teamId }) => teamId));
  const mini = new Map(group.map(({ teamId }) => [teamId, { wins: 0, diff: 0, points: 0 }]));
  for (const game of games) {
    if (!ids.has(game.homeTeamId) || !ids.has(game.awayTeamId)) continue;
    const home = mini.get(game.homeTeamId)!, away = mini.get(game.awayTeamId)!;
    home.wins += Number(game.winnerTeamId === game.homeTeamId);
    away.wins += Number(game.winnerTeamId === game.awayTeamId);
    home.points += game.homeScore; away.points += game.awayScore;
    home.diff += game.homeScore - game.awayScore; away.diff += game.awayScore - game.homeScore;
  }
  const criteria = [
    (row: Standing) => mini.get(row.teamId)!.wins,
    (row: Standing) => mini.get(row.teamId)!.diff,
    (row: Standing) => mini.get(row.teamId)!.points,
    (row: Standing) => row.pointDifference,
    (row: Standing) => row.pointsFor,
  ];
  for (const score of criteria) {
    const groups = new Map<number, Standing[]>();
    for (const row of group) groups.set(score(row), [...(groups.get(score(row)) ?? []), row]);
    if (groups.size > 1) return [...groups.entries()].sort(([a], [b]) => b - a)
      .flatMap(([, rows]) => rankTied(rows, games, drawSeed));
  }
  return [...group].sort((a, b) => seededDrawKey(drawSeed, a.teamId) - seededDrawKey(drawSeed, b.teamId)
    || a.teamId.localeCompare(b.teamId));
}
