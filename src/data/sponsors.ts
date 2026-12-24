import { seededDrawKey } from '../game/competitionRules';

export const sponsors = [
  ['full-timeout', 'Full Timeout'], ['travel-dept', 'Travel Dept.'],
  ['bankshot', 'Bankshot Mutual'], ['third-whistle', 'Third Whistle Audio'],
  ['glass-cleaner', 'Glass Cleaner Hydration'], ['away-fare', 'Away Fare'],
  ['box-and-one', 'Box & One Logistics'], ['overtime', 'Overtime Cable'],
] as const;

export type SponsorId = typeof sponsors[number][0];

export const isSponsor = (id: unknown): id is SponsorId => sponsors.some(([known]) => known === id);

export function sponsorFor(owner: string, selected?: SponsorId) {
  const [slug, name] = sponsors.find(([id]) => id === selected) ?? sponsors[seededDrawKey(owner, 'official-partner') % sponsors.length];
  return { name, artwork: `${import.meta.env.BASE_URL}sponsors/${slug}.svg` };
}

/** Four different partners to show around a court: the owner's official one, the one on its kit, its league's, then others.
 *  A company that has bought a place of its own is left out, so that nobody appears twice. */
export function partnersAt(owner: string, league: string, kit?: SponsorId | 'none', signed: readonly SponsorId[] = []) {
  const first = seededDrawKey(owner, 'official-partner'), bought = signed.map(id => sponsorFor(owner, id).name);
  const all = [sponsorFor(owner), ...(kit && kit !== 'none' ? [sponsorFor(owner, kit)] : []), sponsorFor(league),
    ...sponsors.map((_, i) => sponsorFor(owner, sponsors[(first + i) % sponsors.length][0]))];
  const others = all.filter((partner, i) => all.findIndex(({ name }) => name === partner.name) === i);
  return [...others.filter(({ name }) => !bought.includes(name)), ...others.filter(({ name }) => bought.includes(name))].slice(0, 4);
}
