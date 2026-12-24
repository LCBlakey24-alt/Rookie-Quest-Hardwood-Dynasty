import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=path=>vite.ssrLoadModule('/src/'+path+'.ts');
const { boardRelationshipEffect, bookDirectorMeeting, directorFor, directorOffice, directorMeetingEvidence, directorSlots,
  resolveDirectorMeeting, meetingTrainingRoutine }=await load('game/boardDirectors');
const { defaultRoutine }=await load('game/managerRoutine');
const { runDatedPrepStep, trainingPrepDays }=await load('game/teamTrainingTimeline');
const { competitions, leagueKeys, fixturesForLeague }=await load('data/competitions');
const { scheduledRoundDay, fixtureDate }=await load('game/fixtureCalendar');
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

test('a meeting slot is dated by the club calendar in every league and never lands on or behind a game',()=>{
  const scope={season:1,fixtureId:'next'};
  // Britain plays weekly: the two slots stay the Tuesday and Thursday before a Sunday game.
  const sunday=scheduledRoundDay('BSBL',1,2);
  assert.equal(fixtureDate(sunday,true).slice(0,3),'Sun');
  assert.deepEqual(directorSlots(scope,sunday,trainingPrepDays(sunday,sunday-7),true),
    [{...scope,day:1,date:sunday-5},{...scope,day:3,date:sunday-3}]);
  assert.deepEqual(directorSlots(scope,sunday,trainingPrepDays(sunday,sunday-7),true).map(s=>fixtureDate(s.date,true).slice(0,3)),['Tue','Thu']);
  // Two clear days after a Thursday game: each slot takes one of them, in order.
  assert.deepEqual(directorSlots(scope,20830,[20828,20829],false).map(s=>[s.day,s.date]),[[1,20828],[3,20829]]);
  // One clear day is shared, a back-to-back has none, and a missing fixture date offers nothing.
  assert.deepEqual(directorSlots(scope,20830,[20829],false).map(s=>s.date),[20829,20829]);
  assert.deepEqual(directorSlots(scope,20830,[],false),[]);
  assert.deepEqual(directorSlots(scope,20830,undefined,false),[]);
  assert.deepEqual(directorSlots(scope,undefined,[20829],false),[]);
  assert.deepEqual(directorSlots(scope,undefined,undefined,true),[]);
  // A date on or after the game, or a malformed one, is never offered.
  assert.deepEqual(directorSlots(scope,20830,[20830,20831,-4,1.5],false),[]);

  let offered=0, none=0;
  for (const league of leagueKeys) {
    const weekly=league==='BSBL', all=fixturesForLeague(league,1);
    for (const club of competitions[league].teams) {
      const games=all.filter(f=>f.homeTeamId===club.id||f.awayTeamId===club.id)
        .map(f=>({id:f.id,day:scheduledRoundDay(league,1,f.round)})).sort((a,b)=>a.day-b.day);
      const gameDays=new Set(games.map(g=>g.day));
      games.forEach((game,index)=>{
        const prior=games[index-1]?.day, clear=trainingPrepDays(game.day,prior);
        const slots=directorSlots({season:1,fixtureId:game.id},game.day,clear,weekly);
        if (!slots.length) { none++; assert.equal(clear.length,0,`${league} ${club.id} ${game.id}: clear days but no slot`); return; }
        offered+=slots.length;
        assert.deepEqual(slots.map(s=>s.day),[1,3],`${league} ${club.id} ${game.id}`);
        assert.ok(slots[0].date<=slots[1].date);
        for (const item of slots) {
          assert.ok(item.date<game.day && (prior===undefined||item.date>prior) && !gameDays.has(item.date),
            `${league} ${club.id} ${game.id}: slot ${item.day} dated ${item.date}, game ${game.day}, previous ${prior}`);
          // The same date the game clock shows when that prep slot is the current one.
          if (!weekly) assert.equal(item.date,clear[Math.floor(clear.length*item.day/6)]);
          assert.ok(bookDirectorMeeting(undefined,'finance',item,0),`${league} ${club.id} ${game.id}: slot cannot be booked`);
        }
      });
    }
  }
  assert.ok(offered>10000 && none>0,`${offered} slots offered, ${none} fixtures without one`);
});
