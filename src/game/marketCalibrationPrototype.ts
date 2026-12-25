import type {LeagueKey} from '../data/competitions';
import type {Player,Team} from '../types/basketball';
import {leaguePrestige} from './leaguePrestige';
import {seededDrawKey} from './competitionRules';
import {seedShootingRatings} from './playerSkills';
import {currencyFor,currencies} from './currency';

/** Isolated fictional new-career experiment. No production callers. This
 * creates distinct synthetic player IDs and never accepts an existing contract.
 * Cash=cap only in explicitly ordinary modeled scenarios. */
export const MARKET_PROTOTYPE_VERSION=1 as const;
type MarketBand={min:number;max:number;minimum:number;basis:string;kind:'ordinary-reference'|'covered-only-reference'|'modeled'};
/** Game base units, annual roster cash envelope, rounded only inward where
 * a published ceiling/floor is used. Modeled bands are not observations. */
export const marketPrototypeBands:Record<LeagueKey,MarketBand>={
 BSBL:{min:650000,max:1350000,minimum:16000,basis:'Modeled from SLB payment guides (not cash caps)',kind:'modeled'},
 NABL:{min:118772000,max:131968000,minimum:1020000,basis:'2026–27 NBA floor/soft cap ordinary cash scenario; modeled minimum ~prior 2025–26 zero-service scale',kind:'ordinary-reference'},
 OPS:{min:1001000,max:1111000,minimum:43000,basis:'2026–27 NBL ordinary-only cash=charge; published floor/cap/minimum',kind:'ordinary-reference'},
 JPL:{min:2565000,max:4102000,minimum:35000,basis:'2026–27 B.PREMIER ordinary-only cash=charge floor/cap; modeled individual minimum',kind:'ordinary-reference'},
 KPL:{min:1150000,max:1666000,minimum:22000,basis:'KBL covered domestic cohort only, modeled floor and minimum; published KRW3bn ceiling',kind:'covered-only-reference'},
 ECL:{min:7000000,max:14000000,minimum:65000,basis:'Modeled gross cash from separate net remuneration reference; no legal cap equivalence',kind:'modeled'},
 IBL:{min:1800000,max:7000000,minimum:25000,basis:'Modeled; historical ACB gross annual minimum €28k, not confirmed current',kind:'modeled'},
 IB2:{min:350000,max:1100000,minimum:13000,basis:'Modeled second-tier wages; current aggregate unavailable',kind:'modeled'},
 FPL:{min:1100000,max:4200000,minimum:33000,basis:'Modeled cash allocation informed by DNCCG sporting payroll aggregates, not player mean',kind:'modeled'},
 GBL:{min:1000000,max:4000000,minimum:26000,basis:'Modeled payroll; BBL licence revenue benchmark is not wage cap',kind:'modeled'},
 IPL:{min:1050000,max:4200000,minimum:22000,basis:'Modeled; current aggregate unavailable',kind:'modeled'},
 TSL:{min:1400000,max:5500000,minimum:20000,basis:'Modeled; current aggregate unavailable',kind:'modeled'},
 LPL:{min:430000,max:1600000,minimum:14000,basis:'Modeled; LKL licence budget reference not payroll',kind:'modeled'},
 HBL:{min:900000,max:3800000,minimum:12000,basis:'Modeled; 2025–26 €13,755 prior minimum not current',kind:'modeled'},
 BPL:{min:450000,max:1600000,minimum:11000,basis:'Modeled; current aggregate unavailable',kind:'modeled'},
 APL:{min:360000,max:1150000,minimum:9000,basis:'Modeled; current aggregate and FX not verified',kind:'modeled'},
 CPL:{min:1400000,max:4500000,minimum:25000,basis:'Modeled; historical domestic cap reform, no current cap assumed',kind:'modeled'},
};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const step=1000;
const round=(n:number)=>Math.round(n/step)*step;
const avg=(n:readonly number[])=>n.reduce((a,b)=>a+b,0)/n.length;
function allocate(total:number,weights:number[],minimum:number){
 const remaining=(total-minimum*weights.length)/step;
 if(!Number.isSafeInteger(remaining)||remaining<0)throw Error('Budget below ordinary modeled minimum');
 const sum=weights.reduce((a,b)=>a+b,0),quota=weights.map(w=>w/sum*remaining),whole=quota.map(Math.floor);
 const n=remaining-whole.reduce((a,b)=>a+b,0);
 const ranked=whole.map((x,i)=>({i,f:quota[i]-x})).sort((a,b)=>b.f-a.f||a.i-b.i);
 for(let i=0;i<n;i++)whole[ranked[i].i]++;
 return whole.map(x=>minimum+x*step);
}
/** A disposable, unsigned stock template ONLY, never a saved club. Explicit
 * source league mean must be the exact audited recipe mean, not nationality.
 * Original player names are discarded; no real player modeled here. */
