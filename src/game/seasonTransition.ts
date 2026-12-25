import { advanceRivalVenues } from './rivalVenueDevelopment';
import { openingReputation, seasonReputations, storeReputations, withReputation } from './clubReputation';
import { transferBook, transferMoves, type LoanReport } from './transferBook';
import { earnedDevelopment, loanTraining } from './loanDevelopment';
import { publicBoxScoreStints } from './publicRecruitment';
import { pruneRoom } from './dressingRoom';
import { resolveNablCouncil } from './nablCouncil';
import { rollMatchdaySeason } from './matchdayFinance';
import { closeOwnerFinance } from './ownerFinance';
import { settleClubBudget } from './clubBudgets';
import { applyRivalRosters } from './rivalMarket';
import { settleIberianPyramid } from './iberianPyramid';
import { iberianPromotion } from './iberianPromotion';
import { allStockClubs, competitions, leagueForClub } from '../data/competitions';
import { scheduledRoundDay } from './fixtureCalendar';
import { returningTeam } from './loanReturns';
import { rivalAppearances } from './rivalPlanning';
import { rivalInjuryForStaff, type RivalWorkloads } from './rivalWorkload';
import { draftComplete } from './nablDraft';
import { availableRookieRights, finishDraftYear, placeRivalRookies, rosterWithRookies } from './nablDraftRoster';
import { MIN_ROSTER_SIZE } from './contracts';
import { careerRng, generatedPersonName } from './careerPipeline';
import { caretakerName, usesNewNames } from './peopleNames';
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

/** Reconcile both registrations before anyone ages or loses a year of their contract.
 * Do not rewrite the completed season's line-ups, game records or standings. */
