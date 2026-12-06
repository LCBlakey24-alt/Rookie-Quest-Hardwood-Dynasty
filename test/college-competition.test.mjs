import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const mod=(f)=>vite.ssrLoadModule('/src/'+f+'.ts');
const {collegeTeams,collegeRegularSchedule,collegeConferences}=await mod('data/collegeTeams');
const {collegeOverview,simulateCollegeFixture,collegeCandidates,activeCollegeYear,emptyCollegeSeason,toggleCollegeWatch,reportCollegeProspect}=await mod('game/collegeCompetition');
const {COLLEGE_RULES}=await mod('game/competitionRules');
const {collegeBonus}=await mod('game/liveTeamFouls');
const {finishMatch,startMatch}=await mod('game/simulateGame');
const {startLiveCoaching,tickLiveCoaching,liveTime,finishLiveCoaching,validLiveCoaching}=await mod('game/liveCoaching');
const {createSeededRng}=await mod('game/rng');
const {recruitmentScouts}=await mod('game/recruitment');
const {restorePendingMatch}=await mod('game/managedMatch');
const {defaultRoutine}=await mod('game/managerRoutine');
const {decodeLocalSeasonSave,encodeLocalSeasonSave,SAVE_VERSION}=await mod('game/localSave');
const {createEmptyCareerHistory}=await mod('types/careerSave');
const {defaultTactics}=await mod('game/tactics');
const {startNextSeason}=await mod('game/seasonTransition');
const {competitions}=await mod('data/competitions');
const {createNablSchedule}=await mod('data/nabl');
const {calculateStandings}=await mod('game/calculateStandings');
const {nablTables,nablPostseason}=await mod('game/nablPostseason');

const seed=72,teams=collegeTeams(1,seed),schedule=collegeRegularSchedule(teams,1);
const fake=(f,i)=>({id:f.id,home:f.homeTeamId,away:f.awayTeamId,stage:f.stage,round:f.round,score:i%7?[72,67]:[64,72],
  halves:[[30,30],[42,37]],homeBox:[[0,25,12,4,2,1]],awayBox:[[1,20,4,3,3,0]]});

test('96 schools across 16 conferences play 10 league and six nonconference games without conflicting fixtures',()=>{
  assert.equal(teams.length,96);
  assert.equal(collegeConferences.length,16);
  assert.equal(schedule.length,768);
  const pairs=new Set(), ids=new Set(), map=new Map(teams.map(t=>[t.id,t]));
  assert.equal(new Set(teams.flatMap(t=>t.roster.map(p=>p.id))).size,960);
  for(const fixture of schedule){
    assert.ok(!ids.has(fixture.id));ids.add(fixture.id);
    assert.equal(map.get(fixture.homeTeamId).conference===map.get(fixture.awayTeamId).conference,fixture.stage==='conference');
    for(const t of [fixture.homeTeamId,fixture.awayTeamId]){
      const key=t+':'+fixture.round;assert.ok(!pairs.has(key));pairs.add(key);
    }
  }
  for(const {id} of teams){
    const home=schedule.filter(f=>f.homeTeamId===id),away=schedule.filter(f=>f.awayTeamId===id);
    assert.equal(home.length,8);assert.equal(away.length,8);
    assert.equal(home.filter(f=>f.stage==='conference').length,5);
    assert.equal(away.filter(f=>f.stage==='conference').length,5);
  }
});

test('conference finals supply all sixteen automatic bids; 12 opening games resolve a 76-team field',()=>{
  const games=schedule.map(fake);
  let overview=collegeOverview(teams,schedule,games);
  assert.equal(overview.next.length,32);
  while(overview.next.length){
    games.push(...overview.next.map(fake));
    assert.ok(games.length<=891);
    overview=collegeOverview(teams,schedule,games);
  }
  assert.equal(overview.phase,'Season complete');
  assert.ok(teams.some(t=>t.id===overview.champion));
  assert.equal(games.length,891);
  assert.equal(overview.bids.length,16);
  assert.equal(new Set(overview.field).size,76);
  assert.equal(overview.direct.length,52);
  assert.equal(games.filter(g=>g.stage==='opening').length,12);
  assert.equal(games.filter(g=>g.stage==='national').length,63);
  assert.ok(overview.bids.every(id=>overview.field.includes(id)));
  assert.equal(overview.direct.filter(id=>overview.bids.includes(id)).length,4);
  const entries=games.filter(g=>g.stage==='national'&&g.round===1).flatMap(g=>[g.home,g.away]);
  assert.equal(new Set(entries).size,64);
  assert.deepEqual(collegeOverview(teams,schedule,JSON.parse(JSON.stringify(games))).champion,overview.champion);
});

test('college engine uses 20-minute halves, five-foul substitutions and the college one-and-one thresholds',()=>{
  assert.deepEqual([5,6,8,9].map(n=>collegeBonus(n,null)),[
    {attempts:0,oneAndOne:false},{attempts:2,oneAndOne:true},{attempts:2,oneAndOne:true},{attempts:2,oneAndOne:false}]);
  assert.deepEqual(collegeBonus(7,3),{attempts:3,oneAndOne:false});
  const [home,away]=teams;
  const options={competitionRulesId:COLLEGE_RULES.id,neutralVenue:true,
    homeTactics:{...defaultTactics,defensiveStyle:'Press'},awayTactics:{...defaultTactics,defensiveStyle:'Press'}};
  const a=createSeededRng(64),b=createSeededRng(64);
  const quick=startMatch(home,away,{...options,rng:a});
  const snap=JSON.parse(JSON.stringify({fixtureId:'col-test',playoff:false,match:quick,preparedRoutine:defaultRoutine}));
  assert.ok(restorePendingMatch(snap,home.id,[]));
  assert.equal(liveTime(quick.quickClock).total,20);
  assert.equal(liveTime(quick.quickClock).remaining,0);
  const initial=startMatch(home,away,{...options,tipOffOnly:true});
  let live=startLiveCoaching(initial,'home');
  assert.equal(liveTime(live).remaining,20);
  while(!liveTime(live).finished&&liveTime(live).total<100)live=tickLiveCoaching(initial,live,b);
  assert.ok(validLiveCoaching(live,initial,home.id));
  const result=finishMatch(quick,a),watched=finishLiveCoaching(initial,live);
  assert.deepEqual(result.quarterScores,watched.quarterScores);
  assert.deepEqual(result.homeBoxScore,watched.homeBoxScore);
  assert.equal(result.quarterScores.length,2);
  assert.equal(result.homeBoxScore.reduce((n,p)=>n+p.minutes,0),200+25*(result.overtimePeriods?.length??0));
  assert.ok(result.homeBoxScore.every(p=>p.personalFouls<=5));
  assert.ok(result.teamFouls.home.slice(2).every(x=>x===0));
});

