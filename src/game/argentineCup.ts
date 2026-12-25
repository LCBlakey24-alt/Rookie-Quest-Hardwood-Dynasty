import { calculateStandings } from './calculateStandings';
import { seededDrawKey } from './competitionRules';
import { nationalClubLists } from '../data/nationalClubs';
import { nationalRulesId } from '../data/nationalFormats';
import { createSeededRng } from './rng';
import { simulateGame, type SimulatedGameResult } from './simulateGame';
import type { CareerHistory } from '../types/careerSave';
import type { Fixture, Team } from '../types/basketball';

const RULES = nationalRulesId('APL');
const CLUBS = 18;
const clubIds = new Set(nationalClubLists.APL.map(team => team.id));
const HALF = 17;
const FIXTURES = CLUBS * HALF / 2;
const DAY_MS = 86_400_000;
export const ARGENTINE_CUP_NAME = 'Argentine Midseason Cup';
export const ARGENTINE_CUP_RULE_VERSION = 1 as const;

export type ArgentineCupBoxRow = { playerId: string; playerName: string; minutes: number; points: number; rebounds: number; assists: number };
export type ArgentineCupGameReceipt = Pick<SimulatedGameResult,
  'homeTeamId' | 'awayTeamId' | 'homeScore' | 'awayScore' | 'winnerTeamId'> & {
  fixtureId: string; neutralVenue: true; competitionRulesId: typeof RULES;
  box?: { home: ArgentineCupBoxRow[]; away: ArgentineCupBoxRow[] };
};
export type ArgentineCupSeason = {
  version: typeof ARGENTINE_CUP_RULE_VERSION;
  season: number;
  seed: number;
  /** First-half ranks, retained even as the second-half league table changes. */
  qualifiers: readonly [string, string, string, string];
  games: readonly ArgentineCupGameReceipt[];
};
export type ArgentineCupFixture = Fixture & {
  neutralVenue: true; day: number; stage: 'Semifinal' | 'Final';
  calendarPurpose: {version:1;purposes:[{kind:'cup';label:string}]};
};
export type ArgentineCupHonour = {
  id: string; season: number; clubId: string; runnerUpId: string; fixtureId: string;
  competition: typeof ARGENTINE_CUP_NAME;
};

function validSeason(season: unknown): season is number {
  return typeof season === 'number' && Number.isSafeInteger(season) && season > 0 && season <= 7000;
}
function isClub(id: unknown): id is string {
  return typeof id === 'string' && clubIds.has(id);
}
function uint(seed: unknown): seed is number {
  return typeof seed === 'number' && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
}
function points(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
}
function scoreMatches(g: Pick<SimulatedGameResult, 'homeTeamId' | 'awayTeamId' | 'homeScore' | 'awayScore' | 'winnerTeamId'>, f: Fixture) {
  return g.homeTeamId === f.homeTeamId && g.awayTeamId === f.awayTeamId
    && points(g.homeScore) && points(g.awayScore) && g.homeScore !== g.awayScore
    && g.winnerTeamId === (g.homeScore > g.awayScore ? g.homeTeamId : g.awayTeamId);
}

/** First Friday and Saturday of April, a fictional scheduling template, not the official fixture dates.
 *  The career calendar must reserve these two dates before the feature is activated for players. */
export function argentineCupDays(season: number) {
  if (!validSeason(season)) return undefined;
  const april = Date.UTC(2026 + season, 3, 1) / DAY_MS;
  const firstFriday = april + (5 - new Date(april * DAY_MS).getUTCDay() + 7) % 7;
  return { semifinal: firstFriday, final: firstFriday + 1 };
}

/** Freeze the actual completed single round robin, not a provisional table or second-half results.
 * This is opt-in: callers must not manufacture a cup in a legacy career. */
