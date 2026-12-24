import { worldClubIdentity } from '../data/worldClubArt';
import type { CSSProperties } from 'react';
import type { Team } from '../types/basketball';
import { seededDrawKey } from './competitionRules';

const font = (family: string, weight: number, tracking: string, casing = 'none') => ({ family, weight, tracking, casing });

export const clubHeadlines = {
  'bristol-breakers': font('Barlow Condensed', 800, '.025em', 'uppercase'),
  'london-lionsgate': font('Cinzel', 700, '.025em'),
  'manchester-titans': font('Teko', 600, '.035em', 'uppercase'),
  'birmingham-blaze': font('Oswald', 700, '.02em', 'uppercase'),
  'sheffield-steel': font('Roboto Slab', 800, '-.02em'),
  'newcastle-knights': font('Rajdhani', 700, '.015em'),
  'leeds-lightning': font('Chakra Petch', 700, '.025em', 'uppercase'),
  'nottingham-outlaws': font('Black Ops One', 400, '.01em'),
  'leicester-foxes': font('Saira Condensed', 700, '.025em'),
  'brighton-waves': font('Righteous', 400, '-.02em'),
  'cardiff-dragons': font('Anton', 400, '.04em', 'uppercase'),
  'glasgow-giants': font('Archivo Black', 400, '-.035em'),
} as const satisfies Record<string, ReturnType<typeof font>>;

export type ClubFont = keyof typeof clubHeadlines;
export type ClubBrand = { base: string; font?: ClubFont };
export const clubFontChoices = Object.entries(clubHeadlines).map(([value, {family}]) => ({ value: value as ClubFont, family }));
type ClubColours = Pick<Team, 'id' | 'primaryColor' | 'secondaryColor' | 'tertiaryColor' | 'brand'>;

const neutral = font('system-ui', 800, '-.02em');
const ink = '#10161e';
const slate = '#151c25';
const accentSurface = '#26313e'; // Neutral controls can carry club-coloured text.
const chalk = '#f3f5f7';
const getHex = (colour: unknown, fallback: string) => typeof colour === 'string' && /^#[\da-f]{6}$/i.test(colour) ? colour : fallback;

function channels(colour: string) {
  return [1, 3, 5].map((offset) => parseInt(colour.slice(offset, offset + 2), 16));
}
export function brightness(colour: string) {
  return channels(colour).reduce((total, channel, index) => {
    const srgb = channel / 255;
    return total + (srgb <= .04045 ? srgb / 12.92 : ((srgb + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][index];
  }, 0);
}
export function contrast(a: string, b: string) {
  const [lighter, darker] = [brightness(a), brightness(b)].sort((a, b) => b - a);
  return (lighter + .05) / (darker + .05);
}
export function blend(a: string, b: string, amount: number) {
  const toward = channels(b);
  return '#' + channels(a).map((n, i) => Math.round(n + (toward[i] - n) * amount).toString(16).padStart(2, '0')).join('');
}

type Palette = Pick<Team, 'primaryColor' | 'secondaryColor'>;

export function normalizeClubBrand(brand?: ClubBrand, palette?: Palette): ClubBrand {
  const selected = brand?.font;
  const defaultBase = palette
    // A trace of the club's colours. More than this turns orange and red clubs brown.
    ? blend(blend('#0a0e14', getHex(palette.primaryColor, ink), .012), getHex(palette.secondaryColor, slate), .02)
    : ink;
  return { base: getHex(brand?.base, defaultBase), ...(selected && Object.hasOwn(clubHeadlines, selected) ? { font: selected } : {}) };
}
export function clubTypeface(teamId: string, brand?: ClubBrand) {
  const explicit = brand?.font;
  if (explicit && Object.hasOwn(clubHeadlines, explicit)) return clubHeadlines[explicit];
  if (Object.hasOwn(clubHeadlines, teamId)) return clubHeadlines[teamId as ClubFont];
  const identity = worldClubIdentity(teamId);
  if (identity) return font(`${identity[0]} Display`, identity[5], identity[6], 'uppercase');
  // Generated league slots have stable, hyphenated IDs. Unknown placeholders keep neutral type.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)+$/i.test(teamId)) return neutral;
  const index = seededDrawKey(teamId, 'club-display-font') % clubFontChoices.length;
  return clubHeadlines[clubFontChoices[index].value];
}

export function clubTheme(team: ClubColours) {
  const display = clubTypeface(team.id, team.brand);
  // Preserve the explicit club colours separately from their interface versions.
  const primary = getHex(team.primaryColor, '#f97316');
  const secondary = getHex(team.secondaryColor, slate);
  const trim = getHex(team.tertiaryColor, '#f3f5f7');
  const rawBase = normalizeClubBrand(team.brand, team).base;
  let canvas = rawBase;
  for (let step = 1; step <= 20 && contrast(chalk, canvas) < 12; step++) {
    canvas = blend(rawBase, '#080a10', step / 20);
  }
  const surface = blend(ink, canvas, .45);
  const panel = slate;
  // Darken the team inks on the masthead so pale interface text still reads across the gradient.
  const heroPrimary = blend(surface, primary, .22);
  const heroSecondary = blend(surface, secondary, .24);
  const supportingSurface = blend(panel, secondary, .17);
  const trimRule = blend(surface, trim, .72);
  let accent = primary;
  const backgrounds = [canvas, accentSurface, heroPrimary, heroSecondary, surface, panel, supportingSurface];
  const activeNav = (accentColour: string) => blend(surface, accentColour, .09);
  for (let step = 1; step <= 20 && [...backgrounds, activeNav(accent)].some((bg) => contrast(accent, bg) < 4.5); step++) {
    accent = blend(primary, chalk, step / 20);
  }
  return {
    ...display, primary, secondary, trim, accent, ink: surface, slate: panel, canvas, rawBase,
    heroPrimary, heroSecondary, supportingSurface, trimRule, baseAdjusted: Boolean(team.brand && rawBase !== canvas), accentAdjusted: accent !== primary,
  };
}

export function clubTypefaceProperties(display: ReturnType<typeof clubTypeface>): CSSProperties {
  return {
    '--club-heading-font': `"${display.family}", system-ui, sans-serif`,
    '--club-heading-weight': String(display.weight),
    '--club-heading-tracking': display.tracking,
    '--club-heading-case': display.casing,
    '--club-wordmark-slant': ['Barlow Condensed', 'Chakra Petch', 'Teko'].includes(display.family) ? '-6deg' : '0deg',
  } as CSSProperties;
}

export function clubThemeProperties(team: ClubColours): CSSProperties {
  const theme = clubTheme(team);
  return {
    '--club-ink': theme.ink,
    '--club-canvas': theme.canvas,
    '--club-hero-primary': theme.heroPrimary,
    '--club-hero-secondary': theme.heroSecondary,
    '--club-slate': theme.slate,
    '--club-support-surface': theme.supportingSurface,
    '--club-trim-rule': theme.trimRule,
    '--club-primary': theme.primary,
    '--club-secondary': theme.secondary,
    '--club-trim': theme.trim,
    '--club-accent': theme.accent,
    ...clubTypefaceProperties(theme),
  } as CSSProperties;
}
