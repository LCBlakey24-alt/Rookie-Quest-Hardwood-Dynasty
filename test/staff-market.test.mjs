import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { StaffMarket } = await vite.ssrLoadModule('/src/components/StaffMarket.tsx');
const { staffMarketRows } = await vite.ssrLoadModule('/src/game/staffMarket.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { hireStaff, normaliseDepartment, departmentMembers, dutyOptions } = await vite.ssrLoadModule('/src/game/staffDepartment.ts');
const { recruitmentScouts } = await vite.ssrLoadModule('/src/game/recruitment.ts');

test('wide and distinct staff market has stable ID/name pairs and covers all implemented departments', () => {
  const rows = staffMarketRows(teams[0]);
  assert.ok(rows.length >= 40);
  assert.equal(new Set(rows.map(({ candidate }) => candidate.id)).size, rows.length);
  assert.equal(new Set(rows.map(({ candidate }) => candidate.name)).size, rows.length);
  assert.equal(new Set(rows.map(({ candidate }) => candidate.department)).size, 4);
  assert.equal(new Set(rows.map(({ candidate }) => candidate.role)).size, 12);
  assert.deepEqual(rows.map(({ candidate }) => candidate.id),
    staffMarketRows(teams[0]).map(({ candidate }) => candidate.id));
});

test('wages sort numerically ascending, scouting descends, and skill filters combine with job and department', () => {
  const byWage = staffMarketRows(teams[0]);
  assert.ok(byWage.every((row, index) => index === 0 || row.candidate.salary >= byWage[index - 1].candidate.salary));
  const rows = staffMarketRows(teams[0], undefined, {
    department: 'Scouting', role: 'Recruitment Scout', skill: 'scouting', minimum: 73, sort: 'scouting',
  });
  assert.ok(rows.length > 1);
  assert.ok(rows.every(({ candidate, ratings }, index) => candidate.role === 'Recruitment Scout' &&
    candidate.department === 'Scouting' && ratings.scouting >= 73 &&
    (index === 0 || ratings.scouting <= rows[index - 1].ratings.scouting)));
  assert.equal(staffMarketRows(teams[0], undefined, { query: '  lUCIA costa ' })[0].candidate.id, 'staff-lucia-costa');
  assert.ok(staffMarketRows(teams[0], undefined, { hireableOnly: true }).every(({ approval }) => approval.canHire));
});

test('a generated hire uses the real staff budget and remains present after JSON save restoration', () => {
  for (const team of teams) {
    const best = staffMarketRows(team, undefined, { department: 'Scouting', hireableOnly: true })
      .find(({ candidate }) => candidate.id.startsWith('staff-market-v1-'));
    assert.ok(best, team.name);
    const target = best.candidate.id;
    const hired = hireStaff(team, undefined, target);
    const restored = normaliseDepartment(JSON.parse(JSON.stringify(hired)));
    assert.ok(departmentMembers(restored).some(({ id }) => id === target));
    assert.ok(recruitmentScouts(restored).some(({ id }) => id === target));
    assert.ok(staffMarketRows(team, restored).every(({ candidate }) => candidate.id !== target));
    assert.equal(hireStaff(team, restored, target), restored);
    assert.equal(hireStaff(team, restored, 'not-a-real-candidate'), restored);
    assert.equal(dutyOptions(restored, 'training').some(({ id }) => id === target), false);
  }
});

test('dedicated recruitment panel exposes role duties, sortable ratings and honest hire actions', () => {
  const html = renderToStaticMarkup(createElement(StaffMarket, { team: teams[0], onHire() {} }));
  assert.match(html, /Staff Recruitment/);
  assert.match(html, /Annual wage: cheapest first/);
  assert.match(html, /Scouting ability: highest first/);
  assert.match(html, /Minimum rating/);
  assert.match(html, /Can hire now/);
  assert.match(html, /Writes named scouting reports/);
  assert.match(html, /aria-label="Hire [^"]+"/);
});

test('staff recruitment uses the same financial units as the club offer', async () => {
  const { competitions } = await vite.ssrLoadModule('/src/data/competitions.ts');
  const { CurrencyContext } = await vite.ssrLoadModule('/src/components/useCurrency.ts');
  const render = (team, code) => renderToStaticMarkup(createElement(CurrencyContext.Provider,
    { value: code }, createElement(StaffMarket, { team, onHire() {} })));
  const domestic = render(teams[0], 'GBP');
  const international = render(competitions.NABL.teams[0], 'USD');
  assert.match(domestic, /£[\d,]+ remaining/);
  assert.match(international, /\$[\d,]+ remaining/);
  assert.doesNotMatch(international, /£/);
});
