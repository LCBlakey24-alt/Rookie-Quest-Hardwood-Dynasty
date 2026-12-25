import { seededDrawKey } from './competitionRules';
import { gateAmounts, normaliseGateReceipt, type GateReceipt } from './matchdayFinance';
import type { Fixture } from '../types/basketball';

export const commercialVenueVersion=1 as const;
type Grade=0|1|2|3|4;
type Window={ grantId:string;fromDay:number;untilDay:number };
export type ParkingRights=Window&{
  kind:'shared-free'|'external'|'revenue-share'|'controlled';maxSpaces:number;shareBps:number;leasePerMatch:number;
  clubSetsPrice:boolean;fixedPrice?:number;
};
export type RetailRights=Window&{kind:'none'|'revenue-share'|'controlled';shareBps:number;leasePerOpening:number;clubSetsPrices:boolean};
export type CommercialRights={parking:ParkingRights;retail:RetailRights};

/** Original fictional game base-unit prices and capacities, NOT local regulations or real quotes. */
export const parkingPackages={
  small:{label:'Marked small lot',grade:1,spaces:120,cost:12500,days:28},
  expanded:{label:'Expanded controlled lot',grade:2,spaces:350,cost:52000,days:70},
  garage:{label:'Multi-level parking garage',grade:3,spaces:1200,cost:235000,days:224},
  largeGarage:{label:'Major multi-level garage',grade:4,spaces:2500,cost:420000,days:315},
} as const;
export const retailPackages={
  table:{label:'Temporary merchandise table',grade:0,capacity:80,stock:300,cost:680,days:4},
  kiosk:{label:'Permanent concourse kiosk',grade:1,capacity:250,stock:1200,cost:14500,days:28},
  shop:{label:'Permanent team shop',grade:3,capacity:650,stock:4500,cost:84000,days:84},
} as const;
export const merchandise={
  jersey:{label:'Fictional team jersey',cost:24,price:55,weight:.23},
  scarf:{label:'Club scarf',cost:7,price:17,weight:.20},
  cap:{label:'Club cap',cost:9,price:22,weight:.19},
  ball:{label:'Club basketball',cost:13,price:32,weight:.13},
  souvenir:{label:'Match souvenir',cost:3,price:8,weight:.25},
} as const;
type ParkingPackage=keyof typeof parkingPackages;
type RetailPackage=keyof typeof retailPackages;
type Sku=keyof typeof merchandise;
type Target={kind:'parking';tier:ParkingPackage}|{kind:'retail';tier:RetailPackage};
type Project=Target&{stage:'review'|'approved'|'declined'|'installing';deadline:number;cost:number;days:number;decision:'approved'|'funds'|'confidence'};
type ParkingInstallation={tier:ParkingPackage;installedDay:number;accessible:number;staff:number;price:number;prepaidBps:number};
type RetailInstallation={tier:RetailPackage;installedDay:number;prices:Record<Sku,number>;weekdays:number[];openingHours:number};
type StockOrder={id:string;sku:Sku;quantity:number;day:number;readyDay:number;cost:number;delivered:boolean};
type CashCharge={id:string;day:number;kind:'capital'|'inventory';amount:number};
export type VenueStaffRole=keyof typeof venueStaffRoles;
export const venueStaffRoles={
  admissions:{hourly:13,volunteer:true},steward:{hourly:15,volunteer:true},
  security:{hourly:20,volunteer:false},supervisor:{hourly:23,volunteer:false},
  maintenance:{hourly:14,volunteer:true},parkingAttendant:{hourly:14,volunteer:true},
  cashier:{hourly:13,volunteer:true},retailManager:{hourly:21,volunteer:false},
} as const;
export type VenueStaffPlan=Partial<Record<VenueStaffRole,{payroll?:number;contracted?:number;volunteer?:number}>>;
export type CommercialDemand={carShareBps:number;occupancy:number;reputation:number;form:number;marketing:number;eventRisk:'ordinary'|'elevated'};
type ParkingReceipt={kind:ParkingRights['kind'];spaces:number;accessible:number;staff:number;sellable:number;demand:number;
  vehicles:number;prepaid:number;dayOf:number;price:number;shareBps:number;gross:number;clubRevenue:number;operatingCost:number;fanPressure:number};
type Sale={sku:Sku;quantity:number;demand:number;price:number;unitCost:number;shrinkage:number};
type RetailReceipt={tier:RetailPackage;sales:Sale[];gross:number;shareBps:number;clubRevenue:number;cogs:number;shrinkageCost:number;operatingCost:number};
export type VenueRetailParkingReceipt={version:1;id:string;clubId:string;season:number;day:number;source:'home-match'|'shop-opening';
  fixtureId?:string;attendance?:number;parking?:ParkingReceipt;retail?:RetailReceipt;
  legacyParking:'replace'|'not-applicable';legacyRetail:'replace-proxy'|'retained-event-proxy'|'not-applicable';
  /** Visibility only: these contract shifts may already be included in the old gate-cost proxy. */
  baseEventStaffCost:number;
  /** Cash excludes inventory COGS because purchased stock has already been paid for. */
  commercialCash:number;commercialContribution:number;
};
export type VenueCommercialState={version:1;clubId:string;rights:CommercialRights;parking?:ParkingInstallation;retail?:RetailInstallation;
  projects:Partial<Record<Target['kind'],Project>>;stock:Record<Sku,number>;orders:StockOrder[];cashCharges:CashCharge[];receipts:VenueRetailParkingReceipt[]};
