import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(() => vite.close());
const mod = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { competitions, fixturesForLeague } = await mod('data/competitions');
const { startBoardEmployment, reviewBoardEmployment, boardJobCandidates, currentBoardApplication, applyBoardJob, acceptBoardJob, normaliseBoardEmployment } = await mod('game/boardEmployment');
const {createEmptyCareerHistory} = await mod('types/careerSave');
const {getPlayerContract, getTeamAnnualWages, getPayrollReleaseOptions, releasePlayer, canReleasePlayer} = await mod('game/contracts');
const {academyFor, promoteAcademyProspect} = await mod('game/britishAcademy');
const {tradeWindowOpen} = await mod('game/clubTrades');
const {calculateStandings} = await mod('game/calculateStandings');
const {nextPlayoffStage} = await mod('game/seasonProgress');
const {startNextSeason} = await mod('game/seasonTransition');
const {managedClubForSeason} = await mod('game/careerRollover');
const {simulateGame} = await mod('game/simulateGame');
const {createSeededRng} = await mod('game/rng');
const {makeLocalSeasonSave} = await mod('game/localSave');
const {defaultRoutine} = await mod('game/managerRoutine');
const {defaultTactics} = await mod('game/tactics');
const {transferClubOffice,formerClubDepartment,formerClubHireIds} = await mod('game/clubAppointment');
const {hireStaff,assignStaff,departmentMembers} = await mod('game/staffDepartment');
const {staffMarketRows} = await mod('game/staffMarket');
const {encodeLocalSeasonSave,decodeLocalSeasonSave} = await mod('game/localSave');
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
 // Include one complete box score so the former club's player archive is exercised after a job change.
 const home=regularResults.find(game=>game.homeTeamId===managed.id);
 const played=simulateGame(managed,teams.find(club=>club.id===home.awayTeamId),
   {rng:createSeededRng(0),competitionRulesId:competitions.BSBL.id});
 assert.equal(played.winnerTeamId,home.awayTeamId);
 Object.assign(home,played);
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
 assert.equal(switched.resultArchive[0].managedClubId,input.team.id);
 assert.equal(managedClubForSeason(switched,1,hired.clubId),input.team.id);
 const legacy=structuredClone(switched);
 delete legacy.resultArchive[0].managedClubId;
 assert.equal(managedClubForSeason({...legacy,boardEmployment:undefined},1,hired.clubId),input.team.id,'recover the managed club from its box scores');
 delete legacy.resultArchive[0].managedClubPlayers;
 assert.equal(managedClubForSeason(legacy,1,hired.clubId),input.team.id,'older appointment history survives the switch');
 assert.equal(managedClubForSeason(legacy,2,hired.clubId),hired.clubId);
 delete legacy.boardEmployment;
 assert.equal(managedClubForSeason(legacy,1,hired.clubId),undefined,'do not assign an unknown season after a switch');
 assert.equal(managedClubForSeason({...legacy,formerManagedClubs:undefined},1,hired.clubId),hired.clubId,'single-club legacy career');
 legacy.boardReviews=[{season:1,clubId:input.team.id}];
 assert.equal(managedClubForSeason(legacy,1,hired.clubId),input.team.id,'board review identifies a season without player rows');
});

if(process.env.HARDWOOD_BOARD_FIXTURE){
 const {writeFileSync}=await import('node:fs');
 const input=completeCareer();
 const save=makeLocalSeasonSave(input.regularResults,defaultTactics,input.playoffResults,input.team.id,'Balanced',null,input.team,
   [],[],813,0,{currentSeason:1,careerPhase:'Offseason',careerHistory:input.history},defaultRoutine);
 writeFileSync(process.env.HARDWOOD_BOARD_FIXTURE,JSON.stringify(save));
}

