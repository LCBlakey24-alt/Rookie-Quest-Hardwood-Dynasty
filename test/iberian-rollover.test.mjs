import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=path=>vite.ssrLoadModule('/src/'+path+'.ts');
const {competitions,fixturesForLeague}=await load('data/competitions');
const {startNextSeason}=await load('game/seasonTransition');
const {calculateStandings}=await load('game/calculateStandings');
const {europePostseason}=await load('game/europePostseason');
const {iberianPromotion}=await load('game/iberianPromotion');
const {createEmptyCareerHistory}=await load('types/careerSave');
const {defaultRoutine}=await load('game/managerRoutine');
const {makeLocalSeasonSave,decodeLocalSeasonSave,encodeLocalSeasonSave}=await load('game/localSave');
const {defaultTactics}=await load('game/tactics');
const clubs=[...competitions.IBL.teams,...competitions.IB2.teams];
const seed=813,season=1;
function score(fixture,winnerTeamId){
 const home=fixture.homeTeamId===winnerTeamId;
 return {fixtureId:fixture.id,homeTeamId:fixture.homeTeamId,awayTeamId:fixture.awayTeamId,homeScore:home?90:75,
   awayScore:home?75:90,winnerTeamId,topPerformers:[], ...(fixture.neutralVenue ? {neutralVenue:true} : {})};
}

export function promotionSave(key) {
 const registered=competitions[key].teams;
 const base=registered[0];
 const team={...base,roster:base.roster.map(p=>({...p,age:Math.min(30,p.age),
   contract:{annualWage:50000,yearsRemaining:3,status:'Secure'}}))};
 const win=key==='IB2';
 const choose=f=>[f.homeTeamId,f.awayTeamId].includes(team.id)
   ? (win?team.id:[f.homeTeamId,f.awayTeamId].find(id=>id!==team.id))
   : [f.homeTeamId,f.awayTeamId].sort()[0];
 const regularResults=fixturesForLeague(key,season).map(f=>score(f,choose(f)));
 const standings=calculateStandings(registered,regularResults,{drawSeed:seed+':'+season});
 const bracket=games=>key==='IB2'?iberianPromotion(standings,games):europePostseason(competitions.IBL.id,standings,games);
 const playoffResults=[];
 for(let round=0;round<24;round++){
   const next=bracket(playoffResults).next;
   if(!next.length)break;
   playoffResults.push(...next.map(f=>score(f,f.homeTeamId)));
 }
 const history={...createEmptyCareerHistory(),competitionRulesId:competitions[key].id};
 return {season,team,history,regularResults,playoffResults,standings,remainingRegularGames:0,matchInProgress:false,
   routine:defaultRoutine,talentSeed:seed,clubs};
}

for(const tier of ['IBL','IB2']) test(tier+' career uses new division after rollover and survives a saved reload',()=>{
 const input=promotionSave(tier);
 const expected=tier==='IBL'?'IB2':'IBL';
 assert.equal(startNextSeason({...input,playoffResults:input.playoffResults.slice(0,-1)}),null);
 const next=startNextSeason(input);
 assert.equal(next.leagueMovement.to,expected);
 assert.equal(next.team.id,input.team.id);
 assert.equal(next.team.roster[0].id,input.team.roster[0].id);
 assert.equal(next.team.roster[0].contract.yearsRemaining,2);
 assert.equal(next.history.resultArchive[0].competitionRulesId,competitions[tier].id);
 assert.equal(next.history.competitionRulesId,competitions[expected].id);
 assert.equal(next.history.iberianLastMovement.moves.length,4);
 const copy=decodeLocalSeasonSave(encodeLocalSeasonSave(makeLocalSeasonSave([],defaultTactics,[],next.team.id,'Balanced',
   null,next.team,[],[],seed,0,{currentSeason:2,careerPhase:'Regular Season',careerHistory:next.history},next.routine)));
 const members=copy.careerHistory.iberianPyramid[expected];
 assert.ok(members.includes(copy.selectedTeamId));
 assert.equal(members.length,18);
 assert.ok(fixturesForLeague(expected,2,undefined,members).some(f=>f.homeTeamId===copy.selectedTeamId));
});

if(process.env.IBERIAN_BROWSER_FIXTURES){
 const { writeFileSync, mkdirSync } = await import('node:fs');
 const target=process.env.IBERIAN_BROWSER_FIXTURES;
 mkdirSync(target,{recursive:true});
 for(const tier of ['IBL','IB2']){
   const input=promotionSave(tier);
   const save=makeLocalSeasonSave(input.regularResults,defaultTactics,input.playoffResults,input.team.id,'Balanced',null,
     input.team,[],[],seed,0,{currentSeason:1,careerPhase:'Offseason',careerHistory:input.history},defaultRoutine);
   writeFileSync(target+'/'+tier+'.json',JSON.stringify(save));
 }
}