export function freezeArgentineCup(season: number, seed: number, teams: readonly Team[],
  fixtures: readonly Fixture[], regularResults: readonly SimulatedGameResult[]): ArgentineCupSeason | undefined {
  if (!validSeason(season) || !uint(seed) || teams.length !== CLUBS) return;
  const ids = new Set(teams.map(t => t.id));
  if (ids.size !== CLUBS || [...ids].some(id => !isClub(id))) return;
  const first = fixtures.filter(f => f.round >= 1 && f.round <= HALF);
  if (first.length !== FIXTURES) return;
  const pairs = new Set<string>(), used = new Set<string>(), expected = new Map<string, Fixture>();
  for (const f of first) {
    if (!Number.isInteger(f.round) || !f.id.startsWith(`apl-s${season}-r${f.round}-`)
      || expected.has(f.id) || f.neutralVenue || f.homeTeamId === f.awayTeamId
      || !ids.has(f.homeTeamId) || !ids.has(f.awayTeamId)) return;
    const pair = [f.homeTeamId, f.awayTeamId].sort().join('|');
    if (pairs.has(pair) || used.has(`${f.round}:${f.homeTeamId}`) || used.has(`${f.round}:${f.awayTeamId}`)) return;
    pairs.add(pair); used.add(`${f.round}:${f.homeTeamId}`); used.add(`${f.round}:${f.awayTeamId}`);
    expected.set(f.id, f);
  }
  const scores = new Map<string, SimulatedGameResult>();
  for (const result of regularResults) {
    if (!result.fixtureId) continue; // Never infer a versioned game from an old anonymous result.
    const fixture = expected.get(result.fixtureId);
    if (!fixture) continue;
    if (scores.has(fixture.id) || !scoreMatches(result, fixture) || result.neutralVenue) return;
    scores.set(fixture.id, result);
  }
  if (scores.size !== FIXTURES) return;
  const ranked = calculateStandings([...teams], [...scores.values()], { drawSeed: `apl-cup:${season}:${seed}` });
  if (ranked.some(r => r.played !== HALF)) return;
  const qualifiers = ranked.slice(0, 4).map(r => r.teamId) as [string, string, string, string];
  return { version: ARGENTINE_CUP_RULE_VERSION, season, seed, qualifiers, games: [] };
}

function fixturesForCup(cup: ArgentineCupSeason): ArgentineCupFixture[] {
  const days = argentineCupDays(cup.season);
  if (!days) return [];
  const [first, second, third, fourth] = cup.qualifiers;
  const semifinal = (id: number, homeTeamId: string, awayTeamId: string): ArgentineCupFixture => ({
    id: `apl-cup-v1-s${cup.season}-semi-${id}`, round: 1, homeTeamId, awayTeamId,
    neutralVenue: true, day: days.semifinal, stage: 'Semifinal',
    calendarPurpose:{version:1,purposes:[{kind:'cup',label:ARGENTINE_CUP_NAME}]},
  });
  const fixtures = [semifinal(1, first, fourth), semifinal(2, second, third)];
  const winners = fixtures.map(f => cup.games.find(g => g.fixtureId === f.id)?.winnerTeamId);
  if (winners[0] && winners[1]) fixtures.push({
    id: `apl-cup-v1-s${cup.season}-final`, round: 2, homeTeamId: winners[0], awayTeamId: winners[1],
    neutralVenue: true, day: days.final, stage: 'Final',
    calendarPurpose:{version:1,purposes:[{kind:'cup',label:ARGENTINE_CUP_NAME}]},
  });
  return fixtures;
}

