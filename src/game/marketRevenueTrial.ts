import {competitions,type LeagueKey} from '../data/competitions';
import {arenaCapacity,facilityPrice} from './arenaOperations';
import {seededDrawKey} from './competitionRules';
import {scenarioPayrollRegister} from './marketFinancialPolicy';
import {applyMarketTrial,enrollMarketTrial,marketTrialFixtureMetadata,type MarketTrial,supportedMarketTrialV2} from './marketTrialCareer';
import type {ContractTerms} from './freeAgents';

export const REVENUE_TRIAL_RECIPE='market-revenue-trial-v1' as const;
type Split={shared:number; sponsor:number; tickets:number; matchCommercial:number; otherCommercial:number};
/** Designed scenario shares, NOT reported club accounts, nor guaranteed real league distributions.
 * GBL's dominant sponsor / ticket proportions are informed by 2025–26 aggregate report.
 * NBA profile reflects greater centralized commercial exposure; actual payment distributions unknown. */
export const revenueScenarioShares:Record<LeagueKey,Split>={
 BSBL:{shared:8,sponsor:54,tickets:25,matchCommercial:10,otherCommercial:3},
 NABL:{shared:42,sponsor:19,tickets:22,matchCommercial:11,otherCommercial:6},
 IBL:{shared:15,sponsor:52,tickets:20,matchCommercial:8,otherCommercial:5},
 IB2:{shared:5,sponsor:58,tickets:24,matchCommercial:9,otherCommercial:4},
 ECL:{shared:12,sponsor:52,tickets:23,matchCommercial:9,otherCommercial:4},
 FPL:{shared:10,sponsor:49,tickets:24,matchCommercial:10,otherCommercial:7},
 GBL:{shared:5,sponsor:59,tickets:25,matchCommercial:7,otherCommercial:4},
 IPL:{shared:12,sponsor:49,tickets:25,matchCommercial:10,otherCommercial:4},
 TSL:{shared:10,sponsor:60,tickets:20,matchCommercial:7,otherCommercial:3},
 LPL:{shared:8,sponsor:57,tickets:23,matchCommercial:8,otherCommercial:4},
 HBL:{shared:12,sponsor:55,tickets:22,matchCommercial:8,otherCommercial:3},
 BPL:{shared:10,sponsor:58,tickets:20,matchCommercial:9,otherCommercial:3},
 APL:{shared:8,sponsor:55,tickets:24,matchCommercial:9,otherCommercial:4},
 OPS:{shared:14,sponsor:41,tickets:29,matchCommercial:12,otherCommercial:4},
 KPL:{shared:20,sponsor:45,tickets:22,matchCommercial:9,otherCommercial:4},
 CPL:{shared:22,sponsor:47,tickets:20,matchCommercial:8,otherCommercial:3},
 JPL:{shared:10,sponsor:46,tickets:23,matchCommercial:12,otherCommercial:9},
};
export type RevenueDecision={ticketPercent:number;seatingTier:1|2|3;memberships:boolean;marketing:0|1|2;sponsor:'guaranteed'|'win-bonus';reservePercent:25|50|75};
export const defaultRevenueDecision:RevenueDecision={ticketPercent:100,seatingTier:1,memberships:true,marketing:0,sponsor:'guaranteed',reservePercent:50};
export type VenueCommercialEvidence={venueClass:'hall'|'community'|'regional';parking:'none'|'free-shared'|'external-operator'|'shared-paid'|'club-paid';parkingSpaces:number;merchandise:'none'|'temporary-table'|'installed-kiosk'};
export const defaultVenueCommercial:VenueCommercialEvidence={venueClass:'hall',parking:'none',parkingSpaces:0,merchandise:'temporary-table'};
type Earned='shared'|'sponsor'|'membership'|'walkup'|'concessions'|'merchandising'|'otherCommercial'|'parking';
type Expense='fixedOperations'|'travelAndGame'|'venue'|'marketing'|'stockCost'|'capitalWorks'|'parkingOps'|'retailStaff'|'venueManagement'|'eventStaff';
type IncomeLedger={id:string;kind:Earned;amount:number};
type ExpenseLedger={id:string;kind:Expense;amount:number};
export type EventStaffPlan={security:number;stewards:number;ticketing:number;parkingAttendants:number;retail:number;concessions:number;cleaning:number;total:number};
/** Explicit fictional planning minima, not real-world safety/legal staffing advice. No cost-saving opt-out. */
export function minimumEventStaff(plannedAttendance:number,parkingSpaces:number,retailUnits:number,postseason:boolean):EventStaffPlan{
 if(![plannedAttendance,parkingSpaces,retailUnits].every(safe))throw Error('Invalid staffing inputs');
 const security=Math.max(2,Math.ceil(plannedAttendance/250)+(postseason?1:0)),stewards=Math.max(2,Math.ceil(plannedAttendance/120)),ticketing=Math.max(1,Math.ceil(plannedAttendance/400)),parkingAttendants=Math.ceil(parkingSpaces/100),retail=Math.ceil(retailUnits/35),concessions=Math.max(1,Math.ceil(plannedAttendance/350)),cleaning=Math.max(1,Math.ceil(plannedAttendance/300));
 return {security,stewards,ticketing,parkingAttendants,retail,concessions,cleaning,total:security+stewards+ticketing+parkingAttendants+retail+concessions+cleaning};
}
type Gate={fixtureId:string;referencePrice:number;price:number;seats:number;memberReserved:number;memberAttending:number;walkup:number;interestedFans:number;attendance:number;earned:number;priorForm:number;parkedCars:number;parkingSpaces:number;parkingIncome:number;merchandiseUnits:number;merchandiseCapacity:number;staff:EventStaffPlan};
export type RevenueReceipt={clubId:string;league:LeagueKey;season:number;currency:string;expectedAnnualRevenue:number;openingCapital:number;income:IncomeLedger[];expenses:ExpenseLedger[];gates:Gate[];
 revenue:number;operatingExpense:number;capitalExpense:number;payrollDue:number;payrollPaid:number;unpaidPayroll:number;unpaidOther:number;closingCash:number;requiredFunding:number;operatingSurplus:number;
 reserveCash:number;discretionaryCash:number;payrollCeiling:number;payrollCharge:number|null};
