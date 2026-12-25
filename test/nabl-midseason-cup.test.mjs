import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile:false, appType:'custom', optimizeDeps:{noDiscovery:true,include:[]}, server:{middlewareMode:true,watch:null,ws:false} });
after(() => vite.close());
const { buildCupPlan, regulationCupScore, cupGroupTables, cupQualifiers, cupSchedule } = await vite.ssrLoadModule('/src/game/nablMidseasonCup.ts');
const { nablClubs, nablTeams, createNablSchedule } = await vite.ssrLoadModule('/src/data/nabl.ts');
const { NABL_RULES } = await vite.ssrLoadModule('/src/game/competitionRules.ts');
const { startMatch, finishMatch, compactFixtureResult } = await vite.ssrLoadModule('/src/game/simulateGame.ts');
const { createSeededRng } = await vite.ssrLoadModule('/src/game/rng.ts');
const { calculateStandings } = await vite.ssrLoadModule('/src/game/calculateStandings.ts');
const { remainingFixtures } = await vite.ssrLoadModule('/src/game/seasonProgress.ts');
const clubs = nablClubs.map(c=>c.id);
const pairs = (schedule, club) => schedule.filter(f=>f.homeTeamId===club || f.awayTeamId===club);
const score = (f,home=105,away=102) => ({fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,homeScore:home,awayScore:away,winnerTeamId:home>away?f.homeTeamId:f.awayTeamId,
  firstHalf:{homeScore:50,awayScore:50},secondHalf:{homeScore:home-50,awayScore:away-50}});
