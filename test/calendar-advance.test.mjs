import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const server = await createServer({ configFile:false, appType:'custom', optimizeDeps:{ noDiscovery:true, include:[] }, server:{ middlewareMode:true, watch:null, ws:false } });
after(() => server.close());
const { parseCareerDate, nextCareerMonth, planCalendarAdvance, calendarPrepDate } = await server.ssrLoadModule('/src/game/calendarAdvance.ts');
const day = parseCareerDate;

test('strict career dates, leap years and safe calendar-month arithmetic', () => {
  assert.equal(day('2026-02-29'), undefined);
  assert.equal(day('2028-02-29') - day('2028-02-28'), 1);
  assert.equal(day('2026-2-01'), undefined);
  assert.equal(day('2026-02-30'), undefined);
  assert.equal(nextCareerMonth(day('2028-01-31')), day('2028-02-29'));
  assert.equal(nextCareerMonth(day('2026-12-31')), day('2027-01-31'));
});

test('selects all unresolved dated games strictly before the target, in fixture order', () => {
  const fixtures = [{id:'one',day:11},{id:'two',day:11},{id:'target-day',day:13},{id:'later',day:14}];
  const info = {today:10,target:13,lastDay:16,fixtures,dateFor:f=>f.day,decisions:[]};
  const plan = planCalendarAdvance(info);
  assert.deepEqual(plan.games.map(f=>f.id), ['one','two']);
  assert.equal(plan.halt, 13);
  assert.equal(plan.undated, false);
  assert.equal(planCalendarAdvance({...info,target:17}), null);
  assert.equal(planCalendarAdvance({...info,target:10}), null);
});

test('stops before the first mandatory meeting and never leaps over an undated fixture', () => {
  const fixtures = [{id:'before',day:11},{id:'unknown'},{id:'later',day:18}];
  const info = {today:10,target:20,lastDay:21,fixtures,dateFor:f=>f.day,
    decisions:[{day:16,slot:3,fixtureId:'later',label:'Governor briefing'},{day:15,slot:1,fixtureId:'later',label:'Board meeting'}]};
  const plan = planCalendarAdvance(info);
  assert.equal(plan.halt,15);
  assert.equal(plan.decision.label,'Board meeting');
  assert.equal(plan.undated,true);
  assert.deepEqual(plan.games.map(f=>f.id),['before']);
  assert.equal(calendarPrepDate(1, 17, 6, [11,12,13,14,15,16]),12);
  assert.equal(calendarPrepDate(6, 17, 6, [11,12,13,14,15,16]),17);
  assert.equal(calendarPrepDate(3, 17, 6, []),17);
});
