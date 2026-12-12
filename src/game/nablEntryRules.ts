// NBA/NBPA CBA Article X §1 is the source for this subset. Career IDs and
// application outcomes are fictional. No nationality shortcut is used.
export type EntryPath = 'college-graduate' | 'college-early' | 'international-auto' | 'international-early';
type Entry = {
  ageInDraftYear: number;
  fullProSeasonsSinceSchool?: number;
  yearsPlayingWhileBasedOutsideUS?: number;
  attendedUSCollege?: boolean;
  finishedUSHighSchool?: boolean;
  usCollegeClassGraduated?: boolean;
  hasRemainingCollegeEligibility?: boolean;
  declaredDaysBefore?: number;
  withdrew?: boolean;
  priorSelections?: number;
  previouslyDrafted?: boolean;
};

export function nablDraftEntry(input: Entry): EntryPath | undefined {
  if (!Number.isInteger(input.ageInDraftYear) || input.ageInDraftYear < 19 || input.previouslyDrafted ||
    (input.priorSelections ?? 0) >= 2) return undefined;
  const international = (input.yearsPlayingWhileBasedOutsideUS ?? 0) >= 3
    && input.attendedUSCollege === false && input.finishedUSHighSchool === false;
  if (!international && !(Number.isInteger(input.fullProSeasonsSinceSchool) && (input.fullProSeasonsSinceSchool ?? 0) >= 1)) return undefined;
  if (international && input.ageInDraftYear >= 22) return 'international-auto';
  if (!international && input.attendedUSCollege && input.usCollegeClassGraduated && input.hasRemainingCollegeEligibility === false) return 'college-graduate';
  if (!input.withdrew && Number.isInteger(input.declaredDaysBefore) && (input.declaredDaysBefore ?? 0) >= 60) {
    return international ? 'international-early' : 'college-early';
  }
  return undefined;
}
