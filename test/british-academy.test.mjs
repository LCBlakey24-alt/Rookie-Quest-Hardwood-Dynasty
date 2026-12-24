import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { academyFor, academyPromotionStatus, scoutAcademyProspect, promoteAcademyProspect, ACADEMY_DEAL_WAGE } =
  await vite.ssrLoadModule('/src/game/britishAcademy.ts');
const { BritishAcademy } = await vite.ssrLoadModule('/src/components/BritishAcademy.tsx');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { getTeamAnnualWages } = await vite.ssrLoadModule('/src/game/contracts.ts');
const club = teams[0];
const fresh = academyFor(undefined, club, 1, 24);

test('every stock British club has distinct registered prospects; same season and seed restores the same intake', () => {
  const ids = teams.flatMap((team) => {
    const academy = academyFor(undefined, team, 1, 24);
    assert.equal(academy.prospects.length, 4);
    assert.deepEqual(academyFor(JSON.parse(JSON.stringify(academy)), team, 1, 24), academy);
    return academy.prospects.map(({ player }) => player.id);
  });
  assert.equal(new Set(ids).size, ids.length);
});

test('academy age, club ownership, capacity and wage checks precede a unique, charged direct promotion', () => {
  const [young, older] = [fresh.prospects[0].player, fresh.prospects[2].player];
  const limit = getTeamAnnualWages(club) + ACADEMY_DEAL_WAGE;
  assert.equal(promoteAcademyProspect(fresh, club, young.id, 1, limit), null);
  assert.equal(promoteAcademyProspect(fresh, teams[1], older.id, 1, limit), null);
  assert.equal(promoteAcademyProspect(fresh, club, older.id, 2, limit), null);
  assert.equal(promoteAcademyProspect(fresh, club, older.id, 1, 0), null);
  const full = { ...club, roster: Array.from({length: 14}, (_, i) => ({ ...club.roster[i % club.roster.length], id: `reserve-${i}` })) };
  assert.match(academyPromotionStatus(fresh, full, older.id, 1, 9999999).reason, /Roster full/);
  const result = promoteAcademyProspect(fresh, club, older.id, 1, limit);
  assert.equal(getTeamAnnualWages(result.team) - getTeamAnnualWages(club), ACADEMY_DEAL_WAGE);
  assert.equal(result.team.roster.at(-1).id, older.id);
  assert.equal(result.team.roster.at(-1).contract.yearsRemaining, 1);
  assert.equal(promoteAcademyProspect(result.academy, result.team, older.id, 1, limit), null);
  assert.equal(academyFor(result.academy, result.team, 2, 24).prospects.some(({ player }) => player.id === older.id), false);
});

test('named scout bands survive reload, and candidates age out rather than staying indefinitely', () => {
  const [young, oldest] = [fresh.prospects[0].player, fresh.prospects[3].player];
  const report = scoutAcademyProspect(fresh, young.id, 'staff-jalen-reece');
  assert.equal(report.reports[0]?.coach, 'Jalen Reece');
  assert.ok(report.reports[0].bands.every(({ high, low }) => high > low));
  assert.deepEqual(academyFor(JSON.parse(JSON.stringify(report)), club, 1, 24), report);
  assert.equal(scoutAcademyProspect(fresh, young.id, 'not-a-scout'), fresh);
  const next = academyFor(report, club, 2, 24);
  assert.equal(next.prospects.find(({ player }) => player.id === young.id).player.age, 17);
  assert.equal(next.prospects.some(({ player }) => player.id === oldest.id), false);
  assert.deepEqual(next.reports, []);
});

test('screen exposes only fictional policies, public identity and named scout ranges on request', () => {
  const markup = (academy) => renderToStaticMarkup(createElement(BritishAcademy, {
    academy, team: club, season: 1, wageLimit: 999999,
    onScout() {}, onPromote() {},
  }));
  const plain = markup(fresh);
  assert.match(plain, /Academy and promotion rules/);
  assert.doesNotMatch(plain, /Fictional game rules/);
  assert.match(plain, /Promote to senior squad/);
  assert.match(plain, /Joined academy Season 1 · Not scouted/);
  assert.doesNotMatch(plain, /OVR|POT|confirmed ratings/);
  const report = scoutAcademyProspect(fresh, fresh.prospects[0].player.id, 'staff-jalen-reece');
  assert.match(markup(report), /Jalen Reece.*scouting report/);
});

