import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite=await createServer({appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {staffOverview}=await vite.ssrLoadModule('/src/game/staffOverview.ts');
const {StaffOverview}=await vite.ssrLoadModule('/src/components/StaffOverview.tsx');
const {StaffMarket}=await vite.ssrLoadModule('/src/components/StaffMarket.tsx');
const {teams}=await vite.ssrLoadModule('/src/data/teams.ts');
const {hireStaff,normaliseDepartment,hiringRoles}=await vite.ssrLoadModule('/src/game/staffDepartment.ts');

test('overview reconciles actual wages and hires, respects slots, and refreshes saved contracts',()=>{
 for(const team of teams){
  const before=staffOverview(team,undefined,1);
  assert.equal(before.members.length+before.slots,before.budget.maxStaffSlots);
  assert.equal(before.committed,before.members.reduce((total,m)=>total+m.salary,0));
  assert.equal(before.remaining,before.budget.annualBudget-before.committed);
  assert.equal(before.vacancies.length,hiringRoles.length-new Set(before.members.map(m=>m.role)).size);
  assert.ok(before.recommendations.length,team.name);
  assert.ok(before.recommendations.every(({candidate,approval})=>approval.canHire&&candidate.salary<=before.remaining));
  const target=before.recommendations[0].candidate;
  const excluded=staffOverview(team,undefined,1,new Set([target.id]));
  assert.ok(excluded.recommendations.every(({candidate})=>candidate.id!==target.id));
  const after=staffOverview(team,normaliseDepartment(JSON.parse(JSON.stringify(hireStaff(team,undefined,target.id,undefined,1)))),1);
  assert.equal(after.committed,before.committed+target.salary);
  assert.equal(after.slots,before.slots-1);
  assert.ok(after.members.some(m=>m.id===target.id&&m.role===target.role));
  assert.ok(after.vacancies.every(v=>v.role!==target.role));
  if(!after.slots)assert.equal(after.recommendations.length,0);
 }
});
test('overview exposes actual funding and supported roles, linked recruitment has targeted search',()=>{
 const model=staffOverview(teams[0],undefined,1);
 const view=renderToStaticMarkup(createElement(StaffOverview,{team:teams[0],season:1,pageCapacity:2,onRecruit(){}}));
 for(const label of ['Posts filled / limit','Open posts','Annual allowance','Annual commitments','Available budget','Current team','Vacant roles','Hiring advice'])assert.ok(view.includes(label));
 const candidate=model.recommendations[0].candidate;
 const market=renderToStaticMarkup(createElement(StaffMarket,{team:teams[0],season:1,initialQuery:candidate.name,onHire(){}}));
 assert.ok(market.includes(candidate.name));
 assert.match(market,/value="[^"]+"/);
 assert.ok(market.includes('1 candidate shown'));
});
