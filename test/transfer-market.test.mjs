import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const load = name => server.ssrLoadModule('/src/' + name + '.ts');
const { competitions } = await load('data/competitions');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { lockRosterContracts } = await load('game/contracts');
const { establishMarketBaseline } = await load('game/freeAgentMarket');
const { roomState } = await load('game/dressingRoom');
const { submitClubTrade, tradeEmail, confirmClubTrade, tradePreview } = await load('game/clubTrades');
const { tradeConversation } = await load('game/tradeConversation');
const { transferDemand } = await load('game/transferAgents');
const { gamesLeft, nextMeeting, timeLeft } = await load('game/transferWindow');
const { member, feeFund, dealLeague } = await load('game/transferRegistry');
const { applyTransfer, advanceTransfers, counterFee, transferDesk, transferEmails, callWait, targetBlock } = await load('game/transferMarket');

const clubs = competitions.BSBL.teams;
const team = lockRosterContracts(clubs.find(c => c.id === 'bristol-breakers'));
const history = establishMarketBaseline({ ...createEmptyCareerHistory(), competitionRulesId: competitions.BSBL.id,
  clubBudgetVersion: 1, talentSeed: 120611 }, team);
const context = { team, history, clubs, round: 1, clock: { season: 1, day: 0, clubGamesPlayed: 0 } };
const swap = { outgoingId: 'bristol-1', incomingId: 'glasgow-8', rivalId: clubs.find(c => c.name === 'Glasgow Giants').id };
const initial = transferDesk(context);
const sale = { type: 'invite', playerId: 'bristol-1', kind: 'permanent' };
function proposal(d = initial, kind = 'permanent', clubId = 'ops-07', playerId = 'ops-07-p9') {
  const seller = member(d, clubId).club;
  const player = seller.roster.find(p => p.id === playerId);
  return { type: 'offer', playerId, clubId, kind, ...transferDemand(player, seller, d.context.team, kind) };
}
const act = (d, action) => applyTransfer(d.context, { serial: d.serial, ...action });
function step(d, action) {
  const result = act(d, action);
  assert.ok(result, 'Should allow ' + JSON.stringify(action));
  return transferDesk({ ...d.context, ...result });
}
function tick(d, game, closing = false) {
  const next = { ...d.context, clock: { ...d.context.clock, clubGamesPlayed: game } };
  return transferDesk({ ...next, history: advanceTransfers(next, closing) });
}
function owners(d, id) {
  return d.world.flatMap(({ club }) => club.roster.filter(p => p.id === id).map(() => club.id));
}

test('the decision to sell uses the actual next meeting, including byes, neutral venues and played legs', () => {
  const home = { round: 6, homeTeamId: team.id, awayTeamId: 'rival' };
  const other = { round: 7, homeTeamId: team.id, awayTeamId: 'another' };
  const away = { round: 12, homeTeamId: 'rival', awayTeamId: team.id };
  const against = (...futureClubFixtures) => nextMeeting({ team, futureClubFixtures }, 'rival');
  assert.deepEqual(against(home, other, away), { round: 6, nextOpponent: true, venue: 'Home' });
  assert.deepEqual(against(other, away), { round: 12, nextOpponent: false, venue: 'Away' });
  assert.deepEqual(against({ ...away, neutralVenue: true }), { round: 12, nextOpponent: true, venue: 'Neutral venue' });
  assert.equal(against(other), undefined);
  assert.equal(against({ ...away, awayTeamId: 'another' }), undefined);
  assert.equal(nextMeeting(context, 'rival'), undefined);
});

