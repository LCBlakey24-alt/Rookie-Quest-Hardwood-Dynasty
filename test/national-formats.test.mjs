import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {createServer} from 'vite';
const v=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>v.close());
const mod=(file)=>v.ssrLoadModule('/src/'+file+'.ts');
const {competitions,fixturesForLeague,leagueForRules,leagueForClub,allStockClubs}=await mod('data/competitions');
const {nationalKeys,nationalCut,formatForNationalKey,nationalHasPlayIn}=await mod('data/nationalFormats');
const {nationalDivision}=await mod('data/nationalClubs');
const {hasPlayIn,isPlayInGame}=await mod('game/competitionRules');
const {calculateStandings}=await mod('game/calculateStandings');
const {nationalPostseason,nationalPlayoffField}=await mod('game/nationalPostseason');
const {startNextSeason}=await mod('game/seasonTransition');
const {createEmptyCareerHistory}=await mod('types/careerSave');
const {defaultRoutine}=await mod('game/managerRoutine');
const {createSeededRng}=await mod('game/rng');
const {simulateGame}=await mod('game/simulateGame');

const score=(f,winnerTeamId=f.homeTeamId)=>({fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,winnerTeamId,
  homeScore:f.homeTeamId===winnerTeamId?87:79,awayScore:f.awayTeamId===winnerTeamId?87:79,topPerformers:[]});

test('all 16 competitions and 272 club slots are distinct',()=>{
  assert.equal(nationalKeys.length,12);
  assert.equal(allStockClubs.length,272);
  assert.equal(new Set(allStockClubs.map(t=>t.id)).size,272);
  const people=allStockClubs.flatMap(t=>t.roster.map(p=>p.id));
  assert.equal(new Set(people).size,people.length);
});

for(const key of nationalKeys)test(key+' completes its sourced calendar, title bracket and archived rollover',()=>{
  const {teams,id}=competitions[key],rule=formatForNationalKey(key);
  assert.equal(leagueForRules(id),key);
  assert.equal(hasPlayIn(id),nationalHasPlayIn(key));
  const season=fixturesForLeague(key,1), ids=new Set(season.map(x=>x.id)), used=new Set();
  assert.equal(season.length,rule.games*teams.length/2);
  assert.equal(ids.size,season.length);
  assert.equal(season.some(g=>g.homeTeamId===g.awayTeamId),false);
  for(const fixture of season)for(const team of [fixture.homeTeamId,fixture.awayTeamId]){
    assert.equal(leagueForClub(team),key);
    assert.ok(!used.has(fixture.round+':'+team));
    used.add(fixture.round+':'+team);
  }
  for(const {id} of teams){
    const home=season.filter(f=>f.homeTeamId===id).length,away=season.filter(f=>f.awayTeamId===id).length;
    assert.equal(home+away,rule.games);
    assert.ok(Math.abs(home-away)<=1,key+': '+id);
    const frequency = new Map();
    for(const f of season){
      const rival=f.homeTeamId===id?f.awayTeamId:f.awayTeamId===id?f.homeTeamId:null;
      if(rival)frequency.set(rival,(frequency.get(rival)??0)+1);
    }
    assert.equal(frequency.size,teams.length-1);
    if(key==='CPL') assert.equal([...frequency.values()].filter(x=>x===4).length,4);
    if(key==='OPS') assert.equal([...frequency.values()].filter(x=>x===4).length,6);
    if(key==='JPL') {
      assert.equal([...frequency].filter(([r,n])=>nationalDivision(r)===nationalDivision(id)&&n===3).length,12);
      assert.equal([...frequency].filter(([r,n])=>nationalDivision(r)!==nationalDivision(id)&&n===2).length,11);
    }
  }
  const regular=season.map(f=>score(f,[f.homeTeamId,f.awayTeamId].sort()[0]));
  const table=calculateStandings(teams,regular,{drawSeed:'international'});
  assert.equal(nationalPostseason(key,table.map((t,i)=>i===0?{...t,played:t.played-1}:t),[]).next.length,0);
  const post=[];
  let bracket=nationalPostseason(key,table,post);
  while(bracket.next.length){
    for(const fixture of bracket.next){
      const series=bracket.series.find(s=>fixture.id.startsWith(key.toLowerCase()+'-post-'+s.id+'-'));
      const number=Number(fixture.id.split('-').at(-1));
      post.push(score(fixture,number%2===0?series.away.standing.teamId:series.home.standing.teamId));
    }
    assert.ok(post.length<85,key+' runaway bracket');
    bracket=nationalPostseason(key,table,JSON.parse(JSON.stringify(post)));
  }
  assert.ok(bracket.champion&&bracket.runnerUp);
  const qualified=new Set(bracket.series.flatMap(s=>[s.home.standing.teamId,s.away.standing.teamId]));
  assert.equal(qualified.size,nationalCut(key));
  assert.deepEqual([...new Set(bracket.series.filter(x=>x.bestOf>1).map(x=>x.label))].map(label=>
    bracket.series.find(x=>x.label===label).bestOf),rule.lengths);
  assert.equal(post.filter(isPlayInGame).length,nationalHasPlayIn(key)?3:0);
  if(key==='JPL'){
    const qualified=nationalPlayoffField(key,table);
    for(const side of ['East','West'])for(const row of table.filter(t=>nationalDivision(t.teamId)===side).slice(0,3))assert.ok(qualified.includes(row));
    for(const series of bracket.series.filter(s=>s.bestOf===3))assert.ok(post.filter(x=>x.fixtureId.startsWith('jpl-post-'+series.id+'-')).every(x=>x.homeTeamId===series.home.standing.teamId));
  }
  const managed={...teams[0],roster:teams[0].roster.map(p=>({...p,age:Math.min(28,p.age),contract:{annualWage:85000,yearsRemaining:3,promisedMinutes:18}}))};
  const next=startNextSeason({season:1,history:{...createEmptyCareerHistory(),competitionRulesId:id},team:managed,
    routine:defaultRoutine,standings:table,regularResults:regular,playoffResults:post,remainingRegularGames:0,
    matchInProgress:false,clubs:teams});
  assert.equal(next?.season,2); assert.equal(next?.history.competitionRulesId,id);
  assert.equal(next.history.champions[0].championTeamId,bracket.champion.standing.teamId);
  const archive=next.history.resultArchive[0];
  assert.equal(archive.playInResults?.length??0,nationalHasPlayIn(key)?3:0);
  assert.equal(fixturesForLeague(key,2,table.map(r=>r.teamId)).some(g=>ids.has(g.id)),false);
  const a=simulateGame(teams[0],teams[1],{competitionRulesId:id,rng:createSeededRng(831)});
  assert.equal(a.competitionRulesId,id);
  assert.equal(a.quarterScores.length,4);
  assert.equal(a.homeBoxScore.reduce((sum,row)=>sum+row.minutes,0),200+25*(a.overtimePeriods?.length??0));
});
