import { mergeShotLines, newShotLine, shotZones, type ShotLine } from './playerSkills';
import { playerImpact } from './playerImpact';
import type { PlayerBoxScore, SimulatedGameResult } from './simulateGame';
import type { Team } from '../types/basketball';

// Season analytics are computed from stored results only, so they always agree
// with the Results screen and cost nothing to save. Every simulated game keeps
// per-zone shooting; exact spots, player impact and playbook calls exist only
// for fixtures the user actually coached or prepared, so those sections say so
// instead of showing thin numbers.

export type TeamGameLine = {
  win: boolean;
  margin: number; // Positive means this team won the game by that many.
  scored: number;
  conceded: number;
  us: ShotLine;
  them: ShotLine;
  usDreb: number; // Defensive boards: total rebounds less the tracked offensive ones.
  themDreb: number;
};

// Seeding with a fresh line makes the result a copy even for a one-row box, so
// callers can never mutate a stored result through the merge.
const mergeBox = (rows: readonly PlayerBoxScore[] | undefined) => {
  if (!rows?.length || rows.every((row) => !row.shooting)) return undefined;
  let merged = newShotLine();
  for (const row of rows) merged = mergeShotLines(merged, row.shooting) ?? merged;
  return merged;
};

const rebounds = (rows: readonly PlayerBoxScore[] | undefined) =>
  (rows ?? []).reduce((sum, row) => sum + row.rebounds, 0);

export function teamGameLines(results: readonly SimulatedGameResult[], teamId: string): TeamGameLine[] {
  const lines: TeamGameLine[] = [];
  for (const game of results) {
    const side = game.homeTeamId === teamId ? 'home' : game.awayTeamId === teamId ? 'away' : null;
    if (!side) continue;
    const usRows = side === 'home' ? game.homeBoxScore : game.awayBoxScore;
    const themRows = side === 'home' ? game.awayBoxScore : game.homeBoxScore;
    const us = mergeBox(usRows);
    const them = mergeBox(themRows);
    if (!us || !them) continue; // A sampled outside score has no box; skip rather than guess.
    const scored = side === 'home' ? game.homeScore : game.awayScore;
    const conceded = side === 'home' ? game.awayScore : game.homeScore;
    lines.push({ win: game.winnerTeamId === teamId, margin: scored - conceded, scored, conceded, us, them,
      usDreb: Math.max(0, rebounds(usRows) - us.oreb), themDreb: Math.max(0, rebounds(themRows) - them.oreb) });
  }
  return lines;
}

type Totals = { fgm: number; fga: number; threesMade: number; fta: number; turnovers: number; chances: number };

const totalsOf = (line: ShotLine): Totals => {
  let fgm = 0, fga = 0, threesMade = 0;
  for (const zone of shotZones) {
    const [made, attempts] = line.zones[zone];
    fgm += made;
    fga += attempts;
    if (zone === 'corner' || zone === 'above') threesMade += made;
  }
  return { fgm, fga, threesMade, fta: line.ft[1], turnovers: line.turnovers, chances: line.used };
};

const rate = (numerator: number, denominator: number) => denominator ? numerator / denominator : 0;

export type FourFactors = {
  efg: number; // Effective field-goal share: threes count half extra.
  turnoverRate: number; // Turnovers per handling chance.
  orebRate: number; // Offensive boards per available own miss.
  ftRate: number; // Free-throw attempts per field-goal attempt.
};

export type TeamSeasonProfile = {
  teamId: string;
  games: number;
  wins: number;
  pointsFor: number; // Per game.
  pointsAgainst: number; // Per game.
  margins: number[]; // Game order, positive = won by.
  closeRecord: [number, number]; // Wins and losses decided by 5 or fewer.
  blowoutRecord: [number, number]; // Wins and losses decided by 20 or more.
  lastTen: boolean[]; // Most recent game last.
  attack: FourFactors;
  defence: FourFactors; // What opponents managed against this team.
};

