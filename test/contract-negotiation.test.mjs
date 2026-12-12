import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (f) => vite.ssrLoadModule('/src/game/' + f + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { contractEmail, contractOfferPreview, contractTargets, makeContractOffer, confirmContractOffer, visibleContractReply } = await mod('contractNegotiation');
const { establishMarketBaseline, releaseToMarket } = await mod('freeAgentMarket');
const { projectOffseasonRoster } = await mod('contractOffseason');
const { lockRosterContracts } = await mod('contracts');
const { clearUnansweredBids } = await mod('rivalMarket');
const { applyPostGameCondition } = await mod('playerCondition');
const { createDefaultRotation } = await mod('rotation');
const stock = lockRosterContracts(teams[0]);
const history = establishMarketBaseline(createEmptyCareerHistory(), stock);
const context = { team: stock, clubs: teams, history, clock: { season: 1, clubGamesPlayed: 0, day: 0 }, offseason: false };
const release = releaseToMarket(stock, history, 'bristol-6');
const legal = { ...context, ...release };
const target = 'fa-4';
const terms = { annualWage: 59000, yearsRemaining: 2, promisedMinutes: 18 };
const restore = (x) => JSON.parse(JSON.stringify(x));

test('offer packages affect player choice; wages, term and playing time go through the same budget check', () => {
  const one = contractOfferPreview(legal, target, { ...terms, yearsRemaining: 1, promisedMinutes: 8 });
  const long = contractOfferPreview(legal, target, { ...terms, yearsRemaining: 3, promisedMinutes: 28 });
  assert.ok(one.required > long.required);
  assert.equal(makeContractOffer(legal, target, { ...terms, annualWage: 999000 }), null);
  for (const bad of [{ yearsRemaining: 9 }, { promisedMinutes: 100 }, { annualWage: NaN }, { annualWage: 60001 }]) {
    assert.equal(makeContractOffer(legal, target, { ...terms, ...bad }), null);
  }
  assert.equal(makeContractOffer({ ...legal, blocked: true }, target, terms), null);
});

test('a saved counter can be accepted on revised terms, but only after a reply and final confirmation', () => {
  const offer = makeContractOffer(legal, target, terms);
  assert.equal(offer.contractOffer.reply.kind, 'counter');
  const pending = { ...legal, history: restore(offer) };
  assert.equal(visibleContractReply(pending.history.contractOffer, pending.clock), false);
  assert.equal(contractEmail(pending.history, pending.team, pending.clock), undefined);
  assert.equal(confirmContractOffer(pending), null);
  pending.clock = { ...pending.clock, day: 1 };
  assert.equal(contractEmail(pending.history, pending.team, pending.clock).subject, 'Contract counteroffer');
  assert.equal(confirmContractOffer(pending), null);
  const revised = pending.history.contractOffer.reply.terms;
  revised.promisedMinutes = 28;
  const response = makeContractOffer(pending, target, revised);
  const agreed = { ...pending, history: restore(response), clock: { ...pending.clock, day: 2 } };
  assert.equal(contractEmail(agreed.history, agreed.team, agreed.clock).subject, 'Contract terms accepted');
  const signed = confirmContractOffer(agreed);
  const player = signed.team.roster.find(({ id }) => id === target);
  for (const [key, value] of Object.entries(revised)) assert.equal(player.contract[key], value);
  assert.equal(player.plannedMinutes, 28);
  assert.equal(contractTargets({ ...agreed, ...signed }).some(({ player }) => player.id === target), false);
  assert.equal(confirmContractOffer({ ...agreed, ...signed }), null);
  const rotation = createDefaultRotation(signed.team).map((row) => row.playerId === target ? { ...row, minutes: 12 } : row);
  const conditions = applyPostGameCondition(signed.team, rotation, 'Balanced');
  assert.ok(conditions.changes.find(({ playerId }) => playerId === target).moraleChange < 0);
});

test('an offseason promise starts on the agreed terms next season, with no current wages', () => {
  const offseason = { ...legal, offseason: true };
  const result = makeContractOffer(offseason, target, { annualWage: 75000, yearsRemaining: 3, promisedMinutes: 18 });
  assert.equal(result.contractOffer.reply.kind, 'accept');
  const signed = confirmContractOffer({ ...offseason, history: result });
  const thisYear = signed.team.roster.find(({ id }) => id === target);
  assert.equal(thisYear.contract.annualWage, 0);
  const next = projectOffseasonRoster(signed.team).team.roster.find(({ id }) => id === target);
  assert.equal(next.contract.annualWage, 75000);
  assert.equal(next.contract.yearsRemaining, 3);
  assert.equal(next.contract.promisedMinutes, 18);
});

test('a real rival offer can close the market before confirmation, and no player is duplicated', () => {
  const rivalTarget = 'bristol-9';
  const release = releaseToMarket(stock, history, rivalTarget);
  const market = { ...context, ...release };
  const preview = contractOfferPreview(market, rivalTarget, { annualWage: 55000, yearsRemaining: 1, promisedMinutes: 8 });
  assert.ok(preview.rival);
  const long = contractOfferPreview(market, rivalTarget, { annualWage: 55000, yearsRemaining: 2, promisedMinutes: 28 });
  assert.ok(long.required < preview.required);
  const book = makeContractOffer(market, rivalTarget, { yearsRemaining: 2, promisedMinutes: 28, annualWage: long.required });
  assert.equal(book.contractOffer.reply.kind, 'accept');
  const after = clearUnansweredBids(book, market.team, teams, 1);
  assert.ok(after.rivalSignings.some(({ player }) => player.id === rivalTarget));
  const skipped = { ...market, history: after, clock: { ...market.clock, clubGamesPlayed: 1 } };
  assert.equal(contractEmail(skipped.history, skipped.team, skipped.clock).subject, 'Contract offer expired');
  assert.equal(confirmContractOffer(skipped), null);
});