const skus=Object.keys(merchandise) as Sku[];
const roles=Object.keys(venueStaffRoles) as VenueStaffRole[];
const pk=Object.keys(parkingPackages) as ParkingPackage[];
const rk=Object.keys(retailPackages) as RetailPackage[];
const int=(n:unknown,min=0,max=1_000_000):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const text=(s:unknown):s is string=>typeof s==='string'&&s.length>0&&s.length<=160;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const dayOk=(n:unknown):n is number=>int(n,0,4_000_000);
const gradeOk=(n:unknown):n is Grade=>int(n,0,4);
const active=(right:Window,day:number)=>day>=right.fromDay&&day<=right.untilDay;
const grossShare=(gross:number,bps:number)=>Math.floor(gross*bps/10_000);
const emptyStock=()=>Object.fromEntries(skus.map(sku=>[sku,0])) as Record<Sku,number>;
const defaultPrices=()=>Object.fromEntries(skus.map(sku=>[sku,merchandise[sku].price])) as Record<Sku,number>;
const idFor=(clubId:string,season:number,fixtureId:string)=>`commercial-v1:${clubId}:${season}:${fixtureId}`;
function validWindow(x:unknown):x is Window{
  return object(x)&&text(x.grantId)&&dayOk(x.fromDay)&&dayOk(x.untilDay)&&x.untilDay>=x.fromDay;
}
function validParkingRights(x:unknown):x is ParkingRights{
  if(!validWindow(x))return false;
  const p=x as ParkingRights;
  if(!['shared-free','external','revenue-share','controlled'].includes(p.kind)||!int(p.maxSpaces,0,2500)||!int(p.shareBps,0,10000)||!int(p.leasePerMatch,0,100_000)
    ||typeof p.clubSetsPrice!=='boolean'||(p.clubSetsPrice?p.fixedPrice!==undefined:!int(p.fixedPrice,0,40)))return false;
  return p.kind==='external'?p.maxSpaces===0&&p.shareBps===0&&p.leasePerMatch===0&&!p.clubSetsPrice&&p.fixedPrice===0
    :p.kind==='shared-free'?p.shareBps===0&&p.leasePerMatch===0&&!p.clubSetsPrice&&p.fixedPrice===0
    :p.maxSpaces>0&&(p.kind==='controlled'?p.shareBps===10000:p.shareBps>0&&p.shareBps<10000);
}
function validRetailRights(x:unknown):x is RetailRights{
  if(!validWindow(x))return false;
  const r=x as RetailRights;
  return ['none','revenue-share','controlled'].includes(r.kind)&&int(r.shareBps,0,10000)&&int(r.leasePerOpening,0,100_000)&&typeof r.clubSetsPrices==='boolean'
    &&(r.kind==='none'?r.shareBps===0&&r.leasePerOpening===0&&!r.clubSetsPrices:r.kind==='controlled'?r.shareBps===10000:r.shareBps>0&&r.shareBps<10000);
}
function validRights(x:unknown):x is CommercialRights{
  return object(x)&&validParkingRights(x.parking)&&validRetailRights(x.retail);
}
export function openingVenueCommercial(clubId:string,rights:CommercialRights):VenueCommercialState|undefined{
  if(!text(clubId)||!validRights(rights))return;
  return {version:1,clubId,rights:{parking:{...rights.parking},retail:{...rights.retail}},projects:{},stock:emptyStock(),orders:[],cashCharges:[],receipts:[]};
}
function parkingSpaces(state:VenueCommercialState,grade:number,day:number){
  const right=state.rights.parking;
  if(!active(right,day)||right.kind==='external')return 0;
  if(right.kind==='shared-free')return right.maxSpaces;
  const p=state.parking&&parkingPackages[state.parking.tier];
  return p&&p.grade<=grade&&state.parking!.installedDay<=day?Math.min(p.spaces,right.maxSpaces):0;
}
function retailInstalled(state:VenueCommercialState,grade:number,day:number){
  const r=state.retail&&retailPackages[state.retail.tier];
  return !!(r&&r.grade<=grade&&state.retail!.installedDay<=day&&state.rights.retail.kind!=='none'&&active(state.rights.retail,day));
}
function validParkingReceipt(p:unknown):p is ParkingReceipt{
  if(!object(p))return false;
  const row=p as unknown as ParkingReceipt;
  return ['shared-free','external','revenue-share','controlled'].includes(row.kind)&&
    [row.spaces,row.accessible,row.staff,row.sellable,row.demand,row.vehicles,row.prepaid,row.dayOf,row.price,row.shareBps,row.gross,row.clubRevenue,row.operatingCost,row.fanPressure].every(n=>int(n,0,1_000_000_000))
    &&row.accessible+row.staff<=row.spaces&&row.sellable===row.spaces-row.accessible-row.staff
    &&row.vehicles<=Math.min(row.sellable,row.demand)&&row.prepaid+row.dayOf===row.vehicles
    &&row.shareBps<=10000&&row.fanPressure<=100&&row.price<=40&&row.gross===row.price*row.vehicles
    &&row.clubRevenue===grossShare(row.gross,row.shareBps)
    &&((row.kind==='external'||row.kind==='shared-free')?row.price===0&&row.clubRevenue===0&&row.shareBps===0&&row.operatingCost===0:row.kind==='controlled'?row.shareBps===10000:row.shareBps>0&&row.shareBps<10000);
}
function validRetailReceipt(v:unknown):v is RetailReceipt{
  if(!object(v))return false;
  const r=v as unknown as RetailReceipt;
  if(!rk.includes(r.tier)||!Array.isArray(r.sales)||r.sales.length!==skus.length||!int(r.shareBps,1,10000)||
    ![r.gross,r.clubRevenue,r.cogs,r.shrinkageCost,r.operatingCost].every(n=>int(n,0,1_000_000_000)))return false;
  for(const s of r.sales)if(!s||!skus.includes(s.sku)||s.unitCost!==merchandise[s.sku].cost||!int(s.price,1,200)||
    ![s.quantity,s.demand,s.shrinkage].every(n=>int(n,0,1_000_000))||s.quantity>s.demand)return false;
  return new Set(r.sales.map(s=>s.sku)).size===skus.length&&r.sales.reduce((n,s)=>n+s.quantity,0)<=retailPackages[r.tier].capacity
    &&r.gross===r.sales.reduce((n,s)=>n+s.quantity*s.price,0)&&r.clubRevenue===grossShare(r.gross,r.shareBps)
    &&r.cogs===r.sales.reduce((n,s)=>n+s.quantity*s.unitCost,0)&&r.shrinkageCost===r.sales.reduce((n,s)=>n+s.shrinkage*s.unitCost,0);
}
export function normaliseVenueRetailParkingReceipt(v:unknown):VenueRetailParkingReceipt|undefined{
  if(!object(v))return;
  const r=v as unknown as VenueRetailParkingReceipt;
  if(r.version!==1||!text(r.clubId)||!int(r.season,1,7000)||!dayOk(r.day)||!int(r.baseEventStaffCost,0,1_000_000_000)
    ||!['home-match','shop-opening'].includes(r.source)||!['replace-proxy','retained-event-proxy','not-applicable'].includes(r.legacyRetail)
    ||r.parking!==undefined&&!validParkingReceipt(r.parking)||r.retail!==undefined&&!validRetailReceipt(r.retail))return;
  if(r.source==='home-match'){
    if(!text(r.fixtureId)||r.id!==idFor(r.clubId,r.season,r.fixtureId)||!int(r.attendance,0,100_000)||r.legacyParking!=='replace'||r.legacyRetail==='not-applicable'||!r.parking)return;
  }else if(r.fixtureId!==undefined||r.attendance!==undefined||r.parking!==undefined||r.baseEventStaffCost!==0||
    r.id!==idFor(r.clubId,r.season,`shop-${r.day}`)||r.legacyParking!=='not-applicable'||!r.retail)return;
  if(r.source==='home-match'&&r.retail&&r.legacyRetail!=='replace-proxy'||r.source==='shop-opening'&&r.legacyRetail!=='not-applicable')return;
  const cash=(r.parking?.clubRevenue??0)-(r.parking?.operatingCost??0)+(r.retail?.clubRevenue??0)-(r.retail?.operatingCost??0);
  return r.commercialCash===cash&&r.commercialContribution===cash-(r.retail?.cogs??0)-(r.retail?.shrinkageCost??0)?r:undefined;
}
/** A read-only reconciliation boundary: no ledger or balance writes. Parking REPLACES the old gate proxy.
 * A missing merchandise override means the existing event proxy must remain; base staff is memo only.
 * Stock costs are P&L, not cash charges a second time. */
