import { nationalHasPlayIn, nationalKeyForRules, nationalKeys, type NationalRulesId } from '../data/nationalFormats';
import type { LeagueEdition } from '../data/leagueEdition';

// Two play-in dates and four seven-game series can occupy 30 batches.
// One final pass must be able to observe the champion without playing another game.
export const MAX_POSTSEASON_PASSES = 2 + 4 * 7 + 1;

/** Fictional BSBL competition rules. The court timing and classification approach are based on FIBA 2026. */
export const BSBL_RULES = {
  id: 'bsbl-fiba-2026-v1',
  regulationQuarters: 4,
  quarterMinutes: 10,
  overtimeMinutes: 5,
  tradeThroughRound: 16,
  playoffQualifiers: 8,
} as const;
export const NABL_RULES = { id: 'nabl-pro-v1', regulationQuarters: 4, quarterMinutes: 12,
  overtimeMinutes: 5, personalFoulLimit: 6, gamesPerClub: 82 } as const;
export const IBL_RULES = { id: 'ibl-fiba-v1', gamesPerClub: 34, qualifiers: 8, clubCount: 18 } as const;
export const IB2_RULES = { id: 'ib2-segunda-v1', gamesPerClub: 34, clubCount: 18, promotionTeams: 2 } as const;
export const ECL_RULES = { id: 'ecl-fiba-v1', gamesPerClub: 38, qualifiers: 10, clubCount: 20 } as const;
export type EuropeRulesId = typeof IBL_RULES.id | typeof ECL_RULES.id;
export const COLLEGE_RULES = { id: 'usa-college-v1', periods: 2, periodMinutes: 20 } as const;
export const isCollegeRules = (id: unknown): id is typeof COLLEGE_RULES.id => id === COLLEGE_RULES.id;
export type CompetitionRulesId = typeof COLLEGE_RULES.id | typeof BSBL_RULES.id | typeof NABL_RULES.id | EuropeRulesId | typeof IB2_RULES.id | NationalRulesId;
export const isEuropeRules = (id: unknown): id is EuropeRulesId => id === IBL_RULES.id || id === ECL_RULES.id;
export const isIB2Rules = (id: unknown): id is typeof IB2_RULES.id => id === IB2_RULES.id;
export const usesIdentifiedFixtures = (id: unknown) => isNABLRules(id) || isEuropeRules(id) || isIB2Rules(id) || nationalKeyForRules(id) !== undefined;
/** Only Britain plays to a weekly rhythm. Every other league's calendar counts prep slots to each game. */
export const calendarModeFor = (id: unknown): 'weekly' | 'fixture' => usesIdentifiedFixtures(id) ? 'fixture' : 'weekly';
export const hasPlayIn = (id: unknown, edition?: LeagueEdition) => {
  const key = nationalKeyForRules(id);
  return isNABLRules(id) || id === ECL_RULES.id || (key !== undefined && nationalHasPlayIn(key, edition));
};
const fixturePrefixes = new Set(['nabl', 'ibl', 'ib2', 'ecl', ...nationalKeys.map((key) => key.toLowerCase())]);
export const isVersionedFixture = (id?: string) => fixturePrefixes.has(id?.split('-')[0] ?? '');
export const isBSBLRules = (value: unknown): value is typeof BSBL_RULES.id => value === BSBL_RULES.id;

export const isNABLRules = (value: unknown): value is typeof NABL_RULES.id => value === NABL_RULES.id;
export const usesCompetitionClock = (value: unknown): value is CompetitionRulesId => isBSBLRules(value) || usesIdentifiedFixtures(value) || isCollegeRules(value);
export const quarterLength = (value: unknown) => isCollegeRules(value) ? COLLEGE_RULES.periodMinutes : isNABLRules(value) ? NABL_RULES.quarterMinutes : BSBL_RULES.quarterMinutes;
export const regulationPeriods = (value: unknown) => isCollegeRules(value) ? COLLEGE_RULES.periods : BSBL_RULES.regulationQuarters;

export function seededDrawKey(seed: string | number, label: string) {
  let hash = 2166136261;
  for (const ch of `${seed}:${label}`) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  hash ^= hash >>> 16;
  return hash >>> 0;
}


/** Fixture keys persist across save/reload, distinct from display labels. */
export const isPlayInGame = ({ fixtureId }: { fixtureId?: string }) =>
  /^(?:nabl-post-[01]|ecl-post)-(78|910|8)-1$/.test(fixtureId ?? '') ||
  (/^[a-z]+-post-pi-(upper|lower|final)-1$/.test(fixtureId ?? '') && isVersionedFixture(fixtureId));

export const isNablPlayIn = isPlayInGame; // Kept for existing callers; both Play-In formats now share the check.
