import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const mod=name=>vite.ssrLoadModule('/src/'+name+'.ts');
const {advanceRivalVenues,backgroundVenueRecords,normaliseRivalVenueLedger}=await mod('game/rivalVenueDevelopment');
const {competitions,leagueKeys,allStockClubs,fixturesForLeague,leagueForClub}=await mod('data/competitions');
const {openingArena,validArena,arenaCapacity}=await mod('game/arenaOperations');
const {startingGrade,venueAt,venueClasses,projectTerms}=await mod('game/arenaDevelopment');
const {scheduledRoundDay}=await mod('game/fixtureCalendar');
const {worldScoreboard,worldNews}=await mod('game/worldNews');
const {createEmptyCareerHistory}=await mod('types/careerSave');
const {ownerPriorityFor}=await mod('game/ownerPriority');
const {stockStrength,worldFixtureScore}=await mod('game/worldScoreModel');
const {startNextSeason}=await mod('game/seasonTransition');
const {calculateStandings}=await mod('game/calculateStandings');
const {nextPlayoffStage}=await mod('game/seasonProgress');
const {defaultRoutine}=await mod('game/managerRoutine');
const {defaultTactics}=await mod('game/tactics');
const {lockRosterContracts}=await mod('game/contracts');
const {makeLocalSeasonSave,encodeLocalSeasonSave,decodeLocalSeasonSave}=await mod('game/localSave');
const teams=competitions.BSBL.teams;
const managed=teams[0];
const strong=teams.slice(1).find(c=>startingGrade(c,'BSBL')===0&&ownerPriorityFor(c.id)==='Facilities first')??teams[1];
const weak=teams.find(c=>c.id!==managed.id&&c.id!==strong.id);
const history=()=>({...createEmptyCareerHistory(),competitionRulesId:competitions.BSBL.id,talentSeed:938,arenas:{[managed.id]:{...openingArena(),balance:123456}}});
const table=()=>teams.map(c=>({teamId:c.id,wins:c.id===strong.id?18:c.id===weak.id?3:11,played:22}));
const roll=(h,year,seed=938)=>advanceRivalVenues(h,h,year,managed,seed,table(),undefined,teams);

test('background records agree exactly with sampled news and every valid league fixture settles once',()=>{
  for(const league of leagueKeys){
    const clubs=competitions[league].teams, rows=backgroundVenueRecords(league,1,938,clubs);
    assert.equal(rows.size,clubs.length);
    const count=fixturesForLeague(league,1).length;
    assert.equal([...rows.values()].reduce((n,r)=>n+r.played,0),count*2);
    assert.equal([...rows.values()].reduce((n,r)=>n+r.wins,0),count);
    assert.ok([...rows.values()].every(r=>r.played>=5&&r.wins<=r.played));
  }
  // News samples and the annual ledger call the same deterministic score function.
  for(const sample of worldScoreboard('BSBL',1,938,.75)){
    const rows=backgroundVenueRecords(sample.league,1,938,competitions[sample.league].teams);
    const home=competitions[sample.league].teams.find(c=>c.name===sample.home),away=competitions[sample.league].teams.find(c=>c.name===sample.away);
    const fixture=fixturesForLeague(sample.league,1).find(f=>f.id===sample.id);
    assert.deepEqual(worldFixtureScore(sample.league,1,938,fixture,stockStrength(home),stockStrength(away)),{homeScore:sample.homeScore,awayScore:sample.awayScore});
    assert.ok(rows.get(sample.homeScore>sample.awayScore?home.id:away.id).wins>0);
  }
});
test('year-one records are deterministic and no AI or cash affects the managed arena; no duplicate accrual',()=>{
  const h=history(),after=roll(h,1);
  assert.deepEqual(after,roll(structuredClone(h),1));
  assert.strictEqual(after.arenas[managed.id],h.arenas[managed.id]);
  assert.equal(after.rivalVenueDevelopment.through,1);
  assert.equal(Object.keys(after.rivalVenueDevelopment.clubs).length,allStockClubs.length-1);
  assert.equal(after.rivalVenueDevelopment.clubs[strong.id].wins,18);
  assert.equal(after.rivalVenueDevelopment.clubs[strong.id].source,'recorded');
  assert.equal(after.rivalVenueDevelopment.clubs[weak.id].strongYears,0);
  assert.equal(after.rivalVenueDevelopment.clubs[competitions.NABL.teams[0].id].source,'background');
  assert.ok(Object.entries(after.arenas).every(([id,a])=>id===managed.id||!a.site.project&&validArena(a)));
  assert.strictEqual(roll(after,1),after);
  assert.deepEqual(h,history());
});
test('repeated success invests eventually; weak club never automatically expands; dates and reserves respected over decades',()=>{
  let h=history(),events=0,strongExpanded=false,completedProjects=0,announcements=0;
  const initialWeak=startingGrade(weak,'BSBL');
  for(let year=1;year<=40;year++){
    const next=roll(h,year);
    for(const club of allStockClubs){
      if(club.id===managed.id)continue;
      const a=next.arenas[club.id],line=next.rivalVenueDevelopment.clubs[club.id];
      assert.ok(validArena(a),club.id);
      assert.ok(a.balance>=0);
      if(line.lastProjectSeason===year){
        events++;
        assert.ok(year>=2);
        assert.equal(a.site.project.stage,'building');
        const league=leagueForClub(club.id),day=scheduledRoundDay(league,year+1,1);
        const p=a.site.project;
        assert.equal(p.deadline,day+projectTerms(p).days);
        const before=venueAt(a,club,league,p.deadline-1),done=venueAt(a,club,league,p.deadline);
        assert.equal(before.site.grade,a.site.grade);
        assert.equal(done.site.grade,p.target);
        assert.equal(done.site.project,undefined);
        if(!p.retrofit){assert.equal(done.site.extraSeats,a.site.extraSeats+venueClasses[p.target].seats);completedProjects++;}
        else assert.equal(done.site.extraSeats,a.site.extraSeats);
        for(const k of p.quote.facilities)assert.equal(done.site.support[k],p.deadline);
      }
    }
    if(next.arenas[strong.id].site.grade>startingGrade(strong,'BSBL'))strongExpanded=true;
    assert.equal(next.arenas[weak.id].site.grade,initialWeak);
    assert.equal(next.rivalVenueDevelopment.clubs[weak.id].lastProjectSeason,0);
    const news=worldNews({history:next,team:managed,league:'BSBL',season:year+1});
    for(const story of news.stories.filter(s=>s.id.startsWith('venue:'))){
      announcements++;assert.equal(next.arenas[story.clubId].site.project.stage,'building');
      assert.equal(next.rivalVenueDevelopment.clubs[story.clubId].lastProjectSeason,year);
    }
    h=next;
  }
  const final=Object.entries(h.arenas).filter(([id])=>id!==managed.id);
  const maximum=final.filter(([,a])=>a.site.grade===4).length;
  const upgraded=allStockClubs.filter(c=>c.id!==managed.id&&h.arenas[c.id].site.grade>startingGrade(c,leagueForClub(c.id))).length;
  console.log({events,completedProjects,upgraded,maximum,announcements,clubs:final.length});
  assert.ok(strongExpanded&&events>0&&completedProjects>0&&announcements>0);
  assert.ok(upgraded<final.length*.7&&maximum<final.length*.25,'world must not become maxed');
  assert.ok(final.length===allStockClubs.length-1);
  assert.deepEqual(normaliseRivalVenueLedger(JSON.parse(JSON.stringify(h.rivalVenueDevelopment)),40),h.rivalVenueDevelopment);
});
test('malformed or future ledger rejected and valid old arena preserved for a career takeover',()=>{
  const h=roll(history(),1);assert.equal(normaliseRivalVenueLedger(h.rivalVenueDevelopment,0),undefined);
  assert.equal(normaliseRivalVenueLedger({version:1,through:1,clubs:[]}),undefined);
  const rival=h.arenas[strong.id];
  const own=advanceRivalVenues(h,h,2,strong,938,table(),undefined,teams);
  assert.strictEqual(own.arenas[strong.id],rival);
  assert.ok(arenaCapacity(strong,'BSBL',rival.levels.seating,rival.site.extraSeats)>0);
});