test('every club in every league runs an academy with local fictional names; the BSBL keeps its original list', async () => {
  const { competitions, leagueKeys } = await vite.ssrLoadModule('/src/data/competitions.ts');
  const { academyNamesFor, academyPathway } = await vite.ssrLoadModule('/src/game/britishAcademy.ts');
  assert.equal(academyNamesFor('BSBL', competitions.BSBL.teams), undefined);
  assert.deepEqual(academyFor(undefined, club, 1, 24, undefined, academyNamesFor('BSBL', teams)), fresh);
  let clubs = 0;
  for (const key of leagueKeys) {
    const names = academyNamesFor(key, competitions[key].teams);
    const stock = new Set(competitions[key].teams.flatMap((team) => team.roster.map(({ name }) => name)));
    for (const team of competitions[key].teams) {
      const academy = academyFor(undefined, team, 1, 24, undefined, names);
      assert.equal(academy.prospects.length, 4, team.name);
      assert.equal(new Set(academy.prospects.map(({ player }) => player.name)).size, 4, team.name);
      for (const { player } of academy.prospects) assert.ok(!stock.has(player.name), `${player.name} repeats a ${key} professional`);
      assert.deepEqual(academyFor(JSON.parse(JSON.stringify(academy)), team, 1, 24, undefined, names), academy);
      clubs++;
    }
  }
  assert.equal(clubs, 290);
  const french = academyFor(undefined, competitions.FPL.teams[0], 1, 24, undefined, academyNamesFor('FPL', competitions.FPL.teams));
  const frenchGiven = new Set(competitions.FPL.teams.flatMap((team) => team.roster.map(({ name }) => name.split(' ')[0])));
  for (const { player } of french.prospects) assert.ok(frenchGiven.has(player.name.split(' ')[0]), player.name);
  assert.equal(academyPathway('BSBL'), 'British development pathway');
  assert.equal(academyPathway('NABL'), 'Youth development pathway');
  const { CurrencyContext } = await vite.ssrLoadModule('/src/components/useCurrency.ts');
  const { currencyFor } = await vite.ssrLoadModule('/src/game/currency.ts');
  const html = renderToStaticMarkup(createElement(CurrencyContext.Provider, { value: currencyFor('league', 'FPL').code },
    createElement(BritishAcademy, { academy: french, team: competitions.FPL.teams[0], season: 1, wageLimit: 0,
      onScout() {}, onPromote() {}, pathway: academyPathway('FPL') })));
  assert.match(html, /Youth development pathway/);
  assert.match(html, /€25,300\/year/);
  assert.doesNotMatch(html, /£| FU/);
  assert.doesNotMatch(html, /there is no draft/);
});

test('role-specific view and full core ratings remain unknown until scout report, old reports remain readable', async () => {
  const {positionSkills}=await vite.ssrLoadModule('/src/game/positionFamiliarity.ts');
  const {skillLabels}=await vite.ssrLoadModule('/src/game/playerSkills.ts');
  const prospect=fresh.prospects[0].player;
  const report=scoutAcademyProspect(fresh,prospect.id,'staff-jalen-reece');
  const bands=report.reports[0].bands;
  assert.equal(bands.length,12);
  assert.deepEqual(new Set(bands.map(b=>b.skill)),new Set(Object.keys(skillLabels)));
  assert.ok(positionSkills[prospect.position].every(skill=>bands.some(b=>b.skill===skill)));
  const render=academy=>renderToStaticMarkup(createElement(BritishAcademy,{academy,team:club,season:1,wageLimit:999999,onScout(){},onPromote(){}}));
  assert.doesNotMatch(render(fresh),/Position-relevant ratings/);
  assert.match(render(report),/Position-relevant ratings/);
  assert.match(render(report),/All available core attributes \(12\/12\)/);
  const older={...report,reports:[{...report.reports[0],bands:bands.slice(0,3)}]};
  assert.match(render(older),/Refresh this report for all core attributes/);
});