function readBoxRows(value: unknown, total: number): ArgentineCupBoxRow[] | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) return;
  const rows: ArgentineCupBoxRow[] = [];
  for (const r of value) {
    if (!r || typeof r !== 'object' || typeof r.playerId !== 'string' || !r.playerId || typeof r.playerName !== 'string'
      || !r.playerName || !points(r.minutes) || !points(r.points) || !points(r.rebounds) || !points(r.assists)
      || rows.some(x => x.playerId === r.playerId)) return;
    rows.push({ playerId: r.playerId, playerName: r.playerName, minutes: r.minutes, points: r.points, rebounds: r.rebounds, assists: r.assists });
  }
  return rows.reduce((n,r) => n+r.points,0) === total ? rows : undefined;
}
function readBox(value: unknown, homeScore: number, awayScore: number) {
  if (!value || typeof value !== 'object') return;
  const raw = value as { home?: unknown; away?: unknown };
  const home = readBoxRows(raw.home, homeScore), away = readBoxRows(raw.away, awayScore);
  return home && away ? {home,away} : undefined;
}

export function isArgentineCupFixture(id: unknown): id is string {
  return typeof id === 'string' && /^apl-cup-v1-s[1-9][0-9]*-(?:semi-[12]|final)$/.test(id);
}
export function argentineCupSchedule(value: unknown) {
  const cup = readArgentineCup(value);
  return cup ? fixturesForCup(cup) : [];
}
/** Stop every bulk/advance route before a qualification checkpoint or due cup day.
 * Once the separate final is settled, the full remaining regular schedule becomes available. */
export function argentineCupRegularWindow(enabled: boolean, value: unknown, fixtures: readonly Fixture[],
  dateFor: (id: string) => number | undefined) {
  if (!enabled) return [...fixtures];
  const cup = readArgentineCup(value);
  if (!cup) return fixtures.filter(f => f.round <= HALF);
  const due = pendingArgentineCupFixtures(cup)[0]?.day;
  if (due === undefined) return [...fixtures];
  return fixtures.filter(f => (dateFor(f.id) ?? Infinity) < due);
}

/** Read only valid versioned records, including strict fixture identity, winners and chronological bracket. */
export function readArgentineCup(value: unknown): ArgentineCupSeason | undefined {
  if (!value || typeof value !== 'object') return;
  const raw = value as Partial<ArgentineCupSeason>;
  if (raw.version !== ARGENTINE_CUP_RULE_VERSION || !validSeason(raw.season) || !uint(raw.seed)
    || !Array.isArray(raw.qualifiers) || raw.qualifiers.length !== 4 || raw.qualifiers.some(id => !isClub(id))
    || new Set(raw.qualifiers).size !== 4 || !Array.isArray(raw.games) || raw.games.length > 3) return;
  let cup: ArgentineCupSeason = { version: raw.version, season: raw.season, seed: raw.seed,
    qualifiers: [...raw.qualifiers] as [string, string, string, string], games: [] };
  for (const g of raw.games) {
    if (!g || typeof g !== 'object') return;
    const f = fixturesForCup(cup).find(f => f.id === g.fixtureId && !cup.games.some(done => done.fixtureId === f.id));
    if (!f || g.neutralVenue !== true || g.competitionRulesId !== RULES || !scoreMatches(g, f)) return;
    cup = { ...cup, games: [...cup.games, { fixtureId: f.id, homeTeamId: f.homeTeamId, awayTeamId: f.awayTeamId,
      homeScore: g.homeScore, awayScore: g.awayScore, winnerTeamId: g.winnerTeamId, neutralVenue: true, competitionRulesId: RULES,
      ...(readBox(g.box,g.homeScore,g.awayScore) ? { box: readBox(g.box,g.homeScore,g.awayScore)! } : {}) }] };
  }
  return cup;
}

export function pendingArgentineCupFixtures(value: unknown): ArgentineCupFixture[] {
  const cup = readArgentineCup(value);
  return cup ? fixturesForCup(cup).filter(f => !cup.games.some(g => g.fixtureId === f.id)) : [];
}

