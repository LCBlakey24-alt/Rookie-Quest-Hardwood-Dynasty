import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createSharedLeagueRequestAdapter} from '../server/sharedLeagueRequestAdapter.mjs';
const server=await createServer({configFile:false,esbuild:{jsx:"automatic"},appType:'custom',server:{middlewareMode:true,watch:null,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
after(()=>server.close());
const {newSharedWorld,applySharedWorldCommand,projectSharedWorld}=await server.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
const {createSharedLeagueClient,SharedLeagueClientError}=await server.ssrLoadModule('/src/game/sharedLeagueClient.ts');
const {PrivateLeaguePanel}=await server.ssrLoadModule('/src/components/PrivateLeaguePanel.tsx');
const host='11111111-1111-4111-8111-111111111111',friend='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333',id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
test('two independent UI clients redeem, reserve clubs, agree timing, ready and reconnect to the same world',async()=>{
 let record={state:newSharedWorld(id,host,[host],78,'balanced-v1',['BSBL']),invites:[]}, clock=1_800_000_000_000;
 const adapter=createSharedLeagueRequestAdapter({
   verifyIdentity:async token=>({host,friend,outsider}[token]?{accountId:{host,friend,outsider}[token]}:null),
   store:{transact:async(world,cb)=>{const x=cb(world===id?structuredClone(record):undefined);if(x.next)record=structuredClone(x.next);return x.response}},
   applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,now:()=>clock
 });
 const fetchImpl=(url,init)=>adapter(new Request('https://private.test'+url,init));
 const a=createSharedLeagueClient({getToken:async()=> 'host',fetchImpl}),b=createSharedLeagueClient({getToken:async()=> 'friend',fetchImpl}),z=createSharedLeagueClient({getToken:async()=> 'outsider',fetchImpl});
 const act=(c,v,command)=>c.action(id,c.newAction(v.revision,command));
 let av=await a.view(id);await assert.rejects(()=>z.view(id),e=>e instanceof SharedLeagueClientError&&e.status===404);
 const invite=await a.issue(id,av.revision);
 assert.equal((await a.invites(id)).invites[0].inviteId,invite.inviteId);
 assert.equal(JSON.stringify(await a.invites(id)).includes(invite.token),false);
 let bv=await b.redeem(id,invite.token);assert.equal(bv.managers.length,2);
 await assert.rejects(()=>z.redeem(id,invite.token),e=>e.status===404);
 av=await a.view(id);
 av=await act(a,av,{kind:'claim',clubId:av.clubs[0].id});
 bv=await b.view(id);bv=await act(b,bv,{kind:'claim',clubId:bv.clubs[1].id});
 av=await a.view(id);av=await act(a,av,{kind:'timed-days',enabled:true,minutes:10});
 av=await act(a,av,{kind:'ready',ready:true});
 bv=await b.view(id);bv=await act(b,bv,{kind:'ready',ready:true});
 av=await a.view(id);av=await act(a,av,{kind:'start'});assert.equal(av.phase,'match');
 const oldDate=av.calendar.day;assert.equal(av.timedDays.deadlineAt,clock+600000);
 const action=a.newAction(av.revision,{kind:'day-ready',day:oldDate,ready:true});
 av=await a.action(id,action);assert.equal(av.calendar.day,oldDate);
 bv=await b.view(id);bv=await act(b,bv,{kind:'day-ready',day:oldDate,ready:true});
 assert.equal(bv.calendar.day,oldDate+1);
 const recovered=await a.action(id,action);assert.equal(recovered.revision,bv.revision);
 assert.deepEqual(recovered.results,bv.results);
 const markup=renderToStaticMarkup(createElement(PrivateLeaguePanel,{client:a,initialView:recovered}));
 assert.match(markup,/Ready for next day/);assert.match(markup,/Time remaining:/);assert.doesNotMatch(markup,new RegExp(friend));
 assert.notEqual(recovered.own.clubId,bv.own.clubId);
});
test('browser-facing client refuses arbitrary origins, strips identity spoofing and sanitizes errors',async()=>{
 assert.throws(()=>createSharedLeagueClient({getToken:async()=> 'host',basePath:'https://outside.invalid'}),/same-origin/);
 let request;const client=createSharedLeagueClient({getToken:async()=> 'secret-token',fetchImpl:async(url,init)=>{request={url,init};return new Response(JSON.stringify({error:'sensitive secret-token'}),{status:403})}});
 await assert.rejects(()=>client.view(id),e=>e.message==='Action not allowed');
 assert.equal(request.url,'/worlds/'+id);assert.equal(request.init.credentials,'omit');assert.equal(request.init.redirect,'error');assert.equal(request.init.headers['x-account-id'],undefined);
 const action=client.newAction(2,{kind:'ready',ready:true});assert.equal(action.expectedRevision,2);assert.match(action.actionId,/^[a-f0-9-]{36}$/);
 const broken=createSharedLeagueClient({getToken:async()=> 'secret-token',fetchImpl:async()=>{throw Error('secret-token')}});
 await assert.rejects(()=>broken.action(id,action),e=>e.status===0&&!e.message.includes('secret-token'));
});

test('campaign discovery uses the authenticated membership-only list, never account IDs',async()=>{
 const requests=[];const c=createSharedLeagueClient({getToken:async()=> 'host',fetchImpl:async(url,init)=>{
 requests.push({url,init});
 return new Response(JSON.stringify({campaigns:[{worldId:id,phase:'lobby',revision:1,difficulty:'standard',isHost:true,clubId:null}],nextCursor:null}));
 }});
 const page=await c.campaigns();assert.equal(page.campaigns[0].worldId,id);await c.campaigns(id);
 assert.equal(requests[0].url,'/worlds');assert.equal(requests[1].url,'/worlds?after='+id);assert.equal(requests[1].init.headers.Authorization,'Bearer host');
 await assert.rejects(()=>c.campaigns('?evil'),e=>e.status===400);
 const malformed=createSharedLeagueClient({getToken:async()=> 'host',fetchImpl:async()=>new Response(JSON.stringify({campaigns:[{worldId:'bad'}],nextCursor:null}))});
 await assert.rejects(()=>malformed.campaigns(),e=>e.status===502);
});

test('malformed successful mutation response is ambiguous and preserves retry eligibility',async()=>{
 const client=createSharedLeagueClient({getToken:async()=> 'host',fetchImpl:async()=>new Response('not-json',{status:200})});
 const action=client.newAction(1,{kind:'ready',ready:true});
 await assert.rejects(()=>client.action(id,action),error=>error instanceof SharedLeagueClientError&&error.status===502);
});
