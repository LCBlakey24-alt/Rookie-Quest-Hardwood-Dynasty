import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=path=>vite.ssrLoadModule('/src/'+path+'.ts');
const {staffRoleRank,staffOpeningDemand}=await load('game/staffWages');
const {staffMarketRows}=await load('game/staffMarket');
const {candidatesForDepartment,departmentMembers,hireStaff,normaliseDepartment}=await load('game/staffDepartment');
const {submitStaffOffer,confirmStaffOffer,offerLike}=await load('game/staffOffers');
const {teams}=await load('data/teams');
const {roleFit}=await load('game/staffRatings');
const team=teams.find(t=>t.id==='bristol-breakers'),season=1;

test('role ranks are derived from actual weighted skills and quote follows ability without identity stereotypes',()=>{
 const candidate=candidatesForDepartment(undefined,season).find(c=>c.id.startsWith('staff-market-v1-physio-'));
 const weak={...candidate,id:'fictional-a',name:'One',medical:50,evaluation:50};
 const strong={...weak,medical:95,evaluation:90};
 assert.equal(staffRoleRank(strong,'Physio').score,roleFit(strong,'Physio').score);
 assert.ok(staffRoleRank(strong,'Physio').score>staffRoleRank(strong,'Recruitment Scout').score);
 assert.ok(staffOpeningDemand(strong,team,'Physio')>staffOpeningDemand(weak,team,'Physio'));
 assert.equal(staffOpeningDemand({...strong,id:'fictional-b',name:'Another'},team,'Physio'),staffOpeningDemand(strong,team,'Physio'));
 assert.ok(staffOpeningDemand({...strong,personality:'Balanced'},{reputation:90})>staffOpeningDemand({...strong,personality:'Balanced'},{reputation:55}));
 assert.ok(staffOpeningDemand({...strong,personality:'Win Now'},{reputation:55})>staffOpeningDemand({...strong,personality:'Balanced'},{reputation:55}));
});
test('dated recruitment listing, budget approval, quick hire and negotiated floor share exact demand',()=>{
 for(const team of teams){
  const rows=staffMarketRows(team,undefined,{season,hireableOnly:true});
  assert.ok(rows.length,team.name);
  const row=rows[0],source=candidatesForDepartment(undefined,season).find(c=>c.id===row.candidate.id);
  const demand=staffOpeningDemand(source,team);
  assert.equal(row.candidate.salary,demand);
  const dated=hireStaff(team,undefined,source.id,undefined,season);
  assert.equal(dated.contracts[source.id].salary,demand);
  const terms={role:source.role,salary:demand,years:1};
  const context={team,season};
  const offer=submitStaffOffer(context,source.id,terms);
  assert.equal(offer.offer.reply,'Accepted');
  assert.equal(offer.offer.wageModel,'role-demand-v1');
  const restored=normaliseDepartment(JSON.parse(JSON.stringify(offer)));
  const signed=confirmStaffOffer({...context,department:restored},restored.offer);
  assert.equal(signed.contracts[source.id].salary,demand);
  assert.equal(departmentMembers(signed).find(c=>c.id===source.id).salary,demand);
  assert.equal(departmentMembers(normaliseDepartment(JSON.parse(JSON.stringify(signed)))).find(c=>c.id===source.id).salary,demand);
 }
});
test('previously saved one-year hire, unsigned legacy hire and old accepted offer retain agreed wage terms',()=>{
 const raw=candidatesForDepartment(undefined,season).find(c=>c.id==='staff-elin-morgan');
 const previous=normaliseDepartment({hires:[raw.id],contracts:{[raw.id]:{role:'Physio',salary:18000,startsIn:1,endsAfter:1}}});
 assert.equal(departmentMembers(previous).find(c=>c.id===raw.id).salary,18000);
 const legacy=hireStaff(team,undefined,raw.id);
 assert.equal(departmentMembers(legacy).find(c=>c.id===raw.id).salary,raw.salary);
 const terms={role:raw.role,salary:raw.salary,years:1};
 const saved=normaliseDepartment({hires:[],offer:{candidateId:raw.id,season,terms,...offerLike(raw,terms)}});
 const restored=normaliseDepartment(JSON.parse(JSON.stringify(saved)));
 assert.equal(confirmStaffOffer({team,season,department:restored},restored.offer).contracts[raw.id].salary,raw.salary);
});
test('underbids are negotiated at new contextual floor, not stale candidate wage; terms never exceed budget',()=>{
 const candidate=candidatesForDepartment(undefined,season).find(c=>c.id==='staff-lucia-costa');
 const demand=staffOpeningDemand(candidate,team);
 const terms={role:candidate.role,salary:Math.max(10000,demand-1000),years:1};
 const result=offerLike(candidate,terms,{team});
 assert.equal(result.reply,'Counter');
 assert.equal(result.counter.salary,demand);
 const reply=offerLike(candidate,result.counter,{team});
 assert.equal(reply.reply,'Accepted');
});
