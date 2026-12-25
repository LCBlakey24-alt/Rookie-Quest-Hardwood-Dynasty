import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {competitions,leagueKeys,showOpeningNames}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {getPlayerContract,getTeamAnnualWages}=await vite.ssrLoadModule('/src/game/contracts.ts');
const {playerSkills}=await vite.ssrLoadModule('/src/game/playerSkills.ts');
const {currencyFor,currencies}=await vite.ssrLoadModule('/src/game/currency.ts');
const {academyFor,academyNamesFor,academyPathway,ACADEMY_DEAL_WAGE}=await vite.ssrLoadModule('/src/game/britishAcademy.ts');
const references=JSON.parse(readFileSync(new URL('../docs/league-market-evidence-v1.json',import.meta.url),'utf8'));
const describe=(values)=>{
 if(!values.length)return {n:0,mean:null,median:null,p10:null,p90:null,min:null,max:null};
 const s=[...values].sort((a,b)=>a-b);
 assert.ok(s.every(Number.isFinite));
 const q=p=>{const index=(s.length-1)*p;const low=Math.floor(index);return s[low]+(s[Math.ceil(index)]-s[low])*(index-low);};
 return {n:s.length,mean:s.reduce((a,b)=>a+b,0)/s.length,median:q(.5),p10:q(.1),p90:q(.9),min:s[0],max:s.at(-1)};
};
const by=(rows,selector)=>Object.fromEntries([...new Set(rows.map(selector))].sort().map(k=>[k,rows.filter(r=>selector(r)===k)]));
const ageBand=p=>p.age<21?'under21':p.age<25?'21–24':p.age<30?'25–29':p.age<35?'30–34':'35+';
const stats=rows=>({wageGameUnits:describe(rows.map(r=>r.wage)),overall:describe(rows.map(r=>r.overall)),age:describe(rows.map(r=>r.age))});
test('percentiles interpolate, singleton and missing values are explicit',()=>{
 assert.deepEqual(describe([10,20,30,40]),{n:4,mean:25,median:25,p10:13,p90:37,min:10,max:40});
 assert.equal(describe([]).mean,null);assert.equal(describe([5]).p90,5);
});
test('evidence covers every configured senior league; unknowns and restricted samples are not averages',()=>{
 assert.deepEqual(Object.keys(references.leagues).sort(),[...leagueKeys].sort());
 assert.equal(references.leagues.JPL.benchmarks.baseCompensationBands.reduce((s,r)=>s+r.count,0),350);
 assert.equal(references.leagues.KPL.benchmarks.coveredMeanCalculated,26874671000/173);
 for(const [league,row] of Object.entries(references.leagues)){
  assert.ok(row.counterpart&&row.status&&row.note&&row.season,league);
  if(row.status==='unavailable')assert.equal(row.source,null);
  else assert.match(row.source,/^https:\/\//);
  assert.equal(row.averageIndividualSalary,undefined,'no inferred full market average');
 }
});
test('exact current expanded-v2 GM opening cohorts: every club, actual wages/ratings, youth separate, no mutation',t=>{
 // Same calls as new GM career in App.tsx. Isolated Vitest/Vite process only.
 showOpeningNames(2,2);
 try{
  const original=JSON.stringify(competitions);
  const report={schemaVersion:1,release:'v'+JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version,recipe:'showOpeningNames(2,2) / talentBalance=2',sourceCommit:process.env.GITHUB_SHA??null,
   quantile:'linear interpolation at (n-1)*p; equally weighted registered senior players and clubs separately',currencyBasis:'fixed game display rates, not FX; localMajor = game units * rate / 100',leagues:{}};
  const allIds=new Set();
  for(const key of leagueKeys){
   const clubs=competitions[key].teams,currency=currencyFor('league',key).code,rate=currencies[currency][2];
   const rows=clubs.flatMap(club=>club.roster.map(p=>{
    assert.ok(!allIds.has(p.id),'duplicate player '+p.id);allIds.add(p.id);
    return {id:p.id,clubId:club.id,clubNation:club.nation,role:p.role,position:p.position,archetype:p.archetype,age:p.age,overall:p.overall,
     wage:getPlayerContract(p,club).annualWage,explicit:!!p.contract,skills:playerSkills(p)};
   }));
   const payrolls=clubs.map(club=>{
    const payroll=rows.filter(r=>r.clubId===club.id).reduce((s,r)=>s+r.wage,0);
    assert.equal(payroll,getTeamAnnualWages(club));return payroll;
   });
   assert.ok(rows.length>0&&rows.every(p=>Number.isSafeInteger(p.wage)&&p.wage>=0&&p.overall>=0&&p.overall<=99));
   const skillKeys=Object.keys(rows[0].skills).sort();
   const youth=clubs.flatMap(club=>academyFor(undefined,club,1,20261225,undefined,academyNamesFor(key,clubs)).prospects.map(x=>x.player));
   const medianWage=describe(rows.map(r=>r.wage)).median,eliteOvr=describe(rows.map(r=>r.overall)).p90;
   const league={
    clubCount:clubs.length,registeredPlayers:rows.length,currency,localMajorPerGameUnit:rate/100,explicitContracts:rows.filter(r=>r.explicit).length,implicitWages:rows.filter(r=>!r.explicit).length,
    ...stats(rows),wageLocalMajor:describe(rows.map(r=>r.wage*rate/100)),payrollGameUnits:describe(payrolls),payrollLocalMajor:describe(payrolls.map(p=>p*rate/100)),
    skills:Object.fromEntries(skillKeys.map(k=>[k,describe(rows.map(r=>r.skills[k]))])),
    byPosition:Object.fromEntries(Object.entries(by(rows,r=>r.position)).map(([k,v])=>[k,stats(v)])),
    byAge:Object.fromEntries(Object.entries(by(rows,ageBand)).map(([k,v])=>[k,stats(v)])),
    byRole:Object.fromEntries(Object.entries(by(rows,r=>r.role)).map(([k,v])=>[k,stats(v)])),
    byClubNation:Object.fromEntries(Object.entries(by(rows,r=>r.clubNation)).map(([k,v])=>[k,stats(v)])),
    lowWageHighSkillCount:rows.filter(r=>r.wage<=medianWage&&r.overall>=eliteOvr).length,
    youth:{scenarioSeed:20261225,prospectCount:youth.length,age:describe(youth.map(p=>p.age)),overall:describe(youth.map(p=>p.overall)),promotionDealGameUnits:ACADEMY_DEAL_WAGE,actualWages:null,pathway:academyPathway(key)},
    realReference:references.leagues[key],nationality:'not encoded on opening Player; club location is not player nationality'
   };
   assert.ok(league.skills&&Object.keys(league.skills).length>10);
   assert.equal(league.explicitContracts+league.implicitWages,rows.length);
   assert.equal(Object.values(league.byRole).reduce((n,r)=>n+r.overall.n,0),rows.length);
   report.leagues[key]=league;
   t.diagnostic(JSON.stringify({league:key,clubs:clubs.length,players:rows.length,wage:league.wageGameUnits,payroll:league.payrollGameUnits,overall:league.overall,gemCount:league.lowWageHighSkillCount,youth:youth.length}));
  }
  assert.equal(JSON.stringify(competitions),original);
  assert.equal(Object.keys(report.leagues).length,leagueKeys.length);
  // Pairwise overlap of observed player OVR 10th–90th intervals. Not real-world ability rankings.
  report.overlap=[];
  for(let i=0;i<leagueKeys.length;i++)for(let j=i+1;j<leagueKeys.length;j++){
   const a=leagueKeys[i],b=leagueKeys[j],x=report.leagues[a].overall,y=report.leagues[b].overall;
   report.overlap.push({a,b,sharedOvrWidth:Math.max(0,Math.min(x.p90,y.p90)-Math.max(x.p10,y.p10))});
  }
  mkdirSync('audit-results',{recursive:true});
  writeFileSync('audit-results/league-opening-audit-v1.json',JSON.stringify(report,null,2)+'\n');
 }finally{showOpeningNames(2);}
});
