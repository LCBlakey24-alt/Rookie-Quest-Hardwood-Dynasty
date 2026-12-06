import type { CSSProperties } from 'react';
import type { Team } from '../types/basketball';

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

const neutral = font('system-ui', 800, '-.02em');
const ink = '#0b1118';
const slate = '#131d28';
const accentSurface = '#273140'; // Upper bound for the dark surfaces that carry coloured text.
const chalk = '#f3f5f7';
const getHex = (colour: string, fallback: string) => /^#[\da-f]{6}$/i.test(colour) ? colour : fallback;

function channels(colour: string) {
  return [1, 3, 5].map((offset) => parseInt(colour.slice(offset, offset + 2), 16));
}
function brightness(colour: string) {
  return channels(colour).reduce((total, channel, index) => {
    const srgb = channel / 255;
    return total + (srgb <= .04045 ? srgb / 12.92 : ((srgb + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][index];
  }, 0);
}
export function contrast(a: string, b: string) {
  const [lighter, darker] = [brightness(a), brightness(b)].sort((a, b) => b - a);
  return (lighter + .05) / (darker + .05);
}
function blend(a: string, b: string, amount: number) {
  const toward = channels(b);
  return '#' + channels(a).map((n, i) => Math.round(n + (toward[i] - n) * amount).toString(16).padStart(2, '0')).join('');
}

export function clubTypeface(teamId: string) {
  return Object.hasOwn(clubHeadlines, teamId) ? clubHeadlines[teamId as keyof typeof clubHeadlines] : neutral;
}

export function clubTheme(team: Team) {
  const display = clubTypeface(team.id);
  const primary = getHex(team.primaryColor, '#f97316');
  const secondary = getHex(team.secondaryColor, slate);
  // Retain the badge colours exactly. Lighten only the interactive accent when necessary.
  let accent = primary;
  for (let step = 1; step <= 20 && contrast(accent, accentSurface) < 4.5; step++) {
    accent = blend(primary, chalk, step / 20);
  }
  return { ...display, primary, secondary, accent, ink, slate };
}

export function clubThemeProperties(team: Team): CSSProperties {
  const theme = clubTheme(team);
  return {
    '--club-ink': theme.ink,
    '--club-slate': theme.slate,
    '--club-primary': theme.primary,
    '--club-secondary': theme.secondary,
    '--club-accent': theme.accent,
    '--club-heading-font': `"${theme.family}", system-ui, sans-serif`,
    '--club-heading-weight': String(theme.weight),
    '--club-heading-tracking': theme.tracking,
    '--club-heading-case': theme.casing,
  } as CSSProperties;
}
