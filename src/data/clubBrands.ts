import type { CSSProperties } from 'react';
import type { Team } from '../types/basketball';

type ClubBrand = { font: string; weight: number; accent: string; style: string };

/** Fonts are bundled locally with their open-source licenses. */
export const clubBrands: Record<string, ClubBrand> = {
  'bristol-breakers': { font: 'Barlow Condensed', weight: 700, accent: '#FFD5A8', style: 'Dockside speed' },
  'london-lionsgate': { font: 'Cinzel', weight: 700, accent: '#E9D5FF', style: 'Royal heritage' },
  'manchester-titans': { font: 'Russo One', weight: 400, accent: '#DCE7F2', style: 'Industrial power' },
  'birmingham-blaze': { font: 'Teko', weight: 700, accent: '#FFB86B', style: 'Full-throttle fire' },
  'sheffield-steel': { font: 'Oswald', weight: 700, accent: '#E5E7EB', style: 'Forged in steel' },
  'newcastle-knights': { font: 'Roboto Slab', weight: 700, accent: '#CBD5E1', style: 'Northern tradition' },
  'leeds-lightning': { font: 'Rajdhani', weight: 700, accent: '#E0F2FE', style: 'Electric pace' },
  'nottingham-outlaws': { font: 'Bitter', weight: 700, accent: '#FBBF24', style: 'Forest rebellion' },
  'leicester-foxes': { font: 'Chakra Petch', weight: 700, accent: '#F59E0B', style: 'Precision and craft' },
  'brighton-waves': { font: 'Sora', weight: 700, accent: '#FB7185', style: 'Coastal modernism' },
  'cardiff-dragons': { font: 'Bebas Neue', weight: 400, accent: '#FFE4D2', style: 'Welsh fire' },
  'glasgow-giants': { font: 'Black Ops One', weight: 400, accent: '#DCFCE7', style: 'Monumental strength' },
};

export function clubBrand(teamId: string): ClubBrand {
  return clubBrands[teamId] ?? clubBrands['bristol-breakers'];
}

function rgb(hex: string): number[] {
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
}
function safeColor(value: string | undefined, fallback: string): string {
  return value && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
}
function mix(first: string, second: string, share: number): string {
  const a = rgb(first), b = rgb(second);
  return '#' + a.map((value, index) => Math.round(value * share + b[index] * (1 - share)).toString(16).padStart(2, '0')).join('');
}
export function luminance(hex: string): number {
  const linear = rgb(hex).map(channel => { const s = channel / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; });
  return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
}
export function contrast(first: string, second: string): number {
  const a = luminance(first), b = luminance(second);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

function legibleAccent(color: string, surfaces: string[]): string {
  for (let amount = 0; amount <= 10; amount++) {
    const candidate = mix(color, '#ffffff', 1 - amount / 10);
    if (surfaces.every(surface => contrast(candidate, surface) >= 4.5)) return candidate;
  }
  return '#ffffff';
}

/** Derive every surface from the actual saved palette, including custom clubs. */
export function clubThemeStyle(team: Pick<Team, 'id' | 'primaryColor' | 'secondaryColor' | 'tertiaryColor'>): CSSProperties {
  const brand = clubBrand(team.id);
  const primary = safeColor(team.primaryColor, '#F97316');
  const secondary = safeColor(team.secondaryColor, '#0B1020');
  const accent = safeColor(team.tertiaryColor, brand.accent);
  const ink = contrast(primary, '#ffffff') >= contrast(primary, '#000000') ? '#ffffff' : '#000000';
  const foundation = mix(primary, secondary, .35);
  const panel = mix(foundation, '#121c29', .28);
  const raised = mix(foundation, '#152031', .38);
  const selected = mix(primary, '#101723', .28);
  const surfaces = [panel, raised, selected];
  const highlight = legibleAccent(mix(primary, '#ffffff', .45), surfaces);
  return {
    '--club-font': `'HD ${brand.font}', sans-serif`,
    '--club-font-weight': brand.weight,
    '--team-primary': primary, '--team-secondary': secondary, '--team-tertiary': accent,
    '--club-primary': primary, '--club-secondary': secondary,
    '--club-accent': legibleAccent(accent, surfaces),
    '--club-action-ink': ink,
    '--club-highlight': highlight,
    '--club-raised': raised,
    '--club-selected': selected,
    '--hd-bg': mix(foundation, '#080d14', .24),
    '--hd-panel': panel,
    '--hd-line': mix(primary, '#344154', .3),
    '--hd-action': primary,
    '--hd-gold': highlight,
  } as CSSProperties;
}
