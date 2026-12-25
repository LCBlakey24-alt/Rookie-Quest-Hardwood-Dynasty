import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {createBritishCup,pendingBritishCupFixtures,startBritishCupLeg,tickBritishCupLeg,settleBritishCupLeg,simulateBritishCupFixture,britishCupDates}=await vite.ssrLoadModule('/src/game/britishDomesticCup.ts');
const {liveTime,startLiveCoaching,tickLiveCoaching,validLiveCoaching,finishLiveCoaching}=await vite.ssrLoadModule('/src/game/liveCoaching.ts');
const {startMatch,simulateGame}=await vite.ssrLoadModule('/src/game/simulateGame.ts');
const {createSeededRng}=await vite.ssrLoadModule('/src/game/rng.ts');
const {BSBL_RULES}=await vite.ssrLoadModule('/src/game/competitionRules.ts');
const {teams}=await vite.ssrLoadModule('/src/data/teams.ts');
const {scheduledRoundDay}=await vite.ssrLoadModule('/src/game/fixtureCalendar.ts');
const ids=teams.map(t=>t.id),config=(count=12,seed=41)=>({enabled:true,season:1,seed,rankedClubIds:ids.slice(0,count),seedPolicy:'authored-fictional-prior-ranking'}),copy=v=>JSON.parse(JSON.stringify(v));
test('reference ten-team and fictional twelve-team qualifiers, byes, unique slots; explicit opt-in only',()=>{
 assert.equal(ids.length,12);assert.equal(createBritishCup({...config(),enabled:false}),undefined);
 assert.throws(()=>createBritishCup({...config(),rankedClubIds:[...ids.slice(0,11),ids[0]]}),/Invalid/);
 for(const count of [10,12]){
  const cup=createBritishCup(config(count)),play=pendingBritishCupFixtures(cup);
  assert.equal(cup.format,count===10?'reference-10':'fictional-12');assert.equal(play.length,count===10?2:4);
  assert.deepEqual(new Set(play.flatMap(f=>[f.homeTeamId,f.awayTeamId])),new Set(ids.slice(16-count,count)));
  for(const f of play)assert.ok(ids.indexOf(f.homeTeamId)<ids.indexOf(f.awayTeamId));
  const days=Object.values(cup.dates);
  assert.equal(new Set(days).size,5);
  for(const day of days)for(let round=1;round<=22;round++)assert.ok(Math.abs(day-scheduledRoundDay('BSBL',1,round))>=2);
 }
 const dates=britishCupDates(1),reserved=britishCupDates(1,[dates.final]);
 assert.ok(Math.abs(reserved.final-dates.final)>=2);
 assert.notEqual(createBritishCup({...config(),season:2}).fixtures[0].id,createBritishCup(config()).fixtures[0].id);
});
function finishCup(count,seed,reload=false){
 let cup=createBritishCup(config(count,seed));
 const fixtures=[];
 for(let i=0;i<20&&cup.phase!=='complete';i++){
  const f=pendingBritishCupFixtures(cup)[0];assert.ok(f);
  assert.equal(startBritishCupLeg(cup,'not-a-real-cup-fixture',teams),undefined);
  if(reload&&i===0){
   let pending=startBritishCupLeg(cup,f.id,teams);
   for(let t=0;t<13;t++)pending=tickBritishCupLeg(pending);
   assert.equal(settleBritishCupLeg(cup,pending),undefined);
   pending=copy(pending);assert.ok(validLiveCoaching(pending.live,pending.match,pending.match.home.team.id));
   while(!liveTime(pending.live).finished)pending=tickBritishCupLeg(pending);
   const played=settleBritishCupLeg(cup,pending),quick=simulateBritishCupFixture(cup,f.id,teams);
   assert.deepEqual(copy(played),copy(quick));cup=played;assert.equal(settleBritishCupLeg(cup,pending),undefined);
  }else cup=simulateBritishCupFixture(cup,f.id,teams);
  assert.ok(cup);fixtures.push(f.id);assert.equal(simulateBritishCupFixture(cup,f.id,teams),undefined);
  if(reload)cup=copy(cup);
 }
 assert.equal(cup.phase,'complete');assert.ok(ids.includes(cup.championId));
 assert.equal(cup.fixtures.length,count===10?11:13);assert.equal(cup.results.length,cup.fixtures.length);
 assert.equal(new Set(fixtures).size,cup.fixtures.length);
 const q=cup.fixtures.filter(f=>f.phase==='quarter-final');assert.equal(q.length,4);
 assert.deepEqual(new Set(q.map(f=>f.homeTeamId)),new Set(ids.slice(0,4)));
 const first=cup.fixtures.filter(f=>f.phase==='semi-leg1'),second=cup.fixtures.filter(f=>f.phase==='semi-leg2');
 assert.equal(first.length,2);assert.equal(second.length,2);
 for(const f of first){
  const g=second.find(g=>g.tieId===f.tieId);
  assert.equal(g.homeTeamId,f.awayTeamId);assert.equal(g.awayTeamId,f.homeTeamId);
  const r1=cup.results.find(r=>r.fixtureId===f.id),r2=cup.results.find(r=>r.fixtureId===g.id);
  assert.equal(r1.minutes,40);assert.equal(r1.advanceTeamId,undefined);
  assert.equal(r2.aggregate.home,r1.awayScore+r2.homeScore);assert.equal(r2.aggregate.away,r1.homeScore+r2.awayScore);
  assert.equal(r2.advanceTeamId,r2.aggregate.home>r2.aggregate.away?g.homeTeamId:g.awayTeamId);
  assert.notEqual(r2.aggregate.home,r2.aggregate.away);
 }
 const final=cup.fixtures.find(f=>f.phase==='final');assert.equal(final.neutralVenue,true);
 const result=cup.results.find(r=>r.fixtureId===final.id);assert.equal(result.neutralVenue,true);assert.equal(result.advanceTeamId,cup.championId);
 for(const r of cup.results){
  assert.equal(r.homeBoxScore.reduce((a,p)=>a+p.points,0),r.homeScore);
  assert.equal(r.awayBoxScore.reduce((a,p)=>a+p.points,0),r.awayScore);
  assert.equal(r.winnerTeamId,r.homeScore===r.awayScore?null:r.homeScore>r.awayScore?r.homeTeamId:r.awayTeamId);
 }
 return cup;
}
test('actual full engine brackets, both sizes, deterministic save/reopen and quick/live parity',()=>{
 const before=copy(teams);
 const ten=finishCup(10,41,true),twelve=finishCup(12,72,true);
 assert.deepEqual(ten,copy(finishCup(10,41,false)));assert.deepEqual(twelve,copy(finishCup(12,72,false)));
 assert.deepEqual(teams,before,'Cup does not mutate stock clubs/legacy league');
});
function regulation(seed,aggregateLeg){
 const match=startMatch(structuredClone(teams[0]),structuredClone(teams[1]),{tipOffOnly:true,competitionRulesId:BSBL_RULES.id});
 match.aggregateLeg=aggregateLeg;
 let live=startLiveCoaching(match,'home'),rng=createSeededRng(seed);
 for(let i=0;i<40;i++)live=tickLiveCoaching(match,live,rng,true);
 return {match,live,rng};
}
test('actual-play aggregate boundaries: first-leg draw, aggregate OT despite unequal score, individual draw may finish',()=>{
 let drawn,unequal;
 for(let seed=1;seed<=600&&(!drawn||!unequal);seed++){
  const game=regulation(seed,{kind:'first',priorHomeMargin:0}),t=liveTime(game.live);
  assert.equal(t.total,40);assert.equal(t.finished,true);
  if(t.home===t.away&&!drawn)drawn=game;if(t.home!==t.away&&!unequal)unequal=game;
 }
 assert.ok(drawn);assert.ok(unequal);
 assert.equal(liveTime(drawn.live).finished,true);
 assert.deepEqual(tickLiveCoaching(drawn.match,drawn.live,drawn.rng,true),drawn.live);
 // Actual 40-minute regulation scores at a synthetic aggregate boundary;
 // the extra periods themselves run through real possessions.
 const g=liveTime(unequal.live),margin=g.away-g.home;
 unequal.match.aggregateLeg={kind:'second',priorHomeMargin:margin};
 unequal.live.aggregateLeg={kind:'second',priorHomeMargin:margin};
 assert.equal(liveTime(unequal.live).finished,false);
 for(let i=0;i<100&&!liveTime(unequal.live).finished;i++)unequal.live=tickLiveCoaching(unequal.match,unequal.live,unequal.rng,true);
 const end=liveTime(unequal.live);assert.ok(end.finished&&end.total>=45);assert.notEqual(end.home-end.away+margin,0);
 assert.ok(validLiveCoaching(copy(unequal.live),unequal.match,unequal.match.home.team.id));
 const played=finishLiveCoaching(unequal.match,unequal.live);
 assert.equal(played.homeScore,g.home+played.overtime.homeScore);assert.equal(played.awayScore,g.away+played.overtime.awayScore);
 drawn.match.aggregateLeg={kind:'second',priorHomeMargin:5};drawn.live.aggregateLeg={kind:'second',priorHomeMargin:5};
 assert.equal(liveTime(drawn.live).finished,true);assert.equal(liveTime(drawn.live).total,40);
 delete drawn.match.aggregateLeg;delete drawn.live.aggregateLeg;
 assert.equal(liveTime(drawn.live).finished,false);
 const old=simulateGame(teams[0],teams[1],{competitionRulesId:BSBL_RULES.id,rng:createSeededRng(21)});
 assert.notEqual(old.homeScore,old.awayScore);
});