export function buildMarketScenario(input:{version:1;seed:number;league:LeagueKey;template:Team;openingLeagueMean:number;clubIndex:number}){
 const {version,seed,league,template,openingLeagueMean,clubIndex}=input;
 if(version!==1||!Number.isSafeInteger(seed)||!Number.isSafeInteger(clubIndex)||clubIndex<0||!Number.isFinite(openingLeagueMean)||openingLeagueMean<50||openingLeagueMean>99||
 !Object.hasOwn(marketPrototypeBands,league)||template.loanedOut?.length||template.roster.some(p=>p.contract||p.nextSeasonContract||p.loan))throw Error('Unsigned synthetic scenario only');
 const band=marketPrototypeBands[league];
 if(template.roster.length<8||template.roster.length>15||new Set(template.roster.map(p=>p.id)).size!==template.roster.length)throw Error('Invalid synthetic roster');
 const draw=(i:number,key:string)=>seededDrawKey('market-scenario-v1:'+seed+':'+league+':'+clubIndex+':'+i,key);
 const targetOvr=69+(leaguePrestige[league]-59)*.36;
 // A sparse opportunity, at most one per club and approximately one in five
 // clubs per league. Conditional on a viable young/underused or veteran role.
 const gemEligible=template.roster.map((p,i)=>({p,i})).filter(({p})=>p.role!=='Starter'&&(p.age<=24||p.age>=30));
 const gemIndex=draw(0,'chance')%5===0&&gemEligible.length?gemEligible[draw(0,'gem')%gemEligible.length].i:-1;
 let players:Player[]=template.roster.map((p,i)=>{
  const id='market-v1:'+seed+':'+league+':'+clubIndex+':'+i;
  const shift=targetOvr-openingLeagueMean;
  const variation=(draw(i,'spread-a')%7)+(draw(i,'spread-b')%7)-6;
  const gem=i===gemIndex;
  const overall=clamp(Math.round(gem?Math.max(p.overall+shift, targetOvr+11+draw(i,'gem-ovr')%4):p.overall+shift+variation),50,96);
  const potential=clamp(overall+Math.max(0,p.potential-p.overall)+(gem&&p.age<=24?3:0),overall,99);
  // Strip all saved state by constructing a fresh fictional player, not copying
  // a historical contract, development, form archive or nationality.
  return seedShootingRatings({id,name:'Scenario player '+(clubIndex+1)+'-'+(i+1),age:p.age,position:p.position,role:p.role,archetype:p.archetype,
   overall,potential,form:68,morale:70,fatigue:0} satisfies Player);
 });
 const share=clamp(.28+(template.reputation-55)/85+(draw(0,'budget')%21-10)/100,.08,.92);
 const target=clamp(round(band.min+(band.max-band.min)*share),band.min,band.max);
 const roleWeight={Starter:1.5,Rotation:1,Depth:.65,Prospect:.55};
 const weights=players.map((p,i)=>i===gemIndex ? .12 : Math.pow(p.overall/70,3)*roleWeight[p.role]*(.65+draw(i,'pay')%71/100));
 const wages=allocate(target,weights,band.minimum);
 players=players.map((p,i)=>({...p,contract:{annualWage:wages[i],yearsRemaining:i===gemIndex?1:1+draw(i,'term')%3,status:i===gemIndex?'Expiring':'Secure'}}));
 // Independent fictional operating model, not real team accounts. Cash payroll
 // supports other operating costs and reserve, kept outside cap model.
 const annualRevenue=round(target/(.43+draw(0,'revenue-share')%13/100));
 const nonPlayerOperations=round(annualRevenue*.33);
 const reserve=annualRevenue-target-nonPlayerOperations;
 const budgetAvailable=target+Math.max(0,round(reserve*.3));
 const limit=band.kind==='modeled'?budgetAvailable:Math.min(band.max,budgetAvailable);
 const currency=currencyFor('league',league).code,rate=currencies[currency][2]/100;
 const club={...template,id:'market-club-v1:'+seed+':'+league+':'+clubIndex,roster:players,loanedOut:undefined};
 return {version,kind:'isolated-scenario' as const,league,seed,club,minimum:band.minimum,targetOvr,meanOvr:avg(players.map(x=>x.overall)),gemId:gemIndex>=0?players[gemIndex].id:null,
  annualRevenue,annualCashPayroll:target,nonPlayerOperations,reserve,negotiatingRoom:Math.max(0,limit-target),currency,localMajorPerGameUnit:rate,
  capChargeScenario:band.kind==='modeled'?null:target,capScope:band.kind,basis:band.basis,localMajorPayroll:target*rate,
  warning:'Synthetic only; not a career save, offer, current salary claim or real eligibility decision.'};
}
