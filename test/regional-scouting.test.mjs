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
test('public familiarity is independent of hidden ability and wages alone',()=>{
 const club={...competitions.NABL.teams[0],reputation:65},p=club.roster[0],clock={season:1,day:0,clubGamesPlayed:0};
 const obscure={...p,age:19,overall:99,role:'Depth',contract:{annualWage:1000,status:'Secure',yearsRemaining:2}};
 const a=recruitmentKnowledge(obscure,club,team.id,history,clock);
 assert.equal(a.level,'registered');assert.ok(a.overall.low<a.overall.high);assert.equal(a.role,'Depth');assert.deepEqual(a.publicAttributes,[]);
 const expensive={...p,age:29,overall:45,role:'Depth',contract:{annualWage:10000000,status:'Secure',yearsRemaining:2}};
 assert.equal(recruitmentKnowledge(expensive,club,team.id,history,clock).level,'registered');
 const publicLine={playerId:p.id,teamId:club.id,clubName:club.name,season:1,phase:'league',games:10,minutes:220,points:30,rebounds:40,assists:10};
 const b=recruitmentKnowledge(expensive,club,team.id,history,clock,[publicLine],'NABL');
 assert.equal(b.level,'star');assert.ok(b.overall.low<b.overall.high);assert.ok(b.overall.low<=45&&b.overall.high>=45);
 assert.ok(b.publicAttributes.length>0);assert.ok(b.publicAttributes.every(band=>!band.key.includes(':')&&band.high-band.low>=9&&band.source.startsWith('public ')));assert.ok(b.publicAttributes.some(x=>x.key==='pass'));assert.ok(!b.publicAttributes.some(x=>x.key==='corner'),'no recorded 3P sample');
 assert.equal(recruitmentKnowledge({...obscure,overall:25},club,team.id,history,clock,[publicLine],'NABL').level,b.level);
 assert.equal(recruitmentKnowledge(expensive,club,team.id,history,{...clock,season:3},[publicLine],'NABL').level,'star');
 assert.equal(recruitmentKnowledge(expensive,club,team.id,history,{...clock,season:4},[publicLine],'NABL').level,'registered');
 const british={...competitions.BSBL.teams[1],reputation:60};
 const britishPlayer={...british.roster[0],contract:{annualWage:220000,status:'Secure',yearsRemaining:1}};
 const short={...publicLine,playerId:britishPlayer.id,teamId:british.id,games:4,minutes:80};
 assert.equal(recruitmentKnowledge(britishPlayer,british,team.id,history,clock,[short],'BSBL').level,'known');
 assert.equal(recruitmentKnowledge(britishPlayer,british,team.id,history,clock,[],'BSBL').level,'registered');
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
 for(const [weeks,size] of [[1,4],[2,8],[4,30],[8,48]]){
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
 assert.equal(fullAttributeKeys.length,48);
 assert.equal(fullAttributeKeys.filter(k=>k.startsWith('tendency:')).length,3);
});

test('targeted regional assignment snapshots filters, preserves cost and capacity and reports only matching actual registrations',()=>{
 const brief={minAge:22,maxAge:30,primary:'SG',archetype:'Sharpshooter',maxAnnualWage:50_000_000,minHeight:180,maxHeight:220,minWeight:60,maxWeight:120,minWingspan:180,maxWingspan:250};
 const quote=regionalScoutQuote({...args,brief});assert.equal(quote.ok,true);assert.deepEqual(quote.cost,regionalScoutQuote(args).cost);
 const started=launchRegionalScout({...args,brief});
 assert.notEqual(started,history);assert.deepEqual(missionsFor(started,team.id)[0].brief,brief);
 brief.minAge=60;assert.equal(missionsFor(started,team.id)[0].brief.minAge,22);
 assert.equal(missionsFor(started,team.id)[0].findings,undefined);
 const restored=JSON.parse(JSON.stringify(started));assert.equal(settleRegionalScouts(restored,team.id,today+6,world),restored);
 const settled=settleRegionalScouts(restored,team.id,today+7,world);
 const report=missionsFor(settled,team.id)[0];assert.ok(report.findings.length>0);
 for(const f of report.findings){
  assert.ok(f.age>=22&&f.age<=30);assert.equal(f.position,'SG');assert.equal(f.role,'Sharpshooter');
  assert.ok(f.annualWage<=50_000_000);assert.ok(f.briefEvidence.notes.some(n=>n.includes('Height:')));assert.ok(f.briefEvidence.notes.some(n=>n.includes('Wingspan:')));
  assert.equal(f.attributes.length,4);assert.equal(f.physical,undefined);
 }
 assert.deepEqual(missionsFor(JSON.parse(JSON.stringify(settled)),team.id),missionsFor(settled,team.id));
 assert.equal(settleRegionalScouts(settled,team.id,today+8,world),settled);
});

test('invalid range, hidden ability keys and contradictory positions rejected without booking; impossible brief stays empty',()=>{
 for(const brief of [{minAge:40,maxAge:20},{primary:'SG',secondary:'SG'},{minHeight:Infinity},{minimumOverall:99},{maxAnnualWage:NaN}]){
  assert.equal(regionalScoutQuote({...args,brief}).ok,false);assert.equal(launchRegionalScout({...args,brief}),history);
 }
 const started=launchRegionalScout({...args,brief:{minHeight:260}});
 const done=settleRegionalScouts(started,team.id,today+7,world);
 assert.deepEqual(missionsFor(done,team.id)[0].findings,[]);
});

test('short secondary scouting is an explicitly uncertain lead; longer observation can verify role without exact hidden rating',async()=>{
 const {scoutBriefEvidence}=await vite.ssrLoadModule('/src/game/regionalScoutBrief.ts');
 const player={...team.roster.find(p=>p.position==='SG'),positionFamiliarity:{PG:90,SF:50}};
 const short=scoutBriefEvidence(player,20000,1,{secondary:'PG'});
 assert.equal(short.status,'possible');assert.equal(short.secondary,undefined);
 assert.equal(scoutBriefEvidence(player,20000,4,{secondary:'PG'}).status,'matches');
 assert.equal(scoutBriefEvidence(player,20000,4,{secondary:'SF'}),null);
 assert.equal(scoutBriefEvidence(player,20000,1,{secondary:'C'}),null);
 assert.equal(scoutBriefEvidence(player,20000,4,{maxAnnualWage:10000}),null);
});

test('Aaron Harris legacy registration has the same public wage evidence as an explicit current deal, never unsigned or private future terms',()=>{
 const club=competitions.OPS.teams.find(c=>c.id==='ops-06');const player=club.roster.find(p=>p.id==='ops-06-p5');
 assert.equal(player.name,'Aaron Harris');assert.equal(player.contract,undefined);
 const clock={season:1,day:0,clubGamesPlayed:0};
 const line={playerId:player.id,teamId:club.id,clubName:club.name,season:1,phase:'league',games:4,minutes:80,points:20,rebounds:10,assists:5};
 const deal=awaitableContracts.publicRegisteredContract(player,club);assert.deepEqual(deal,awaitableContracts.getPlayerContract(player,club));
 const explicit={...player,contract:deal};
 const a=recruitmentKnowledge(player,club,team.id,history,clock,[line],'OPS');const b=recruitmentKnowledge(explicit,club,team.id,history,clock,[line],'OPS');
 assert.equal(a.publicLevel,'known');assert.deepEqual(a,b);assert.ok(a.overall.low<a.overall.high);assert.ok(a.publicAttributes.every(v=>v.low<v.high));assert.equal(a.annualWage,undefined);
 const disputed={...history,recruitmentReports:[[25,30],[25,30],[90,95]].map(([low,high],i)=>({playerId:player.id,author:'Test scout '+i,focus:['Spacing','Creation','Defence'][i],season:1,gamesPlayed:0,bands:[],overallBand:{low,high}}))};
 const transferEstimate=recruitmentKnowledge(player,club,team.id,disputed,clock,[line],'OPS');assert.deepEqual(transferEstimate.overall,{low:25,high:95});assert.equal(transferEstimate.author,'Multiple observations');
 assert.equal(recruitmentKnowledge(player,club,team.id,history,clock,[],'OPS').level,'registered','wage alone never upgrades fame');
 const unsigned={...player,id:'unsigned-generated-test',contract:undefined};assert.equal(awaitableContracts.publicRegisteredContract(unsigned,club),undefined);
 assert.equal(recruitmentKnowledge(unsigned,undefined,team.id,history,clock,[]).level,'unknown');
 assert.equal(awaitableContracts.publicRegisteredContract({...explicit,nextSeasonContract:deal},club),undefined);
 assert.equal(awaitableContracts.publicRegisteredContract({...explicit,loan:{parentName:'Other club'}},club),undefined);
 assert.equal(awaitableContracts.publicRegisteredContract({...explicit,contract:{...deal,annualWage:0,yearsRemaining:0}},club),undefined);
});

test('registered contextual knowledge is independent of hidden skills in every represented league; unsigned careers retain only actual recent evidence',()=>{
 const clock={season:1,day:0,clubGamesPlayed:0};
 for(const league of ['BSBL','OPS','NABL','IB2','JPL']){
  const club={...competitions[league].teams[1],reputation:60},base=club.roster[0];
  const debut={...base,role:'Prospect',overall:99,potential:99,contract:undefined};
  const samePublic={...debut,overall:25,potential:25,archetype:'Rim Protector',fatigue:90,injury:{gamesRemaining:20}};
  const first=recruitmentKnowledge(debut,club,team.id,history,clock,[],league);
  assert.equal(first.level,'registered');assert.ok(first.overall.low<first.overall.high);assert.equal(first.role,'Prospect');assert.equal(first.publicSource,'Registration context');
  assert.deepEqual(recruitmentKnowledge(samePublic,club,team.id,history,clock,[],league),first);
  const line={playerId:base.id,teamId:club.id,clubName:club.name,season:1,phase:'league',games:12,minutes:360,points:180,rebounds:40,assists:30};
  const veteran={...samePublic,role:'Starter',overall:35};
  const recognised=recruitmentKnowledge(veteran,club,team.id,history,clock,[line],league);
  assert.equal(recognised.publicLevel,'star');assert.equal(recognised.publicSource,'Public career context');assert.ok(recognised.overall.high-recognised.overall.low<=first.overall.high-first.overall.low);
  assert.deepEqual(recruitmentKnowledge({...veteran,overall:99,potential:99},club,team.id,history,clock,[line],league),recognised);
  const shooting=recruitmentKnowledge(veteran,club,team.id,history,clock,[{...line,shootingSample:{games:12,made:60,attempts:120,threesMade:18,threes:40}}],league).publicAttributes;
  assert.ok(shooting.some(x=>x.key==='corner'&&x.source==='public combined 3P proxy'));assert.ok(shooting.every(x=>!x.key.includes(':')));
  assert.ok(recognised.publicAttributes.length>0);assert.ok(recognised.publicAttributes.every(x=>x.high>x.low&&x.source.startsWith('public ')));
  const former=recruitmentKnowledge(veteran,undefined,team.id,history,clock,[line]);assert.equal(former.level,'star');assert.ok(former.overall);assert.equal(former.role,undefined);
  const older=recruitmentKnowledge(veteran,undefined,team.id,history,{...clock,season:4},[line]);assert.equal(older.level,'unknown');
  const unsigned={...debut,id:'unsigned-'+league};
  assert.equal(recruitmentKnowledge(unsigned,undefined,team.id,history,clock).level,'unknown');
 }
 const club=competitions.BSBL.teams[1],player=club.roster[0];
 const ownContext=recruitmentKnowledge(player,club,team.id,history,clock,[],'BSBL');
 const distantContext=recruitmentKnowledge(player,club,competitions.NABL.teams[0].id,history,clock,[],'BSBL');
 assert.ok(ownContext.overall.high-ownContext.overall.low<=distantContext.overall.high-distantContext.overall.low);
});
