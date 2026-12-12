import { ECL_RULES, IBL_RULES, type EuropeRulesId } from './competitionRules';
import type { Fixture, Standing } from '../types/basketball';
import type { PlayoffSeed } from './playoffs';
import type { SimulatedGameResult } from './simulateGame';

export type SeriesRow = { id: string; label: string; home: PlayoffSeed; away: PlayoffSeed; wins: [number, number]; winner?: PlayoffSeed; bestOf?: number; neutral?: true };
export type SeriesPostseason = { next: Fixture[]; round: string; series: SeriesRow[]; champion: PlayoffSeed | null; runnerUp: PlayoffSeed | null };

export function europePostseason(id: EuropeRulesId, standings: Standing[], results: SimulatedGameResult[]): SeriesPostseason {
  const isEcl = id === ECL_RULES.id;
  const tag = isEcl ? 'ecl' : 'ibl';
  const size = isEcl ? ECL_RULES.clubCount : IBL_RULES.clubCount;
  const gamesPerClub = isEcl ? ECL_RULES.gamesPerClub : IBL_RULES.gamesPerClub;
  const next: Fixture[] = [], series: SeriesRow[] = [];
  let round = 'Awaiting final standings';
  const pending = () => ({ next, round, series, champion: null, runnerUp: null });
  if (standings.length !== size || standings.some((row) => row.played !== gamesPerClub)) return pending();
  const games = new Map(results.map((g) => [g.fixtureId, g]));
  const seeds = standings.map((standing, i) => ({ seed: i + 1, standing }));
  function pair(key: string, high: PlayoffSeed, low: PlayoffSeed, bestOf: 1 | 3 | 5, stage: number, neutral?: true) {
    const row: SeriesRow = { id: key, label: round, home: high, away: low, wins: [0, 0], bestOf, ...(neutral ? { neutral } : {}) };
    const venues = bestOf === 5 ? [true, true, false, false, true] : [true, false, true];
    series.push(row);
    for (let i = 0; i < bestOf; i++) {
      const gameId = `${tag}-post-${key}-${i + 1}`;
      const hosts = venues[i] ? [high, low] : [low, high];
      const homeTeamId = hosts[0].standing.teamId, awayTeamId = hosts[1].standing.teamId;
      const result = games.get(gameId);
      if (!result || result.homeTeamId !== homeTeamId || result.awayTeamId !== awayTeamId ||
        ![homeTeamId, awayTeamId].includes(result.winnerTeamId)) {
        next.push({ id: gameId, round: stage, homeTeamId, awayTeamId, ...(neutral ? { neutralVenue: true } : {}) });
        break;
      }
      const side = result.winnerTeamId === high.standing.teamId ? 0 : 1;
      if (++row.wins[side] >= Math.ceil(bestOf / 2)) { row.winner = side ? low : high; break; }
    }
    return row;
  }

  let field = seeds.slice(0, 8);
  if (isEcl) {
    round = 'Play-In · Opening games';
    const a = pair('78', seeds[6], seeds[7], 1, 1), b = pair('910', seeds[8], seeds[9], 1, 1);
    if (next.length) return pending();
    round = 'Play-In · Final seed';
    const c = pair('8', a.winner === a.home ? a.away : a.home, b.winner!, 1, 2);
    if (next.length) return pending();
    field = [...seeds.slice(0, 6), { ...a.winner!, seed: 7 }, { ...c.winner!, seed: 8 }];
  }
  round = 'Quarterfinals';
  const qf = [[0, 7], [3, 4], [1, 6], [2, 5]].map(([a, b], i) => pair(`qf-${i}`, field[a], field[b], isEcl ? 5 : 3, 3));
  if (next.length) return pending();
  const ordered = (a: PlayoffSeed, b: PlayoffSeed): [PlayoffSeed, PlayoffSeed] => a.seed < b.seed ? [a, b] : [b, a];
  round = isEcl ? 'Final Four · Semifinals' : 'Semifinals';
  const neutral = isEcl ? true : undefined;
  const semi = [0, 2].map((i) => pair(`semi-${i}`, ...ordered(qf[i].winner!, qf[i + 1].winner!), isEcl ? 1 : 5, 4, neutral));
  if (next.length) return pending();
  round = isEcl ? 'Final Four · Championship' : 'IBL Finals';
  const final = pair('final', ...ordered(semi[0].winner!, semi[1].winner!), isEcl ? 1 : 5, 5, neutral);
  return { next, round, series, champion: final.winner ?? null, runnerUp: final.winner ? (final.winner === final.home ? final.away : final.home) : null };
}
