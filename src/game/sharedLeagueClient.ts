import type { FixtureCommand } from './sharedHeadToHead';
import type { projectSharedWorld } from './sharedLeagueWorld';
import type { RotationPlan } from '../types/basketball';
import type { TacticalSettings } from './tactics';
export type LeagueView=NonNullable<ReturnType<typeof projectSharedWorld>>;
export type BasicTactics=Pick<TacticalSettings,'pace'|'offensiveFocus'|'defensiveStyle'|'reboundingFocus'|'usageFocus'>;
export type LeagueCommand=
 |{kind:'fixture-live';enabled:boolean}|FixtureCommand
 |{kind:'claim';clubId:string}|{kind:'release'}|{kind:'ready';ready:boolean}|{kind:'start'}
 |{kind:'difficulty';difficulty:'rookie'|'standard'|'veteran'}
 |{kind:'timed-days';enabled:false}|{kind:'timed-days';enabled:true;minutes:number}
 |{kind:'rotation';rotation:RotationPlan}|{kind:'day-ready';day:number;ready:boolean}|{kind:'match-ready';ready:boolean}|{kind:'tactics';tactics:BasicTactics};
export type LeagueAction={actionId:string;expectedRevision:number;command:LeagueCommand};
export type InviteState={inviteId:string;expiresAt:number;status:'pending'|'expired'|'redeemed'};
export type CampaignSummary={worldId:string;phase:LeagueView['phase'];revision:number;difficulty:LeagueView['difficulty'];isHost:boolean;clubId:string|null};
export type CampaignPage={campaigns:CampaignSummary[];nextCursor:string|null};
export type IssuedInvite={token:string;inviteId:string;expiresAt:number;revision:number};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function viewOf(value:unknown,worldId:string):LeagueView|undefined{
 if(!plain(value)||value.worldId!==worldId||!Number.isSafeInteger(value.revision)||!['lobby','match','complete'].includes(String(value.phase))||
    !Array.isArray(value.managers)||!Array.isArray(value.clubs)||!Array.isArray(value.fixtures)||!Array.isArray(value.results))return;
 return value as unknown as LeagueView;
}
export class SharedLeagueClientError extends Error {constructor(public status:number,message:string,public view?:LeagueView){super(message);this.name='SharedLeagueClientError';}}
/** In-memory transport. Bearer retrieval belongs to the separately audited account
 * boundary; no token is written to local storage, a URL or the UI's error messages. */
export function createSharedLeagueClient({getToken,fetchImpl=fetch,basePath=''}:{getToken:()=>Promise<string|null>;fetchImpl?:typeof fetch;basePath?:string}){
 if(!/^(?:\/[a-z0-9_-]+)*$/i.test(basePath))throw new Error('Private league API must be same-origin');
 async function request(worldId:string,op:string,body?:unknown,after?:string){
  if(worldId&&!uuid.test(worldId))throw new SharedLeagueClientError(400,'Enter a valid league ID');
  if(after!==undefined&&!uuid.test(after))throw new SharedLeagueClientError(400,'Invalid campaign cursor');
  const path=worldId?'/worlds/'+worldId+(op?'/'+op:''):'/worlds'+(after?'?after='+encodeURIComponent(after):'');
  let token:string|null;try{token=await getToken();}catch{throw new SharedLeagueClientError(401,'Sign in required');}
  if(!token||/\s/.test(token)||token.length>8192)throw new SharedLeagueClientError(401,'Sign in required');
  let res:Response;
  try{res=await fetchImpl(`${basePath}${path}`,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),credentials:'omit',cache:'no-store',redirect:'error'});}
  catch{throw new SharedLeagueClientError(0,'Connection lost; refresh or retry the same action');}
  let value:unknown;try{value=await res.json();}catch{throw new SharedLeagueClientError(res.ok?502:res.status,'Invalid league response');}
  if(!res.ok){const view=plain(value)?viewOf(value.view,worldId):undefined;
   const status=res.status;
   // Never render arbitrary server trace text, credentials or attacker-provided content.
   throw new SharedLeagueClientError(status,status===409?'League changed. Review the latest state before another decision.':status===401?'Sign in required':status===403?'Action not allowed':status===404?'World or invitation unavailable':'League request failed',view);
  }
  return value;
 }
 const requireView=(v:unknown,id:string)=>{const view=viewOf(v,id);if(!view)throw new SharedLeagueClientError(502,'Invalid league view');return view};
 return {
  async campaigns(after?:string):Promise<CampaignPage>{
   const v=await request('','',undefined,after);
   if(!plain(v)||!Array.isArray(v.campaigns)||v.campaigns.length>25||
    !(v.nextCursor===null||typeof v.nextCursor==='string'&&uuid.test(v.nextCursor))||
    v.campaigns.some(c=>!plain(c)||typeof c.worldId!=='string'||!uuid.test(c.worldId)||!['lobby','match','complete'].includes(String(c.phase))||!['rookie','standard','veteran'].includes(String(c.difficulty))||!Number.isSafeInteger(c.revision)||Number(c.revision)<0||typeof c.isHost!=='boolean'||!(c.clubId===null||typeof c.clubId==='string')))
    throw new SharedLeagueClientError(502,'Invalid campaign list');
   return v as unknown as CampaignPage;
  },
  async view(id:string){return requireView(await request(id,''),id)},
  async redeem(id:string,token:string){return requireView(await request(id,'redeem',{token}),id)},
  newAction(expectedRevision:number,command:LeagueCommand):LeagueAction{return {actionId:crypto.randomUUID(),expectedRevision,command:structuredClone(command)}},
  async action(id:string,action:LeagueAction){const value=await request(id,'action',action);if(!plain(value))throw new SharedLeagueClientError(502,'Invalid league response');return requireView(value.view,id)},
  async invites(id:string){const v=await request(id,'invites');if(!plain(v)||!Array.isArray(v.invites)||!Number.isSafeInteger(v.revision))throw new SharedLeagueClientError(502,'Invalid invitation list');return {revision:v.revision as number,invites:v.invites as InviteState[]}},
  async issue(id:string,expectedRevision:number){const v=await request(id,'invite',{expectedRevision,expiresInSeconds:3600});if(!plain(v)||typeof v.token!=='string'||typeof v.inviteId!=='string'||!Number.isSafeInteger(v.revision)||typeof v.expiresAt!=='number')throw new SharedLeagueClientError(502,'Invalid invitation response');return v as unknown as IssuedInvite},
  async revoke(id:string,expectedRevision:number,inviteId:string){await request(id,'revoke-invite',{expectedRevision,inviteId})}
 };
}
export type SharedLeagueClient=ReturnType<typeof createSharedLeagueClient>;

