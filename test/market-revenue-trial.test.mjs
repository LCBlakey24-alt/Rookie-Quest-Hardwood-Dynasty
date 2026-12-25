import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {enrollRevenueTrial,setRevenueDecision,signRevenueTrialPlayer,closeRevenueTrial,defaultRevenueDecision,revenueScenarioShares,settleRevenueCash,minimumEventStaff}=await vite.ssrLoadModule('/src/game/marketRevenueTrial.ts');
const {marketTrialFixtureMetadata,trialDemand}=await vite.ssrLoadModule('/src/game/marketTrialCareer.ts');
const {policyOffer}=await vite.ssrLoadModule('/src/game/marketFinancialPolicy.ts');
const {leagueKeys}=await vite.ssrLoadModule('/src/data/competitions.ts');
const input={optIn:'private-revenue-trial-v1',league:'BSBL',seed:1327,managedIndex:0};
const total=(rows,kind)=>rows.filter(r=>!kind||r.kind===kind).reduce((n,r)=>n+r.amount,0);
const attend=r=>r.gates.reduce((n,g)=>n+g.attendance,0);
const owner=s=>s.receipts[s.market.managedIndex];
test('all 17 evidenced or modeled commercial shares and separate nonnegative cash / unpaid obligations',()=>{
 assert.deepEqual(Object.keys(revenueScenarioShares).sort(),[...leagueKeys].sort());
 assert.ok(Object.values(revenueScenarioShares).every(p=>Object.values(p).reduce((n,v)=>n+v,0)===100));
 assert.deepEqual(settleRevenueCash(100,80,100,50,100,50),{payrollPaid:30,unpaidPayroll:70,unpaidOther:0,closingCash:0,requiredFunding:70,reserveCash:0,discretionaryCash:0});
 assert.deepEqual(settleRevenueCash(100,80,200,50,100,50),{payrollPaid:0,unpaidPayroll:100,unpaidOther:70,closingCash:0,requiredFunding:170,reserveCash:0,discretionaryCash:0});
 assert.deepEqual(settleRevenueCash(100,500,100,50,100,75),{payrollPaid:100,unpaidPayroll:0,unpaidOther:0,closingCash:350,requiredFunding:0,reserveCash:263,discretionaryCash:87});
 assert.throws(()=>enrollRevenueTrial({...input,optIn:'public'}));
 assert.throws(()=>enrollRevenueTrial({...input,league:'NABL'}));
 assert.throws(()=>enrollRevenueTrial({...input,decision:{...defaultRevenueDecision,ticketPercent:1000}}));
});
test('actual three league seasons, receipts reconcile precisely; no duplicate membership or collateral cap change',t=>{
 for(const league of ['BSBL','GBL','OPS']){
  const fresh=enrollRevenueTrial({...input,league}),before=JSON.stringify(fresh);
  const result=closeRevenueTrial(fresh);
  assert.equal(JSON.stringify(fresh),before);
  assert.ok(result.market.championId);assert.equal(result.market.phase,'offseason');
  assert.equal(closeRevenueTrial(result),result);
  assert.throws(()=>setRevenueDecision(result,defaultRevenueDecision));
  const metadata=marketTrialFixtureMetadata(result.market);
  for(const r of result.receipts){
   const home=[...result.market.games,...result.market.postseason].filter(g=>g.homeId===r.clubId&&!metadata.get(g.id).neutralVenue);
   assert.equal(r.gates.length,home.length);assert.deepEqual(new Set(r.gates.map(g=>g.fixtureId)),new Set(home.map(g=>g.id)));
   assert.equal(new Set(r.income.map(x=>x.id)).size,r.income.length);
   assert.equal(new Set(r.expenses.map(x=>x.id)).size,r.expenses.length);
   assert.equal(r.income.filter(x=>x.kind==='membership').length,1);
   assert.equal(total(r.income),r.revenue);
   assert.equal(total(r.expenses),r.operatingExpense+r.capitalExpense);
   assert.equal(r.payrollDue,r.payrollPaid+r.unpaidPayroll);
   assert.equal(r.closingCash,r.reserveCash+r.discretionaryCash);
   assert.equal(r.requiredFunding,r.unpaidOther+r.unpaidPayroll);
   assert.equal(r.operatingSurplus,r.revenue-r.operatingExpense-r.payrollDue);
   assert.equal(r.openingCapital+r.revenue,r.closingCash+r.operatingExpense+r.capitalExpense-r.unpaidOther+r.payrollPaid);
   assert.equal(r.payrollCeiling,fresh.market.clubs.find(c=>c.team.id===r.clubId).policy.annualLimit);
   assert.ok(r.closingCash>=0&&r.payrollPaid>=0);
   assert.ok(r.gates.every(g=>g.memberReserved+g.walkup<=g.seats&&g.attendance===g.memberAttending+g.walkup&&g.attendance<=g.interestedFans&&g.earned===g.walkup*g.price));
   assert.equal(total(r.income,'walkup'),r.gates.reduce((n,g)=>n+g.earned,0));
  }
  const r=owner(result);t.diagnostic(league+' model units: '+JSON.stringify({revenue:r.revenue,opx:r.operatingExpense,payroll:r.payrollDue,cash:r.closingCash,funding:r.requiredFunding,home:r.gates.length,attendance:attend(r)}));
 }
});
test('same actual game outcomes: price/demand tradeoff, marketing cost and excess capacity do not print money',t=>{
 const fresh=enrollRevenueTrial(input);
 const standard=closeRevenueTrial(fresh);
 const costly=closeRevenueTrial(setRevenueDecision(fresh,{...defaultRevenueDecision,ticketPercent:200}));
 const upgraded=closeRevenueTrial(setRevenueDecision(fresh,{...defaultRevenueDecision,ticketPercent:200,seatingTier:2}));
 const promoted=closeRevenueTrial(setRevenueDecision(fresh,{...defaultRevenueDecision,marketing:2,sponsor:'win-bonus'}));
 assert.deepEqual(costly.market.games,standard.market.games);assert.deepEqual(upgraded.market.postseason,standard.market.postseason);
 assert.deepEqual(promoted.market.games,standard.market.games);
 const a=owner(standard),b=owner(costly),c=owner(upgraded),d=owner(promoted);
 assert.ok(attend(b)<attend(a));assert.ok(c.gates.every((g,i)=>g.seats>b.gates[i].seats&&g.interestedFans===b.gates[i].interestedFans));
 assert.equal(attend(c),attend(b));assert.ok(c.capitalExpense>b.capitalExpense);
 assert.ok(total(d.expenses,'marketing')>0);assert.ok(attend(d)>=attend(a));
 assert.equal(total(a.income,'shared'),total(d.income,'shared'));
 assert.equal(total(a.income,'sponsor'),Math.round(a.expectedAnnualRevenue*revenueScenarioShares.BSBL.sponsor/100));
 assert.ok(total(d.income,'sponsor')>0);
 assert.equal(a.payrollCeiling,d.payrollCeiling);
 t.diagnostic('BSBL standard / premium / premium+seating crowd '+[a,b,c].map(attend).join('/')+'; commercial-only decisions preserve scores');
});

