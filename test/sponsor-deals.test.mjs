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
  // Existing agreed expiry remains binding. No cancellation or replacement before it expires.
  const left = deals.endDeal(sold, at, deal.id);
  assert.equal(left,sold);
  assert.equal(deals.endDeal({ ...sold, balance: 2399 }, at, deal.id).balance,2399);
  assert.ok(deals.offersFor(left.partners, at).every(({ spot }) => spot !== 'replays'));
  assert.ok(deals.offersFor(left.partners, market({season:3})).some(o=>o.spot==='replays'&&o.sponsor===deal.sponsor), 'expired partner gets renewal opportunity');
});

test('a signed logo is drawn in the place the company asked for, and nowhere else', () => {
  const floor = (competition, held) => [...renderToStaticMarkup(createElement(CourtFloor, { home: club, competition, held })).matchAll(/data-partner="([^"]+)"/g)].map(([, name]) => name.replaceAll('&amp;', '&'));
  const kit = (league, held) => [...renderToStaticMarkup(createElement(PartnerDealsContext.Provider, { value: { clubs: { [club.id]: held } } }, createElement(ClubKits, { team: club, league })))
    .matchAll(/data-placement="(\w+)"[^>]*>(?:<rect[^>]*>(?:<\/rect>)?)?<image href="([^"]+)"/g)].map(([, at, art]) => [at, art]);
  for (const [sponsor, name] of sponsors) {
    assert.deepEqual(floor('BSBL', { centre: sponsor }).filter(one => one === name).length, 2);
    assert.deepEqual(floor('BSBL', { corners: sponsor }).map(one => one === name), [false, false, true, true]);
    assert.deepEqual(floor('NABL', { apron: sponsor }), [name, name, name, name]);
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

test('a dated counteroffer is pending across reload, pays nothing, and becomes a deterministic reply only on due date',()=>{
  const at=market({today:20700}),start=openingArena(),[offer,...others]=deals.offersFor(undefined,at);
  const pending=deals.askForMore(start,at,offer.id), row=pending.partners.negotiations[0];
  assert.equal(pending.balance,start.balance);assert.deepEqual(deals.heldSpots(pending.partners,1),{});
  assert.ok(row.dueDay>=at.today+2&&row.dueDay<=at.today+4);assert.equal(row.reply,undefined);
  assert.deepEqual(deals.offersFor(pending.partners,at),others);
  assert.equal(deals.askForMore(pending,at,offer.id),pending);assert.equal(deals.signOffer(pending,at,offer.id),pending);
  const restored=deals.normalisePartners(JSON.parse(JSON.stringify(pending.partners)));
  assert.deepEqual(restored,pending.partners);assert.equal(deals.settleSponsorNegotiations(restored,{...at,today:row.dueDay-1}),restored);
  const settled=deals.settleSponsorNegotiations(restored,{...at,today:row.dueDay});
  const reply=settled.negotiations[0].reply;
  assert.ok(['improved','firm','walked'].includes(reply));assert.equal(deals.settleSponsorNegotiations(settled,{...at,today:row.dueDay}),settled);
  assert.equal(deals.settleSponsorNegotiations(restored,{...at,today:row.dueDay,reputation:5}).negotiations[0].reply,reply,'captured reputation remains fixed');
  assert.equal(deals.partnerIncome(settled,1,true),0);
  const replied={...pending,partners:settled}, now={...at,today:row.dueDay};
  const returned=deals.offersFor(settled,now).find(o=>o.id===offer.id);
  if(reply==='walked')assert.equal(returned,undefined);
  else{
    assert.ok(returned);assert.equal(returned.signing,reply==='firm'?offer.signing:Math.max(10,Math.round(offer.signing*1.15/10)*10));
    const signed=deals.signOffer(replied,now,offer.id);
    assert.equal(signed.balance,start.balance+returned.signing);
    assert.equal(signed.partners.negotiations[0].closed,'accepted');
    assert.equal(deals.signOffer(signed,now,offer.id),signed);
  }
});
test('dated replies survive market refresh, reserve place, expire without auto-sign, and reject malformed saved records',()=>{
  let got=false;
  for(let seed=0;seed<60;seed++){
    const at=market({today:20700,played:5,seed}),start=openingArena(),[offer]=deals.offersFor(undefined,at);
    const pending=deals.askForMore(start,at,offer.id);
    const row=pending.partners.negotiations[0],refresh={...at,today:row.dueDay,played:6,seats:9000,reputation:99};
    assert.ok(deals.offersFor(pending.partners,refresh).every(o=>o.id!==offer.id&&o.spot!==offer.spot&&o.sponsor!==offer.sponsor));
    const book=deals.settleSponsorNegotiations(pending.partners,refresh);
    if(book.negotiations[0].reply==='walked')continue;
    got=true;
    const returned=deals.offersFor(book,refresh).find(o=>o.id===offer.id);
    assert.ok(returned);
    assert.ok(returned.signing===offer.signing||returned.signing===Math.round(offer.signing*1.15/10)*10);
    const late={...refresh,today:row.expiresDay+1};
    const expired=deals.settleSponsorNegotiations(book,late);
    assert.equal(expired.negotiations[0].closed,'expired');
    assert.equal(deals.partnerIncome(expired,1,true),0);
    assert.equal(deals.offersFor(expired,late).some(o=>o.id===offer.id),false);
    const withBook={...pending,partners:book},declined=deals.declineOffer(withBook,refresh,offer.id);
    assert.equal(declined.partners.negotiations[0].closed,'declined');assert.equal(declined.balance,start.balance);
    assert.equal(deals.signOffer(declined,refresh,offer.id),declined);
    const bad={...row,dueDay:row.sentDay-1};
    assert.equal(deals.normalisePartners({deals:[],answers:{},negotiations:[bad]}).negotiations,undefined);
    break;
  }
  assert.ok(got);
});


test('late uniform and floor deals include at least one full future season; fixed expiry and payment survive reload',()=>{
  for(const played of [0,1,6,18,23]) {
    for (let seed=0;seed<20;seed++) {
      const at=market({played,seed,today:20700+played*7}), start=openingArena();
      for(const offer of deals.offersFor(undefined,at)) {
        const signed=deals.signOffer(start,at,offer.id), row=signed.partners.deals[0], fixed=deals.fullSeasonPlacement(offer.spot);
        assert.equal(row.until,at.season+offer.seasons-1+(fixed&&played>0?1:0));
        assert.deepEqual(row.agreed,{version:1,seasons:offer.seasons,gamesPlayed:played,signedDay:at.today});
        const restored=deals.normalisePartners(JSON.parse(JSON.stringify(signed.partners)));
        assert.deepEqual(restored,signed.partners);
        const end=market({season:row.until,played:0});
        assert.equal(deals.endDeal(signed,end,row.id),signed);
        assert.equal(deals.heldSpots(restored,row.until)[row.spot],row.sponsor);
        assert.ok(!deals.offersFor(restored,end).some(o=>o.spot===row.spot));
        assert.equal(deals.partnerIncome(restored,row.until,false),row.perGame);
        assert.equal(deals.partnerIncome(restored,row.until+1,true),0);
        assert.equal(deals.heldSpots(restored,row.until+1)[row.spot],undefined);
      }
    }
  }
});

test('a delayed counteroffer crosses first game and keeps quoted seasons and price; minimum runs a full season after signing',()=>{
  for(let seed=0;seed<100;seed++) {
    const at=market({seed,today:20700}),start=openingArena();
    const offer=deals.offersFor(undefined,at).find(o=>o.spot==='front');
    const asked=deals.askForMore(start,at,offer.id),row=asked.partners.negotiations[0];
    const next={...at,played:1,today:row.dueDay,attendance:1800,reputation:90};
    const book=deals.settleSponsorNegotiations(asked.partners,next);
    const returned=deals.offersFor(book,next).find(o=>o.id===offer.id);
    if(!returned)continue;
    assert.equal(returned.seasons,offer.seasons);
    assert.equal(returned.signing,book.negotiations[0].reply==='firm'?offer.signing:Math.max(10,Math.round(offer.signing*1.15/10)*10));
    const signed=deals.signOffer({...asked,partners:book},next,offer.id);
    assert.equal(signed.partners.deals[0].until,offer.seasons+1);
    assert.equal(signed.balance,asked.balance+returned.signing);
    assert.equal(deals.signOffer(signed,next,offer.id),signed);
    return;
  }
  assert.fail('no returning negotiation');
});

test('previously signed legacy terms and ended history retain their dates and amounts; malformed new durations are rejected',()=>{
  const old={id:'1-old',sponsor:'bankshot',spot:'front',from:1,until:1,signing:100,perGame:120,winBonus:10};
  const at=market({played:12,today:20800}),offer=deals.offersFor(undefined,at).find(o=>o.spot==='front');
  const newDeal=deals.signOffer(openingArena(),at,offer.id).partners.deals[0];
  const malformed={...newDeal,id:'invalid',until:newDeal.from};
  const priorEnded={...old,id:'ended',spot:'leg',ended:{season:1,round:0}};
  const book=deals.normalisePartners({deals:[old,priorEnded,newDeal,malformed],answers:{}});
  assert.deepEqual(book.deals,[old,priorEnded,newDeal]);
  const unchanged={...openingArena(),partners:book};
  assert.equal(deals.endDeal(unchanged,market(),old.id),unchanged);
  assert.equal(deals.heldSpots({deals:[old,priorEnded],answers:{}},1).front,'bankshot');
  assert.equal(deals.heldSpots({deals:[old,priorEnded],answers:{}},2).front,undefined);
  // Imported overlapping rows cannot duplicate income or visual ownership of one slot.
  assert.equal(deals.partnerIncome({deals:[old,{...old,id:'duplicate-spot',sponsor:'away-fare'}],answers:{}},1,false),120);
});

test('season value scales by actual audience, placement and league prestige, without retroactive repricing',()=>{
  const price=o=>o.signing+o.perGame*12;
  const at=market({seats:2000,attendance:1000,reputation:60}),first=deals.offersFor(undefined,at).find(o=>o.spot==='front');
  const same=p=>deals.offersFor(undefined,{...at,...p}).find(o=>o.id===first.id);
  assert.ok(price(first)>=500&&price(first)<10000);
  assert.ok(price(same({attendance:1800}))>price(first));
  assert.equal(price(same({seats:5000})),price(first),'empty seats alone do not increase a known audience');
  assert.ok(price(same({reputation:85}))>price(first));
  const major=market({competition:'NABL',seats:20000,attendance:16000,reputation:85,total:82});
  const pro=deals.offersFor(undefined,major).find(o=>o.spot==='badge');
  assert.ok(pro.signing+41*pro.perGame>price(first)*10);
  assert.ok(pro.signing+41*pro.perGame<=2001000);
  const signed=deals.signOffer(openingArena(),at,first.id);
  assert.equal(deals.partnerIncome(signed.partners,at.season,false),first.perGame);
  assert.deepEqual(deals.heldSpots(signed.partners,at.season),{front:first.sponsor});
});
