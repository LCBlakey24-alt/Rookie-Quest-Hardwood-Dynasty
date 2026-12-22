import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { isCourtHighlight } = await load('courtHighlights');
const { BSBL_RULES, NABL_RULES, COLLEGE_RULES } = await load('competitionRules');

const frame = { home: ['a', 'b'], away: ['x', 'y'], index: 4, period: 0, homeScore: 22, awayScore: 12 };
const two = { kind: 'make', side: 'home', playerId: 'a', points: 2, zone: 'rim' };
function show(action, fields = {}, rules) {
  return isCourtHighlight({ ...frame, ...fields, action }, rules);
}

test('highlights retain defensive stops, substitutions, threes and assisted rim finishes', () => {
  for (const kind of ['steal', 'block', 'substitution']) {
    assert.equal(show({ kind, side: 'home', playerId: 'a', secondaryId: kind === 'substitution' ? 'z' : 'x' }), true);
  }
  assert.equal(show({ ...two, zone: 'above', points: 3 }), true);
  assert.equal(show({ ...two, assistId: 'b' }), true);
  assert.equal(show(two), false);
  assert.equal(show({ ...two, zone: 'mid', assistId: 'b' }), false);
  assert.equal(show({ kind: 'freeThrows', side: 'home', playerId: 'a', points: 3, attempts: 3 }), false);
});

test('scores tying or taking the lead count on either side even on free throws', () => {
  const away = { ...two, side: 'away', playerId: 'x' };
  const free = { ...away, kind: 'freeThrows', attempts: 2, points: 1 };
  assert.equal(show(two, { homeScore: 2, awayScore: 0 }), true);
  assert.equal(show(two, { homeScore: 12 }), true);
  assert.equal(show(two, { homeScore: 13 }), true);
  assert.equal(show(two, { homeScore: 14 }), true);
  assert.equal(show(two, { homeScore: 15 }), false);
  assert.equal(show(away, { awayScore: 21 }), false);
  assert.equal(show(away, { awayScore: 23 }), true);
  assert.equal(show(free, { awayScore: 22 }), true);
  assert.equal(show(free, { awayScore: 23 }), true);
  assert.equal(show({ ...free, points: 0 }, { awayScore: 22, period: 4 }), false);
});

test('close scores count in the final regulation period or overtime under each competition clock', () => {
  for (const [rules, final] of [[undefined, 3], [BSBL_RULES.id, 3], [NABL_RULES.id, 3], [COLLEGE_RULES.id, 1]]) {
    assert.equal(show(two, { homeScore: 16, period: final - 1 }, rules), false);
    for (const period of [final, final + 1, final + 2]) {
      assert.equal(show(two, { homeScore: 19, period }, rules), true); // Was up five.
      assert.equal(show(two, { homeScore: 7, period }, rules), true); // Now down five.
      assert.equal(show(two, { homeScore: 20, period }, rules), false);
      assert.equal(show(two, { homeScore: 6, period }, rules), false);
      for (const kind of ['rebound', 'miss', 'foul', 'turnover']) {
        assert.equal(show({ kind, side: 'home', playerId: 'a' }, { homeScore: 12, period }, rules), false);
      }
    }
  }
});
