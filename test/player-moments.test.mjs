import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {playerMoments}=await vite.ssrLoadModule('/src/game/playerMoments.ts');
const frames=[
 {kind:'make',side:'home',playerId:'a',assistId:'b',points:2},
 {kind:'miss',side:'home',playerId:'a',handlerId:'b',assistId:'b'},
 {kind:'rebound',side:'away',playerId:'a',offensive:false},
 {kind:'block',side:'home',playerId:'a',secondaryId:'b'},
 {kind:'steal',side:'away',playerId:'a',secondaryId:'b'},
 {kind:'make',side:'away',playerId:'b',handlerId:'a',points:3},
 {kind:'turnover',side:'home',playerId:'a'},
 {kind:'freeThrows',side:'home',playerId:'a',points:0,attempts:2},
 {kind:'substitution',side:'home',playerId:'b',secondaryId:'a'},
 {kind:'foul',side:'away',playerId:'b',secondaryId:'a'},
 {kind:'block',side:'away',playerId:'b',secondaryId:'a'},
 {kind:'rebound',side:'home',playerId:'b',offensive:true},
].map((action,index)=>({action,index:index*3+8}));

test('player film uses position and explicit side/actor, not feed index or name',()=>{
 assert.deepEqual(playerMoments(frames,'home','a'),[
  {position:0,kind:'basket'},{position:1,kind:'miss'},{position:3,kind:'block'},
  {position:6,kind:'turnover'},{position:7,kind:'freeThrows'},{position:10,kind:'miss'}
 ]);
 assert.deepEqual(playerMoments(frames,'away','a'),[{position:2,kind:'rebound'},{position:4,kind:'steal'}]);
});
test('recorded assists require a make; a handler or incoming player is not an invented assist',()=>{
 assert.deepEqual(playerMoments(frames,'home','b'),[{position:0,kind:'assist'},{position:4,kind:'turnover'},{position:11,kind:'rebound'}]);
 assert.deepEqual(playerMoments(frames,'away','b'),[{position:3,kind:'miss'},{position:5,kind:'basket'},{position:10,kind:'block'}]);
 assert.deepEqual(playerMoments([], 'home','a'),[]);
 assert.deepEqual(playerMoments(frames,'home','missing'),[]);
});
