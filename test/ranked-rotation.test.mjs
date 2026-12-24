import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {competitions,leagueKeys}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {rankedMinutes,swapLineup,moveBench,setReserve}=await vite.ssrLoadModule('/src/game/rankedRotation.ts');
const {createDefaultRotation,regulationRotationMinutes,getSortedRotationPlayers}=await vite.ssrLoadModule('/src/game/rotation.ts');
test('every club across every league conserves regulation minutes and rank order',()=>{
  let tested=0;
  for(const key of leagueKeys)for(const team of competitions[key].teams){
    const plan=rankedMinutes(team,createDefaultRotation(team));
    assert.equal(plan.filter(e=>e.isStarter).length,5,team.id);
    assert.equal(plan.reduce((s,e)=>s+e.minutes,0),regulationRotationMinutes(team)*5,team.id);
    const active=plan.filter(e=>!e.isStarter&&e.minutes>0).sort((a,b)=>a.benchOrder-b.benchOrder);
    assert.ok(active.every((e,i)=>i===0||e.minutes<=active[i-1].minutes),team.id);
    if(active.length>=2){
      const moved=moveBench(team,plan,active[1].playerId,-1);
      assert.equal(moved.find(e=>e.playerId===active[1].playerId).benchOrder,1);
      const reserve=setReserve(team,moved,active[1].playerId,true);
      assert.equal(reserve.find(e=>e.playerId===active[1].playerId).minutes,0);
      assert.equal(reserve.reduce((s,e)=>s+e.minutes,0),regulationRotationMinutes(team)*5);
    }
    const starter=plan.find(e=>e.isStarter), bench=plan.find(e=>!e.isStarter);
    if(bench){const swapped=swapLineup(team,plan,starter.playerId,bench.playerId);assert.equal(swapped.find(e=>e.playerId===bench.playerId).isStarter,true);assert.equal(swapped.find(e=>e.playerId===starter.playerId).isStarter,false)}
    tested++;
  }
  assert.equal(tested,290);
});
