import type { CareerHistory } from '../types/careerSave';
import { managedClubForSeason } from './careerRollover';
import { isPlayInGame } from './competitionRules';
import type { PlayerBoxScore, SimulatedGameResult } from './simulateGame';
import type { SoloCareer } from './soloCareer';

/**
 * Achievements read a career's own records and never write to them. The ids are also the names Steam knows them by,
 * so an id must not change once the game is on sale. The match feats were set against 2,000 simulated matches, in which
 * no player scored 40, one match in thirty was won after trailing by ten at half-time and one in a hundred by 25 or more.
 */
export const achievements = [
  { id: 'FIRST_WIN', name: 'On the board', goal: 'Win a match.' },
  { id: 'COACHED_WIN', name: 'Hands on', goal: 'Win a match you coached live.' },
  { id: 'ONE_POINT_WIN', name: 'By a whisker', goal: 'Win a match by a single point.' },
  { id: 'OVERTIME_WIN', name: 'Extra shift', goal: 'Win a match in overtime.' },
  { id: 'COMEBACK_WIN', name: 'What did you say to them?', goal: 'Win a match after trailing by ten or more at half-time.' },
  { id: 'BIG_WIN', name: 'No contest', goal: 'Win a match by 25 points or more.' },
  { id: 'TEN_STRAIGHT', name: 'Ten straight', goal: 'Win ten matches in a row in one season.' },
  { id: 'THIRTY_POINTS', name: 'Hot hand', goal: 'Have one of your players score 30 points in a match.' },
  { id: 'TRIPLE_DOUBLE', name: 'Bit of everything', goal: 'Have one of your players reach double figures in points, rebounds and assists in a match.' },
  { id: 'FIRST_DEAL', name: 'Pleasure doing business', goal: 'Complete a trade or transfer with another club.' },
  { id: 'ACADEMY_GRADUATE', name: 'One of our own', goal: 'Promote an academy player to the first team.' },
  { id: 'ARENA_UPGRADE', name: 'Home improvements', goal: 'Upgrade a facility at your arena.' },
  { id: 'TOP_OF_TABLE', name: 'First in line', goal: 'Finish a league season top of the table.' },
  { id: 'PLAYOFF_WIN', name: 'When it matters', goal: 'Win a playoff match.' },
  { id: 'CHAMPIONS', name: 'Champions', goal: 'Win a league title.' },
  { id: 'BACK_TO_BACK', name: 'And again', goal: 'Win league titles in two seasons running.' },
  { id: 'FIVE_TITLES', name: 'Dynasty', goal: 'Win five league titles in one career.' },
  { id: 'PROMOTED', name: 'Going up', goal: 'Win promotion to the Iberian top division.' },
  { id: 'SECOND_CLUB', name: 'Fresh start', goal: 'Take charge of a second club after losing your job.' },
  { id: 'HUNDRED_WINS', name: 'Three figures', goal: 'Win 100 matches in one career.' },
  { id: 'TEN_SEASONS', name: 'Part of the furniture', goal: 'Complete ten seasons in one career.' },
  { id: 'SOLO_DEBUT', name: 'Rookie', goal: 'Play a match in a Solo Player Career.' },
  { id: 'SOLO_THIRTY', name: 'All eyes on you', goal: 'Score 30 points in a Solo Player Career match.' },
] as const;
export type AchievementId = typeof achievements[number]['id'];

type ManagedGame = Pick<SimulatedGameResult, 'homeTeamId' | 'awayTeamId' | 'homeScore' | 'awayScore' | 'winnerTeamId'>;
export type CareerFacts = {
  clubId: string; season: number; history: CareerHistory;
  /** This season's games in the order they were played, for every club in the league. */
  results: SimulatedGameResult[]; playoffResults: SimulatedGameResult[];
  /** Set once this season's title is decided. */
  championId?: string;
};

const margin = (game: ManagedGame) => Math.abs(game.homeScore - game.awayScore);

function halfTimeDeficit(game: SimulatedGameResult, clubId: string) {
  const quarters = game.quarterScores?.length === 4 ? game.quarterScores.slice(0, 2) : undefined;
  const half = game.firstHalf ?? quarters?.reduce((sum, q) => ({ homeScore: sum.homeScore + q.homeScore, awayScore: sum.awayScore + q.awayScore }));
  if (!half) return 0;
  return game.homeTeamId === clubId ? half.awayScore - half.homeScore : half.homeScore - half.awayScore;
}

