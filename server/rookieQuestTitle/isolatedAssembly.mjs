/** Explicit code-only local review assembly. No environment activation switch,
 * serverless deployment, root route import or central database credential.
 * All dependencies are injected by the isolated test harness. */
import {TITLE_OIDC_STAGE,createNativeRookieOidcClient} from './titleOidcClient.mjs';
import {createTitleAttemptCipher} from './titleAttemptCipher.mjs';
import {createPgTitleAttemptRunner,createPgTitleAdmissionRunner,createPgTitleAppSessionRunner,createPgTitleCampaignRunner} from './titleIdentityRunners.mjs';
import {createTitleAdmissionVerifier,createOwnCampaignProjection} from './titleAdmission.mjs';
import {createTitleSessionCipher,createPgTitleAppSessionStore} from './titleSessionStore.mjs';
import {createTitleAppSessionService} from './titleSessionService.mjs';
import {createPostgresTitleAttemptStore} from './titleAttemptStore.mjs';
import {createOwnerOnlyHardwoodProof} from './ownerProof.mjs';
import {CENTRAL_BACKCHANNEL,createTitleBackchannel} from './titleBackchannel.mjs';
import {createBackchannelTitleFlow} from './titleFlow.mjs';
import {createHardwoodRookieQuestHandler} from './titleHttp.mjs';
export function createIsolatedHardwoodTitleAssembly({scope,mode,enabled=false,transportConfirmed=false,
 pool,keyring,clientId,clientSecret,sharedKey,publishableKey,internalEmailDigests,
 fixtureFetch,sessionRehearsal,clock=Date.now}={}){
 // A real fetch or hosted route may not be activated by configuration alone.
 if(enabled!==true||scope!=='local-rehearsal-v1'||mode!==TITLE_OIDC_STAGE||transportConfirmed!==true||
    typeof fixtureFetch!=='function')return null;
 try{
  const oidc=createNativeRookieOidcClient({mode,clientId,clientSecret,fetchImpl:fixtureFetch,clock});
  const verifyNativeTitleSession=createOwnerOnlyHardwoodProof({mode,publishableKey,internalEmailDigests,fetchImpl:fixtureFetch,clock});
  const attempts=createPostgresTitleAttemptStore({runner:createPgTitleAttemptRunner(pool),cipher:createTitleAttemptCipher(keyring),clock});
  const backchannel=createTitleBackchannel({mode,target:CENTRAL_BACKCHANNEL,transportConfirmed,sharedKey,fetchImpl:fixtureFetch,clock});
  let appSessions;
  if(sessionRehearsal!==undefined){
   const sr=sessionRehearsal;
   // Only the synthetic authority supplied by the isolated test may be used
   // here. No purported hosted evidence can activate this assembly by env.
   if(!sr||sr.scope!=='synthetic-title-authority-v1'||sr.authorityConfirmed!==true)return null;
   const verifyAdmission=createTitleAdmissionVerifier({runner:createPgTitleAdmissionRunner(sr.admissionPool),authorityConfirmed:true,clock});
   const store=createPgTitleAppSessionStore({runner:createPgTitleAppSessionRunner(sr.sessionPool),cipher:createTitleSessionCipher(sr.keyring),clock});
   const readOwnCampaigns=createOwnCampaignProjection({runner:createPgTitleCampaignRunner(sr.campaignPool)});
   appSessions=createTitleAppSessionService({mode,authorityConfirmed:true,verifyAdmission,store,backchannel,readOwnCampaigns,clock});
   if(!appSessions)return null;
  }
  const flow=createBackchannelTitleFlow({mode,oidc,verifyNativeTitleSession,attempts,backchannel,appSessions,clock});
  if(!flow)return null;
  return Object.freeze({handler:createHardwoodRookieQuestHandler({enabled:true,mode,flow,appSessions}),attempts});
 }catch{return null;}
}