export function reconcileVenueCommercialGate(gate:GateReceipt,value:unknown){
  const r=normaliseVenueRetailParkingReceipt(value);
  if(!normaliseGateReceipt(gate)||!r||r.source!=='home-match'||!r.parking||r.clubId!==gate.clubId||
    r.season!==gate.season||r.fixtureId!==gate.fixtureId||r.attendance!==gate.attendance)return;
  const legacyParking=gateAmounts(gate).parking;
  const parking={legacyRevenue:legacyParking,replacementRevenue:r.parking.clubRevenue,operatingCost:r.parking.operatingCost,
    cashDelta:r.parking.clubRevenue-r.parking.operatingCost-legacyParking};
  const merchandise=r.legacyRetail==='replace-proxy'?{
    replacementRevenue:r.retail?.clubRevenue??0,operatingCost:r.retail?.operatingCost??0,
    cogs:r.retail?.cogs??0,shrinkage:r.retail?.shrinkageCost??0}:undefined;
  return {fixtureId:gate.fixtureId,parking,merchandise,baseEventStaffCostMemo:r.baseEventStaffCost};
}
function validProject(p:unknown):p is Project{
  if(!object(p))return false;
  const row=p as unknown as Project;
  const config=row.kind==='parking'?parkingPackages[row.tier]:row.kind==='retail'?retailPackages[row.tier]:undefined;
  return !!config&&['review','approved','declined','installing'].includes(row.stage)&&dayOk(row.deadline)&&int(row.cost,1,500_000)
    &&row.cost<=config.cost&&row.days===config.days&&['approved','funds','confidence'].includes(row.decision)
    &&(row.stage==='review'||(row.stage==='declined'?row.decision!=='approved':row.decision==='approved'));
}
export function readVenueCommercial(value:unknown):VenueCommercialState|undefined{
  if(!object(value))return;
  const s=value as unknown as VenueCommercialState;
  if(s.version!==1||!text(s.clubId)||!validRights(s.rights)||!object(s.projects)||!object(s.stock)||
    !Array.isArray(s.orders)||!Array.isArray(s.cashCharges)||!Array.isArray(s.receipts)||!skus.every(k=>int(s.stock[k],0,4500)))return;
  if(Object.entries(s.projects).some(([k,p])=>!validProject(p)||p.kind!==k))return;
  if(s.parking&&(!pk.includes(s.parking.tier)||!dayOk(s.parking.installedDay)||!int(s.parking.accessible,0,2500)||!int(s.parking.staff,0,2500)||
    s.parking.accessible+s.parking.staff>Math.min(parkingPackages[s.parking.tier].spaces,s.rights.parking.maxSpaces)||!int(s.parking.price,0,40)||!s.rights.parking.clubSetsPrice&&s.parking.price!==s.rights.parking.fixedPrice||!int(s.parking.prepaidBps,0,10000)))return;
  if(s.retail&&(!rk.includes(s.retail.tier)||!dayOk(s.retail.installedDay)||!object(s.retail.prices)||!skus.every(k=>int(s.retail!.prices[k],1,200)&&(s.rights.retail.clubSetsPrices||s.retail!.prices[k]===merchandise[k].price))||
    !Array.isArray(s.retail.weekdays)||s.retail.weekdays.some(n=>!int(n,0,6))||new Set(s.retail.weekdays).size!==s.retail.weekdays.length||!int(s.retail.openingHours,1,10)))return;
  if(s.orders.some(o=>!o||!text(o.id)||!skus.includes(o.sku)||!int(o.quantity,1,4500)||!dayOk(o.day)||o.readyDay!==o.day+7||o.cost!==o.quantity*merchandise[o.sku].cost||typeof o.delivered!=='boolean')||
    new Set(s.orders.map(o=>o.id)).size!==s.orders.length||s.cashCharges.some(c=>!c||!text(c.id)||!dayOk(c.day)||!['capital','inventory'].includes(c.kind)||!int(c.amount,1,500_000))||
    new Set(s.cashCharges.map(c=>c.id)).size!==s.cashCharges.length||s.orders.some(o=>!s.cashCharges.some(c=>c.id===o.id&&c.kind==='inventory'&&c.amount===o.cost)))return;
  for(const p of Object.values(s.projects)){
    if(!p)return;
    const current=p.kind==='parking'?s.parking&&parkingPackages[s.parking.tier]:s.retail&&retailPackages[s.retail.tier];
    const next=p.kind==='parking'?parkingPackages[p.tier]:retailPackages[p.tier];
    if(p.cost!==next.cost-(current?.cost??0)||p.cost<=0)return;
    if(p.stage==='installing'&&!s.cashCharges.some(c=>c.kind==='capital'&&c.id===`capital:${s.clubId}:${p.kind}:${p.tier}:${p.deadline-p.days}`&&c.amount===p.cost&&c.day===p.deadline-p.days))return;
  }
  const stockPlusOrders=skus.reduce((sum,k)=>sum+s.stock[k],0)+s.orders.filter(o=>!o.delivered).reduce((sum,o)=>sum+o.quantity,0);
  if(stockPlusOrders>(s.retail?retailPackages[s.retail.tier].stock:0))return;
  for(const kind of ['parking','retail'] as const){
    const installed=s[kind];
    if(!installed)continue;
    const config=kind==='parking'&&s.parking?parkingPackages[s.parking.tier]:s.retail?retailPackages[s.retail.tier]:undefined;
    const project=s.projects[kind];
    const pendingCharge=project?.stage==='installing'?`capital:${s.clubId}:${project.kind}:${project.tier}:${project.deadline-project.days}`:undefined;
    if(!config||!s.cashCharges.some(c=>c.kind==='capital'&&c.id===`capital:${s.clubId}:${kind}:${installed.tier}:${installed.installedDay-config.days}`&&c.day===installed.installedDay-config.days)
      ||s.cashCharges.filter(c=>c.kind==='capital'&&c.id.startsWith(`capital:${s.clubId}:${kind}:`)&&c.id!==pendingCharge).reduce((sum,c)=>sum+c.amount,0)!==config.cost)return;
  }
  if(s.cashCharges.some(c=>c.kind==='inventory'&&!s.orders.some(o=>o.id===c.id&&o.cost===c.amount&&o.day===c.day)))return;
  for(const c of s.cashCharges.filter(c=>c.kind==='capital')){
    const prefix=`capital:${s.clubId}:`;
    if(!c.id.startsWith(prefix))return;
    const [kind,tier,signedDay,...extra]=c.id.slice(prefix.length).split(':');
    if(extra.length||Number(signedDay)!==c.day)return;
    if(kind==='parking'?!pk.includes(tier as ParkingPackage):kind==='retail'?!rk.includes(tier as RetailPackage):true)return;
  }
  const ids=new Set<string>(),dates=new Set<number>();
  if(s.receipts.some(raw=>{const r=normaliseVenueRetailParkingReceipt(raw);if(!r||r.clubId!==s.clubId||ids.has(r.id)||dates.has(r.day))return true;ids.add(r.id);dates.add(r.day);return false;}))return;
  for(const sku of skus){
    const delivered=s.orders.filter(o=>o.delivered&&o.sku===sku).reduce((n,o)=>n+o.quantity,0);
    const writtenDown=s.receipts.reduce((n,r)=>n+(r.retail?.sales.filter(row=>row.sku===sku).reduce((count,row)=>count+row.quantity+row.shrinkage,0)??0),0);
    if(s.stock[sku]!==delivered-writtenDown)return;
  }
  return s;
}
export function readVenueCommercials(value:unknown):Record<string,VenueCommercialState>{
  if(!object(value))return {};
  return Object.fromEntries(Object.entries(value).flatMap(([k,v])=>{const s=readVenueCommercial(v);return s&&s.clubId===k?[[k,s]]:[]}));
}