test('generated college players keep their identities until graduating; scouting reports survive a save',()=>{
  const next=collegeTeams(2,seed), current=teams[0].roster;
  for(const player of current){
    const survivor=next[0].roster.find(p=>p.id===player.id);
    if(player.classYear===4) assert.equal(survivor,undefined);
    else {assert.equal(survivor.name,player.name);assert.equal(survivor.classYear,player.classYear+1);assert.equal(survivor.age,player.age+1);}
  }
  const fixture=schedule[0];
  const game=simulateCollegeFixture(new Map(teams.map(x=>[x.id,x])),fixture,seed,1);
  assert.deepEqual(game,simulateCollegeFixture(new Map(teams.map(x=>[x.id,x])),fixture,seed,1));
  const candidate=collegeCandidates(teams,[game]).find(x=>x.appearances);
  let state=toggleCollegeWatch({...emptyCollegeSeason(1),games:[game]},candidate.player.id,teams);
  const [staff]=recruitmentScouts(defaultRoutine.department);
  state=reportCollegeProspect(state,candidate,staff.id,defaultRoutine.department);
  assert.equal(state.reports[0].author,staff.name);
  const packed=encodeLocalSeasonSave({version:SAVE_VERSION,currentSeason:1,selectedTeamId:'nabl-bos',
    tactics:defaultTactics,results:[],playoffResults:[],careerHistory:{...createEmptyCareerHistory(),
      competitionRulesId:'nabl-pro-v1',collegeBasketball:state}});
  const loaded=decodeLocalSeasonSave(packed);
  assert.deepEqual(loaded.careerHistory.collegeBasketball,state);
  assert.equal(loaded.results.length,0);
});

test('an NABL rollover keeps a compact completed college recap and makes room for the new class',()=>{
  const clubs=competitions.NABL.teams,regular=createNablSchedule().map(g=>({fixtureId:g.id,homeTeamId:g.homeTeamId,
    awayTeamId:g.awayTeamId,winnerTeamId:g.homeTeamId,homeScore:82,awayScore:74,topPerformers:[]}));
  const table=calculateStandings(clubs,regular),nodes=nablTables(table,regular), post=[];
  let bracket=nablPostseason(nodes,post,regular);
  while(bracket.next.length){
    post.push(...bracket.next.map(g=>({fixtureId:g.id,homeTeamId:g.homeTeamId,awayTeamId:g.awayTeamId,winnerTeamId:g.homeTeamId,
      homeScore:84,awayScore:81,topPerformers:[]})));
    assert.ok(post.length<112);
    bracket=nablPostseason(nodes,post,regular);
  }
  const user={...clubs[0],roster:clubs[0].roster.map(p=>({...p,age:Math.min(28,p.age),
    contract:{annualWage:80000,yearsRemaining:3,promisedMinutes:16}}))};
  const collegeFinal={...fake({id:'col-nat-2-0',homeTeamId:teams[0].id,awayTeamId:teams[1].id,stage:'national',round:6},1)};
  const next=startNextSeason({season:1,history:{...createEmptyCareerHistory(),competitionRulesId:'nabl-pro-v1',collegeBasketball:
    {...emptyCollegeSeason(1),games:[collegeFinal],watch:[teams[0].roster[0].id]}},team:user,routine:defaultRoutine,clubs,
    standings:table,regularResults:regular,playoffResults:post,remainingRegularGames:0,matchInProgress:false});
  assert.equal(next.season,2);
  assert.equal(next.history.collegeBasketball,undefined);
  assert.deepEqual(next.history.lastCollegeBasketball,{season:1,championId:teams[0].id,watched:1});
  const tracked=teams[0].roster[0];
  const partial={...emptyCollegeSeason(1),games:[fake(schedule[0],1)],watch:[tracked.id],reports:[
    {playerId:tracked.id,name:tracked.name,author:'Recorded Scout',low:70,high:85,reviewedGames:1},
  ]};
  const continued=startNextSeason({season:1,history:{...createEmptyCareerHistory(),competitionRulesId:'nabl-pro-v1',
    collegeBasketball:partial},team:user,routine:defaultRoutine,clubs,standings:table,
    regularResults:regular,playoffResults:post,remainingRegularGames:0,matchInProgress:false});
  assert.deepEqual(continued.history.collegeBasketball,partial);
  assert.equal(activeCollegeYear(continued.history.collegeBasketball,2),1);
  const loaded=decodeLocalSeasonSave(encodeLocalSeasonSave({version:SAVE_VERSION,currentSeason:2,selectedTeamId:user.id,
    tactics:defaultTactics,results:[],playoffResults:[],careerHistory:continued.history}));
  assert.deepEqual(loaded.careerHistory.collegeBasketball,partial);
});
