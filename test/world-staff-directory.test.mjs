import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {allStockClubs}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {openingDepartment,departmentMembers}=await vite.ssrLoadModule('/src/game/staffDepartment.ts');
const {worldStaffDirectory}=await vite.ssrLoadModule('/src/game/worldStaffDirectory.ts');
const {staffMarketRows}=await vite.ssrLoadModule('/src/game/staffMarket.ts');
test('staff directory includes known opening clubs and current availability without duplicate IDs',()=>{
 const team=allStockClubs[0],dept=openingDepartment(team.id);
 const rows=worldStaffDirectory(team,dept,{},1);
 assert.equal(rows.filter(r=>r.status==='club').length,departmentMembers(dept).length);
 assert.equal(new Set(rows.map(r=>r.member.id)).size,rows.length);
 assert.equal(new Set(rows.filter(r=>r.status==='elsewhere').map(r=>r.club)).size,allStockClubs.length-1);
 assert.ok(rows.some(r=>r.status==='available'));
 assert.deepEqual(rows.filter(r=>r.canHire).map(r=>r.member.id).sort(),staffMarketRows(team,dept,{season:1,hireableOnly:true}).map(r=>r.candidate.id).sort());
 assert.ok(rows.filter(r=>r.status!=='available').every(r=>!r.canHire));
});