/** Advance real project and ordered-stock dates. Approval never installs a facility. */
export function venueCommercialAt(state:VenueCommercialState,day:number):VenueCommercialState{
  if(!readVenueCommercial(state)||!dayOk(day))return state;
  let next=state;
  for(const kind of ['parking','retail'] as const){
    const p=next.projects[kind];
    if(!p||day<p.deadline)continue;
    if(p.stage==='review')next={...next,projects:{...next.projects,[kind]:{...p,stage:p.decision==='approved'?'approved':'declined'}}};
    else if(p.stage==='installing'){
      const projects={...next.projects};delete projects[kind];
      if(p.kind==='parking'){
        const spaces=Math.min(parkingPackages[p.tier].spaces,next.rights.parking.maxSpaces);
        const accessible=Math.min(spaces,Math.max(1,Math.ceil(spaces*.05))),staff=Math.min(spaces-accessible,Math.ceil(spaces*.08));
        next={...next,projects,parking:{tier:p.tier,installedDay:p.deadline,accessible,staff,price:next.rights.parking.clubSetsPrice?next.parking?.price??6:next.rights.parking.fixedPrice??0,prepaidBps:next.parking?.prepaidBps??5000}};
      }else next={...next,projects,retail:{tier:p.tier,installedDay:p.deadline,prices:next.retail?.prices??defaultPrices(),
        weekdays:next.retail?.weekdays??[2,3,4,5,6],openingHours:next.retail?.openingHours??6}};
    }
  }
  const ready=next.orders.filter(o=>!o.delivered&&o.readyDay<=day);
  if(ready.length){const stock={...next.stock};ready.forEach(o=>{stock[o.sku]+=o.quantity;});next={...next,stock,orders:next.orders.map(o=>ready.includes(o)?{...o,delivered:true}:o)};}
  return next;
}
function quote(state:VenueCommercialState,target:Target,grade:number,day:number){
  if(!target||!['parking','retail'].includes(target.kind)||!gradeOk(grade)||!dayOk(day))return;
  const p=target.kind==='parking'?parkingPackages[target.tier]:retailPackages[target.tier];
  if(!p||p.grade>grade)return;
  const right=state.rights[target.kind];
  if(!active(right,day)||day+14+p.days>right.untilDay)return;
  if(target.kind==='parking'){
    if(!['controlled','revenue-share'].includes(state.rights.parking.kind)||state.rights.parking.maxSpaces<=0||
      (state.parking&&(pk.indexOf(target.tier)<=pk.indexOf(state.parking.tier)||Math.min(parkingPackages[target.tier].spaces,state.rights.parking.maxSpaces)<=Math.min(parkingPackages[state.parking.tier].spaces,state.rights.parking.maxSpaces))))return;
    return {cost:p.cost-(state.parking?parkingPackages[state.parking.tier].cost:0),days:p.days,confidence:40+p.grade*7};
  }
  if(state.rights.retail.kind==='none'||state.retail&&rk.indexOf(target.tier)<=rk.indexOf(state.retail.tier))return;
  return {cost:p.cost-(state.retail?retailPackages[state.retail.tier].cost:0),days:p.days,confidence:34+p.grade*7};
}
export function quoteVenueCommercial(state:VenueCommercialState,target:Target,grade:number,day:number){
  return readVenueCommercial(state)?quote(state,target,grade,day):undefined;
}
export function submitVenueCommercialProject(state:VenueCommercialState,target:Target,grade:number,day:number,confidence:number,cashAvailable:number){
  if(!readVenueCommercial(state)||!int(confidence,0,100)||!int(cashAvailable,0,1_000_000_000)||state.projects[target.kind])return state;
  const q=quote(state,target,grade,day);
  if(!q)return state;
  const decision=cashAvailable<q.cost?'funds':confidence<q.confidence?'confidence':'approved';
  const project:Project={...target,stage:'review',deadline:day+7,cost:q.cost,days:q.days,decision};
  return {...state,projects:{...state.projects,[target.kind]:project}};
}
/** Caller must debit this returned cash charge atomically with accepting the state.
 * No separate balance is credited/debited here, avoiding an additional treasury. */
