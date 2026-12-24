import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {newSharedLeagueLobby,applySharedLobbyCommand:apply}=await vite.ssrLoadModule('/src/game/sharedLeagueLobby.ts');
const make=()=>newSharedLeagueLobby('test-world','host',['friend'],[{id:'bri',league:'BSBL'},{id:'orl',league:'NABL'},{id:'gla',league:'BSBL'}]);
const change=(s,actor,id,cmd)=>{const r=apply(s,actor,id,s.revision,cmd);assert.equal(r.ok,true);return r.state;};
test('two verified managers can claim clubs in different leagues and start together only when ready',()=>{
 let s=make();s=change(s,'host','1',{kind:'claim',clubId:'bri'});
 assert.equal(apply(s,'friend','2',s.revision,{kind:'claim',clubId:'bri'}).ok,false);
 s=change(s,'friend','2',{kind:'claim',clubId:'orl'});
 s=change(s,'host','3',{kind:'ready',ready:true});
 assert.equal(apply(s,'host','4',s.revision,{kind:'start'}).ok,false);
 s=change(s,'friend','4',{kind:'ready',ready:true});
 assert.equal(apply(s,'friend','5',s.revision,{kind:'start'}).ok,false);
 s=change(s,'host','5',{kind:'start'});assert.equal(s.phase,'started');assert.equal(s.managers.length,2);
 assert.equal(apply(s,'friend','6',s.revision,{kind:'release'}).ok,false);
});
test('concurrent club claim, unauthorized member, stale revision and command replay never produce double assignment',()=>{
 const first=make();const s=change(first,'host','a',{kind:'claim',clubId:'bri'});
 const stale=apply(s,'friend','b',first.revision,{kind:'claim',clubId:'bri'});assert.equal(stale.ok,false);assert.equal(stale.state,s);
 assert.equal(apply(s,'intruder','x',s.revision,{kind:'claim',clubId:'gla'}).ok,false);
 const replay=apply(s,'host','a',0,{kind:'claim',clubId:'bri'});assert.equal(replay.ok,true);assert.equal(replay.duplicate,true);assert.equal(replay.state,s);
 assert.equal(apply(s,'host','a',s.revision,{kind:'claim',clubId:'gla'}).ok,false);
 assert.equal(first.revision,0);assert.equal(first.managers[0].clubId,undefined);
});
test('switching club clears readiness; state survives a serialised reconnect',()=>{
 let s=make();s=change(s,'host','1',{kind:'claim',clubId:'bri'});s=change(s,'host','2',{kind:'ready',ready:true});
 s=JSON.parse(JSON.stringify(s));s=change(s,'host','3',{kind:'claim',clubId:'gla'});assert.equal(s.managers[0].ready,false);
 s=change(s,'friend','1',{kind:'claim',clubId:'bri'});assert.equal(s.managers[1].clubId,'bri');
 assert.equal(apply(s,'host','4',s.revision,{kind:'claim',clubId:'unlisted'}).ok,false);
});