export type RevenueTrial={recipe:typeof REVENUE_TRIAL_RECIPE;market:MarketTrial;decision:RevenueDecision;venue:VenueCommercialEvidence;receipts?:RevenueReceipt[]};
const round=(n:number)=>Math.round(n);
const safe=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
const sum=(a:readonly {amount:number}[])=>a.reduce((n,x)=>n+x.amount,0);
function validDecision(d:RevenueDecision){
 return Number.isInteger(d.ticketPercent)&&d.ticketPercent>=50&&d.ticketPercent<=200&&[1,2,3].includes(d.seatingTier)&&typeof d.memberships==='boolean'&&
 [0,1,2].includes(d.marketing)&&['guaranteed','win-bonus'].includes(d.sponsor)&&[25,50,75].includes(d.reservePercent);
}
type Club=MarketTrial['clubs'][number];
/** Closing cash cannot be negative; unpaid obligations remain explicit liabilities. This is not a
 * solvency guarantee, does not fabricate financing, and never changes a registration cap. */
export function settleRevenueCash(openingCapital:number,revenue:number,operatingExpense:number,capitalExpense:number,payrollDue:number,reservePercent:25|50|75){
 if(![openingCapital,revenue,operatingExpense,capitalExpense,payrollDue].every(safe)||![25,50,75].includes(reservePercent))throw Error('Invalid cash obligations');
 const available=openingCapital+revenue,totalOther=operatingExpense+capitalExpense;
 if(!safe(available)||!safe(totalOther))throw Error('Unsafe cash total');
 const unpaidOther=Math.max(0,totalOther-available),payrollPaid=Math.min(payrollDue,Math.max(0,available-totalOther)),
 unpaidPayroll=payrollDue-payrollPaid,closingCash=Math.max(0,available-totalOther-payrollPaid),requiredFunding=unpaidOther+unpaidPayroll;
 const reserveCash=round(closingCash*reservePercent/100),discretionaryCash=closingCash-reserveCash;
 if(![unpaidOther,payrollPaid,unpaidPayroll,closingCash,requiredFunding,reserveCash,discretionaryCash].every(safe))throw Error('Invalid cash settlement');
 return {payrollPaid,unpaidPayroll,unpaidOther,closingCash,requiredFunding,reserveCash,discretionaryCash};
}
function sourceClub(m:MarketTrial,row:Club){
 const stock=competitions[m.league].teams.find(c=>c.id===row.sourceId);
 if(!stock)throw Error('Missing source club identity');
 return stock;
}
const amount=(annual:number,portion:number)=>round(annual*portion/100);
function validVenue(v:VenueCommercialEvidence,fanPool:number){
 return ['hall','community','regional'].includes(v.venueClass)&&['none','free-shared','external-operator','shared-paid','club-paid'].includes(v.parking)&&
  Number.isInteger(v.parkingSpaces)&&v.parkingSpaces>=0&&v.parkingSpaces<=Math.floor(fanPool/3)&&
  (v.parking==='none'?v.parkingSpaces===0:v.parkingSpaces>0)&&['none','temporary-table','installed-kiosk'].includes(v.merchandise)&&
  (v.merchandise!=='installed-kiosk'||v.venueClass==='regional');
}
function initialCapital(row:Club){return amount(row.policy.annualRevenue,12);}
function upFront(row:Club,d:RevenueDecision){
 return facilityPrice('seating',1,d.seatingTier)+amount(row.policy.annualRevenue,d.marketing);
}
export function enrollRevenueTrial(input:{optIn:'private-revenue-trial-v1';league:LeagueKey;seed:number;managedIndex:number;decision?:RevenueDecision;venue?:VenueCommercialEvidence}):RevenueTrial{
 if(input.optIn!=='private-revenue-trial-v1'||!supportedMarketTrialV2.includes(input.league as MarketTrial['league']))throw Error('Explicit supported revenue trial required');
 const market=enrollMarketTrial({optIn:'private-engine-trial-v2',league:input.league,seed:input.seed,managedIndex:input.managedIndex});
 const decision=input.decision??defaultRevenueDecision,venue=input.venue??defaultVenueCommercial,row=market.clubs[market.managedIndex];
 if(!validDecision(decision)||!validVenue(venue,arenaCapacity(sourceClub(market,row),market.league,1))||upFront(row,decision)>initialCapital(row))throw Error('Unfunded opening commercial decision');
 return {recipe:REVENUE_TRIAL_RECIPE,market,decision:{...decision},venue:{...venue}};
}
export function setRevenueDecision(s:RevenueTrial,d:RevenueDecision){
 if(s.recipe!==REVENUE_TRIAL_RECIPE||s.receipts||s.market.phase!=='preseason'||!validDecision(d)||upFront(s.market.clubs[s.market.managedIndex],d)>initialCapital(s.market.clubs[s.market.managedIndex]))
  throw Error('Commercial decision unsupported or unaffordable');
 return {...s,decision:{...d}};
}
export function signRevenueTrialPlayer(s:RevenueTrial,playerId:string,terms:ContractTerms){
 if(s.recipe!==REVENUE_TRIAL_RECIPE||s.receipts||s.market.phase!=='preseason')throw Error('Signing closed');
 return {...s,market:applyMarketTrial(s.market,{kind:'sign',playerId,terms})};
}
/** All revenue is reconstructed from actual native games, not a second addition of the annual forecast.
 * Source club identity preserved for capacity. Payroll is due for the entire controlled season because
 * this trial permits signed roster changes only before the season; no mid-season transfers. */