export function signVenueCommercialProject(state:VenueCommercialState,kind:Target['kind'],grade:number,day:number,cashAvailable:number){
  if(!readVenueCommercial(state)||!dayOk(day)||!gradeOk(grade)||!int(cashAvailable,0,1_000_000_000))return;
  const p=state.projects[kind];if(!p||p.stage!=='approved'||day<p.deadline||cashAvailable<p.cost)return;
  const config=p.kind==='parking'?parkingPackages[p.tier]:retailPackages[p.tier];
  const right=state.rights[kind];if(config.grade>grade||!active(right,day)||day+p.days>right.untilDay)return;
  const charge:CashCharge={id:`capital:${state.clubId}:${kind}:${p.tier}:${day}`,day,kind:'capital',amount:p.cost};
  if(state.cashCharges.some(c=>c.id===charge.id))return;
  return {state:{...state,projects:{...state.projects,[kind]:{...p,stage:'installing' as const,deadline:day+p.days}},cashCharges:[...state.cashCharges,charge]},cashCharge:charge};
}
export function withdrawVenueCommercialProject(state:VenueCommercialState,kind:Target['kind']){
  if(!readVenueCommercial(state)||!state.projects[kind]||state.projects[kind]?.stage==='installing')return state;
  const projects={...state.projects};delete projects[kind];return {...state,projects};
}
export function configureCommercialParking(state:VenueCommercialState,grade:number,day:number,input:{price:number;accessible:number;staff:number;prepaidBps:number}){
  if(!readVenueCommercial(state)||!state.parking||!gradeOk(grade)||!dayOk(day))return state;
  const spaces=parkingSpaces(state,grade,day);
  if(!spaces||!['controlled','revenue-share'].includes(state.rights.parking.kind)||!int(input.price,0,40)||!state.rights.parking.clubSetsPrice&&input.price!==state.rights.parking.fixedPrice||!int(input.accessible,Math.min(spaces,Math.max(1,Math.ceil(spaces*.05))),spaces)||
    !int(input.staff,Math.ceil(spaces*.03),spaces)||input.accessible+input.staff>spaces||!int(input.prepaidBps,0,10000))return state;
  return {...state,parking:{...state.parking,...input}};
}
export function configureCommercialRetail(state:VenueCommercialState,grade:number,day:number,input:{prices:Record<Sku,number>;weekdays:number[];openingHours:number}){
  if(!readVenueCommercial(state)||!state.retail||!gradeOk(grade)||!retailInstalled(state,grade,day)||!dayOk(day)||!object(input.prices)||!skus.every(s=>int(input.prices[s],1,200)&&(state.rights.retail.clubSetsPrices||input.prices[s]===merchandise[s].price))||
    !Array.isArray(input.weekdays)||input.weekdays.some(n=>!int(n,0,6))||new Set(input.weekdays).size!==input.weekdays.length||!int(input.openingHours,1,10))return state;
  return {...state,retail:{...state.retail,prices:{...input.prices},weekdays:[...input.weekdays],openingHours:input.openingHours}};
}
export function orderVenueStock(state:VenueCommercialState,grade:number,day:number,orderId:string,sku:Sku,quantity:number,cashAvailable:number){
  if(!readVenueCommercial(state)||!gradeOk(grade)||!dayOk(day)||!retailInstalled(state,grade,day)||!state.retail||!text(orderId)||!skus.includes(sku)||!int(quantity,1,4500)||
    !int(cashAvailable,0,1_000_000_000)||state.cashCharges.some(c=>c.id===orderId)||day+7>state.rights.retail.untilDay)return;
  const total=skus.reduce((n,k)=>n+state.stock[k],0)+state.orders.filter(o=>!o.delivered).reduce((n,o)=>n+o.quantity,0);
  const cost=quantity*merchandise[sku].cost;
  if(total+quantity>retailPackages[state.retail.tier].stock||cost>cashAvailable)return;
  const order:StockOrder={id:orderId,sku,quantity,day,readyDay:day+7,cost,delivered:false};
  const charge:CashCharge={id:orderId,day,kind:'inventory',amount:cost};
  return {state:{...state,orders:[...state.orders,order],cashCharges:[...state.cashCharges,charge]},cashCharge:charge};
}

