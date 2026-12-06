import { blend, contrast } from './clubTheme';
import type { Player, Team } from '../types/basketball';

export const kitPatterns = {
  breakwater: 'Diagonal sash', crown: 'Chest band', pillars: 'Vertical stripes', flare: 'V chevron',
  rivets: 'Twin rails', herald: 'Split panel', bolt: 'Lightning', outlaw: 'Pinstripes',
  fox: 'Shoulder yoke', tide: 'Wave', dragon: 'Rising diagonal', glacier: 'Central stripe',
} as const;
export type KitPattern = keyof typeof kitPatterns;
export type ClubKit = {
  pattern: KitPattern; away: string; awayPattern?: KitPattern;
  homeText?: string; awayText?: string; homeNumber?: string; awayNumber?: string;
  outline?: string | null;
};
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

function appearanceSeed(player: Pick<Player, 'id' | 'appearance'>) {
  const a = player.appearance;
  return a?.version === 1 && Number.isInteger(a.seed) && a.seed >= 0 && a.seed <= 0xffffffff
    ? a.seed : makeAppearance(player.id).seed;
}

export function portraitRecipe(player: Pick<Player, 'id' | 'appearance'>) {
  const seed = appearanceSeed(player);
  const pick = (slot: string, size: number) => hash(`${seed}:${slot}`) % size;
  const hair = pick('hair style', 10);
  return {
    face: pick('face shape', 5), skin: pick('skin tone', 10), hair,
    hairColor: pick('hair pigment', 7), beard: pick('facial hair', 7),
    eyes: pick('eye shape', 4), iris: pick('eye pigment', 4),
    brow: pick('brow shape', 5), nose: pick('nose shape', 5), mouth: pick('mouth shape', 4),
  };
}

export function portraitTexture(player: Pick<Player, 'id' | 'appearance'>) {
  const seed = appearanceSeed(player);
  const pick = (tag: string, max: number) => hash(`${seed}:portrait-detail-v1:${tag}`) % max;
  return { cheek: pick('cheek', 4), freckles: pick('freckles', 7) === 0, likeness: pick('likeness', 10),
    ear: pick('ear', 4), hairline: pick('hairline', 5), stubble: pick('stubble', 4) === 0 };
}

const stockWords: Record<string, readonly [string, string]> = {
  'bristol-breakers': ['Breakers', 'Bristol'], 'london-lionsgate': ['Lionsgate', 'London'],
  'manchester-titans': ['Titans', 'Manchester'], 'birmingham-blaze': ['Blaze', 'Birmingham'],
  'sheffield-steel': ['Steel', 'Sheffield'], 'newcastle-knights': ['Knights', 'Newcastle'],
  'leeds-lightning': ['Lightning', 'Leeds'], 'nottingham-outlaws': ['Outlaws', 'Nottingham'],
  'leicester-foxes': ['Foxes', 'Leicester'], 'brighton-waves': ['Waves', 'Brighton'],
  'cardiff-dragons': ['Dragons', 'Cardiff'], 'glasgow-giants': ['Giants', 'Glasgow'],
};

const color = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
const bestOn = (body: string, light: string, dark: string) => contrast(body, dark) >= contrast(body, light) ? dark : light;
const visibleOn = (body: string) => bestOn(body, '#ffffff', '#030405');
export type KitTeam = Pick<Team, 'id' | 'name' | 'shortName' | 'primaryColor' | 'secondaryColor' | 'tertiaryColor' | 'kit' | 'brand'>;
const kitText = (value: unknown) => typeof value === 'string'
  ? value.replace(/[^\p{L}\p{N}&' .-]/gu, '').trim().slice(0, 18) : '';
const optionalColour = (value: unknown) => color(value, '');
export function normalizeClubKit(value: ClubKit | undefined, teamId: string, homeColor: string): ClubKit {
  const home = color(homeColor, '#0b1020');
  const fallbackAway = bestOn(home, '#f3f6fc', '#101827');
  return {
    pattern: value && Object.hasOwn(kitPatterns, value.pattern) ? value.pattern : stockPatterns[teamId] ?? 'crown',
    away: color(value?.away, fallbackAway),
    ...(value?.awayPattern && Object.hasOwn(kitPatterns, value.awayPattern) ? { awayPattern: value.awayPattern } : {}),
    ...(kitText(value?.homeText) ? { homeText: kitText(value?.homeText) } : {}),
    ...(kitText(value?.awayText) ? { awayText: kitText(value?.awayText) } : {}),
    ...(optionalColour(value?.homeNumber) ? { homeNumber: optionalColour(value?.homeNumber) } : {}),
    ...(optionalColour(value?.awayNumber) ? { awayNumber: optionalColour(value?.awayNumber) } : {}),
    ...(value?.outline === null ? { outline: null } : optionalColour(value?.outline) ? { outline: optionalColour(value?.outline) } : {}),

  };
}
export function clubStrip(team: KitTeam, side: 'home' | 'away') {
  const kit = normalizeClubKit(team.kit, team.id, team.primaryColor);
  const home = color(team.primaryColor, '#0b1020');
  const body = side === 'home' ? home : kit.away;
  const motif = color(side === 'home' ? team.secondaryColor : home, visibleOn(body));
  const ink = visibleOn(body);
  const trim = color(team.tertiaryColor, color(team.secondaryColor, ink));
  const usedMotif = contrast(motif, body) < 1.7 ? ink : motif;
  const printedMotif = blend(body, usedMotif, .53);
  const requestedNumber = side === 'home' ? kit.homeNumber : kit.awayNumber;
  const numberAdjusted = Boolean(requestedNumber && contrast(requestedNumber, body) < 4.5);
  const number = requestedNumber && !numberAdjusted ? requestedNumber : ink;
  // The default stroke is a fabric-coloured keyline over the team pattern.
  const outline = kit.outline === null ? 'none' : kit.outline && contrast(kit.outline, number) >= 2 ? kit.outline : body;
  const numberUnderlay = outline === 'none' && contrast(number, printedMotif) < 4.5;
  const overrideWord = side === 'home' ? kit.homeText : kit.awayText;
  const words = stockWords[team.id];
  const stock = words && team.name === `${words[1]} ${words[0]}`;
  return {
    pattern: side === 'home' ? kit.pattern : kit.awayPattern ?? kit.pattern, body, motif: usedMotif,
    trim: contrast(trim, body) < 2 ? ink : trim, text: ink,
    wordmark: overrideWord || (stock ? (side === 'home' ? words[0] : words[1]) : team.shortName),
    number, outline, numberAdjusted, numberUnderlay, outlineAdjusted: Boolean(kit.outline && outline !== kit.outline),
  };

}
