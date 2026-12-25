import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const server=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>server.close());
const {fixtureCalendarPurposes,calendarPurposeKinds}=await server.ssrLoadModule('/src/game/calendarEventPurpose.ts');
const {buildClubCalendar}=await server.ssrLoadModule('/src/game/clubCalendar.ts');
const {defaultRoutine}=await server.ssrLoadModule('/src/game/managerRoutine.ts');
const {competitions,fixturesForLeague}=await server.ssrLoadModule('/src/data/competitions.ts');
const {scheduledRoundDay}=await server.ssrLoadModule('/src/game/fixtureCalendar.ts');
test('existing league fixtures retain date, identity and league-only label',()=>{
  for(const league of ['BSBL','NABL','IBL']){
    const fixtures=fixturesForLeague(league,1),before=JSON.stringify(fixtures);
    for(const fixture of fixtures)assert.deepEqual(fixtureCalendarPurposes(fixture,'league'),[{kind:'league',label:'Regular league'}]);
    assert.equal(JSON.stringify(fixtures),before);assert.ok(scheduledRoundDay(league,1,fixtures[0].round));
  }
});
test('one explicit fixture can count for league and cup, never inferred by country or ID',()=>{
  const fixture={id:'fixture',round:1,calendarPurpose:{version:1,purposes:[{kind:'league'},{kind:'cup',label:'Cup group'},{kind:'cup',label:'Cup group'}]}};
  assert.deepEqual(fixtureCalendarPurposes(fixture,'league'),[{kind:'league',label:'Regular league'},{kind:'cup',label:'Cup group'}]);
  assert.deepEqual(calendarPurposeKinds(fixtureCalendarPurposes(fixture,'league')),['league','cup']);
  assert.deepEqual(fixtureCalendarPurposes({id:'cup-looking-id'},'league'),[{kind:'league',label:'Regular league'}]);
  assert.deepEqual(fixtureCalendarPurposes({calendarPurpose:{version:1,purposes:[{kind:'cup',label:'Actual knockout'}]}},'league'),[{kind:'cup',label:'Actual knockout'}]);
});
test('unknown metadata versions or malformed data do not manufacture a competition',()=>{
  for(const calendarPurpose of [null,{version:2,purposes:[{kind:'cup'}]},{version:1,purposes:[]},
    {version:1,purposes:[{kind:'tournament'}]},{version:1,purposes:[{kind:'cup',label:' '}]},{version:1,purposes:[null]}]){
    assert.deepEqual(fixtureCalendarPurposes({calendarPurpose},'league'),[{kind:'unknown',label:'Purpose unconfirmed'}]);
  }
  assert.deepEqual(fixtureCalendarPurposes({}),[{kind:'unknown',label:'Purpose unconfirmed'}]);
  assert.deepEqual(fixtureCalendarPurposes({},'playoff'),[{kind:'playoff',label:'Playoffs'}]);
});
test('calendar shows explicit combined fixture badges without moving its date or prep',()=>{
  const clubs=competitions.BSBL.teams,fixture={id:'fixture',round:3,homeTeamId:clubs[0].id,awayTeamId:clubs[1].id};
  const input={season:1,league:'BSBL',phase:'Regular Season',routine:defaultRoutine,trainingFocus:'Balanced',team:clubs[0],clubs,fixture};
  const old=buildClubCalendar(input), annotated=buildClubCalendar({...input,fixture:{...fixture,calendarPurpose:{version:1,purposes:[{kind:'league'},{kind:'cup',label:'Group Cup'}]}}});
  assert.equal(old.matchDate,annotated.matchDate);assert.equal(old.days[6].label,annotated.days[6].label);
  assert.deepEqual(annotated.days[6].purposes,[{kind:'league',label:'Regular league'},{kind:'cup',label:'Group Cup'}]);
  assert.deepEqual(annotated.days[1].purposes,[]);
  const playoff=buildClubCalendar({...input,phase:'Playoffs',postseason:{today:20900,fixtureDay:20906}});
  assert.deepEqual(playoff.days[6].purposes,[{kind:'playoff',label:'Playoffs'}]);assert.equal(playoff.days[6].date,20906);
});
