import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, esbuild: { jsx: 'automatic' },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const load = path => server.ssrLoadModule('/src/' + path);
const { allStockClubs, leagueForClub, leagueKeys } = await load('data/competitions.ts');
const { sponsorFor, sponsors } = await load('data/sponsors.ts');
const { courtPartners, kitPartners, kitSpots, partnersOnWood, spotsFor } = await load('game/kitPlacement.ts');
const deals = await load('game/sponsorDeals.ts');
const { openingArena, closeArenaNight, validArena } = await load('game/arenaOperations.ts');
const { CourtFloor } = await load('components/CourtFloor.tsx');
const { ClubKits } = await load('components/ClubKits.tsx');
const { PartnersPanel } = await load('components/PartnersPanel.tsx');
const { PartnerDealsContext } = await load('components/partnerDeals.ts');

const club = allStockClubs.find(({ id }) => id === 'bristol-breakers');
const market = (more = {}) => ({ seed: 77, season: 1, clubId: club.id, competition: 'BSBL', seats: 2000, reputation: 70, played: 0, total: 24, ...more });
const inLeague = competition => market({ competition, clubId: allStockClubs.find(({ id }) => leagueForClub(id) === competition).id });
const home = { id: 'g1', homeTeamId: club.id };

test('a league only ever offers the places its rules allow, and always a shirt that is unsold', () => {
  for (const league of leagueKeys) for (let seed = 0; seed < 60; seed++) for (const played of [0, 6, 12, 18]) {
    const place = { ...inLeague(league), seed, played }, offers = deals.offersFor(undefined, place), allowed = spotsFor(league);
    assert.equal(offers.length, 3);
    assert.equal(new Set(offers.map(({ sponsor }) => sponsor)).size, 3);
    assert.equal(new Set(offers.map(({ spot }) => spot)).size, 3);
    assert.ok(offers.every(({ spot }) => allowed.includes(spot)), league);
    assert.ok(offers.some(({ spot }) => spot === kitSpots(league)[0]), league);
    for (const { signing, perGame, winBonus, seasons } of offers) assert.ok([signing, perGame, winBonus].every(Number.isSafeInteger) && signing > 0 && perGame > 0 && winBonus >= 0 && seasons >= 1 && seasons <= 3);
    assert.deepEqual(deals.offersFor(undefined, place), offers, 'the same moment gives the same offers');
  }
  assert.ok(!spotsFor('NABL').includes('centre') && !spotsFor('NABL').includes('front') && spotsFor('NABL').includes('apron'));
  assert.deepEqual(kitSpots('college'), []);
});

test('every place in every league is asked for sooner or later', () => {
  for (const league of leagueKeys) {
    const seen = new Set();
    for (let seed = 0; seed < 400; seed++) for (const { spot } of deals.offersFor(undefined, { ...inLeague(league), seed })) seen.add(spot);
    assert.deepEqual([...seen].sort(), [...spotsFor(league)].sort(), league);
  }
});

test('signing pays once, takes the place at once, and never brings another company in the same round', () => {
  const start = { ...openingArena() }, offers = deals.offersFor(undefined, market()), [first, second, third] = offers;
  const signed = deals.signOffer(start, market(), first.id);
  assert.equal(signed.balance, start.balance + first.signing);
  assert.deepEqual(deals.heldSpots(signed.partners, 1), { [first.spot]: first.sponsor });
  assert.deepEqual(deals.offersFor(signed.partners, market()), [second, third], 'the others stay as they were');
  assert.equal(deals.signOffer(signed, market(), first.id), signed, 'a second press changes nothing');
  assert.equal(deals.signOffer(signed, market({ season: 2 }), second.id), signed, 'an old offer cannot be signed later');
  const declined = deals.declineOffer(signed, market(), second.id);
  assert.deepEqual(deals.offersFor(declined.partners, market()), [third]);
  assert.equal(declined.balance, signed.balance);
  // The next round never offers a place that is taken.
  for (let seed = 0; seed < 80; seed++) {
    const at = market({ seed }), [one] = deals.offersFor(undefined, at), sold = deals.signOffer(start, at, one.id);
    assert.ok(deals.offersFor(sold.partners, { ...at, played: 6 }).every(({ spot }) => spot !== one.spot));
  }
  assert.deepEqual(deals.offersFor(undefined, market({ played: 24 })), [], 'nobody calls once the season is over');
});

