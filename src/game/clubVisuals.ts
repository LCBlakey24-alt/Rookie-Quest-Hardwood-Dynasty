import type { Player, Team } from '../types/basketball';

export const kitPatterns = {
  breakwater: 'Diagonal sash', crown: 'Chest band', pillars: 'Vertical stripes', flare: 'V chevron',
  rivets: 'Twin rails', herald: 'Split panel', bolt: 'Lightning', outlaw: 'Pinstripes',
  fox: 'Shoulder yoke', tide: 'Wave', dragon: 'Rising diagonal', glacier: 'Central stripe',
} as const;
export type KitPattern = keyof typeof kitPatterns;
export type ClubKit = { pattern: KitPattern; away: string };
export type PlayerAppearance = { version: 1; seed: number };

const stockPatterns: Record<string, KitPattern> = {
  'bristol-breakers': 'breakwater', 'london-lionsgate': 'crown', 'manchester-titans': 'pillars',
  'birmingham-blaze': 'flare', 'sheffield-steel': 'rivets', 'newcastle-knights': 'herald',
  'leeds-lightning': 'bolt', 'nottingham-outlaws': 'outlaw', 'leicester-foxes': 'fox',
  'brighton-waves': 'tide', 'cardiff-dragons': 'dragon', 'glasgow-giants': 'glacier',
};

function hash(key: string) {
  let hashValue = 2166136261;
  for (const ch of key) hashValue = Math.imul(hashValue ^ ch.charCodeAt(0), 16777619);
  hashValue ^= hashValue >>> 16;
  hashValue = Math.imul(hashValue, 0x85ebca6b);
  hashValue ^= hashValue >>> 13;
  hashValue = Math.imul(hashValue, 0xc2b2ae35);
  return (hashValue ^ (hashValue >>> 16)) >>> 0;
}

export const makeAppearance = (key: string): PlayerAppearance => ({ version: 1, seed: hash(`portrait-v1:${key}`) });

export function portraitRecipe(player: Pick<Player, 'id' | 'appearance'>) {
  const a = player.appearance;
  const seed = a?.version === 1 && Number.isInteger(a.seed) && a.seed >= 0 && a.seed <= 0xffffffff
    ? a.seed : makeAppearance(player.id).seed;
  const pick = (slot: string, size: number) => hash(`${seed}:${slot}`) % size;
  const hair = pick('hair style', 10);
  return {
    face: pick('face shape', 5), skin: pick('skin tone', 10), hair,
    hairColor: pick('hair pigment', 7), beard: pick('facial hair', 7),
    eyes: pick('eye shape', 4), iris: pick('eye pigment', 4),
    brow: pick('brow shape', 5), nose: pick('nose shape', 5), mouth: pick('mouth shape', 4),
  };
}

const color = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
const luminosity = (hex: string) => {
  const levels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return levels.map((c) => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
    .reduce((sum, n, i) => sum + n * [.2126, .7152, .0722][i], 0);
};
const ratio = (a: string, b: string) => (Math.max(luminosity(a), luminosity(b)) + .05) / (Math.min(luminosity(a), luminosity(b)) + .05);
const visibleOn = (body: string) => ratio(body, '#0b1020') >= ratio(body, '#ffffff') ? '#0b1020' : '#ffffff';
export type KitTeam = Pick<Team, 'id' | 'name' | 'shortName' | 'primaryColor' | 'secondaryColor' | 'tertiaryColor' | 'kit'>;
export function normalizeClubKit(value: ClubKit | undefined, teamId: string, homeColor: string): ClubKit {
  const home = color(homeColor, '#0b1020');
  const fallbackAway = luminosity(home) > .45 ? '#172132' : '#f2f4f7';
  return {
    pattern: value && Object.hasOwn(kitPatterns, value.pattern) ? value.pattern : stockPatterns[teamId] ?? 'crown',
    away: color(value?.away, fallbackAway),
  };
}
export function clubStrip(team: KitTeam, side: 'home' | 'away') {
  const kit = normalizeClubKit(team.kit, team.id, team.primaryColor);
  const home = color(team.primaryColor, '#0b1020');
  const body = side === 'home' ? home : kit.away;
  const motif = color(side === 'home' ? team.secondaryColor : home, visibleOn(body));
  return {
    pattern: kit.pattern, body, motif: ratio(motif, body) < 1.5 ? visibleOn(body) : motif,
    trim: color(team.tertiaryColor, visibleOn(body)),
    text: visibleOn(body),
  };
}
