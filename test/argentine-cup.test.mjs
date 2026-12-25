import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {createServer} from 'vite';
const v=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>v.close());
const mod=file=>v.ssrLoadModule('/src/'+file+'.ts');
const {competitions,fixturesForLeague}=await mod('data/competitions');
const {calculateStandings}=await mod('game/calculateStandings');
const {freezeArgentineCup,argentineCupDays,pendingArgentineCupFixtures,settleArgentineCupGame,
  simulateArgentineCupGame,argentineCupHonour,readArgentineCup,readArgentineCupArchive,saveArgentineCup,argentineCupRegularWindow}=await mod('game/argentineCup');
const {createEmptyCareerHistory}=await mod('types/careerSave');
const {makeLocalSeasonSave,encodeLocalSeasonSave,decodeLocalSeasonSave}=await mod('game/localSave');
const {defaultTactics}=await mod('game/tactics');
const {defaultRoutine}=await mod('game/managerRoutine');
const {nationalPostseason}=await mod('game/nationalPostseason');
const {scheduledRoundDay}=await mod('game/fixtureCalendar');
const {startMatch}=await mod('game/simulateGame');
const {createSeededRng}=await mod('game/rng');
const {teams,id:rules}=competitions.APL;
const season=1,seed=157;
const fixtures=fixturesForLeague('APL',season);
const score=(f,winner)=>({fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,winnerTeamId:winner,
  homeScore:f.homeTeamId===winner?87:79,awayScore:f.awayTeamId===winner?87:79,topPerformers:[],summary:'Test fixture',matchupLabel:'Test fixture'});
const first=fixtures.filter(f=>f.round<=17).map(f=>score(f,[f.homeTeamId,f.awayTeamId].sort()[0]));
const second=fixtures.filter(f=>f.round>17).map(f=>score(f,[f.homeTeamId,f.awayTeamId].sort()[1]));
const freeze=()=>freezeArgentineCup(season,seed,teams,fixtures,first);
const finish=(cup,f,winner)=>settleArgentineCupGame(cup,{...score(f,winner),neutralVenue:true,competitionRulesId:rules},f.day);

test('qualification requires exact completed single round robin and freezes first-half ranks even if second-half results change',()=>{
  assert.equal(first.length,153);
  const expected=calculateStandings(teams,first,{drawSeed:'apl-cup:1:157'}).slice(0,4).map(x=>x.teamId);
  assert.equal(freezeArgentineCup(season,seed,teams,fixtures,first.slice(1)),undefined);
  assert.equal(freezeArgentineCup(season,seed,teams,fixtures,[...first,first[0]]),undefined);
  assert.equal(freezeArgentineCup(season,seed,teams,fixtures,first.map((g,i)=>i?g:{...g,winnerTeamId:g.awayTeamId===g.winnerTeamId?g.homeTeamId:g.awayTeamId})),undefined);
  assert.equal(freezeArgentineCup(season,seed,teams,fixtures,first.map((g,i)=>i?g:{...g,fixtureId:undefined})),undefined);
  assert.equal(freezeArgentineCup(2,seed,teams,fixtures,first),undefined);
  assert.equal(freezeArgentineCup(season,seed,teams,fixtures.map((f,i)=>i===1?{...f,homeTeamId:fixtures[0].homeTeamId}:f),first),undefined);
  assert.deepEqual(freeze().qualifiers,expected);
  assert.deepEqual(freezeArgentineCup(season,seed,teams,fixtures,[...second,...first]).qualifiers,expected);
  assert.equal(freezeArgentineCup(season,seed,competitions.BPL.teams,fixtures,first),undefined);
});
test('two single-game neutral semifinals, then a final; no premature fixture or duplicate or invented winner',()=>{
  let cup=freeze();
  const d=argentineCupDays(season);
  assert.equal(new Date(d.semifinal*86400000).toISOString(),'2027-04-02T00:00:00.000Z');
  assert.equal(d.final-d.semifinal,1);
  const [a,b]=pendingArgentineCupFixtures(cup);
  assert.deepEqual([a.homeTeamId,a.awayTeamId,b.homeTeamId,b.awayTeamId],[cup.qualifiers[0],cup.qualifiers[3],cup.qualifiers[1],cup.qualifiers[2]]);
  assert.ok(a.neutralVenue&&b.neutralVenue);
  assert.equal(argentineCupHonour(cup),undefined);
  assert.equal(simulateArgentineCupGame(cup,a.id,teams,a.day-1),undefined);
  assert.equal(settleArgentineCupGame(cup,score(a,a.homeTeamId),a.day),undefined);
  cup=finish(cup,b,b.awayTeamId);
  assert.deepEqual(pendingArgentineCupFixtures(cup).map(f=>f.id),[a.id]);
  assert.equal(finish(cup,b,b.awayTeamId),undefined);
  cup=finish(cup,a,a.homeTeamId);
  const [final]=pendingArgentineCupFixtures(cup);
  assert.equal(final.stage,'Final');
  assert.equal(final.day,d.final);
  assert.deepEqual([final.homeTeamId,final.awayTeamId],[a.homeTeamId,b.awayTeamId]);
  assert.equal(settleArgentineCupGame(cup,{...score(final,final.awayTeamId),neutralVenue:true,competitionRulesId:rules},d.semifinal),undefined);
  cup=finish(cup,final,final.awayTeamId);
  assert.equal(pendingArgentineCupFixtures(cup).length,0);
  const honour=argentineCupHonour(cup);
  assert.equal(honour.clubId,b.awayTeamId);
  assert.equal(honour.runnerUpId,a.homeTeamId);
  assert.equal(finish(cup,final,final.awayTeamId),undefined);
  assert.equal(readArgentineCup({...cup,games:[cup.games[2],...cup.games.slice(0,2)]}),undefined);
  assert.equal(readArgentineCup({...cup,games:[...cup.games,{...cup.games[2]}]}),undefined);
  assert.equal(readArgentineCup({...cup,games:[null]}),undefined);
  assert.equal(readArgentineCup({...cup,qualifiers:[...cup.qualifiers.slice(0,3),cup.qualifiers[0]]}),undefined);
  assert.deepEqual(readArgentineCupArchive([null,{},cup,cup]).map(c=>c.season),[1]);
});
test('actual match engine scores and boxes, persisted through the native save codec, with untouched league titles and standings',()=>{
  let cup=freeze(),history={...createEmptyCareerHistory(),competitionRulesId:rules};
  assert.equal(saveArgentineCup(createEmptyCareerHistory(),cup).argentineCups,undefined);
  const originalHistory=history;
  history=saveArgentineCup(history,cup);
  assert.equal(originalHistory.argentineCups,undefined);
  const regular=[...first,...second];
  const standings=calculateStandings(teams,regular);
  const national=nationalPostseason('APL',standings,[]).next;
  function reload(h){return decodeLocalSeasonSave(encodeLocalSeasonSave(makeLocalSeasonSave(regular,defaultTactics,[],teams[0].id,'Balanced',null,teams[0],[],[],seed,0,
    {currentSeason:season,careerPhase:'Regular Season',careerHistory:h},defaultRoutine)));}
  for(let i=0;i<3;i++){
    const [fixture]=pendingArgentineCupFixtures(cup);
    const actual=simulateArgentineCupGame(cup,fixture.id,teams,fixture.day);
    assert.ok(actual);
    assert.equal(actual.result.neutralVenue,true);
    assert.equal(actual.result.competitionRulesId,rules);
    assert.equal(actual.result.quarterScores.length,4);
    assert.ok(actual.result.homeBoxScore.length&&actual.result.awayBoxScore.length);
    assert.equal(actual.result.homeBoxScore.reduce((n,p)=>n+p.points,0),actual.result.homeScore);
    assert.equal(actual.result.awayBoxScore.reduce((n,p)=>n+p.points,0),actual.result.awayScore);
    const same=simulateArgentineCupGame(cup,fixture.id,teams,fixture.day);
    assert.deepEqual(same.cup,actual.cup);
    assert.equal(simulateArgentineCupGame(actual.cup,fixture.id,teams,fixture.day),undefined);
    const prior=cup;
    history=saveArgentineCup(history,actual.cup);
    assert.equal(saveArgentineCup(history,prior),history);
    const save=reload(history);
    assert.ok(save);assert.equal(save.results.length,306);assert.equal(save.playoffResults.length,0);
    assert.deepEqual(save.careerHistory.champions,[]);
    assert.equal(save.careerHistory.managerRecord.championships,0);
    history=save.careerHistory;cup=readArgentineCupArchive(history.argentineCups)[0];
    assert.deepEqual(cup,actual.cup);
    assert.deepEqual(calculateStandings(teams,save.results),standings);
    assert.deepEqual(nationalPostseason('APL',standings,[]).next,national);
  }
  assert.equal(cup.games.length,3);
  assert.ok(argentineCupHonour(cup));
  assert.equal(saveArgentineCup(history,cup),history);
});

