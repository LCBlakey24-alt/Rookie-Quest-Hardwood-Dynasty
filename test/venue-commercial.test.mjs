import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {createServer} from 'vite';
const v=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
 server:{middlewareMode:true,watch:null,ws:false}});
after(()=>v.close());
const mod=f=>v.ssrLoadModule('/src/'+f+'.ts');
const {
 openingVenueCommercial,readVenueCommercial,readVenueCommercials,venueCommercialAt,quoteVenueCommercial,
 submitVenueCommercialProject,signVenueCommercialProject,withdrawVenueCommercialProject,configureCommercialParking,configureCommercialRetail,
 orderVenueStock,preflightVenueCommercial,settleVenueCommercialMatch,settleVenueShopOpening,normaliseVenueRetailParkingReceipt,reconcileVenueCommercialGate,merchandise,
}=await mod('game/venueCommercial');
const {createEmptyCareerHistory}=await mod('types/careerSave');
const {makeLocalSeasonSave,encodeLocalSeasonSave,decodeLocalSeasonSave}=await mod('game/localSave');
const {defaultTactics}=await mod('game/tactics');
const {defaultRoutine}=await mod('game/managerRoutine');
const {competitions}=await mod('data/competitions');
const club=competitions.BSBL.teams[0],clubId=club.id;
const from=20000,until=21000;
const window={grantId:'fictional-lease-001',fromDay:from,untilDay:until};
const rights=(parking='controlled',retail='controlled')=>({
 parking:{...window,kind:parking,maxSpaces:parking==='external'?0:parking==='shared-free'?60:1200,
   shareBps:parking==='controlled'?10000:parking==='revenue-share'?4500:0,leasePerMatch:parking==='revenue-share'?85:0,
   clubSetsPrice:parking==='controlled'||parking==='revenue-share',...(['external','shared-free'].includes(parking)?{fixedPrice:0}:{})},
 retail:{...window,kind:retail,shareBps:retail==='controlled'?10000:retail==='revenue-share'?6000:0,leasePerOpening:retail==='none'?0:24,clubSetsPrices:retail!=='none'}
});
const opening=(p,r)=>openingVenueCommercial(clubId,rights(p,r));
const demand={carShareBps:7000,occupancy:2.2,reputation:75,form:60,marketing:50,eventRisk:'ordinary'};
const base={admissions:{payroll:6},steward:{payroll:12},security:{payroll:5},supervisor:{payroll:3},maintenance:{payroll:3}};
const commercialStaff={...base,parkingAttendant:{contracted:12},cashier:{contracted:6},retailManager:{payroll:1}};
const input=(id,day,grade=3,staff=commercialStaff,changes={})=>({
 fixture:{id,homeTeamId:clubId},gate:{season:1,fixtureId:id,clubId,price:18,opponent:'Fictional opponent',seats:2000,attendance:1200,costs:6000,parkingShare:50},
 grade,day,seed:4401,demand,staff,cashAvailable:100000,existingEventMerchandiseProxy:false,...changes
});
function install(state,target,grade=3,day=from){
 let next=submitVenueCommercialProject(state,target,grade,day,100,1000000);
 assert.equal(next.projects[target.kind].stage,'review');
 next=venueCommercialAt(next,day+7);assert.equal(next.projects[target.kind].stage,'approved');
 const signed=signVenueCommercialProject(next,target.kind,grade,day+7,1000000);
 assert.ok(signed&&signed.cashCharge.amount>0);assert.ok(readVenueCommercial(signed.state));
 assert.equal(signed.state.projects[target.kind].stage,'installing');
 const result=venueCommercialAt(signed.state,signed.state.projects[target.kind].deadline);
 assert.ok(readVenueCommercial(result));return result;
}

