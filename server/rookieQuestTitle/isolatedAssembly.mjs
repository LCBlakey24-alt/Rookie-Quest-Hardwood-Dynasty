/** Explicit code-only local review assembly. No environment activation switch,
 * serverless deployment, root route import or central database credential.
 * All dependencies are injected by the isolated test harness. */
import {TITLE_OIDC_STAGE,createNativeRookieOidcClient} from './titleOidcClient.mjs';
import {createTitleAttemptCipher} from './titleAttemptCipher.mjs';
import {createPgTitleAttemptRunner} from './titleIdentityRunners.mjs';
import {createPostgresTitleAttemptStore} from './titleAttemptStore.mjs';
import {createOwnerOnlyHardwoodProof} from './ownerProof.mjs';
import {CENTRAL_BACKCHANNEL,createTitleBackchannel} from './titleBackchannel.mjs';
import {createBackchannelTitleFlow} from './titleFlow.mjs';
import {createHardwoodRookieQuestHandler} from './titleHttp.mjs';
export function createIsolatedHardwoodTitleAssembly({scope,mode,enabled=false,transportConfirmed=false,
 pool,keyring,clientId,clientSecret,sharedKey,publishableKey,internalEmailDigests,
 fixtureFetch,clock=Date.now}={}){
 // A real fetch or hosted route may not be activated by configuration alone.
 if(enabled!==true||scope!=='local-rehearsal-v1'||mode!==TITLE_OIDC_STAGE||transportConfirmed!==true||
    typeof fixtureFetch!=='function')return null;
 try{
  const oidc=createNativeRookieOidcClient({mode,clientId,clientSecret,fetchImpl:fixtureFetch,clock});
  const verifyNativeTitleSession=createOwnerOnlyHardwoodProof({mode,publishableKey,internalEmailDigests,fetchImpl:fixtureFetch,clock});
  const attempts=createPostgresTitleAttemptStore({runner:createPgTitleAttemptRunner(pool),cipher:createTitleAttemptCipher(keyring),clock});
  const backchannel=createTitleBackchannel({mode,target:CENTRAL_BACKCHANNEL,transportConfirmed,sharedKey,fetchImpl:fixtureFetch,clock});
  const flow=createBackchannelTitleFlow({mode,oidc,verifyNativeTitleSession,attempts,backchannel,clock});
  if(!flow)return null;
  return Object.freeze({handler:createHardwoodRookieQuestHandler({enabled:true,mode,flow}),attempts});
 }catch{return null;}
}
