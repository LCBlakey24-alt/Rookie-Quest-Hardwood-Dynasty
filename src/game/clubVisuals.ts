import roadColours from '../data/uniformRoad.json';
import { sponsors, type SponsorId } from '../data/sponsors';
import { blend, clubHeadlines, contrast, type ClubFont } from './clubTheme';
import { clubInsignia } from './clubCrests';
import type { Player, Team } from '../types/basketball';

export const kitPatterns = {
  breakwater: 'Diagonal sash', crown: 'Chest band', pillars: 'Vertical stripes', flare: 'V chevron',
  rivets: 'Twin rails', herald: 'Split panel', bolt: 'Lightning', outlaw: 'Pinstripes',
  fox: 'Shoulder yoke', tide: 'Wave', dragon: 'Rising diagonal', glacier: 'Central stripe',
  plain: 'Tailored solid', fade: 'Dip-dye gradient', terrace: 'Stepped hem', spindle: 'Woven diamond',
} as const;
export type KitPattern = keyof typeof kitPatterns;
export const hasRoundCollar = (pattern: KitPattern) => ['tide', 'outlaw', 'glacier', 'pillars', 'crown'].includes(pattern);
export const kitSides = ['home', 'away', 'alternate'] as const;
export type KitSide = typeof kitSides[number];
export type StripDesign = {
  base?: string; trim?: string; pattern?: KitPattern; wordmark?: string;
  font?: ClubFont; number?: string; outline?: string | null;
};
export type ClubKit = {
  squadNumbers?: Record<string,string>;
  sponsor?: SponsorId | 'none';
  maker?: 'rookie' | 'none';
  strips?: Partial<Record<KitSide, StripDesign>>;
  pattern: KitPattern; away: string; awayPattern?: KitPattern;
  homeText?: string; awayText?: string; homeNumber?: string; awayNumber?: string;
  outline?: string | null;
};
export type PlayerAppearance = { version: 1; seed: number } | {
  // faces marks an identity cast from the third-donor atlases. It widens the
  // donor pool for careers begun after those shipped; appearances without it
  // keep their original recipe maths so every saved face is preserved.
  version: 2; seed: number; detailSeed: number; reserve?: number; faces?: 3; bank?: 1 | 2;
};

const stockPatterns: Record<string, KitPattern> = {
  'bristol-breakers': 'breakwater', 'london-lionsgate': 'crown', 'manchester-titans': 'pillars',
  'birmingham-blaze': 'flare', 'sheffield-steel': 'rivets', 'newcastle-knights': 'herald',
  'leeds-lightning': 'bolt', 'nottingham-outlaws': 'outlaw', 'leicester-foxes': 'fox',
  'brighton-waves': 'tide', 'cardiff-dragons': 'dragon', 'glasgow-giants': 'glacier', 'nabl-orl': 'dragon',
};

export function hash(key: string) {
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
  return (a?.version === 1 || a?.version === 2) && Number.isInteger(a.seed) && a.seed >= 0 && a.seed <= 0xffffffff
    ? a.seed : makeAppearance(player.id).seed;
}

// Authored media-day plates depict these exact identities. Regenerated and legacy
// players still use the same saved appearance seed as the procedural portrait.
const portraitPlates: Record<string, { seed: number; filename: string }> = {
  'bristol-1': { seed: 1311357853, filename: 'kai-mercer.webp' },
  'bristol-2': { seed: 1295331365, filename: 'dante-vale.webp' },
  'bristol-3': { seed: 4024315386, filename: 'mason-reid.webp' },
  'bristol-4': { seed: 2180596135, filename: 'owen-stroud.webp' },
  'bristol-5': { seed: 804645438, filename: 'theo-banks.webp' },
  'bristol-6': { seed: 1385735449, filename: 'archie-voss.webp' },
  'bristol-7': { seed: 2021929386, filename: 'kian-porter.webp' },
  'bristol-8': { seed: 4188095861, filename: 'ellis-ford.webp' },
  'bristol-9': { seed: 3380137934, filename: 'ruben-scott.webp' },
  'bristol-10': { seed: 2828439616, filename: 'jamie-vale.webp' },
  'nabl-orl-p1': { seed: 1100995253, filename: 'amari-avery.webp' },
  'nabl-orl-p2': { seed: 790515390, filename: 'jaden-rhodes.webp' },
  'nabl-orl-p3': { seed: 3405729977, filename: 'omar-dalton.webp' },
  'nabl-orl-p4': { seed: 2647463919, filename: 'damon-ulmer.webp' },
  'nabl-orl-p5': { seed: 2764694882, filename: 'kareem-graves.webp' },
  'nabl-orl-p6': { seed: 2706494042, filename: 'reuben-young.webp' },
  'nabl-orl-p7': { seed: 3285376154, filename: 'emery-jensen.webp' },
  'nabl-orl-p8': { seed: 769796755, filename: 'lorenzo-dacosta.webp' },
  'nabl-orl-p9': { seed: 2746637061, filename: 'tariq-mccrae.webp' },
  'nabl-orl-p10': { seed: 4118237561, filename: 'harlan-parker.webp' },
  'nabl-orl-p11': { seed: 596547528, filename: 'micah-price.webp' },
  'nabl-orl-p12': { seed: 1601033071, filename: 'bennett-baxter.webp' },
};