test('clubs approach first, bids survive a reload, repeated or expired actions cannot take a managed player', () => {
  const d = tick(initial, 1);
  assert.equal(d.bids.length, 2);
  assert.deepEqual(d.bids, tick(initial, 1).bids);
  assert.equal(tick(d, 1).context.history, d.context.history);
  const reload = transferDesk(JSON.parse(JSON.stringify(d.context)));
  assert.deepEqual(reload.bids, d.bids);
  const emails = transferEmails(reload.context, n => '$' + n);
  assert.ok(emails.every(e => e.transferLink === d.bids[0].playerId && e.body.includes('$') && e.date.endsWith('After game 1')));
  assert.ok(emails.every(e => !e.quiet));
  const invited = step(initial, sale);
  assert.equal(new Set(invited.bids.map(b => b.reason)).size, invited.bids.length);
  assert.ok(transferEmails(invited.context, String).every(e => e.quiet));
  const bid = d.bids[0];
  assert.equal(bid.kind, 'permanent');
  const reject = step(reload, { type: 'reject', id: bid.id });
  assert.equal(reject.bids.length, 1);
  assert.equal(act(reject, { type: 'accept', id: bid.id }), null);
  assert.equal(act(reject, { type: 'accept', id: reject.bids[0].id, serial: d.serial }), null);
  const expired = tick(reject, 4);
  assert.deepEqual(expired.bids, []);
  assert.equal(expired.fund, initial.fund);
  assert.deepEqual(owners(expired, bid.playerId), [team.id]);
  assert.equal(act(expired, { type: 'accept', id: reject.bids[0].id }), null);
  assert.equal(tick(expired, 5).bids[0].kind, 'loan');
});

test('a requested transfer attracts attention outside the regular enquiry cycle and resolves on sale', () => {
  const room = roomState(undefined, team, 1);
  room.players['bristol-9'] = { recent: [2, 3, 1], request: 'minutes' };
  const d = tick(transferDesk({ ...context, history: { ...history, gmCommunications: { room } } }), 2);
  const bid = d.bids[0];
  assert.equal(bid.playerId, 'bristol-9');
  const sold = step(d, { type: 'accept', id: bid.id });
  assert.equal(sold.context.history.gmCommunications.room.players['bristol-9'], undefined);
  assert.deepEqual(owners(sold, bid.playerId), [bid.clubId]);
  assert.equal(sold.fund, initial.fund + bid.fee);
  assert.equal(sold.bids.length, 0);
  assert.equal(act(sold, { type: 'accept', id: bid.id }), null);
});

test('inviting offers has a cooldown, and asking for more can improve the fee or cost one bidder', () => {
  const d = step(initial, sale);
  assert.equal(d.bids.length, 3);
  assert.equal(callWait(d, team.roster.find(p => p.id === sale.playerId), 'permanent'), 3);
  assert.equal(act(d, sale), null);
  assert.ok(transferEmails(d.context, String)[0].date.endsWith('Opening week'));
  const outcomes = new Set();
  for (let seed = 21; seed < 36 && outcomes.size < 2; seed++) {
    const listed = step(transferDesk({ ...context, history: { ...history, talentSeed: seed } }), sale);
    const bid = listed.bids[0];
    const reply = step(listed, { type: 'negotiate', id: bid.id });
    assert.equal(act(reply, { type: 'accept', id: bid.id }), null);
    const revised = reply.bids.find(b => b.revised);
    outcomes.add(revised ? 'increased' : 'walked');
    assert.equal(reply.bids.length, revised ? 3 : 2);
    assert.equal(reply.fund, initial.fund);
    if (revised) {
      assert.equal(revised.fee, counterFee(bid.fee));
      assert.equal(act(reply, { type: 'negotiate', id: revised.id }), null);
      const done = step(reply, { type: 'accept', id: revised.id });
      assert.equal(done.fund, initial.fund + revised.fee);
    }
  }
  assert.equal(outcomes.size, 2);
  assert.equal(initial.bids.length, 0);
  assert.equal(initial.context.history.transferMarket, undefined);
});

test('a selling GM can set a fee, keep other bids open and refuse an expensive final offer', () => {
  const d = step(initial, sale);
  const [bid, ...alternatives] = d.bids;
  const ask = (fee, minutes = bid.minutes) => ({ type: 'negotiate', id: bid.id, terms: { fee, minutes } });
  for (const invalid of [ask(bid.fee), ask(bid.fee - 1000), ask(bid.fee + 1), ask(Infinity), ask(1001000),
    ask(bid.fee + 1000, bid.minutes - 1), ask(bid.fee, 29)]) {
    assert.equal(act(d, invalid), null);
  }
  const walked = step(d, ask(1000000));
  assert.deepEqual(walked.bids, alternatives);
  assert.equal(walked.fund, d.fund);
  assert.deepEqual(owners(walked, bid.playerId), [team.id]);
  const custom = ask(bid.fee + 1000);
  const reply = step(d, custom);
  const [final, ...others] = reply.bids;
  assert.deepEqual(others, alternatives);
  assert.deepEqual(final.original, { fee: bid.fee, minutes: bid.minutes });
  assert.equal(final.fee, custom.terms.fee);
  assert.equal(final.minutes, bid.minutes);
  assert.equal(final.expires, bid.expires);
  assert.equal(act(reply, custom), null);
  const declined = step(reply, { type: 'reject', id: final.id });
  assert.deepEqual(declined.bids, alternatives);
  assert.equal(declined.fund, d.fund);
  assert.deepEqual(owners(declined, bid.playerId), [team.id]);
});