/** Append only a result for a real, due, neutral cup fixture. No regular-season result is consumed. */
export function settleArgentineCupGame(value: unknown, result: SimulatedGameResult, day: number): ArgentineCupSeason | undefined {
  const cup = readArgentineCup(value);
  if (!cup || !Number.isSafeInteger(day)) return;
  const fixture = pendingArgentineCupFixtures(cup).find(f => f.id === result.fixtureId);
  if (!fixture || day < fixture.day || result.competitionRulesId !== RULES || result.neutralVenue !== true
    || !scoreMatches(result, fixture)) return;
  const box = readBox({home:result.homeBoxScore,away:result.awayBoxScore},result.homeScore,result.awayScore);
  return { ...cup, games: [...cup.games, {
    fixtureId: fixture.id, homeTeamId: result.homeTeamId, awayTeamId: result.awayTeamId,
    homeScore: result.homeScore, awayScore: result.awayScore, winnerTeamId: result.winnerTeamId,
    neutralVenue: true, competitionRulesId: RULES, ...(box ? {box} : {}),
  }] };
}

/** CPU simulation using the shared match engine and stable fixture seed. A future managed-game path
 * should instead call settleArgentineCupGame with the result from the normal match desk. */
export function simulateArgentineCupGame(value: unknown, fixtureId: string, teams: readonly Team[], day: number) {
  const cup = readArgentineCup(value);
  if (!cup || !Number.isSafeInteger(day)) return;
  const fixture = pendingArgentineCupFixtures(cup).find(f => f.id === fixtureId && day >= f.day);
  if (!fixture) return;
  const home = teams.find(t => t.id === fixture.homeTeamId), away = teams.find(t => t.id === fixture.awayTeamId);
  if (!home || !away) return;
  const rng = createSeededRng(seededDrawKey(cup.seed, fixture.id));
  const result = { ...simulateGame(home, away, { competitionRulesId: RULES, neutralVenue: true, onCourtFatigue: true, rng }),
    fixtureId: fixture.id };
  const next = settleArgentineCupGame(cup, result, day);
  return next ? { cup: next, result } : undefined;
}

/** A separate cup honour; never increments the league-championship counter. */
export function argentineCupHonour(value: unknown): ArgentineCupHonour | undefined {
  const cup = readArgentineCup(value);
  if (!cup || cup.games.length !== 3) return;
  const final = cup.games.find(g => g.fixtureId === `apl-cup-v1-s${cup.season}-final`);
  if (!final) return;
  return { id: `apl-cup-v1-s${cup.season}:${final.winnerTeamId}`, season: cup.season,
    clubId: final.winnerTeamId, runnerUpId: final.winnerTeamId === final.homeTeamId ? final.awayTeamId : final.homeTeamId,
    fixtureId: final.fixtureId, competition: ARGENTINE_CUP_NAME };
}

export function readArgentineCupArchive(value: unknown): ArgentineCupSeason[] {
  if (!Array.isArray(value)) return [];
  const seasons = new Map<number, ArgentineCupSeason>();
  for (const raw of value) {
    const cup = readArgentineCup(raw);
    if (cup && !seasons.has(cup.season)) seasons.set(cup.season, cup);
  }
  return [...seasons.values()].sort((a, b) => a.season - b.season);
}

/** Explicit opt-in only. Existing saved season/qualifiers/receipts cannot be replaced or rolled back. */
export function saveArgentineCup(history: CareerHistory, value: unknown): CareerHistory {
  if (history.competitionRulesId !== RULES) return history;
  const cup = readArgentineCup(value);
  if (!cup) return history;
  const archive = readArgentineCupArchive(history.argentineCups);
  const prior = archive.find(c => c.season === cup.season);
  if (prior && (prior.seed !== cup.seed || prior.qualifiers.some((id,i) => id !== cup.qualifiers[i])
    || cup.games.length <= prior.games.length
    || prior.games.some((g, i) => JSON.stringify(g) !== JSON.stringify(cup.games[i])))) return history;
  return { ...history, argentineCups: [...archive.filter(c => c.season !== cup.season), cup].sort((a,b) => a.season - b.season) };
}
