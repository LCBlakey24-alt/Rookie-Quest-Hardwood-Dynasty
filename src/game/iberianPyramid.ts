import { competitions, fixturesForLeague } from '../data/competitions';
import type { Fixture, Standing, Team } from '../types/basketball';
import { calculateStandings } from './calculateStandings';
import { seededDrawKey } from './competitionRules';
import { iberianPromotion } from './iberianPromotion';
import { createSeededRng } from './rng';
import type { SimulatedGameResult } from './simulateGame';

export type IberianTier = 'IBL' | 'IB2';
export type IberianPyramidState = { season: number; IBL: string[]; IB2: string[] };
export type IberianMove = { clubId: string; from: IberianTier; to: IberianTier };
type ClubIndex = readonly Team[] | ReadonlyMap<string, Team> | Readonly<Record<string, Team>>;
type PyramidInput = {
  season: number;
  seed: string | number;
  managedLeague: IberianTier;
  managedTable: readonly Standing[];
  managedPlayoffResults: readonly SimulatedGameResult[];
  membership?: IberianPyramidState;
  clubsIndex?: ClubIndex;
};

const TIER_SIZE = 18;
const MATCHES_PER_CLUB = (TIER_SIZE - 1) * 2;
const GAME_COUNT = TIER_SIZE * MATCHES_PER_CLUB / 2;
const registered = () => ({ IBL: competitions.IBL.teams, IB2: competitions.IB2.teams });

function validMembership(state: IberianPyramidState, season: number) {
  if (state.season !== season || !Array.isArray(state.IBL) || !Array.isArray(state.IB2)
    || state.IBL.length !== TIER_SIZE || state.IB2.length !== TIER_SIZE) return false;
  const clubs = registered();
  const all = new Set([...clubs.IBL, ...clubs.IB2].map(({ id }) => id));
  const membership = new Set([...state.IBL, ...state.IB2]);
  return all.size === TIER_SIZE * 2 && membership.size === all.size && [...membership].every((id) => all.has(id));
}

/** Older careers without a saved pyramid start from the original registered divisions. */
export function iberianMembership(state?: IberianPyramidState, season = state?.season ?? 1): IberianPyramidState {
  if (state && validMembership(state, season)) return { season, IBL: [...state.IBL], IB2: [...state.IB2] };
  const clubs = registered();
  return { season, IBL: clubs.IBL.map(({ id }) => id), IB2: clubs.IB2.map(({ id }) => id) };
}

