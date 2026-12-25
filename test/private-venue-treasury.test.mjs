import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const m=(f)=>vite.ssrLoadModule('/src/'+f+'.ts');
const {enrollTreasuryTrial,advanceTreasuryDay,submitTreasuryProject,signTreasuryProject,buyTreasuryStock,settleTreasuryHome,closeTreasurySeason,nextTreasurySeason,treasuryCash,availableTreasuryCash}=await m('game/privateVenueTreasury');
const {runGate,gateAmounts}=await m('game/matchdayFinance');
const {openingArena,closeArenaNight,bookArenaNight}=await m('game/arenaOperations');
const {themeEligible}=await m('game/themeNights');
const {competitions}=await m('data/competitions');
const {getTeamAnnualWages}=await m('game/contracts');
const {openingDepartment,departmentMembers}=await m('game/staffDepartment');
const {calculateUsedStaffBudget}=await m('game/staffManagement');
const club=competitions.BSBL.teams[0],opponent=competitions.BSBL.teams[1];
const period={grantId:'test-fictional-contract',fromDay:20000,untilDay:22000};
const rights=(kind='controlled')=>({parking:{...period,kind,maxSpaces:kind==='external'?0:1200,shareBps:kind==='controlled'?10000:0,leasePerMatch:0,clubSetsPrice:kind==='controlled',...(kind!=='controlled'&&{fixedPrice:0})},retail:{...period,kind:'controlled',shareBps:10000,leasePerOpening:10,clubSetsPrices:true}});
const start=(kind='controlled',cash=2000000,reserve=50000)=>enrollTreasuryTrial({optIn:'private-venue-treasury-v1',clubId:club.id,day:20000,openingCash:cash,reserve,rights:rights(kind)});
const plan={admissions:{contracted:9},steward:{contracted:15},security:{contracted:9},supervisor:{contracted:4},maintenance:{contracted:4},parkingAttendant:{contracted:10},cashier:{contracted:6},retailManager:{contracted:2}};
const demand={carShareBps:6500,occupancy:2.3,reputation:75,form:60,marketing:50,eventRisk:'ordinary'};
function fixture(s,id,price=18,theme=false){
 const f={id,homeTeamId:club.id,awayTeamId:opponent.id,round:5};
 const gate=runGate(f,s.season,club,opponent,price,1,0,'BSBL',.5);
 let a=openingArena();
 if(theme)a=bookArenaNight(a,f,s.season,club,'family','BSBL');
 const arena=closeArenaNight(a,f,s.season,club,'BSBL',4401,gate.attendance,true).last;
 return {gate,arena,input:{fixture:f,gate,grade:3,seed:4401,demand,staff:plan}};
}
function install(s,target,grade=3){
 s=submitTreasuryProject(s,target,grade,100);
 assert.equal(s.venue.projects[target.kind].stage,'review');
 assert.equal(signTreasuryProject(s,target.kind,grade),undefined);
 s=advanceTreasuryDay(s,s.day+7);
 const prev=treasuryCash(s);
 s=signTreasuryProject(s,target.kind,grade);
 assert.ok(treasuryCash(s)<prev);
 assert.equal(s.venue.projects[target.kind].stage,'installing');
 assert.equal(signTreasuryProject(s,target.kind,grade),undefined);
 s=advanceTreasuryDay(s,s.venue.projects[target.kind].deadline);
 return s;
}
const sums=(s,kind)=>s.events.flatMap(e=>e.lines).filter(l=>l.kind===kind).reduce((n,l)=>n+l.amount,0);
test('actual runGate and closeArenaNight match receipts replace legacy parking with zero, contract labor charged once only in itemized basis',()=>{
 const s=start('external');const {gate,arena,input}=fixture(s,'home-ext');
 assert.ok(gateAmounts(gate).parking>0);
 const a=settleTreasuryHome(s,input,arena,{kind:'legacy-proxy'}),b=settleTreasuryHome(s,input,arena,{kind:'explicit-nonstaff',amount:3000});
 assert.ok(a&&b);assert.equal(sums(a,'parking'),0);assert.equal(sums(a,'gate-proxy'),gate.costs);
 assert.equal(sums(a,'event-staff'),0);assert.ok(a.events[0].baseStaffMemo>0);
 assert.equal(sums(b,'gate-proxy'),0);assert.equal(sums(b,'gate-nonstaff'),3000);assert.equal(sums(b,'event-staff'),b.events[0].baseStaffMemo);
 assert.equal(treasuryCash(a),s.openingCash+gate.attendance*gate.price-gate.costs+(arena.partners??0));
 assert.equal(settleTreasuryHome(a,input,arena,{kind:'legacy-proxy'}),undefined);
 assert.equal(settleTreasuryHome(s,input,{...arena,fixtureId:'wrong'},{kind:'legacy-proxy'}),undefined);
 assert.equal(s.events.length,0);
});
test('signed board-approved lot and shop stock debit once; revenue only after installation and inventory; no second cash COGS',()=>{
 let s=start();
 s=install(s,{kind:'parking',tier:'small'});
 s=install(s,{kind:'retail',tier:'table'});
 const cash=treasuryCash(s);
 const ordered=buyTreasuryStock(s,3,'stock-001','jersey',100);
 assert.ok(ordered);assert.equal(sums(ordered,'inventory'),2400);assert.equal(treasuryCash(ordered),cash-2400);
 assert.equal(buyTreasuryStock(ordered,3,'stock-001','jersey',100),undefined);
 s=advanceTreasuryDay(ordered,ordered.day+7);
 const f=fixture(s,'home-paid');
 const next=settleTreasuryHome(s,f.input,f.arena,{kind:'explicit-nonstaff',amount:3000});
 assert.ok(next);assert.ok(sums(next,'parking')>0);assert.ok(sums(next,'merchandise')>0);
 assert.equal(sums(next,'inventory'),2400);
 assert.ok(next.events.at(-1).retailCogsMemo>0);
 assert.equal(treasuryCash(next),next.openingCash+next.events.flatMap(e=>e.lines).reduce((n,l)=>n+(l.direction==='income'?l.amount:-l.amount),0));
 assert.equal(sums(next,'event-staff'),next.events.at(-1).baseStaffMemo);
});
test('two seasons of verified fixtures, actual annual player contract obligations paid once, failure to fund remains explicit and blocks rollover',()=>{
 let s=start('external',10000000,50000),due=getTeamAnnualWages(club),staffDue=calculateUsedStaffBudget(departmentMembers(openingDepartment(club.id)));
 assert.ok(staffDue>0);
 for(let i=0;i<2;i++){
  const f=fixture(s,'repeat-home');s=settleTreasuryHome(s,f.input,f.arena,{kind:'legacy-proxy'});assert.ok(s);
  const pre=treasuryCash(s),closed=closeTreasurySeason(s,{playerDue:due,staffDue});
  assert.ok(closed);assert.equal(closed.closed.at(-1).closingCash,treasuryCash(closed));
  assert.equal(treasuryCash(closed),pre-closed.closed.at(-1).playerPaid-closed.closed.at(-1).staffPaid);
  assert.equal(closeTreasurySeason(closed,{playerDue:due,staffDue}),undefined);
  if(i===0){assert.equal(closed.closed[0].unpaid,0);s=nextTreasurySeason(closed,closed.day+365);assert.ok(s);}
  else s=closed;
 }
 assert.equal(s.closed.length,2);assert.equal(new Set(s.events.map(e=>e.id)).size,s.events.length);
 const broke=start('external',1000,1000),closed=closeTreasurySeason(broke,{playerDue:due,staffDue});
 assert.ok(closed.closed[0].unpaid>0);assert.equal(treasuryCash(closed),0);assert.equal(nextTreasurySeason(closed,20365),undefined);
 assert.equal(availableTreasuryCash(broke),0);
 const fail=submitTreasuryProject(start('controlled',1000,900),{kind:'parking',tier:'small'},3,100);
 assert.equal(fail.venue.projects.parking.decision,'funds');
});
test('actual same-seed ticket demand and current venue rights stay independent of upgraded attendance capacity',()=>{
 const s=start('external');const a=fixture(s,'equal-fixture',18),b=fixture(s,'equal-fixture',36);
 assert.ok(b.gate.attendance<a.gate.attendance);
 const aa=settleTreasuryHome(s,a.input,a.arena,{kind:'legacy-proxy'}),bb=settleTreasuryHome(s,b.input,b.arena,{kind:'legacy-proxy'});
 assert.ok(aa&&bb);assert.equal(sums(aa,'parking'),0);assert.equal(sums(bb,'parking'),0);
});

