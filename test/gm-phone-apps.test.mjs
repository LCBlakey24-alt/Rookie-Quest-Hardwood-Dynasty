import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { splitSender, shortStamp } = await vite.ssrLoadModule('/src/components/GMPhone.tsx');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { submitClubTrade, tradeEmail, requestTradeScout } = await vite.ssrLoadModule('/src/game/clubTrades.ts');
const { lockRosterContracts } = await vite.ssrLoadModule('/src/game/contracts.ts');

test('mail rows name the person and their organisation separately', () => {
  assert.deepEqual(splitSender('Kian Hale · Glasgow Giants'), { name: 'Kian Hale', org: 'Glasgow Giants' });
  assert.deepEqual(splitSender('Club Development Office'), { name: 'Club Development Office', org: undefined });
});

test('inbox timestamps come from the game calendar, never an invented clock time', () => {
  assert.equal(shortStamp('Season 2 · Week 1 · Monday'), 'Wk 1 · Mon');
  assert.equal(shortStamp('Season 1 · Week 12 · Saturday'), 'Wk 12 · Sat');
  assert.equal(shortStamp('Season 1 · Contract review'), 'Contract review');
});

test('a trade email is dated by the latest event in its conversation', () => {
  const team = lockRosterContracts(teams[0]);
  const rival = teams.find(({ name }) => name === 'Glasgow Giants');
  const clock = { season: 1, clubGamesPlayed: 0, day: 0 };
  const open = { team, clubs: teams, history: createEmptyCareerHistory(), clock, round: 1,
    reviewers: { scout: { name: 'Jalen Reece', ability: 90 } } };
  const sent = submitClubTrade(open, { outgoingId: 'bristol-1', incomingId: 'glasgow-8', rivalId: rival.id });
  const tuesday = { ...clock, day: 1 };
  assert.equal(tradeEmail(sent, tuesday).date, 'Season 1 · Week 1 · Monday');
  const scouted = requestTradeScout({ ...open, history: sent, clock: { ...clock, day: 2 } });
  assert.equal(tradeEmail(scouted, { ...clock, day: 2 }).date, 'Season 1 · Week 1 · Wednesday');
});
