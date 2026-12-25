import { BSBL_RULES, ECL_RULES, IB2_RULES, IBL_RULES, isCollegeRules, NABL_RULES, type CompetitionRulesId } from '../game/competitionRules';
import { iblTeams, eclTeams } from './europe';
import { ib2Teams } from './iberianSecond';
import { createSeasonFixtures, seasonFixtures } from './fixtures';
import { createNablSchedule, nablTeams } from './nabl';
import { teams as britishTeams } from './teams';

import { nationalKeys, nationalFormats, nationalRulesId, type NationalKey } from './nationalFormats';
import { nationalClubLists } from './nationalClubs';
import { nationalSchedule } from '../game/nationalSchedule';
import { openingNames } from './openingNames';
import {expandedOpeningRoster} from '../game/openingDepth';
import { balancedOpeningRoster } from '../game/openingTalent';
import type { Player, Team } from '../types/basketball';

const baseCompetitions = {
  BSBL: { id: BSBL_RULES.id, title: 'British Super Basketball League', region: 'Great Britain', zone: 'Europe', teams: britishTeams },
  NABL: { id: NABL_RULES.id, title: 'North American Basketball League', region: 'US & Canada', zone: 'Americas', teams: nablTeams },
  IBL: { id: IBL_RULES.id, title: 'Iberian Basketball League', region: 'Spain & Andorra', zone: 'Europe', teams: iblTeams },
  IB2: { id: IB2_RULES.id, title: 'Iberian Basketball League · Division 2', region: 'Spain', zone: 'Europe', teams: ib2Teams },
  ECL: { id: ECL_RULES.id, title: 'European Continental League', region: 'Continental Europe', zone: 'Europe', teams: eclTeams },
} as const;
export type LeagueKey = keyof typeof baseCompetitions | NationalKey;
type LeagueDescriptor = { id: CompetitionRulesId; title: string; region: string; zone: string; teams: Team[] };
const nationalCompetitions = Object.fromEntries(nationalKeys.map<[NationalKey, LeagueDescriptor]>((key) => [key, {
  ...nationalFormats[key], id: nationalRulesId(key), teams: nationalClubLists[key],
}])) as Record<NationalKey, LeagueDescriptor>;
export const competitions: Record<LeagueKey, LeagueDescriptor> = { ...baseCompetitions, ...nationalCompetitions };
export const leagueKeys: LeagueKey[] = ['BSBL', 'NABL', 'IBL', 'IB2', 'ECL', ...nationalKeys];
export const leagueGroups = ['Europe','Americas','Asia','Oceania'].map((zone) => ({
  zone, keys: leagueKeys.filter((key) => competitions[key].zone === zone),
}));
export const allStockClubs = leagueKeys.flatMap((key) => competitions[key].teams);

const firstNames = new Map<string, string>();
const openingRosters = leagueKeys.flatMap(league => competitions[league].teams.map((club,index) => {
  const first = club.roster;
  for (const player of first) firstNames.set(player.id, player.name);
  const current = first.map((player) => Object.hasOwn(openingNames, player.id) ? { ...player, name: openingNames[player.id] } : player);
  const balanced=balancedOpeningRoster(current,league);
  return { club, first, current, balanced, expanded:expandedOpeningRoster(club,balanced,league,index) };
}));
/** The name an opening-roster player had before data/openingNames replaced it, or the only name they have had. */
export const firstOpeningName = (player: Pick<Player, 'id' | 'name'>) => firstNames.get(player.id) ?? player.name;
/**
 * Which names the opening rosters show. A career begun before the replacements keeps the first ones, because its
 * results, news and transfers already use them. Call it whenever a different career, or a new one, is about to be read.
 * It swaps whole rosters and never edits a player, so a squad a career already holds is untouched.
 */
export function showOpeningNames(revision: 2 | undefined, talentBalance?: 1|2) {
  for (const { club, first, current, balanced, expanded } of openingRosters) club.roster = talentBalance===2 && revision===2 ? expanded : talentBalance===1 && revision===2 ? balanced : revision === 2 ? current : first;
}
showOpeningNames(2);
/** Original opening players used to construct pinned future name lists. */
export const originalOpeningRoster=(clubId:string):readonly Player[]=>openingRosters.find(row=>row.club.id===clubId)?.first??[];