test('real GM season rollover, old save, cold reload and duplicate rollover preserve the ledger and managed finance',()=>{
  const team=lockRosterContracts(managed), h=history();
  const order=[strong.id,...teams.map(c=>c.id).filter(id=>id!==strong.id)];
  const score=f=>{const win=order.indexOf(f.homeTeamId)<order.indexOf(f.awayTeamId)?f.homeTeamId:f.awayTeamId;return {fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,homeScore:win===f.homeTeamId?84:76,awayScore:win===f.awayTeamId?84:76,winnerTeamId:win,topPerformers:[],matchupLabel:'',summary:''};};
  const regularResults=fixturesForLeague('BSBL',1).map(score),standings=calculateStandings(teams,regularResults),playoffResults=[];
  for(let stage=nextPlayoffStage(standings,playoffResults);stage.length;stage=nextPlayoffStage(standings,playoffResults))playoffResults.push(...stage.map(score));
  const input={season:1,history:h,team,routine:defaultRoutine,standings,regularResults,playoffResults,remainingRegularGames:0,matchInProgress:false,clubs:teams,talentSeed:938};
  assert.equal(startNextSeason({...input,remainingRegularGames:1}),null);
  assert.equal(h.rivalVenueDevelopment,undefined);
  const next=startNextSeason(input);assert.ok(next);
  assert.equal(next.history.rivalVenueDevelopment.clubs[strong.id].wins,22);
  assert.equal(next.history.rivalVenueDevelopment.clubs[strong.id].source,'recorded');
  assert.equal(next.history.arenas[managed.id].balance,h.arenas[managed.id].balance);
  assert.equal(startNextSeason({...input,history:next.history}),null);
  const saved=makeLocalSeasonSave([],defaultTactics,[],next.team.id,'Balanced',null,next.team,[],[],938,0,{currentSeason:2,careerPhase:'Regular Season',careerHistory:next.history},defaultRoutine);
  const loaded=decodeLocalSeasonSave(encodeLocalSeasonSave(saved));
  assert.deepEqual(loaded.careerHistory.rivalVenueDevelopment,next.history.rivalVenueDevelopment);
  assert.deepEqual(loaded.careerHistory.arenas,next.history.arenas);
  assert.strictEqual(advanceRivalVenues(next.history,h,1,team,938,standings,undefined,teams),next.history);
});

test('different careers retain a diverse world after a decade; investment stays infrequent across seeds',()=>{
  const counts=[];
  for(const seed of [11,47,319]){
    let h=history(),signed=0;
    for(let year=1;year<=10;year++){
      h=roll(h,year,seed);
      signed+=Object.values(h.rivalVenueDevelopment.clubs).filter(c=>c.lastProjectSeason===year).length;
    }
    const upgraded=allStockClubs.filter(c=>c.id!==managed.id&&h.arenas[c.id].site.grade>startingGrade(c,leagueForClub(c.id))).length;
    counts.push({seed,upgraded,signed});assert.ok(upgraded>0&&upgraded<allStockClubs.length*.3);assert.ok(signed<allStockClubs.length);
  }
  console.log('Decade samples',counts);
  assert.ok(new Set(counts.map(x=>x.upgraded)).size>1);
});
