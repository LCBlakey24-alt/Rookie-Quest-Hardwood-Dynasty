import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=path=>vite.ssrLoadModule('/src/'+path+'.ts');
const { nablTeams }=await load('data/nabl');
const { defaultRoutine }=await load('game/managerRoutine');
const { defaultTactics }=await load('game/tactics');
const { createEmptyCareerHistory }=await load('types/careerSave');
const { makeLocalSeasonSave,encodeLocalSeasonSave,decodeLocalSeasonSave }=await load('game/localSave');
const { NABL_RULES }=await load('game/competitionRules');
const { resolveNablCouncil,tallyCouncil,nablLotteryWeights }=await load('game/nablCouncil');
const { governorFor,governorEvidence,governorSlots,governorOffice,governorInfluence, bookGovernorMeeting,
  resolveGovernorMeeting,withGovernorOffice }=await load('game/nablGovernor');

const team=nablTeams[4], id=team.id, season=1;
const history={...createEmptyCareerHistory(),competitionRulesId:NABL_RULES.id};
const standings=nablTeams.map(({id:teamId,name:teamName},i)=>{
  const wins=26+i+Number(i>=15);
  return {teamId,teamName,wins,losses:82-wins,played:82,winPercentage:wins/82};
});
const prepare=governorSlots(season,'first',[20791,20792,20793,20794,20795,20796]);
const book=()=>bookGovernorMeeting(governorOffice(history,id),prepare[1],prepare);
const brief={stance:'Support',priority:governorFor(id).priority};
const evidence=governorEvidence(team,standings);
const attend=office=>resolveGovernorMeeting(office,id,prepare[1],'Attend',brief,evidence);
const ballot=(input,seed,advice='Support')=>resolveNablCouncil(input,{season,seed,clubId:id,standings,seasonComplete:true,advice});

test('Governor identity is stable; booking maps to clear dates and moving it releases the old appointment',()=>{
  assert.equal(new Set(nablTeams.map(t=>governorFor(t.id).id)).size,30);
  assert.equal(new Set(nablTeams.map(t=>governorFor(t.id).personality)).size,3);
  assert.deepEqual(governorFor(id),governorFor(id));
  assert.deepEqual(governorSlots(1,'back-to-back',[]),[]);
  assert.deepEqual(governorSlots(1,'away',[21000]),[{season:1,fixtureId:'away',day:5,date:21000}]);
  const office=book();
  const moved=bookGovernorMeeting(office,prepare[3],prepare,prepare[0]);
  assert.equal(moved.booking.day,3);
  assert.equal(resolveGovernorMeeting(moved,id,prepare[1],'Advance'),undefined);
  assert.equal(resolveGovernorMeeting(moved,id,{...prepare[3],fixtureId:'other',day:6},'Advance'),undefined);
  assert.equal(bookGovernorMeeting(moved,prepare[4],prepare,prepare[3]),undefined);
  const cancelled=resolveGovernorMeeting(moved,id,prepare[3],'Cancel');
  assert.equal(cancelled.trust,49);
  assert.ok(bookGovernorMeeting(cancelled,prepare[4],prepare,prepare[3]));
  assert.equal(bookGovernorMeeting(cancelled,prepare[3],prepare,prepare[3]),undefined);
});

test('A named governor keeps trust, responds to evidence and applies the briefing only to aligned advice',()=>{
  const booked=book();
  const attended=attend(booked);
  assert.equal(attended.trust,58);
  assert.equal(attended.last.strength,12);
  assert.deepEqual(governorInfluence(attended,1,'Support'),{bonus:15,briefUsed:true});
  assert.deepEqual(governorInfluence(attended,1,'Oppose'),{bonus:3,briefUsed:false});
  assert.deepEqual(governorInfluence(attended,2,'Support'),{bonus:3,briefUsed:false});
  assert.deepEqual(governorInfluence(attended,1,'No recommendation'),{bonus:0,briefUsed:false});
  const delegated=resolveGovernorMeeting(booked,id,prepare[1],'Delegate',brief,evidence);
  assert.equal(delegated.trust,53);
  assert.equal(delegated.last.strength,5);
  const weak=resolveGovernorMeeting(booked,id,prepare[1],'Attend',brief,{...evidence,[brief.priority]:{ready:false,note:''}});
  assert.equal(weak.trust,48);
  assert.equal(weak.last.strength,0);
  const missed=resolveGovernorMeeting(booked,id,{...prepare[1],day:6},'Advance');
  assert.equal(missed.trust,45);
  assert.equal(resolveGovernorMeeting(missed,id,{...prepare[1],day:6},'Advance'),undefined);
  assert.equal(bookGovernorMeeting(missed,prepare[3],prepare,prepare[2]),undefined);
  const oldSave=makeLocalSeasonSave([],defaultTactics,[],id,'Balanced',null,team,[],[],22,0,
    {currentSeason:1,careerPhase:'Regular Season',careerHistory:withGovernorOffice(history,id,attended)},defaultRoutine);
  const loaded=decodeLocalSeasonSave(encodeLocalSeasonSave(oldSave));
  assert.deepEqual(governorOffice(loaded.careerHistory,id),attended);
  assert.equal(governorOffice(loaded.careerHistory,nablTeams[0].id).trust,50);
});

test('A well-evidenced briefing can turn 15 votes into 16 without changing any other governor or this year’s draft',t=>{
  const advised=withGovernorOffice(history,id,attend(book()));
  let pivotal;
  for(let seed=1;seed<=2000;seed++){
    const untouched=ballot(history,seed).nablCouncil[0], heard=ballot(advised,seed).nablCouncil[0];
    if(tallyCouncil(untouched).yes===15&&tallyCouncil(heard).yes===16){pivotal={seed,untouched,heard};break;}
  }
  assert.ok(pivotal);
  const {seed,untouched,heard}=pivotal;
  assert.deepEqual(untouched.votes.filter(v=>v.clubId!==id),heard.votes.filter(v=>v.clubId!==id));
  assert.equal(heard.briefingUsed,true);
  assert.equal(heard.relationshipShift,15);
  const voted=ballot(advised,seed);
  assert.equal(ballot(voted,seed,'Oppose'),voted);
  assert.equal(nablLotteryWeights(voted,season),'standard');
  assert.equal(nablLotteryWeights(voted,season+1),'equal-weight-trial');
  assert.equal(nablLotteryWeights(voted,season+2),'standard');
  const fallback=ballot(withGovernorOffice(history,id,book()),seed,'No recommendation');
  assert.equal(governorOffice(fallback,id).trust,45);
  assert.deepEqual(fallback.nablCouncil,ballot(history,seed,'No recommendation').nablCouncil);
  t.diagnostic('Pivotal seed '+seed+' · 15 → 16; the other 29 votes are unchanged.');
});
