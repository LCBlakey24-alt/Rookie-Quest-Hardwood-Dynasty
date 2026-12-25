import type {LeagueKey} from '../data/competitions';
import type {Player,Team,PlayerContract} from '../types/basketball';
import {canSignFreeAgent,canSubmitFreeAgentOffer,signFreeAgent,createFreeAgentContract,validContractTerms,contractMinutes,MAX_RECOMMENDED_ROSTER_SIZE,type ContractTerms,type SigningRules} from './freeAgents';
import {getTeamAnnualWages} from './contracts';
import {currencyFor,currencies} from './currency';
import {marketPrototypeBands,buildMarketScenario} from './marketCalibrationPrototype';
import {leagueMoveObjection,leaguePrestige} from './leaguePrestige';
import {seededDrawKey} from './competitionRules';

/** Isolated financial-policy adapter, not a production caller. Missing config
 * selects exact legacy implementation. Version 1 exists only for synthetic
 * scenario clubs, not career saves, real contracts or registration advice. */
type Scenario=ReturnType<typeof buildMarketScenario>;
export type LegacyPolicy={version:0};
export type ScenarioPolicy={version:1;kind:'synthetic-market-policy';league:LeagueKey;clubId:string;
 annualLimit:number;annualRevenue:number;nonPlayerOperations:number;openingPayroll:number;openingRosterSize:number;minimum:number;maximumIndividual:number;rosterLimit:number;
 capScope:Scenario['capScope'];currency:Scenario['currency']};
export type FinancialPolicy=LegacyPolicy|ScenarioPolicy;
const legacy:LegacyPolicy={version:0};
const step=1000;
const ceilStep=(w:number)=>Math.ceil(w/step)*step;
const floorStep=(w:number)=>Math.floor(w/step)*step;
const safe=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const eligibleTerm=(t:ContractTerms)=>[1,2,3].includes(t.yearsRemaining)&&contractMinutes.includes(t.promisedMinutes);
export function newScenarioFinancialPolicy(s:Scenario):ScenarioPolicy{
 if(s.version!==1||s.kind!=='isolated-scenario'||!s.club.id.startsWith('market-club-v1:')||
 !safe(s.annualCashPayroll)||s.annualCashPayroll!==getTeamAnnualWages(s.club)||!safe(s.negotiatingRoom))throw Error('Synthetic scenario only');
 const band=marketPrototypeBands[s.league],annualLimit=s.annualCashPayroll+s.negotiatingRoom;
 if(!safe(annualLimit)||s.annualCashPayroll<band.min||s.annualCashPayroll>band.max||
 s.capScope!==band.kind||s.currency!==currencyFor('league',s.league).code||
 annualLimit>s.annualRevenue-s.nonPlayerOperations||band.kind!=='modeled'&&annualLimit>band.max)throw Error('Invalid scenario policy bounds');
 return {version:1,kind:'synthetic-market-policy',league:s.league,clubId:s.club.id,annualLimit,annualRevenue:s.annualRevenue,nonPlayerOperations:s.nonPlayerOperations,openingPayroll:s.annualCashPayroll,
 openingRosterSize:s.club.roster.length,minimum:band.minimum,maximumIndividual:floorStep(annualLimit-(7*band.minimum)),
 rosterLimit:MAX_RECOMMENDED_ROSTER_SIZE,capScope:band.kind,currency:s.currency};
}
function assertBound(p:ScenarioPolicy,club:Team){
 const band=marketPrototypeBands[p.league];
 if(p.version!==1||p.kind!=='synthetic-market-policy'||p.clubId!==club.id||!club.id.startsWith('market-club-v1:')||
 !band||p.minimum!==band.minimum||p.capScope!==band.kind||p.currency!==currencyFor('league',p.league).code||
 !safe(p.annualRevenue)||!safe(p.nonPlayerOperations)||p.annualLimit>p.annualRevenue-p.nonPlayerOperations||!safe(p.annualLimit)||!safe(p.openingPayroll)||p.openingPayroll<band.min||p.openingPayroll>band.max||
 p.annualLimit<p.openingPayroll||p.rosterLimit!==MAX_RECOMMENDED_ROSTER_SIZE||
 p.maximumIndividual!==floorStep(p.annualLimit-7*p.minimum)||!Number.isInteger(p.openingRosterSize)||p.openingRosterSize<8||p.openingRosterSize>15||
 band.kind!=='modeled'&&p.annualLimit>band.max)throw Error('Policy not bound to this synthetic club');
}
export function policyValidTerms(terms:ContractTerms,policy:FinancialPolicy=legacy){
 if(policy.version===0)return validContractTerms(terms);
 if(policy.version!==1)return false;
 return safe(terms.annualWage)&&terms.annualWage>=policy.minimum&&terms.annualWage<=policy.maximumIndividual&&terms.annualWage%step===0&&eligibleTerm(terms);
}
/** Fixed game UI hundredths (NOT ISO minor units, particularly JPY/KRW).
 * Nonrepresentable input is rejected, never rounded across budget or terms. */
