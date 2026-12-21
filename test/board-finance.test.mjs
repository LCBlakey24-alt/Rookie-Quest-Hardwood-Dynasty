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
const { getPlayerContract, getTeamAnnualWages } = await server.ssrLoadModule('/src/game/contracts.ts');
const [selectedTeam] = teams;
const userStanding = { teamId: selectedTeam.id, wins: 4, losses: 2, played: 6 };
const render = (props = {}) => renderToStaticMarkup(createElement(BoardFinanceScreen, {
  boardConfidence: 49, tradeWindow: 'closed', selectedTeam, standings: [userStanding], userStanding, ...props,
}));

test('prototype leagues show neutral model units and earned facts without replacing existing contract currency', () => {
  const html = render({ prototypeUnits: true });
  const annualWages = new Intl.NumberFormat('en-GB').format(getTeamAnnualWages(selectedTeam));
  assert.ok(html.includes(`${annualWages} FU`));
  assert.ok(html.includes('4–2'));
  assert.ok(html.includes('49%'));
  assert.match(html, /in-game finance units \(FU\), not local currency/);
  assert.equal((html.match(/£/g) ?? []).length, 0);
  assert.doesNotMatch(html, /Recommended focus|Recruitment stance|Prioritise|should focus/i);
});

test('the starter-league finance presentation keeps the pound sign and labels balances as estimates', () => {
  const html = render();
  assert.match(html, /£[0-9]/);
  assert.match(html, /Estimated Balance/);
  assert.match(html, /forecasts are separate from actual matchday receipts/);
  assert.doesNotMatch(html, /Estimated Transfer Pot/);
  assert.match(html, /Top 1 of 1/);
  assert.doesNotMatch(html, /[0-9] FU/);
});

test('wage action separates the release maximum from the remaining shortfall and links open trades', () => {
  const nine = { ...selectedTeam, roster: selectedTeam.roster.slice(0,9).map((p,i) => ({
    ...p, role:'Rotation', nextSeasonContract:undefined,
    contract:{...getPlayerContract(p,selectedTeam), annualWage:[70000,65000,60000][i] ?? 40000},
  })) };
  const payroll = getTeamAnnualWages(nine);
  const employment = { played:0, totalGames:22, payroll, wageBudget:payroll-106980, ledger:[],
    wageReview:{openedAt:0,deadline:3,status:'Open'} };
  const props = { selectedTeam:nine, employment, onReviewContracts:()=>{}, onReviewTrades:()=>{} };
  const open = render({ ...props, tradeWindow:'open' });
  assert.match(open, /Maximum release savings without signing replacements: £70,000/);
  assert.match(open, /Up to 1 of the 9 eligible contracts/);
  assert.match(open, /£36,980 a year would still need to come from other moves/);
  assert.match(open, /Review contracts/);
  assert.match(open, /Open Trade Centre/);
  assert.doesNotMatch(render({...props,tradeWindow:'busy'}), /Open Trade Centre/);
  const protectedTeam = { ...nine, roster:nine.roster.slice(0,8).map(p=>({...p,nextSeasonContract:p.contract})) };
  const late = render({...props,selectedTeam:protectedTeam,employment:{...employment,played:19,wageReview:{openedAt:19,deadline:22,status:'Open'}}});
  assert.match(late, /No player can be released/);
  assert.match(late, /The domestic trade window is closed/);
  assert.doesNotMatch(late, /Open Trade Centre|Review contracts/);
});