function repeatDismissal() {
 let club=base;
 let board=startBoardEmployment(club,1,22);
 for (const [i, expected] of ['nottingham-outlaws','leeds-lightning','nottingham-outlaws'].entries()) {
  const opponent=teams.find(t=>t.id!==club.id);
  const losses=Array.from({length:22},(_,n)=>({fixtureId:`synthetic-${i}-${n}`,homeTeamId:club.id,awayTeamId:opponent.id,winnerTeamId:opponent.id}));
  board=reviewBoardEmployment(board,club,losses,true);
  assert.equal(board.outOfWork,true);
  assert.deepEqual(boardJobCandidates(board,teams).filter(job=>job.fit==='Realistic').map(job=>job.clubId),[expected]);
  if(i===2) return {club,board,nextId:expected};
  board=acceptBoardJob(applyBoardJob(board,teams,expected),teams,expected,i+2,22);
  club=teams.find(t=>t.id===expected);
 }
 throw new Error('No repeat dismissal fixture');
}

test('a historical acceptance never blocks reapplying to the sole viable vacancy or hides its new offer',()=>{
 const {board,nextId}=repeatDismissal();
 const reload=state=>normaliseBoardEmployment(JSON.parse(JSON.stringify(state)));
 assert.equal(board.applications.find(row=>row.clubId===nextId).status,'Accepted');
 assert.equal(currentBoardApplication(reload(board),nextId),undefined);
 const offered=reload(applyBoardJob(reload(board),teams,nextId));
 assert.equal(currentBoardApplication(offered,nextId).status,'Offered');
 const hired=reload(acceptBoardJob(offered,teams,nextId,4,22));
 assert.equal(hired.outOfWork,undefined);
 assert.equal(hired.clubId,nextId);
 assert.deepEqual(hired.appointments.map(({clubId})=>clubId),['bristol-breakers','nottingham-outlaws','leeds-lightning','nottingham-outlaws']);
 assert.equal(currentBoardApplication(hired,nextId),undefined);
});

if(process.env.HARDWOOD_REHIRE_FIXTURE){
 const {writeFileSync}=await import('node:fs');
 const {club,board}=repeatDismissal();
 const history={...createEmptyCareerHistory(),competitionRulesId:competitions.BSBL.id,boardEmployment:board};
 history.managerRecord={...history.managerRecord,seasonsCompleted:3,regularSeasonLosses:66};
 const save=makeLocalSeasonSave([],defaultTactics,[],club.id,'Balanced',null,club,[],[],813,0,
  {currentSeason:4,careerPhase:'Regular Season',careerHistory:history},defaultRoutine);
 writeFileSync(process.env.HARDWOOD_REHIRE_FIXTURE,JSON.stringify(save));
}

function staffReturnFixture() {
 const {club,board,nextId}=repeatDismissal();
 const destination=teams.find(t=>t.id===nextId);
 const currentStaff=hireStaff(club,undefined,'staff-lucia-costa');
 const formerStaff=assignStaff(hireStaff(destination,undefined,'staff-farah-ali'),'training','staff-farah-ali');
 const history={...createEmptyCareerHistory(),competitionRulesId:competitions.BSBL.id,boardEmployment:board,
   formerClubStaff:{[destination.id]:formerStaff}};
 const routine={...defaultRoutine,department:currentStaff};
 const save=makeLocalSeasonSave([],defaultTactics,[],club.id,'Balanced',null,club,[],[],813,0,
   {currentSeason:4,careerPhase:'Regular Season',careerHistory:history},routine);
 return {club,board,destination,history,currentStaff,formerStaff,routine,save};
}

test('changing jobs preserves each club’s department and rules out duplicate staff jobs, even after portability round-trip',()=>{
 const {club,board,destination,currentStaff,formerStaff,save}=staffReturnFixture();
 const restored=decodeLocalSeasonSave(encodeLocalSeasonSave(save));
 const old=restored.careerHistory;
 assert.deepEqual(formerClubDepartment(old,destination.id),formerStaff);
 assert.equal(formerClubDepartment(old,destination.id).training,'staff-farah-ali');
 const appointment=acceptBoardJob(applyBoardJob(board,teams,destination.id),teams,destination.id,4,22);
 const next=transferClubOffice(old,club,destination,appointment,currentStaff);
 assert.equal(formerClubDepartment(next,destination.id),undefined);
 assert.deepEqual(formerClubDepartment(next,club.id),currentStaff);
 assert.ok(departmentMembers(formerStaff).some(m=>m.id==='staff-farah-ali'));
 const unavailable=formerClubHireIds(next,destination.id);
 assert.ok(unavailable.has('staff-lucia-costa'));
 assert.ok(!unavailable.has('staff-farah-ali'));
 assert.equal(hireStaff(destination,formerStaff,'staff-lucia-costa',unavailable),formerStaff);
 assert.ok(staffMarketRows(destination,formerStaff,{employedElsewhere:unavailable}).every(r=>r.candidate.id!=='staff-lucia-costa'));
});

