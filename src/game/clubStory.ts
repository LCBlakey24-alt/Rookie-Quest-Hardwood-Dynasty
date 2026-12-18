import type { Team } from '../types/basketball';
import type { ArchivedGame, CareerHistory, SeasonResultArchive } from '../types/careerSave';
import type { SimulatedGameResult } from './simulateGame';
import { isPlayInGame } from './competitionRules';
import { managedClubForSeason } from './careerRollover';
import { appearedInBoxScore } from './boxScoreAppearance';
import { getTeamProfile } from '../data/teamProfiles';
import { allStockClubs } from '../data/competitions';

type Meeting = {
  season: number;
  stage: 'League' | 'Play-in' | 'Playoffs';
  opponent: string;
  name: string;
  won: boolean;
  scored: number;
  conceded: number;
  venue: 'Home' | 'Away' | 'Neutral';
};

function traditionalRivals(club: Team, other: Team) {
  // A custom club can take over a schedule slot without taking on its backstory.
  if (![club, other].every(t => allStockClubs.some(c => c.id === t.id && c.name === t.name && c.city === t.city))) return false;
  return Boolean(getTeamProfile(club.id)?.rivalries.includes(other.name)
    || getTeamProfile(other.id)?.rivalries.includes(club.name));
}

export function seriesHistory(history: CareerHistory, season: number, team: Team, teams: Team[],
  regular: SimulatedGameResult[], post: SimulatedGameResult[]) {
  const meetings: Meeting[] = [];
  const clubs = new Map(teams.map(t => [t.id, t]));
  const opponents = new Map<string, Meeting[]>();
  function add(game: ArchivedGame, year: number, stage: Meeting['stage'], names?: Map<string, string>) {
    const home = game.homeTeamId === team.id;
    if (!home && game.awayTeamId !== team.id) return;
    const opponent = home ? game.awayTeamId : game.homeTeamId;
    const name = names?.get(opponent) ?? clubs.get(opponent)?.name;
    if (!name || game.homeScore === game.awayScore) return;
    const entry: Meeting = { season: year, stage, opponent, name, won: game.winnerTeamId === team.id,
      scored: home ? game.homeScore : game.awayScore, conceded: home ? game.awayScore : game.homeScore,
      venue: game.neutralVenue ? 'Neutral' : home ? 'Home' : 'Away' };
    meetings.push(entry);
    const series = opponents.get(opponent);
    if (series) series.push(entry);
    else opponents.set(opponent, [entry]);
  }
  for (const row of history.resultArchive) {
    if (row.seasonNumber >= season || (row.managedClubId ?? managedClubForSeason(history, row.seasonNumber, team.id)) !== team.id) continue;
    const names = new Map(history.standingsArchive.find(s => s.seasonNumber === row.seasonNumber)?.standings.map(t => [t.teamId, t.teamName]));
    for (const game of row.regularSeasonResults) add(game, row.seasonNumber, 'League', names);
    for (const game of row.playInResults ?? []) add(game, row.seasonNumber, 'Play-in', names);
    for (const game of row.playoffResults) add(game, row.seasonNumber, 'Playoffs', names);
  }
  for (const game of regular) add(game, season, 'League');
  for (const game of post) add(game, season, isPlayInGame(game) ? 'Play-in' : 'Playoffs');

  function against(other: Pick<Team, 'id' | 'name'>) {
    const games = opponents.get(other.id) ?? [];
    const wins = games.filter(g => g.won).length;
    const losses = games.length - wins;
    const close = games.filter(g => Math.abs(g.scored - g.conceded) <= 3).length;
    const knockouts = games.filter(g => g.stage !== 'League').length;
    const last = games.at(-1);
    const club = clubs.get(other.id);
    const derby = club && traditionalRivals(team, club);
    const title = knockouts && wins && losses ? 'Postseason rivalry' : close >= 2 ? 'Nail-biter rivalry'
      : derby ? 'Traditional rivals' : wins >= 2 && losses >= 2 && Math.abs(wins - losses) <= 1 ? 'Evenly matched'
      : 'Head to head';
    return { id: other.id, name: other.name, wins, losses, close, knockouts, last, games, title,
      weight: Math.min(wins, losses) * 2 + close * 3 + knockouts * 2 + (derby ? 3 : 0) };
  }

  const series = [...opponents.values()].map(rows => against({ id: rows[0].opponent, name: rows.at(-1)!.name }))
    .sort((a, b) => b.weight - a.weight || b.games.length - a.games.length || a.name.localeCompare(b.name));
  let wins = 0, streak = 0, best = 0;
  let biggest: Meeting | undefined;
  const landmarks: { label: string; meeting: Meeting }[] = [];
  for (const meeting of meetings) {
    if (!meeting.won) { streak = 0; continue; }
    wins++;
    best = Math.max(best, ++streak);
    if (!biggest || meeting.scored - meeting.conceded > biggest.scored - biggest.conceded) biggest = meeting;
    if (wins === 1 || wins === 10 || wins === 25 || wins % 50 === 0)
      landmarks.push({ label: wins === 1 ? 'First win' : wins + ' wins', meeting });
  }
  return { meetings, wins, best, streak, biggest, landmarks, series, against };
}

export type ClubBook = ReturnType<typeof seriesHistory>;

// Only count appearances for this club from actual box scores and archived totals.
// A missing historical box is never filled from a leaderboard.
export function clubPlayerTotals(id: string, teamId: string, archive: SeasonResultArchive[], games: SimulatedGameResult[]) {
  const totals = { games: 0, points: 0, rebounds: 0, assists: 0 };
  for (const season of archive) {
    const rows = season.managedClubPlayers;
    if (!rows) continue;
    for (const stage of [rows.league, rows.playIn, rows.playoffs]) {
      const stint = stage?.find(p => p.playerId === id && p.teamId === teamId);
      if (stint) {
        totals.games += stint.games;
        totals.points += stint.points;
        totals.rebounds += stint.rebounds;
        totals.assists += stint.assists;
      }
    }
  }
  for (const game of games) {
    const box = game.homeTeamId === teamId ? game.homeBoxScore : game.awayTeamId === teamId ? game.awayBoxScore : undefined;
    const p = box?.find(p => p.playerId === id && p.teamId === teamId);
    if (!p || !appearedInBoxScore(p)) continue;
    totals.games++;
    totals.points += p.points;
    totals.assists += p.assists;
    totals.rebounds += p.rebounds;
  }
  return totals;
}

export function nextTarget(total: number) {
  return [10, 25, 50, 100, 250, 500, 750].find(step => step > total) ?? 500 * (Math.floor(total / 500) + 1);
}
