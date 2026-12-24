import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {createEmptyCareerHistory}=await vite.ssrLoadModule('/src/types/careerSave.ts');
const {competitions}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {transferWorld}=await vite.ssrLoadModule('/src/game/transferWorld.ts');
const {scoutingCountries,scoutingAllowance,regionalScoutQuote,launchRegionalScout,settleRegionalScouts,recruitmentKnowledge,missionsFor}=await vite.ssrLoadModule('/src/game/regionalScouting.ts');
const awaitableContracts=await vite.ssrLoadModule('/src/game/contracts.ts');
const awaitableAgents=await vite.ssrLoadModule('/src/game/transferAgents.ts');
const team=competitions.BSBL.teams[0],history=createEmptyCareerHistory(),world=transferWorld(team,history,1),today=20700;
const args={team,history,world,country:'United States',scoutId:'staff-jalen-reece',weeks:1,season:1,today};
test('country choices follow real game registrations, and extra wages and travel rise with duration',()=>{
 assert.ok(scoutingCountries(world,team.id).includes('United States'));
 const a=regionalScoutQuote(args),b=regionalScoutQuote({...args,weeks:4});assert.equal(a.ok,true);assert.equal(b.ok,true);assert.ok(b.cost.wages>a.cost.wages);assert.ok(b.cost.total>a.cost.total);assert.equal(b.dueDay-today,28);
 assert.equal(regionalScoutQuote({...args,country:'France',weeks:999}).ok,false);
});
test('mission is charged once, blocks concurrent scout, survives reload and completes only when due',()=>{
 const q=regionalScoutQuote({...args,weeks:2}); const next=launchRegionalScout({...args,weeks:2});
 assert.equal(missionsFor(next,team.id).length,1);assert.equal(scoutingAllowance(team,next,1).committed,q.cost.total);
 assert.equal(launchRegionalScout({...args,history:next}),next);
 const restored=JSON.parse(JSON.stringify(next));assert.equal(settleRegionalScouts(restored,team.id,today+13,world),restored);
 const complete=settleRegionalScouts(restored,team.id,today+14,world);const mission=missionsFor(complete,team.id)[0];assert.equal(mission.completedDay,today+14);assert.ok(mission.findings.length>0);assert.ok(mission.findings.every(f=>world.some(e=>e.club.id===f.clubId&&e.club.nation==='United States'&&e.club.roster.some(p=>p.id===f.playerId))));
 assert.equal(settleRegionalScouts(complete,team.id,today+15,world),complete);assert.equal(scoutingAllowance(team,complete,1).committed,q.cost.total);
 const ref=mission.findings[0],club=world.find(e=>e.club.id===ref.clubId).club,player=club.roster.find(p=>p.id===ref.playerId);
 assert.equal(recruitmentKnowledge(player,club,team.id,complete,{season:1,day:0,clubGamesPlayed:2}).level,'scouted');
});
test('unknown younger players expose no rating/role and a star has only bounded estimates',()=>{
 const club=competitions.NABL.teams[0],p=club.roster[0],clock={season:1,day:0,clubGamesPlayed:0};
 const a=recruitmentKnowledge({...p,age:19,overall:45,role:'Depth'},club,team.id,history,clock);
 assert.equal(a.level,'unknown');assert.equal(a.overall,undefined);assert.equal(a.role,undefined);
 const b=recruitmentKnowledge({...p,age:29,overall:95,role:'Starter'},club,team.id,history,clock);
 assert.equal(b.level,'star');assert.ok(b.overall.low<b.overall.high);assert.ok(b.overall.low<=95&&b.overall.high>=95);
});

test('longer world reports cover ages and costs, not just expensive star players',()=>{
 const {scoutId}=args;
 for(const country of scoutingCountries(world,team.id)){
  const missionArgs={...args,country,weeks:4,scoutId};
  const staged=launchRegionalScout(missionArgs);if(staged===history)continue;
  const done=settleRegionalScouts(staged,team.id,today+28,world);
  const findings=missionsFor(done,team.id)[0].findings;
  assert.equal(new Set(findings.map(f=>f.playerId)).size,findings.length);
  assert.ok(findings.length>0);
  assert.equal(findings[0].category,'Low-cost target');
  const available=world.filter(e=>e.club.nation===country&&e.club.id!==team.id).flatMap(({club})=>club.roster.filter(p=>!p.loan&&!p.nextSeasonContract).map(p=>({p,club})));
  const {getPlayerContract}=awaitableContracts;
  const {transferAsk}=awaitableAgents;
  const costs=available.map(({p,club})=>({wage:getPlayerContract(p,club).annualWage,fee:transferAsk(p,club,'permanent'),years:getPlayerContract(p,club).yearsRemaining})).filter(x=>x.wage>0&&x.years>=1);
  assert.equal(findings[0].annualWage+findings[0].estimatedFee,Math.min(...costs.map(x=>x.wage+x.fee)),country);

  assert.ok(findings.every(f=>Number.isFinite(f.annualWage)&&f.annualWage>0&&f.estimatedFee>=0));
  if(findings.length>=6){
   assert.ok(new Set(findings.map(f=>f.age)).size>=3,country);
   assert.ok(new Set(findings.map(f=>f.annualWage)).size>1,country);
   assert.ok(findings.some(f=>f.age<=22),country+' prospect');
   assert.ok(findings.some(f=>f.age>=29),country+' veteran');
   assert.ok(findings.some(f=>f.age>=23&&f.age<=28),country+' prime age');
  }
 }
});

test('regional coverage is saved at observation: four/eight/broad/full attributes and no exact ratings', async()=>{
 const {fullAttributeKeys,regionalAttributeKeys,observeAttributes}=await vite.ssrLoadModule('/src/game/scoutingAttributes.ts');
 const p=team.roster[0];
 for(const [weeks,size] of [[1,4],[2,8],[4,27],[8,45]]){
  const keys=regionalAttributeKeys(p,weeks);
  assert.equal(keys.length,size);
  const bands=observeAttributes(p,keys,8,'test');
  assert.ok(bands.every(b=>b.low>=25&&b.high<=99&&b.low<b.high));
 }
 const launched=launchRegionalScout({...args,weeks:2});
 const done=settleRegionalScouts(launched,team.id,today+14,world);
 const original=missionsFor(done,team.id)[0].findings;
 const restored=JSON.parse(JSON.stringify(done));
 assert.deepEqual(missionsFor(restored,team.id)[0].findings,original);
 assert.ok(original.every(f=>f.attributes.length===8));
 assert.equal(fullAttributeKeys.length,45);
});
