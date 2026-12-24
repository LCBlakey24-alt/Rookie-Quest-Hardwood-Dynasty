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
const { CurrencyContext } = await server.ssrLoadModule('/src/components/useCurrency.ts');
const { currencyCodes, currencyFor, currencyChoice } = await server.ssrLoadModule('/src/game/currency.ts');
const { leagueKeys, competitions } = await server.ssrLoadModule('/src/data/competitions.ts');
const render = (props = {}, code = 'GBP') => renderToStaticMarkup(createElement(CurrencyContext.Provider,
  { value: code }, createElement(BoardFinanceScreen, {
  boardConfidence: 49, tradeWindow: 'closed', selectedTeam, standings: [userStanding], userStanding, ...props,
})));

test('all clubs have real league currencies and displayed wage limits round-trip exactly', async () => {
  const { openingClubBudget } = await server.ssrLoadModule('/src/game/clubBudgets.ts');
  for (const league of leagueKeys) {
    const { teams: clubs, id } = competitions[league];
    assert.ok(currencyCodes.includes(currencyFor('league', league).code), league);
    for (const team of clubs) {
      const budget = openingClubBudget(team, id);
      for (const code of currencyCodes) {
        const { convert, fromInput } = currencyFor(code, league);
        for (const value of [budget.limit, budget.payroll, budget.room, 10001, 249999]) {
          assert.equal(fromInput(convert(value)), value, team.id + ' / ' + code);
        }
      }
      assert.deepEqual(openingClubBudget(team, id), budget);
    }
  }
  for (const invalid of [undefined, null, 'FU', 'constructor', 'usd', {}]) assert.equal(currencyChoice(invalid), 'league');
  assert.equal(currencyChoice('CAD'), 'CAD');
  const usd = currencyFor('league', 'NABL');
  assert.equal(usd.exact(-18), '-$22.50');
  assert.ok(Number.isNaN(usd.fromInput(12500.01)));
  assert.equal(usd.boardLetter('Over by £1,100. Limit £2,000,000.'), 'Over by $1,375. Limit $2,500,000.');
  assert.equal(currencyFor('league', 'IB2').code, 'EUR');
  assert.equal(currencyFor('league', 'JPL').code, 'JPY');
});

test('board facts and payroll reflect the selected display currency', () => {
  const html = render({}, 'USD');
  assert.ok(html.includes(currencyFor('USD').exact(getTeamAnnualWages(selectedTeam))));
  assert.ok(html.includes('4–2'));
  assert.ok(html.includes('49%'));
  assert.ok(html.includes('Amounts in USD'));
  assert.doesNotMatch(html, /£|\bFU\b|Prototype|Recommended focus|Recruitment stance|Prioritise|should focus/i);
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
  assert.match(late, /The trade window is closed/);
  assert.doesNotMatch(late, /Open Trade Centre|Review contracts/);
});
