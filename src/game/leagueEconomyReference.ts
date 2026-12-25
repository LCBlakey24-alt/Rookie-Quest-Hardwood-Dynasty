import type { LeagueKey } from '../data/competitions';
import type { Team } from '../types/basketball';
import { getPlayerContract } from './contracts';
import { currencies, type CurrencyCode } from './currency';

/** Research-only calibration library. No production callers. These references
 * describe real 2026/27 league payment systems, not fictional player salaries,
 * real exchange rates, or legal eligibility decisions. */
export const ECONOMY_REFERENCE_VERSION=1 as const;
const nblSource='https://www.nbl.com.au/news/nbl-players-earn-another-pay-boost';
const nbaSource='https://www.nba.com/news/2026-27-salary-cap';
const slbSource='https://www.superleaguebasketballm.co.uk/team-payments-and-salary-cap/';
const slbRules='https://gs-multisite-prod.s3.us-west-2.amazonaws.com/wp-content/uploads/sites/166/2025/09/02074712/20260930-SLB-Operating-Rules-v10.pdf';
export const leagueEconomyReferences={
 OPS:{version:1,referenceSeason:'2026–27',currency:'AUD',realLeague:'NBL',source:nblSource,
  model:'cap-with-exceptions',teamCapMinor:216735892,teamFloorMinor:195064253,ordinaryPlayerMinimumMinor:8294837,
  marqueeCapChargeMinor:[26756009,35674834,44593503,53512173],
  // No exact entitlement or cash salary is implied by these four published charge bands.
  limitation:'Only published benchmarks; complete salary/contracting rules and cap-charge eligibility not integrated.'},
 NABL:{version:1,referenceSeason:'2026–27',currency:'USD',realLeague:'NBA',source:nbaSource,
  model:'soft-cap-with-exceptions',teamCapMinor:16496100000,teamFloorMinor:14846500000,
  taxMinor:20042800000,firstApronMinor:20901500000,secondApronMinor:22168600000,
  nonTaxpayerMleMinor:1504400000,taxpayerMleMinor:606400000,roomMleMinor:936600000,
  ordinaryPlayerMinimumMinor:null,
  historicalMinimum:{referenceSeason:'2025–26',zeroServiceMinor:127287000,source:'https://gleague.nba.com/nba-g-league-101-two-way-contracts',basis:'inferred from official 50% two-way salary figure; not a current minimum'},
  limitation:'Current service-dependent minimum salary scale and exceptions not verified in full; no activation.'},
 BSBL:{version:1,referenceSeason:'2026–27',currency:'GBP',realLeague:'SLB',source:slbSource,ruleSource:slbRules,
  model:'declared-payment-tiers-not-cap',netDeclaredThresholdsMinor:[50000000,80000000],grossGuideMinor:[101895000,139020000],
  nonNationalGameGuide:[6,5,4],teamCapMinor:null,teamFloorMinor:null,ordinaryPlayerMinimumMinor:null,
  limitation:'Net declared payments include more than wages; gross guides are not caps or an individual salary scale. No nationality/eligibility decisions from these figures.'},
} as const;
export type CalibratedLeague=keyof typeof leagueEconomyReferences;
export type EconomyReference=typeof leagueEconomyReferences[CalibratedLeague];
export function economyReference(league:LeagueKey):EconomyReference|undefined{
 return Object.hasOwn(leagueEconomyReferences,league)?leagueEconomyReferences[league as CalibratedLeague]:undefined;
}
const safeMoney=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
function requireMoney(value:unknown){if(!safeMoney(value))throw Error('Amount must be non-negative safe integer minor units');return value;}
/** Existing game's fixed display conversion, NOT an FX quote. Keep the exact
 * native minor-unit benchmark even if integer game units cannot represent it. */
