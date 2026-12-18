import { pruneRoom } from './dressingRoom';
import { resolveNablCouncil } from './nablCouncil';
import { rollMatchdaySeason } from './matchdayFinance';
import { settleClubBudget } from './clubBudgets';
import { applyRivalRosters } from './rivalMarket';
import { settleIberianPyramid } from './iberianPyramid';
import { iberianPromotion } from './iberianPromotion';
import { competitions } from '../data/competitions';
import { draftComplete } from './nablDraft';
import { availableRookieRights, finishDraftYear, placeRivalRookies, rosterWithRookies } from './nablDraftRoster';
import { MIN_ROSTER_SIZE } from './contracts';
import { careerRng, generatedPersonName } from './careerPipeline';
import { entrantPortrait } from './portraitCohorts';
import type { CareerPortraits } from './careerPortraits';
import { seedShootingRatings } from './playerSkills';
import { recapCollegeSeason } from './collegeCompetition';
import { nationalKeyForRules } from '../data/nationalFormats';
import { nationalPostseason } from './nationalPostseason';
import { europePostseason } from './europePostseason';
import { nablPostseason, nablTables } from './nablPostseason';
import { BSBL_RULES, IBL_RULES, isIB2Rules, isEuropeRules, isNABLRules, usesCompetitionClock } from './competitionRules';
import type { Player, Position, Standing, Team } from '../types/basketball';
import { rollRivalClubsForward } from './rivalRollover';
import { completeDevelopmentCamp, budgetForCamp } from './developmentCamps';
import { projectOffseasonRoster } from './contractOffseason';
import { advanceStaffPipeline } from './staffDepartment';
import { normaliseRoutine } from './managerRoutine';
import { prepareProspectMarket, rollMarketForward } from './freeAgentMarket';
import { archiveCompletedSeason, recordPublicFreeAgentBoxScores } from './careerRollover';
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
  clubs?: Team[];
  dismissed?: boolean;
};

