import { currencyChoice, type CurrencyChoice } from './currency';
import { readLocalPreference, writeLocalPreference } from './localSave';

export const brightnessLevels = [85, 90, 95, 100, 105, 110, 115] as const;
export const textSizes = [100, 125, 150, 200] as const;
export const screenTints = ['Neutral', 'Warm', 'Cool'] as const;
export type PresentationPreferences = {
  currency: CurrencyChoice;
  brightness: typeof brightnessLevels[number];
  textSize: typeof textSizes[number];
  tint: typeof screenTints[number];
  highContrast: boolean;
  playIntro: boolean;
};
export const defaultPresentation: PresentationPreferences = {
  currency: 'league',
  brightness: 100, textSize: 100, tint: 'Neutral', highContrast: false, playIntro: true,
};
const preferenceKey = 'hardwood-display-settings-v1';

export function readPresentation(): PresentationPreferences {
  try {
    const stored = JSON.parse(readLocalPreference(preferenceKey) ?? '{}');
    const legacyHideIntro = readLocalPreference('hoop-dynasty-hide-intro') === 'true';
    return {
      currency: currencyChoice(stored.currency),
      brightness: brightnessLevels.includes(stored.brightness) ? stored.brightness : 100,
      textSize: textSizes.includes(stored.textSize) ? stored.textSize : 100,
      tint: screenTints.includes(stored.tint) ? stored.tint : 'Neutral',
      highContrast: stored.highContrast === true,
      playIntro: typeof stored.playIntro === 'boolean' ? stored.playIntro : !legacyHideIntro,
    };
  } catch {
    return { ...defaultPresentation };
  }
}

export function applyPresentation(value: PresentationPreferences) {
  writeLocalPreference(preferenceKey, JSON.stringify(value));
  const root = document.documentElement;
  root.dataset.highContrast = String(value.highContrast);
  root.dataset.textSize = String(value.textSize);
  root.style.setProperty('--hd-type-scale', String(value.textSize / 100));
  const filters: string[] = [];
  if (value.tint !== 'Neutral') filters.push(`url(#hd-tint-${value.tint.toLowerCase()})`);
  if (value.brightness !== 100) filters.push(`brightness(${value.brightness}%)`);
  root.style.setProperty('--hd-screen-filter', filters.join(' ') || 'none');
}