test('a loan counter can ask just for court time and its exact promise travels with the borrower', () => {
  const prospect = team.roster.find(p => p.role === 'Prospect');
  const listed = step(initial, { ...sale, kind: 'loan', playerId: prospect.id });
  const bid = listed.bids.find(b => b.minutes < 28);
  assert.ok(bid);
  const terms = { fee: bid.fee, minutes: bid.minutes + 1 };
  const action = { type: 'negotiate', id: bid.id, terms };
  const reply = step(listed, action);
  const restored = transferDesk(JSON.parse(JSON.stringify(reply.context)));
  const [final] = restored.bids;
  assert.deepEqual(final.original, { fee: bid.fee, minutes: bid.minutes });
  assert.equal(final.minutes, terms.minutes);
  assert.equal(final.fee, bid.fee);
  assert.equal(final.expires, bid.expires);
  assert.equal(restored.fund, initial.fund);
  assert.equal(act(restored, { ...action, id: final.id }), null);
  assert.ok(transferEmails(restored.context, String)[0].body.includes(terms.minutes + ' minutes'));
  const signed = step(restored, { type: 'accept', id: final.id });
  const player = member(signed, bid.clubId).club.roster.find(p => p.id === prospect.id);
  assert.equal(player.loan.parentId, team.id);
  assert.equal(player.plannedMinutes, terms.minutes);
  assert.equal(player.contract.promisedMinutes, terms.minutes);
  assert.equal(signed.moves[0].minutes, terms.minutes);
  assert.equal(signed.fund, initial.fund + bid.fee);
  assert.equal(act(signed, { type: 'accept', id: final.id }), null);
});

test('fee, role, competition, medical and registration are distinct decisions, charged once', () => {
  const ask = proposal();
  assert.equal(act(initial, { ...ask, fee: initial.fund + 1000 }), null);
  assert.equal(act(initial, { ...ask, fee: 57001 }), null);
  assert.equal(act(initial, { ...ask, minutes: 31 }), null);
  const low = step(initial, { ...ask, fee: 1000 });
  assert.equal(low.offer.status, 'declined');
  assert.equal(low.offer.rival, undefined);
  const counter = step(low, { ...ask, minutes: 8 });
  assert.equal(counter.offer.status, 'counter');
  assert.deepEqual(counter.offer.counter, { minutes: ask.minutes, fee: ask.fee });
  const emails = desk => transferEmails(JSON.parse(JSON.stringify(desk.context)), value => '€' + value);
  const [response] = emails(counter);
  assert.equal(response.agentOffer, counter.offer.id);
  assert.match(response.subject, /Counteroffer/);
  assert.match(response.body, /€[0-9]+/);
  assert.equal(act(counter, { ...proposal(initial, 'loan') }), null);
  const outbid = step(counter, ask);
  assert.equal(outbid.offer.status, 'outbid');
  const [revised] = emails(outbid);
  assert.equal(revised.agentOffer, outbid.offer.id);
  assert.notEqual(response.id, revised.id);
  assert.equal(response.sender, revised.sender);
  assert.ok(revised.body.includes(outbid.offer.rival.clubName));
  assert.deepEqual(outbid.offer.rival, counter.offer.rival);
  assert.equal(act(outbid, { type: 'sign', id: outbid.offer.id }), null);
  const lead = step(outbid, { ...ask, fee: 115000, minutes: 28 });
  const { id } = lead.offer;
  assert.equal(lead.offer.status, 'accepted');
  assert.equal(act(lead, { type: 'medical', id: counter.offer.id }), null);
  assert.equal(act(lead, { type: 'sign', id }), null);
  const check = step(lead, { type: 'medical', id });
  assert.equal(check.fund, initial.fund);
  assert.equal(act(check, { type: 'medical', id }), null);
  const signed = step(check, { type: 'sign', id });
  assert.equal(emails(signed).length, 0);
  assert.equal(signed.fund, initial.fund - 115000);
  assert.equal(signed.offer, undefined);
  assert.equal(signed.races.length, 0);
  assert.deepEqual(owners(signed, ask.playerId), [team.id]);
  assert.equal(act(signed, { type: 'sign', id }), null);
  assert.equal(act(signed, { ...sale, playerId: ask.playerId }), null);
  assert.equal(tick(signed, 3).moves.length, 1);
});