const assertNoCollision = games => {
  assert.equal(new Set(games.map(g=>g.id)).size,games.length);
  const occupied = new Set();
  for(const g of games) for(const club of [g.homeTeamId,g.awayTeamId]){
    const k=g.round+':'+club;assert.ok(!occupied.has(k),k);occupied.add(k);
  }
};
const simulate = (f,seed) => {
  const home=nablTeams.find(c=>c.id===f.homeTeamId),away=nablTeams.find(c=>c.id===f.awayTeamId);
  const rng=createSeededRng(seed);
  return {...compactFixtureResult(finishMatch(startMatch(home,away,{competitionRulesId:NABL_RULES.id,rng,...(f.neutralVenue?{neutralVenue:true}:{})}),rng)),fixtureId:f.id};
};
test('opt-in plan preserves old schedules and uses six balanced five-club groups and 80 fixed league games',()=>{
  for(let season=1;season<=8;season++){
    const legacy=createNablSchedule(season);
    const record=Object.fromEntries(nablClubs.map((c,i)=>[c.id,{wins:25+i,losses:57-i}]));
    const plan=buildCupPlan(season,record);
    assert.deepEqual(plan, buildCupPlan(season,record));
    assert.equal(legacy.length,1230);
    assert.deepEqual(createNablSchedule(season),legacy);
    assert.equal(plan.fixed.length,1200);
    assert.equal(plan.groupFixtures.length,60);
    assert.equal(plan.groups.length,6);
    assert.equal(new Set(plan.groups.flatMap(g=>g.clubs)).size,30);
    assertNoCollision(plan.fixed);
    const oldIds=new Set(legacy.map(f=>f.id));
    assert.ok(plan.fixed.every(f=>oldIds.has(f.id)));
    for(const c of clubs){
      const own=pairs(plan.fixed,c), matches=pairs(plan.groupFixtures,c);
      assert.equal(own.length,80,c);
      assert.equal(own.filter(f=>f.homeTeamId===c).length,40,c);
      assert.equal(matches.length,4,c);
      assert.equal(matches.filter(f=>f.homeTeamId===c).length,2,c);
      assert.equal(new Set(matches.map(f=>f.homeTeamId===c?f.awayTeamId:f.homeTeamId)).size,4);
      assert.ok(matches.every(f=>f.countsForLeague && f.cupVersion===1));
    }
    assert.equal(cupQualifiers(plan,[]),null);
    assert.equal(cupSchedule(plan,[]).regular.length,1200);
  }
  assert.throws(()=>buildCupPlan(1,{[clubs[0]]:{wins:41,losses:41}}),/Incomplete/);
});
test('overtime excluded from both regulation tiebreaks, malformed or duplicate settlements rejected',()=>{
  const plan=buildCupPlan(1), f=plan.groupFixtures[0];
  const ot={...score(f,108,103),firstHalf:{homeScore:50,awayScore:50},secondHalf:{homeScore:47,awayScore:47},overtime:{homeScore:11,awayScore:6}};
  assert.deepEqual(regulationCupScore(ot),{homeScore:97,awayScore:97});
  const tables=cupGroupTables(plan,[ot]);
  const row=tables.flatMap(t=>t.rows).find(r=>r.clubId===f.homeTeamId);
  assert.equal(row.wins,1);assert.equal(row.differential,0);assert.equal(row.regulationPoints,97);
  assert.throws(()=>cupGroupTables(plan,[ot,ot]),/Duplicate/);
  assert.throws(()=>cupGroupTables(plan,[{...ot,homeTeamId:f.awayTeamId}]),/Invalid settled/);
  assert.throws(()=>regulationCupScore({...ot,firstHalf:undefined,secondHalf:undefined,overtime:undefined}),/regulation evidence/);
});
test('group ties prioritize direct result ahead of margin, and wildcards come only from second place',()=>{
  const plan=buildCupPlan(2), group=plan.groups[0];
  const [a,b,c,d,e]=group.clubs;
  const win=(f,w,margin=2)=>score(f,w===f.homeTeamId?100+margin:100,w===f.awayTeamId?100+margin:100);
  // A beats B, C and D, but loses to E. B wins its other three games by a large margin.
  const results=plan.groupFixtures.map(f=>{
    if(f.cupGroup!==group.id)return score(f);
    const pair=[f.homeTeamId,f.awayTeamId];
    let w=pair.includes(a)?(pair.includes(e)?e:a):pair.includes(b)?b:pair.includes(c)?c:d;
    return win(f,w,w===b?25:2);
  });
  const table=cupGroupTables(plan,results)[0].rows;
  assert.equal(table[0].clubId,a);
  assert.equal(table[1].clubId,b);
  assert.ok(table[1].differential>table[0].differential);
  const q=cupQualifiers(plan,results);
  assert.equal(q.flatMap(x=>x.seeds).length,8);
  for(const side of q){
    const local=cupGroupTables(plan,results).filter(t=>t.group.conference===side.conference);
    assert.deepEqual(new Set(side.seeds.slice(0,3)),new Set(local.map(t=>t.rows[0].clubId)));
    assert.ok(local.some(t=>t.rows[1].clubId===side.seeds[3]));
  }
});
test('real match engine outcomes drive both league and Cup; all 30 clubs finish exactly 82 games and final is separate',()=>{
  const plan=buildCupPlan(3);
  const groupResults=plan.groupFixtures.map((f,i)=>simulate(f,721+i));
  const first=cupSchedule(plan,groupResults);
  const q=first.regular.filter(f=>f.cupStage==='quarterfinal');
  assert.equal(q.length,4);
  assert.equal(first.regular.filter(f=>f.id.includes('-nonqual-')).length,22);
  const qual=cupQualifiers(plan,groupResults);
  for(const side of qual){
    for(const club of side.remaining){
      const fixtures=first.regular.filter(f=>f.id.includes('-nonqual-')&&[f.homeTeamId,f.awayTeamId].includes(club));
      assert.equal(fixtures.length,2);
      assert.equal(fixtures.filter(f=>f.homeTeamId===club).length,1);
    }
  }
  const quarterResults=q.map((f,i)=>simulate(f,912+i));
  const second=cupSchedule(plan,[...groupResults,...quarterResults]);
  const semis=second.regular.filter(f=>f.cupStage==='semifinal');
  assert.equal(semis.length,2);
  assert.equal(second.regular.length,1230);
  assertNoCollision(second.regular);
  for(const club of clubs)assert.equal(pairs(second.regular,club).length,82);
  const semiResults=semis.map((f,i)=>simulate(f,931+i));
  const league=[...groupResults,...quarterResults,...semiResults];
  const third=cupSchedule(plan,league);
  assert.equal(third.championship.cupStage,'championship');
  assert.equal(third.championship.countsForLeague,false);
  assert.equal(third.championship.neutralVenue,true);
  assert.ok(!third.regular.some(f=>f.id===third.championship.id));
  const final=simulate(third.championship,123);
  const complete=cupSchedule(plan,league,[final]);
  assert.equal(complete.champion,final.winnerTeamId);
  assert.equal(complete.complete,true);
  assert.deepEqual(complete.regular,third.regular);
  assert.throws(()=>cupSchedule(plan,[...league,final]),/outside league results/);
  const standings=calculateStandings(nablTeams,league);
  assert.equal(standings.reduce((sum,row)=>sum+row.played,0),league.length*2);
  assert.equal(remainingFixtures(complete.regular,league).length,1230-league.length);
  const all=complete.regular.map(f=>league.find(r=>r.fixtureId===f.id)??score(f));
  assert.ok(calculateStandings(nablTeams,all).every(row=>row.played===82));
});