export function referenceGameUnitRange(localMinor:number,currency:CurrencyCode){
 const rate=currencies[currency][2];requireMoney(localMinor);
 return {localMinor,currency,localMinorPerGameUnit:rate,
   lowerGameUnits:Math.floor(localMinor/rate),upperGameUnits:Math.ceil(localMinor/rate),exact:localMinor%rate===0};
}
export function gameUnitsToLocalMinor(base:number,currency:CurrencyCode){
 requireMoney(base);const minor=base*currencies[currency][2];return requireMoney(minor);
}
const median=(values:number[])=>{
 if(!values.length)return null;
 const sorted=[...values].sort((a,b)=>a-b),i=Math.floor(sorted.length/2);
 return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2;
};
/** Read-only payroll diagnostic on a caller-supplied opening snapshot. Uses the
 * game's actual current contracts/legacy fallback, never fabricates cap hits. */
export function auditLeaguePayroll(league:LeagueKey,clubs:readonly Team[]){
 const currency=economyReference(league)?.currency;
 const rows=clubs.map(team=>{
   const wages=team.roster.map(p=>requireMoney(getPlayerContract(p,team).annualWage));
   const annualCashGameUnits=requireMoney(wages.reduce((sum,w)=>sum+w,0));
   return {clubId:team.id,registeredPlayers:team.roster.length,explicitContracts:team.roster.filter(p=>!!p.contract).length,
     generatedContracts:team.roster.filter(p=>!p.contract).length,annualCashGameUnits,
     annualCashLocalMinor:currency?gameUnitsToLocalMinor(annualCashGameUnits,currency):null,wages};
 });
 return {version:1 as const,league,reference:economyReference(league)??null,clubs:rows,
   medianPlayerAnnualGameUnits:median(rows.flatMap(r=>r.wages)),
   medianClubAnnualGameUnits:median(rows.map(r=>r.annualCashGameUnits)),
   capChargeKnown:false as const,reason:'Game cash wage data alone does not establish real cap or declared-payment compliance.'};
}
/** Scenario arithmetic only. A caller must provide a separately assessed
 * ordinary cap charge or an explicitly assumed eligible marquee slot.
 * Missing cash does not become zero; unknown cap charges are not invented. */
export type NblCapScenarioEntry={id:string;annualCashMinor:number|null}&(
 |{kind:'ordinary';capChargeMinor:number|null}
 |{kind:'marquee';assumedEligible:true;slot:1|2|3|4});
export function nblCapScenario(entries:readonly NblCapScenarioEntry[]){
 const ref=leagueEconomyReferences.OPS;
 const ids=new Set<string>(),slots=new Set<number>();
 let knownCashMinor=0,knownCapMinor=0,unknownCash=0,unknownCap=0;
 for(const row of entries){
   if(!row.id||ids.has(row.id))throw Error('Duplicate or missing registration');ids.add(row.id);
   if(row.annualCashMinor===null)unknownCash++;else knownCashMinor+=requireMoney(row.annualCashMinor);
   if(row.kind==='ordinary'){
     if(row.capChargeMinor===null)unknownCap++;else knownCapMinor+=requireMoney(row.capChargeMinor);
   }else if(row.kind==='marquee'){
     if(row.assumedEligible!==true||![1,2,3,4].includes(row.slot)||slots.has(row.slot))throw Error('Unverified or duplicate marquee assumption');
     slots.add(row.slot);knownCapMinor+=ref.marqueeCapChargeMinor[row.slot-1];
   }else throw Error('Unknown cap registration');
 }
 requireMoney(knownCashMinor);requireMoney(knownCapMinor);
 const referenceComparison=unknownCap?'incomplete':knownCapMinor>ref.teamCapMinor?'above-reference-cap':'at-or-below-reference-cap';
 const cashComparison=unknownCash?'incomplete':knownCashMinor<ref.teamFloorMinor?'cash-below-reference-floor':'cash-at-or-above-reference-floor';
 return {version:1 as const,knownCashMinor,knownCapMinor,unknownCash,unknownCap,referenceComparison,cashComparison,
   notice:'Illustrative cap-charge arithmetic only. Cash, exemptions, qualifying eligibility, tax and floor accounting require the full rules.'};
}
export function slbNetPaymentGuide(declaredNetMinor:number|null){
 if(declaredNetMinor===null)return null;
 requireMoney(declaredNetMinor);
 const ref=leagueEconomyReferences.BSBL;
 const i=declaredNetMinor<ref.netDeclaredThresholdsMinor[0]?0:declaredNetMinor<=ref.netDeclaredThresholdsMinor[1]?1:2;
 return {version:1 as const,guideTier:i+1,nonNationalGameGuide:ref.nonNationalGameGuide[i],
   notice:'Informational net-declared-payment tier only. This does not verify licensing or actual eligible roster places.'};
}
const roundStep=(value:number,step:number,mode:'min'|'max')=>Math[mode==='min'?'ceil':'floor'](value/step)*step;
function stableWeight(id:string){
 let h=2166136261;for(const ch of id+':fictional-economy-v1')h=Math.imul(h^ch.charCodeAt(0),16777619);
 return .65+(h>>>0)%71/100;
}
/** Research preview for an unsigned hypothetical OPS opening team. No
 * mutation, no contracts/registration rights returned. Ordinary scenario
 * assumes annual cash wage equals full cap charge and no other payments.
 * Production contract rules are NOT yet calibrated to this allocation.
 * Existing game wage formula is used only as relative weights, with stable
 * market variation so rating alone does not decide price. */
