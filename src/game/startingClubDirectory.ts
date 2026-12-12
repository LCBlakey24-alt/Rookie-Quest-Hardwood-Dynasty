import { competitions, leagueKeys } from '../data/competitions';
import { readLocalPreference, writeLocalPreference } from './localSave';

const preference = 'hardwood-starting-club-shortlist-v1';
const fold = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

export const startingClubDirectory = leagueKeys.flatMap(league => {
  const competition = competitions[league];
  return competition.teams.map(team => ({
    league, team,
    searchText: fold([team.name, team.shortName, team.city, team.nation, team.playStyle,
      league, competition.title, competition.region].join(' ')),
  }));
});

export function findStartingClubs(query: string) {
  const words = fold(query.trim()).split(/\s+/);
  return startingClubDirectory.filter(entry => words.every(word => entry.searchText.includes(word)));
}

export function readClubShortlist(): string[] {
  try {
    const saved: unknown = JSON.parse(readLocalPreference(preference) ?? '[]');
    if (!Array.isArray(saved)) return [];
    const known = new Set(startingClubDirectory.map(({ team }) => team.id));
    return [...new Set(saved.filter((id): id is string => typeof id === 'string' && known.has(id)))];
  } catch { return []; }
}

export function saveClubShortlist(ids: string[]) {
  writeLocalPreference(preference, JSON.stringify(ids));
}