test('explicit shared-school and external municipal rights replace the legacy own-parking assumption with zero',()=>{
 for(const mode of ['shared-free','external']){
  const s=opening(mode,'none');assert.ok(readVenueCommercial(s));
  assert.equal(quoteVenueCommercial(s,{kind:'parking',tier:'small'},3,from),undefined);
  const match=input('home-'+mode,from),snapshot=JSON.stringify(match.gate);
  const event=settleVenueCommercialMatch(s,match);assert.ok(event);
  assert.equal(event.receipt.parking.kind,mode);
  assert.equal(event.receipt.parking.clubRevenue,0);
  assert.equal(event.receipt.parking.operatingCost,0);
  assert.equal(event.receipt.legacyParking,'replace');
  assert.equal(event.receipt.legacyRetail,'replace-proxy');
  assert.equal(event.receipt.retail,undefined);
  assert.equal(JSON.stringify(match.gate),snapshot);
  assert.ok(readVenueCommercial(event.state));
  assert.equal(settleVenueCommercialMatch(event.state,match),undefined);
  assert.equal(settleVenueCommercialMatch(event.state,input('different-id-same-day',from)),undefined);
  assert.equal(settleVenueCommercialMatch(s,{...match,fixture:{...match.fixture,neutralVenue:true}}),undefined);
  assert.equal(settleVenueCommercialMatch(s,{...match,gate:{...match.gate,fixtureId:'wrong'}}),undefined);
  assert.equal(settleVenueCommercialMatch(s,{...match,gate:{...match.gate,costs:0}}),undefined);
 }
});

test('board review, funding, grade, rights, installation date and atomic debit receipt are real guards',()=>{
 const s=opening();
 assert.equal(quoteVenueCommercial(s,{kind:'parking',tier:'garage'},1,from),undefined);
 assert.equal(quoteVenueCommercial(s,{kind:'retail',tier:'shop'},0,from),undefined);
 const low=submitVenueCommercialProject(s,{kind:'parking',tier:'small'},2,from,10,1000000);
 assert.equal(venueCommercialAt(low,from+7).projects.parking.stage,'declined');
 const broke=submitVenueCommercialProject(s,{kind:'parking',tier:'small'},2,from,100,0);
 assert.equal(venueCommercialAt(broke,from+7).projects.parking.stage,'declined');
 let review=submitVenueCommercialProject(s,{kind:'parking',tier:'small'},2,from,100,1000000);
 assert.equal(review.parking,undefined);
 assert.equal(signVenueCommercialProject(review,'parking',2,from,1000000),undefined);
 assert.equal(venueCommercialAt(review,from+6).projects.parking.stage,'review');
 review=venueCommercialAt(review,from+7);
 assert.equal(signVenueCommercialProject(review,'parking',2,from+7,100),undefined);
 const signed=signVenueCommercialProject(review,'parking',2,from+7,1000000);
 assert.equal(signed.cashCharge.amount,12500);
 assert.equal(venueCommercialAt(signed.state,from+34).parking,undefined);
 assert.equal(signVenueCommercialProject(signed.state,'parking',2,from+7,1000000),undefined);
 assert.equal(withdrawVenueCommercialProject(signed.state,'parking'),signed.state);
 const before=settleVenueCommercialMatch(signed.state,input('pending-lot',from+34,2));
 assert.equal(before.receipt.parking.vehicles,0);
 const installed=venueCommercialAt(before.state,from+35);
 assert.equal(installed.parking.installedDay,from+35);
 assert.equal(installed.cashCharges.length,1);
 assert.ok(readVenueCommercial(installed));
 assert.equal(readVenueCommercial({...installed,cashCharges:[]}),undefined);
 const advanced=install(installed,{kind:'parking',tier:'expanded'},2,from+35);
 assert.equal(advanced.parking.tier,'expanded');
 assert.equal(advanced.cashCharges.reduce((n,c)=>n+c.amount,0),52000);
 assert.ok(readVenueCommercial(advanced));
});