const tripleDouble = (line: PlayerBoxScore) => line.points >= 10 && line.rebounds >= 10 && line.assists >= 10;

export function careerAchievements({ clubId, season, history, results, playoffResults, championId }: CareerFacts): AchievementId[] {
  const mine = (id: string) => (game: ManagedGame) => game.homeTeamId === id || game.awayTeamId === id;
  const league = results.filter(mine(clubId)), playoffs = playoffResults.filter(mine(clubId));
  const games = [...league, ...playoffs];
  const wins = games.filter(game => game.winnerTeamId === clubId);
  const lines = games.flatMap(game => (game.homeTeamId === clubId ? game.homeBoxScore : game.awayBoxScore) ?? []);
  // Earlier seasons keep only their scores, and belong to whichever club was managed then.
  const earlier = history.resultArchive.filter(entry => entry.seasonNumber !== season).map(entry => {
    const id = managedClubForSeason(history, entry.seasonNumber, clubId);
    const won = (list: ManagedGame[] = []) => id ? list.filter(game => game.winnerTeamId === id) : [];
    return { league: won(entry.regularSeasonResults), after: won(entry.playoffResults), playIn: won(entry.playInResults) };
  });
  const earlierWins = earlier.flatMap(entry => [...entry.league, ...entry.after, ...entry.playIn]);
  const record = history.managerRecord;
  const recordWins = record.regularSeasonWins + record.playoffWins + (record.playInWins ?? 0);
  // A season is in the record as soon as it is archived; until then its wins are only in the results.
  const archived = history.standingsArchive.some(entry => entry.seasonNumber === season);
  const titles = new Set(history.champions.filter(row => row.seasonNumber !== season
    && row.championTeamId === managedClubForSeason(history, row.seasonNumber, clubId)).map(row => row.seasonNumber));
  if (championId === clubId) titles.add(season);
  let run = 0, best = 0;
  for (const game of games) best = Math.max(best, run = game.winnerTeamId === clubId ? run + 1 : 0);
  const movement = history.iberianLastMovement;
  const earned: Partial<Record<AchievementId, boolean>> = {
    FIRST_WIN: wins.length + earlierWins.length + recordWins > 0,
    COACHED_WIN: wins.some(game => game.liveReplay || game.recording),
    ONE_POINT_WIN: [...wins, ...earlierWins].some(game => margin(game) === 1),
    OVERTIME_WIN: wins.some(game => game.overtime || game.overtimePeriods?.length),
    COMEBACK_WIN: wins.some(game => halfTimeDeficit(game, clubId) >= 10),
    BIG_WIN: [...wins, ...earlierWins].some(game => margin(game) >= 25),
    TEN_STRAIGHT: best >= 10,
    THIRTY_POINTS: lines.some(line => line.points >= 30),
    TRIPLE_DOUBLE: lines.some(tripleDouble),
    FIRST_DEAL: !!history.completedClubTrades?.length || !!history.transferMarket?.moves?.some(move => move.from === clubId || move.to === clubId),
    ACADEMY_GRADUATE: !!history.britishAcademy?.promotions?.length,
    ARENA_UPGRADE: Object.values(history.arenas?.[clubId]?.levels ?? {}).some(level => level > 1),
    TOP_OF_TABLE: record.bestRegularSeasonFinish === 1,
    PLAYOFF_WIN: record.playoffWins > 0 || playoffs.some(game => game.winnerTeamId === clubId && !isPlayInGame(game)),
    CHAMPIONS: titles.size > 0 || record.championships > 0,
    BACK_TO_BACK: [...titles].some(year => titles.has(year + 1)),
    FIVE_TITLES: Math.max(titles.size, record.championships) >= 5,
    PROMOTED: !!movement?.moves.some(move => move.to === 'IBL' && move.clubId === managedClubForSeason(history, movement.season, clubId)),
    SECOND_CLUB: !!history.boardEmployment?.appointments?.some(job => job.formerClubId),
    HUNDRED_WINS: recordWins + (archived ? 0 : wins.length) >= 100,
    TEN_SEASONS: record.seasonsCompleted >= 10,
  };
  return achievements.map(({ id }) => id).filter(id => earned[id]);
}

export function soloAchievements(career: SoloCareer): AchievementId[] {
  const games = [...career.games, ...(career.history ?? []).flatMap(season => season.games)];
  return [...(games.length ? ['SOLO_DEBUT'] as const : []), ...(games.some(game => game.points >= 30) ? ['SOLO_THIRTY'] as const : [])];
}
