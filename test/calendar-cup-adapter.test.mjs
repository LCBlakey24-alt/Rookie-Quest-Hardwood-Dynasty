import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const v=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>v.close());
const mod=file=>v.ssrLoadModule('/src/'+file+'.ts');
const {argentineCalendarRows}=await mod('game/argentineCupCalendar');
const {argentineCupDays,freezeArgentineCup,settleArgentineCupGame}=await mod('game/argentineCup');
const {competitions,fixturesForLeague}=await mod('data/competitions');
const {fixtureCalendarPurposes,calendarPurposeKinds}=await mod('game/calendarEventPurpose');
const {buildClubCalendar}=await mod('game/clubCalendar');
const {defaultRoutine}=await mod('game/managerRoutine');
const {scheduledRoundDay}=await mod('game/fixtureCalendar');
const {buildCupPlan,cupSchedule}=await mod('game/nablMidseasonCup');
const {remainingFixtures}=await mod('game/seasonProgress');
const {calculateStandings}=await mod('game/calculateStandings');
const score=(f)=>({fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,homeScore:105,awayScore:102,winnerTeamId:f.homeTeamId,
  firstHalf:{homeScore:50,awayScore:50},secondHalf:{homeScore:55,awayScore:52},topPerformers:[],summary:'Synthetic',matchupLabel:'Synthetic'});
test('Argentina shows no phantom game before qualification; real dates and compact scores remain separate',()=>{
 const {teams,id}=competitions.APL, fixtures=fixturesForLeague('APL',1),regular=fixtures.filter(f=>f.round<=17).map(score);
 assert.deepEqual(argentineCalendarRows(undefined),[]);
 let cup=freezeArgentineCup(1,73,teams,fixtures,regular);
 const semiRows=argentineCalendarRows(cup);
 assert.equal(semiRows.length,2);assert.ok(semiRows.every(r=>r.fixture.day===argentineCupDays(1).semifinal&&r.purposes.map(x=>x.kind).join()==='cup'));
 const onlyClub=semiRows[0].fixture.homeTeamId;assert.equal(argentineCalendarRows(cup,onlyClub).length,1);
 const notQualified=teams.find(c=>!cup.qualifiers.includes(c.id)).id;assert.deepEqual(argentineCalendarRows(cup,notQualified),[]);
 const f=semiRows[0].fixture;
 const input={season:1,league:'APL',phase:'Regular Season',routine:{...defaultRoutine,day:6},trainingFocus:'Balanced',team:teams.find(t=>t.id===onlyClub),clubs:teams,
   fixture:f,dateFor:id=>id===f.id?f.day:undefined,cup:true,mode:'fixture'};
 assert.equal(buildClubCalendar(input).matchDate,f.day);
 assert.deepEqual(buildClubCalendar(input).days[0].purposes,semiRows[0].purposes);
 assert.equal(buildClubCalendar({...input,dateFor:()=>undefined}).matchDate,undefined);
 assert.notEqual(f.day,scheduledRoundDay('APL',1,f.round)); // cup-local round is never a league date
 const table=calculateStandings(teams,regular),resultCount=regular.length;
 for(const row of semiRows)cup=settleArgentineCupGame(cup,{...score(row.fixture),neutralVenue:true,competitionRulesId:id},row.fixture.day);
 const rows=argentineCalendarRows(cup);assert.equal(rows.length,3);
 assert.ok(rows.slice(0,2).every(r=>r.detail.includes('105–102 Final')));
 assert.equal(rows[2].fixture.day,argentineCupDays(1).final);
 assert.ok(rows[2].detail.includes('Scheduled'));assert.equal(regular.length,resultCount);
 assert.deepEqual(calculateStandings(teams,regular),table);
});
test('NABL actual group/QF/semi fixture is one league result plus one projected cup tag, never two games',()=>{
 const plan=buildCupPlan(1);
 assert.equal(new Set(plan.fixed.map(f=>f.id)).size,1200);
 assert.equal(plan.groupFixtures.length,60);
 for(const group of plan.groupFixtures){
   assert.deepEqual(calendarPurposeKinds(fixtureCalendarPurposes(group)),['league','cup']);
   assert.equal(plan.fixed.filter(f=>f.id===group.id).length,1);
 }
 const groups=plan.groupFixtures.map(score),q=cupSchedule(plan,groups);
 const quarter=q.regular.filter(f=>f.cupStage==='quarterfinal');
 assert.equal(quarter.length,4);
 assert.ok(q.regular.filter(f=>f.id.includes('-league-')).every(f=>calendarPurposeKinds(fixtureCalendarPurposes(f,'league')).join()==='league'));
 const quarters=quarter.map(score),s=cupSchedule(plan,[...groups,...quarters]);
 const semis=s.regular.filter(f=>f.cupStage==='semifinal');
 assert.equal(semis.length,2);
 assert.ok([...quarter,...semis].every(f=>calendarPurposeKinds(fixtureCalendarPurposes(f)).join()==='league,cup'));
 const league=[...groups,...quarters,...semis.map(score)],final=cupSchedule(plan,league);
 assert.deepEqual(calendarPurposeKinds(fixtureCalendarPurposes(final.championship)),['cup']);
 assert.equal(final.championship.countsForLeague,false);
 assert.ok(!final.regular.some(f=>f.id===final.championship.id));
 assert.equal(new Set(final.regular.map(f=>f.id)).size,1230);
 assert.equal(remainingFixtures(final.regular,league).length,1230-league.length);
 const teams=competitions.NABL.teams,standings=calculateStandings(teams,league);
 assert.equal(standings.reduce((n,row)=>n+row.played,0),2*league.length);
 assert.throws(()=>cupSchedule(plan,[...league,score(final.championship)]),/outside league results/);
});
