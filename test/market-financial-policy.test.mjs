import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {competitions,leagueKeys,showOpeningNames}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {buildMarketScenario}=await vite.ssrLoadModule('/src/game/marketCalibrationPrototype.ts');
const {newScenarioFinancialPolicy,policyDemand,policyOffer,policySign,policyValidTerms,policyDisplayHundredths,policyGameUnits,scenarioPayrollRegister}=await vite.ssrLoadModule('/src/game/marketFinancialPolicy.ts');
const {getTeamAnnualWages}=await vite.ssrLoadModule('/src/game/contracts.ts');
const {canSubmitFreeAgentOffer,signFreeAgent,validContractTerms}=await vite.ssrLoadModule('/src/game/freeAgents.ts');
showOpeningNames(2,2);
const before=JSON.stringify(competitions);
const unsigned=p=>{const {contract,nextSeasonContract,loan,...rest}=p;return rest;};
function scenario(key,i=0){
 const clubs=competitions[key].teams,players=clubs.flatMap(c=>c.roster);
 return buildMarketScenario({version:1,seed:7788,league:key,clubIndex:i,openingLeagueMean:players.reduce((n,p)=>n+p.overall,0)/players.length,
  template:{...structuredClone(clubs[i]),loanedOut:undefined,roster:clubs[i].roster.map(unsigned)}});
}
test('legacy default unchanged: limits, offer approval, actual signing/interest, old contract untouched',()=>{
 const stock=competitions.BSBL.teams[0],club={...stock,roster:stock.roster.slice(0,9)},p={...unsigned(competitions.BSBL.teams[1].roster[0]),id:'legacy-agent'};
 for(const annualWage of [75000,1000000,1001000]){
  const terms={annualWage,yearsRemaining:1,promisedMinutes:18},rules={replacementWageLimit:3000000,negotiatedTerms:terms};
  assert.equal(policyValidTerms(terms),validContractTerms(terms));
  assert.deepEqual(policyOffer(p,club,terms,{legacyRules:rules,offseason:true}),{...canSubmitFreeAgentOffer(p,club,true,rules),version:0});
  assert.deepEqual(policySign(p,club,terms,{legacyRules:rules,offseason:true}),signFreeAgent(club,p,true,rules));
 }
 assert.equal(JSON.stringify(competitions),before);
});
test('all 17 scenario policies: exact current payroll, term commitment, currency and genuinely affordable signing demand',t=>{
 for(const key of leagueKeys){
  const s=scenario(key),policy=newScenarioFinancialPolicy(s);
  const ledger=scenarioPayrollRegister(s.club,policy);
  assert.equal(ledger.years[0].cash,s.annualCashPayroll);assert.equal(ledger.years[0].cash,getTeamAnnualWages(s.club));
  assert.equal(ledger.years[0].charge,policy.capScope==='modeled'?null:s.annualCashPayroll);
  assert.equal(ledger.years[0].room,s.negotiatingRoom);
  for(const w of [0,policy.minimum,s.annualCashPayroll]){
   assert.equal(policyGameUnits(policyDisplayHundredths(w,policy),policy),w);
   assert.equal(policyGameUnits(policyDisplayHundredths(w,policy)+1,policy),null);
  }
  // Disposable scenario standing in for a roster after departures, not a
  // release of a live signed player. No retained contract is rewritten.
  const club={...s.club,roster:s.club.roster.filter(p=>p.role!=='Starter').slice(0,7)};
  const origin=scenario(key,1).club;
  const candidate=unsigned(origin.roster.find(p=>p.role==='Depth')??origin.roster.at(-1));
  const terms=policyDemand(candidate,club,policy);
  assert.ok(policyValidTerms(terms,policy));
  const reject={...terms,annualWage:terms.annualWage-1000};
  assert.equal(policyOffer(candidate,club,reject,{policy}).approved,false);
  assert.equal(policySign(candidate,club,reject,{policy}),club);
  const decision=policyOffer(candidate,club,terms,{policy});
  assert.equal(decision.approved,true,key+' '+decision.reason);
  const signed=policySign(candidate,club,terms,{policy});
  assert.equal(signed.roster.at(-1).contract.annualWage,terms.annualWage);
  assert.deepEqual(signed.roster.slice(0,-1),club.roster);
  assert.equal(scenarioPayrollRegister(signed,policy).years[0].cash,getTeamAnnualWages(club)+terms.annualWage);
  assert.equal(policyOffer(candidate,signed,terms,{policy}).approved,false);
  t.diagnostic(JSON.stringify({league:key,demand:terms.annualWage,minimum:policy.minimum,annualLimit:policy.annualLimit,remaining:scenarioPayrollRegister(signed,policy).years[0].room}));
 }
 assert.equal(JSON.stringify(competitions),before);
});
test('NABL offer > old global ceiling works in synthetic policy only; future commitments and unsupported charge fail closed',()=>{
 const s=scenario('NABL'),policy=newScenarioFinancialPolicy(s);
 const p=unsigned(scenario('NABL',1).club.roster[0]);
 const club={...s.club,roster:s.club.roster.slice(0,5)};
 const demand=policyDemand(p,club,policy);
 assert.ok(demand.annualWage>1000000);
 assert.equal(policyValidTerms(demand),false);assert.equal(policyValidTerms(demand,policy),true);
 assert.equal(policyOffer(p,club,demand,{policy}).approved,true);
 const future={...club,roster:club.roster.map((x,i)=>i===0?{...x,contract:{...x.contract,yearsRemaining:1},nextSeasonContract:{annualWage:policy.annualLimit-1000,yearsRemaining:2,status:'Secure'}}:x)};
 const multiyear={...demand,yearsRemaining:2};
 assert.equal(policyOffer(p,future,multiyear,{policy}).approved,false);
 assert.match(policyOffer(p,future,multiyear,{policy}).reason,/future/);
 assert.equal(policyOffer(p,{...club,roster:[...club.roster,{...p,contract:{annualWage:policy.annualLimit,yearsRemaining:1,status:'Secure'}}]},demand,{policy}).approved,false);
 assert.throws(()=>scenarioPayrollRegister({...club,loanedOut:[p]},policy),/Unsupported/);
 assert.throws(()=>scenarioPayrollRegister({...club,roster:[p]},policy),/Unsupported/);
 assert.throws(()=>scenarioPayrollRegister(club,{...policy,annualLimit:policy.annualLimit*2}),/bound/);
});
test('cross-tier source required, no origin/nationality shortcut for prime star, signed contracts cannot be re-signed',()=>{
 const s=scenario('BSBL'),policy=newScenarioFinancialPolicy(s),club={...s.club,roster:s.club.roster.slice(0,3)};
 const source=scenario('NABL'),prior=source.club.roster[0],star={...unsigned(prior),overall:91,age:27,role:'Starter'};
 const demand=policyDemand(star,club,policy);
 assert.equal(policyOffer(star,club,demand,{policy}).approved,false);
 const decision=policyOffer(star,club,demand,{policy,origin:{club:source.club,league:'NABL'}});
 assert.equal(decision.approved,false);assert.match(decision.reason,/league|role/);
 assert.deepEqual(policyDemand(star,{...club,nation:'United States'},policy),demand);
 assert.equal(policyOffer(prior,club,demand,{policy}).approved,false);
 assert.equal(policySign(prior,club,demand,{policy}),club);
 assert.throws(()=>scenarioPayrollRegister(competitions.BSBL.teams[0],policy),/bound/);
 assert.equal(JSON.stringify(competitions),before);
});
