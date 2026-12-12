import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=path=>vite.ssrLoadModule('/src/'+path+'.ts');
const { boardRelationshipEffect, bookDirectorMeeting, directorFor, directorOffice, directorMeetingEvidence,
  resolveDirectorMeeting, meetingTrainingRoutine }=await load('game/boardDirectors');
const { defaultRoutine }=await load('game/managerRoutine');
const { runDatedPrepStep }=await load('game/teamTrainingTimeline');
const { buildClubCalendar }=await load('game/clubCalendar');
const { startBoardEmployment }=await load('game/boardEmployment');
const { createEmptyCareerHistory }=await load('types/careerSave');
const { teams }=await load('data/teams');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave }=await load('game/localSave');
const { defaultTactics }=await load('game/tactics');

const team=teams.find(t=>t.id==='bristol-breakers');
const slot={season:1,fixtureId:'bsbl-01',day:1,date:20825};
const good={Payroll:true,Academy:true,Results:true};
const book=()=>bookDirectorMeeting(undefined,'finance',slot,0);

test('directors have stable names, independent priorities and evidence drawn from the actual team and board',()=>{
  const finance=directorFor(team.id,'finance'),development=directorFor(team.id,'development');
  assert.deepEqual(finance,directorFor(team.id,'finance'));
  assert.notEqual(finance.name,development.name);
  assert.notEqual(finance.personality,development.personality);
  assert.equal(finance.priority,'Payroll');
  const board=startBoardEmployment(team,1,22);
  assert.deepEqual(directorMeetingEvidence(team,board,0),{Payroll:true,Academy:false,Results:false});
  assert.deepEqual(directorMeetingEvidence(team,{...board,wageBudget:0,played:4,wins:4},1),{Payroll:false,Academy:true,Results:true});
});

test('attending is stronger than delegation only with evidence, and can hand the practice to staff',()=>{
  const meeting=book();
  const attended=resolveDirectorMeeting(meeting,slot,'Attend',good,'Payroll');
  const wrong=resolveDirectorMeeting(meeting,slot,'Attend',good,'Academy');
  const noEvidence=resolveDirectorMeeting(meeting,slot,'Attend',{...good,Payroll:false},'Payroll');
  const delegated=resolveDirectorMeeting(meeting,slot,'Delegate',good);
  assert.deepEqual([attended.trust.finance,wrong.trust.finance,noEvidence.trust.finance,delegated.trust.finance],[58,53,48,52]);
  assert.equal(attended.trust.development,50);
  assert.equal(boardRelationshipEffect(attended),3);
  assert.equal(resolveDirectorMeeting(attended,slot,'Attend',good,'Payroll'),undefined);
  assert.equal(bookDirectorMeeting(attended,'finance',{...slot,fixtureId:'later'},0),undefined);
  assert.ok(bookDirectorMeeting(attended,'finance',{...slot,season:2},0));
  const plan={...defaultRoutine,day:1,planned:{tuesday:'Offense',thursday:'Defense'}};
  const manager=runDatedPrepStep({team,routine:plan,manualFocus:'Offense'});
  const assistant=runDatedPrepStep({team,routine:meetingTrainingRoutine(plan),manualFocus:'Offense'});
  assert.equal(manager.routine.completed[0].focus,'Offense');
  assert.equal(assistant.routine.completed[0].owner,'staff');
  assert.notEqual(assistant.routine.completed[0].focus,'Offense');
  assert.equal(assistant.routine.planned.thursday,'Defense');
});

test('only passing the booked day or its fixture is a no-show; timely cancellation lets you rebook',()=>{
  const meeting=book();
  assert.equal(bookDirectorMeeting(meeting,'development',slot,0),undefined);
  assert.equal(resolveDirectorMeeting(meeting,{...slot,day:0},'Advance'),undefined);
  assert.equal(resolveDirectorMeeting(meeting,{...slot,fixtureId:'other'},'Advance'),undefined);
  assert.equal(resolveDirectorMeeting(meeting,{...slot,season:2},'Advance'),undefined);
  const missed=resolveDirectorMeeting(meeting,slot,'Advance');
  assert.deepEqual(resolveDirectorMeeting(meeting,{...slot,day:6},'Advance'),missed);
  assert.equal(missed.trust.finance,45);
  assert.equal(missed.recent[0].status,'Missed');
  assert.equal(resolveDirectorMeeting(missed,{...slot,day:6},'Advance'),undefined);
  const cancellation=resolveDirectorMeeting(meeting,{...slot,day:0},'Cancel');
  assert.equal(cancellation.trust.finance,50);
  assert.equal(resolveDirectorMeeting(meeting,slot,'Cancel').trust.finance,49);
  assert.equal(bookDirectorMeeting(cancellation,'finance',slot,0),undefined);
  assert.ok(bookDirectorMeeting(cancellation,'finance',{...slot,date:slot.date+2,day:3},0));
});

test('calendar and portable save keep the booking and independently preserve other clubs',()=>{
  const office=book();
  const calendar=buildClubCalendar({season:1,league:'BSBL',phase:'Regular Season',routine:defaultRoutine,trainingFocus:'Balanced',
    team,clubs:teams,fixture:{round:1,id:slot.fixtureId,homeTeamId:team.id,awayTeamId:teams[1].id},
    meeting:{...slot,name:'Finance director'}});
  assert.equal(calendar.days.filter(d=>d.meeting).length,1);
  assert.equal(calendar.days[1].meeting,'Finance director');
  assert.equal(calendar.days[1].kind,'practice');
  const other=teams.find(t=>t.id!==team.id);
  const history={...createEmptyCareerHistory(),boardDirectors:{[team.id]:office,[other.id]:directorOffice()}};
  const save=makeLocalSeasonSave([],defaultTactics,[],team.id,'Balanced',null,team,[],[],11,0,
    {currentSeason:1,careerPhase:'Regular Season',careerHistory:history},defaultRoutine);
  const loaded=decodeLocalSeasonSave(encodeLocalSeasonSave(save)).careerHistory.boardDirectors;
  assert.deepEqual(loaded,history.boardDirectors);
  assert.equal(boardRelationshipEffect(loaded[other.id]),0);
  assert.equal(directorOffice({trust:{finance:101,development:-1},pending:{...slot,role:'bad'},recent:[null]}).pending,undefined);
});