export function policyDisplayHundredths(gameUnits:number,policy:ScenarioPolicy){
 if(!safe(gameUnits))throw Error('Invalid game units');
 const n=gameUnits*currencies[policy.currency][2];if(!safe(n))throw Error('Unsafe display amount');return n;
}
export function policyGameUnits(displayHundredths:number,policy:ScenarioPolicy){
 if(!safe(displayHundredths)||displayHundredths%currencies[policy.currency][2]!==0)return null;
 return displayHundredths/currencies[policy.currency][2];
}
const supportedDeal=(d:PlayerContract|undefined):d is PlayerContract=>!!d&&safe(d.annualWage)&&d.annualWage>0&&d.annualWage%step===0&&[1,2,3].includes(d.yearsRemaining);
export function scenarioPayrollRegister(club:Team,policy:ScenarioPolicy){
 assertBound(policy,club);
 if(club.loanedOut?.length||club.roster.length>policy.rosterLimit||new Set(club.roster.map(x=>x.id)).size!==club.roster.length)throw Error('Unsupported scenario registration');
 const rows:{playerId:string;year:number;cash:number;charge:number|null}[]=[];
 for(const player of club.roster){
  if(!player.id.startsWith('market-v1:')||player.loan||!supportedDeal(player.contract)||
   player.nextSeasonContract&&(!supportedDeal(player.nextSeasonContract)||player.contract.yearsRemaining!==1))throw Error('Unsupported scenario contract/loan/commitment');
  const add=(d:PlayerContract,start:number)=>{for(let i=0;i<d.yearsRemaining;i++)rows.push({playerId:player.id,year:start+i,cash:d.annualWage,charge:policy.capScope==='modeled'?null:d.annualWage});};
  add(player.contract,0);if(player.nextSeasonContract)add(player.nextSeasonContract,1);
 }
 const years=[0,1,2,3].map(year=>{
  const current=rows.filter(r=>r.year===year);
  const cash=current.reduce((n,r)=>n+r.cash,0);
  if(!safe(cash))throw Error('Unsafe payroll');
  return {year,players:current.length,cash,charge:policy.capScope==='modeled'?null:cash,room:policy.annualLimit-cash};
 });
 return {rows,years,scope:policy.capScope,chargeAssumption:policy.capScope==='modeled'?'unknown':'ordinary/covered-only hypothetical',legacyFallback:false};
}
function sourceLeague(player:Player):LeagueKey|null{
 const parts=player.id.split(':');
 return parts.length===5&&parts[0]==='market-v1'&&Object.hasOwn(marketPrototypeBands,parts[2])?parts[2] as LeagueKey:null;
}
const validUnsigned=(player:Player)=>sourceLeague(player)!==null&&!player.contract&&!player.nextSeasonContract&&!player.loan;
/** Deterministic actual opening demand for the hypothetical destination at
 * its market scale, not cut down to a buyer's remaining cash. Old source
 * club/league and eligibility are separate from nationality. */