test('parking price and mode change demand, not attendance; reserve accessible/staff bays before prepaid and day-of sale',()=>{
 let s=install(opening('revenue-share'),{kind:'parking',tier:'small'});
 const day=from+80;
 const free=configureCommercialParking(s,3,day,{price:0,accessible:10,staff:12,prepaidBps:7000});
 assert.notEqual(free,s);
 assert.equal(configureCommercialParking(s,3,day,{price:6,accessible:0,staff:0,prepaidBps:7000}),s);
 const cheap=settleVenueCommercialMatch(free,input('parking-test',day));
 const expensive=settleVenueCommercialMatch(configureCommercialParking(s,3,day,{price:35,accessible:10,staff:12,prepaidBps:7000}),input('parking-test',day));
 assert.equal(cheap.receipt.attendance,expensive.receipt.attendance);
 assert.ok(cheap.receipt.parking.demand>expensive.receipt.parking.demand);
 const p=expensive.receipt.parking;
 assert.equal(p.sellable,98);assert.ok(p.vehicles<=98);
 assert.equal(p.prepaid+p.dayOf,p.vehicles);
 assert.equal(p.clubRevenue,Math.floor(p.gross*.45));
 assert.ok(cheap.receipt.parking.operatingCost>0&&cheap.receipt.parking.clubRevenue===0);
 assert.ok(expensive.receipt.parking.fanPressure>cheap.receipt.parking.fanPressure);
 const replay=settleVenueCommercialMatch(configureCommercialParking(s,3,day,{price:35,accessible:10,staff:12,prepaidBps:7000}),input('parking-test',day));
 assert.deepEqual(replay,expensive);
 assert.equal(normaliseVenueRetailParkingReceipt({...expensive.receipt,parking:{...p,vehicles:p.sellable+1}}),undefined);
});

test('staffed opening gate protects game and commercial areas, volunteers are not fake security, wages not billed twice',()=>{
 const s=install(install(opening(),{kind:'parking',tier:'small'}),{kind:'retail',tier:'table'});
 const day=from+90;
 const understaff=preflightVenueCommercial(s,3,day,1200,demand,{...base,security:{payroll:1}},10000);
 assert.ok(understaff.maxSupportedAttendance<1200&&!understaff.gameOpen);
 assert.equal(settleVenueCommercialMatch(s,input('unsafe',day,3,{...base,security:{payroll:1}})),undefined);
 assert.equal(preflightVenueCommercial(s,0,day,500,demand,{...base,security:{volunteer:4}},10000),undefined);
 const noOutletStaff=settleVenueCommercialMatch(s,input('short-outlet',day,3,base));
 assert.equal(noOutletStaff.receipt.parking.vehicles,0);assert.equal(noOutletStaff.receipt.retail,undefined);
 const contracted={...commercialStaff,security:{contracted:5}};
 const e=settleVenueCommercialMatch(s,input('staffed',day,3,contracted));
 assert.ok(e.receipt.baseEventStaffCost>0);
 assert.equal(e.receipt.commercialCash,e.receipt.parking.clubRevenue-e.receipt.parking.operatingCost+
    (e.receipt.retail?.clubRevenue??0)-(e.receipt.retail?.operatingCost??0));
 assert.equal(e.receipt.commercialContribution,e.receipt.commercialCash-(e.receipt.retail?.cogs??0)-(e.receipt.retail?.shrinkageCost??0));
 const noFunds=preflightVenueCommercial(s,3,day,1200,demand,contracted,0);
 assert.equal(noFunds.gameOpen,false);
});

