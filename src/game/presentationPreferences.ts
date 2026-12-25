import { currencyChoice, type CurrencyChoice } from './currency';
import { readKeys, standardKeys, type KeyBindings } from './keyBindings';
import { readLocalPreference, writeLocalPreference } from './localSave';

export const brightnessLevels = [85, 90, 95, 100, 105, 110, 115] as const;
export const textSizes = [100, 125, 150, 200] as const;
export const screenTints = ['Neutral', 'Warm', 'Cool'] as const;
export type SoundPreferences = {
  on: boolean;
  /** Percentages, as shown on the sliders. */
  master: number; music: number; effects: number; crowd: number;
  muteInBackground: boolean;
  matchMusic?: boolean;
};
export const defaultSound: SoundPreferences = { on: true, master: 80, music: 45, effects: 70, crowd: 65, muteInBackground: true, matchMusic: true };
export type PresentationPreferences = {
  currency: CurrencyChoice;
  brightness: typeof brightnessLevels[number];
  textSize: typeof textSizes[number];
  tint: typeof screenTints[number];
  highContrast: boolean;
  playIntro: boolean;
  practiceBackground?: 'Auto' | '3D' | 'Static';
  sound: SoundPreferences;
  keys: KeyBindings;
};
export const defaultPresentation: PresentationPreferences = {
  currency: 'league',
  brightness: 100, textSize: 100, tint: 'Neutral', highContrast: false, playIntro: true, practiceBackground: 'Auto', sound: defaultSound, keys: standardKeys,
};
const preferenceKey = 'hardwood-display-settings-v1';

function readSound(stored: unknown): SoundPreferences {
  const saved = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<keyof SoundPreferences, unknown>>;
  const volume = (name: 'master' | 'music' | 'effects' | 'crowd') => {
    const value = saved[name];
    return typeof value === 'number' && value >= 0 && value <= 100 ? Math.round(value) : defaultSound[name];
  };
  return {
    on: saved.on !== false, muteInBackground: saved.muteInBackground !== false, matchMusic: saved.matchMusic !== false,
    master: volume('master'), music: volume('music'), effects: volume('effects'), crowd: volume('crowd'),
  };
}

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
      practiceBackground: stored.practiceBackground === 'Static' || stored.practiceBackground === '3D' ? stored.practiceBackground : 'Auto',
      sound: readSound(stored.sound),
      keys: readKeys(stored.keys),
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
