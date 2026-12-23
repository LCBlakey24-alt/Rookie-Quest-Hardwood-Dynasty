import { seededDrawKey } from '../game/competitionRules';

export const sponsors = [
  ['full-timeout', 'Full Timeout'], ['travel-dept', 'Travel Dept.'],
  ['bankshot', 'Bankshot Mutual'], ['third-whistle', 'Third Whistle Audio'],
  ['glass-cleaner', 'Glass Cleaner Hydration'], ['away-fare', 'Away Fare'],
  ['box-and-one', 'Box & One Logistics'], ['overtime', 'Overtime Cable'],
] as const;

export type SponsorId = typeof sponsors[number][0];

export function sponsorFor(owner: string, selected?: SponsorId) {
  const [slug, name] = sponsors.find(([id]) => id === selected) ?? sponsors[seededDrawKey(owner, 'official-partner') % sponsors.length];
  return { name, artwork: `${import.meta.env.BASE_URL}sponsors/${slug}.svg` };
}

/** Four different partners to show around a court: the owner's official one, the one on its kit, its league's, then others. */
export function partnersAt(owner: string, league: string, kit?: SponsorId | 'none') {
  const first = seededDrawKey(owner, 'official-partner');
  const all = [sponsorFor(owner), ...(kit && kit !== 'none' ? [sponsorFor(owner, kit)] : []), sponsorFor(league),
    ...sponsors.map((_, i) => sponsorFor(owner, sponsors[(first + i) % sponsors.length][0]))];
  return all.filter((partner, i) => all.findIndex(({ name }) => name === partner.name) === i).slice(0, 4);
}
