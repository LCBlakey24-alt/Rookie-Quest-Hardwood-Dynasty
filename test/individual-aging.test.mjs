import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const server=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>server.close());
const load=name=>server.ssrLoadModule('/src/game/'+name+'.ts');
const {ageCareerPlayer,playerRetiresThisOffseason}=await load('careerPipeline');
const {initialCurve,validCurve,peakAgeEstimate,agingEnabledAt,ageCurveDevelopmentMultiplier}=await load('careerAging');
const {playerSkills}=await load('playerSkills');
const {detailedSkills}=await load('courtSkills');
const {physicalProfile}=await load('physicalProfile');
const {derivePlayerAttributes}=await load('playerAttributes');
const {developmentAfterGame}=await load('playerDevelopment');
const {projectOffseasonRoster}=await load('contractOffseason');
const {simulateGame}=await load('simulateGame');
const {createSeededRng}=await load('rng');
const {competitions}=await server.ssrLoadModule('/src/data/competitions.ts');
const [club,opponent]=competitions.BSBL.teams;
const original={...club.roster[0],age:22,overall:76,potential:92,form:70,morale:70,fatigue:0,campSkillGains:{pass:3},skills:{...club.roster[0].skills,finish:75,pass:70}};
const detail=p=>detailedSkills(p,playerSkills(p));
test('no in-season rewrite and deterministic individual curves across ages, archetypes and identities',()=>{
 const before=JSON.stringify(original);
 assert.equal(validCurve(original),undefined);
 assert.equal(peakAgeEstimate(original,true),undefined);
 const untouched=playerSkills(original);
 assert.deepEqual(playerSkills({...original,careerAging:undefined}),untouched);
 const early=ageCareerPlayer(original,true);
 assert.equal(early.age,23);assert.equal(early.overall,original.overall);assert.equal(early.potential,original.potential);
 assert.deepEqual(playerSkills(early),untouched);
 assert.equal(JSON.stringify(original),before);
 assert.deepEqual(initialCurve(original),initialCurve({...original,age:40,overall:99,morale:20,form:20}));
 assert.deepEqual(ageCareerPlayer(original,true),ageCareerPlayer(JSON.parse(before),true));
 const samples=Array.from({length:120},(_,i)=>initialCurve({...original,id:'synthetic-'+i,archetype:i%2?'Slasher':'Floor General'}));
 assert.ok(new Set(samples.map(x=>x.peakAge)).size>=6);
 assert.ok(samples.every(x=>x.athleticPeakAge<x.peakAge&&x.technicalPeakAge>x.peakAge));
 const avg=a=>a.reduce((s,c)=>s+c.peakAge,0)/a.length;
 assert.ok(avg(samples.filter((_,i)=>i%2===0))>avg(samples.filter((_,i)=>i%2===1)));
 assert.match(peakAgeEstimate(early,true),/^Est\. peak age \d+–\d+$/);
 assert.equal(peakAgeEstimate(early,false),undefined,'outside clubs do not expose the hidden curve');
 assert.equal(peakAgeEstimate({...early,careerAging:{version:1,peakAge:999}},true),undefined);
});
test('old foreign seasons use legacy aging; the next managed offseason activates current curve only',()=>{
 const veteran={...original,age:38};
 const prior=ageCareerPlayer(veteran,false);
 assert.equal(prior.overall,veteran.overall-2);assert.equal(prior.careerAging,undefined);
 assert.equal(agingEnabledAt(8,7),false);assert.equal(agingEnabledAt(8,8),true);
 const now=ageCareerPlayer(prior,true);
 assert.equal(now.age,40);assert.ok(now.overall>=prior.overall-4);
 assert.ok(now.careerAging.athleticLoss<=4);
 const current={...club,roster:club.roster.map(p=>({...p,contract:{annualWage:50000,yearsRemaining:3,status:'Secure'}}))};
 const snapshot=JSON.stringify(current);
 const next=projectOffseasonRoster(current).team;
 assert.ok(next.roster.length>0&&next.roster.every(p=>p.careerAging?.version===1));
 assert.equal(JSON.stringify(current),snapshot);
 assert.deepEqual(projectOffseasonRoster(current).team,next);
});
test('athletic attributes deteriorate faster than technical ones; explicit training is never double-counted',()=>{
 let p=original;
 const before=playerSkills(p), startDetail=detail(p), startBody=physicalProfile(p,startDetail);
 for(let i=0;i<16;i++)p=ageCareerPlayer(p,true);
 assert.equal(p.age,38);assert.ok(p.overall<original.overall);
 assert.ok(p.careerAging.athleticLoss>p.careerAging.technicalLoss);
 const after=playerSkills(p), ratings=detail(p),body=physicalProfile(p,ratings);
 assert.ok(before.finish-after.finish>before.pass-after.pass);
 assert.ok(startDetail.speedOffBall>ratings.speedOffBall&&startBody.approachJump>body.approachJump);
 assert.equal(startBody.height,body.height);assert.equal(startBody.wingspan,body.wingspan);
 assert.equal(playerSkills(p).pass-playerSkills({...p,campSkillGains:undefined}).pass,3);
 assert.equal(p.skills.pass,original.skills.pass);
 const trained={...p,campSkillGains:{...p.campSkillGains,pass:5}};
 assert.equal(playerSkills(trained).pass,after.pass+2);
 assert.ok(derivePlayerAttributes(p).basketballIq>derivePlayerAttributes(p).athleticism);
 assert.ok(developmentAfterGame({...p,potential:99},32).progressGain<developmentAfterGame({...original,potential:99},32).progressGain);
 assert.ok(ageCurveDevelopmentMultiplier(p)<=.2);
 assert.deepEqual(ageCareerPlayer(p,true),ageCareerPlayer(JSON.parse(JSON.stringify(p)),true));
});
test('40-season cohorts retain varied peaks, controlled decline, rating bounds and retirement',()=>{
 const ages=new Set();let retired=0;
 for(let i=0;i<120;i++){
  let p={...original,id:'cohort-'+i,age:18+i%4,archetype:i%2?'Slasher':'Sharpshooter'};
  let last=0;
  for(let season=1;season<=40;season++){
   if(playerRetiresThisOffseason(p)){retired++;break;}
   const next=ageCareerPlayer(p,true),c=validCurve(next);
   assert.ok(c);ages.add(c.peakAge);assert.ok(c.athleticLoss>=last);last=c.athleticLoss;
   assert.ok(next.overall<=p.overall&&next.overall>=45&&p.overall-next.overall<=4);
   for(const value of Object.values(playerSkills(next)))assert.ok(value>=25&&value<=99);
   assert.ok(next.potential>=next.overall&&next.potential<=99);
   p=next;
  }
 }
 assert.equal(retired,120);assert.ok(ages.size>=5);
});
test('the actual possession simulator responds to aged skills on equal seeds, not just profile text',()=>{
 const h={...club,roster:club.roster.map(p=>({...p,age:24}))};
 let aged=h.roster;
 for(let i=0;i<14;i++)aged=aged.map(p=>ageCareerPlayer(p,true));
 const old={...h,roster:aged};
 let changes=0;
 for(let seed=1;seed<=6;seed++){
  const opts={competitionRulesId:'BSBL',engineVersion:8};
  const a=simulateGame(h,opponent,{...opts,rng:createSeededRng(seed)});
  const b=simulateGame(old,opponent,{...opts,rng:createSeededRng(seed)});
  if(a.homeScore!==b.homeScore||a.awayScore!==b.awayScore)changes++;
 }
 assert.ok(changes>=4,'aged attributes affect actual outcomes');
});

test('actual untouched foreign roster projection preserves every pre-activation season and survives cache switching',async()=>{
 const {transferWorld}=await load('transferWorld');
 const {createEmptyCareerHistory}=await server.ssrLoadModule('/src/types/careerSave.ts');
 const history={...createEmptyCareerHistory(),talentSeed:27};
 const marker={...history,agingCurveStartSeason:8};
 const foreign=competitions.NABL.teams[0].id;
 const get=(h,season)=>transferWorld(club,h,season).find(x=>x.club.id===foreign).club.roster;
 assert.deepEqual(get(marker,7),get(history,7));
 const upgraded=get(marker,8),legacy=get(history,8);
 assert.ok(upgraded.some(p=>p.careerAging?.version===1));
 assert.ok(legacy.every(p=>!p.careerAging));
 assert.deepEqual(get(marker,8),upgraded);
 const snap=JSON.stringify(marker);get(marker,9);assert.equal(JSON.stringify(marker),snap);
});
