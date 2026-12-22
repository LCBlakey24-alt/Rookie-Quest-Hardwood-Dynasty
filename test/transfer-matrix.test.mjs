import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const load = name => server.ssrLoadModule('/src/' + name + '.ts');
const { competitions, leagueKeys } = await load('data/competitions');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { getPlayerContract, getTeamAnnualWages, lockRosterContracts } = await load('game/contracts');
const { establishMarketBaseline } = await load('game/freeAgentMarket');
const { projectOffseasonRoster } = await load('game/contractOffseason');
const { returningTeam } = await load('game/loanReturns');
const { decodeLocalSeasonSave, encodeLocalSeasonSave, makeLocalSeasonSave } = await load('game/localSave');
const { defaultTactics } = await load('game/tactics');
const { transferDemand } = await load('game/transferAgents');
const { feeFund } = await load('game/transferRegistry');
const { advanceTransfers, applyTransfer, saleBlock, targetBlock, transferDesk } = await load('game/transferMarket');
const { bidders } = await load('game/transferBids');

function opening(league, stock) {
  const team = lockRosterContracts(stock);
  const history = establishMarketBaseline({ ...createEmptyCareerHistory(), competitionRulesId: league.id,
    clubBudgetVersion: 1, talentSeed: 120611 }, team);
  return transferDesk({ team, history, clubs: league.teams, round: 1, clock: { season: 1, day: 0, clubGamesPlayed: 0 } });
}

test('scouting changes who calls first, never eligibility, registration terms or the result after a reshuffle', () => {
  const terms = rows => rows.map(({ clubId, fee, minutes }) => [clubId, fee, minutes]);
  const byClub = (a, b) => a[0].localeCompare(b[0]);
  for (const league of Object.values(competitions)) {
    const desk = opening(league, league.teams[0]);
    const seller = desk.world.find(row => row.club.id === desk.clubId);
    const renamed = { ...desk, world: [...desk.world].reverse().map(row =>
      ({ ...row, club: { ...row.club, name: 'New name ' + row.club.id } })) };
    for (const kind of ['permanent', 'loan']) {
      const p = seller.club.roster.filter(p => !saleBlock(desk, p, kind))
        .sort((a, b) => a.contract.annualWage - b.contract.annualWage)[0];
      const offers = bidders(desk, p, seller, kind);
      const calls = bidders(desk, p, seller, kind, { unsolicited: true });
      assert.ok(calls.length > 1 && calls.every(b => Number.isFinite(b.score)));
      assert.deepEqual(terms(calls).sort(byClub), terms(offers).sort(byClub));
      assert.deepEqual(terms(bidders(renamed, p, seller, kind, { unsolicited: true })), terms(calls));
    }
  }
});

test('opening enquiries reach every league with both local and international interest', () => {
  const clubs = new Map(leagueKeys.flatMap(key => competitions[key].teams.map(team => [team.id, key])));
  for (const game of [1, 5]) {
    const approaches = new Set();
    const first = new Set();
    let local = 0;
    for (const key of leagueKeys) {
      for (const team of competitions[key].teams) {
        const { context } = opening(competitions[key], team);
        const { bids } = advanceTransfers({ ...context, clock: { ...context.clock, clubGamesPlayed: game } }).transferMarket;
        assert.ok(bids.length && bids.every(b => b.unsolicited && b.kind === (game === 1 ? 'permanent' : 'loan')));
        const buyer = clubs.get(bids[0].clubId);
        assert.ok(buyer);
        if (buyer === key) local++;
        first.add(bids[0].clubId);
        for (const bid of bids) approaches.add(clubs.get(bid.clubId));
      }
    }
    // Broad regression bounds for this fixed opening world, never simulation quotas.
    assert.deepEqual(approaches, new Set(leagueKeys));
    assert.ok(first.size > clubs.size * .45, 'a narrow group of clubs dominates first approaches');
    assert.ok(local > clubs.size * .12 && local < clubs.size * .5, 'check the reach of local scouts');
  }
});

function act(desk, action) {
  const result = applyTransfer(desk.context, { ...action, serial: desk.serial });
  assert.ok(result, desk.context.team.id + ' rejected ' + JSON.stringify(action));
  if (action.type === 'accept' || action.type === 'sign') {
    // Verify the final registration from a decoded career, including the loan and its parent.
    const save = makeLocalSeasonSave([], defaultTactics, [], result.team.id, 'Balanced', null,
      result.team, [], [], 120611, 0, { currentSeason: 1, careerPhase: 'Regular Season', careerHistory: result.history });
    const loaded = decodeLocalSeasonSave(encodeLocalSeasonSave(save));
    assert.equal(loaded?.selectedTeamState?.id, desk.clubId);
    return transferDesk({ ...desk.context, team: loaded.selectedTeamState, history: loaded.careerHistory });
  }
  return transferDesk({ ...desk.context, team: result.team, history: result.history });
}

function registration(desk, playerId, ownerId) {
  const owners = desk.world.filter(({ club }) => club.roster.some(p => p.id === playerId));
  assert.deepEqual(owners.map(({ club }) => club.id), [ownerId], 'one active registration for ' + playerId);
  const matches = owners[0].club.roster.filter(p => p.id === playerId);
  assert.equal(matches.length, 1);
  return matches[0];
}

