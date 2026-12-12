import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile:false, appType:'custom', optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false} });
after(() => vite.close());
const { gameDateMonth, gameMonthCells, gameMonthLabel, seasonMonthBounds } = await vite.ssrLoadModule('/src/game/monthCalendar.ts');
const { scheduledRoundDay } = await vite.ssrLoadModule('/src/game/fixtureCalendar.ts');
const { competitions } = await vite.ssrLoadModule('/src/data/competitions.ts');
const { defaultRoutine, prepareForMatch, advancePreparationDay, beginNextWeek } = await vite.ssrLoadModule('/src/game/managerRoutine.ts');
const DAY = 86_400_000;
const month = (y,m) => y*12+m-1;

test('month view is Monday-first, includes leap day and handles year rollover', () => {
  const feb = gameMonthCells(month(2028,2));
  assert.equal(new Date(feb[0].day*DAY).getUTCDay(),1);
  assert.equal(feb.filter(d => d.inMonth).length,29);
  assert.equal(gameMonthLabel(month(2028,12)+1), 'January 2029');
  assert.equal(gameMonthCells(month(2026,8)).length,42);
});

test('calendar months cover all dated fixtures using the season schedule, not the real location or timezone', () => {
  for(const league of Object.keys(competitions)) {
    const first = scheduledRoundDay(league, 1, 1);
    const last = scheduledRoundDay(league, 1, 82);
    const bounds = seasonMonthBounds(first,last);
    assert.equal(bounds.first,gameDateMonth(first));
    assert.ok(bounds.last >= gameDateMonth(last));
    assert.ok(bounds.last >= bounds.first+11);
    assert.ok(gameMonthCells(gameDateMonth(last)).some(c=>c.day===last && c.inMonth));
  }
});

test('a selected fixture can replace staff practice with recovery, without changing future default or partial prep', () => {
  const team = { ...competitions.NABL.teams[0], roster:competitions.NABL.teams[0].roster.map(p=>({...p,fatigue:40})) };
  const routine = { ...defaultRoutine, training:'staff', planned:{tuesday:'Offense',thursday:'Defense'} };
  const normal = prepareForMatch(team,routine,'Offense',0);
  const fresh = prepareForMatch(team,routine,'Offense',0,true);
  assert.ok(fresh.team.roster[0].fatigue < normal.team.roster[0].fatigue);
  assert.deepEqual(fresh.routine.completed.map(({focus,owner})=>[focus,owner]), [['Conditioning','manager'],['Conditioning','manager']]);
  const step = advancePreparationDay(team,routine,'Offense',0,true);
  const reload = JSON.parse(JSON.stringify(step));
  assert.deepEqual(prepareForMatch(reload.team,reload.routine,'Offense',0,true), fresh);
  assert.deepEqual(beginNextWeek(fresh.routine).planned,routine.planned);
  assert.equal(beginNextWeek(fresh.routine).training,'staff');
});
