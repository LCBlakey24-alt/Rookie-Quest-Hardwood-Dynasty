import type { Player } from '../types/basketball';
import type { LocalSeasonSave } from './localSave';
import { makeAppearance } from './clubVisuals';
import { makeCareerAppearance, type CareerPortraits } from './careerPortraits';

// Colleges and overseas prospects can predate the opening season. Their original
// entry season follows them into later years, even when their source roster is rebuilt.
export function entrantPortrait(id: string, entrySeason: number, cohort?: CareerPortraits, legacyKey?: string): Pick<Player, 'appearance'> {
  if (cohort && Math.max(1, entrySeason) >= cohort.firstSeason) {
    return { appearance: makeCareerAppearance(id, cohort) };
  }
  return legacyKey ? { appearance: makeAppearance(legacyKey) } : {};
}

export function resumePortraitCohort(save: LocalSeasonSave): LocalSeasonSave {
  const { careerHistory, currentSeason, careerPhase, rngSeed } = save;
  const existing = careerHistory.portraitCohort;
  if (existing?.version === 1 && Number.isInteger(existing.seed) && existing.seed >= 0 &&
      existing.seed <= 0xffffffff && Number.isSafeInteger(existing.firstSeason) && existing.firstSeason >= 1) return save;
  // An older offseason save may already have displayed the next class before a
  // contract was signed. Keep that entire class on its established face recipe.
  const visibleSeason = careerPhase === 'Offseason' ? currentSeason + 1 : currentSeason;
  const preparedSeason = Number.isSafeInteger(careerHistory.prospectIntakeSeason) ? careerHistory.prospectIntakeSeason! : 0;
  const firstSeason = Math.max(visibleSeason, preparedSeason) + 1;
  return { ...save, careerHistory: { ...careerHistory, portraitCohort: { version: 1, seed: rngSeed >>> 0, firstSeason } } };
}
