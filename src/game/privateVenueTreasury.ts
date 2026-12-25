import { gateAmounts, normaliseGateReceipt, type GateReceipt } from './matchdayFinance';
import { events, type ArenaReceipt } from './arenaOperations';
import { isThemeNight } from './themeNights';
import { openingVenueCommercial, readVenueCommercial, venueCommercialAt, submitVenueCommercialProject,
 signVenueCommercialProject, orderVenueStock, settleVenueCommercialMatch, settleVenueShopOpening,
 reconcileVenueCommercialGate, type CommercialRights, type VenueCommercialState } from './venueCommercial';

/** Isolated successor trial. Not a CareerHistory migration or public caller.
 * Uses actual facility receipt rather than crediting independently spendable legacy balances.
 * Ledger integers are common fictional game-money units, NOT real annual club accounts. */
export const privateTreasuryRecipe='private-venue-treasury-v1' as const;
type ChargeKind='capital'|'inventory'|'gate-nonstaff'|'gate-proxy'|'event-staff'|'parking-ops'|'retail-ops'|'event-cost'|'payroll';
type IncomeKind='tickets'|'parking'|'merchandise'|'event-proxy'|'partner';
type Line={kind:ChargeKind|IncomeKind;direction:'income'|'expense';amount:number};
type Event={id:string;season:number;day:number;lines:Line[];baseStaffMemo:number;retailCogsMemo:number;retailLossMemo:number};
type PayrollClose={season:number;playerDue:number;staffDue:number;playerPaid:number;staffPaid:number;unpaid:number;closingCash:number};
export type TreasuryTrial={recipe:typeof privateTreasuryRecipe;clubId:string;season:number;day:number;openingCash:number;reserve:number;
 venue:VenueCommercialState;events:Event[];closed:PayrollClose[]};
const whole=(x:unknown,max=1_000_000_000):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=max;
const key=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=200;
const line=(kind:Line['kind'],direction:Line['direction'],amount:number):Line=>({kind,direction,amount});
export const treasuryCash=(s:TreasuryTrial)=>s.openingCash+s.events.reduce((sum,e)=>sum+e.lines.reduce((n,l)=>n+(l.direction==='income'?l.amount:-l.amount),0),0);
export const availableTreasuryCash=(s:TreasuryTrial)=>Math.max(0,treasuryCash(s)-s.reserve);
function valid(s:TreasuryTrial){
 return s?.recipe===privateTreasuryRecipe&&key(s.clubId)&&s.venue.clubId===s.clubId&&Boolean(readVenueCommercial(s.venue))&&
 whole(s.season,7000)&&s.season>0&&whole(s.day,4_000_000)&&whole(s.openingCash)&&whole(s.reserve)&&
 whole(treasuryCash(s))&&new Set(s.events.map(r=>r.id)).size===s.events.length&&s.events.every(r=>key(r.id)&&whole(r.season,7000)&&whole(r.day,4_000_000)&&
 r.lines.every(l=>whole(l.amount)&&['income','expense'].includes(l.direction)))&&new Set(s.closed.map(c=>c.season)).size===s.closed.length;
}
export function enrollTreasuryTrial(input:{optIn:typeof privateTreasuryRecipe;clubId:string;day:number;openingCash:number;reserve:number;rights:CommercialRights}):TreasuryTrial|undefined{
 if(input.optIn!==privateTreasuryRecipe||!whole(input.day,4_000_000)||!whole(input.openingCash)||!whole(input.reserve)||input.reserve>input.openingCash)return;
 const venue=openingVenueCommercial(input.clubId,input.rights);if(!venue)return;
 return {recipe:privateTreasuryRecipe,clubId:input.clubId,season:1,day:input.day,openingCash:input.openingCash,reserve:input.reserve,venue,events:[],closed:[]};
}
function active(s:TreasuryTrial){return valid(s)&&!s.closed.some(c=>c.season===s.season)}
export function advanceTreasuryDay(s:TreasuryTrial,day:number):TreasuryTrial|undefined{
 if(!active(s)||!whole(day,4_000_000)||day<s.day)return;
 const next={...s,day,venue:venueCommercialAt(s.venue,day)};return valid(next)?next:undefined;
}
function append(s:TreasuryTrial,venue:VenueCommercialState,id:string,lines:Line[],memo={baseStaffMemo:0,retailCogsMemo:0,retailLossMemo:0}):TreasuryTrial|undefined{
 if(!active(s)||s.events.some(e=>e.id===id))return;
 const next={...s,venue,events:[...s.events,{id,day:s.day,season:s.season,lines,...memo}]};return valid(next)?next:undefined;
}
export function submitTreasuryProject(s:TreasuryTrial,target:Parameters<typeof submitVenueCommercialProject>[1],grade:number,confidence:number){
 if(!active(s))return;
 const venue=submitVenueCommercialProject(s.venue,target,grade,s.day,confidence,availableTreasuryCash(s));return {...s,venue};
}
export function signTreasuryProject(s:TreasuryTrial,kind:Parameters<typeof signVenueCommercialProject>[1],grade:number){
 if(!active(s))return;
 const signed=signVenueCommercialProject(s.venue,kind,grade,s.day,availableTreasuryCash(s));if(!signed)return;
 return append(s,signed.state,'charge:'+signed.cashCharge.id,[line('capital','expense',signed.cashCharge.amount)]);
}
export function buyTreasuryStock(s:TreasuryTrial,grade:number,id:string,sku:Parameters<typeof orderVenueStock>[4],qty:number){
 if(!active(s))return;
 const order=orderVenueStock(s.venue,grade,s.day,id,sku,qty,availableTreasuryCash(s));if(!order)return;
 return append(s,order.state,'charge:'+order.cashCharge.id,[line('inventory','expense',order.cashCharge.amount)]);
}
type Match=Omit<Parameters<typeof settleVenueCommercialMatch>[1],'day'|'cashAvailable'|'existingEventMerchandiseProxy'|'replaceEventMerchandiseProxy'>;
/** Legacy costs combine payroll/contract shifts, lease and building overhead without itemization.
 * Retain that proxy OR replace it completely with explicit nonstaff evidence and actual quoted
 * contract labor. Never add the quoted staff memo to legacy costs. The explicit mode is private
 * until a trusted matchday cost producer captures separate expenses. */
