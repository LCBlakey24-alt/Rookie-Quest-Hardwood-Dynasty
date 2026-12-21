import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { TeamTrainingCalendar } = await vite.ssrLoadModule('/src/components/TeamTrainingCalendar.tsx');
const day = Date.UTC(2031, 8, 14) / 86_400_000;
const calendar = { month: 2031 * 12 + 8, label: 'September 2031', canPrevious: false, canNext: true,
  days: [
    { day: day - 1, number: 13, inMonth: true, today: false, locked: true, plan: {} },
    { day, number: 14, inMonth: true, today: true, locked: false, plan: { morning: { session: 'spotShooting', intensity: 'Hard' } } },
    { day: day + 1, number: 15, inMonth: true, today: false, locked: true, match: 'vs Leeds', plan: { morning: { session: 'spotShooting', intensity: 'Normal' } } },
  ],
};
const html = (overrides = {}) => renderToStaticMarkup(createElement(TeamTrainingCalendar, {
  calendar, coachName: 'Mara Page', reports: [], enabled: true,
  onNavigate() {}, onCurrent() {}, onEdit() {}, onClear() {}, onApplyPreset() {}, onUseWeekly() {},
  ...overrides,
}));

test('today opens the three-period editor with intensity, individual clear and accessible month controls', () => {
  const output = html({ coaches: () => [{ id: 'coach-1', name: 'Ellis North', role: 'Shooting Coach' }] });
  assert.match(output, /Training lead: Mara Page/);
  assert.match(output, /September 2031/);
  assert.match(output, /disabled=""[^>]*>Previous month/);
  assert.match(output, />Next month</);
  assert.match(output, /aria-current="date"/);
  assert.match(output, /Morning session/);
  assert.match(output, /Afternoon session/);
  assert.match(output, /Evening session/);
  assert.match(output, /Morning intensity/);
  assert.match(output, /Morning coach/);
  assert.match(output, /Ellis North · Shooting Coach/);
  assert.match(output, /<option value="Hard" selected="">Hard/);
  assert.match(output, /Clear team and player sessions/);
});

test('a match opens only its fixture note, even if old data has an editable session', () => {
  const output = html({ initialDay: day + 1 });
  assert.match(output, /Match day: vs Leeds/);
  assert.match(output, /No training sessions can be scheduled/);
  assert.doesNotMatch(output, /Morning session|Clear team and player sessions/);
});

test('a locked training date is read-only; repeat, weekly and offseason controls reflect available actions', () => {
  const output = html({ initialDay: day - 1, enabled: false, repeatingPreset: 'balanced',
    onStopRepeat() {}, offseason: true, onAdvanceOffseason() {},
    reports: [{ day, period: 'morning', title: 'Spot shooting', coach: 'Ellis North', detail: 'Two player ratings improved; 1 player skipped.' }],
  });
  assert.match(output, /This date is locked/);
  assert.match(output, /Morning session <select aria-label="Morning session" disabled=""/);
  assert.doesNotMatch(output, /Clear team and player sessions|Use weekly training/);
  assert.match(output, /Weekly training is selected/);
  assert.match(output, /Repeat in following months/);
  assert.match(output, /Stop repeating/);
  assert.match(output, /Advance offseason training week/);
  assert.match(output, /Ellis North/);
  assert.match(output, /Two player ratings improved/);
});