export function startNextSeason(input: SeasonFinish) {
  const { season, history, team, routine, standings, regularResults, playoffResults } = input;
  if (input.remainingRegularGames !== 0 || input.matchInProgress) return null;
  const rules = history.competitionRulesId;
  const nationalKey = nationalKeyForRules(rules);
  const iberianTier = isIB2Rules(rules) ? 'IB2' : rules === IBL_RULES.id ? 'IBL' : undefined;
  const post = isNABLRules(rules) ? nablPostseason(nablTables(standings, regularResults), playoffResults, regularResults)
    : iberianTier === 'IB2' ? iberianPromotion(standings, playoffResults) : isEuropeRules(rules) ? europePostseason(rules, standings, playoffResults) : nationalKey ? nationalPostseason(nationalKey, standings, playoffResults) : null;
  const champion = post ? post.champion : getChampion(standings, playoffResults);
  const final = post ? null : createFinalMatchup(standings, playoffResults);
  const runnerUp = post ? post.runnerUp : final && (final.homeSeed.standing.teamId === champion?.standing.teamId ? final.awaySeed : final.homeSeed);
  const clubStanding = standings.find((row) => row.teamId === team.id);
  if (!champion || !runnerUp || !clubStanding || history.standingsArchive.some((row) => row.seasonNumber >= season)) return null;
  const isNabl = isNABLRules(rules);
  if (isNabl && history.nablDraft?.season === season && !draftComplete(history.nablDraft)) return null;
  const projection = projectOffseasonRoster(team);
  const rights = isNabl ? availableRookieRights(history,season) : [];
  // A departing GM is not forced to renew their former employer's contracts.
  const leavingBritishClub = input.dismissed === true && (rules === undefined || rules === BSBL_RULES.id);
  if (!leavingBritishClub && rosterWithRookies(projection.team,rights,season+1).roster.length < MIN_ROSTER_SIZE) return null;
  const { offseasonCamp, collegeBasketball, ...retained } = history;
  const settledHistory: CareerHistory = isNabl ? resolveNablCouncil(retained, {
    season, seed: input.talentSeed ?? history.talentSeed ?? 0, clubId: team.id, standings,
    seasonComplete: true, advice: 'No recommendation',
  }) : retained;
  const collegeRecap = recapCollegeSeason(collegeBasketball);
  if (collegeRecap) settledHistory.lastCollegeBasketball = collegeRecap;
  else if (collegeBasketball) settledHistory.collegeBasketball = collegeBasketball;
  const plan = offseasonCamp?.season === season ? offseasonCamp : undefined;
  const consolidated = { ...settledHistory, developmentFund: { season, balance: budgetForCamp(settledHistory, season) } };
  const camp = plan ? completeDevelopmentCamp({ team, returning: projection.team,
    plan: plan.provider ? plan : { ...plan, provider: 'club', focus: ['weakHand'] },
    history: consolidated, season, department: routine.department, seed: history.talentSeed ?? input.talentSeed ?? 0 })
    : { team: projection.team, history: consolidated };
  const projected = rosterWithRookies(camp.team,rights,season+1);
  const returning = leavingBritishClub ? fillCaretakerRoster(projected, season + 1, history.talentSeed ?? input.talentSeed ?? 0, history.portraitCohort) : projected;
  const market = prepareProspectMarket(camp.history, team, season + 1, input.talentSeed ?? 0);
  const iberianClubs = iberianTier ? (input.clubs ?? [...competitions.IBL.teams, ...competitions.IB2.teams]) : undefined;
  const moved = iberianTier && iberianClubs ? settleIberianPyramid({
    season, seed: market.talentSeed ?? input.talentSeed ?? 0, managedLeague: iberianTier,
    managedTable: standings, managedPlayoffResults: playoffResults, membership: history.iberianPyramid,
    clubsIndex: applyRivalRosters(iberianClubs.map(club => club.id === team.id ? team : club), history, season, team.id),
  }) : undefined;
  if (iberianTier && !moved) return null;
  const leagueMovement = moved?.moves.find(move => move.clubId === team.id);
  const nextRules = leagueMovement ? competitions[leagueMovement.to].id : usesCompetitionClock(rules) ? rules : BSBL_RULES.id;
  const staff = advanceStaffPipeline(routine.department, projection.retiring, season + 1, market.talentSeed ?? 0);
  const retiringThisYear = projection.retiring.map((player) => ({
    playerId: player.id, name: player.name, age: player.age, season,
    staffRole: staff.alumni.find(({ formerPlayerId }) => formerPlayerId === player.id)?.role,
  }));
  const nextHistory = rollMarketForward(archiveCompletedSeason({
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
  }), team, returning, projection.departing, season + 1, projection.retiring);
  const financeRules = usesCompetitionClock(rules) ? rules : BSBL_RULES.id;
  const funded = rollMatchdaySeason(settleClubBudget(nextHistory, financeRules, team.id, standings, regularResults),
    season, team.id, financeRules === BSBL_RULES.id);
  const withDraft = isNabl ? finishDraftYear(funded,season) : funded;
  const regularClubs = iberianClubs ?? input.clubs;
  const rolled = regularClubs ? rollRivalClubsForward(withDraft, regularClubs, returning, season + 1, {
    standings: [...standings, ...(moved?.companionStandings ?? [])],
    games: [...regularResults, ...playoffResults],
    draft: isNabl ? (club) => rosterWithRookies({ ...club, roster: [] }, withDraft.nablRookieRights ?? [], season + 1).roster : undefined,
  }) : withDraft;
  const withRookies = isNabl ? placeRivalRookies(rolled,input.clubs ?? [returning],returning,season+1) : rolled;
  const withPublicStats = recordPublicFreeAgentBoxScores(withRookies, season, regularResults, playoffResults, team.id);
  return {
    season: season + 1,
    history: { ...pruneRoom(withPublicStats, returning, season + 1),
      rivalWorkload: undefined,
      ...(moved ? { iberianPyramid: moved.membership,
        iberianLastMovement: { season, moves: moved.moves, companionLeague: moved.companionLeague, companionStandings: moved.companionStandings } } : {}),
      competitionRulesId: nextRules },
    leagueMovement,
    team: returning,
    departedPlayerNames: projection.departing.map((player) => player.name),
    retiredPlayerNames: projection.retiring.map(({ name }) => name),
    retiredStaffNames: staff.retiredStaff,
    expiredStaffNames: staff.expiredStaff,
    routine: beginNextWeek(normaliseRoutine({ ...routine, department: staff.department })),
  };
}


function fillCaretakerRoster(team: Team, season: number, seed: number, portraits?: CareerPortraits): Team {
  if (team.roster.length >= MIN_ROSTER_SIZE) return team;
  const positions: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
  const roster = [...team.roster];
  const rng = careerRng(`board-caretaker:${seed}:${team.id}:${season}`);
  while (roster.length < MIN_ROSTER_SIZE) {
    const position = [...positions].sort((a, b) => roster.filter(p => p.position === a).length - roster.filter(p => p.position === b).length)[0];
    const id = `caretaker-${team.id}-${season}-${roster.length}`;
    const overall = 56 + Math.floor(rng() * 8);
    const player: Player = { id, name: generatedPersonName(rng), ...entrantPortrait(id, season, portraits, id), age: 21 + Math.floor(rng() * 9),
      position, overall, potential: overall + 4, role: 'Rotation', archetype: 'Two-Way Wing', form: 65, morale: 65, fatigue: 0,
      contract: { annualWage: 27000, yearsRemaining: 1, status: 'Expiring' } };
    roster.push(seedShootingRatings(player));
  }
  return { ...team, roster };
}