export function policyDemand(player:Player,club:Team,policy:FinancialPolicy=legacy,lastWage?:number):ContractTerms{
 if(policy.version===0){
  const d=createFreeAgentContract(player,club,lastWage);
  return {annualWage:d.annualWage,yearsRemaining:d.yearsRemaining as 1|2|3,promisedMinutes:player.role==='Starter'?28:player.role==='Rotation'?18:8};
 }
 assertBound(policy,club);
 if(!validUnsigned(player)||!Number.isFinite(player.overall)||player.overall<50||player.overall>99||!Number.isFinite(player.age)||player.age<18||!Number.isFinite(player.potential))throw Error('Synthetic unsigned professional only');
 const counter=seededDrawKey('market-policy-v1',player.id)%31;
 const role={Starter:1.5,Rotation:1,Depth:.67,Prospect:.58}[player.role];
 const level=69+(leaguePrestige[policy.league]-59)*.36;
 const marketMean=policy.openingPayroll/policy.openingRosterSize;
 const demand=marketMean*role*Math.pow(player.overall/level,2.8)*(.85+counter/100)*(player.age>=33 ? .88 : 1);
 // A previous actual wage is considered only on same-market scenario
 // renewals, not copied to a different country's currency or club budget.
 const prior=sourceLeague(player)===policy.league&&lastWage!==undefined&&safe(lastWage)?lastWage:0;
 const annualWage=Math.max(policy.minimum,ceilStep(Math.max(demand,prior*.95)));
 return {annualWage,yearsRemaining:player.age>=32?1:player.role==='Prospect'?2:1,promisedMinutes:player.role==='Starter'?28:player.role==='Rotation'?18:8};
}
export type SyntheticOrigin={club:Team;league:LeagueKey};
export type PolicyOptions={policy?:FinancialPolicy;offseason?:boolean;legacyRules?:SigningRules;lastWage?:number;origin?:SyntheticOrigin};
export function policyOffer(player:Player,club:Team,terms:ContractTerms,options:PolicyOptions={}){
 const policy=options.policy??legacy;
 if(policy.version===0){
  const rules={...options.legacyRules,...(options.lastWage!==undefined?{lastWage:options.lastWage}:{}),negotiatedTerms:terms};
  return {...canSubmitFreeAgentOffer(player,club,options.offseason,rules),version:0 as const};
 }
 const ledger=scenarioPayrollRegister(club,policy);
 const figures={version:1 as const,wageBudget:policy.annualLimit,wageLimit:policy.annualLimit,projectedWages:ledger.years[0].cash+(safe(terms.annualWage)?terms.annualWage:0),
  ledger};
 const deny=(reason:string)=>({...figures,approved:false,reason});
 if(!validUnsigned(player)||club.roster.some(p=>p.id===player.id))return deny('Synthetic unsigned unregistered player required');
 if(player.age<18||!Number.isFinite(player.age)||!Number.isFinite(player.overall)||player.overall<50||player.overall>99||!Number.isFinite(player.potential))return deny('Invalid professional player profile');
 if(!policyValidTerms(terms,policy))return deny('Salary or contract term exceeds modeled market bounds');
 if(ledger.years.some(y=>y.year<terms.yearsRemaining&&(y.cash+terms.annualWage>policy.annualLimit||y.players>=policy.rosterLimit)))return deny('Current or future cash/roster limit exceeded');
 const from=sourceLeague(player)!;
 if(from!==policy.league){
  const origin=options.origin;
  const parts=player.id.split(':');
  if(!origin||origin.league!==from||origin.club.id!=='market-club-v1:'+parts.slice(1,4).join(':'))return deny('Verified synthetic origin needed');
  const refusal=leagueMoveObjection(player,origin.club,club,{from,to:policy.league},false,false,terms.promisedMinutes);
  if(refusal)return deny(refusal);
 }
 const demand=policyDemand(player,club,policy,options.lastWage);
 if(terms.annualWage<demand.annualWage||terms.promisedMinutes<demand.promisedMinutes)return deny('Player declines salary or role below actual modeled demand');
 return {...figures,approved:true,reason:'Scenario cash, future commitments and actual demand fit',demand};
}
export function policySign(player:Player,club:Team,terms:ContractTerms,options:PolicyOptions={}):Team{
 const policy=options.policy??legacy;
 if(policy.version===0){
  const rules={...options.legacyRules,...(options.lastWage!==undefined?{lastWage:options.lastWage}:{}),negotiatedTerms:terms};
  // Use actual legacy signing path, including the separate interest check.
  if(!canSignFreeAgent(player,club,options.offseason,rules).approved)return club;
  return signFreeAgent(club,player,options.offseason,rules);
 }
 if(!policyOffer(player,club,terms,options).approved)return club;
 return {...club,roster:[...club.roster,{...player,contract:{...terms,status:player.role==='Prospect'?'Youth Deal':'Secure'}}]};
}
