import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, esbuild: { jsx: 'automatic' },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const load = path => server.ssrLoadModule('/src/' + path);
const { allStockClubs, competitionAt, leagueForClub, leagueKeys } = await load('data/competitions.ts');
const { collegeTeams } = await load('data/collegeTeams.ts');
const { arenaLettering, clubArena } = await load('data/clubCulture.ts');
const { partnersAt, sponsorFor, sponsors } = await load('data/sponsors.ts');
const { kitPartners, partnersOnWood, sponsorPlacement } = await load('game/kitPlacement.ts');
const { COLLEGE_RULES, NABL_RULES } = await load('game/competitionRules.ts');
const { CourtFloor } = await load('components/CourtFloor.tsx');
const { ClubKits } = await load('components/ClubKits.tsx');

const floor = props => {
  const drawn = renderToStaticMarkup(createElement(CourtFloor, props));
  const signs = [...drawn.matchAll(/data-partner="([^"]+)">(<rect[^>]*>(?:<\/rect>)?)?<image href="([^"]+)" x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"/g)]
    .map(([, name, plate, artwork, ...box]) => { const [x, y, width, height] = box.map(Number); return { name, plate: Boolean(plate), artwork, x, y, width, height }; });
  return { signs, names: [...drawn.matchAll(/data-arena-name=""[^>]*textLength="([\d.]+)"[^>]*>([^<]+)</g)].map(([, width, name]) => ({ width: Number(width), name })) };
};

test('every ground shows its own name and different partners, only where its competition allows them', () => {
  for (const home of [...allStockClubs, ...collegeTeams(1, 19)]) {
    const competition = competitionAt(home.id, /college/i.test(home.name) ? COLLEGE_RULES.id : undefined);
    const { signs, names } = floor({ home, competition });
    assert.deepEqual(names.map(({ name }) => name.replaceAll('&#x27;', "'").replaceAll('&amp;', '&')), Array(2).fill(arenaLettering(home, competition)), home.name);
    assert.ok(names.every(({ width }) => width > 40 && width <= 236));
    assert.equal(signs.length, 4);
    assert.equal(signs[0].artwork, sponsorFor(home.id).artwork, 'the club\'s official partner comes first');
    for (const { x, y, width, height, plate } of signs) {
      const wood = x >= 36 && x + width <= 964 && y >= 26 && y + height <= 520, apron = y >= 0 && y + height <= 26 || y >= 520 && y + height <= 546;
      assert.ok(partnersOnWood(competition) ? wood && plate : apron && !plate, `${home.name}: ${[x, y, width, height]}`);
      assert.equal(width / height, 4);
    }
  }
});

test('partners around a court are always four different ones, led by the club, its kit and its league', () => {
  for (const club of allStockClubs) for (const kit of [undefined, 'none', ...sponsors.map(([id]) => id)]) {
    const league = leagueForClub(club.id), shown = partnersAt(club.id, league, kit).map(({ name }) => name);
    assert.equal(new Set(shown).size, 4);
    const wanted = [sponsorFor(club.id), ...(kit && kit !== 'none' ? [sponsorFor(club.id, kit)] : []), sponsorFor(league)].map(({ name }) => name);
    assert.deepEqual(shown.slice(0, new Set(wanted).size), [...new Set(wanted)]);
  }
});

test('the rules of the competition decide what a shirt may carry', () => {
  const club = allStockClubs[0];
  assert.deepEqual(Object.keys(sponsorPlacement).sort(), [...leagueKeys, 'college'].sort());
  assert.equal(kitPartners(club)[0].placement, 'front');
  assert.equal(kitPartners(club, 'NABL')[0].placement, 'badge');
  assert.equal(kitPartners(club, 'JPL')[0].placement, 'leg');
  assert.deepEqual(kitPartners(club, 'college'), []);
  assert.deepEqual(kitPartners({ ...club, kit: { ...club.kit, sponsor: 'none' } }), []);
  assert.equal(kitPartners({ ...club, kit: { ...club.kit, sponsor: 'overtime' } })[0].name, 'Overtime Cable');
  // The kit studio draws exactly what the rule says.
  for (const league of leagueKeys) assert.equal(renderToStaticMarkup(createElement(ClubKits, { team: club, league })).split(`data-placement="${sponsorPlacement[league]}"`).length - 1, 3, league);
});

test('a game follows the rules it is played under, and a neutral court belongs to nobody', () => {
  const home = allStockClubs[0];
  assert.equal(competitionAt(home.id), 'BSBL');
  assert.equal(competitionAt(home.id, NABL_RULES.id), 'NABL');
  assert.equal(competitionAt(home.id, COLLEGE_RULES.id), 'college');
  const { signs, names } = floor({ home, neutral: true, competition: 'BSBL' });
  assert.deepEqual(names, []);
  assert.equal(signs[0].artwork, sponsorFor('BSBL').artwork);
});

test('a renamed club shows its town, and Turkish names keep the dot on their i', () => {
  const home = allStockClubs[0], turkish = { id: 'x', name: 'x', city: 'İzmir sahili' };
  assert.equal(arenaLettering({ ...home, name: 'Rook Town Rockets', city: 'Rook Town' }, 'BSBL'), 'ROOK TOWN');
  assert.equal(arenaLettering(turkish, 'TSL'), 'İZMİR SAHİLİ');
  assert.ok(allStockClubs.filter(club => leagueForClub(club.id) === 'TSL' && /i/.test(clubArena(club))).every(club => arenaLettering(club, 'TSL').includes('İ')));
});