type CostBasis={kind:'legacy-proxy'}|{kind:'explicit-nonstaff';amount:number};
export function settleTreasuryHome(s:TreasuryTrial,input:Match,arena:ArenaReceipt,basis:CostBasis){
 if(!active(s)||!normaliseGateReceipt(input.gate)||input.gate.season!==s.season||input.gate.clubId!==s.clubId||
 !arena||arena.season!==s.season||arena.fixtureId!==input.gate.fixtureId||arena.attendance!==input.gate.attendance||arena.seats!==input.gate.seats||
 !whole(arena.returns)||!whole(arena.partners??0)||!whole(arena.operations)||(!arena.event&&arena.returns!==0)||
 (arena.event&&!Object.hasOwn(events,arena.event))||(!['legacy-proxy','explicit-nonstaff'].includes(basis.kind))||
 (basis.kind==='explicit-nonstaff'&&!whole(basis.amount)))return;
 const theme=arena.event!==undefined&&isThemeNight(arena.event);
 // Ordinary event proxy bundles experiences other than merchandise; cannot safely replace it.
 const retainProxy=Boolean(arena.event&&!theme);
 const eventCost=arena.event?(theme?arena.eventCost:events[arena.event].cost):0;
 if(!whole(eventCost))return;
 const baseNonstaff=basis.kind==='legacy-proxy'?input.gate.costs:basis.amount;
 // Reserve not spendable for discretionary work; mandatory match obligations may use cash.
 const available=treasuryCash(s)-baseNonstaff-eventCost;if(available<0)return;
 const result=settleVenueCommercialMatch(s.venue,{...input,day:s.day,cashAvailable:available,
 existingEventMerchandiseProxy:retainProxy,...(!retainProxy&&{replaceEventMerchandiseProxy:true as const})});
 if(!result)return;
 const rr=reconcileVenueCommercialGate(input.gate,result.receipt);if(!rr)return;
 const lines=[line('tickets','income',gateAmounts(input.gate).income),
 line('parking','income',rr.parking.replacementRevenue),line('parking-ops','expense',rr.parking.operatingCost),
 line(basis.kind==='legacy-proxy'?'gate-proxy':'gate-nonstaff','expense',baseNonstaff),
 line('event-cost','expense',eventCost),line('partner','income',arena.partners??0)];
 if(basis.kind==='explicit-nonstaff')lines.push(line('event-staff','expense',rr.baseEventStaffCostMemo));
 if(rr.merchandise)lines.push(line('merchandise','income',rr.merchandise.replacementRevenue),line('retail-ops','expense',rr.merchandise.operatingCost));
 else if(retainProxy)lines.push(line('event-proxy','income',arena.returns));
 // No credit for arena.operations: it mixes concession cash estimates with nominal
 // camera/court/hoop/lighting asset benefits. No inventory COGS charged in cash again.
 return append(s,result.state,'fixture:'+result.receipt.id,lines,{baseStaffMemo:rr.baseEventStaffCostMemo,retailCogsMemo:rr.merchandise?.cogs??0,retailLossMemo:rr.merchandise?.shrinkage??0});
}
export function settleTreasuryShop(s:TreasuryTrial,input:Omit<Parameters<typeof settleVenueShopOpening>[1],'day'|'season'|'cashAvailable'>){
 if(!active(s))return;
 const result=settleVenueShopOpening(s.venue,{...input,season:s.season,day:s.day,cashAvailable:availableTreasuryCash(s)});
 if(!result?.receipt.retail)return;
 const r=result.receipt.retail;
 return append(s,result.state,'shop:'+result.receipt.id,[line('merchandise','income',r.clubRevenue),line('retail-ops','expense',r.operatingCost)],
 {baseStaffMemo:0,retailCogsMemo:r.cogs,retailLossMemo:r.shrinkageCost});
}
/** Actual cash payment from stated locked annual contract liabilities. Caller must use audited
 * contract registers; this trial cannot infer actual cash from a legacy closing wage rate. */
export function closeTreasurySeason(s:TreasuryTrial,due:{playerDue:number;staffDue:number}){
 if(!active(s)||!whole(due.playerDue)||!whole(due.staffDue))return;
 const cash=treasuryCash(s),playerPaid=Math.min(cash,due.playerDue),staffPaid=Math.min(cash-playerPaid,due.staffDue);
 const next=append(s,s.venue,'payroll:'+s.season,[line('payroll','expense',playerPaid),line('payroll','expense',staffPaid)]);
 if(!next)return;
 const close:PayrollClose={season:s.season,...due,playerPaid,staffPaid,unpaid:due.playerDue+due.staffDue-playerPaid-staffPaid,closingCash:treasuryCash(next)};
 return {...next,closed:[...s.closed,close]};
}
export function nextTreasurySeason(s:TreasuryTrial,day:number){
 const close=s.closed.at(-1);
 if(!valid(s)||close?.season!==s.season||close.unpaid!==0||!whole(day,4_000_000)||day<=s.day||s.season>=7000)return;
 return {...s,season:s.season+1,day,venue:venueCommercialAt(s.venue,day)};
}