test('a rival spending its wage room elsewhere withdraws without charging the GM or resetting the deadline', () => {
  const start = transferDesk({ ...context, history: { ...history, talentSeed: 4 } });
  const bid = step(start, proposal(start));
  assert.equal(bid.offer.status, 'outbid');
  const listed = step(bid, { ...sale, playerId: 'bristol-8' });
  const buyer = listed.bids.find(b => b.clubId === bid.offer.rival.clubId);
  const unrelated = listed.bids.find(b => b.clubId !== buyer.clubId);
  assert.deepEqual(step(listed, { type: 'accept', id: unrelated.id }).offer, bid.offer);
  const sold = step(listed, { type: 'accept', id: buyer.id });
  assert.equal(sold.offer.status, 'accepted');
  assert.match(sold.offer.reason, /Newcastle Knights withdrew/);
  assert.equal(sold.offer.expires, bid.offer.expires);
  assert.equal(sold.offer.fee, bid.offer.fee);
  assert.equal(sold.offer.rival, undefined);
  assert.equal(sold.races.length, 0);
  assert.equal(sold.fund, start.fund + buyer.fee);
  const reload = transferDesk(JSON.parse(JSON.stringify(sold.context)));
  assert.equal(transferEmails(reload.context, String)[0].agentOffer, sold.offer.id);
  assert.equal(act(reload, { type: 'concede', id: bid.offer.id }), null);
  assert.equal(act(reload, { type: 'sign', id: sold.offer.id }), null);
  const checked = step(reload, { type: 'medical', id: sold.offer.id });
  const won = step(checked, { type: 'sign', id: sold.offer.id });
  assert.deepEqual(owners(tick(won, 3), bid.offer.playerId), [team.id]);
  assert.equal(won.fund, sold.fund - bid.offer.fee);
  assert.deepEqual(owners(tick(reload, 3), bid.offer.playerId), [bid.offer.clubId]);
});

test('a failed or stale medical cannot be used and the day’s reviewer and injury are checked again', () => {
  const start = transferDesk({ ...context, currentInjury: () => ({ gamesRemaining: 2 }),
    reviewers: { medic: { name: 'Club doctor', ability: 81 } } });
  const loan = proposal(start, 'loan', 'jpl-18', 'jpl-18-p6');
  const offered = step(start, loan);
  const id = offered.offer.id;
  const failed = step(offered, { type: 'medical', id });
  assert.equal(failed.offer.medical.cleared, false);
  assert.equal(failed.offer.medical.by, 'Club doctor');
  assert.equal(act(failed, { type: 'sign', id }), null);
  const tomorrow = transferDesk({ ...failed.context, clock: { ...context.clock, day: 1 }, currentInjury: () => null });
  assert.equal(act(tomorrow, { type: 'sign', id }), null);
  const cleared = step(tomorrow, { type: 'medical', id });
  assert.equal(cleared.offer.medical.cleared, true);
  assert.equal(act(tick(cleared, 1), { type: 'sign', id }), null);
  assert.equal(act(transferDesk({ ...cleared.context, currentInjury: start.context.currentInjury }), { type: 'sign', id }), null);
  const done = step(cleared, { type: 'sign', id });
  assert.equal(done.moves[0].kind, 'loan');
  assert.equal(done.fund, initial.fund - loan.fee);
});

