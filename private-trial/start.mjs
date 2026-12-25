/** Explicit operator entry, not a public app route. */
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseTrialConfig,makeUntimedTrialEngine,createPrivateTrialHost,createDisabledTrialHost,trialPort,apiBasePath} from './hostCore.mjs';
import {createPrivateLeagueService} from '../server/sharedLeaguePrivateService.mjs';
const here=dirname(fileURLToPath(import.meta.url));
let service,server;
async function stop(){
 if(server){server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve()));server=undefined;}
 if(service){await service.stop();service=undefined;}
}
try{
 const config=parseTrialConfig(process.env);
 let port;
 if(!config.enabled){
  // A free service may be provisioned before any credentials or testers. This
  // listener exposes only process liveness; all other paths are inert 404s.
  port=trialPort(process.env.PORT??'10000');
  server=createDisabledTrialHost();
 }else{
  port=config.port;
  const {default:pg}=await import('pg');
  const engine=await import(pathToFileURL(resolve(here,'.build/engine/sharedLeagueWorld.js')).href);
  const untimed=makeUntimedTrialEngine(engine,config.writeMode);
  service=createPrivateLeagueService({enabled:true,basePath:apiBasePath,serviceOrigin:config.origin,Pool:pg.Pool,database:config.database,auth:config.auth,...untimed,
   onMetrics:counts=>console.info('Private trial metrics',JSON.stringify(counts))});
  server=createPrivateTrialHost({origin:config.origin,publicConfig:config.publicConfig,uiDir:resolve(here,'.build/ui'),service});
  // No call to startScheduler. The free trial cannot run timed days.
 }
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'0.0.0.0',ok)});
 console.info(config.enabled?'Invitation-only untimed private trial process listening':'Private trial disabled; inert health-only process listening');
 process.once('SIGTERM',()=>void stop());process.once('SIGINT',()=>void stop());
}catch{console.error('Private trial disabled or configuration unavailable');try{await stop()}catch{/* never print credentials */}process.exitCode=1;}