if(process.env.HARDWOOD_STAFF_RETURN_FIXTURE){
 const {writeFileSync}=await import('node:fs');
 writeFileSync(process.env.HARDWOOD_STAFF_RETURN_FIXTURE,JSON.stringify(staffReturnFixture().save));
}

function budgetFixture() {
 const brief=startBoardEmployment(team,1,22);
 const candidate=team.roster.find(player=>player.role==='Depth' || player.role==='Rotation');
 assert.ok(candidate && team.roster.length>8);
 const overTeam={...team, roster:team.roster.map(p=>p.id===candidate.id?{...p,name:'Wage Test Reserve',
  contract:{annualWage:590_000,yearsRemaining:2,status:'Secure'}}:p)};
 const trimmed={...overTeam,roster:overTeam.roster.filter(p=>p.id!==candidate.id)};
 return {brief,overTeam,trimmed};
}

test('payroll warning has a fixed game deadline, and actual recovery earns praise',()=>{
 const {brief,overTeam,trimmed}=budgetFixture();
 const opened=reviewBoardEmployment(brief,overTeam,games(8,8));
 assert.deepEqual(opened.wageReview,{openedAt:8,deadline:11,status:'Open'});
 const loaded=normaliseBoardEmployment(JSON.parse(JSON.stringify(opened)));
 const stillOpen=reviewBoardEmployment(loaded,overTeam,games(10,10));
 assert.equal(stillOpen.wageReview.deadline,11);
 assert.equal(stillOpen.ledger.filter(e=>e.kind==='Wage warning').length,1);
 const recovered=reviewBoardEmployment(stillOpen,trimmed,games(10,10));
 assert.equal(recovered.wageReview.status,'Cleared');
 assert.equal(recovered.ledger.filter(e=>e.kind==='Wage praise').length,1);
 assert.ok(recovered.confidence>stillOpen.confidence);
 assert.equal(reviewBoardEmployment(recovered,overTeam,games(12,12)).wageReview.deadline,11);
});

test('serious, uncorrected wage breach can cost a successful GM the job, but later recovery prevents financial dismissal',()=>{
 const {brief,overTeam,trimmed}=budgetFixture();
 const warned=reviewBoardEmployment(brief,overTeam,games(6,6));
 const missed=reviewBoardEmployment(warned,overTeam,games(10,10));
 assert.equal(missed.wageReview.status,'Missed');
 assert.equal(missed.outOfWork,undefined);
 assert.equal(missed.review,'Review');
 assert.match(reviewBoardEmployment(missed,overTeam,games(22,22),true).ledger.at(-1).message,/player wages remained/);
 assert.equal(reviewBoardEmployment(missed,overTeam,games(22,22),true).outOfWork,true);
 const lateRecovery=reviewBoardEmployment(missed,trimmed,games(22,22),true);
 assert.equal(lateRecovery.outOfWork,undefined);
 assert.equal(lateRecovery.wageReview.status,'Cleared');
 assert.ok(lateRecovery.ledger.some(e=>e.kind==='Wage praise' && /earlier missed/.test(e.message)));
 assert.equal(reviewBoardEmployment(brief,overTeam,games(20,20)).wageReview.status,'Deferred');
 assert.equal(reviewBoardEmployment({...missed,protectedFirstSeason:true},overTeam,games(22,22),true).outOfWork,undefined);
});

