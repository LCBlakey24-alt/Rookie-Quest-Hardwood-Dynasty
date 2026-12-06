import { appearedInBoxScore } from './boxScoreAppearance';
import { hasPlayIn, isPlayInGame, usesCompetitionClock } from './competitionRules';
import { aggregateSeasonPlayers } from './seasonPlayerStats';
import { calculateStandings } from './calculateStandings';
import { progressRosterForOffseason } from './offseason';
import type { SimulatedGameResult } from './simulateGame';
import type { ArchivedPlayerStint, CareerHistory, CareerPhase, SeasonChampionRecord } from '../types/careerSave';
import { createEmptyCareerHistory } from '../types/careerSave';
import type { PlayerConditionChange, PlayerDevelopmentChange, RotationPlan, Team } from '../types/basketball';

export type CareerRolloverInput = {
  currentSeason: number;
  selectedTeamId: string;
  teams: Team[];
  regularSeasonResults: SimulatedGameResult[];
  playoffResults: SimulatedGameResult[];
  history?: CareerHistory;
  rotationPlan: RotationPlan;
  latestConditionReport?: PlayerConditionChange[];
  latestDevelopmentReport?: PlayerDevelopmentChange[];
};

export type CareerRolloverResult = {
  nextSeason: number;
  nextPhase: CareerPhase;
  teams: Team[];
  selectedTeam: Team;
  selectedTeamId: string;
  regularSeasonResults: SimulatedGameResult[];
  playoffResults: SimulatedGameResult[];
  rotationPlan: RotationPlan;
  latestConditionReport: PlayerConditionChange[];
  latestDevelopmentReport: PlayerDevelopmentChange[];
  history: CareerHistory;
  championRecord: SeasonChampionRecord | null;
  rolloverNotes: string[];
};

export function createNextSeasonState(input: CareerRolloverInput): CareerRolloverResult {
  const currentHistory = input.history ?? createEmptyCareerHistory();
  const standings = calculateStandings(input.teams, input.regularSeasonResults);
  const championRecord = createChampionRecord(input.currentSeason, input.playoffResults, input.teams, standings);
  const nextTeams = input.teams.map((team) => progressRosterForOffseason(resetTeamRecord(team)));
  const selectedTeam = nextTeams.find((team) => team.id === input.selectedTeamId) ?? nextTeams[0];

  if (!selectedTeam) {
    throw new Error('Cannot create next season state without at least one team.');
  }

  const nextHistory = archiveCompletedSeason({
    currentSeason: input.currentSeason,
    history: currentHistory,
    championRecord,
    standings,
    regularSeasonResults: input.regularSeasonResults,
    playoffResults: input.playoffResults,
    selectedTeamId: input.selectedTeamId,
  });

  return {
    nextSeason: input.currentSeason + 1,
    nextPhase: 'Regular Season',
    teams: nextTeams,
    selectedTeam,
    selectedTeamId: selectedTeam.id,
    regularSeasonResults: [],
    playoffResults: [],
    rotationPlan: input.rotationPlan,
    latestConditionReport: [],
    latestDevelopmentReport: [],
    history: nextHistory,
    championRecord,
    rolloverNotes: createRolloverNotes(input, championRecord, selectedTeam),
  };
}

