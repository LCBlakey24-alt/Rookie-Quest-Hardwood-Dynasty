import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(() => vite.close());
const mod = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { competitions, fixturesForLeague } = await mod('data/competitions');
const { startBoardEmployment, reviewBoardEmployment, boardJobCandidates, applyBoardJob, acceptBoardJob, normaliseBoardEmployment } = await mod('game/boardEmployment');
const {createEmptyCareerHistory} = await mod('types/careerSave');
const {calculateStandings} = await mod('game/calculateStandings');
const {nextPlayoffStage} = await mod('game/seasonProgress');
const {startNextSeason} = await mod('game/seasonTransition');
const {makeLocalSeasonSave} = await mod('game/localSave');
const {defaultRoutine} = await mod('game/managerRoutine');
const {defaultTactics} = await mod('game/tactics');
const {transferClubOffice} = await mod('game/clubAppointment');
const teams = competitions.BSBL.teams;
const base = teams.find(t=>t.id==='bristol-breakers');
const team = {...base,reputation:86};
const rival = teams.find(t=>t.id!==team.id);
const games = (count,wins=0) => Array.from({length:count},(_,i)=>({fixtureId:`game-${i}`,homeTeamId:team.id,awayTeamId:rival.id,winnerTeamId:i<wins?team.id:rival.id}));

test('no board warning before a meaningful sample, targets are frozen and old saves get a grace season',()=>{
 const brief=startBoardEmployment(team,1,22);
 const weakened={...team,roster:team.roster.slice(2)};
 assert.equal(brief.targetWins,15);
 for (const results of [[],games(3)]) {
  const review=reviewBoardEmployment(brief,weakened,results,true);
  assert.equal(review.review,'Settling in');
  assert.equal(review.confidence,70);
  assert.equal(review.wageBudget,brief.wageBudget);
 }
 const protectedBrief={...brief,protectedFirstSeason:true};
 assert.equal(reviewBoardEmployment(protectedBrief,team,games(22),true).outOfWork,undefined);
});

test('credible warning and review precede dismissal and the dismissal survives serialization',()=>{
 const brief=startBoardEmployment(team,1,22);
 const warned=reviewBoardEmployment(brief,team,games(10));
 assert.equal(warned.review,'Warning');
 const reviewed=reviewBoardEmployment(warned,team,games(18));
 assert.equal(reviewed.review,'Review');
 assert.equal(reviewed.ledger.filter(row=>row.kind==='Warning').length,1);
 assert.equal(reviewed.ledger.filter(row=>row.kind==='Review').length,1);
 assert.equal(reviewBoardEmployment(reviewed,team,games(22)).outOfWork,undefined);
 assert.equal(reviewBoardEmployment(reviewed,team,games(21),true).outOfWork,undefined);
 const dismissed=reviewBoardEmployment(reviewed,team,[...games(22),games(1)[0]],true);
 assert.equal(dismissed.review,'Dismissed');
 assert.equal(dismissed.played,22);
 assert.equal(reviewBoardEmployment(dismissed,team,games(22),true),dismissed);
 assert.deepEqual(normaliseBoardEmployment(JSON.parse(JSON.stringify(dismissed))),dismissed);
});

test('board praises an academy milestone once and recognises a meeting season at review',()=>{
 const rebuild={...team,reputation:62};
 const brief=startBoardEmployment(rebuild,1,22);
 assert.equal(brief.academyGoal,true);
 const promoted=reviewBoardEmployment(brief,rebuild,games(4,3),false,{academyPromoted:true});
 assert.match(promoted.ledger.at(-1).message,/academy player/);
 const result=reviewBoardEmployment(promoted,rebuild,games(22,11),true);
 assert.equal(result.review,'Praised');
 assert.equal(result.ledger.filter(r=>r.message.includes('academy player to')).length,1);
 assert.deepEqual(reviewBoardEmployment(result,rebuild,games(22,11),true),result);
});

function completeCareer(){
 const managed={...team,roster:team.roster.map((p,i)=>({...p,age:25,contract:{annualWage:55000,yearsRemaining:i<4?2:1,status:i<4?'Secure':'Expiring'}}))};
 const score=(f,winnerTeamId)=>({fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,
   homeScore:winnerTeamId===f.homeTeamId?86:75,awayScore:winnerTeamId===f.awayTeamId?86:75,
   winnerTeamId,topPerformers:[],matchupLabel:'Test data'});
 const regularResults=fixturesForLeague('BSBL',1).map(f=>score(f,f.homeTeamId===managed.id?f.awayTeamId:f.homeTeamId));
 const standings=calculateStandings(teams,regularResults,{drawSeed:'813:1'});
 const playoffResults=[];
 for(let i=0;i<20;i++){
  const next=nextPlayoffStage(standings,playoffResults);
  if(!next.length)break;
  playoffResults.push(...next.map(f=>score(f,f.homeTeamId)));
 }
 const history={...createEmptyCareerHistory(),competitionRulesId:competitions.BSBL.id,boardEmployment:startBoardEmployment(managed,1,22)};
 return {season:1,team:managed,history,regularResults,playoffResults,standings,remainingRegularGames:0,matchInProgress:false,routine:defaultRoutine,talentSeed:813,clubs:teams};
}

test('same-career jobs offer a credible rebuild, preserve history, and cannot be used to skip roster checks while employed',()=>{
 const input=completeCareer();
 assert.equal(startNextSeason(input),null);
 const next=startNextSeason({...input,dismissed:true});
 assert.ok(next);
 assert.equal(next.season,2);
 assert.ok(next.team.roster.length>=8);
 assert.equal(next.team.roster[0].id,input.team.roster[0].id);
 assert.equal(next.team.roster[0].contract.yearsRemaining,1);
 const dismissed=reviewBoardEmployment(input.history.boardEmployment,input.team,input.regularResults,true);
 const jobs=boardJobCandidates(dismissed,teams);
 const rescue=jobs.find(job=>job.rescue);
 const stretch=jobs.find(job=>job.fit==='Stretch');
 const declined=applyBoardJob(dismissed,teams,stretch.clubId);
 assert.equal(declined.applications.at(-1).status,'Declined');
 assert.equal(acceptBoardJob(declined,teams,stretch.clubId,2,22),declined);
 const offer=applyBoardJob(declined,teams,rescue.clubId);
 assert.equal(applyBoardJob(offer,teams,rescue.clubId),offer);
 const hired=acceptBoardJob(offer,teams,rescue.clubId,2,22);
 assert.equal(hired.clubId,rescue.clubId);
 assert.equal(hired.season,2);
 assert.equal(hired.outOfWork,undefined);
 const switched=transferClubOffice(next.history,next.team,teams.find(t=>t.id===hired.clubId),hired);
 assert.equal(switched.managerRecord.seasonsCompleted,1);
 assert.equal(switched.rivalRosters[input.team.id][0].id,input.team.roster[0].id);
 assert.equal(switched.boardEmployment.appointments.at(-1).formerClubId,input.team.id);
});

if(process.env.HARDWOOD_BOARD_FIXTURE){
 const {writeFileSync}=await import('node:fs');
 const input=completeCareer();
 const save=makeLocalSeasonSave(input.regularResults,defaultTactics,input.playoffResults,input.team.id,'Balanced',null,input.team,
   [],[],813,0,{currentSeason:1,careerPhase:'Offseason',careerHistory:input.history},defaultRoutine);
 writeFileSync(process.env.HARDWOOD_BOARD_FIXTURE,JSON.stringify(save));
}