export function portraitPlate(player: Pick<Player, 'id' | 'appearance'>, compact = false) {
  if (player.appearance?.version === 2) return undefined;
  const plate = portraitPlates[player.id];
  return plate?.seed === appearanceSeed(player) ? `${import.meta.env.BASE_URL}art/portraits/${compact ? 'compact/' : ''}${plate.filename}` : undefined;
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
    ear: pick('ear', 4), hairline: pick('hairline', 5), stubble: pick('stubble', 4) === 0,
    eyeSpacing: pick('eye spacing', 5), noseLength: pick('nose length', 5), lipFullness: pick('lip fullness', 5) };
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
export type KitTeam = Pick<Team, 'logoUrl' | 'miniLogoUrl' | 'id' | 'name' | 'shortName' | 'primaryColor' | 'secondaryColor' | 'tertiaryColor' | 'kit' | 'brand'> & { city?: string; roster?: readonly Pick<Player,'id'|'name'>[] };
const kitText = (value: unknown) => typeof value === 'string'
  ? value.replace(/[^\p{L}\p{N}&' .-]/gu, '').trim().slice(0, 18) : '';
const optionalColour = (value: unknown) => color(value, '');
function cleanStrip(raw: StripDesign): StripDesign {
  const strip: StripDesign = {};
  for (const key of ['base', 'trim', 'number'] as const) {
    if (optionalColour(raw[key])) strip[key] = raw[key];
  }
  if (raw.number === 'auto') strip.number = 'auto';
  if (raw.outline === null || raw.outline === 'auto' || optionalColour(raw.outline)) strip.outline = raw.outline;
  if (raw.pattern && Object.hasOwn(kitPatterns, raw.pattern)) strip.pattern = raw.pattern;
  if (raw.font && Object.hasOwn(clubHeadlines, raw.font)) strip.font = raw.font;
  if (kitText(raw.wordmark)) strip.wordmark = kitText(raw.wordmark);
  return strip;
}
const alternatePatterns: Record<KitPattern, KitPattern> = {
  breakwater: 'tide', crown: 'herald', pillars: 'flare', flare: 'dragon', rivets: 'glacier', herald: 'outlaw',
  bolt: 'rivets', outlaw: 'pillars', fox: 'breakwater', tide: 'fox', dragon: 'bolt', glacier: 'crown', plain: 'spindle', fade: 'terrace', terrace: 'outlaw', spindle: 'plain',
};
const patternChoices = Object.keys(kitPatterns) as KitPattern[];

export function defaultRoadColour(home:string) {
  return bestOn(blend(home, '#000000', .09), '#fafbfe', '#070b12');
}
const roadPalette: Record<string,string[]> = roadColours;
export function normalizeClubKit(value: ClubKit | undefined, teamId: string, homeColor: string): ClubKit {
  const home = color(homeColor, '#0b1020');
  const calibrated = roadPalette[teamId];
  const fallbackAway = calibrated?.[0] === home.toLowerCase() ? calibrated[1] : defaultRoadColour(home);
  const strips: Partial<Record<KitSide, StripDesign>> = {};
  for (const side of kitSides) {
    const raw = value?.strips?.[side];
    if (raw && typeof raw === 'object') strips[side] = cleanStrip(raw);
  }
  const squadNumbers = Object.fromEntries(Object.entries(value?.squadNumbers ?? {})
    .filter(([id, n]) => id.length > 0 && typeof n === 'string' && /^\d{1,2}$/.test(n)));
  const chosenPattern = value?.pattern && Object.hasOwn(kitPatterns, value.pattern) ? value.pattern : undefined;
  const pattern = chosenPattern ?? stockPatterns[teamId] ?? patternChoices[hash(teamId) % patternChoices.length];
  // Only design an alternate for a blank kit. Previously saved club-wide patterns
  // still apply to all three strips unless the GM has set an individual override.
  if (!chosenPattern && !strips.alternate?.pattern) {
    strips.alternate = { ...strips.alternate, pattern: alternatePatterns[pattern] };
  }
  const savedAway = value?.awayPattern && Object.hasOwn(kitPatterns, value.awayPattern);
  if (!chosenPattern && !strips.away?.pattern && !savedAway) {
    const options = patternChoices.filter(p => p !== pattern && p !== alternatePatterns[pattern]);
    strips.away = { ...strips.away, pattern: teamId === 'bristol-breakers' ? 'breakwater' : options[hash(teamId + ':road') % options.length] };
  }
  return {
    ...(Object.keys(strips).length ? { strips } : {}), pattern,
    away: color(value?.away, fallbackAway),
    ...(Object.keys(squadNumbers).length ? {squadNumbers} : {}),
    ...(value?.sponsor === 'none' || sponsors.some(([id]) => id === value?.sponsor) ? { sponsor:value?.sponsor } : {}),
    ...(value?.maker === 'none' || value?.maker === 'rookie' ? {maker:value.maker} : {}),
    ...(value?.awayPattern && Object.hasOwn(kitPatterns, value.awayPattern) ? { awayPattern: value.awayPattern } : {}),
    ...(kitText(value?.homeText) ? { homeText: kitText(value?.homeText) } : {}),
    ...(kitText(value?.awayText) ? { awayText: kitText(value?.awayText) } : {}),
    ...(optionalColour(value?.homeNumber) ? { homeNumber: optionalColour(value?.homeNumber) } : {}),
    ...(optionalColour(value?.awayNumber) ? { awayNumber: optionalColour(value?.awayNumber) } : {}),
    ...(value?.outline === null ? { outline: null } : optionalColour(value?.outline) ? { outline: optionalColour(value?.outline) } : {}),
  };
}
export function clubStrip(team: KitTeam, side: KitSide) {
  const kit = normalizeClubKit(team.kit, team.id, team.primaryColor);
  const custom = kit.strips?.[side];
  const home = color(team.primaryColor, '#0b1020');
  const secondary = color(team.secondaryColor, '#253449');
  const body = custom?.base ?? (side === 'home' ? home : side === 'away' ? kit.away : secondary);
  const ink = visibleOn(body);
  const motif = side === 'home' ? secondary : home;
  const trim = custom?.trim ?? color(team.tertiaryColor, secondary);
  const legacyNumber = side === 'home' ? kit.homeNumber : side === 'away' ? kit.awayNumber : undefined;
  const number = color(custom?.number ?? legacyNumber, ink);
  const requestedOutline = custom?.outline === undefined ? kit.outline : custom.outline;
  const outline = requestedOutline === null ? 'none' : color(requestedOutline, body);
  const previousText = side === 'home' ? kit.homeText : side === 'away' ? kit.awayText : undefined;
  const words = stockWords[team.id];
  const stock = words && team.name === `${words[1]} ${words[0]}`;
  const printedName = team.name.replace(/ College$/, '');
  const city = team.city?.trim();
  const usesCityName = city && printedName.startsWith(city + ' ') &&
    (team.brand || (!words && clubInsignia(team.name)));
  const location = stock ? words[1] : usesCityName ? city : undefined;
  const nickname = stock ? words[0] : usesCityName ? printedName.slice(city.length + 1) : undefined;
  return {
    body, motif, trim, text: ink, number, outline, font: custom?.font ?? team.brand?.font,
    wordmark: custom?.wordmark || previousText || (side === 'away' ? location : nickname) || team.shortName,
    pattern: custom?.pattern ?? (side === 'away' ? kit.awayPattern : undefined) ?? kit.pattern,
    lowContrast: contrast(number, body) < 3 && (outline === 'none' || contrast(outline, body) < 3 || contrast(outline, number) < 3),
  };
}
