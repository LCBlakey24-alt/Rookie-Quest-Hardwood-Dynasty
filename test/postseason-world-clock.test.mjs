import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const server=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>server.close());
const mod=name=>server.ssrLoadModule('/src/'+name+'.ts');
const {completedPostseasonDay,postseasonWorldDay,postseasonCondition}=await mod('game/postseasonCondition');
const {scheduledRoundDay}=await mod('game/fixtureCalendar');
const {venueAt}=await mod('game/arenaDevelopment');
const {openingArena}=await mod('game/arenaOperations');
const {offseasonTrainingBlock}=await mod('game/teamTrainingPlan');
const {competitions}=await mod('data/competitions');

const finalRegular=scheduledRoundDay('BSBL',1,22);
const game=(id,round)=>postseasonCondition(1,'BSBL',1,22,{id,round});
const qf=game('qf-1',1),semi=game('sf-1',2),final=game('final',3);
const record=postseasonCondition=>({postseasonCondition});
const clock=(overrides={})=>postseasonWorldDay({version:1,lastRegularDay:finalRegular,games:[],next:qf,slot:0,matchSlot:6,...overrides});

test('the arena/scouting clock advances through the recorded playoff slots, including a paused match and out-of-order CPU outcomes',()=>{
 assert.equal(clock(),finalRegular);
 assert.equal(clock({slot:3}),finalRegular+3);
 assert.equal(clock({slot:6}),qf.day);
 assert.equal(clock({playing:qf}),qf.day);
 assert.equal(clock({games:[record(qf)],next:semi}),qf.day);
 assert.equal(clock({games:[record(semi),record(qf)],next:qf}),semi.day);
 assert.equal(clock({games:[record(final),record(qf),record(semi)],next:undefined}),final.day);
 assert.equal(clock({version:undefined,games:[record(qf)]}),undefined,'legacy saves retain undated behavior');
 assert.equal(completedPostseasonDay(undefined,finalRegular,[record(qf)]),finalRegular);
 assert.equal(clock({games:[record({version:1,day:-10}),record({version:2,day:final.day})]}),finalRegular);
});

test('venue opening during first playoff appears on that fixture, not at the frozen end-of-league date',()=>{
 const team=competitions.BSBL.teams[0];
 const paid={...openingArena(),balance:1000,site:{grade:0,extraSeats:0,project:{stage:'building',target:1,delivery:'standard',deadline:qf.day,decision:'approval'}}};
 // This is the exact old App fallback on a playoff fixture: no regular day, so arenaDay = lastRegularDay.
 const old=venueAt(paid,team,'BSBL',finalRegular);
 assert.equal(old.site.grade,0);
 assert.equal(old.site.project.stage,'building');
 const current=venueAt(paid,team,'BSBL',clock({playing:qf}));
 assert.equal(current.site.grade,1);
 assert.equal(current.site.opened,qf.day);
 assert.equal(current.balance,paid.balance,'construction was already paid; no duplicate charge');
 assert.deepEqual(venueAt(current,team,'BSBL',semi.day),current);
});

test('the long-series offseason cannot overlap a played playoff game, even if a late final extends beyond the old camp',()=>{
 const last=scheduledRoundDay('NABL',1,82),nextOpening=scheduledRoundDay('NABL',2,1);
 const finalGame=postseasonCondition(1,'NABL',1,82,{id:'nabl-post-final-7',round:6});
 assert.ok(finalGame.day > last+35);
 const old=offseasonTrainingBlock(last,nextOpening);
 assert.ok(old.start <= finalGame.day,'previous camp started before championship');
 const correctedEnd=completedPostseasonDay(1,last,[record(finalGame)]);
 const corrected=offseasonTrainingBlock(correctedEnd,nextOpening);
 assert.ok(!corrected||corrected.start>finalGame.day);
 if(corrected)assert.ok(corrected.end<nextOpening);
});

test('club header and prep labels use the dated clock without inventing future bracket dates',async()=>{
 const {buildClubCalendar}=await mod('game/clubCalendar');
 const {defaultRoutine}=await mod('game/managerRoutine');
 const team=competitions.BSBL.teams[0],opponent=competitions.BSBL.teams[1];
 const fixture={id:'qf-1',round:1,homeTeamId:team.id,awayTeamId:opponent.id};
 const c=buildClubCalendar({season:1,league:'BSBL',phase:'Playoffs',routine:defaultRoutine,trainingFocus:'Balanced',team,clubs:[team,opponent],fixture,postseason:{today:finalRegular,fixtureDay:qf.day}});
 assert.match(c.position,/Playoffs · Prep slot 1/);
 assert.equal(c.matchDate,qf.day);
 assert.equal(c.days[0].date,finalRegular);
 assert.equal(c.days.at(-1).date,qf.day);
 assert.ok(c.days.slice(1,-1).every(d=>d.date===undefined));
 const old=buildClubCalendar({season:1,league:'BSBL',phase:'Playoffs',routine:defaultRoutine,trainingFocus:'Balanced',team,clubs:[team,opponent],fixture});
 assert.equal(old.matchDate,undefined);
});
