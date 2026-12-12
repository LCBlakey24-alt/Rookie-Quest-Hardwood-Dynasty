import { BSBL_RULES, ECL_RULES, IB2_RULES, IBL_RULES, NABL_RULES, type CompetitionRulesId } from '../game/competitionRules';
import { iblTeams, eclTeams } from './europe';
import { ib2Teams } from './iberianSecond';
import { createSeasonFixtures, seasonFixtures } from './fixtures';
import { createNablSchedule, nablTeams } from './nabl';
import { teams as britishTeams } from './teams';

import { nationalKeys, nationalFormats, nationalRulesId, type NationalKey } from './nationalFormats';
import { nationalClubLists } from './nationalClubs';
import { nationalSchedule } from '../game/nationalSchedule';
import type { Team } from '../types/basketball';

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
export const leagueForRules = (id?: CompetitionRulesId): LeagueKey => leagueKeys.find((key) => competitions[key].id === id) ?? 'BSBL';
export const leagueForClub = (id: string): LeagueKey => leagueKeys.find((key) => competitions[key].teams.some((club) => club.id === id)) ?? 'BSBL';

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