function receipt(m:MarketTrial,completed:MarketTrial,row:Club,d:RevenueDecision,permit:VenueCommercialEvidence,metadata:ReturnType<typeof marketTrialFixtureMetadata>):RevenueReceipt{
 const id=row.team.id,stock=sourceClub(m,row),profile=revenueScenarioShares[m.league],annual=row.policy.annualRevenue;
 const regular=completed.games.filter(g=>g.homeId===id||g.awayId===id);
 const postseason=(completed.postseason??[]).filter(g=>g.homeId===id||g.awayId===id);
 const games=[...regular,...postseason],homeRegular=regular.filter(g=>g.homeId===id&&metadata.get(g.id)?.neutralVenue===false).length;
 if(homeRegular<1||new Set(games.map(g=>g.id)).size!==games.length||regular.length<homeRegular)throw Error('Incomplete commercial season');
 const fanPool=arenaCapacity(stock,m.league,1),seats=arenaCapacity(stock,m.league,d.seatingTier);
 if(!validVenue(permit,fanPool))throw Error('Invalid installed venue commercial evidence');
 const referencePrice=Math.max(1,round(amount(annual,profile.tickets)/(homeRegular*fanPool*.78)));
 const price=Math.max(1,round(referencePrice*d.ticketPercent/100));
 const ratio=price/referencePrice;
 const membershipReserved=d.memberships?Math.min(seats,round(fanPool*clamp(.26*ratio**-.65,.09,.4))):0;
 const membershipPrice=round(price*homeRegular*.84);
 const income:IncomeLedger[]=[];
 const expenses:ExpenseLedger[]=[];
 const gates:Gate[]=[];
 const addIncome=(key:string,kind:Earned,n:number)=>{if(!safe(n))throw Error('Invalid earned receipt');income.push({id:key,kind,amount:n});};
 const addExpense=(key:string,kind:Expense,n:number)=>{if(!safe(n))throw Error('Invalid expense receipt');expenses.push({id:key,kind,amount:n});};
 // Forecast is only a modeled base for the fixed commercial obligations and a ticket/merch demand calibration.
 addIncome('shared','shared',amount(annual,profile.shared));
 addIncome('other-commercial','otherCommercial',amount(annual,profile.otherCommercial));
 const sponsorBase=amount(annual,profile.sponsor);
 addIncome('signed-sponsor','sponsor',d.sponsor==='guaranteed'?sponsorBase:round(sponsorBase*.75));
 addIncome('season-memberships','membership',membershipReserved*membershipPrice);
 const commercialPerFan=amount(annual,profile.matchCommercial)/(homeRegular*fanPool*.78);
 // Strip estimated stock COGS from non-player operations allowance before explicitly accounting stock costs.
 const baseOps=Math.max(0,row.policy.nonPlayerOperations-round(amount(annual,profile.matchCommercial)*.54));
 addExpense('fixed-operations','fixedOperations',round(baseOps*.50));
 addExpense('venue-management','venueManagement',round(baseOps*.10));
 addExpense('marketing','marketing',amount(annual,d.marketing));
 addExpense('seating-purchase','capitalWorks',facilityPrice('seating',1,d.seatingTier));
 const winTrail:boolean[]=[];
 const star=Math.max(...row.team.roster.map(p=>p.overall));
 for(const g of games){
  const won=g.winnerId===id;
  const priorForm=winTrail.length?winTrail.slice(-5).filter(Boolean).length/Math.min(winTrail.length,5):.5;
  const post=postseason.includes(g);
  if(d.sponsor==='win-bonus'&&won&&!post)addIncome('win:'+g.id,'sponsor',round(sponsorBase*.5/regular.length));
  const venue=metadata.get(g.id);if(!venue)throw Error('Missing match venue evidence');
  addExpense('game:'+g.id,'travelAndGame',round(baseOps*.20/regular.length*(venue.neutralVenue?1:g.homeId===id ? .75 : 1.25)));
  if(g.homeId===id&&!venue.neutralVenue){
   const opponent=m.clubs.find(c=>c.team.id===g.awayId);
   if(!opponent)throw Error('Missing opponent source');
   const rng=(key:string)=>seededDrawKey(m.seed+':'+m.season+':'+g.id+':'+id,key)/0xffffffff;
   // Existing fan pool stays independent of newly built capacity: better team, stars, marketing and form create interest.
   const demand=clamp((.78+(row.team.reputation-68)*.004+(opponent.team.reputation-68)*.002+(star-74)*.003+
    (priorForm-.5)*.22+d.marketing*.035+(post ? .10 : 0)+(rng('crowd')-.5)*.18)*ratio**-1.4,0,1.8);
   const reserved=post?0:membershipReserved;
   const memberAttending=Math.min(reserved,round(reserved*(.75+.24*rng('member-checkin'))));
   const interestedFans=Math.max(memberAttending,round(fanPool*demand));
   const walkup=Math.min(seats-reserved,Math.max(0,interestedFans-memberAttending));
   const attendance=memberAttending+walkup;
   const earned=walkup*price;
   addIncome('tickets:'+g.id,'walkup',earned);
   const gross=round(attendance*commercialPerFan*(.86+.28*rng('merch-concessions'))*(1+.08*d.marketing));
   const itemPrice=Math.max(1,round(referencePrice*.8));
   const merchandiseCapacity=permit.merchandise==='none'?0:round(fanPool*(permit.merchandise==='installed-kiosk' ? .24 : .09));
   const merchandiseUnits=Math.min(merchandiseCapacity,round(gross*.42/itemPrice));
   const merchandise=merchandiseUnits*itemPrice,concessions=round(gross*.58);
   addIncome('merch:'+g.id,'merchandising',merchandise);
   addIncome('concessions:'+g.id,'concessions',concessions);
   addExpense('stock:'+g.id,'stockCost',round(merchandise*.48+concessions*.58));

   const carShare=permit.venueClass==='hall' ? .42 : permit.venueClass==='community' ? .35 : .30;
   const parkingFee=Math.max(1,round(referencePrice*.2));
   const paid=permit.parking==='external-operator'||permit.parking==='club-paid'||permit.parking==='shared-paid';
   const willingness=paid?clamp(1-parkingFee/Math.max(1,referencePrice)*.7,.45,1):1;
   const parkedCars=Math.min(permit.parkingSpaces,round(attendance*carShare*(.82+.36*rng('travel-mode'))/2.3*willingness));
   const parkingShare=permit.parking==='club-paid'?1:permit.parking==='shared-paid' ? .5 : 0;
   const parkingIncome=round(parkedCars*parkingFee*parkingShare);
   if(parkingShare>0){addIncome('parking:'+g.id,'parking',parkingIncome);addExpense('parking-ops:'+g.id,'parkingOps',round(parkingIncome*.10+parkingFee*parkingShare));}
   // Plan staffing against forecast interest and capacity, not realized ticket receipts. Rates are fictional model units, not observed local wages.
   const plannedAttendance=Math.min(seats,Math.max(attendance,round(fanPool*.78)));
   const staff=minimumEventStaff(plannedAttendance,parkingShare>0?permit.parkingSpaces:0,merchandiseCapacity,post);
   const shiftCost=Math.max(1,round(baseOps*.10/homeRegular/Math.max(1,minimumEventStaff(fanPool,0,round(fanPool*.09),false).total)));
   addExpense('event-staff:'+g.id,'eventStaff',(staff.total-staff.retail)*shiftCost);
   if(staff.retail>0)addExpense('retail-staff:'+g.id,'retailStaff',staff.retail*shiftCost);
   addExpense('venue:'+g.id,'venue',round(baseOps*.10/homeRegular*(.65+.35*attendance/Math.max(1,fanPool))+.002*baseOps*Math.max(0,d.seatingTier-1)));
   gates.push({fixtureId:g.id,referencePrice,price,seats,memberReserved:reserved,memberAttending,walkup,interestedFans,attendance,earned,priorForm,parkedCars,parkingSpaces:permit.parkingSpaces,parkingIncome,merchandiseUnits,merchandiseCapacity,staff});
  }
  winTrail.push(won);
 }
 if(new Set(income.map(x=>x.id)).size!==income.length||new Set(expenses.map(x=>x.id)).size!==expenses.length)throw Error('Duplicate cash event');
 const payroll=scenarioPayrollRegister(row.team,row.policy).years[0];
 const revenue=sum(income),capitalExpense=sum(expenses.filter(e=>e.kind==='capitalWorks')),operatingExpense=sum(expenses)-capitalExpense;
 const openingCapital=initialCapital(row),cash=settleRevenueCash(openingCapital,revenue,operatingExpense,capitalExpense,payroll.cash,d.reservePercent);
 return {clubId:id,league:m.league,season:m.season,currency:row.policy.currency,expectedAnnualRevenue:annual,openingCapital,income,expenses,gates,revenue,operatingExpense,capitalExpense,
  payrollDue:payroll.cash,...cash,operatingSurplus:revenue-operatingExpense-payroll.cash,
  payrollCeiling:row.policy.annualLimit,payrollCharge:payroll.charge};
}
export function closeRevenueTrial(s:RevenueTrial):RevenueTrial{
 if(s.recipe!==REVENUE_TRIAL_RECIPE)throw Error('Not a revenue trial');
 if(s.receipts)return s;
 if(s.market.phase!=='preseason'||s.market.season!==1||!validDecision(s.decision)||upFront(s.market.clubs[s.market.managedIndex],s.decision)>initialCapital(s.market.clubs[s.market.managedIndex]))throw Error('Unsupported revenue opening');
 const completed=applyMarketTrial(applyMarketTrial(s.market,{kind:'regular-season'}),{kind:'postseason'});
 if(completed.phase!=='offseason'||!completed.championId)throw Error('Competition not complete');
 const metadata=marketTrialFixtureMetadata(completed);
 const receipts=s.market.clubs.map((row,i)=>receipt(s.market,completed,row,i===s.market.managedIndex?s.decision:defaultRevenueDecision,i===s.market.managedIndex?s.venue:defaultVenueCommercial,metadata));
 return {...s,market:completed,receipts};
}
