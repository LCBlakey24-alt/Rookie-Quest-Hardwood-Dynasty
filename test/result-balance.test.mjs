import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const server=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>server.close());
const {resultBalance,localResultBalanceExport}=await server.ssrLoadModule('/src/game/resultBalance.ts');
const game=(homeScore,awayScore,matchupLabel,neutralVenue=false)=>({homeTeamId:'private-home',awayTeamId:'private-away',homeScore,awayScore,winnerTeamId:homeScore>awayScore?'private-home':'private-away',matchupLabel,...(neutralVenue?{neutralVenue:true}:{}),playerName:'private-name',fixtureId:'private-match'});
test('regular and postseason are counted independently; exclude even or missing forecasts from upset denominator',()=>{
 const regular=[game(100,80,'Strong advantage'),game(90,92,'Slight advantage'),game(90,88,'Risky matchup'),game(90,95,'Even matchup'),game(80,90,'legacy forecast'),game(70,73,'Major underdog',true)];
 const postseason=[game(100,78,'Major underdog',true),game(80,81,'Strong advantage')];
 const report=localResultBalanceExport(regular,postseason);
 assert.equal(report.regular.games,6); assert.equal(report.regular.forecastGames,4);
 assert.equal(report.regular.upsets,2); assert.equal(report.regular.close,4);
 assert.equal(report.regular.blowouts,1); assert.equal(report.regular.nonNeutralGames,5);
 assert.equal(report.regular.homeWins,2); assert.equal(report.regular.neutralGames,1);
 assert.equal(report.regular.unclassified,1);
 assert.equal(report.postseason.games,2); assert.equal(report.postseason.upsets,2);
 assert.equal(report.postseason.forecastGames,2); assert.equal(report.postseason.blowouts,1);
 assert.equal(report.postseason.homeWins,0); // winning on neutral court is not home advantage.
 assert.equal(report.postseason.forecasts['Major underdog'].homeWins,1);
 assert.ok(!JSON.stringify(report).includes('private-'));
 assert.equal(regular.length,6);
});
test('empty and invalid records give zero observations rather than fabricated outcomes',()=>{
 const a=resultBalance([game(90,90,'Even matchup'),game(-10,80,'Risky matchup'),{...game(100,90,'Even matchup'),winnerTeamId:'not a team'}]);
 assert.deepEqual(a,resultBalance([]));
 assert.equal(a.forecastGames,0);
});
test('home favoured and away favoured results are symmetric',()=>{
 const a=resultBalance([game(70,72,'Strong advantage'),game(72,70,'Major underdog')]);
 assert.equal(a.forecastGames,2); assert.equal(a.upsets,2);
});

test('simulation harness reports actual upsets without a selected club and excludes unknown predictions',async()=>{
 const {calculateSimulationDiagnostics}=await server.ssrLoadModule('/src/game/simulationDiagnostics.ts');
 const games=[game(70,80,'Strong advantage'),game(70,71,'Even matchup'),game(80,90,'legacy')];
 assert.equal(calculateSimulationDiagnostics(games).upsetRate,1);
 assert.equal(calculateSimulationDiagnostics(games,'private-home').forecastGames,1);
 assert.equal(calculateSimulationDiagnostics(games,'missing').forecastGames,0);
});