/** A server captures its own opening data instead of swapping the single-player
 * roster globals. A full clone (including nested appearance/skills/kit fields)
 * keeps same-ID worlds and callers isolated. No module-global mutation. */
export type OpeningWorldRecipe = 'legacy' | 'balanced-v1';
const worldOpeningTemplates = openingRosters.map(({club,first,balanced})=>({
  league:leagueKeys.find(key=>competitions[key].teams.some(team=>team.id===club.id))!,
  metadata:{...club,roster:[] as Player[]},legacy:first,balanced,
}));
export function openingWorldClubSnapshot(recipe: OpeningWorldRecipe, leagues: readonly LeagueKey[]): {league:LeagueKey;club:Team}[] {
  if (recipe !== 'legacy' && recipe !== 'balanced-v1') throw new Error('Unknown opening recipe');
  const selected = new Set(leagues);
  if (!selected.size || [...selected].some(league => !leagueKeys.includes(league))) throw new Error('Unknown opening league');
  return worldOpeningTemplates.flatMap(({league,metadata,legacy,balanced})=>selected.has(league) ? [{league,club:structuredClone({...metadata,roster:recipe==='legacy'?legacy:balanced})}] : []);
}
/** Snapshot the same expanded-v2 data as a fresh GM career for the isolated
 * market trial. Never swap process-global opening rosters or existing saves. */
export function marketTrialOpeningClubs(league:LeagueKey):Team[]{
 if(!leagueKeys.includes(league))throw Error('Unknown opening league');
 const ids=new Set(competitions[league].teams.map(club=>club.id));
 return openingRosters.filter(row=>ids.has(row.club.id)).map(({club,expanded})=>structuredClone({...club,roster:expanded}));
}
export const leagueForRules = (id?: CompetitionRulesId): LeagueKey => leagueKeys.find((key) => competitions[key].id === id) ?? 'BSBL';
export const leagueForClub = (id: string): LeagueKey => leagueKeys.find((key) => competitions[key].teams.some((club) => club.id === id)) ?? 'BSBL';
export type Competition = LeagueKey | 'college';
/** Whose rules a game is played under. An older record names none, so it was the home club's own league. */
export const competitionAt = (home: string, rules?: CompetitionRulesId): Competition => isCollegeRules(rules) ? 'college' : rules ? leagueForRules(rules) : leagueForClub(home);

const iberianStockIds: ReadonlySet<string> = new Set([...iblTeams, ...ib2Teams].map((team) => team.id));

export function fixturesForLeague(key: LeagueKey, season: number, priorTable?: readonly string[], membership?: readonly string[]) {
  if (key === 'NABL') return createNablSchedule(season);
  if (key === 'BSBL') return seasonFixtures;
  const iberian = key === 'IBL' || key === 'IB2';
  if (iberian && membership && (membership.length !== IB2_RULES.clubCount
    || new Set(membership).size !== membership.length || membership.some((id) => !iberianStockIds.has(id)))) return [];
  const ids = iberian && membership ? [...membership] : competitions[key].teams.map((team) => team.id);
  if (key !== 'IBL' && key !== 'IB2' && key !== 'ECL') return nationalSchedule(key, season, ids, priorTable);
  const offset = ((season - 1) % (ids.length - 1));
  const ordered = [ids[0], ...ids.slice(1 + offset), ...ids.slice(1, 1 + offset)];
  const prefix = `${key.toLowerCase()}-s${season}-`;
  const games = createSeasonFixtures(ordered, prefix);
  if (key !== 'IB2') return games;
  // Reference season uses an asymmetric second half. A separate permutation of
  // return legs keeps each pairing home/away without reusing first-half dates.
  const half = ids.length - 1;
  const returnOffset = (5 + offset) % half;
  // Don't start the return legs with the last round's pairings or the opening round.
  const shift = returnOffset === 0 || returnOffset === 7 ? returnOffset + 1 : returnOffset;
  return games.map((g) => {
    if (g.round <= half) return g;
    const round = half + 1 + ((g.round - half - 1) * 7 + shift) % half;
    return { ...g, round, id: g.id.replace(`round-${g.round}-`, `round-${round}-`) };
  }).sort((a,b) => a.round - b.round);
}
