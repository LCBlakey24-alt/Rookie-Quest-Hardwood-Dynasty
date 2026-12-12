import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const v=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>v.close());
const mod=path=>v.ssrLoadModule('/src/'+path+'.ts');
const { nablDraftEntry }=await mod('game/nablEntryRules');
const { availableMarket,prepareProspectMarket }=await mod('game/freeAgentMarket');
const { finishDraftYear }=await mod('game/nablDraftRoster');
const { nablInternationalProspects }=await mod('data/nablInternationalProspects');
const { nablTeams }=await mod('data/nabl');
const { leagueKeys }=await mod('data/competitions');
const { recruitmentRules }=await mod('data/recruitmentRules');
const { createEmptyCareerHistory }=await mod('types/careerSave');

const domestic={ageInDraftYear:19,fullProSeasonsSinceSchool:1,attendedUSCollege:true,declaredDaysBefore:60};
const abroad={ageInDraftYear:22,yearsPlayingWhileBasedOutsideUS:3,attendedUSCollege:false,finishedUSHighSchool:false};

test('source-based entry checks both age and school clock, filing and graduation',()=>{
  assert.equal(nablDraftEntry(domestic),'college-early');
  assert.equal(nablDraftEntry({...domestic,ageInDraftYear:18}),undefined);
  assert.equal(nablDraftEntry({...domestic,fullProSeasonsSinceSchool:0}),undefined);
  assert.equal(nablDraftEntry({...domestic,declaredDaysBefore:59}),undefined);
  assert.equal(nablDraftEntry({...domestic,withdrew:true}),undefined);
  assert.equal(nablDraftEntry({...domestic,ageInDraftYear:22,declaredDaysBefore:undefined,usCollegeClassGraduated:true,hasRemainingCollegeEligibility:false}),'college-graduate');
  assert.equal(nablDraftEntry({...domestic,ageInDraftYear:22,declaredDaysBefore:undefined,usCollegeClassGraduated:true,hasRemainingCollegeEligibility:true}),undefined);
});

test('the international route depends on basketball/residency and education, not citizenship',()=>{
  assert.equal(nablDraftEntry(abroad),'international-auto');
  assert.equal(nablDraftEntry({...abroad,ageInDraftYear:21}),undefined);
  assert.equal(nablDraftEntry({...abroad,ageInDraftYear:21,declaredDaysBefore:65}),'international-early');
  assert.equal(nablDraftEntry({...abroad,ageInDraftYear:18,declaredDaysBefore:65}),undefined);
  assert.equal(nablDraftEntry({...abroad,yearsPlayingWhileBasedOutsideUS:2}),undefined);
  assert.equal(nablDraftEntry({...abroad,attendedUSCollege:true}),undefined);
  assert.equal(nablDraftEntry({...abroad,finishedUSHighSchool:true}),undefined);
  assert.equal(nablDraftEntry({...abroad,previouslyDrafted:true}),undefined);
  assert.equal(nablDraftEntry({...abroad,priorSelections:2}),undefined);
});

test('overseas prospects retain their names and identities across draft years',()=>{
  const before=nablInternationalProspects(1,42), after=nablInternationalProspects(2,42);
  const first=before[0], sequel=after.find(row=>row.player.id===first.player.id);
  assert.equal(sequel.player.name,first.player.name);
  assert.equal(sequel.player.age,first.player.age+1);
});

test('NABL undrafted market blocks fresh legacy intakes and exclusive rights without changing other leagues',()=>{
  const team=nablTeams[0];
  const fake=(id,age)=>({...team.roster[0],id,age});
  const history={...createEmptyCareerHistory(),competitionRulesId:'nabl-pro-v1',
    freeAgentMarket:[{player:fake('intake-2-1',20),intakeSeason:2},{player:fake('col-cleared',19),intakeSeason:2,draftClearanceSeason:1},
      {player:fake('col-held',21),draftClearanceSeason:1},{player:fake('old-veteran',28)},{player:fake('too-young',18)}],
    nablRookieRights:[{teamId:'rival',player:fake('col-held',21),number:29,season:1}]};
  const current=availableMarket(history,team).map(row=>row.player.id);
  assert.deepEqual(current,['col-cleared','old-veteran']);
  assert.equal(prepareProspectMarket(history,team,2,12).freeAgentMarket.length,2);
  const britain={...createEmptyCareerHistory(),competitionRulesId:'bsbl-fiba-2026-v1',freeAgentMarket:[]};
  assert.equal(prepareProspectMarket(britain,team,2,12).freeAgentMarket.length,10);
});

test('both sources can enter free agency if undrafted; a picked player stays out of the market',()=>{
  const team=nablTeams[0], player=(id,age)=>({...team.roster[0],id,age});
  const prospects=Array.from({length:62},(_,i)=>({player:player(i===61?'nabl-overseas-free':'col-'+i,20),
    school:'Fictional',classYear:i===61?0:2,declaredEarly:true,appearances:0,points:0,rebounds:0,assists:0}));
  const order=Array.from({length:60},(_,i)=>({number:i+1,round:i<30?1:2,teamId:nablTeams[i%30].id}));
  const draft={season:1,entryRules:'source-v1',prospects,order,selections:order.map((p,i)=>({...p,playerId:prospects[i].player.id}))};
  const history={...createEmptyCareerHistory(),competitionRulesId:'nabl-pro-v1',nablDraft:draft};
  const then=finishDraftYear(history,1);
  assert.equal(then.nablDraftArchive[0].entryDepartures.length,62);
  assert.deepEqual(availableMarket(then,team).map(({player:p})=>p.id),['col-60','nabl-overseas-free']);
  assert.equal(then.nablRookieRights.length,60);
  assert.equal(then.nablRookieRights[0].player.age,20);
  assert.equal(then.freeAgentMarket.find(row=>row.player.id==='nabl-overseas-free').player.age,20);
  const old=finishDraftYear({...history,nablDraft:{...draft,entryRules:undefined}},1);
  assert.equal(old.nablDraftArchive[0].entryDepartures,undefined);
  assert.equal(old.freeAgentMarket.length,0);
});

test('every playable competition declares its recruitment implementation status',()=>{
  for(const key of leagueKeys) assert.ok(recruitmentRules[key].status && recruitmentRules[key].inGame);
  assert.match(recruitmentRules.JPL.inGame,/not yet playable/);
  assert.equal(recruitmentRules.NABL.status,'Partial');
});
