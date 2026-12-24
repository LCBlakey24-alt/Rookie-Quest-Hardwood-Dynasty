import { seededDrawKey } from './competitionRules';
import type { Player } from '../types/basketball';
import type { LocalSeasonSave } from './localSave';
import { makeAppearance } from './clubVisuals';
import { worldAppearance, worldHeadshotCount, makeCareerAppearance, type CareerPortraits } from './careerPortraits';

// Colleges and overseas prospects can predate the opening season. Their original
// entry season follows them into later years, even when their source roster is rebuilt.
export function entrantPortrait(id: string, entrySeason: number, cohort?: CareerPortraits, legacyKey?: string): Pick<Player, 'appearance'> {
  if (cohort && Math.max(1, entrySeason) >= cohort.firstSeason) {
    const appearance = makeCareerAppearance(id, cohort);
    if (appearance.reserve === undefined && cohort.worldBankFrom !== undefined && Math.max(1,entrySeason) >= cohort.worldBankFrom) {
      return { appearance: worldAppearance(appearance.seed % worldHeadshotCount, seededDrawKey('world anatomy/' + cohort.seed, id)) };
    }
    return { appearance };
  }
  return legacyKey ? { appearance: makeAppearance(legacyKey) } : {};
}

export function resumePortraitCohort(save: LocalSeasonSave): LocalSeasonSave {
  const { careerHistory, currentSeason, careerPhase, rngSeed } = save;
  const existing = careerHistory.portraitCohort;
  const valid = existing?.version === 1 && Number.isInteger(existing.seed) && existing.seed >= 0 &&
      existing.seed <= 0xffffffff && Number.isSafeInteger(existing.firstSeason) && existing.firstSeason >= 1;
  if (valid && existing.worldBankFrom !== undefined && existing.namesFrom !== undefined) return save;
  // An older offseason save may already have displayed the next class before a
  // contract was signed. Keep that entire class on its established face recipe.
  const visibleSeason = careerPhase === 'Offseason' ? currentSeason + 1 : currentSeason;
  const preparedSeason = Number.isSafeInteger(careerHistory.prospectIntakeSeason) ? careerHistory.prospectIntakeSeason! : 0;
  const firstSeason = Math.max(visibleSeason, preparedSeason) + 1;
  // Each marker is set once and then kept: everyone the career has already shown keeps their face and name.
  const cohort = valid ? existing : { version: 1 as const, seed: rngSeed >>> 0, firstSeason };
  return { ...save, careerHistory: { ...careerHistory, portraitCohort: { ...cohort,
    worldBankFrom: cohort.worldBankFrom ?? firstSeason, namesFrom: cohort.namesFrom ?? firstSeason } } };
}
