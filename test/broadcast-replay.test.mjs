import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {broadcastMoment}=await vite.ssrLoadModule('/src/game/broadcastReplay.ts');
const { COLLEGE_RULES }=await vite.ssrLoadModule('/src/game/competitionRules.ts');
const f=(index,action,extra={})=>({index,home:['a'],away:['b'],homeScore:28,awayScore:12,period:0,action:{side:'home',playerId:'a',...action},...extra});
test('routine threes, substitutions, free throws, misses and layups do not interrupt',()=>{
  const frames=[f(0,{kind:'make',points:3}),f(1,{kind:'substitution'}),f(2,{kind:'freeThrows',points:2,attempts:2}),f(3,{kind:'miss'}),f(4,{kind:'make',points:2,finish:'contactLayup'})];
  assert.equal(broadcastMoment(frames,0,5,1,null),null);
});
test('only the newly revealed range; priorities and minute cooldown',()=>{
  const frames=[f(0,{kind:'block'}),f(1,{kind:'steal'}),f(2,{kind:'make',points:2,finish:'drivingDunk'}),f(3,{kind:'block'}),f(4,{kind:'make',points:3},{period:3,homeScore:28,awayScore:27})];
  const before=structuredClone(frames);
  assert.equal(broadcastMoment(frames,1,3,5,null).index,2);
  assert.equal(broadcastMoment(frames,1,4,5,null).index,3);
  assert.equal(broadcastMoment(frames,1,5,5,null).label,'Late go-ahead basket');
  assert.equal(broadcastMoment(frames,1,5,5,2),null);
  assert.equal(broadcastMoment(frames,1,5,6,2).index,4);
  assert.deepEqual(frames,before);
});
test('late tied scoring is competition-aware and authentic on either side',()=>{
  const late=f(2,{kind:'make',side:'away',points:2},{period:1,homeScore:20,awayScore:20});
  assert.equal(broadcastMoment([late],0,3,20,null,COLLEGE_RULES.id).label,'Late equaliser');
  assert.equal(broadcastMoment([late],0,3,20,null),null);
  assert.equal(broadcastMoment([late],0,2,20,null,COLLEGE_RULES.id),null);
});