test('a retained GM who missed the wins brief can enter the next season on a lower wage ceiling',()=>{
 const {brief,trimmed}=budgetFixture();
 const settled=reviewBoardEmployment(brief,team,games(22,10),true);
 assert.equal(settled.outOfWork,undefined);
 const newTerm=startBoardEmployment(trimmed,2,22,settled);
 assert.ok(newTerm.wageBudget < newTerm.payroll);
 assert.match(newTerm.ledger[0].message,/kept you on/);
 const warned=reviewBoardEmployment(newTerm,trimmed,[]);
 assert.deepEqual(warned.wageReview,{openedAt:0,deadline:3,status:'Open'});
});

test('wage recovery shows only the combined savings allowed by the roster floor', () => {
 const nine={...team,roster:team.roster.slice(0,9).map((p,i)=>({...p,role:'Rotation',nextSeasonContract:undefined,
  contract:{...getPlayerContract(p,team),annualWage:[70000,65000,60000][i] ?? 40000}}))};
 const ceiling=getTeamAnnualWages(nine)-106980;
 const options=getPayrollReleaseOptions(nine,ceiling);
 assert.equal(options.rosterPlaces,1);
 assert.deepEqual(options.releases.slice(0,3).map(p=>p.saving),[70000,65000,60000]);
 assert.equal(options.maxSavings,70000);
 assert.equal(options.needed,106980);
 assert.equal(options.shortfall,36980);
 const eight=releasePlayer(nine,options.releases[0].id);
 assert.equal(eight.roster.length,8);
 assert.deepEqual(getPayrollReleaseOptions(eight,ceiling),{rosterPlaces:0,releases:[],maxSavings:0,needed:36980,shortfall:36980});
 assert.equal(releasePlayer(eight,options.releases[1].id),eight);
});

function protectedPayrollTeam(){
 return {...team,roster:team.roster.slice(0,8).map(p=>({...p,age:25,contract:{annualWage:100000,yearsRemaining:1,status:'Expiring'},nextSeasonContract:{annualWage:100000,yearsRemaining:2,status:'Secure'}}))};
}

test('a previously actionable wage warning cannot be deferred by locking the roster later', () => {
 const eight=protectedPayrollTeam();
 const payroll=getTeamAnnualWages(eight);
 const brief={...startBoardEmployment(eight,1,22),wageBudget:payroll-120000};
 const late=reviewBoardEmployment(brief,eight,games(19,19));
 const tradeContext={round:20,busy:false,history:{...createEmptyCareerHistory(),competitionRulesId:competitions.BSBL.id}};
 assert.deepEqual(late.wageReview,{openedAt:19,deadline:22,status:'Open'});
 assert.equal(tradeWindowOpen({...tradeContext,round:16}),true);
 assert.equal(tradeWindowOpen(tradeContext),false);
 assert.deepEqual(getPayrollReleaseOptions(eight,brief.wageBudget),{rosterPlaces:0,releases:[],maxSavings:0,needed:120000,shortfall:120000});
 // Paying for an eligible replacement doesn't unlock protected deals or save net wages.
 const spare={...team.roster[8],role:'Rotation',nextSeasonContract:undefined,contract:{annualWage:22000,yearsRemaining:1,status:'Expiring'}};
 const nine={...eight,roster:[...eight.roster,spare]};
 assert.equal(getPayrollReleaseOptions(nine,brief.wageBudget).shortfall,120000);
 assert.equal(reviewBoardEmployment(late,eight,games(22,22),true,{tradeWindowClosed:true}).outOfWork,true);
});