test('a rival can finish a deal on concession, expiry or window close, never by reloading or double-debiting', () => {
  const target = proposal();
  const approach = step(initial, target);
  const competitor = approach.offer.rival;
  const withdraw = step(approach, { type: 'withdraw', id: approach.offer.id });
  assert.equal(withdraw.offer, undefined);
  assert.equal(withdraw.races.length, 1);
  const player = member(withdraw, target.clubId).club.roster.find(p => p.id === target.playerId);
  assert.match(targetBlock(withdraw, target.clubId, player, 'loan'), /permanent/);
  assert.equal(act(withdraw, { ...target, kind: 'loan' }), null);
  const again = step(tick(withdraw, 1), target);
  assert.equal(again.offer.expires, approach.offer.expires);
  assert.deepEqual(again.offer.rival, competitor);
  const conceded = step(again, { type: 'concede', id: again.offer.id });
  for (const end of [conceded, tick(again, 2, true), tick(withdraw, 3), tick(approach, 3)]) {
    const buyer = member(end, competitor.clubId).club;
    assert.equal(end.moves.length, 1);
    assert.equal(end.races.length, 0);
    assert.equal(end.offer, undefined);
    assert.deepEqual(owners(end, target.playerId), [buyer.id]);
    assert.equal(end.fund, initial.fund);
    assert.equal(feeFund(end, buyer), feeFund(initial, buyer) - competitor.fee);
    assert.equal(tick(end, 4).moves.length, 1);
    assert.equal(act(end, { type: 'concede', id: again.offer.id }), null);
  }
});

test('the first registered deal cancels a conflicting swap or sale, including an unread swap reply', () => {
  const pending = submitClubTrade(context, swap);
  assert.equal(pending.clubTradeOffer.reply.kind, 'accept');
  const listed = step(transferDesk({ ...context, history: pending }), sale);
  const done = step(listed, { type: 'accept', id: listed.bids[0].id });
  const tomorrow = { ...done.context, clock: { ...context.clock, day: 1 } };
  assert.equal(done.context.history.clubTradeOffer.closed, 'registration-changed');
  assert.equal(tradeEmail(done.context.history, context.clock).subject, 'Swap cancelled');
  assert.equal(confirmClubTrade(tomorrow, pending.clubTradeOffer.number), null);
  const thread = tradeConversation(tomorrow);
  assert.equal(thread.actions.length, 0);
  assert.equal(thread.entries.some(e => e.id === 'reply'), false);
  assert.match(thread.entries.at(-1).text, /changed clubs/);
  const confirmed = confirmClubTrade({ ...listed.context, clock: tomorrow.clock }, pending.clubTradeOffer.number);
  const swapped = transferDesk({ ...tomorrow, ...confirmed });
  assert.equal(swapped.bids.length, 0);
  assert.equal(act(swapped, { type: 'accept', id: listed.bids[0].id }), null);
  assert.equal(act(swapped, { ...sale, playerId: swap.incomingId }), null);
  const reverse = tradePreview(swapped.context, { rivalId: swap.rivalId, outgoingId: swap.incomingId, incomingId: swap.outgoingId });
  assert.equal(reverse.ok, false);
  assert.match(reverse.reason, /already swapped/);
  assert.deepEqual(owners(swapped, swap.incomingId), [team.id]);
  assert.equal(swapped.fund, initial.fund);

  const signed = step(step(step(initial, { ...proposal(), fee: 135000, minutes: 28 }), { type: 'medical', id: 1 }), { type: 'sign', id: 1 });
  assert.equal(tradePreview(signed.context, { ...swap, outgoingId: proposal().playerId }).ok, false);
});

test('a busy match freezes decisions, and closing the window never moves managed players', () => {
  const d = step(step(initial, sale), proposal());
  const busy = transferDesk({ ...d.context, busy: true });
  assert.equal(busy.open, false);
  assert.equal(busy.bids.length, d.bids.length);
  assert.equal(act(busy, { type: 'accept', id: d.bids[0].id }), null);
  assert.equal(act(busy, { type: 'concede', id: d.offer.id }), null);
  assert.equal(advanceTransfers(busy.context), busy.context.history);
  const closed = transferDesk({ ...d.context, round: 17 });
  assert.equal(closed.open, false);
  assert.equal(closed.bids.length, 0);
  assert.equal(closed.offer, undefined);
  assert.equal(act(closed, sale), null);
  assert.equal(act(closed, proposal()), null);
  assert.deepEqual(owners(closed, sale.playerId), [team.id]);
  const cutoff = tick(d, 1, true);
  assert.equal(cutoff.bids.length, 0);
  assert.deepEqual(owners(cutoff, sale.playerId), [team.id]);
  assert.equal(cutoff.fund, d.fund);
});

test('the last scheduled game before a bye takes priority over a later bid expiry', () => {
  const d = tick(initial, 1);
  const last = { ...d.context, windowGames: 1 };
  assert.equal(gamesLeft(last, d.bids[0].expires), 1);
  assert.equal(timeLeft(last, d.bids[0].expires), 'Decide before your next game');
  assert.ok(transferEmails(last, String).every(m => m.body.endsWith('before game 2.')));
  assert.equal(gamesLeft({ ...last, windowGames: 12 }, d.bids[0].expires), 3);
});

