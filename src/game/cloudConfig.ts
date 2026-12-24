import { desktopBridge } from './gameStorage';

export const cloudUrl = import.meta.env.VITE_HARDWOOD_CLOUD_URL;
export const cloudPublishableKey = import.meta.env.VITE_HARDWOOD_CLOUD_PUBLISHABLE_KEY;
const betaEnabled = import.meta.env.VITE_HARDWOOD_CLOUD_BETA === 'true';

// A standalone feature flag keeps the account SDK out of the normal offline game.
export function cloudEnabled() {
  return betaEnabled && typeof cloudUrl === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cloudUrl)
    && typeof cloudPublishableKey === 'string' && cloudPublishableKey.startsWith('sb_publishable_') && !desktopBridge();
}