export function teamSeasonProfile(results: readonly SimulatedGameResult[], teamId: string): TeamSeasonProfile | null {
  const lines = teamGameLines(results, teamId);
  if (!lines.length) return null;
  const sum = { us: { fgm: 0, fga: 0, threesMade: 0, fta: 0, turnovers: 0, chances: 0 },
    them: { fgm: 0, fga: 0, threesMade: 0, fta: 0, turnovers: 0, chances: 0 },
    usOreb: 0, themOreb: 0, usDreb: 0, themDreb: 0 };
  let wins = 0, scored = 0, conceded = 0;
  const closeRecord: [number, number] = [0, 0];
  const blowoutRecord: [number, number] = [0, 0];
  for (const line of lines) {
    const us = totalsOf(line.us);
    const them = totalsOf(line.them);
    for (const key of Object.keys(us) as (keyof Totals)[]) {
      sum.us[key] += us[key];
      sum.them[key] += them[key];
    }
    sum.usOreb += line.us.oreb;
    sum.themOreb += line.them.oreb;
    sum.usDreb += line.usDreb;
    sum.themDreb += line.themDreb;
    if (line.win) wins++;
    scored += line.scored;
    conceded += line.conceded;
    if (Math.abs(line.margin) <= 5) closeRecord[line.win ? 0 : 1]++;
    if (Math.abs(line.margin) >= 20) blowoutRecord[line.win ? 0 : 1]++;
  }
  const factors = (own: Totals, oreb: number, oppDreb: number): FourFactors => ({
    efg: rate(own.fgm + .5 * own.threesMade, own.fga),
    turnoverRate: rate(own.turnovers, own.chances),
    orebRate: rate(oreb, oreb + oppDreb),
    ftRate: rate(own.fta, own.fga),
  });
  return {
    teamId,
    games: lines.length,
    wins,
    pointsFor: scored / lines.length,
    pointsAgainst: conceded / lines.length,
    margins: lines.map((line) => line.margin),
    closeRecord,
    blowoutRecord,
    lastTen: lines.slice(-10).map((line) => line.win),
    attack: factors(sum.us, sum.usOreb, sum.themDreb),
    defence: factors(sum.them, sum.themOreb, sum.usDreb),
  };
}

/** League-wide profiles for ranking; teams without a completed boxed game are omitted. */
export function leagueSeasonProfiles(results: readonly SimulatedGameResult[], teams: readonly Team[]) {
  return teams.flatMap((team) => {
    const profile = teamSeasonProfile(results, team.id);
    return profile ? [profile] : [];
  });
}

/** 1-based rank of a team among profiles by a value; higher is better unless inverted. */
export function rankAmong(profiles: readonly TeamSeasonProfile[], teamId: string,
  value: (profile: TeamSeasonProfile) => number, lowerIsBetter = false) {
  const mine = profiles.find((profile) => profile.teamId === teamId);
  if (!mine) return null;
  const score = value(mine);
  const better = profiles.filter((profile) =>
    lowerIsBetter ? value(profile) < score : value(profile) > score).length;
  return better + 1;
}

export type ImpactBoardRow = {
  playerId: string;
  name: string;
  position: string;
  tracked: number; // Games with an impact ledger (user-coached fixtures).
  minutes: number;
  netPerGame: number; // Points + points from assists − opposition replies after own losses.
  createdPerGame: number; // Points plus points created by assists.
  costPerGame: number; // Opposition points straight after this player's turnovers and misses.
  positiveShare: number; // Share of tracked games with a positive night.
};

export function squadImpactBoard(results: readonly SimulatedGameResult[], team: Team): ImpactBoardRow[] {
  const rows = team.roster.map((player) => {
    const summary = playerImpact([...results], team.id, player.id);
    return {
      playerId: player.id,
      name: player.name,
      position: player.position,
      tracked: summary.tracked,
      minutes: summary.minutes,
      netPerGame: rate(summary.net, summary.tracked),
      createdPerGame: rate(summary.points + summary.assisted, summary.tracked),
      costPerGame: rate(summary.turnovers + summary.misses, summary.tracked),
      positiveShare: rate(summary.positive, summary.tracked),
    };
  }).filter((row) => row.tracked > 0);
  return rows.sort((a, b) => b.netPerGame - a.netPerGame);
}

/** The team's located shots for the whole season, for the court diagram. */
export function seasonShotProfile(results: readonly SimulatedGameResult[], teamId: string) {
  let merged: ShotLine | undefined;
  let gamesWithSpots = 0;
  for (const game of results) {
    const side = game.homeTeamId === teamId ? 'home' : game.awayTeamId === teamId ? 'away' : null;
    if (!side) continue;
    const rows = side === 'home' ? game.homeBoxScore : game.awayBoxScore;
    const gameLine = mergeBox(rows);
    if (!gameLine) continue;
    if (gameLine.spots && Object.keys(gameLine.spots).length) gamesWithSpots++;
    merged = mergeShotLines(merged, gameLine);
  }
  return { line: merged ?? newShotLine(), gamesWithSpots };
}
