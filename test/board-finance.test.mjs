import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({ appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());

const { BoardFinanceScreen } = await server.ssrLoadModule('/src/components/BoardFinanceScreen.tsx');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { getTeamAnnualWages } = await server.ssrLoadModule('/src/game/contracts.ts');
const [selectedTeam] = teams;
const userStanding = { teamId: selectedTeam.id, wins: 4, losses: 2 };
const render = (props = {}) => renderToStaticMarkup(createElement(BoardFinanceScreen, {
  boardConfidence: 49, selectedTeam, standings: [userStanding], userStanding, ...props,
}));

test('prototype leagues show neutral model units and earned facts without replacing existing contract currency', () => {
  const html = render({ prototypeUnits: true });
  const annualWages = new Intl.NumberFormat('en-GB').format(getTeamAnnualWages(selectedTeam));
  assert.ok(html.includes(`${annualWages} FU`));
  assert.ok(html.includes('4–2'));
  assert.ok(html.includes('49%'));
  assert.ok(html.includes('Contract screens still use the shared £ display.'));
  assert.equal((html.match(/£/g) ?? []).length, 1);
  assert.doesNotMatch(html, /Recommended focus|Recruitment stance|Prioritise|should focus/i);
});

test('the starter-league finance presentation keeps the pound sign and labels balances as estimates', () => {
  const html = render();
  assert.match(html, /£[0-9]/);
  assert.match(html, /Estimated Balance/);
  assert.match(html, /not spendable cash/);
  assert.match(html, /Top 1 of 1/);
  assert.doesNotMatch(html, /[0-9] FU/);
});
