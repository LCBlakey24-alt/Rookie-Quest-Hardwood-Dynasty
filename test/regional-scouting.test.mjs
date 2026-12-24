import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {createEmptyCareerHistory}=await vite.ssrLoadModule('/src/types/careerSave.ts');
const {competitions}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {transferWorld}=await vite.ssrLoadModule('/src/game/transferWorld.ts');
const {scoutingCountries,scoutingAllowance,regionalScoutQuote,launchRegionalScout,settleRegionalScouts,recruitmentKnowledge,missionsFor}=await vite.ssrLoadModule('/src/game/regionalScouting.ts');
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