test('asking for more can go three ways, and only once', () => {
  const seen = {};
  for (let seed = 0; seed < 300; seed++) {
    const at = market({ seed }), start = openingArena(), [offer] = deals.offersFor(undefined, at), asked = deals.askForMore(start, at, offer.id), answer = asked.partners.answers[offer.id];
    seen[answer] = (seen[answer] ?? 0) + 1;
    assert.equal(asked.balance, start.balance);
    assert.equal(deals.askForMore(asked, at, offer.id), asked);
    const now = deals.offersFor(asked.partners, at).find(({ id }) => id === offer.id);
    if (answer === 'walked') assert.equal(now, undefined);
    else if (answer === 'firm') assert.deepEqual(now, offer);
    else { assert.ok(now.perGame > offer.perGame && now.signing > offer.signing); assert.equal(deals.signOffer(asked, at, offer.id).balance, start.balance + now.signing); }
  }
  assert.ok(seen.improved > 90 && seen.firm > 60 && seen.walked > 25, JSON.stringify(seen));
});

test('partners pay for each home game exactly once, more for a win, and stop when the deal ends', () => {
  const at = market(), deal = { id: '1-0-x', sponsor: 'overtime', spot: 'replays', signing: 100, perGame: 400, winBonus: 250, from: 1, until: 2 };
  const plain = { ...openingArena() }, sold = { ...plain, partners: { deals: [deal], answers: {} } };
  const night = (arena, won, season = 1, id = 'g1') => closeArenaNight(arena, { ...home, id }, season, club, 'BSBL', 5, 1500, won);
  assert.equal(night(sold, false).balance - night(plain, false).balance, 400);
  assert.equal(night(sold, true).balance - night(plain, true).balance, 650);
  assert.equal(night(sold, true).last.partners, 650);
  assert.equal(night(plain, true).last.partners, undefined);
  const once = night(sold, true);
  assert.equal(night(once, true), once, 'the same game never pays twice');
  assert.ok(validArena(once));
  assert.equal(night(sold, true, 3).last.partners, undefined, 'a deal that has run out pays nothing');
  assert.deepEqual(deals.heldSpots(sold.partners, 3), {});
  // Leaving early costs six games, only if the club can pay.
  const left = deals.endDeal(sold, at, deal.id);
  assert.equal(left.balance, sold.balance - 2400);
  assert.deepEqual(deals.heldSpots(left.partners, 1), {});
  assert.equal(deals.endDeal(left, at, deal.id), left);
  assert.equal(deals.endDeal({ ...sold, balance: 2399 }, at, deal.id).balance, 2399);
  assert.ok(deals.offersFor(left.partners, at).every(({ spot }) => spot !== 'replays'), 'the freed place waits for the next round');
});