test('the board defers an initially blocked warning and carries the ceiling into an actionable new season', () => {
 const eight=protectedPayrollTeam();
 const brief={...startBoardEmployment(eight,1,22),wageBudget:680000};
 const closed={tradeWindowClosed:true};
 const deferral=reviewBoardEmployment(brief,eight,games(19,19),false,closed);
 assert.deepEqual(deferral.wageReview,{openedAt:19,deadline:22,status:'Deferred'});
 assert.match(deferral.ledger.at(-1).message,/contract and key-starter rules/);
 const restored=normaliseBoardEmployment(JSON.parse(JSON.stringify(deferral)));
 assert.deepEqual(restored,deferral);
 const final=reviewBoardEmployment(restored,eight,games(22,22),true,closed);
 assert.equal(final.outOfWork,undefined);
 assert.equal(final.review,'Warning');
 assert.equal(final.wageReview.status,'Deferred');
 assert.equal(final.ledger.filter(row=>row.kind==='Wage deferral').length,1);
 const rolled={...eight,roster:eight.roster.map(({nextSeasonContract,...p})=>({...p,contract:nextSeasonContract}))};
 const next=startBoardEmployment(rolled,2,22,final);
 assert.equal(next.wageBudget,680000);
 assert.match(next.ledger[0].message,/carried forward/);
 assert.deepEqual(reviewBoardEmployment(next,rolled,[]).wageReview,{openedAt:0,deadline:3,status:'Open'});

 const poor=reviewBoardEmployment(brief,eight,games(19),false,closed);
 const fired=reviewBoardEmployment(poor,eight,games(22),true,closed);
 assert.equal(poor.wageReview.status,'Deferred');
 assert.equal(fired.outOfWork,true);
 assert.match(fired.ledger.at(-1).message,/0 wins/);

 const recovered={...eight,roster:eight.roster.map(p=>({...p,contract:{...p.contract,annualWage:80000}}))};
 const cleared=reviewBoardEmployment(restored,recovered,games(20,20),false,closed);
 assert.equal(cleared.wageReview.status,'Cleared');
 assert.match(cleared.ledger.at(-1).message,/before the deferred review/);
 assert.equal(reviewBoardEmployment(cleared,eight,games(21,21),false,closed).wageReview.status,'Open');
});

function starterProtectedTeam() {
 const eight=protectedPayrollTeam();
 const starter={...team.roster[8],age:25,role:'Starter',overall:78,nextSeasonContract:undefined,
  contract:{annualWage:100000,yearsRemaining:2,status:'Secure'}};
 return {...eight,roster:[...eight.roster,starter]};
}

test('the same key-starter rule blocks the individual release and defers a first closed-window warning', () => {
 const nine=starterProtectedTeam();
 const starter=nine.roster.at(-1);
 assert.equal(canReleasePlayer(nine,starter.id).reason,'Board blocks releasing key starter');
 const brief={...startBoardEmployment(nine,1,22),wageBudget:780000};
 const closed={tradeWindowClosed:true};
 const deferred=reviewBoardEmployment(brief,nine,games(19,19),false,closed);
 assert.equal(deferred.wageReview.status,'Deferred');
 assert.match(deferred.ledger.at(-1).message,/key-starter rules/);
 assert.equal(reviewBoardEmployment(deferred,nine,games(22,22),true,closed).outOfWork,undefined);
});

test('legal late academy promotions can cross the board ceiling and carry the first warning forward', () => {
 const nine={...team,roster:team.roster.slice(0,9).map(p=>({...p,contract:{annualWage:30000,yearsRemaining:2,status:'Secure'}}))};
 const brief=startBoardEmployment(nine,1,22);
 assert.equal(brief.wageBudget,286200);
 const academy=academyFor(undefined,nine,1,813);
 const eligible=academy.prospects.filter(({player})=>player.age>=18);
 assert.ok(eligible.length>=2);
 const first=promoteAcademyProspect(academy,nine,eligible[0].player.id,1,270000);
 assert.ok(first);
 const lateBefore=reviewBoardEmployment(brief,first.team,games(20,20));
 assert.equal(lateBefore.wageReview,undefined);
 const second=promoteAcademyProspect(first.academy,first.team,eligible[1].player.id,1,270000);
 assert.ok(second);
 const late=reviewBoardEmployment(lateBefore,second.team,games(20,20),false,{tradeWindowClosed:true});
 assert.deepEqual(late.wageReview,{openedAt:20,deadline:22,status:'Deferred',shortWindow:true});
 assert.match(late.ledger.at(-1).message,/fewer than three/);
 assert.deepEqual(normaliseBoardEmployment(JSON.parse(JSON.stringify(late))),late);
 assert.equal(normaliseBoardEmployment({...late,wageReview:{...late.wageReview,status:'Missed'}}),undefined);
 const cleared=reviewBoardEmployment(late,nine,games(21,21));
 assert.equal(cleared.wageReview.status,'Cleared');
 const final=reviewBoardEmployment(cleared,second.team,games(22,22),true,{tradeWindowClosed:true});
 assert.equal(final.outOfWork,undefined);
 assert.equal(final.wageReview.status,'Deferred');
 assert.equal(startBoardEmployment(second.team,2,22,final).wageBudget,brief.wageBudget);
});