function resolveClubs(index?: ClubIndex) {
  const clubs = registered();
  const teams = new Map([...clubs.IBL, ...clubs.IB2].map((club) => [club.id, club]));
  if (index) {
    for (const id of teams.keys()) {
      const club = Array.isArray(index) ? index.find((entry: Team) => entry.id === id)
        : 'get' in index && typeof index.get === 'function' ? index.get(id)
          : Object.hasOwn(index, id) ? (index as Readonly<Record<string, Team>>)[id] : undefined;
      if (club?.id === id) teams.set(id, club);
    }
  }
  return teams;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function rosterStrength(team: Team) {
  const ratings = team.roster.map(({ overall }) => overall).filter(Number.isFinite)
    .map((rating) => clamp(rating, 40, 99)).sort((a, b) => b - a).slice(0, 8);
  if (!ratings.length) return 70;
  const best = ratings.slice(0, 5);
  return .72 * (best.reduce((sum, rating) => sum + rating, 0) / best.length)
    + .28 * (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length);
}

function scoreFixture(fixture: Fixture, clubs: ReadonlyMap<string, Team>, strength: ReadonlyMap<string, number>,
  season: number, seed: string | number, tier: IberianTier): SimulatedGameResult {
  const { id, homeTeamId, awayTeamId, neutralVenue } = fixture;
  const rng = createSeededRng(seededDrawKey(`${seed}:${season}:${tier}`, `pyramid:${id}:${homeTeamId}:${awayTeamId}`));
  const home = strength.get(homeTeamId)!, away = strength.get(awayTeamId)!;
  const pace = 74 + .18 * ((home + away) / 2 - 70) + (rng() - .5) * 16;
  const margin = clamp((home - away) * 1.05, -24, 24) + (neutralVenue ? 0 : 3);
  const points = (edge: number) => clamp(Math.round(pace + edge + (rng() + rng() - 1) * 15), 55, 116);
  let homeScore = points(margin / 2), awayScore = points(-margin / 2);
  if (homeScore === awayScore) {
    // A bounded one-possession overtime result; the neutral site receives no home edge.
    if (rng() < clamp(.5 + margin / 90, .18, .82)) {
      if (homeScore < 116) homeScore = Math.min(116, homeScore + 2);
      else awayScore -= 2;
    } else if (awayScore < 116) awayScore = Math.min(116, awayScore + 2);
    else homeScore -= 2;
  }
  return { fixtureId: id, homeTeamId, awayTeamId, homeScore, awayScore,
    winnerTeamId: homeScore > awayScore ? homeTeamId : awayTeamId,
    matchupLabel: `${clubs.get(homeTeamId)!.shortName} vs ${clubs.get(awayTeamId)!.shortName}`,
    ...(neutralVenue ? { neutralVenue } : {}), topPerformers: [], summary: 'Companion league result' };
}

function validTable(table: readonly Standing[], ids: readonly string[]) {
  const expected = new Set(ids);
  const seen = new Set(table.map(({ teamId }) => teamId));
  return table.length === TIER_SIZE && seen.size === TIER_SIZE
    && table.every((row) => expected.has(row.teamId) && row.played === MATCHES_PER_CLUB);
}

function validSchedule(fixtures: readonly Fixture[], ids: readonly string[]) {
  if (fixtures.length !== GAME_COUNT) return false;
  const registeredIds = new Set(ids);
  const seen = new Set<string>(), homePairs = new Set<string>();
  for (const fixture of fixtures) {
    const { id, homeTeamId: h, awayTeamId: a } = fixture;
    const pair = JSON.stringify([h, a]);
    if (h === a || !registeredIds.has(h) || !registeredIds.has(a) || seen.has(id) || homePairs.has(pair)) return false;
    seen.add(id);
    homePairs.add(pair);
  }
  return true;
}

/** Advance the linked divisions once, after both final tables and the actual second promotion are known. */
export function settleIberianPyramid(input: PyramidInput) {
  const { season, seed, managedLeague, managedTable, managedPlayoffResults, clubsIndex } = input;
  if (!Number.isSafeInteger(season) || season < 1 || season >= 7000 || !['IBL', 'IB2'].includes(managedLeague)) return null;
  if (input.membership && !validMembership(input.membership, season)) return null;
  const state = iberianMembership(input.membership, season);
  if (!validMembership(state, season) || !validTable(managedTable, state[managedLeague])) return null;
  const companionLeague: IberianTier = managedLeague === 'IBL' ? 'IB2' : 'IBL';
  if (managedLeague === 'IB2' && iberianPromotion([...managedTable], [...managedPlayoffResults]).promoted.length !== 2) return null;
  const clubs = resolveClubs(clubsIndex);
  const strength = new Map([...clubs].map(([id, team]) => [id, rosterStrength(team)]));
  const schedule = fixturesForLeague(companionLeague, season, undefined, state[companionLeague]);
  if (!validSchedule(schedule, state[companionLeague])) return null;

  const score = (fixture: Fixture) => scoreFixture(fixture, clubs, strength, season, seed, companionLeague);
  const companionResults = schedule.map(score);
  const companionStandings = calculateStandings(state[companionLeague].map((id) => clubs.get(id)!), companionResults,
    { drawSeed: `${seed}:${season}` });
  const upper = managedLeague === 'IBL' ? managedTable : companionStandings;
  const lower = managedLeague === 'IB2' ? [...managedTable] : companionStandings;
  const companionPlayoffResults: SimulatedGameResult[] = [];
  let promotion = iberianPromotion(lower, managedLeague === 'IB2' ? [...managedPlayoffResults] : companionPlayoffResults);
  if (companionLeague === 'IB2') {
    // Four best-of-five series and three one-game matches have at most 23 games.
    while (promotion.next.length && companionPlayoffResults.length < 23) {
      if (companionPlayoffResults.length + promotion.next.length > 23) return null;
      const rounds = promotion.next.map(score);
      if (rounds.some((game) => companionPlayoffResults.some((prior) => prior.fixtureId === game.fixtureId))) return null;
      companionPlayoffResults.push(...rounds);
      promotion = iberianPromotion(lower, companionPlayoffResults);
    }
  }
  if (promotion.promoted.length !== 2 || promotion.next.length) return null;

  const down = upper.slice(-2).map(({ teamId }) => teamId);
  const up = promotion.promoted;
  const membership: IberianPyramidState = {
    season: season + 1,
    IBL: [...state.IBL.filter((id) => !down.includes(id)), ...up],
    IB2: [...state.IB2.filter((id) => !up.includes(id)), ...down],
  };
  if (!validMembership(membership, season + 1)) return null;
  const moves: IberianMove[] = [
    ...down.map((clubId) => ({ clubId, from: 'IBL' as const, to: 'IB2' as const })),
    ...up.map((clubId) => ({ clubId, from: 'IB2' as const, to: 'IBL' as const })),
  ];
  return { membership, moves, companionLeague, companionStandings, companionResults, companionPlayoffResults };
}