test('temporary retail genuinely orders and receives stock; actual sales, cost and shrinkage reconcile; no double event merchandise',()=>{
 let s=install(opening('shared-free','revenue-share'),{kind:'retail',tier:'table'},0);
 const order=orderVenueStock(s,0,from+11,'stock-order-1','jersey',200,10000);
 assert.equal(order.cashCharge.amount,200*merchandise.jersey.cost);
 assert.equal(order.state.stock.jersey,0);
 assert.equal(orderVenueStock(order.state,0,from+11,'stock-order-1','jersey',20,10000),undefined);
 assert.equal(orderVenueStock(order.state,0,from+11,'stock-overflow','jersey',101,10000),undefined);
 s=venueCommercialAt(order.state,from+18);
 assert.equal(s.stock.jersey,200);assert.equal(venueCommercialAt(s,from+40).stock.jersey,200);
 const staff={...base,cashier:{volunteer:1}};
 const event=settleVenueCommercialMatch(s,input('retail-first',from+18,0,staff));
 assert.ok(event.receipt.retail);
 const sales=event.receipt.retail,jersey=sales.sales.find(x=>x.sku==='jersey');
 assert.ok(jersey.quantity>0);
 assert.equal(event.state.stock.jersey,200-jersey.quantity-jersey.shrinkage);
 assert.equal(sales.cogs,jersey.quantity*jersey.unitCost);
 assert.equal(sales.shrinkageCost,jersey.shrinkage*jersey.unitCost);
 assert.equal(sales.clubRevenue,Math.floor(sales.gross*.6));
 const replacement=reconcileVenueCommercialGate(input('retail-first',from+18,0,staff).gate,event.receipt);
 assert.deepEqual(replacement.merchandise,{replacementRevenue:sales.clubRevenue,operatingCost:sales.operatingCost,cogs:sales.cogs,shrinkage:sales.shrinkageCost});
 assert.ok(readVenueCommercial(event.state));
 assert.equal(readVenueCommercial({...event.state,stock:{...event.state.stock,jersey:300}}),undefined);
 const proxy=settleVenueCommercialMatch(s,input('theme-event',from+18,0,staff,{existingEventMerchandiseProxy:true}));
 assert.equal(proxy.receipt.legacyRetail,'retained-event-proxy');
 assert.equal(proxy.receipt.retail,undefined);assert.equal(proxy.state.stock.jersey,s.stock.jersey);
 const explicit=settleVenueCommercialMatch(s,input('theme-event',from+18,0,staff,{existingEventMerchandiseProxy:true,replaceEventMerchandiseProxy:true}));
 assert.equal(explicit.receipt.legacyRetail,'replace-proxy');assert.ok(explicit.receipt.retail);
 // A stock-out still incurs staffed opening cost, and shelf inventory is not created by demand.
 const empty=settleVenueCommercialMatch(install(opening('shared-free'),{kind:'retail',tier:'table'},0),input('no-stock',from+18,0,staff));
 assert.equal(empty.receipt.retail.gross,0);assert.ok(empty.receipt.commercialContribution<0);
});

test('permanent shop opens only authorised offdays, reserves separate operations and retains real ledger through native save; old career untouched',()=>{
 let s=install(opening('controlled','controlled'),{kind:'retail',tier:'shop'},3);
 const day=from+100;
 s=configureCommercialRetail(s,3,day,{prices:{...s.retail.prices},weekdays:[0,1,2,3,4,5,6],openingHours:6});
 s=orderVenueStock(s,3,day,'shop-stock','cap',120,10000).state;
 s=venueCommercialAt(s,day+7);
 const settings={season:1,day:day+7,grade:3,seed:91,demand,staff:commercialStaff,cashAvailable:10000,fixturesToday:[]};
 const openingReceipt=settleVenueShopOpening(s,settings);assert.ok(openingReceipt);
 assert.equal(openingReceipt.receipt.source,'shop-opening');
 assert.equal(openingReceipt.receipt.fixtureId,undefined);
 assert.equal(openingReceipt.receipt.parking,undefined);
 assert.equal(openingReceipt.receipt.legacyParking,'not-applicable');
 assert.equal(settleVenueShopOpening(openingReceipt.state,settings),undefined);
 assert.equal(settleVenueShopOpening(s,{...settings,fixturesToday:[{homeTeamId:clubId,awayTeamId:'rival'}]}),undefined);
 assert.equal(settleVenueShopOpening(s,{...settings,staff:{cashier:{payroll:5}}}),undefined);
 const history=createEmptyCareerHistory();
 const save=h=>decodeLocalSeasonSave(encodeLocalSeasonSave(makeLocalSeasonSave([],defaultTactics,[],clubId,'Balanced',null,club,[],[],42,0,
  {currentSeason:1,careerPhase:'Regular Season',careerHistory:h},defaultRoutine)));
 const old=save(history);assert.equal(old.careerHistory.venueCommercials,undefined);
 const next=save({...history,venueCommercials:{[clubId]:openingReceipt.state}});assert.deepEqual(readVenueCommercials(next.careerHistory.venueCommercials)[clubId],openingReceipt.state);
 assert.deepEqual(readVenueCommercials({[clubId]:{...openingReceipt.state,receipts:[openingReceipt.receipt,openingReceipt.receipt]},bad:null}),{});
});