type Staffing={roles:Record<VenueStaffRole,{count:number;contracted:number}>;baseShiftCost:number};
const baseRoles:VenueStaffRole[]=['admissions','steward','security','supervisor','maintenance'];
function staffingFor(plan:VenueStaffPlan,grade:Grade,hours:number):Staffing|undefined{
  if(!object(plan)||!int(hours,1,12)||Object.keys(plan).some(k=>!roles.includes(k as VenueStaffRole)))return;
  const counts={} as Staffing['roles'];
  for(const role of roles){
    const s=plan[role]??{};
    if(!object(s)||!int(s.payroll??0,0,1000)||!int(s.contracted??0,0,1000)||!int(s.volunteer??0,0,1000)||
      (s.volunteer??0)>0&&(grade>1||!venueStaffRoles[role].volunteer))return;
    counts[role]={count:(s.payroll??0)+(s.contracted??0)+(s.volunteer??0),contracted:(s.contracted??0)*venueStaffRoles[role].hourly*hours};
  }
  return {roles:counts,baseShiftCost:baseRoles.reduce((n,k)=>n+counts[k].contracted,0)};
}
function validDemand(x:CommercialDemand){
  return x&&int(x.carShareBps,0,10000)&&typeof x.occupancy==='number'&&Number.isFinite(x.occupancy)&&x.occupancy>=1&&x.occupancy<=8
    &&int(x.reputation,0,100)&&int(x.form,0,100)&&int(x.marketing,0,100)&&['ordinary','elevated'].includes(x.eventRisk);
}
export type VenueCommercialPreflight={
  maxSupportedAttendance:number;gameOpen:boolean;baseEventStaffCost:number;
  parking:{open:boolean;spaces:number;operatingCost:number;reason:string;requiredAttendants:number};
  retail:{open:boolean;capacity:number;operatingCost:number;reason:string;requiredCashiers:number;requiredManagers:number};
};
/** These fictional staffing ratios are a gameplay gate; they are NOT security or
 * accessibility standards and cannot be used to plan a real event. The fixture
 * dispatcher must preflight before accepting a gate, never rewrite attendance later. */
