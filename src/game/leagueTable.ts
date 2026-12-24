import type { LeagueKey } from '../data/competitions';
import { getNablClub, nablConferences } from '../data/nabl';
import { nationalDivision } from '../data/nationalClubs';
import { formatForNationalKey, nationalCut, nationalKeys, type NationalKey } from '../data/nationalFormats';
import type { LeagueEdition } from '../data/leagueEdition';
import type { Standing } from '../types/basketball';
import { BSBL_RULES, ECL_RULES, IBL_RULES } from './competitionRules';
import { nationalPlayoffField } from './nationalPostseason';

/** Where a row of the league table stands under its competition's rules. */
export type TableZone = 'Playoffs' | 'Play-In' | 'Outside' | 'Relegation' | 'Promotion' | 'Promotion playoffs';

/** One table on the League page: the whole league, or one conference or division of it. */
export type TableGroup = { name?: string; rows: Standing[] };

const isNational = (league: LeagueKey): league is NationalKey => (nationalKeys as readonly string[]).includes(league);

/** The tables a league shows: NABL by conference (as already ranked), JPL by division, everyone else as one table. */
export function leagueTableGroups(league: LeagueKey, standings: Standing[], conferences?: Record<string, Standing[]> | null): TableGroup[] {
  if (league === 'NABL' && conferences) return nablConferences.map((side) => ({ name: `${side} Conference`, rows: conferences[side] ?? [] }));
  if (league === 'JPL') return (['East', 'West'] as const).map((side) => ({
    name: `${side} Division`, rows: standings.filter((row) => nationalDivision(row.teamId) === side),
  }));
  return [{ rows: standings }];
}

/** The zone of the row at `index` in its table. `standings` is the whole league, used where seeding crosses divisions. */
export function tableZone(league: LeagueKey, group: Standing[], index: number, standings: Standing[], edition?: LeagueEdition): TableZone {
  if (league === 'NABL') return index < 6 ? 'Playoffs' : index < 10 ? 'Play-In' : 'Outside';
  if (league === 'BSBL') return index < BSBL_RULES.playoffQualifiers ? 'Playoffs' : 'Outside';
  if (league === 'IBL') return index >= IBL_RULES.clubCount - 2 ? 'Relegation' : index < IBL_RULES.qualifiers ? 'Playoffs' : 'Outside';
  if (league === 'IB2') return index === 0 ? 'Promotion' : index < 9 ? 'Promotion playoffs' : 'Outside';
  if (league === 'ECL') return index < 6 ? 'Playoffs' : index < ECL_RULES.qualifiers ? 'Play-In' : 'Outside';
  if (!isNational(league)) return 'Outside';
  const entry = formatForNationalKey(league, edition).entry;
  const seed = nationalPlayoffField(league, standings).slice(0, nationalCut(league, edition)).findIndex((row) => row.teamId === group[index]?.teamId);
  if (seed < 0) return 'Outside';
  return (entry === 'oceania' && seed >= 2) || (entry === 'six-plus-four' && seed >= 6) ? 'Play-In' : 'Playoffs';
}

/** The line under a club's name: its NABL division, its country otherwise. */
export function tableSubtitle(league: LeagueKey, row: Standing) {
  return league === 'NABL' ? `${getNablClub(row.teamId)?.division ?? row.nation} Division` : row.nation;
}
