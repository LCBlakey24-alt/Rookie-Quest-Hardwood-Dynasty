import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const server = await createServer({configFile:false, appType:'custom', optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>server.close());
const mod=name=>server.ssrLoadModule('/src/'+name+'.ts');
const {competitions,leagueKeys,fixturesForLeague}=await mod('data/competitions');
const {nationalKeys}=await mod('data/nationalFormats');
const {calculateStandings}=await mod('game/calculateStandings');
const {nablPostseason,nablTables}=await mod('game/nablPostseason');
const {nationalPostseason}=await mod('game/nationalPostseason');
const {europePostseason}=await mod('game/europePostseason');
const {iberianPromotion}=await mod('game/iberianPromotion');
const {nextPlayoffStage}=await mod('game/seasonProgress');
const {getChampion}=await mod('game/playoffs');
const {postseasonConditionDay,postseasonCondition,validPostseasonCondition}=await mod('game/postseasonCondition');
const {scheduledRoundDay}=await mod('game/fixtureCalendar');
const {prepareRival,recordRivalWorkload}=await mod('game/rivalWorkload');
const {startMatch,simulateGame,finishMatch}=await mod('game/simulateGame');
const {startLiveCoaching,tickLiveCoaching,finishLiveCoaching,liveTime}=await mod('game/liveCoaching');
const {restorePendingMatch}=await mod('game/managedMatch');
const {defaultRoutine}=await mod('game/managerRoutine');
const {createSeededRng}=await mod('game/rng');

const score=f=>({fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,homeScore:82,awayScore:76,winnerTeamId:f.homeTeamId,topPerformers:[]});

test('every competition format gets monotone shared fixture-condition slots when replaying its complete bracket',()=>{
 for(const key of leagueKeys) {
  const {id,teams}=competitions[key], regularFixtures=fixturesForLeague(key,1);
  const regular=regularFixtures.map(score), standings=calculateStandings(teams,regular,{drawSeed:'condition-test'});
  const lastRound=regularFixtures.at(-1).round,lastDay=scheduledRoundDay(key,1,lastRound);
  const last=new Map(teams.map(t=>[t.id,lastDay])), post=[], tables=key==='NABL'?nablTables(standings,regular):null;
  for(let pass=0;pass<45;pass++){
   const bracket=tables?nablPostseason(tables,post,regular):key==='IB2'?iberianPromotion(standings,post):
    ['IBL','ECL'].includes(key)?europePostseason(id,standings,post):nationalKeys.includes(key)?nationalPostseason(key,standings,post):
    {next:nextPlayoffStage(standings,post),champion:getChampion(standings,post)};
   if(!bracket.next.length){assert.ok(bracket.champion,key);break;}
   for(const f of bracket.next){
    const day=postseasonConditionDay(1,key,1,lastRound,f);
    assert.ok(day>lastDay,key+' '+f.id);
    for(const team of [f.homeTeamId,f.awayTeamId]){
     const condition=postseasonCondition(1,key,1,lastRound,f,last.get(team));
     assert.ok(validPostseasonCondition(condition),key+' invalid '+f.id);
     assert.equal(condition.day,day);
     assert.equal(condition.clearDays,day-last.get(team)-1,key+' '+f.id);
     last.set(team,day);
    }
    assert.equal(postseasonConditionDay(undefined,key,1,lastRound,f),undefined,'old careers have no invented calendar');
    post.push(score(f));
   }
   assert.ok(pass<44,key+' bracket stalled');
  }
 }
});

test('postseason carries CPU fatigue and form rather than resetting it; records both sides with the same slot',()=>{
 const [a,b]=competitions.NABL.teams, last=scheduledRoundDay('NABL',1,82);
 const f={id:'nabl-post-0-r1-0-1',round:3}, day=postseasonConditionDay(1,'NABL',1,82,f);
 const ledger={season:1,clubs:Object.fromEntries([a,b].map(team=>[team.id,{lastDay:last,
  fatigue:Object.fromEntries(team.roster.map(p=>[p.id,80])),form:Object.fromEntries(team.roster.map(p=>[p.id,55]))}]))};
 const old=prepareRival(a,ledger,1,undefined,{injuries:true}).team.roster[0];
 const prepared=[a,b].map(t=>prepareRival(t,ledger,1,day,{injuries:true}));
 assert.ok(prepared[0].team.roster[0].fatigue>50);
 assert.notEqual(prepared[0].team.roster[0].form,old.form);
 const opts={competitionRulesId:competitions.NABL.id, homeRotation:prepared[0].rotation, awayRotation:prepared[1].rotation, onCourtFatigue:true};
 const quick=simulateGame(prepared[0].team,prepared[1].team,{...opts,rng:createSeededRng(121)});
 const match=startMatch(prepared[0].team,prepared[1].team,{...opts,tipOffOnly:true});
 let live=startLiveCoaching(match,'away'),rng=createSeededRng(121);
 match.postseasonCondition=postseasonCondition(1,'NABL',1,82,f,last);
 for(let i=0;i<150&&!liveTime(live).finished;i++)live=tickLiveCoaching(match,live,rng);
 const final=finishLiveCoaching(match,live);
 assert.equal(final.homeScore,quick.homeScore);
 assert.equal(final.awayScore,quick.awayScore);
 let newLedger=recordRivalWorkload(ledger,1,day,prepared[0].team,quick.homeBoxScore,{injuries:true,roster:a.roster});
 newLedger=recordRivalWorkload(newLedger,1,day,prepared[1].team,quick.awayBoxScore,{injuries:true,roster:b.roster});
 assert.equal(newLedger.clubs[a.id].lastDay,day);
 assert.equal(newLedger.clubs[b.id].lastDay,day);
 const following=postseasonConditionDay(1,'NABL',1,82,{id:'nabl-post-0-r1-0-2',round:3});
 assert.ok(following>day);
 assert.ok(prepareRival(a,newLedger,1,following,{injuries:true}).team.roster.some(p=>p.fatigue>0));
});

test('pending match snapshots preserve the versioned condition slot; old ones stay undated',()=>{
 const [a,b]=competitions.BSBL.teams;
 const match=startMatch(a,b,{competitionRulesId:competitions.BSBL.id,rng:createSeededRng(3)});
 const pending={match,fixtureId:'qf-1',playoff:true,preparedRoutine:defaultRoutine};
 assert.equal(restorePendingMatch(JSON.parse(JSON.stringify(pending)),a.id,[]).match.postseasonCondition,undefined);
 match.postseasonCondition=postseasonCondition(1,'BSBL',1,22,{id:'qf-1',round:1},scheduledRoundDay('BSBL',1,22));
 assert.deepEqual(restorePendingMatch(JSON.parse(JSON.stringify(pending)),a.id,[]).match.postseasonCondition,match.postseasonCondition);
 assert.equal(restorePendingMatch({...pending,playoff:false},a.id,[]),null);
 assert.equal(restorePendingMatch({...pending,match:{...match,postseasonCondition:{version:1,day:-123}}},a.id,[]),null);
});

test('a dated postseason opening allows a stored short rival injury to recover instead of freezing it',()=>{
 const [team]=competitions.BSBL.teams, player=team.roster[0];
 const last=scheduledRoundDay('BSBL',1,22);
 const day=postseasonConditionDay(1,'BSBL',1,22,{id:'qf-1',round:1});
 const ledger={season:1,clubs:{[team.id]:{lastDay:last,fatigue:{}}},injuries:{
  [player.id]:{clubId:team.id,lastDay:last,injury:{type:'Ankle knock',severity:'Knock',gamesRemaining:1}}
 }};
 assert.ok(!prepareRival(team,ledger,1,undefined,{injuries:true}).team.roster.some(p=>p.id===player.id));
 assert.ok(prepareRival(team,ledger,1,day,{injuries:true}).team.roster.some(p=>p.id===player.id));
});