test('cup dates never collide with the existing regular schedule; every enabled bulk path halts at both checkpoints',()=>{
 for(let year=1;year<=35;year++){
  const fs=fixturesForLeague('APL',year),days=argentineCupDays(year);
  assert.ok(fs.every(f=>![days.semifinal,days.final].includes(scheduledRoundDay('APL',year,f.round))));
 }
 const dayFor=id=>scheduledRoundDay('APL',1,fixtures.find(f=>f.id===id)?.round);
 assert.equal(argentineCupRegularWindow(false,undefined,fixtures,dayFor).length,306);
 assert.equal(argentineCupRegularWindow(true,undefined,fixtures,dayFor).length,153);
 let cup=freeze();
 const window=argentineCupRegularWindow(true,cup,fixtures.filter(f=>f.round>17),dayFor);
 assert.ok(window.length>0&&window.length<153);
 assert.ok(window.every(f=>dayFor(f.id)<argentineCupDays(1).semifinal));
 for(let i=0;i<3;i++){const [f]=pendingArgentineCupFixtures(cup);cup=finish(cup,f,f.homeTeamId);}
 assert.equal(argentineCupRegularWindow(true,cup,fixtures,dayFor).length,306);
});

test('pending genuine managed cup fixture restores only under an enabled matching unplayed bracket',()=>{
 const cup=freeze(),fixture=pendingArgentineCupFixtures(cup)[0],home=teams.find(t=>t.id===fixture.homeTeamId),away=teams.find(t=>t.id===fixture.awayTeamId);
 const match=startMatch(home,away,{competitionRulesId:rules,neutralVenue:true,rng:createSeededRng(35)});
 const pending={fixtureId:fixture.id,playoff:false,match,preparedRoutine:defaultRoutine};
 const history=saveArgentineCup({...createEmptyCareerHistory(),competitionRulesId:rules,argentineCupVersion:1},cup);
 const reload=h=>decodeLocalSeasonSave(encodeLocalSeasonSave(makeLocalSeasonSave(first,defaultTactics,[],home.id,'Balanced',null,home,[],[],seed,0,
  {currentSeason:season,careerPhase:'Regular Season',careerHistory:h},defaultRoutine,pending)));
 assert.equal(reload(history).pendingMatch.fixtureId,fixture.id);
 assert.equal(reload({...history,argentineCupVersion:undefined}).pendingMatch,null);
 const completed=finish(cup,fixture,fixture.homeTeamId);
 assert.equal(reload(saveArgentineCup(history,completed)).pendingMatch,null);
});
