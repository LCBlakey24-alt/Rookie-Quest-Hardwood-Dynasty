import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { allStockClubs } = await load('data/competitions');
const { getTeamAnnualWages, lockRosterContracts } = await load('game/contracts');
const { playerPersonality } = await load('game/dressingRoom');
const { rivalWageBudget } = await load('game/rivalRollover');
const { preferenceReason, testingFreeAgency, transferAgent, transferAsk, transferDemand, transferInterest, transferPreference, transferResponse } = await load('game/transferAgents');

const clubs = allStockClubs.map(lockRosterContracts);
const bristol = clubs.find(t => t.id === 'bristol-breakers');
const buyer = clubs.find(t => t.id === 'london-lionsgate');
const jamie = bristol.roster.find(p => p.id === 'bristol-10');
const ruben = bristol.roster.find(p => p.id === 'bristol-9');

test('agents leave real expired contracts from different wage bands open to first-week bids', () => {
  const market = ['PG','SG','SF','PF','C'].flatMap(position => Array.from({ length: 36 }, (_, i) => ({
    player: { ...jamie, id: position + i, position }, rivalDepartureSeason: 5,
    departure: { kind: 'Expired', clubId: bristol.id, club: bristol.name, annualWage: 30000 + 5000 * i },
  })));
  const clients = testingFreeAgency(market, 5, 21);
  assert.deepEqual(testingFreeAgency([...market].reverse(), 5, 21), clients);
  assert.notDeepEqual(testingFreeAgency(market, 5, 12), clients);
  assert.equal(clients.size, 15);
  for (let i = 0; i < market.length; i += 12) {
    assert.equal(market.slice(i, i + 12).filter(row => clients.has(row.player.id)).length, 1);
  }
  assert.equal(testingFreeAgency(market, 6, 21).size, 0);
  assert.equal(testingFreeAgency(market.slice(0, 9), 5, 21).size, 0);
  assert.equal(testingFreeAgency(market.map(row => ({ ...row, departure: undefined })), 5, 21).size, 0);
});

test('players keep the same representative and priorities across club and role changes', () => {
  const agents = new Set();
  for (const player of clubs.flatMap(c => c.roster)) {
    const agent = transferAgent(player);
    assert.equal(agent.priority, playerPersonality(player).priority);
    assert.deepEqual(transferAgent({ ...player, name: 'Renamed', age: player.age + 1, role: 'Starter' }), agent);
    agents.add(agent.name);
  }
  assert.equal(agents.size, 8);
});

test('the club negotiates the fee independently of the agent’s playing-time request', () => {
  const ask = transferDemand(jamie, bristol, buyer, 'permanent');
  const send = (fee, minutes) => transferResponse(jamie, bristol, buyer, 'permanent', fee, minutes);
  assert.equal(send(1000, 28).status, 'declined');
  const role = send(ask.fee + 5000, 8);
  assert.equal(role.status, 'counter');
  assert.equal(role.fee, ask.fee + 5000);
  assert.equal(role.minutes, ask.minutes);
  const price = send(ask.fee - 1000, 23);
  assert.equal(price.status, 'counter');
  assert.equal(price.minutes, 23);
  assert.equal(price.fee, ask.fee);
  assert.equal(send(price.fee, price.minutes).status, 'accepted');
  assert.ok(transferAsk(jamie, bristol, 'loan') < ask.fee);
  assert.ok(transferAsk(jamie, bristol, 'permanent', true) < ask.fee);
  const promised = { ...jamie, contract: { ...jamie.contract, promisedMinutes: 28 } };
  assert.equal(transferDemand(promised, bristol, buyer, 'loan', true).minutes, 28);
});

test('a contender can refuse a permanent move while accepting a meaningful loan', () => {
  const kai = bristol.roster.find(p => p.id === 'bristol-1');
  const underdog = { ...buyer, reputation: bristol.reputation - 21 };
  const send = (kind, requested) => transferResponse(kai, bristol, underdog, kind, 300000, 28, requested);
  assert.equal(send('permanent').status, 'declined');
  assert.equal(send('loan').status, 'accepted');
  assert.equal(send('permanent', true).status, 'accepted');
  const preference = (player, club, minutes) => transferPreference(player, club, 'permanent', minutes);
  assert.ok(preference(kai, buyer, 20) > preference(kai, underdog, 28));
  assert.ok(preference(jamie, buyer, 12) < preference(jamie, underdog, 20));
});

test('the agent compares real advantages and explains a tie without using the selling fee', () => {
  const player = { ...jamie, archetype: 'Stretch Big' };
  const option = { club: { ...buyer, playStyle: 'Fast Break' }, kind: 'permanent', minutes: 19, fee: 80000 };
  const why = patch => preferenceReason(player, { ...option, ...patch }, option);
  assert.equal(why({ fee: 90000 }), 'Joint favourite');
  assert.equal(why({ minutes: 24, fee: 60000 }), 'More minutes');
  assert.equal(why({ club: { ...option.club, reputation: buyer.reputation + 8 } }), 'Club reputation');
  assert.equal(why({ club: { ...buyer, playStyle: 'Three-Point Heavy' } }), 'Playing style');
});

test('invalid fees, minutes, registrations and expiring loans cannot receive consent', () => {
  for (const [fee, minutes] of [[NaN, 28], [299999, 28], [300000, 29], [300000, 17.5], [0, 28]]) {
    assert.equal(transferResponse(jamie, bristol, buyer, 'permanent', fee, minutes).status, 'declined');
  }
  for (const player of [ruben, { ...jamie, loan: { parentId: buyer.id } },
    { ...jamie, nextSeasonContract: jamie.contract }, { ...jamie, id: 'left-the-club' }]) {
    assert.equal(transferInterest(player, bristol, buyer, 'loan'), undefined);
    assert.equal(transferResponse(player, bristol, buyer, 'loan', 100000, 28).status, 'declined');
  }
});

test('a positional gap and matching play style increase bids while a full position deters them', () => {
  const player = { ...jamie, archetype: 'Stretch Big' };
  const room = { ...buyer, roster: buyer.roster.filter(p => p.position !== player.position) };
  const bid = club => transferInterest(player, bristol, club, 'loan');
  const regular = bid({ ...room, playStyle: 'Fast Break' });
  const fit = bid({ ...room, playStyle: 'Three-Point Heavy' });
  assert.ok(fit.score > regular.score);
  assert.deepEqual(fit, bid({ ...room, playStyle: 'Three-Point Heavy', name: 'Alias' }));
  assert.equal(bid({ ...room, roster: [1, 2, 3].map(i => ({ ...player, id: 'rival-' + i, overall: 80 })) }), undefined);
});

test('every opening club has a player with competing affordable wages for each deal type', () => {
  const room = new Map(clubs.map(c => [c.id, rivalWageBudget(c) - getTeamAnnualWages(c)]));
  const max = Math.max(...room.values());
  for (const seller of clubs) {
    for (const kind of ['permanent', 'loan']) {
      const competing = seller.roster.some(player => {
        if (player.contract.annualWage > max) return false;
        let count = 0;
        for (const club of clubs) {
          if (player.contract.annualWage > room.get(club.id)) continue;
          const bid = transferInterest(player, seller, club, kind);
          if (!bid) continue;
          assert.notEqual(club.id, seller.id);
          const reply = transferResponse(player, seller, club, kind, bid.fee, bid.minutes);
          assert.equal(reply.status, 'accepted');
          if (++count === 2) return true;
        }
        return false;
      });
      assert.ok(competing, seller.name + ' ' + kind);
    }
  }
});