test('a closed trade window is insufficient if an existing paid player lacks contract protection', () => {
 const eight=protectedPayrollTeam();
 const teamWithOption={...eight,roster:eight.roster.map((p,i)=>i===0?{...p,role:'Rotation',nextSeasonContract:undefined}:p)};
 const brief={...startBoardEmployment(teamWithOption,1,22),wageBudget:680000};
 const late=reviewBoardEmployment(brief,teamWithOption,games(19,19),false,{tradeWindowClosed:true});
 assert.equal(late.wageReview.status,'Open');
 assert.equal(reviewBoardEmployment(late,eight,games(22,22),true,{tradeWindowClosed:true}).outOfWork,true);
});

if(process.env.HARDWOOD_DEFERRED_FIXTURE){
 const {writeFileSync}=await import('node:fs');
 const protectedTeam=starterProtectedTeam();
 const brief={...startBoardEmployment(protectedTeam,1,22),wageBudget:780000};
 const history={...createEmptyCareerHistory(),competitionRulesId:competitions.BSBL.id,boardEmployment:brief};
 const fixtures=fixturesForLeague('BSBL',1).filter(f=>f.round<=19);
 const results=fixtures.map(f=>{
  const winnerTeamId=f.awayTeamId===protectedTeam.id?f.awayTeamId:f.homeTeamId;
  return {fixtureId:f.id, homeTeamId:f.homeTeamId, awayTeamId:f.awayTeamId, winnerTeamId,
    homeScore:winnerTeamId===f.homeTeamId?86:75, awayScore:winnerTeamId===f.awayTeamId?86:75,
    topPerformers:[], matchupLabel:'Test data'};
 });
 const save=makeLocalSeasonSave(results,defaultTactics,[],protectedTeam.id,'Balanced',null,protectedTeam,[],[],813,0,
  {currentSeason:1,careerPhase:'Regular Season',careerHistory:history},defaultRoutine);
 writeFileSync(process.env.HARDWOOD_DEFERRED_FIXTURE,JSON.stringify(save));
}

if(process.env.HARDWOOD_WAGE_FIXTURE){
 const {writeFileSync}=await import('node:fs');
 const namedId=team.roster.find(p=>p.role==='Rotation').id;
 const current={...team,roster:team.roster.map(p=>p.id===namedId?{...p,name:'Wage Test Reserve'}:p)};
 const previous=reviewBoardEmployment(startBoardEmployment(current,1,22),current,games(22,10),true);
 const brief=startBoardEmployment(current,2,22,previous);
 const history={...createEmptyCareerHistory(),competitionRulesId:competitions.BSBL.id,boardEmployment:brief};
 const save=makeLocalSeasonSave([],defaultTactics,[],current.id,'Balanced',null,current,[],[],813,0,
  {currentSeason:2,careerPhase:'Regular Season',careerHistory:history},defaultRoutine);
 writeFileSync(process.env.HARDWOOD_WAGE_FIXTURE,JSON.stringify(save));
}