test('actual accepted preseason signing increases seasonal payroll obligation; wage rate never counted as earned income',t=>{
 const fresh=enrollRevenueTrial({...input,seed:120});
 const row=fresh.market.clubs[0];
 const candidate=fresh.market.market.find(a=>policyOffer(a.player,row.team,trialDemand(fresh.market,a.player.id),{policy:row.policy}).approved);
 assert.ok(candidate);
 const terms=trialDemand(fresh.market,candidate.player.id);
 const signed=signRevenueTrialPlayer(fresh,candidate.player.id,terms);
 const receipt=owner(closeRevenueTrial(signed));
 assert.equal(receipt.payrollDue,row.policy.openingPayroll+terms.annualWage);
 assert.equal(receipt.payrollDue,receipt.payrollPaid+receipt.unpaidPayroll);
 assert.equal(receipt.payrollCeiling,row.policy.annualLimit);
 t.diagnostic('Signed annual wage '+terms.annualWage+' included once in real season settlement');
});

test('existing venue evidence: free/shared and external-operator parking earn no club income; installed kiosk throughput and retail costs bounded',()=>{
 const base={venueClass:'regional',parkingSpaces:100,merchandise:'installed-kiosk'};
 const free=owner(closeRevenueTrial(enrollRevenueTrial({...input,venue:{...base,parking:'free-shared'}})));
 const external=owner(closeRevenueTrial(enrollRevenueTrial({...input,venue:{...base,parking:'external-operator'}})));
 const paid=owner(closeRevenueTrial(enrollRevenueTrial({...input,venue:{...base,parking:'club-paid'}})));
 assert.equal(total(free.income,'parking'),0);assert.equal(total(external.income,'parking'),0);
 assert.ok(total(paid.income,'parking')>0);assert.ok(total(paid.expenses,'parkingOps')>0);
 assert.ok(paid.gates.every(g=>g.parkedCars<=g.parkingSpaces&&g.merchandiseUnits<=g.merchandiseCapacity));
 assert.ok(total(paid.expenses,'retailStaff')>0);assert.ok(total(paid.income,'merchandising')>0);
 assert.throws(()=>enrollRevenueTrial({...input,venue:{...base,venueClass:'hall',parking:'club-paid'}}));
 assert.throws(()=>enrollRevenueTrial({...input,venue:{...base,parkingSpaces:999999,parking:'club-paid'}}));
});

test('venue staff costs remain obligatory and scale with forecast attendance, events and licensed operations',()=>{
 const low=minimumEventStaff(100,0,0,false),high=minimumEventStaff(1400,200,175,true);
 assert.ok(low.security>=2&&low.stewards>=2&&low.total>=7);
 assert.ok(high.total>low.total&&high.security>low.security&&high.retail>0&&high.parkingAttendants===2);
 const receipt=owner(closeRevenueTrial(enrollRevenueTrial(input)));
 assert.ok(total(receipt.expenses,'venueManagement')>0&&total(receipt.expenses,'eventStaff')>0);
 assert.ok(receipt.gates.every(g=>g.staff.security>=2&&g.staff.total>=7));
});