test('a signed logo is drawn in the place the company asked for, and nowhere else', () => {
  const floor = (competition, held, level = 3) => [...renderToStaticMarkup(createElement(CourtFloor, { home: club, competition, held, level })).matchAll(/data-partner="([^"]+)"/g)].map(([, name]) => name.replaceAll('&amp;', '&'));
  const kit = (league, held) => [...renderToStaticMarkup(createElement(PartnerDealsContext.Provider, { value: { clubs: { [club.id]: held } } }, createElement(ClubKits, { team: club, league })))
    .matchAll(/data-placement="(\w+)"[^>]*>(?:<rect[^>]*>(?:<\/rect>)?)?<image href="([^"]+)"/g)].map(([, at, art]) => [at, art]);
  for (const [sponsor, name] of sponsors) {
    assert.deepEqual(floor('BSBL', { centre: sponsor }).filter(one => one === name).length, 2);
    assert.deepEqual(floor('BSBL', { corners: sponsor }).map(one => one === name), [false, false, true, true]);
    assert.deepEqual(floor('NABL', { apron: sponsor }), [name, name, name, name]);
    // On bare boards only a company with a contract has its logo down.
    assert.deepEqual([floor('BSBL', { centre: sponsor }, 1), floor('BSBL', { corners: sponsor }, 1), floor('NABL', { apron: sponsor }, 1), floor('BSBL', {}, 1)], [[name, name], [name, name], [name, name, name, name], []]);
    // A place on the shirt does not put the company on the floor as well.
    assert.ok(!floor('BSBL', { front: sponsor, boards: sponsor }).includes(name));
    const art = sponsorFor(club.id, sponsor).artwork;
    assert.deepEqual(kit('BSBL', { front: sponsor }), Array(3).fill(['front', art]));
    assert.ok(kit('BSBL', { leg: sponsor }).filter(([at, one]) => at === 'leg' && one === art).length === 3);
    assert.deepEqual(kit('NABL', { front: sponsor, badge: sponsor }), Array(3).fill(['badge', art]), 'the rules still win');
    for (const spot of ['boards', 'table', 'baskets', 'banners']) {
      const shown = courtPartners(club, 'BSBL', false, { [spot]: sponsor });
      assert.ok(shown[spot].every(one => one.name === name));
      assert.ok(Object.entries(shown).every(([at, all]) => at === spot || all.every(one => one.name !== name)), spot);
    }
    assert.ok(courtPartners(club, 'BSBL', true, { centre: sponsor }).centre.every(one => one.name === sponsorFor('BSBL').name), 'a neutral court belongs to the league');
  }
  assert.equal(kitPartners({ ...club, kit: { ...club.kit, sponsor: 'none' } }, 'BSBL', { front: 'overtime' })[0].name, 'Overtime Cable', 'a contract beats a plain shirt');
  assert.ok(partnersOnWood('BSBL'));
  // Even a club that has sold everything still has partners to draw.
  const everything = Object.fromEntries(spotsFor('BSBL').map((spot, i) => [spot, sponsors[i % sponsors.length][0]]));
  assert.ok(Object.values(courtPartners(club, 'BSBL', false, everything)).flat().every(Boolean));
});

test('a long history forgets finished deals only', () => {
  const at = market();
  const old = Array.from({ length: 60 }, (_, i) => ({ id: `0-${i}-x`, sponsor: 'overtime', spot: 'banners', signing: 10, perGame: 10, winBonus: 0, from: 1, until: 1, ended: { season: 1, round: 0 } }));
  const lasting = { ...old[0], id: '0-first', spot: 'table', until: 3, ended: undefined };
  const book = { deals: [lasting, ...old], answers: {} }, [offer] = deals.offersFor(book, at);
  const { partners } = deals.signOffer({ ...openingArena(), partners: book }, at, offer.id);
  assert.equal(partners.deals.length, 40);
  assert.equal(partners.deals[0].id, '0-first');
  assert.equal(partners.deals.at(-1).id, offer.id);
});

test('a saved book keeps every sound deal and drops only broken ones', () => {
  const good = { id: '1-0-a', sponsor: 'overtime', spot: 'boards', signing: 10, perGame: 20, winBonus: 0, from: 1, until: 3 };
  const kept = deals.normalisePartners({ deals: [good, { ...good }, { ...good, id: 'b', sponsor: 'nobody' }, { ...good, id: 'c', spot: 'roof' }, { ...good, id: 'd', perGame: -1 },
    { ...good, id: 'e', until: 9 }, null, { ...good, id: 'f', ended: { season: 1, round: 2 } }], answers: { x: 'firm', y: 'maybe' } });
  assert.deepEqual(kept.deals.map(({ id }) => id), ['1-0-a', 'f']);
  assert.deepEqual(kept.answers, { x: 'firm' });
  assert.equal(deals.normalisePartners(undefined), undefined);
  assert.deepEqual(deals.normalisePartners({}), { deals: [], answers: {} });
});

test('the panel says who wants what, for how much, and shows it in place', () => {
  const at = market(), offers = deals.offersFor(undefined, at), money = amount => '£' + amount;
  const page = renderToStaticMarkup(createElement(PartnersPanel, { team: club, market: at, balance: 85000, locked: false, money, update: () => {} })).replaceAll('&#x27;', "'").replaceAll('&amp;', '&');
  for (const offer of offers) {
    assert.ok(page.includes(deals.requestLine(offer)));
    assert.ok(page.includes('£' + offer.signing) && page.includes('£' + offer.perGame));
    assert.ok(page.includes(`class="partner-picture${['boards', 'table', 'baskets', 'banners'].includes(offer.spot) ? ' partner-hall' : ''}" data-spot="${offer.spot}"`), offer.spot);
  }
  assert.ok(page.includes('No company has bought a place yet.'));
});
