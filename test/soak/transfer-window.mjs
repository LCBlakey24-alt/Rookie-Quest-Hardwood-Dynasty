// Optional extension to gm-careers.mjs. Exercise the public GM actions, including
// the same eligibility, counteroffer, medical and deadline checks as the UI.
import assert from 'node:assert/strict';

export async function loadTransferChecks(load) {
  const { allStockClubs } = await load('data/competitions');
  const { getPlayerContract, getTeamAnnualWages } = await load('game/contracts');
  const { rivalWageBudget } = await load('game/rivalRollover');
  const { availableMarket } = await load('game/freeAgentMarket');
  const { rivalInjuryForStaff } = await load('game/rivalWorkload');
  const { transferDesk, advanceTransfers, applyTransfer, saleBlock, targetBlock } = await load('game/transferMarket');
  const { transferDemand } = await load('game/transferAgents');
  const { tradeWindowOpen } = await load('game/transferWindow');
  const { transferWorld } = await load('game/transferWorld');
  const { feeFund } = await load('game/transferRegistry');

  function checkWorld(team, history, season, opening) {
    const world = transferWorld(team, history, season);
    assert.equal(new Set(world.map(e => e.club.id)).size, allStockClubs.length);
    const players = new Set();
    for (const { club, league, base } of world) {
      assert.ok(club.roster.length >= 8 && club.roster.length <= 14, club.id + ' roster size');
      if (club.id !== team.id) {
        const limit = rivalWageBudget(base, history);
        const wages = getTeamAnnualWages(club);
        assert.ok(wages <= limit, club.id + ' wages ' + wages + ' exceed ' + limit + ' in season ' + season);
        if (opening) assert.equal(new Set(club.roster.map(p => p.position)).size, 5, club.id + ' needs positional cover');
      }
      for (const p of club.roster) {
        assert.ok(!players.has(p.id), p.id + ' registered twice in season ' + season);
        players.add(p.id);
        if (league === 'NABL') assert.ok(p.age >= 19, p.id + ' age ' + p.age);
        if (opening) assert.equal(p.loan, undefined, 'Loan still in place after rollover');
      }
    }
    for (const f of availableMarket(history, team, world.map(c => c.club))) {
      assert.ok(!players.has(f.player.id), f.player.id + ' is still registered');
    }
    if (opening) {
      assert.ok(!team.loanedOut);
      const book = history.transferMarket;
      if (book) {
        assert.equal(book.season, season);
        assert.equal(book.bids.length + book.races.length, 0);
        assert.ok(!book.offer);
        assert.ok(book.moves.every(m => m.season >= season - 2 && m.season < season));
        for (const m of book.moves.filter(m => m.kind === 'loan' && m.season === season - 1)) {
          const parent = world.find(c => c.club.id === m.from).club;
          assert.ok(parent.roster.some(p => p.id === m.playerId), m.playerId + ' missing from ' + m.from);
        }
      }
    }
    return players.size;
  }

  function open(league, season, team, history, clubs, fixtures) {
    const initial = checkWorld(team, history, season, true);
    const openingMarket = availableMarket(history, team);
    let desk = transferDesk({ team, history, clubs, round: fixtures[0].round,
      clock: { season, clubGamesPlayed: 0, day: 0 } });
    const allocation = desk.fund;
    function apply(action) {
      const result = applyTransfer(desk.context, { ...action, serial: desk.serial });
      if (!result) return false;
      desk = transferDesk({ ...desk.context, ...result });
      return true;
    }
    function sell(kind) {
      const available = desk.context.team.roster.filter(p => !saleBlock(desk, p, kind)).sort((a, b) => a.overall - b.overall);
      for (const p of available) {
        if (!apply({ type: 'invite', kind, playerId: p.id })) continue;
        const bid = desk.bids.find(b => b.playerId === p.id && b.kind === kind);
        if (bid && apply({ type: 'accept', id: bid.id })) return;
      }
    }
    function buy(kind) {
      const list = desk.world.filter(c => c.league !== league);
      const point = season * 37 % list.length;
      let tries = 0;
      for (const { club } of [...list.slice(point), ...list.slice(0, point)]) {
        for (const p of club.roster) {
          const deal = getPlayerContract(p, club);
          if (deal.annualWage > desk.wageRoom || targetBlock(desk, club.id, p, kind)) continue;
          const want = transferDemand(p, club, desk.context.team, kind);
          const fee = Math.ceil((kind === 'permanent' ? 1.35 : 1) * want.fee / 1000) * 1000;
          if (fee > desk.fund) continue;
          if (++tries > 12) return;
          if (!apply({ type: 'offer', kind, playerId: p.id, clubId: club.id, fee, minutes: Math.min(28, want.minutes + 2) })) continue;
          const id = desk.offer.id;
          if (desk.offer.status === 'accepted' && apply({ type: 'medical', id }) && apply({ type: 'sign', id })) return;
          assert.ok(apply({ type: 'withdraw', id }));
        }
      }
    }
    sell('loan');
    if (team.roster.length > 10 && season % 2 === 0) sell('permanent');
    buy('loan');
    if (team.roster.length <= 11 && season % 2 === 0) buy('permanent');

    let game = 0, bids = 0;
    return {
      team: desk.context.team, history: desk.context.history,
      freeAgents: openingMarket.length,
      positions: new Set(openingMarket.map(e => e.player.position)).size,
      afterGame(team, history, day) {
        const round = fixtures[game++]?.round;
        if (!tradeWindowOpen({ history, round })) return history;
        const next = advanceTransfers({ team, history, clubs, round,
          clock: { season, clubGamesPlayed: game, day: 0 },
          currentInjury: (id, pid) => history.rivalWorkload?.injuries?.[pid]
            ? rivalInjuryForStaff(history.rivalWorkload, season, id, pid, day) : undefined,
        }, !tradeWindowOpen({ history, round: fixtures[game]?.round }));
        bids += next.transferMarket.bids.filter(b => b.id > (history.transferMarket?.serial ?? 0)).length;
        return next;
      },
      close(team, history) {
        const book = history.transferMarket;
        assert.equal(book.bids.length + book.races.length, 0);
        assert.ok(!book.offer);
        const moves = book.moves.filter(m => m.season === season);
        const ours = moves.filter(m => m.from === team.id || m.to === team.id);
        const net = ours.reduce((sum, m) => sum + (m.from === team.id ? 1 : -1) * m.fee, 0);
        assert.equal(feeFund(book, team), allocation + net);
        assert.equal(checkWorld(team, history, season, false), initial);
        return { bids, loans: ours.filter(m => m.kind === 'loan').length, net,
          buys: ours.filter(m => m.to === team.id && m.kind === 'permanent').length,
          sales: ours.filter(m => m.from === team.id && m.kind === 'permanent').length,
          rivals: moves.length - ours.length };
      },
    };
  }
  return { open, checkWorld };
}