test('ordinary mixed event earnings retained once; actual themed merchandise proxy replaced rather than duplicated',()=>{
 const s=start('external');
 const normal=fixture(s,'family-event',18,true);
 assert.equal(normal.arena.event,'family');
 const a=settleTreasuryHome(s,normal.input,normal.arena,{kind:'legacy-proxy'});
 assert.ok(a);assert.equal(sums(a,'event-proxy'),normal.arena.returns);assert.equal(sums(a,'merchandise'),0);
 const round=Array.from({length:80},(_,i)=>i+1).find(r=>themeEligible('halloween',club.nation,'BSBL',1,r));
 assert.ok(round);
 const f={id:'themed-event',homeTeamId:club.id,awayTeamId:opponent.id,round};
 const g=runGate(f,1,club,opponent,18,1,0,'BSBL',.5,'halloween',4401);
 const booked=bookArenaNight(openingArena(),f,1,club,'halloween','BSBL');
 const ar=closeArenaNight(booked,f,1,club,'BSBL',4401,g.attendance,true).last;
 assert.equal(ar.event,'halloween');assert.ok(ar.returns>0);
 const b=settleTreasuryHome(s,{fixture:f,gate:g,grade:3,seed:4401,demand,staff:plan},ar,{kind:'legacy-proxy'});
 assert.ok(b);assert.equal(sums(b,'event-proxy'),0);assert.equal(sums(b,'merchandise'),0);assert.equal(sums(b,'event-cost'),ar.eventCost);
});
