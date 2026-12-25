import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';

const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=path=>vite.ssrLoadModule('/src/'+path+'.ts');
const { teams }=await load('data/teams');
const { staffCandidates,departmentMembers,hireStaff,releaseStaff,advanceStaffPipeline,dutyOptions }=await load('game/staffDepartment');
const { roleFit,staffRatings }=await load('game/staffRatings');
const { submitStaffOffer,confirmStaffOffer,offerLike }=await load('game/staffOffers');
const { calculateUsedStaffBudget }=await load('game/staffManagement');
const { medicalProviders }=await load('game/medicalRoom');
const { recruitmentScouts }=await load('game/recruitment');
const { createEmptyCareerHistory }=await load('types/careerSave');
const { makeLocalSeasonSave,encodeLocalSeasonSave,decodeLocalSeasonSave }=await load('game/localSave');
const { formerClubDepartment,formerClubHireIds }=await load('game/clubAppointment');
const { defaultTactics }=await load('game/tactics');
const { defaultRoutine }=await load('game/managerRoutine');

const team=teams.find(t=>t.id==='bristol-breakers'), season=1;
const ctx={team,season};
const id='staff-elin-morgan';
const elin=staffCandidates.find(c=>c.id===id);
const scout={role:'Recruitment Scout',salary:18000,years:1};
const compare=staffCandidates.find(c=>c.id==='staff-malik-barnes');
function reload(department,year=season) {
  const game=makeLocalSeasonSave([],defaultTactics,[],team.id,'Balanced',null,team,[],[],17,0,
    {currentSeason:year,careerPhase:'Regular Season',careerHistory:createEmptyCareerHistory()},
    {...defaultRoutine,department});
  return decodeLocalSeasonSave(encodeLocalSeasonSave(game)).managerRoutine.department;
}
function candidate(role) {
  return staffCandidates.find(c=>c.role===role);
}

test('a talented physio negotiates guarantees to switch; an unsuitable or unwilling specialist can decline',()=>{
  assert.ok(roleFit(elin,scout.role).score>roleFit(compare,scout.role).score);
  const counter=offerLike(elin,scout);
  assert.equal(counter.reply,'Counter');
  assert.deepEqual(counter.counter,{...scout,years:2});
  assert.equal(offerLike(elin,counter.counter).reply,'Accepted');
  assert.equal(offerLike(elin,scout).counter.salary<compare.salary,true);
  assert.equal(offerLike(candidate('Contracts Specialist'),{role:'Physio',salary:95000,years:3}).reply,'Declined');
  assert.equal(offerLike(candidate('Offensive Coordinator'),{role:'Recruitment Scout',salary:95000,years:3}).reply,'Declined');
  assert.equal(offerLike(compare,{...scout,salary:compare.salary}).reply,'Accepted');
});

test('counter survives a portable save, requires explicit confirmation, pays exact terms, and activates only the accepted role',()=>{
  const offered=submitStaffOffer(ctx,id,scout);
  assert.equal(offered.offer.reply,'Counter');
  assert.ok(!offered.hires.includes(id));
  assert.ok(recruitmentScouts(offered).every(member=>member.id!==id));
  const restored=reload(offered);
  assert.deepEqual(restored.offer,offered.offer);
  const hired=confirmStaffOffer({...ctx,department:restored},restored.offer);
  assert.equal(hired.offer,undefined);
  const returned=reload(hired);
  assert.deepEqual(returned.contracts[id],{role:scout.role,salary:offered.offer.counter.salary,startsIn:1,endsAfter:2});
  const member=departmentMembers(returned).find(row=>row.id===id);
  assert.equal(member.role,scout.role);
  assert.deepEqual(staffRatings(member),staffRatings(elin));
  assert.equal(calculateUsedStaffBudget(departmentMembers(returned))-calculateUsedStaffBudget(departmentMembers()),offered.offer.counter.salary);
  assert.ok(recruitmentScouts(returned).some(c=>c.id===id));
  assert.ok(medicalProviders(returned).every(c=>c.id!==id));
  assert.ok(dutyOptions(returned,'training').every(c=>c.id!==id));
  assert.equal(confirmStaffOffer({...ctx,department:returned},restored.offer),undefined);
});