export function archiveCompletedSeason(input: {
  currentSeason: number;
  history: CareerHistory;
  championRecord: SeasonChampionRecord | null;
  standings: ReturnType<typeof calculateStandings>;
  regularSeasonResults: SimulatedGameResult[];
  playoffResults: SimulatedGameResult[];
  selectedTeamId: string;
}): CareerHistory {
  if (input.history.standingsArchive.some((row) => row.seasonNumber === input.currentSeason)) return input.history;
  const selectedStanding = input.standings.find((standing) => standing.teamId === input.selectedTeamId);
  const regularSeasonWins = selectedStanding?.wins ?? 0;
  const regularSeasonLosses = selectedStanding?.losses ?? 0;
  const playInEnabled = hasPlayIn(input.history.competitionRulesId);
  const playIn = playInEnabled ? input.playoffResults.filter(isPlayInGame) : [];
  const playoffs = playInEnabled ? input.playoffResults.filter((game) => !isPlayInGame(game)) : input.playoffResults;
  const playInWins = playIn.filter((game) => game.winnerTeamId === input.selectedTeamId).length;
  const playInLosses = playIn.filter((game) => (game.homeTeamId === input.selectedTeamId || game.awayTeamId === input.selectedTeamId)
    && game.winnerTeamId !== input.selectedTeamId).length;
  const playoffWins = playoffs.filter((result) => result.winnerTeamId === input.selectedTeamId).length;
  const playoffLosses = playoffs.filter((result) => (
    result.homeTeamId === input.selectedTeamId || result.awayTeamId === input.selectedTeamId
  ) && result.winnerTeamId !== input.selectedTeamId).length;
  const wonChampionship = input.championRecord?.championTeamId === input.selectedTeamId;
  const previousBestFinish = input.history.managerRecord.bestRegularSeasonFinish;
  const currentFinish = selectedStanding ? input.standings.findIndex((standing) => standing.teamId === input.selectedTeamId) + 1 : undefined;
  const trades = (Array.isArray(input.history.completedClubTrades) ? input.history.completedClubTrades : [])
    .filter((trade) => trade?.season === input.currentSeason);
  const tradedIds = new Set(trades.flatMap(({ outgoingId, incomingId }) => [outgoingId, incomingId]));
  const otherTradeStints = tradedIds.size ? {
    league: archiveOtherStints(input.regularSeasonResults, input.selectedTeamId, tradedIds),
    playoffs: archiveOtherStints(playoffs, input.selectedTeamId, tradedIds),
    ...(playInEnabled ? { playIn: archiveOtherStints(playIn, input.selectedTeamId, tradedIds) } : {}),
  } : undefined;

  return {
    ...input.history,
    champions: input.championRecord
      ? [...input.history.champions.filter((record) => record.seasonNumber !== input.currentSeason), input.championRecord]
      : input.history.champions,
    standingsArchive: [
      ...input.history.standingsArchive.filter((archive) => archive.seasonNumber !== input.currentSeason),
      { seasonNumber: input.currentSeason, standings: input.standings },
    ],
    resultArchive: [
      ...input.history.resultArchive.filter((archive) => archive.seasonNumber !== input.currentSeason),
      {
        seasonNumber: input.currentSeason,
        ...(usesCompetitionClock(input.history.competitionRulesId) ? { competitionRulesId: input.history.competitionRulesId } : {}),
        regularSeasonResults: input.regularSeasonResults.map(archiveScore),
        playoffResults: playoffs.map(archiveScore),
        ...(playInEnabled ? { playInResults: playIn.map(archiveScore) } : {}),
        ...(otherTradeStints ? { otherTradeStints } : {}),
        managedClubPlayers: {
          league: aggregateSeasonPlayers(input.regularSeasonResults, input.selectedTeamId),
          playoffs: aggregateSeasonPlayers(playoffs, input.selectedTeamId),
          ...(playInEnabled ? { playIn: aggregateSeasonPlayers(playIn, input.selectedTeamId) } : {}),
        },
      },
    ],
    managerRecord: {
      seasonsCompleted: input.history.managerRecord.seasonsCompleted + 1,
      regularSeasonWins: input.history.managerRecord.regularSeasonWins + regularSeasonWins,
      regularSeasonLosses: input.history.managerRecord.regularSeasonLosses + regularSeasonLosses,
      ...(playInEnabled ? {
        playInWins: (input.history.managerRecord.playInWins ?? 0) + playInWins,
        playInLosses: (input.history.managerRecord.playInLosses ?? 0) + playInLosses,
      } : {}),
      playoffWins: input.history.managerRecord.playoffWins + playoffWins,
      playoffLosses: input.history.managerRecord.playoffLosses + playoffLosses,
      championships: input.history.managerRecord.championships + (wonChampionship ? 1 : 0),
      bestRegularSeasonFinish: currentFinish
        ? previousBestFinish
          ? Math.min(previousBestFinish, currentFinish)
          : currentFinish
        : previousBestFinish,
    },
  };
}

