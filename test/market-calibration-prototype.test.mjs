import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {competitions,leagueKeys,showOpeningNames}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {buildMarketScenario,marketPrototypeBands}=await vite.ssrLoadModule('/src/game/marketCalibrationPrototype.ts');
const {getTeamAnnualWages,getPlayerContract}=await vite.ssrLoadModule('/src/game/contracts.ts');
const {leaguePrestige}=await vite.ssrLoadModule('/src/game/leaguePrestige.ts');
const {simulateGame}=await vite.ssrLoadModule('/src/game/simulateGame.ts');
const {createSeededRng}=await vite.ssrLoadModule('/src/game/rng.ts');
const {applyPostGameDevelopment}=await vite.ssrLoadModule('/src/game/playerDevelopment.ts');
const {createDefaultRotation}=await vite.ssrLoadModule('/src/game/rotation.ts');
const {leagueMoveObjection}=await vite.ssrLoadModule('/src/game/leaguePrestige.ts');
const {BSBL_RULES}=await vite.ssrLoadModule('/src/game/competitionRules.ts');
showOpeningNames(2,2);
const original=JSON.stringify(competitions);
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
const q=(a,p)=>[...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*p)];
const stockMean=Object.fromEntries(leagueKeys.map(k=>[k,mean(competitions[k].teams.flatMap(c=>c.roster.map(p=>p.overall)))]));
const unsigned=c=>({...structuredClone(c),loanedOut:undefined,roster:c.roster.map(({contract,nextSeasonContract,loan,...p})=>p)});
const input=(k,i,seed=20261225)=>({version:1,seed,league:k,template:unsigned(competitions[k].teams[i]),openingLeagueMean:stockMean[k],clubIndex:i});
const scenario=(k,i,seed)=>buildMarketScenario(input(k,i,seed));
test('all 17 exact current opening cohorts, synthetic coherent budgets, no source mutation or signed contract overwrite',t=>{
 assert.deepEqual(Object.keys(marketPrototypeBands).sort(),[...leagueKeys].sort());
 const report=[];
 for(const key of leagueKeys){
  const before=competitions[key].teams.flatMap(c=>c.roster.map(p=>({ovr:p.overall,wage:getPlayerContract(p,c).annualWage})));
  const candidates=competitions[key].teams.map((_,i)=>scenario(key,i)),band=marketPrototypeBands[key];
  for(const c of candidates){
   assert.equal(c.kind,'isolated-scenario');
   assert.equal(c.annualCashPayroll,getTeamAnnualWages(c.club));
   assert.ok(c.annualCashPayroll>=band.min&&c.annualCashPayroll<=band.max&&c.reserve>=0&&c.negotiatingRoom>=0);
   assert.equal(c.annualRevenue,c.annualCashPayroll+c.nonPlayerOperations+c.reserve);
   assert.ok(c.club.roster.every(p=>p.id.startsWith('market-v1:')&&p.contract.annualWage>=band.minimum&&p.contract.annualWage%1000===0&&p.overall<=p.potential&&p.overall>=50));
   if(band.kind!=='modeled')assert.ok(c.annualCashPayroll+c.negotiatingRoom<=band.max&&c.capChargeScenario===c.annualCashPayroll);
   else assert.equal(c.capChargeScenario,null);
  }
  const after=candidates.flatMap(c=>c.club.roster.map(p=>({ovr:p.overall,wage:p.contract.annualWage})));
  const medianWage=q(after.map(r=>r.wage),.5),topOvr=q(after.map(r=>r.ovr),.9);
  const gems=after.filter(r=>r.wage<=medianWage&&r.ovr>=topOvr).length;
  report.push({league:key,players:after.length,beforeMeanWage:mean(before.map(r=>r.wage)),afterMeanWage:mean(after.map(r=>r.wage)),beforeMeanOvr:stockMean[key],afterMeanOvr:mean(after.map(r=>r.ovr)),afterP10:q(after.map(r=>r.ovr),.1),afterP90:topOvr,gemCount:gems,explicitGemCount:candidates.filter(c=>c.gemId).length});
 }
 assert.equal(JSON.stringify(competitions),original);
 const rows=Object.fromEntries(report.map(r=>[r.league,r]));
 assert.ok(rows.NABL.afterMeanOvr>rows.BSBL.afterMeanOvr+8);
 assert.ok(rows.NABL.afterMeanWage>rows.BSBL.afterMeanWage*25);
 assert.ok(rows.BSBL.afterP90>rows.NABL.afterP10,'broad overlap not rigid tier ceiling');
 assert.ok(report.reduce((n,r)=>n+r.explicitGemCount,0)>10);
 assert.ok(report.reduce((n,r)=>n+r.gemCount,0)>10);
 for(const r of report)t.diagnostic(JSON.stringify(r));
});
test('seed stability, country and name do not affect wages or skill; reject existing signed input',()=>{
 const a=input('BSBL',0);
 const first=buildMarketScenario(a);
 assert.deepEqual(buildMarketScenario(a),first);
 const altered={...a,template:{...a.template,nation:'United States',roster:a.template.roster.map(p=>({...p,name:'Different name'}))}};
 const second=buildMarketScenario(altered);
 assert.deepEqual(second.club.roster,first.club.roster);
 assert.notDeepEqual(scenario('BSBL',0,999).club.roster,first.club.roster);
 const signed={...a,template:{...a.template,roster:a.template.roster.map((p,i)=>i===0?{...p,contract:{annualWage:55555,yearsRemaining:3,status:'Secure'}}:p)}};
 assert.throws(()=>buildMarketScenario(signed),/Unsigned synthetic/);
 assert.equal(signed.template.roster[0].contract.annualWage,55555);
});
test('actual possession simulations and development across 3 labeled scenario seasons: neutral rule benchmark, not full career rollout',t=>{
 const seeds=[11,23,41],result=[];
 for(const seed of seeds){
  let low=scenario('BSBL',0,seed).club,high=scenario('NABL',0,seed).club;
  const wageLow=getTeamAnnualWages(low),wageHigh=getTeamAnnualWages(high);
  let highWins=0,total=0;
  for(let season=1;season<=3;season++){
   for(let n=0;n<6;n++){
    const home=n%2?high:low,away=n%2?low:high;
    const options={neutralVenue:true,competitionRulesId:BSBL_RULES.id,rng:createSeededRng(seed*100+season*10+n)};
    const game=simulateGame(home,away,options);
    assert.ok(game.homeScore!==game.awayScore&&game.homeScore>0&&game.awayScore>0);
    if(game.winnerTeamId===high.id)highWins++;
    total++;
    const fixtureId='prototype-'+seed+'-'+season+'-'+n;
    const develop=club=>applyPostGameDevelopment(club,createDefaultRotation(club),{season,fixtureId,box:club.id===home.id?game.homeBoxScore:game.awayBoxScore}).team;
    low=develop(low);high=develop(high);
    assert.equal(getTeamAnnualWages(low),wageLow);assert.equal(getTeamAnnualWages(high),wageHigh);
   }
  }
  result.push({seed,highWins,total,highMean:mean(high.roster.map(p=>p.overall)),lowMean:mean(low.roster.map(p=>p.overall))});
 }
 const wins=result.reduce((n,r)=>n+r.highWins,0),games=result.reduce((n,r)=>n+r.total,0);
 assert.ok(wins>games/2&&wins<games,'better market usually wins, not guaranteed');
 t.diagnostic(JSON.stringify({neutralCrossTierGames:games,highWins:wins,result}));
 // Existing ambition logic remains an independent migration gate, not a
 // nationality bias. A prime star can reject a cheap lower-tier move.
 const from=scenario('NABL',0).club,to=scenario('BSBL',0).club;
 const star={...from.roster[0],age:27,overall:91,role:'Starter'};
 assert.match(leagueMoveObjection(star,from,to,{from:'NABL',to:'BSBL'},false,false,8),/league|role/);
 assert.equal(JSON.stringify(competitions),original);
});