export function hypotheticalOrdinaryOpsPayroll(team:Team,targetAnnualGameUnits?:number){
 const ref=leagueEconomyReferences.OPS,step=1000,rate=currencies.AUD[2];
 const minimum=roundStep(ref.ordinaryPlayerMinimumMinor/rate,step,'min');
 const floor=roundStep(ref.teamFloorMinor/rate,step,'min');
 const ceiling=roundStep(ref.teamCapMinor/rate,step,'max');
 const target=targetAnnualGameUnits??Math.round((floor+ceiling)/2/step)*step;
 if(!safeMoney(target)||target%step||target<floor||target>ceiling)throw Error('Target must fit the published ordinary scenario band');
 if(team.roster.length<1||team.roster.length>32||new Set(team.roster.map(p=>p.id)).size!==team.roster.length||
  team.roster.some(p=>p.contract||p.nextSeasonContract||p.loan)||team.loanedOut?.length)throw Error('Preview requires an unsigned fictional roster without commitments');
 const remaining=target-minimum*team.roster.length;
 if(remaining<0)throw Error('Target cannot cover every ordinary minimum');
 const weights=team.roster.map(p=>Math.max(1,requireMoney(getPlayerContract(p,team).annualWage))*stableWeight(p.id));
 const total=weights.reduce((sum,w)=>sum+w,0),units=remaining/step;
 const quotas=weights.map(w=>w/total*units);
 const shares=quotas.map(q=>Math.floor(q));
 const left=units-shares.reduce((sum,n)=>sum+n,0);
 const ranks=team.roster.map((p,i)=>({id:p.id,i,fraction:quotas[i]-shares[i]}))
   .sort((a,b)=>b.fraction-a.fraction||a.id.localeCompare(b.id));
 for(let j=0;j<left;j++)shares[ranks[j].i]++;
 const rows=team.roster.map((p,i)=>({playerId:p.id,annualGameUnits:minimum+shares[i]*step,
   annualLocalMinor:gameUnitsToLocalMinor(minimum+shares[i]*step,'AUD')}));
 if(rows.reduce((sum,p)=>sum+p.annualGameUnits,0)!==target)throw Error('Allocation failed');
 return {version:1 as const,kind:'hypothetical-ordinary-ops' as const,minimumGameUnits:minimum,floorGameUnits:floor,ceilingGameUnits:ceiling,
   targetGameUnits:target,targetLocalMinor:gameUnitsToLocalMinor(target,'AUD'),rows,
   notice:'Fictional research preview only; assumes ordinary cash equals cap charge. Not a real salary offer, registration or game contract.'};
}