export function preflightVenueCommercial(state:VenueCommercialState,grade:Grade,day:number,attendance:number,
  demand:CommercialDemand,plan:VenueStaffPlan,cashAvailable:number,source:'home-match'|'shop-opening'='home-match'):VenueCommercialPreflight|undefined{
  if(!readVenueCommercial(state)||!gradeOk(grade)||!dayOk(day)||!int(attendance,0,100_000)||!validDemand(demand)||!int(cashAvailable,0,1_000_000_000))return;
  const match=source==='home-match',hours=match?5:(state.retail?.openingHours??6);
  const staff=staffingFor(plan,grade,hours);if(!staff)return;
  const c=staff.roles;
  const elevated=demand.eventRisk==='elevated';
  const limits=[c.admissions.count*500,c.steward.count*(elevated?125:250),c.security.count*(elevated?300:600),
    c.supervisor.count*(elevated?900:1800),c.maintenance.count*1200];
  const maxSupportedAttendance=match?Math.min(...limits):0;
  const baseEventStaffCost=match?staff.baseShiftCost:0;
  const gameOpen=!match||limits.every(n=>n>0)&&attendance<=maxSupportedAttendance&&cashAvailable>=baseEventStaffCost;
  let remaining=Math.max(0,cashAvailable-baseEventStaffCost);
  const spaces=match?parkingSpaces(state,grade,day):0;
  const p=state.rights.parking;
  const own=match&&active(p,day)&&(p.kind==='controlled'||p.kind==='revenue-share');
  const free=match&&active(p,day)&&p.kind==='shared-free';
  const requiredAttendants=own&&spaces?Math.max(1,Math.ceil(spaces/(elevated?60:120))):0;
  const parkingCost=own&&spaces?p.leasePerMatch+Math.ceil(spaces*.04)+c.parkingAttendant.contracted:0;
  const parkingOpen=gameOpen&&spaces>0&&(free||own&&c.parkingAttendant.count>=requiredAttendants&&remaining>=parkingCost);
  const parkingReason=parkingOpen?'Open':!match||p.kind==='external'?'External or no own parking':!active(p,day)?'Rights not active':!spaces?'No installed lot':!gameOpen?'Event staffing or funding short':c.parkingAttendant.count<requiredAttendants?'Parking attendants short':'Operating funds short';
  if(parkingOpen)remaining-=parkingCost;
  const retailAvailable=retailInstalled(state,grade,day);
  const r=state.retail;
  const openDay=match||Boolean(r?.tier==='shop'&&r.weekdays.includes(new Date(day*86400000).getUTCDay()));
  const capacity=retailAvailable&&r?(match?retailPackages[r.tier].capacity:Math.floor(retailPackages[r.tier].capacity*hours/10)):0;
  const requiredCashiers=capacity&&r?(r.tier==='table'?1:r.tier==='kiosk'?2:Math.max(2,Math.ceil(capacity/150))):0;
  const requiredManagers=capacity&&r?.tier==='shop'?1:0;
  const offdaySupport=match||c.security.count>=1&&c.maintenance.count>=1;
  const retailCost=capacity?state.rights.retail.leasePerOpening+c.cashier.contracted+c.retailManager.contracted+Math.ceil(hours*6)+(match?0:c.security.contracted+c.maintenance.contracted):0;
  const retailOpen=gameOpen&&retailAvailable&&openDay&&capacity>0&&c.cashier.count>=requiredCashiers&&c.retailManager.count>=requiredManagers&&offdaySupport&&remaining>=retailCost;
  return {maxSupportedAttendance,gameOpen,baseEventStaffCost,
    parking:{open:parkingOpen,spaces,operatingCost:parkingOpen?parkingCost:0,reason:parkingReason,requiredAttendants},
    retail:{open:retailOpen,capacity,operatingCost:retailOpen?retailCost:0,requiredCashiers,requiredManagers,
      reason:retailOpen?'Open':!gameOpen?'Event staffing or funding short':!retailAvailable?'No installed shop or active rights':!openDay?'Not an authorised shop opening':'Staffing or operating funds short'}};
}
function parkingReceipt(state:VenueCommercialState,pf:VenueCommercialPreflight,day:number,attendance:number,d:CommercialDemand):ParkingReceipt{
  const p=state.rights.parking,spaces=pf.parking.spaces;
  const paid=p.kind==='controlled'||p.kind==='revenue-share';
  const usable=paid&&state.parking&&active(p,day)&&spaces>0;
  const accessible=usable?state.parking!.accessible:Math.min(spaces,Math.ceil(spaces*.05));
  const staff=usable?state.parking!.staff:Math.min(spaces-accessible,Math.ceil(spaces*.08));
  const sellable=spaces-accessible-staff,price=usable?state.parking!.price:0;
  const demand=Math.floor(Math.floor(attendance*d.carShareBps/10000/d.occupancy)*Math.exp(-price/15));
  const vehicles=pf.parking.open?Math.min(sellable,demand):0;
  const prepaid=usable?Math.floor(vehicles*state.parking!.prepaidBps/10000):0;
  const gross=vehicles*price;
  return {kind:p.kind,spaces,accessible,staff,sellable,demand,vehicles,prepaid,dayOf:vehicles-prepaid,price,shareBps:p.shareBps,gross,
    clubRevenue:grossShare(gross,p.shareBps),operatingCost:pf.parking.operatingCost,
    fanPressure:paid&&usable?Math.min(100,Math.round(price*1.8+(demand>0?(demand-vehicles)/demand:0)*25)):0};
}
function retailReceipt(state:VenueCommercialState,pf:VenueCommercialPreflight,footfall:number,key:string,d:CommercialDemand){
  if(!pf.retail.open||!state.retail)return;
  const r=state.retail,stock={...state.stock},capacity=pf.retail.capacity;
  const demandBoost=.45+d.reputation*.007+d.form*.003+d.marketing*.003;
  const wants=skus.map(sku=>{
    const item=merchandise[sku],price=r.prices[sku];
    const roll=.65+(seededDrawKey(key,sku)/0xffffffff)*.7;
    const elasticity=Math.min(1.6,Math.exp((1-price/item.price)*1.3));
    const demand=Math.max(0,Math.floor(footfall*.13*item.weight*demandBoost*roll*elasticity));
    return {sku,demand,wanted:Math.min(stock[sku],demand)};
  });
  const total=wants.reduce((n,s)=>n+s.wanted,0);
  const factor=total>capacity?capacity/total:1;
  const sales:Sale[]=wants.map(s=>{
    const quantity=Math.floor(s.wanted*factor),remaining=stock[s.sku]-quantity;
    // A small independent handling-loss draw, never more than actual remaining units.
    const shrinkage=Math.min(remaining,Math.floor(remaining*.006*(seededDrawKey(key,'loss/'+s.sku)/0xffffffff)));
    stock[s.sku]=remaining-shrinkage;
    return {sku:s.sku,quantity,demand:s.demand,price:r.prices[s.sku],unitCost:merchandise[s.sku].cost,shrinkage};
  });
  const gross=sales.reduce((n,s)=>n+s.quantity*s.price,0),shareBps=state.rights.retail.shareBps;
  const receipt:RetailReceipt={tier:r.tier,sales,gross,shareBps,clubRevenue:grossShare(gross,shareBps),
    cogs:sales.reduce((n,s)=>n+s.quantity*s.unitCost,0),shrinkageCost:sales.reduce((n,s)=>n+s.shrinkage*s.unitCost,0),operatingCost:pf.retail.operatingCost};
  return {stock,receipt};
}
function appendReceipt(state:VenueCommercialState,base:Omit<VenueRetailParkingReceipt,'commercialCash'|'commercialContribution'>,stock:VenueCommercialState['stock']){
  const cash=(base.parking?.clubRevenue??0)-(base.parking?.operatingCost??0)+(base.retail?.clubRevenue??0)-(base.retail?.operatingCost??0);
  const receipt:VenueRetailParkingReceipt={...base,commercialCash:cash,commercialContribution:cash-(base.retail?.cogs??0)-(base.retail?.shrinkageCost??0)};
  return normaliseVenueRetailParkingReceipt(receipt)?{state:{...state,stock,receipts:[...state.receipts,receipt]},receipt}:undefined;
}
type CommercialMatchInput={fixture:Pick<Fixture,'id'|'homeTeamId'|'neutralVenue'>;gate:GateReceipt;grade:Grade;day:number;seed:number;
  demand:CommercialDemand;staff:VenueStaffPlan;cashAvailable:number;
  /** Unless the caller removes its old event-merchandise proxy, do not sell a second inventory stream. */
  existingEventMerchandiseProxy?:boolean;replaceEventMerchandiseProxy?:true};