function settleLoans({ team, history, season, regularResults, playoffResults }: SeasonFinish) {
  const borrowed = team.roster.filter(p => p.loan);
  const rivalRosters = { ...history.rivalRosters };
  const injuries: NonNullable<RivalWorkloads['injuries']> = {};
  const developed = new Map<string, Player>();
  const fixtures = [...regularResults, ...playoffResults];
  const appearances = team.loanedOut?.length ? rivalAppearances(fixtures) : undefined;
  const moves = transferMoves(history, season).filter(m => m.kind === 'loan' && m.season === season);
  const reports = new Map<string, LoanReport>();
  const recorded = publicBoxScoreStints(fixtures, new Set(moves.map(m => m.playerId)));
  for (const move of moves) {
    const stint = recorded.find(s => s.playerId === move.playerId && s.teamId === move.to);
    if (stint) reports.set(move.playerId, { games: stint.games, minutes: stint.minutes, points: stint.points });
  }
  for (const base of allStockClubs) {
    const roster = rivalRosters[base.id];
    if (base.id === team.id || !Array.isArray(roster)) continue;
    const incoming = borrowed.filter(p => p.loan!.parentId === base.id);
    const outgoing = roster.filter(p => p?.loan?.parentId === team.id);
    if (!incoming.length && !outgoing.length) continue;

    // Keep recorded appearances separate from external coaching. Never use
    // both routes, even if an old or edited save contains conflicting data.
    for (const player of outgoing) {
      const original = team.loanedOut?.find(p => p.id === player.id);
      if (!original || !appearances) continue;
      const move = moves.find(m => m.from === team.id && m.to === base.id && m.playerId === player.id);
      const inLeague = regularResults.some(f => f.homeTeamId === base.id || f.awayTeamId === base.id);
      const training = move && !inLeague && !reports.has(player.id)
        ? loanTraining(original, move, move.trainingCalendar ?? 0) : undefined;
      const progressed = training?.player ?? appearances.develop(base, original);
      reports.set(player.id, { games: 0, minutes: 0, points: 0, ...reports.get(player.id),
        ...(training && { sessions: training.sessions }), development: earnedDevelopment(original, progressed) });
      const injury = rivalInjuryForStaff(history.rivalWorkload, season, base.id, player.id);
      developed.set(player.id, { ...progressed, injury });
    }
    const restored = returningTeam({ ...base, roster }, history, team);
    rivalRosters[base.id] = restored.roster.map(player => {
      if (!player.injury || !incoming.some(p => p.id === player.id)) return player;
      // AI availability comes from a dated workload record. A static injury
      // on the player would otherwise never recover in a rival's rotation.
      const opener = scheduledRoundDay(leagueForClub(base.id), season + 1, 1);
      if (!opener) return player;
      injuries[player.id] = { clubId: base.id, lastDay: opener - 1, injury: player.injury };
      return { ...player, injury: null };
    });
  }
  const managed = returningTeam(team);
  return {
    managed: { ...managed, roster: managed.roster.map(p => developed.get(p.id) ?? p) },
    rivalRosters, reports,
    workload: Object.keys(injuries).length ? { season: season + 1, clubs: {}, injuries } : undefined,
  };
}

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
  const loans = team.loanedOut?.length || team.roster.some(p => p.loan) ? settleLoans(input) : undefined;
  const projection = projectOffseasonRoster(loans?.managed ?? team);
  const agingCurveStartSeason=history.agingCurveStartSeason??season+1;
  const rights = isNabl ? availableRookieRights({...history,agingCurveStartSeason},season) : [];
  // A departing GM is not forced to renew their former employer's contracts.
  const leavingClub = input.dismissed === true;
  if (!leavingClub && rosterWithRookies(projection.team,rights,season+1).roster.length < MIN_ROSTER_SIZE) return null;
  const { offseasonCamp, collegeBasketball, ...retained } = history;
  const settledHistory: CareerHistory = isNabl ? resolveNablCouncil(retained, {
    season, seed: input.talentSeed ?? history.talentSeed ?? 0, clubId: team.id, standings,
    seasonComplete: true, advice: 'No recommendation',
  }) : retained;
  // Recorded boundary prevents replaying a new curve over old foreign seasons.
  // Copy retained state instead of mutating the restored career.
  const agingHistory={...settledHistory,agingCurveStartSeason};
  if(agingHistory.nablRookieRights)agingHistory.nablRookieRights=agingHistory.nablRookieRights.map(r=>({...r,agingCurveStartSeason}));
  const collegeRecap = recapCollegeSeason(collegeBasketball);
  if (collegeRecap) agingHistory.lastCollegeBasketball = collegeRecap;
  else if (collegeBasketball) agingHistory.collegeBasketball = collegeBasketball;
  const plan = offseasonCamp?.season === season ? offseasonCamp : undefined;
  const consolidated = { ...agingHistory, developmentFund: { season, balance: budgetForCamp(agingHistory, season) } };
  const camp = plan ? completeDevelopmentCamp({ team, returning: projection.team,
    plan: plan.provider ? plan : { ...plan, provider: 'club', focus: ['weakHand'] },
    history: consolidated, season, department: routine.department, seed: history.talentSeed ?? input.talentSeed ?? 0 })
    : { team: projection.team, history: consolidated };
  const projected = rosterWithRookies(camp.team,rights,season+1);
  const returning = leavingClub ? fillCaretakerRoster(projected, season + 1, history.talentSeed ?? input.talentSeed ?? 0, history.portraitCohort) : projected;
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
    season, team.id);
  const reclaimed = loans ? { ...funded, rivalRosters: loans.rivalRosters } : funded;
  const withDraft = isNabl ? finishDraftYear(reclaimed,season) : reclaimed;
  const regularClubs = (iberianClubs ?? input.clubs)?.map(club => club.id === team.id ? club : withReputation(club, history));
  const rolled = regularClubs ? rollRivalClubsForward(withDraft, regularClubs, returning, season + 1, {
    standings: [...standings, ...(moved?.companionStandings ?? [])],
    games: [...regularResults, ...playoffResults],
    draft: isNabl ? (club) => rosterWithRookies({ ...club, roster: [] }, withDraft.nablRookieRights ?? [], season + 1).roster : undefined,
  }) : withDraft;
  const withRookies = isNabl ? placeRivalRookies(rolled,input.clubs ?? [returning],returning,season+1) : rolled;
  const withPublicStats = recordPublicFreeAgentBoxScores(withRookies, season, regularResults, playoffResults, team.id);
  const book = withPublicStats.transferMarket && transferBook({ team: returning, history: withPublicStats,
    clock: { season: season + 1, clubGamesPlayed: 0, day: 0 } });
  if (book && loans) book.moves = book.moves.map(move => {
    const report = move.season === season && move.kind === 'loan' && loans.reports.get(move.playerId);
    return report ? { ...move, loanReport: report } : move;
  });
  const judged = (regularClubs ?? []).map(club => club.id === team.id ? team : club);
  const reputations = [...seasonReputations(season, judged, standings, champion.standing.teamId, runnerUp.standing.teamId),
    ...seasonReputations(season, judged, moved?.companionStandings ?? [])];
  const ours = reputations.find(({ clubId }) => clubId === team.id);
  const nextTeam = ours ? { ...returning, openingReputation: openingReputation(team), reputation: ours.after } : returning;
  const withVenues=advanceRivalVenues(withPublicStats,history,season,team,history.talentSeed??input.talentSeed??0,standings,
    moved?{league:moved.companionLeague,table:moved.companionStandings}:undefined,input.clubs);
  const completedHistory = {
    ...storeReputations(pruneRoom(withVenues, returning, season + 1), judged, reputations, team.id),
    ...(book && { transferMarket: book }),
    rivalWorkload: loans?.workload,
    ...(moved ? { iberianPyramid: moved.membership,
      iberianLastMovement: { season, moves: moved.moves, companionLeague: moved.companionLeague, companionStandings: moved.companionStandings } } : {}),
    competitionRulesId: nextRules, peakForecastVersion:1 as const, postseasonConditionVersion:1 as const,
  };
  return {
    season: season + 1,
    history: closeOwnerFinance({ before: history, after: completedHistory, closingTeam: team, nextTeam,
      season, wins: clubStanding.wins, dismissed: leavingClub, champion: champion.standing.teamId === team.id }),
    leagueMovement,
    team: nextTeam,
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
    // The first generator still draws, so the stand-in's other attributes do not depend on which name is used.
    const drawn = generatedPersonName(rng);
    const name = usesNewNames(portraits, season) ? caretakerName(portraits, season, roster.length) : drawn;
    const player: Player = { id, name, ...entrantPortrait(id, season, portraits, id), age: 21 + Math.floor(rng() * 9),
      position, overall, potential: overall + 4, role: 'Rotation', archetype: 'Two-Way Wing', form: 65, morale: 65, fatigue: 0,
      contract: { annualWage: 27000, yearsRemaining: 1, status: 'Expiring' } };
    roster.push(seedShootingRatings(player));
  }
  return { ...team, roster };
}