test('a legacy nine-win brief remains frozen, early achievement is acknowledged and reviews continue through remaining games',async()=>{
 const {boardObjectiveEmails}=await mod('game/boardEmployment');
 const {objectivePlanFor}=await mod('game/boardEmployment');
 const fresh=startBoardEmployment(base,1,22);
 assert.equal(fresh.targetWins,11);
 const legacy={...fresh,targetWins:9};
 delete legacy.objectivePlan;
 const early=reviewBoardEmployment(legacy,base,games(9,9));
 assert.equal(early.targetWins,9);
 const plan=objectivePlanFor(early);
 assert.equal(plan.stretchWins,12);
 assert.equal(plan.targetAcknowledged,true);
 assert.ok(early.ledger.some(row=>row.kind==='Milestone'&&row.message.includes('original 9-win brief')));
 const restored=normaliseBoardEmployment(JSON.parse(JSON.stringify(early)));
 assert.deepEqual(restored,early);
 const repeat=reviewBoardEmployment(restored,base,games(9,9));
 assert.deepEqual(repeat,early);
 const later=reviewBoardEmployment(repeat,base,games(17,12));
 assert.equal(later.targetWins,9);
 assert.equal(later.objectivePlan.reviewedQuarter,3);
 assert.ok(later.ledger.some(row=>row.kind==='Checkpoint'&&row.game===17));
 assert.equal(later.objectivePlan.stretchAcknowledged,true);
 const emails=boardObjectiveEmails(later,base.name);
 assert.equal(new Set(emails.map(e=>e.id)).size,emails.length);
 assert.deepEqual(boardObjectiveEmails(normaliseBoardEmployment(JSON.parse(JSON.stringify(later))),base.name),emails);
 const final=reviewBoardEmployment(later,base,games(22,12),true);
 assert.equal(final.review,'Praised');
 assert.equal(final.targetWins,9);
 assert.match(final.ledger.at(-1).message,/Season review/);
 assert.deepEqual(normaliseBoardEmployment(JSON.parse(JSON.stringify(final))),final);
});
test('new ambitious briefs remain credible, a lost stretch alone does not sack the manager, and strong seasons earn a tougher subsequent target',()=>{
 const brief=startBoardEmployment(base,1,22);
 const target=brief.targetWins,stretch=brief.objectivePlan.stretchWins;
 assert.ok(stretch>target);
 const onTarget=reviewBoardEmployment(brief,base,games(22,target),true);
 assert.equal(onTarget.review,'Praised');assert.equal(onTarget.outOfWork,undefined);
 const successful=reviewBoardEmployment(brief,base,games(22,20),true);
 const next=startBoardEmployment(base,2,22,successful);
 assert.ok(next.targetWins>target);assert.equal(next.objectivePlan.reviewedQuarter,0);
 const poor=reviewBoardEmployment(brief,base,games(22,0),true);
 assert.equal(poor.outOfWork,true);
 assert.ok(poor.ledger.some(r=>r.kind==='Warning'));
 assert.ok(poor.ledger.some(r=>r.kind==='Checkpoint'));
 assert.ok(poor.ledger.some(r=>r.kind==='Dismissal'));
 assert.deepEqual(normaliseBoardEmployment(JSON.parse(JSON.stringify(poor))),poor);
});

if(process.env.HARDWOOD_BOARD_OBJECTIVE_FIXTURE){
 const {writeFileSync}=await import('node:fs');
 const input=completeCareer();
 const managed={...base};
 const legacy={...startBoardEmployment(managed,1,22),targetWins:9};
 delete legacy.objectivePlan;
 legacy.ledger=[{game:0,kind:'Brief',message:'9 wins from 22 games; annual player wage ceiling.'}];
 let wins=0;
 const played=[];
 for(const fixture of fixturesForLeague('BSBL',1)){
  const ours=[fixture.homeTeamId,fixture.awayTeamId].includes(managed.id);
  const winner=ours?managed.id:fixture.homeTeamId;
  played.push({fixtureId:fixture.id,homeTeamId:fixture.homeTeamId,awayTeamId:fixture.awayTeamId,
   winnerTeamId:winner,homeScore:winner===fixture.homeTeamId?87:78,awayScore:winner===fixture.awayTeamId?87:78,
   topPerformers:[],matchupLabel:'Synthetic review fixture'});
  if(ours&&++wins===9)break;
 }
 const history={...input.history,boardEmployment:legacy};
 const save=makeLocalSeasonSave(played,defaultTactics,[],managed.id,'Balanced',null,managed,[],[],813,0,
   {currentSeason:1,careerPhase:'Regular Season',careerHistory:history},defaultRoutine);
 writeFileSync(process.env.HARDWOOD_BOARD_OBJECTIVE_FIXTURE,JSON.stringify(save));
}