test('a missing or damaged optional book cannot create budget or stale instructions in another year or club', () => {
  const listed = step(initial, sale);
  const sold = step(listed, { type: 'accept', id: listed.bids[0].id });
  const move = sold.moves[0];
  const broken = { ...sold.context.history.transferMarket, moves: [null, move, move, { ...move, fee: NaN, playerId: 'x' }],
    bids: [null, 3, 'bid'], calls: { error: 10000 }, races: [null, 4], offer: { status: 'accepted' } };
  const check = (book, season = 1) => transferDesk({ ...sold.context, clock: { ...context.clock, season },
    history: { ...sold.context.history, transferMarket: book } });
  const repaired = check(broken);
  assert.equal(repaired.moves.length, 1);
  assert.equal(repaired.fund, sold.fund);
  assert.equal(repaired.bids.length + repaired.races.length, 0);
  assert.equal(repaired.offer, undefined);
  assert.deepEqual(repaired.calls, {});
  for (const record of [undefined, {}, { ...broken, moves: 403 }, { ...broken, clubId: 'former' }, { ...broken, version: 0 }]) {
    assert.equal(check(record).fund, initial.fund);
  }
  const next = check(broken, 2);
  assert.equal(next.fund, initial.fund);
  assert.equal(next.moves.length, 1);
  assert.equal(check(broken, 4).moves.length, 0);
});

test('an unprompted buyer makes a real, interruptible offer independent of the GM’s shortlist', () => {
  const announced = tick(initial, 4);
  assert.equal(announced.races.length, 6);
  const race = announced.races[0];
  assert.equal(race.announced, true);
  assert.equal(announced.offer, undefined);
  assert.equal(race.expires, 7);
  assert.notEqual(race.sellerId, team.id);
  assert.notEqual(race.rival.clubId, team.id);
  assert.deepEqual(owners(announced, race.playerId), [race.sellerId]);
  const privateBook = transferDesk({ ...context, history: { ...history, recruitmentShortlist: [{ id: race.playerId, name: 'Alias' }] } });
  assert.deepEqual(tick(privateBook, 4).races, announced.races);
  const ignored = tick(announced, 7);
  assert.deepEqual(owners(ignored, race.playerId), [race.rival.clubId]);
  assert.equal(ignored.moves.length, announced.races.length);
  assert.equal(ignored.fund, initial.fund);
  const terms = proposal(announced, 'permanent', race.sellerId, race.playerId);
  const lead = step(announced, { ...terms, fee: Math.ceil(race.rival.fee * 1.25 / 1000) * 1000, minutes: 28 });
  assert.equal(lead.offer.status, 'accepted');
  assert.deepEqual(lead.offer.rival, race.rival);
  const checked = step(lead, { type: 'medical', id: lead.offer.id });
  const signed = step(checked, { type: 'sign', id: lead.offer.id });
  const later = tick(signed, 7);
  assert.deepEqual(owners(later, race.playerId), [team.id]);
  assert.equal(later.moves.length, announced.races.length);
  assert.equal(later.moves.filter(m => m.playerId === race.playerId).length, 1);
  assert.deepEqual(later.moves.filter(m => m.playerId !== race.playerId), ignored.moves.filter(m => m.playerId !== race.playerId));
  assert.equal(later.races.length, 0);
  assert.equal(later.fund, initial.fund - lead.offer.fee);
});

test('the transfer register keeps the league at signing if a club changes division later', () => {
  const IBL = competitions.IBL.teams.map(c => c.id);
  const IB2 = competitions.IB2.teams.map(c => c.id);
  const old = { season: 1, from: IBL[0], to: IB2[0], fromLeague: 'IBL', toLeague: 'IB2' };
  [IBL[0], IB2[0]] = [IB2[0], IBL[0]];
  const next = transferDesk({ ...context, clock: { ...context.clock, season: 2 },
    history: { ...history, iberianPyramid: { IBL, IB2, season: 2 } } });
  assert.equal(member(next, old.from).league, 'IB2');
  assert.equal(member(next, old.to).league, 'IBL');
  assert.equal(dealLeague(next, old, 'from'), 'IBL');
  assert.equal(dealLeague(next, old, 'to'), 'IB2');
  const legacy = { season: 1, from: old.from, to: team.id };
  assert.equal(dealLeague(next, legacy, 'from'), undefined);
  assert.equal(dealLeague(next, legacy, 'to'), 'BSBL');
  assert.equal(dealLeague(next, { ...legacy, season: 2 }, 'from'), 'IB2');
});

