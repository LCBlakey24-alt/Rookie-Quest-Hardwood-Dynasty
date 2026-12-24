import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { decodeLocalSeasonSave, encodeLocalSeasonSave } from './localSave';
import { packBrowserSave } from './savePacking';
import { readNamedCareer } from './namedSaves';
import { cloudEnabled, cloudUrl, cloudPublishableKey } from './cloudConfig';
let client: SupabaseClient | undefined;

export function cloudClient() {
  if (!cloudEnabled()) throw new Error('Account beta is not enabled on this device.');
  return client ??= createClient(cloudUrl, cloudPublishableKey, { auth: { flowType: 'pkce', storageKey: 'hardwood-cloud-session-v1', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
}

export type Checkpoint = {career_id:string; revision:number; label:string; created_at:string};
export function backupLabel(label:string) { return label.trim().slice(0,60) || 'GM Career'; }
const TABLE = 'hc_career_checkpoints';
const COLUMNS = 'career_id,revision,label,created_at';
const MAX_BYTES = 8*1024*1024;

async function account() {
  const {data,error} = await cloudClient().auth.getUser();
  if (error || !data.user || data.user.is_anonymous || !data.user.email_confirmed_at) throw new Error('Sign in with a verified Hardwood account first.');
  return data.user.id;
}
export async function listCloudCareers():Promise<Checkpoint[]> {
  const id = await account();
  const {data,error} = await cloudClient().from(TABLE).select(COLUMNS).eq('owner_id',id).order('created_at',{ascending:false}).limit(16);
  if(error) throw new Error('Cloud backups could not be read. Your local saves are safe.');
  if(await account()!==id) throw new Error('Account changed. Please reload this panel.');
  return data ?? [];
}
export async function backupNamedCareer(careerId:string) {
  const id = await account();
  const {card,save,selection} = await readNamedCareer(careerId);
  const payload=packBrowserSave(encodeLocalSeasonSave(save));
  if (new TextEncoder().encode(payload).length > MAX_BYTES) throw new Error('This career exceeds the beta backup size limit. Export a local file instead.');
  if(await account()!==id) throw new Error('Account changed. No backup was sent.');
  const {data,error} = await cloudClient().from(TABLE).insert({owner_id:id,career_id:selection.id,revision:selection.revision,label:backupLabel(card.name),payload}).select(COLUMNS).single();
  if(error?.code==='23505') return 'This saved checkpoint is already backed up.';
  if(error?.code==='23514') throw new Error('Cloud backup limit reached. Remove an older cloud copy or export a file.');
  if(error || !data) throw new Error('Cloud upload not confirmed. Your local career is safe.');
  if(await account()!==id) throw new Error('Account changed after upload. Sign in again to verify your backup.');
  return 'Cloud backup saved. Your local career is unchanged.';
}
export async function restoreCloudCareer(checkpoint:Checkpoint) {
  const id=await account();
  const {data,error}=await cloudClient().from(TABLE).select('payload,label').eq('owner_id',id).eq('career_id',checkpoint.career_id).eq('revision',checkpoint.revision).single();
  if(error||!data) throw new Error('Could not download this cloud checkpoint.');
  if(await account()!==id) throw new Error('Account changed. No local save was created.');
  if(typeof data.payload!=='string'||new TextEncoder().encode(data.payload).length>MAX_BYTES) throw new Error('Cloud checkpoint is invalid or too large.');
  const save=decodeLocalSeasonSave(data.payload);
  if(!save) throw new Error('Could not read this career. Local careers are unchanged.');
  return {save,name:backupLabel(data.label.slice(0,48)+' (Cloud copy)')};
}
export async function deleteCloudCheckpoint(checkpoint:Checkpoint) {
  const id=await account();
  const {data,error}=await cloudClient().from(TABLE).delete().eq('owner_id',id).eq('career_id',checkpoint.career_id).eq('revision',checkpoint.revision).select('career_id');
  if(error||data?.length!==1) throw new Error('Cloud removal not confirmed. Local careers are unchanged.');
  if(await account()!==id) throw new Error('Account changed. Reload the cloud list.');
}