export function settleVenueCommercialMatch(state:VenueCommercialState,input:CommercialMatchInput){
  const {fixture,gate,grade,day,seed,demand,staff,cashAvailable}=input;
  if(!readVenueCommercial(state)||!fixture||!normaliseGateReceipt(gate)||fixture.neutralVenue||fixture.homeTeamId!==state.clubId||gate.clubId!==state.clubId||
    !text(fixture.id)||fixture.id!==gate.fixtureId||!int(gate.season,1,7000)||!int(gate.attendance,0,100_000)||!int(gate.seats,0,100_000)||gate.attendance>gate.seats||!dayOk(day)||!int(seed,0,0xffffffff))return;
  const id=idFor(state.clubId,gate.season,fixture.id);
  if(state.receipts.some(r=>r.id===id||r.day===day))return;
  const pf=preflightVenueCommercial(state,grade,day,gate.attendance,demand,staff,cashAvailable);
  if(!pf?.gameOpen)return;
  const parking=parkingReceipt(state,pf,day,gate.attendance,demand);
  const keepProxy=input.existingEventMerchandiseProxy!==false&&input.replaceEventMerchandiseProxy!==true;
  const sales=keepProxy?undefined:retailReceipt(state,pf,gate.attendance,`${seed}:${id}`,demand);
  return appendReceipt(state,{version:1,id,clubId:state.clubId,season:gate.season,day,source:'home-match',fixtureId:fixture.id,attendance:gate.attendance,
    parking,retail:sales?.receipt,legacyParking:'replace',legacyRetail:keepProxy?'retained-event-proxy':'replace-proxy',
    baseEventStaffCost:pf.baseEventStaffCost},sales?.stock??state.stock);
}
export function settleVenueShopOpening(state:VenueCommercialState,input:{season:number;day:number;grade:Grade;seed:number;demand:CommercialDemand;staff:VenueStaffPlan;
  cashAvailable:number;fixturesToday:readonly Pick<Fixture,'homeTeamId'|'awayTeamId'>[]}){
  const {season,day,grade,seed,demand,staff,cashAvailable,fixturesToday}=input;
  if(!readVenueCommercial(state)||!int(season,1,7000)||!dayOk(day)||!int(seed,0,0xffffffff)||state.retail?.tier!=='shop'||
    !Array.isArray(fixturesToday)||fixturesToday.some(f=>f?.homeTeamId===state.clubId||f?.awayTeamId===state.clubId)||state.receipts.some(r=>r.day===day))return;
  const pf=preflightVenueCommercial(state,grade,day,0,demand,staff,cashAvailable,'shop-opening');
  if(!pf?.retail.open)return;
  const id=idFor(state.clubId,season,`shop-${day}`);
  // Original fictional off-day footfall. A quiet opening still pays shift/lease costs.
  const footfall=Math.floor(state.retail.openingHours*(3+demand.reputation*.15+demand.marketing*.12)*
    (.25+1.2*seededDrawKey(seed,id)/0xffffffff));
  const sales=retailReceipt(state,pf,footfall,`${seed}:${id}`,demand);if(!sales)return;
  return appendReceipt(state,{version:1,id,clubId:state.clubId,season,day,source:'shop-opening',retail:sales.receipt,
    legacyParking:'not-applicable',legacyRetail:'not-applicable',baseEventStaffCost:0},sales.stock);
}