test('expired offers, changed affordability, duplicate candidates and other-club staff cannot be signed',()=>{
  const offered=submitStaffOffer(ctx,id,scout);
  assert.equal(submitStaffOffer({...ctx,employedElsewhere:new Set([id])},id,scout),undefined);
  assert.equal(submitStaffOffer(ctx,id,{...scout,salary:999999}),undefined);
  assert.equal(submitStaffOffer(ctx,id,{...scout,years:0}),undefined);
  assert.equal(confirmStaffOffer({...ctx,season:2,department:offered},offered.offer),undefined);
  assert.equal(confirmStaffOffer({...ctx,department:offered,employedElsewhere:new Set([id])},offered.offer),undefined);
  const full=hireStaff(team,offered,'staff-nia-okafor');
  assert.equal(full.offer.candidateId,id);
  assert.equal(confirmStaffOffer({...ctx,department:full},full.offer),undefined);
  const withdrawn=releaseStaff(full,'staff-nia-okafor');
  assert.equal(confirmStaffOffer({...ctx,department:withdrawn},withdrawn.offer).hires[0],id);
});

test('season rollover removes expired contracts and frees posts, without expiring old unsigned legacy hires',()=>{
  const offered=submitStaffOffer(ctx,id,scout);
  const signed=confirmStaffOffer({...ctx,department:offered},offered.offer);
  const second=advanceStaffPipeline(signed,[],2,17);
  assert.deepEqual(second.expiredStaff,[]);
  assert.equal(second.department.contracts[id].endsAfter,2);
  const third=advanceStaffPipeline(second.department,[],3,17);
  assert.deepEqual(third.expiredStaff,['Elin Morgan']);
  assert.ok(third.department.hires.every(h=>h!==id));
  assert.ok(!third.department.contracts);
  const legacy=hireStaff(team,undefined,id);
  assert.equal(departmentMembers(advanceStaffPipeline(legacy,[],6,17).department).find(c=>c.id===id).role,'Physio');
  const archive={...createEmptyCareerHistory(),formerClubStaff:{[team.id]:signed}};
  assert.ok(formerClubHireIds(archive,'other',2).has(id));
  assert.ok(!formerClubHireIds(archive,'other',3).has(id));
  assert.equal(formerClubDepartment(archive,team.id,2).contracts[id].role,scout.role);
  assert.equal(formerClubDepartment(archive,team.id,3),undefined);
});

test('quick hires get a dated term; a full Bristol department can renew an incumbent without counting a second post',()=>{
  const dated=hireStaff(team,undefined,id,undefined,1);
  assert.equal(dated.contracts[id].endsAfter,1);
  assert.deepEqual(advanceStaffPipeline(dated,[],2,17).expiredStaff,['Elin Morgan']);
  const renewalCtx={team,season:2,renewal:true};
  const offered=submitStaffOffer({...renewalCtx,department:dated},id,scout);
  assert.equal(offered.offer.reply,'Counter');
  assert.equal(offered.offer.counter.years,2);
  const restored=reload(offered);
  const signed=confirmStaffOffer({...renewalCtx,department:restored},restored.offer);
  const saved=reload(signed);
  assert.equal(saved.hires.length,1);
  assert.equal(saved.contracts[id].role,'Physio');
  assert.equal(saved.renewals[id].role,'Recruitment Scout');
  assert.ok(medicalProviders(saved).some(row=>row.id===id));
  assert.ok(recruitmentScouts(saved).every(row=>row.id!==id));
  assert.equal(submitStaffOffer({...renewalCtx,department:saved},id,scout),undefined);
  assert.equal(advanceStaffPipeline(offered,[],2,17).department.offer,undefined);
  const rolled=advanceStaffPipeline(saved,[],2,17);
  assert.deepEqual(rolled.expiredStaff,[]);
  assert.equal(rolled.department.contracts[id].endsAfter,3);
  assert.equal(rolled.department.renewals,undefined);
  assert.ok(recruitmentScouts(rolled.department).some(row=>row.id===id));
  assert.ok(medicalProviders(rolled.department).every(row=>row.id!==id));
  const archive={...createEmptyCareerHistory(),formerClubStaff:{[team.id]:saved}};
  assert.equal(formerClubDepartment(archive,team.id,2).contracts[id].role,scout.role);
  assert.ok(formerClubHireIds(archive,'other',3).has(id));
  assert.ok(!formerClubHireIds(archive,'other',4).has(id));
});

test('renewal warnings have stable inbox identities, and stop once a renewal is signed',async()=>{
  const {gmMessages}=await load('game/gmCommunications');
  const dated=hireStaff(team,undefined,id,undefined,1);
  const clock={season:1,day:0,clubGamesPlayed:20};
  const view=(department,due)=>gmMessages(createEmptyCareerHistory(),team,clock,{department,due});
  assert.deepEqual(view(dated,false),[]);
  assert.ok(view(dated,true)[0].staffLink);
  assert.equal(view(dated,true)[0].id,view(reload(dated),true)[0].id);
  const ctx={team,season:2,renewal:true,department:dated};
  const offered=submitStaffOffer(ctx,id,scout);
  assert.deepEqual(view(confirmStaffOffer({...ctx,department:offered},offered.offer),true),[]);
});
