import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());

const { buildClubCalendar } = await server.ssrLoadModule('/src/game/clubCalendar.ts');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { defaultRoutine, advancePreparationDay, beginNextWeek } = await server.ssrLoadModule('/src/game/managerRoutine.ts');
const [team, homeOpponent, awayOpponent] = teams;
const fixture = { round: 3, homeTeamId: team.id, awayTeamId: homeOpponent.id };
const followingFixture = { round: 4, homeTeamId: awayOpponent.id, awayTeamId: team.id };
const input = { season: 2, phase: 'Regular Season', team, clubs: teams, routine: defaultRoutine,
  trainingFocus: 'Balanced', fixture, followingFixture };

test('the strip starts with today and shares the current practice plan and fixture', () => {
  const calendar = buildClubCalendar({ ...input, routine: { ...defaultRoutine, planned: { tuesday: 'Offense', thursday: 'Conditioning' } } });
  assert.equal(calendar.season, 2);
  assert.equal(calendar.position, 'Week 3 · Monday');
  assert.equal(calendar.days.length, 7);
  assert.equal(calendar.days.filter((day) => day.today).length, 1);
  assert.equal(calendar.days[1].label, 'Attack practice');
  assert.equal(calendar.days[3].label, 'Recovery practice');
  assert.equal(calendar.days[6].label, `vs ${homeOpponent.name}`);
});

test('the clock rolls forward only when the routine or round advances', () => {
  const { routine } = advancePreparationDay(team, defaultRoutine, 'Balanced');
  assert.equal(buildClubCalendar({ ...input, routine }).position, 'Week 3 · Tuesday');
  const live = buildClubCalendar({ ...input, routine, inProgress: true });
  assert.equal(live.position, 'Week 3 · Sunday');
  assert.equal(live.days[1].weekday, 'Monday');
  assert.equal(live.days[1].kind, 'recovery');
  assert.equal(live.note, 'Match in progress');
  const next = buildClubCalendar({ ...input, routine: beginNextWeek(routine), fixture: followingFixture });
  assert.equal(next.position, 'Week 4 · Monday');
  assert.equal(next.days[6].label, `at ${awayOpponent.name}`);
});

test('the preview uses one-off training overrides only in their assigned week', () => {
  const routine = { ...defaultRoutine, day: 4, training: 'staff', overrides: { practice: { tuesday: 'Defense' } } };
  const preview = buildClubCalendar({ ...input, routine });
  const upcomingTuesday = preview.days.find((day) => day.weekday === 'Tuesday');
  const clean = buildClubCalendar({ ...input, routine: { ...routine, overrides: undefined } });
  assert.deepEqual(upcomingTuesday, clean.days.find((day) => day.weekday === 'Tuesday'));
  assert.deepEqual(routine.overrides, { practice: { tuesday: 'Defense' } });
  const current = buildClubCalendar({ ...input, routine: { ...routine, day: 1 } });
  assert.equal(current.days[0].label, 'Defence practice');
});

test('unconfirmed playoff rounds and offseason do not invent activities', () => {
  const playoff = buildClubCalendar({ ...input, phase: 'Playoffs', routine: { ...defaultRoutine, day: 6 }, followingFixture: undefined });
  assert.equal(playoff.position, 'Playoffs · Sunday');
  assert.equal(playoff.days.slice(1).every((day) => day.kind === 'pending'), true);
  for (const phase of ['Playoffs', 'Offseason']) {
    const absent = buildClubCalendar({ ...input, phase, fixture: undefined, followingFixture: undefined });
    assert.equal(absent.position, phase);
    assert.deepEqual(absent.days, []);
  }
});

test('condensed league fixtures use rounds and prep slots instead of weeks or weekdays', () => {
  const condensed = { ...input, mode: 'fixture', fixture: { ...fixture, round: 67 } };
  const calendar = buildClubCalendar(condensed);
  assert.equal(calendar.position, 'Round 67 · Prep slot 1');
  assert.deepEqual(calendar.days.map((day) => day.shortLabel), [
    'Prep 1', 'Prep 2', 'Prep 3', 'Prep 4', 'Prep 5', 'Prep 6', 'Match',
  ]);
  assert.equal(calendar.days[1].label, 'Balanced practice');
  assert.equal(calendar.days[6].label, `vs ${homeOpponent.name}`);
  const live = buildClubCalendar({ ...condensed, inProgress: true });
  assert.equal(live.position, 'Round 67 · Match day');
  assert.equal(live.days[1].weekday, 'Prep slot 1');
  assert.equal(live.note, 'Match in progress');
});

test('holiday labels use real in-game dates and local club region without changing schedule', () => {
  const dated = buildClubCalendar({ ...input, season:1, league:'BSBL', fixture:{...fixture,round:5} });
  const halloween = dated.days.find(d=>d.holidays.some(h=>h.name==='Halloween'));
  // Round dates can leave the holiday on the following fixture week; inspect all early weeks, not a guessed calendar.
  const weeks = Array.from({length:8},(_,i)=>buildClubCalendar({...input,season:1,league:'BSBL',fixture:{...fixture,round:i+1}}));
  const found = halloween ?? weeks.flatMap(w=>w.days).find(d=>d.holidays.some(h=>h.name==='Halloween'));
  assert.ok(found);
  assert.equal(new Date(found.date*86400000).toISOString().slice(0,10),'2026-10-31');
  const canadian = {...team,nation:'Canada'};
  const date=Date.UTC(2026,9,8)/86400000;
  const hint = buildClubCalendar({...input,season:1,league:'NABL',mode:'fixture',team:canadian,today:date});
  assert.equal(hint.holidayHint.name,'Thanksgiving');
  assert.equal(hint.holidayHint.date,Date.UTC(2026,9,12)/86400000);
  const american = buildClubCalendar({...input,season:1,league:'NABL',mode:'fixture',team:{...team,nation:'United States'},today:date});
  assert.equal(american.holidayHint,undefined);
});
