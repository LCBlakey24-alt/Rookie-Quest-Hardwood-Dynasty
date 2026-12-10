import { seededDrawKey } from '../game/competitionRules';

const sponsors = [
  ['full-timeout', 'Full Timeout'], ['travel-dept', 'Travel Dept.'],
  ['bankshot', 'Bankshot Mutual'], ['third-whistle', 'Third Whistle Audio'],
  ['glass-cleaner', 'Glass Cleaner Hydration'], ['away-fare', 'Away Fare'],
  ['box-and-one', 'Box & One Logistics'], ['overtime', 'Overtime Cable'],
] as const;

export function sponsorFor(owner: string) {
  const [slug, name] = sponsors[seededDrawKey(owner, 'official-partner') % sponsors.length];
  return { name, artwork: `${import.meta.env.BASE_URL}sponsors/${slug}.svg` };
}
