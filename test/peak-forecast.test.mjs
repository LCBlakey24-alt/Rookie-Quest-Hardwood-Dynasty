import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=name=>vite.ssrLoadModule('/src/'+name+'.ts');
const {reviewPeakForecast}=await load('game/peakForecast');
const {developmentAfterGame,applyPostGameDevelopment}=await load('game/playerDevelopment');
const {createDefaultRotation}=await load('game/rotation');
const {competitions}=await load('data/competitions');
const {rivalAppearances}=await load('game/rivalPlanning');
const {ageCareerPlayer}=await load('game/careerPipeline');
const club=competitions.BSBL.teams[0];
const player={...club.roster[0],age:21,overall:70,potential:70,developmentProgress:100,contract:{annualWage:50000,yearsRemaining:2,status:'Secure'}};
const line=(points=24,used=14,assists=5,rebounds=5)=>({playerId:player.id,teamId:club.id,minutes:26,points,assists,rebounds,shooting:{used}});
const observe=(p,i,box=line(),season=1)=>reviewPeakForecast(p,{season,fixtureId:'fixture-'+i,line:box});
test('only sustained real evidence revises the peak; past forecast can be exceeded and existing contracts remain identical',()=>{
 const legacy=developmentAfterGame(player,26);
 assert.equal(legacy.overallAfter,player.overall);
 let p=observe(player,1);
 assert.equal(p.potential,70);assert.equal(observe(p,1),p);
 for(let i=2;i<=7;i++)p=observe(p,i);
 assert.equal(p.potential,70);
 p=observe(JSON.parse(JSON.stringify(p)),8);
 assert.equal(p.potential,71);
 assert.equal(p.developmentProgress,0);
 assert.deepEqual(p.contract,player.contract);
 assert.equal(p.peakForecast.original,70);
 assert.equal(p.peakForecast.lastChange.from,70);
 for(let i=0;i<35;i++){
  const d=developmentAfterGame(p,26);p={...p,overall:d.overallAfter,developmentProgress:d.nextProgress};
 }
 assert.ok(p.overall>70);assert.ok(p.overall<=p.potential);
});
test('missing box scores do not fabricate evidence; persistent poor production or repeated injury lower forecasts, age limits improvement',()=>{
 const high={...player,potential:80};
 assert.equal(reviewPeakForecast(high,{season:1,fixtureId:'missing'}),high);
 let poor=high;
 for(let i=1;i<=8;i++)poor=observe(poor,i,line(2,15,0,1));
 assert.equal(poor.potential,79);assert.equal(poor.overall,70);
 let hurt={...high,injury:{type:'Injury',severity:'Major',gamesRemaining:8}};
 for(let i=1;i<=8;i++)hurt=reviewPeakForecast(hurt,{season:1,fixtureId:'injury-'+i});
 assert.equal(hurt.potential,79);
 let older={...high,age:34};
 for(let i=1;i<=8;i++)older=observe(older,i);
 assert.equal(older.potential,80);assert.ok(ageCareerPlayer(older).potential<older.potential);
});
test('real saved training gains can tip borderline repeated evidence; same fixture IDs in a new season are independently valid',()=>{
 const baseline={...player,potential:78};
 let trained=observe(baseline,1,line(17,14,4,2));
 let control=trained;
 trained={...trained,teamTraining:{gains:{pass:4,finish:3},progress:{}}};
 for(let i=2;i<=8;i++){trained=observe(trained,i,line(17,14,4,2));control=observe(control,i,line(17,14,4,2));}
 assert.equal(trained.peakForecast.trainingBaseline,7);
 assert.equal(trained.potential,79);assert.equal(control.potential,78);
 const again=observe(trained,8,line(),2);
 assert.equal(again.peakForecast.observations,1);
});
test('managed and AI settled boxes use the same forecast evidence; old callers stay on legacy development rules',()=>{
 const team={...club,roster:club.roster.map(p=>p.id===player.id?player:p)};
 const rotation=createDefaultRotation(team);
 let own=team;
 const games=[];
 for(let i=0;i<8;i++){
  const box=[line()];
  games.push({fixtureId:'round-'+i,homeTeamId:club.id,awayTeamId:'rival',homeBoxScore:box,awayBoxScore:[]});
  own=applyPostGameDevelopment(own,rotation,{season:1,fixtureId:'round-'+i,box}).team;
 }
 assert.equal(own.roster.find(p=>p.id===player.id).potential,71);
 const ai=rivalAppearances(games,1).develop(team,player);
 assert.equal(ai.potential,71);
 assert.deepEqual(ai.peakForecast,own.roster.find(p=>p.id===player.id).peakForecast);
 assert.equal(rivalAppearances(games).develop(team,player).potential,70);
});

test('portable old saves remain unmarked and new forecast evidence survives real save codec',async()=>{
 const {makeLocalSeasonSave,encodeLocalSeasonSave,decodeLocalSeasonSave}=await load('game/localSave');
 const {createEmptyCareerHistory}=await load('types/careerSave');
 const {defaultTactics}=await load('game/tactics');
 const {defaultRoutine}=await load('game/managerRoutine');
 const team={...club,roster:club.roster.map(p=>p.id===player.id?observe(player,1):p)};
 const legacy=createEmptyCareerHistory();
 function roundTrip(history){
  const save=makeLocalSeasonSave([],defaultTactics,[],team.id,'Balanced',null,team,[],[],1,0,
    {currentSeason:1,careerPhase:'Regular Season',careerHistory:history},defaultRoutine);
  return decodeLocalSeasonSave(encodeLocalSeasonSave(save));
 }
 assert.equal(roundTrip(legacy).careerHistory.peakForecastVersion,undefined);
 const loaded=roundTrip({...legacy,peakForecastVersion:1});
 assert.equal(loaded.careerHistory.peakForecastVersion,1);
 assert.deepEqual(loaded.selectedTeamState.roster.find(p=>p.id===player.id).peakForecast,team.roster.find(p=>p.id===player.id).peakForecast);
});
