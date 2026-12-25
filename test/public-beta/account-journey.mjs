import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedLeagueRequestAdapter} from '../../server/sharedLeagueRequestAdapter.mjs';
import {makeUntimedTrialEngine} from '../../private-trial/hostCore.mjs';

/** Same engine and adapter, local memory store explicitly not a native DB claim.
 * Native Auth test uses this exact journey with two real email-verified accounts. */
export async function campaignJourney({engine,verify,identities,tokens,clientFor,logoutAndReconnect}){
 const [host,friend]=identities,[hostToken,friendToken]=tokens,world=randomUUID(),other=randomUUID(),stranger=randomUUID();
 const safe=makeUntimedTrialEngine(engine,'safe');
 const rows=new Map([[world,{state:engine.newSharedWorld(world,host,[],11,'balanced-v1',['BSBL']),invites:[]}],[other,{state:engine.newSharedWorld(other,stranger,[],11,'balanced-v1',['BSBL']),invites:[]}]]);
 const store={async transact(id,cb){const r=cb(structuredClone(rows.get(id)));if(r.next)rows.set(id,structuredClone(r.next));return r.response;}};
 const deps={verifyIdentity:verify,store,applyCommand:safe.applyCommand,projectWorld:safe.projectWorld,now:()=>100000};
 let handle=createSharedLeagueRequestAdapter(deps);
 const request=(token,path,body,headers={})=>handle(new Request('https://public-beta.invalid'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 const path='/worlds/'+world;
 assert.equal((await request('forged',path)).status,401);
 assert.equal((await request(hostToken,path,undefined,{'X-Account-Id':friend})).status,400);
 assert.equal((await request(friendToken,path)).status,404);
 assert.equal((await request(hostToken,'/worlds/'+other)).status,404);
 const a=clientFor(hostToken,request),b=clientFor(friendToken,request);
 let view=await a.view(world);const invite=await a.issue(world,view.revision);
 assert.equal((await request(friendToken,'/worlds/'+other+'/redeem',{token:invite.token})).status,404);
 view=await b.redeem(world,invite.token);
 assert.equal(view.managers.length,2);assert.ok(!JSON.stringify(view).includes(invite.token));
 const [home,away]=view.clubs;
 async function action(client,command){const latest=await client.view(world);return client.action(world,{actionId:randomUUID(),expectedRevision:latest.revision,command})}
 await action(a,{kind:'claim',clubId:home.id});await action(b,{kind:'claim',clubId:away.id});
 await action(a,{kind:'ready',ready:true});await action(b,{kind:'ready',ready:true});
 view=await action(a,{kind:'start'});const day=view.calendar.day;
 view=await action(a,{kind:'day-ready',day,ready:true});assert.equal(view.calendar.day,day);
 view=await action(b,{kind:'day-ready',day,ready:true});assert.equal(view.calendar.day,day+1);
 const before=JSON.stringify(view);
 handle=createSharedLeagueRequestAdapter(deps);
 const fresh=await logoutAndReconnect();const reconnected=clientFor(fresh,request);
 assert.equal(JSON.stringify(await reconnected.view(world)),before);
 assert.equal((await request(fresh,'/worlds/'+other)).status,404);
 console.log('Verified/admitted account journey: invitation, independent claims, joint Ready day, reconnect, forged/cross-campaign denial.');
}
