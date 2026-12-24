import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const game = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { competitions, leagueKeys, leagueForRules } = await vite.ssrLoadModule('/src/data/competitions.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { calendarModeFor } = await game('competitionRules');
const { clockLabel, defaultRoutine, practiceSlotLabel, prepDayLabel, MATCH_DAY, PRACTICE_SLOTS, WEEK_DAYS } = await game('managerRoutine');
const { routineWording } = await game('routineWording');
const { buildClubCalendar } = await game('clubCalendar');
const { tradeClockLabel } = await game('clubTrades');
const { gmMessages } = await game('gmCommunications');
const { mediaDate } = await game('gmMedia');
const { shortStamp } = await vite.ssrLoadModule('/src/components/GMPhone.tsx');
const { TrainingScreen } = await vite.ssrLoadModule('/src/components/TrainingScreen.tsx');
const { StaffControlPanel } = await vite.ssrLoadModule('/src/components/StaffControlPanel.tsx');
const { TeamTrainingCalendar } = await vite.ssrLoadModule('/src/components/TeamTrainingCalendar.tsx');

// Words that only make sense on a calendar of weekdays.
const WEEKLY_WORDS = /\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|\bweek(ly|s|’s|'s)?\b/i;
const everyPhrase = (wording) => Object.values(wording).map((value) => typeof value === 'function' ? value(4) : value);

test('only Britain plays to a weekly calendar; the other sixteen leagues count prep slots', () => {
  assert.equal(leagueKeys.length, 17);
  for (const league of leagueKeys) {
    const rules = competitions[league].id;
    assert.equal(calendarModeFor(rules), league === 'BSBL' ? 'weekly' : 'fixture', league);
    // The rule reads the career's rules id, so it agrees with the league the app shows.
    assert.equal(leagueForRules(rules), league);
  }
  assert.equal(calendarModeFor(undefined), 'weekly', 'a career saved before leagues were recorded is a British career');
});

test('a practice is named as the club calendar names its day', () => {
  assert.deepEqual(PRACTICE_SLOTS.map(({ slot }) => practiceSlotLabel(slot)), ['Tuesday', 'Thursday']);
  assert.deepEqual(PRACTICE_SLOTS.map(({ slot }) => practiceSlotLabel(slot, 'weekly')), ['Tuesday', 'Thursday']);
  assert.deepEqual(PRACTICE_SLOTS.map(({ slot }) => practiceSlotLabel(slot, 'fixture')), ['Prep slot 2', 'Prep slot 4']);
  assert.equal(prepDayLabel(MATCH_DAY, 'fixture'), 'Match day');
  assert.equal(prepDayLabel(MATCH_DAY, 'weekly'), 'Sunday');

  const [team, opponent] = teams;
  for (const mode of ['weekly', 'fixture']) {
    const calendar = buildClubCalendar({ season: 1, phase: 'Regular Season', team, clubs: teams, routine: defaultRoutine,
      trainingFocus: 'Balanced', fixture: { round: 1, homeTeamId: team.id, awayTeamId: opponent.id }, mode });
    // The strip starts on the first step, so its practice cells are the two practice slots, in order.
    assert.deepEqual(calendar.days.filter(({ kind }) => kind === 'practice').map(({ weekday }) => weekday),
      PRACTICE_SLOTS.map(({ slot }) => practiceSlotLabel(slot, mode)), mode);
    assert.deepEqual(calendar.days.map(({ weekday }) => weekday), WEEK_DAYS.map((_, day) => prepDayLabel(day, mode)), mode);
  }
});

test('outside Britain no routine wording names a weekday or a week', () => {
  const fixture = everyPhrase(routineWording('fixture'));
  assert.ok(fixture.length >= 20);
  for (const phrase of fixture) assert.doesNotMatch(phrase, WEEKLY_WORDS);
  assert.equal(routineWording('fixture').individualHeading, 'Individual training · Prep slot 4');
  assert.match(routineWording('fixture').defaultApplies, /^Applies to Prep slot 2 and Prep slot 4 before every game/);
  assert.equal(routineWording('fixture').campFatigue(6), 'Camp fatigue entering Round 1: 6.');

  // Britain keeps the wording it had.
  const weekly = routineWording('weekly');
  assert.deepEqual(everyPhrase(routineWording()), everyPhrase(weekly), 'a screen given no calendar reads as a weekly one');
  assert.equal(weekly.owners, 'Who runs the week');
  assert.equal(weekly.practice, 'This week’s practice');
  assert.equal(weekly.defaultFocus('Balanced'), 'Weekly default: Balanced');
  assert.equal(weekly.defaultChoice('Attack'), 'Weekly default (Attack)');
  assert.equal(weekly.useDefault, 'Use weekly default');
  assert.equal(weekly.practiceLead, 'Weekly practice lead');
  assert.equal(weekly.routine, 'Weekly training');
  assert.equal(weekly.useRoutine, 'Use weekly training');
  assert.equal(weekly.routineSelected, 'Weekly training is selected. Edit a day or apply a preset to switch to monthly training.');
  assert.equal(weekly.routineCell, 'Weekly plan');
  assert.equal(weekly.individualHeading, 'Individual training · Thursday');
  assert.equal(weekly.individualAssignment, 'Thursday assignment');
  assert.equal(weekly.individualPassed, 'This week’s Thursday session has passed.');
  assert.equal(weekly.defaultApplies, 'Applies to Tuesday and Thursday unless changed on the dashboard or assigned to staff. Effects are per session.');
  assert.equal(weekly.campFatigue(6), 'Week 1 camp fatigue: 6.');
  assert.equal(weekly.campCost(6), 'Attendance adds 6 fatigue entering Week 1.');
});

test('the Training, Staff and calendar screens follow the career’s calendar', () => {
  const team = teams[0];
  const screen = (mode, routine = defaultRoutine) => renderToStaticMarkup(createElement(TrainingScreen, {
    team, trainingFocus: 'Balanced', routine, preparationDue: true, mode, onIndividualPlan() {}, onTrainingFocusChange() {} }));
  const british = screen('weekly');
  assert.match(british, /<h3>Weekly training<\/h3>/);
  assert.match(british, /Individual training · Thursday/);
  assert.match(british, /Thursday assignment/);
  assert.match(british, /Applies to Tuesday and Thursday unless/);
  assert.equal(screen(undefined), british, 'a screen given no calendar reads as a weekly one');
  const abroad = screen('fixture');
  assert.match(abroad, /<h3>Game-by-game training<\/h3>/);
  assert.match(abroad, /Individual training · Prep slot 4/);
  assert.match(abroad, /Prep slot 4 assignment/);
  assert.doesNotMatch(abroad.replaceAll(/<option[^>]*>[^<]*<\/option>/g, ''), WEEKLY_WORDS);
  // Once the second practice has gone, each calendar says so in its own terms.
  const late = { ...defaultRoutine, day: 4 };
  assert.match(screen('weekly', late), /This week’s Thursday session has passed\./);
  assert.match(screen('fixture', late), /Prep slot 4 has passed for this game\./);

  const staff = (mode) => renderToStaticMarkup(createElement(StaffControlPanel, { team, routine: defaultRoutine, rotation: [],
    trainingFocus: 'Balanced', preparationDue: true, clearDays: 6, mode, onChange() {}, openTactics() {} }));
  assert.match(staff('weekly'), /Weekly practice lead/);
  assert.match(staff('weekly'), /Tuesday recurring choice/);
  assert.match(staff('weekly'), /Weekly default \(Balanced\)/);
  const staffAbroad = staff('fixture');
  assert.match(staffAbroad, /<label>Practice lead /);
  assert.match(staffAbroad, /<label>Lineup lead /);
  assert.match(staffAbroad, /<strong>Prep slot 2<\/strong>/);
  assert.match(staffAbroad, /Prep slot 4 recurring choice/);
  assert.match(staffAbroad, /Default practice \(Balanced\)/);
  assert.doesNotMatch(staffAbroad, /Tuesday|Thursday|Weekly|weekly/);

  const day = Date.UTC(2031, 8, 14) / 86_400_000;
  const month = (mode, enabled) => renderToStaticMarkup(createElement(TeamTrainingCalendar, {
    calendar: { month: 2031 * 12 + 8, label: 'September 2031', canPrevious: false, canNext: true,
      days: [{ day, number: 14, inMonth: true, today: true, locked: false, plan: {} }] },
    coachName: 'Mara Page', reports: [], enabled, mode,
    onNavigate() {}, onCurrent() {}, onEdit() {}, onClear() {}, onApplyPreset() {}, onUseWeekly() {} }));
  assert.match(month('fixture', true), />Use game-by-game training</);
  assert.match(month('fixture', false), /Game-by-game training is selected\. Edit a day/);
  assert.match(month('fixture', false), /Per-game plan/);
  assert.doesNotMatch(month('fixture', false), /Weekly|weekly/);
  assert.match(month('weekly', true), />Use weekly training</);
  assert.match(month('weekly', false), /Weekly plan/);
});

test('messages are dated by the career’s own calendar, and old mail keeps the date it was sent with', () => {
  const clock = { season: 2, day: 3, clubGamesPlayed: 4 };
  assert.equal(clockLabel(clock), 'Season 2 · Week 5 · Thursday');
  assert.equal(clockLabel(clock, 'fixture'), 'Season 2 · Prep slot 4 before game 5');
  assert.equal(clockLabel({ ...clock, day: MATCH_DAY }, 'fixture'), 'Season 2 · Game 5 match day');
  // Trade mail stores the clock it was sent on, so its label is unchanged by this rule.
  assert.equal(tradeClockLabel(clock), clockLabel(clock, 'weekly'));
  assert.equal(tradeClockLabel({ ...clock, prep: true }), clockLabel(clock, 'fixture'));
  assert.equal(tradeClockLabel({ ...clock, day: MATCH_DAY, prep: true }), 'Season 2 · Game 5 match day');

  const team = teams[0];
  const report = { season: 1, playerId: team.roster[1].id, playerName: team.roster[1].name, provider: 'Offence camp',
    fee: 22000, status: 'no-show', fatigue: 0, moraleChange: -5, changes: [] };
  const mediaCase = { season: 2, playerId: report.playerId, playerName: report.playerName, staffName: 'Jalen Reece' };
  const career = (league) => ({ ...createEmptyCareerHistory(), competitionRulesId: competitions[league].id, campResults: [report], mediaCase });
  const dates = (league) => Object.fromEntries(gmMessages(career(league), team, { season: 2, day: 2, clubGamesPlayed: 0 })
    .map(({ id, date }) => [id, date]));
  assert.deepEqual(dates('BSBL'), { 'camp-media-2': 'Season 2 · Week 1 · Wednesday',
    'camp-email-1': 'Season 2 · Week 1 · Monday', 'camp-text-1': 'Season 2 · Week 1 · Tuesday' });
  for (const league of leagueKeys.filter((key) => key !== 'BSBL')) {
    assert.deepEqual(dates(league), { 'camp-media-2': 'Season 2 · Prep slot 3 before game 1',
      'camp-email-1': 'Season 2 · Prep slot 1 before game 1', 'camp-text-1': 'Season 2 · Prep slot 2 before game 1' }, league);
  }
  assert.equal(mediaDate(mediaCase), 'Season 2 · Week 1 · Wednesday');
  assert.equal(mediaDate(mediaCase, 'fixture'), 'Season 2 · Prep slot 3 before game 1');

  // The inbox stamp shortens either kind of date.
  assert.equal(shortStamp('Season 2 · Week 1 · Monday'), 'Wk 1 · Mon');
  assert.equal(shortStamp('Season 2 · Prep slot 3 before game 1'), 'Game 1 · Prep 3');
  assert.equal(shortStamp('Season 2 · Game 5 match day'), 'Game 5 · Match');
  assert.equal(shortStamp('Season 1 · Game 7'), 'Game 7');
});
