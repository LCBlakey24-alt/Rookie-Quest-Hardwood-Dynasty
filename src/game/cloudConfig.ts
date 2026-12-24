import { desktopBridge } from './gameStorage';

export const cloudUrl = import.meta.env.VITE_HARDWOOD_CLOUD_URL;
export const cloudPublishableKey = import.meta.env.VITE_HARDWOOD_CLOUD_PUBLISHABLE_KEY;
const betaEnabled = import.meta.env.VITE_HARDWOOD_CLOUD_BETA === 'true';

// A standalone feature flag keeps the account SDK out of the normal offline game.
export function cloudEnabled() {
  return betaEnabled && typeof cloudUrl === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cloudUrl)
    && typeof cloudPublishableKey === 'string' && cloudPublishableKey.startsWith('sb_publishable_') && !desktopBridge();
}

/** Provider toggles only after separate backend/email OAuth configuration and smoke tests. */
export function cloudGoogleEnabled() {
  return cloudEnabled() && import.meta.env.VITE_HARDWOOD_CLOUD_GOOGLE === 'true';
}
export function cloudRecoveryEnabled() {
  return cloudEnabled() && import.meta.env.VITE_HARDWOOD_CLOUD_RECOVERY === 'true';
}
export type CloudReturn = 'signin' | 'recovery';
/** No caller- or query-supplied next URL. Supabase must allow these exact root URLs. */
export function cloudReturnUrl(mode: CloudReturn) {
  return new URL('/?account='+mode, window.location.origin).href;
}
export function cloudReturnMode(): CloudReturn | undefined {
  if(!cloudEnabled())return undefined;
  const url=new URL(window.location.href);
  if(url.pathname!=='/')return undefined;
  const mode=url.searchParams.get('account');
  return mode==='signin'||mode==='recovery'?mode:undefined;
}
export function clearCloudReturn() {
  if(!cloudReturnMode())return;
  const url=new URL(window.location.href);
  for(const key of ['account','code','sb_flow_id','error','error_code','error_description'])url.searchParams.delete(key);
  url.hash='';
  window.history.replaceState(window.history.state,'',url.pathname+url.search);
}
