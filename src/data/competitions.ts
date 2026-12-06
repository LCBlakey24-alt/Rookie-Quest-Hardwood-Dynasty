import { BSBL_RULES, ECL_RULES, IBL_RULES, NABL_RULES, type CompetitionRulesId } from '../game/competitionRules';
import { iblTeams, eclTeams } from './europe';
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
  ECL: { id: ECL_RULES.id, title: 'European Continental League', region: 'Continental Europe', zone: 'Europe', teams: eclTeams },
} as const;
export type LeagueKey = keyof typeof baseCompetitions | NationalKey;
type LeagueDescriptor = { id: CompetitionRulesId; title: string; region: string; zone: string; teams: Team[] };
const nationalCompetitions = Object.fromEntries(nationalKeys.map<[NationalKey, LeagueDescriptor]>((key) => [key, {
  ...nationalFormats[key], id: nationalRulesId(key), teams: nationalClubLists[key],
}])) as Record<NationalKey, LeagueDescriptor>;
export const competitions: Record<LeagueKey, LeagueDescriptor> = { ...baseCompetitions, ...nationalCompetitions };
export const leagueKeys: LeagueKey[] = ['BSBL', 'NABL', 'IBL', 'ECL', ...nationalKeys];
export const leagueGroups = ['Europe','Americas','Asia','Oceania'].map((zone) => ({
  zone, keys: leagueKeys.filter((key) => competitions[key].zone === zone),
}));
export const allStockClubs = leagueKeys.flatMap((key) => competitions[key].teams);
export const leagueForRules = (id?: CompetitionRulesId): LeagueKey => leagueKeys.find((key) => competitions[key].id === id) ?? 'BSBL';
export const leagueForClub = (id: string): LeagueKey => leagueKeys.find((key) => competitions[key].teams.some((club) => club.id === id)) ?? 'BSBL';

export function fixturesForLeague(key: LeagueKey, season: number, priorTable?: readonly string[]) {
  if (key === 'NABL') return createNablSchedule(season);
  if (key === 'BSBL') return seasonFixtures;
  const ids = competitions[key].teams.map((team) => team.id);
  if (key !== 'IBL' && key !== 'ECL') return nationalSchedule(key, season, ids, priorTable);
  const offset = ((season - 1) % (ids.length - 1));
  const ordered = [ids[0], ...ids.slice(1 + offset), ...ids.slice(1, 1 + offset)];
  return createSeasonFixtures(ordered, `${key.toLowerCase()}-s${season}-`);
}
