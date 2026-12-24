import type { SeriesPostseason } from './europePostseason';
import { createFinalMatchup, createQuarterFinalMatchups, createSemiFinalMatchups, getChampion, getPlayoffSeeds, type PlayoffMatchup, type PlayoffSeed } from './playoffs';
import type { SimulatedGameResult } from './simulateGame';
import type { Fixture, Standing } from '../types/basketball';
import type { LeagueKey } from '../data/competitions';
import type { LeagueEdition } from '../data/leagueEdition';
import { formatForNationalKey, nationalKeys, type NationalKey } from '../data/nationalFormats';
import { tableZone, type TableGroup } from './leagueTable';

/** One meeting in the bracket: a single game (BSBL) or a series (every other league). */
export type BracketTie = {
  id: string; round: string; home: PlayoffSeed; away: PlayoffSeed;
  /** Game score for a single game, games won for a series; absent until something is played. */
  score?: [number, number];
  series: boolean; bestOf?: number; neutral?: boolean; winnerId?: string;
  /** Short name of the club hosting the next game of an unfinished series. */
  nextHost?: string;
};
export type BracketStage = { title: string; ties: BracketTie[] };
/** Everything the Playoffs page shows, in the same shape for every league. */
export type PlayoffView = {
  stages: BracketStage[]; seeds: PlayoffSeed[]; champion: PlayoffSeed | null;
  /** The stage the next simulation plays; null once the champion is decided or before the bracket exists. */
  next: string | null;
  /** Clubs already knocked out. */
  eliminated: Set<string>;
};

const loser = (tie: BracketTie) => tie.winnerId === undefined ? undefined
  : tie.winnerId === tie.home.standing.teamId ? tie.away.standing.teamId : tie.home.standing.teamId;

function view(stages: BracketStage[], seeds: PlayoffSeed[], champion: PlayoffSeed | null, next: string | null): PlayoffView {
  const eliminated = new Set(stages.flatMap((stage) => stage.ties.map(loser)).filter((id): id is string => Boolean(id)));
  return { stages, seeds, champion, next: champion ? null : next, eliminated };
}

/** The BSBL bracket: top eight, one game per round. */
export function bsblPlayoffView(standings: Standing[], results: SimulatedGameResult[]): PlayoffView {
  const tie = (matchup: PlayoffMatchup): BracketTie => {
    const game = results.find((result) => result.homeTeamId === matchup.homeSeed.standing.teamId && result.awayTeamId === matchup.awaySeed.standing.teamId);
    return { id: matchup.id, round: matchup.round, home: matchup.homeSeed, away: matchup.awaySeed, series: false,
      ...(game ? { score: [game.homeScore, game.awayScore] as [number, number], winnerId: game.winnerTeamId } : {}) };
  };
  const final = createFinalMatchup(standings, results);
  const stages: BracketStage[] = [
    { title: 'Quarter-Finals', ties: createQuarterFinalMatchups(standings).map(tie) },
    { title: 'Semi-Finals', ties: createSemiFinalMatchups(standings, results).map(tie) },
    { title: 'Final', ties: final ? [tie(final)] : [] },
  ];
  const next = stages.find((stage) => stage.ties.length && stage.ties.some((t) => !t.winnerId))?.title ?? null;
  return view(stages, getPlayoffSeeds(standings), getChampion(standings, results), next);
}