function sendPlayer(desk, kind) {
  const { team } = desk.context;
  // Use a player whose wages a rival can cover without fabricating extra budget.
  const available = team.roster.filter(p => !saleBlock(desk, p, kind))
    .sort((a, b) => a.contract.annualWage - b.contract.annualWage);
  for (const p of available) {
    const listed = act(desk, { type: 'invite', playerId: p.id, kind });
    const bids = listed.bids.filter(b => b.playerId === p.id && b.kind === kind);
    if (!bids.length) continue;
    assert.equal(new Set(bids.map(b => b.clubId)).size, bids.length, 'distinct bidders');
    assert.ok(bids.length >= 2, team.id + ' competing ' + kind + ' bids');
    assert.equal(listed.fund, desk.fund);
    registration(listed, p.id, team.id);
    const bid = bids[0];
    const done = act(listed, { type: 'accept', id: bid.id });
    const newTeam = done.context.team;
    const moved = registration(done, p.id, bid.clubId);
    assert.equal(moved.contract.annualWage, p.contract.annualWage);
    assert.equal(moved.contract.yearsRemaining, p.contract.yearsRemaining);
    assert.equal(moved.contract.promisedMinutes, bid.minutes);
    assert.equal(getTeamAnnualWages(newTeam), getTeamAnnualWages(team) - p.contract.annualWage);
    assert.equal(done.fund, desk.fund + bid.fee);
    assert.equal(done.bids.some(b => b.playerId === p.id), false);
    const rival = desk.world.find(row => row.club.id === bid.clubId).club;
    assert.equal(feeFund(done, rival), feeFund(desk, rival) - bid.fee);
    const projected = projectOffseasonRoster(newTeam).team.roster.filter(row => row.id === p.id);
    if (kind === 'loan') {
      assert.equal(moved.loan.parentId, team.id);
      assert.equal(projected.length, 1);
      assert.equal(projected[0].loan, undefined);
      assert.equal(projected[0].contract.yearsRemaining, p.contract.yearsRemaining - 1);
      assert.equal(projected[0].contract.promisedMinutes, p.contract.promisedMinutes);
    } else {
      assert.equal(moved.loan, undefined);
      assert.equal(projected.length, 0);
    }
    return done;
  }
  assert.fail(team.id + ' had no eligible ' + kind + ' bids');
}

function recruitAbroad(desk, league, kind) {
  const { team } = desk.context;
  // Start with a different neighbouring market for each league.
  const start = desk.world.findLastIndex(({ league: key }) => key === league) + 1;
  for (const entry of [...desk.world.slice(start), ...desk.world.slice(0, start)]) {
    if (entry.league === league) continue;
    const seller = entry.club;
    for (const p of seller.roster) {
      const contract = getPlayerContract(p, seller);
      if (contract.yearsRemaining < 2 || contract.annualWage > desk.wageRoom || targetBlock(desk, seller.id, p, kind)) continue;
      const ask = transferDemand(p, seller, team, kind);
      const fee = Math.ceil(ask.fee * 1.25 / 1000) * 1000;
      if (fee > desk.fund) continue;
      const offered = act(desk, { type: 'offer', playerId: p.id, clubId: seller.id, fee, minutes: 28, kind });
      if (offered.offer.status !== 'accepted') continue;
      const id = offered.offer.id;
      const cleared = act(offered, { type: 'medical', id });
      assert.equal(cleared.fund, desk.fund);
      registration(cleared, p.id, seller.id);
      const done = act(cleared, { type: 'sign', id });
      const newTeam = done.context.team;
      const moved = registration(done, p.id, team.id);
      assert.equal(done.fund, desk.fund - fee);
      assert.equal(feeFund(done, seller), feeFund(desk, seller) + fee);
      assert.equal(getTeamAnnualWages(newTeam), getTeamAnnualWages(team) + contract.annualWage);
      assert.equal(moved.contract.annualWage, contract.annualWage);
      assert.equal(moved.contract.yearsRemaining, contract.yearsRemaining);
      assert.equal(moved.contract.promisedMinutes, 28);
      assert.equal(done.offer, undefined);
      const projected = projectOffseasonRoster(newTeam).team.roster.filter(row => row.id === p.id);
      const former = done.world.find(row => row.club.id === seller.id).club;
      const returning = returningTeam(former, done.context.history, newTeam).roster.filter(row => row.id === p.id);
      assert.equal(returning.length, kind === 'loan' ? 1 : 0);
      assert.equal(projected.length, kind === 'loan' ? 0 : 1);
      if (kind === 'loan') {
        assert.equal(moved.loan.parentId, seller.id);
        assert.equal(returning[0].loan, undefined);
        assert.equal(returning[0].contract.promisedMinutes, contract.promisedMinutes);
      } else assert.equal(moved.loan, undefined);
      return;
    }
  }
  assert.fail(team.id + ' could not recruit a foreign player via ' + kind);
}

for (const key of leagueKeys) {
  const league = competitions[key];
  test(key + ' · all ' + league.teams.length + ' clubs can sell, buy abroad and loan both ways', () => {
    for (const stock of league.teams) {
      const desk = opening(league, stock);
      assert.ok(desk.open, stock.id);
      sendPlayer(desk, 'loan');
      const sold = sendPlayer(desk, 'permanent');
      // Some lower-division clubs must make wage room first. Use the same sale
      // as the starting point for two independent deals without changing a budget.
      recruitAbroad(sold, key, 'loan');
      recruitAbroad(sold, key, 'permanent');
    }
  });
}
