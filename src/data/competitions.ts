import { BSBL_RULES, ECL_RULES, IBL_RULES, NABL_RULES, type CompetitionRulesId } from '../game/competitionRules';
import { iblTeams, eclTeams } from './europe';
import { createSeasonFixtures, seasonFixtures } from './fixtures';
import { createNablSchedule, nablTeams } from './nabl';
import { teams as britishTeams } from './teams';

export const competitions = {
  BSBL: { id: BSBL_RULES.id, title: 'British Super Basketball League', region: 'Great Britain', teams: britishTeams },
  NABL: { id: NABL_RULES.id, title: 'North American Basketball League', region: 'US & Canada', teams: nablTeams },
  IBL: { id: IBL_RULES.id, title: 'Iberian Basketball League', region: 'Spain & Andorra', teams: iblTeams },
  ECL: { id: ECL_RULES.id, title: 'European Continental League', region: 'Continental Europe', teams: eclTeams },
} as const;
export type LeagueKey = keyof typeof competitions;
export const leagueKeys: LeagueKey[] = ['BSBL', 'NABL', 'IBL', 'ECL'];
export const allStockClubs = leagueKeys.flatMap((key) => competitions[key].teams);
export const leagueForRules = (id?: CompetitionRulesId): LeagueKey => leagueKeys.find((key) => competitions[key].id === id) ?? 'BSBL';
export const leagueForClub = (id: string): LeagueKey => leagueKeys.find((key) => competitions[key].teams.some((club) => club.id === id)) ?? 'BSBL';

export function fixturesForLeague(key: LeagueKey, season: number) {
  if (key === 'NABL') return createNablSchedule(season);
  if (key === 'BSBL') return seasonFixtures;
  const ids = competitions[key].teams.map((team) => team.id);
  const offset = ((season - 1) % (ids.length - 1));
  const ordered = [ids[0], ...ids.slice(1 + offset), ...ids.slice(1, 1 + offset)];
  return createSeasonFixtures(ordered, `${key.toLowerCase()}-s${season}-`);
}
