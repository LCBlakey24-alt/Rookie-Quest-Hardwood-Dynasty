import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(() => vite.close());
const { applyTrainingMonth, buildTeamTrainingMonth, offseasonTrainingBlock, setTrainingDay, trainingForDay } =
  await vite.ssrLoadModule('/src/game/teamTrainingPlan.ts');
const { gameDateMonth } = await vite.ssrLoadModule('/src/game/monthCalendar.ts');
const day = (y,m,d) => Date.UTC(y,m-1,d)/86400000;
const monday = day(2026,10,5);
const nextMonday = day(2026,11,2);
const match = monday+2;
test('month presets only replace editable dates and recurrence respects explicit day-off overrides', () => {
  const month = gameDateMonth(monday);
  const legacy = setTrainingDay(undefined, monday-1, {evening:{session:'strength',intensity:'Hard'}});
  const allowed = d => d >= monday && d !== match;
  const current = applyTrainingMonth(legacy,'offence',month,allowed,true);
  assert.equal(current.days[monday-1].evening.session,'strength');
  assert.equal(current.days[match], undefined);
  const grid = buildTeamTrainingMonth(month,monday,monday-6,nextMonday+8,allowed,new Map([[match,'vs Rival']]),current);
  assert.deepEqual(grid.days.find(c=>c.day===match).plan,{});
  assert.equal(grid.days.find(c=>c.day===match).locked,true);
  const opening = buildTeamTrainingMonth(month,monday,monday,nextMonday+8,allowed,new Map(),current);
  assert.equal(opening.days.find(c=>c.inMonth&&c.day===monday-4).outside,true);
  assert.equal(opening.days.find(c=>c.day===monday).outside,undefined);
  assert.deepEqual(trainingForDay(current,nextMonday),{morning:{session:'spotShooting',intensity:'Normal'}});
  const changed = setTrainingDay(current,nextMonday,{});
  assert.deepEqual(trainingForDay(JSON.parse(JSON.stringify(changed)),nextMonday),{});
  assert.deepEqual(trainingForDay({...changed, enabled:false},monday),{});
});

test('offseason blocks do not overwrite regular or preseason days', () => {
  const a = day(2027,5,1), b=day(2027,9,21);
  const window = offseasonTrainingBlock(a,b);
  assert.ok(window.start > a && window.end < b-6);
  assert.equal(window.end-window.start+1,28);
  assert.equal(offseasonTrainingBlock(a,a+8),undefined);
});

test('malformed imported sessions do not become calendar treatments', () => {
  const imported = {enabled:true,days:{[monday]:{morning:{session:'garbage',intensity:'Normal'},evening:{session:'strength',intensity:'novalue'}}}};
  assert.deepEqual(trainingForDay(imported,monday),{});
});