test('every league calendar has independent races from all 17 competitions, with distinct clubs and durable registrations', async () => {
  const { transferDeadline } = await load('game/transferWindow');
  const { leagueKeys } = await load('data/competitions');
  for (const key of leagueKeys) {
    const sources = new Set();
    const league = competitions[key];
    const home = lockRosterContracts(league.teams[0]);
    const step = Math.max(4, Math.floor(transferDeadline(league.id) / 4));
    const start = transferDesk({ ...context, team: home, clubs: league.teams,
      history: { ...history, competitionRulesId: league.id, talentSeed: 7 + leagueKeys.indexOf(key) } });
    let state = start;
    for (let phase = 1; phase <= 3; phase++) {
      state = tick(state, step * phase);
      const races = state.races.filter(r => r.announced);
      assert.equal(races.length, phase === 3 ? 5 : 6, key + ' period ' + phase);
      const participants = races.flatMap(r => [r.sellerId, r.rival.clubId]);
      assert.equal(new Set(participants).size, participants.length);
      assert.ok(!participants.includes(home.id));
      for (const race of races) {
        const source = member(state, race.sellerId).league;
        assert.ok(!sources.has(source));
        sources.add(source);
        assert.deepEqual(owners(state, race.playerId), [race.sellerId]);
      }
      const reopened = transferDesk({ ...state.context, history: JSON.parse(JSON.stringify(state.context.history)) });
      assert.deepEqual(reopened.races, races);
      state = tick(reopened, step * phase + 3);
      for (const race of races) {
        assert.deepEqual(owners(state, race.playerId), [race.rival.clubId]);
        const move = state.moves.find(m => m.playerId === race.playerId);
        assert.equal(move.fromLeague, member(reopened, race.sellerId).league);
        assert.equal(move.toLeague, member(reopened, race.rival.clubId).league);
        assert.equal(move.fee, race.rival.fee);
        assert.equal(move.eligibleRound, reopened.context.round + 1);
      }
      assert.equal(state.fund, start.fund);
    }
    assert.deepEqual(sources, new Set(leagueKeys));
    assert.equal(state.moves.length, leagueKeys.length);
    assert.equal(state.context.team, home);
    assert.deepEqual(state.races, []);
  }
});

test('managed trade list invites assessed offers, persists, reopens bidding and removes only listing', () => {
  const action = { type: 'trade-block', playerId: sale.playerId, listed: true };
  const listed = step(initial, action);
  assert.deepEqual(listed.tradeBlock, [sale.playerId]);
  assert.ok(listed.bids.length > 0);
  assert.deepEqual(owners(listed, sale.playerId), [team.id]);
  const loaded = transferDesk(JSON.parse(JSON.stringify(listed.context)));
  assert.deepEqual(loaded.tradeBlock, listed.tradeBlock);
  assert.equal(act(loaded, action), null);
  const relisted = tick(loaded, 3);
  assert.ok(relisted.bids.some(b => b.playerId === sale.playerId && b.kind === 'permanent' && b.unsolicited));
  assert.deepEqual(owners(relisted, sale.playerId), [team.id]);
  const removed = step(relisted, { ...action, listed: false });
  assert.deepEqual(removed.tradeBlock, []);
  assert.deepEqual(removed.bids, relisted.bids);
  const after = tick(removed, 6);
  assert.ok(!after.bids.some(b => b.playerId === sale.playerId));
  const sold = step(relisted, { type: 'accept', id: relisted.bids.find(b => b.playerId === sale.playerId).id });
  assert.ok(!sold.tradeBlock.includes(sale.playerId));
  assert.notDeepEqual(owners(sold, sale.playerId), [team.id]);
  assert.equal(applyTransfer({...context,busy:true}, {...action,serial:initial.serial}),null);
  assert.equal(applyTransfer(context,{...action,playerId:'not-mine',serial:initial.serial}),null);
  assert.deepEqual(tick(listed, 1, true).tradeBlock, []);
});