function archiveOtherStints(results: SimulatedGameResult[], managedId: string, tradedIds: ReadonlySet<string>) {
  const stints = new Map<string, Map<string, ArchivedPlayerStint>>();
  for (const game of results) for (const [id, box] of [[game.homeTeamId, game.homeBoxScore], [game.awayTeamId, game.awayBoxScore]] as const) {
    if (id === managedId) continue;
    for (const line of box ?? []) {
      if (line.teamId !== id || !appearedInBoxScore(line) || !tradedIds.has(line.playerId)) continue;
      const club = stints.get(id) ?? new Map<string, ArchivedPlayerStint>();
      const totals = club.get(line.playerId) ?? {
        teamId: id, playerId: line.playerId, clubName: line.teamName || id,
        games: 0, minutes: 0, points: 0, rebounds: 0, assists: 0,
      };
      totals.games++; totals.minutes += line.minutes; totals.points += line.points;
      totals.rebounds += line.rebounds; totals.assists += line.assists;
      club.set(line.playerId, totals);
      stints.set(id, club);
    }
  }
  return [...stints.values()].flatMap((club) => [...club.values()]);
}

function archiveScore({ fixtureId, neutralVenue, homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId }: SimulatedGameResult) {
  return { ...(fixtureId ? { fixtureId } : {}), ...(neutralVenue ? { neutralVenue } : {}), homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId };
}

function createChampionRecord(
  seasonNumber: number,
  playoffResults: SimulatedGameResult[],
  teams: Team[],
  standings: ReturnType<typeof calculateStandings>,
): SeasonChampionRecord | null {
  const finalResult = playoffResults[playoffResults.length - 1];

  if (!finalResult) return null;

  const champion = teams.find((team) => team.id === finalResult.winnerTeamId);
  const runnerUpTeamId = finalResult.homeTeamId === finalResult.winnerTeamId ? finalResult.awayTeamId : finalResult.homeTeamId;
  const runnerUp = teams.find((team) => team.id === runnerUpTeamId);
  const championSeed = standings.findIndex((standing) => standing.teamId === finalResult.winnerTeamId) + 1;

  return {
    seasonNumber,
    championTeamId: finalResult.winnerTeamId,
    championTeamName: champion?.name ?? finalResult.winnerTeamId,
    championSeed: championSeed > 0 ? championSeed : undefined,
    runnerUpTeamId,
    runnerUpTeamName: runnerUp?.name ?? runnerUpTeamId,
  };
}

function resetTeamRecord(team: Team): Team {
  return {
    ...team,
    record: {
      wins: 0,
      losses: 0,
    },
  };
}

function createRolloverNotes(input: CareerRolloverInput, champion: SeasonChampionRecord | null, selectedTeam: Team) {
  const expiringCount = selectedTeam.roster.filter((player) => (player.contract?.yearsRemaining ?? 1) <= 0).length;
  const veteranCount = selectedTeam.roster.filter((player) => player.age >= 32).length;
  const developmentCount = selectedTeam.roster.filter((player) => player.age <= 24 && player.potential > player.overall).length;

  return [
    champion ? `${champion.championTeamName} archived as Season ${input.currentSeason} champions.` : `Season ${input.currentSeason} archived without a confirmed champion.`,
    `Season ${input.currentSeason + 1} created with regular-season and playoff results cleared.`,
    `${expiringCount} player${expiringCount === 1 ? '' : 's'} now need contract attention.`,
    `${veteranCount} veteran${veteranCount === 1 ? '' : 's'} should be monitored for regression risk.`,
    `${developmentCount} young player${developmentCount === 1 ? '' : 's'} remain on the development watch list.`,
  ];
}
