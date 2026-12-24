import { seededDrawKey } from './competitionRules';
import type { Standing, Team } from '../types/basketball';
import type { SimulatedGameResult } from './simulateGame';

export function calculateStandings(teams: Team[], results: SimulatedGameResult[],
  /** `byRate` compares tied clubs per game they played each other, which matters where some rivals meet more often. */
  finalHeadToHead?: { drawSeed: string; byRate?: boolean }): Standing[] {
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
      .flatMap(([, group]) => rankTied(group, results, finalHeadToHead));
  }
  // During a season clubs have played different numbers of games, so wins alone would put the busiest club on top.
  return standings.sort((a, b) => {
    if (b.winPercentage !== a.winPercentage) return b.winPercentage - a.winPercentage;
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
function rankTied(group: Standing[], games: SimulatedGameResult[], rule: { drawSeed: string; byRate?: boolean }): Standing[] {
  if (group.length < 2) return group;
  const ids = new Set(group.map(({ teamId }) => teamId));
  const mini = new Map(group.map(({ teamId }) => [teamId, { played: 0, wins: 0, diff: 0, points: 0 }]));
  for (const game of games) {
    if (!ids.has(game.homeTeamId) || !ids.has(game.awayTeamId)) continue;
    const home = mini.get(game.homeTeamId)!, away = mini.get(game.awayTeamId)!;
    home.played++; away.played++;
    home.wins += Number(game.winnerTeamId === game.homeTeamId);
    away.wins += Number(game.winnerTeamId === game.awayTeamId);
    home.points += game.homeScore; away.points += game.awayScore;
    home.diff += game.homeScore - game.awayScore; away.diff += game.awayScore - game.homeScore;
  }
  const met = (key: 'wins' | 'diff' | 'points') => ({ teamId }: Standing) => {
    const row = mini.get(teamId)!;
    return rule.byRate && row.played ? row[key] / row.played : row[key];
  };
  const criteria = [
    met('wins'), met('diff'), met('points'),
    (row: Standing) => row.pointDifference,
    (row: Standing) => row.pointsFor,
  ];
  for (const score of criteria) {
    const groups = new Map<number, Standing[]>();
    for (const row of group) groups.set(score(row), [...(groups.get(score(row)) ?? []), row]);
    if (groups.size > 1) return [...groups.entries()].sort(([a], [b]) => b - a)
      .flatMap(([, rows]) => rankTied(rows, games, rule));
  }
  return [...group].sort((a, b) => seededDrawKey(rule.drawSeed, a.teamId) - seededDrawKey(rule.drawSeed, b.teamId)
    || a.teamId.localeCompare(b.teamId));
}
