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
export type CompetitionRulesId = typeof BSBL_RULES.id | typeof NABL_RULES.id;
export const isBSBLRules = (value: unknown): value is typeof BSBL_RULES.id => value === BSBL_RULES.id;

export const isNABLRules = (value: unknown): value is typeof NABL_RULES.id => value === NABL_RULES.id;
export const usesCompetitionClock = (value: unknown): value is CompetitionRulesId => isBSBLRules(value) || isNABLRules(value);
export const quarterLength = (value: unknown) => isNABLRules(value) ? NABL_RULES.quarterMinutes : BSBL_RULES.quarterMinutes;

export function seededDrawKey(seed: string | number, label: string) {
  let hash = 2166136261;
  for (const ch of `${seed}:${label}`) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  hash ^= hash >>> 16;
  return hash >>> 0;
}


/** Fixture keys persist across save/reload, distinct from display labels. */
export const isNablPlayIn = ({ fixtureId }: { fixtureId?: string }) =>
  /^nabl-post-[01]-(78|910|8)-1$/.test(fixtureId ?? '');