const playIn = ['Play-In · Opening games', 'Play-In · Final seed'];
/** Every stage of a league's postseason in order, so stages not drawn yet can show as locked, as the BSBL's do. */
export function plannedStages(league: LeagueKey, edition?: LeagueEdition): string[] {
  if (league === 'BSBL') return ['Quarter-Finals', 'Semi-Finals', 'Final'];
  if (league === 'NABL') return [...playIn, 'First Round', 'Conference Semifinals', 'Conference Finals', 'NABL Finals'];
  if (league === 'IBL') return ['Quarterfinals', 'Semifinals', 'IBL Finals'];
  if (league === 'ECL') return [...playIn, 'Quarterfinals', 'Final Four · Semifinals', 'Final Four · Championship'];
  if (league === 'IB2') return ['Promotion · Quarterfinals', 'Promotion Final Four · Semifinals', 'Promotion Final Four · Final'];
  if (!(nationalKeys as readonly string[]).includes(league)) return [];
  const entry = formatForNationalKey(league as NationalKey, edition).entry;
  const finals = `${league} Finals`;
  return {
    'six-plus-four': [...playIn, 'Quarterfinals', 'Semifinals', finals],
    'oceania': [...playIn, 'Semifinals', finals],
    'top-six': ['First round', 'Semifinals', finals],
    'top-twelve': ['First round', 'Quarterfinals', 'Semifinals', finals],
    'top-sixteen': ['Round of 16', 'Quarterfinals', 'Semifinals', finals],
    'eight': ['Quarterfinals', 'Semifinals', finals],
    'japan': ['Quarterfinals', 'Semifinals', finals],
  }[entry];
}

/** Clubs the final table sends to the postseason, seeded by their place in their table. Promoted clubs are not in it. */
export function tableQualifiers(league: LeagueKey, groups: TableGroup[], standings: Standing[], edition?: LeagueEdition): PlayoffSeed[] {
  return groups.flatMap((group) => group.rows.flatMap((standing, index) => {
    const zone = tableZone(league, group.rows, index, standings, edition);
    return zone === 'Playoffs' || zone === 'Play-In' || zone === 'Promotion playoffs' ? [{ seed: index + 1, standing }] : [];
  }));
}

/** A series bracket (NABL, Iberia, Europe, national leagues), stages in the order they are played. Stages of
 *  `plan` after the latest drawn one show as locked; `qualifiers` adds clubs that enter in a later stage. */
export function seriesPlayoffView(post: SeriesPostseason, plan: string[] = [], qualifiers: PlayoffSeed[] = []): PlayoffView {
  const host = (row: SeriesPostseason['series'][number], next: Fixture[]) => {
    const ids = [row.home.standing.teamId, row.away.standing.teamId];
    const game = next.find((g) => ids.includes(g.homeTeamId) && ids.includes(g.awayTeamId));
    return game ? (game.homeTeamId === row.home.standing.teamId ? row.home : row.away).standing.shortName : undefined;
  };
  const titles = [...new Set(post.series.map((row) => row.label))];
  const stages: BracketStage[] = titles.map((title) => ({ title, ties: post.series.filter((row) => row.label === title).map((row): BracketTie => {
    const played = row.wins[0] + row.wins[1] > 0 || Boolean(row.winner);
    const nextHost = row.winner || row.neutral ? undefined : host(row, post.next);
    return { id: row.id, round: row.label, home: row.home, away: row.away, series: (row.bestOf ?? 1) > 1,
      ...(played ? { score: row.wins } : {}), ...(row.bestOf ? { bestOf: row.bestOf } : {}), ...(row.neutral ? { neutral: true } : {}),
      ...(row.winner ? { winnerId: row.winner.standing.teamId } : {}), ...(nextHost ? { nextHost } : {}) };
  }) }));
  const latest = plan.indexOf(titles.at(-1) ?? '');
  if (titles.length && latest >= 0) stages.push(...plan.slice(latest + 1).map((title) => ({ title, ties: [] })));
  const seeds = new Map<string, PlayoffSeed>();
  for (const row of post.series) for (const seed of [row.home, row.away]) if (!seeds.has(seed.standing.teamId)) seeds.set(seed.standing.teamId, seed);
  for (const seed of qualifiers) if (!seeds.has(seed.standing.teamId)) seeds.set(seed.standing.teamId, seed);
  const ordered = [...seeds.values()].sort((a, b) => a.seed - b.seed || b.standing.winPercentage - a.standing.winPercentage);
  return view(stages, ordered, post.champion, post.series.length ? post.round : null);
}