test('operator-controlled pricing is not silently handed to the manager',()=>{
 const own=rights('revenue-share','revenue-share');
 const locked={...own,parking:{...own.parking,clubSetsPrice:false,fixedPrice:9},retail:{...own.retail,clubSetsPrices:false}};
 let s=openingVenueCommercial(clubId,locked);
 s=install(install(s,{kind:'parking',tier:'small'}),{kind:'retail',tier:'table'});
 const day=from+100;
 assert.equal(s.parking.price,9);
 assert.equal(configureCommercialParking(s,3,day,{price:14,accessible:10,staff:10,prepaidBps:5000}),s);
 assert.equal(configureCommercialRetail(s,3,day,{prices:{...s.retail.prices,jersey:99},weekdays:[1],openingHours:6}),s);
 assert.equal(preflightVenueCommercial(s,3,day,0,demand,{},100000).gameOpen,false);
});


test('match settlement boundary replaces legacy parking, separates retail cash and P&L, and checks exact gate identity',()=>{
 const match=input('replacement-test',from);
 const event=settleVenueCommercialMatch(opening('external','none'),match);
 assert.ok(event); const a=reconcileVenueCommercialGate(match.gate,event.receipt);
 assert.ok(a);assert.equal(a.parking.legacyRevenue,720);assert.equal(a.parking.replacementRevenue,0);
 assert.equal(a.parking.cashDelta,-720);assert.equal(a.merchandise.replacementRevenue,0);
 assert.equal(reconcileVenueCommercialGate({...match.gate,fixtureId:'other'},event.receipt),undefined);
 assert.equal(reconcileVenueCommercialGate({...match.gate,attendance:1199},event.receipt),undefined);
 assert.equal(reconcileVenueCommercialGate(match.gate,{...event.receipt,commercialCash:1}),undefined);
 const keep=settleVenueCommercialMatch(opening('external','none'),{...match,existingEventMerchandiseProxy:undefined});
 assert.equal(keep.receipt.legacyRetail,'retained-event-proxy');assert.equal(reconcileVenueCommercialGate(match.gate,keep.receipt).merchandise,undefined);
 assert.equal(normaliseVenueRetailParkingReceipt({...keep.receipt,legacyRetail:'not-applicable'}),undefined);
});
test('expiry and a lower venue grade do not activate a purchased but unavailable commercial facility',()=>{
 const own=rights('controlled','controlled');
 const exp={parking:{...own.parking,untilDay:from+110},retail:{...own.retail,untilDay:from+110}};
 let s=install(install(openingVenueCommercial(clubId,exp),{kind:'parking',tier:'small'}),{kind:'retail',tier:'table'});
 const on=settleVenueCommercialMatch(s,input('last-rights-day',from+110));
 const off=settleVenueCommercialMatch(s,input('rights-expired',from+111));
 assert.ok(on.receipt.parking.vehicles>0);assert.equal(off.receipt.parking.vehicles,0);
 assert.equal(off.receipt.parking.clubRevenue,0);assert.equal(off.receipt.retail,undefined);
 assert.equal(orderVenueStock(s,3,from+111,'expired-stock','cap',5,10000),undefined);
 assert.equal(quoteVenueCommercial(s,{kind:'parking',tier:'small'},3,from+111),undefined);
 const lower=settleVenueCommercialMatch(s,input('no-eligible-lot',from+105,0));
 assert.equal(lower.receipt.parking.vehicles,0);
 assert.ok(lower.receipt.retail,'temporary table can fit at hall level');
});
