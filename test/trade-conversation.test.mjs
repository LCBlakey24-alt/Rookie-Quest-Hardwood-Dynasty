import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (file) => vite.ssrLoadModule('/src/game/' + file + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { competitions, leagueKeys } = await vite.ssrLoadModule('/src/data/competitions.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { submitClubTrade, confirmClubTrade, requestTradeScout, requestTradeMedical, withdrawClubTrade, tradeWindowOpen, tradeEmail, tradeDeadlineRound, tradeClockLabel } = await mod('clubTrades');
const { tradeConversation } = await mod('tradeConversation');
const { lockRosterContracts } = await mod('contracts');
const { establishMarketBaseline } = await mod('freeAgentMarket');

const team = lockRosterContracts(teams[0]);
const rival = teams.find(({ name }) => name === 'Glasgow Giants');
const terms = { outgoingId: 'bristol-1', incomingId: 'glasgow-8', rivalId: rival.id };
const clock = { season: 1, clubGamesPlayed: 0, day: 0 };
const tuesday = { ...clock, day: 1 };
const reviewers = { scout: { name: 'Jalen Reece', ability: 90 }, medic: { name: 'Elsie Medical', ability: 80 } };
const hiddenInjury = { type: 'Private knee test', severity: 'Minor', gamesRemaining: 3 };
const base = (club = team) => ({ team: club, clubs: teams.map((c) => c.id === club.id ? club : c), history: createEmptyCareerHistory(), clock, round: 1, reviewers });
const open = base();
const kinds = (thread) => thread.actions.map(({ kind }) => kind);
const action = (thread, kind) => thread.actions.find((a) => a.kind === kind);
const roundTrip = (value) => JSON.parse(JSON.stringify(value));

function acceptedOffer(context) {
  for (const club of context.clubs.filter(({ id }) => id !== context.team.id)) for (const incoming of club.roster) for (const outgoing of context.team.roster) {
    const history = submitClubTrade(context, { rivalId: club.id, incomingId: incoming.id, outgoingId: outgoing.id });
    if (history?.clubTradeOffer?.reply.kind === 'accept') return { ...context, history, clock: tuesday };
  }
  return null;
}

function medicalCase(desired) {
  for (const club of teams.filter(({ id }) => id !== team.id)) for (const incoming of club.roster) for (const outgoing of team.roster) {
    const offer = submitClubTrade(open, { rivalId: club.id, incomingId: incoming.id, outgoingId: outgoing.id });
    if (offer?.clubTradeOffer?.reply.kind !== 'accept') continue;
    const context = { ...open, history: offer, clock: tuesday, currentInjury: () => desired === 'failed' ? hiddenInjury : null };
    const reviewed = requestTradeMedical(context, offer.clubTradeOffer.number);
    if (reviewed?.clubTradeOffer.medical?.kind === desired) return { context, reviewed };
  }
  assert.fail('no eligible seeded medical case for ' + desired);
}

test('one dated conversation carries an offer from the first message to a single registered outcome', () => {
  const sent = submitClubTrade(open, terms);
  const waiting = tradeConversation({ ...open, history: sent });
  assert.equal(waiting.status, 'awaiting-reply');
  assert.deepEqual(waiting.entries.map(({ id }) => id), ['offer']);
  assert.equal(waiting.entries[0].when, 'Season 1 · Week 1 · Monday');
  assert.deepEqual(kinds(waiting), ['review', 'withdraw']);

  const { context, reviewed } = medicalCase('cleared');
  const number = context.history.clubTradeOffer.number;
  const agreed = tradeConversation(context);
  assert.equal(agreed.status, 'agreed-unconfirmed');
  assert.deepEqual(kinds(agreed), ['review', 'request-scout', 'request-medical', 'confirm', 'withdraw']);
  assert.match(action(agreed, 'confirm').reason, /No medical on file/);
  const scouted = requestTradeScout({ ...context, history: reviewed }, number);
  const thread = tradeConversation({ ...context, history: scouted });
  assert.deepEqual(thread.entries.map(({ id, standing }) => `${id}:${standing}`),
    ['offer:fact', 'reply:decision', 'claim:claim', 'scout:opinion', 'medical-0:assessment']);
  assert.equal(thread.entries.find(({ id }) => id === 'scout').author, 'Jalen Reece');
  assert.equal(thread.entries.find(({ id }) => id === 'medical-0').author, 'Elsie Medical');
  assert.match(thread.entries.find(({ id }) => id === 'claim').text, /Not independently verified/);
  assert.deepEqual(kinds(thread), ['review', 'confirm', 'withdraw']);
  assert.equal(action(thread, 'confirm').enabled, true);

  const done = confirmClubTrade({ ...context, history: scouted }, number);
  assert.ok(done);
  const saved = roundTrip(done);
  const final = tradeConversation({ ...context, team: saved.team, history: saved.history });
  assert.equal(final.status, 'completed');
  assert.equal(final.entries.filter(({ id }) => id === 'outcome').length, 1);
  assert.equal(final.entries.at(-1).when, 'Season 1 · Week 1 · Tuesday');
  assert.deepEqual(final.actions, []);
  assert.deepEqual(tradeConversation({ ...context, team: saved.team, history: roundTrip(saved.history), clock: { ...tuesday, clubGamesPlayed: 3 } }).entries.map(({ outOfDate }) => outOfDate), Array(7).fill(undefined));
  assert.deepEqual(final.entries.slice(-2).map(({ id, author }) => `${id}:${author}`), ['confirm:You', 'outcome:League office']);
});

test('trade messages read as emails and every reply button says what it will send', () => {
  const sent = submitClubTrade(open, terms);
  const [offer] = tradeConversation({ ...open, history: sent }).entries;
  assert.match(offer.email.greeting, /^Hi \w+,$/);
  assert.equal(offer.email.signoff[0], 'Regards,');
  assert.equal(offer.email.signoff.at(-1), team.name);
  assert.match(offer.email.to, /Glasgow Giants/);
  const { context } = medicalCase('cleared');
  const agreed = tradeConversation(context);
  assert.match(action(agreed, 'confirm').draft, /\S/);
  assert.match(action(agreed, 'withdraw').draft, /\S/);
  for (const entry of agreed.entries) assert.ok(entry.email.greeting && entry.email.signoff.length, entry.id);
});

test('a double click cannot complete the swap twice, and an old message cannot act on its replacement', () => {
  const { context } = medicalCase('cleared');
  const number = context.history.clubTradeOffer.number;
  const first = confirmClubTrade(context, number);
  assert.ok(first);
  assert.equal(confirmClubTrade({ ...context, team: first.team, history: first.history }, number), null);
  assert.equal(first.history.completedClubTrades.length, 1);
  assert.equal(confirmClubTrade(context, number + 1), null);
  assert.equal(requestTradeScout(context, number + 1), null);
  assert.equal(requestTradeMedical(context, number + 1), null);
  assert.equal(withdrawClubTrade(context.history, tuesday, number + 1), context.history);
});

test('a refusal closes the offer without a diagnosis and a failed medical cannot be confirmed', () => {
  const refusal = medicalCase('refused');
  const refused = tradeConversation({ ...refusal.context, history: refusal.reviewed });
  assert.equal(refused.status, 'rival-withdrew');
  assert.deepEqual(refused.actions, []);
  const inspection = refused.entries.find(({ role }) => role === 'Medical');
  assert.match(inspection.text, /Inspection refused.*No fitness conclusion/);
  assert.doesNotMatch(inspection.text, /Not cleared|Cleared for/);
  assert.equal(refused.entries.at(-1).id, 'outcome');

  const failed = medicalCase('failed');
  const thread = tradeConversation({ ...failed.context, history: failed.reviewed });
  assert.equal(action(thread, 'confirm').enabled, false);
  assert.match(action(thread, 'confirm').reason, /did not clear/);
  assert.equal(action(thread, 'request-medical'), undefined);
  assert.equal(action(thread, 'withdraw').enabled, true);
  for (const reviewed of [failed.reviewed, refusal.reviewed]) {
    assert.doesNotMatch(JSON.stringify(tradeConversation({ ...failed.context, history: reviewed })), /Private knee test|gamesRemaining/);
  }
});

test('a stale clearance stays in the history marked out of date and blocks confirmation until re-examined', () => {
  const { context, reviewed } = medicalCase('cleared');
  const later = { ...tuesday, clubGamesPlayed: 1, day: 0 };
  const stale = tradeConversation({ ...context, history: roundTrip(reviewed), clock: later });
  const old = stale.entries.find(({ role }) => role === 'Medical');
  assert.equal(old.outOfDate, true);
  assert.match(old.text, /no longer applies/);
  assert.equal(action(stale, 'confirm').enabled, false);
  assert.match(action(stale, 'confirm').reason, /out of date/);
  assert.equal(action(stale, 'request-medical').enabled, true);
  assert.equal(confirmClubTrade({ ...context, history: reviewed, clock: later }), null);

  const renewed = requestTradeMedical({ ...context, history: reviewed, clock: later }, reviewed.clubTradeOffer.number);
  assert.ok(renewed);
  assert.equal(renewed.clubTradeOffer.medicalHistory.length, 1);
  const thread = tradeConversation({ ...context, history: roundTrip(renewed), clock: later });
  const medicals = thread.entries.filter(({ role }) => role === 'Medical');
  assert.deepEqual(medicals.map(({ outOfDate }) => outOfDate ?? false), [true, false]);
  assert.deepEqual(medicals.map(({ when }) => when), ['Season 1 · Week 1 · Tuesday', 'Season 1 · Week 2 · Monday']);
  if (renewed.clubTradeOffer.medical.kind === 'cleared') assert.equal(action(thread, 'confirm').enabled, true);
});

test('walking away is recorded once, survives reload, and frees the GM to make a different offer', () => {
  const sent = submitClubTrade(open, terms);
  const number = sent.clubTradeOffer.number;
  const walked = withdrawClubTrade(sent, clock, number);
  assert.equal(walked.clubTradeOffer.closed, 'withdrawn');
  assert.deepEqual(walked.clubTradeOffer.closedAt, clock);
  assert.equal(withdrawClubTrade(walked, tuesday, number), walked);
  const thread = tradeConversation({ ...open, history: roundTrip(walked) });
  assert.equal(thread.status, 'withdrawn');
  assert.deepEqual(thread.actions, []);
  assert.match(thread.entries.at(-1).text, /walked away/);
  assert.equal(tradeEmail(walked, tuesday), undefined);
  assert.equal(submitClubTrade({ ...open, history: sent }, terms), null);
  assert.ok(submitClubTrade({ ...open, history: walked }, terms));
});

test('a replaced offer is archived read-only with what replaced it', () => {
  const counter = submitClubTrade(open, { ...terms, outgoingId: 'bristol-2' });
  assert.equal(counter.clubTradeOffer.reply.kind, 'counter');
  const countered = tradeConversation({ ...open, history: counter, clock: tuesday });
  assert.deepEqual(kinds(countered), ['review', 'load-counter', 'withdraw']);
  assert.match(action(countered, 'load-counter').label, /Kai Mercer/);
  const replaced = submitClubTrade({ ...open, history: counter, clock: tuesday }, terms);
  assert.equal(replaced.clubTradeOffer.number, counter.clubTradeOffer.number + 1);
  assert.deepEqual(replaced.pastTradeOffers.map(({ number, outcome, replacedBy }) => ({ number, outcome, replacedBy })),
    [{ number: counter.clubTradeOffer.number, outcome: 'countered', replacedBy: replaced.clubTradeOffer.number }]);
  const thread = tradeConversation({ ...open, history: roundTrip(replaced), clock: tuesday });
  assert.equal(thread.earlier.length, 1);
  assert.equal(thread.offerNumber, replaced.clubTradeOffer.number);
  assert.equal(withdrawClubTrade(replaced, tuesday, counter.clubTradeOffer.number), replaced);
  assert.equal(requestTradeScout({ ...open, history: replaced, clock: tuesday }, counter.clubTradeOffer.number), null);
  assert.equal(tradeConversation({ ...open, history: { ...replaced, pastTradeOffers: 'corrupt' }, clock: tuesday }).earlier.length, 0);
});

test('every club in every league gets the same supported trade route with clubs in its own league', () => {
  const bsbl = competitions.BSBL.teams;
  assert.equal(bsbl.length, 12);
  for (const club of bsbl) {
    const context = acceptedOffer(base(lockRosterContracts(club)));
    assert.ok(context, `${club.name} has no accepted trade route`);
    const thread = tradeConversation(context);
    assert.equal(thread.status, 'agreed-unconfirmed', club.name);
    assert.equal(action(thread, 'confirm').enabled, true, club.name);
  }
  const others = leagueKeys.filter((key) => key !== 'BSBL');
  const count = others.reduce((sum, key) => sum + competitions[key].teams.length, 0);
  assert.equal(count, 278);
  for (const key of others) {
    const throughRound = tradeDeadlineRound(key, 30);
    for (const stock of competitions[key].teams) {
      const club = lockRosterContracts(stock);
      // As a new career starts: the opening payroll is the club's approved wage line.
      const history = establishMarketBaseline({ ...createEmptyCareerHistory(), competitionRulesId: competitions[key].id, clubBudgetVersion: 1 }, club);
      const clubs = competitions[key].teams.map((c) => c.id === club.id ? club : c);
      const context = acceptedOffer({ team: club, clubs, history, clock: { ...clock, prep: true }, round: 1, throughRound, reviewers });
      assert.ok(context, `${club.name} (${key}) has no accepted trade route`);
      assert.ok(clubs.some(({ id }) => id === context.history.clubTradeOffer.rivalId), `${club.name} traded outside the ${key}`);
      const thread = tradeConversation(context);
      assert.equal(thread.status, 'agreed-unconfirmed', club.name);
      assert.equal(action(thread, 'confirm').enabled, true, club.name);
      const outsider = competitions[others.find((k) => k !== key)].teams[0];
      assert.equal(submitClubTrade({ ...context, history }, { rivalId: outsider.id, outgoingId: club.roster[0].id, incomingId: outsider.roster[0].id }), null);
    }
  }
});

test('each league closes its own trade window, and dates read in its own calendar', () => {
  assert.equal(tradeDeadlineRound('BSBL', 22), 16);
  assert.equal(tradeDeadlineRound('NABL', 82), 55);
  assert.equal(tradeDeadlineRound('IBL', 34), 23);
  assert.equal(tradeWindowOpen({ round: 55, busy: false, throughRound: 55 }), true);
  assert.equal(tradeWindowOpen({ round: 56, busy: false, throughRound: 55 }), false);
  assert.equal(tradeWindowOpen({ round: 17, busy: false }), false, 'callers without a deadline keep the BSBL one');
  assert.equal(tradeClockLabel({ season: 2, clubGamesPlayed: 3, day: 1 }), 'Season 2 · Week 4 · Tuesday');
  assert.equal(tradeClockLabel({ season: 2, clubGamesPlayed: 3, day: 1, prep: true }), 'Season 2 · Prep slot 2 before game 4');
  assert.equal(tradeClockLabel({ season: 2, clubGamesPlayed: 3, day: 6, prep: true }), 'Season 2 · Game 4 match day');
});

test('a decline is the rival’s outcome, never recorded as the GM walking away', () => {
  const lowValue = { ...team, roster: team.roster.map((p) => ({ ...p, overall: 45, potential: 45 })) };
  const weak = { ...open, team: lowValue, clubs: teams.map((c) => c.id === team.id ? lowValue : c) };
  const rejected = submitClubTrade(weak, terms);
  assert.equal(rejected.clubTradeOffer.reply.kind, 'reject');
  const thread = tradeConversation({ ...weak, history: rejected, clock: tuesday });
  assert.equal(thread.status, 'declined');
  assert.deepEqual(kinds(thread), ['review']);
  assert.equal(withdrawClubTrade(rejected, tuesday, rejected.clubTradeOffer.number), rejected);
  assert.ok(submitClubTrade({ ...weak, history: rejected, clock: tuesday }, { ...terms, outgoingId: 'bristol-3' }));
});

test('an open offer left over from an earlier season is archived as lapsed', () => {
  const counter = submitClubTrade(open, { ...terms, outgoingId: 'bristol-2' });
  assert.equal(counter.clubTradeOffer.reply.kind, 'counter');
  const nextSeason = { season: 2, clubGamesPlayed: 0, day: 0 };
  const replaced = submitClubTrade({ ...open, history: counter, clock: nextSeason }, terms);
  assert.ok(replaced);
  assert.equal(replaced.pastTradeOffers.at(-1).outcome, 'expired');
  const walked = withdrawClubTrade(counter, tuesday, counter.clubTradeOffer.number);
  const after = submitClubTrade({ ...open, history: walked, clock: nextSeason }, terms);
  assert.equal(after.pastTradeOffers.at(-1).outcome, 'withdrawn');
});
