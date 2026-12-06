import type { Standing, Team } from '../types/basketball';
import { projectOffseasonRoster } from './contractOffseason';
import { advanceStaffPipeline } from './staffDepartment';
import { normaliseRoutine } from './managerRoutine';
import { prepareProspectMarket, rollMarketForward } from './freeAgentMarket';
import { archiveCompletedSeason } from './careerRollover';
import type { CareerHistory } from '../types/careerSave';
import { beginNextWeek, type ManagerRoutine } from './managerRoutine';
import { createFinalMatchup, getChampion } from './playoffs';
import type { SimulatedGameResult } from './simulateGame';

type SeasonFinish = {
  season: number;
  history: CareerHistory;
  team: Team;
  routine: ManagerRoutine;
  standings: Standing[];
  regularResults: SimulatedGameResult[];
  playoffResults: SimulatedGameResult[];
  remainingRegularGames: number;
  matchInProgress: boolean;
  talentSeed?: number;
};

export function startNextSeason(input: SeasonFinish) {
  const { season, history, team, routine, standings, regularResults, playoffResults } = input;
  if (input.remainingRegularGames !== 0 || input.matchInProgress) return null;
  const champion = getChampion(standings, playoffResults);
  const final = createFinalMatchup(standings, playoffResults);
  const clubStanding = standings.find((row) => row.teamId === team.id);
  if (!champion || !final || !clubStanding || history.standingsArchive.some((row) => row.seasonNumber >= season)) return null;
  const projection = projectOffseasonRoster(team);
  if (projection.shortage > 0) return null;
  const market = prepareProspectMarket(history, team, season + 1, input.talentSeed ?? 0);
  const staff = advanceStaffPipeline(routine.department, projection.retiring, season + 1, market.talentSeed ?? 0);
  const retiringThisYear = projection.retiring.map((player) => ({
    playerId: player.id, name: player.name, age: player.age, season,
    staffRole: staff.alumni.find(({ formerPlayerId }) => formerPlayerId === player.id)?.role,
  }));
  const runnerUp = final.homeSeed.standing.teamId === champion.standing.teamId ? final.awaySeed : final.homeSeed;
  return {
    season: season + 1,
    history: rollMarketForward(archiveCompletedSeason({
      currentSeason: season,
      history: { ...market, ...(retiringThisYear.length ? { retiredPlayers: [...(market.retiredPlayers ?? []), ...retiringThisYear] } : {}) },
      championRecord: {
        seasonNumber: season, championTeamId: champion.standing.teamId, championTeamName: champion.standing.teamName,
        championSeed: champion.seed, runnerUpTeamId: runnerUp.standing.teamId, runnerUpTeamName: runnerUp.standing.teamName,
      },
      standings,
      regularSeasonResults: regularResults,
      playoffResults,
      selectedTeamId: team.id,
    }), team, projection.team, projection.departing, season + 1, projection.retiring),
    team: projection.team,
    departedPlayerNames: projection.departing.map((player) => player.name),
    retiredPlayerNames: projection.retiring.map(({ name }) => name),
    retiredStaffNames: staff.retiredStaff,
    routine: beginNextWeek(normaliseRoutine({ ...routine, department: staff.department })),
  };
}
