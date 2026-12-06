import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { BSBL_RULES, seededDrawKey } = await mod('competitionRules');
const { createSeededRng } = await mod('rng');
const { defaultTactics } = await mod('tactics');
const { startMatch, simulateGame } = await mod('simulateGame');
const { startLiveCoaching, tickLiveCoaching, finishLiveCoaching, liveTime, eligibleLivePlayers,
  selectLiveFive, setLiveFive, validLiveCoaching } = await mod('liveCoaching');
const sideKeys = ['home', 'away'];
const press = { ...defaultTactics, defensiveStyle: 'Press' };

test('every BSBL opponent pairing, at home and away, reconciles both match modes', () => {
  const bonus = new Set();
  const fixtures = new Set();
  for (const home of teams) for (const away of teams) {
    if (home.id === away.id) continue;
    const context = home.name + ' vs ' + away.name;
    fixtures.add(context);
    const seed = seededDrawKey(home.id, away.id);
    const options = { competitionRulesId: BSBL_RULES.id, homeTactics: press, awayTactics: press,
      collectSpots: true, collectImpact: true, collectPlaybook: true, enablePlaybook: true };
    const quick = simulateGame(home, away, { ...options, rng: createSeededRng(seed) });
    const match = startMatch(home, away, { ...options, tipOffOnly: true });
    let live = startLiveCoaching(match, seed % 2 ? 'home' : 'away');
    const rng = createSeededRng(seed);
    for (let tick = 0; tick < 200 && !liveTime(live).finished; tick++) live = tickLiveCoaching(match, live, rng);
    const completed = finishLiveCoaching(match, JSON.parse(JSON.stringify(live)));
    assert.ok(completed, context);
    for (const key of ['homeScore','awayScore','winnerTeamId','homeBoxScore','awayBoxScore','quarterScores','teamFouls','overtimePeriods']) {
      assert.deepEqual(quick[key], completed[key], context + ' ' + key);
    }
    assert.equal(quick.competitionRulesId, BSBL_RULES.id, context);
    assert.notEqual(quick.homeScore, quick.awayScore, context);
    assert.equal(quick.quarterScores.length, 4, context);

    // Verify club ownership and totals for both the managed club and opponent.
    for (const side of sideKeys) {
      const club = match[side].team;
      const rows = quick[side + 'BoxScore'];
      const score = quick[side + 'Score'];
      const clubFouls = quick.teamFouls[side];
      const confirmed = new Set(club.roster.map((p) => p.id));
      assert.equal(clubFouls.length, 4, context);
      assert.equal(new Set(rows.map((row) => row.playerId)).size, rows.length, context);
      assert.ok(rows.every((row) => row.teamId === club.id && confirmed.has(row.playerId)), context);
      assert.equal(rows.reduce((sum, row) => sum + row.points, 0), score, context);
      assert.equal([...quick.quarterScores, ...(quick.overtimePeriods ?? [])].reduce((sum, period) => sum + period[side + 'Score'], 0), score, context);
      for (const row of rows) {
        const { zones, ft } = row.shooting;
        assert.equal(row.points, 2 * (zones.rim[0] + zones.paint[0] + zones.mid[0])
          + 3 * (zones.corner[0] + zones.above[0]) + ft[0], context + ' ' + row.playerName);
      }
      assert.equal(rows.reduce((sum, row) => sum + row.minutes, 0), 200 + 25 * (quick.overtimePeriods?.length ?? 0), context);
      assert.equal(rows.reduce((sum, row) => sum + row.personalFouls, 0), clubFouls.reduce((a,b) => a+b,0), context);
      assert.ok(rows.every((row) => row.personalFouls >= 0 && row.personalFouls <= 5), context);
      if (live.feed.some((line) => line.includes(club.name + ' defensive foul') && line.includes('Bonus: two free throws.'))) bonus.add(club.id);
    }
  }
  assert.equal(fixtures.size, teams.length * (teams.length - 1));
  assert.deepEqual([...bonus].sort(), teams.map((club) => club.id).sort());
});

test('every BSBL roster can replace a fouled-out player on both sides of the match', () => {
  for (const [index, club] of teams.entries()) for (const side of sideKeys) {
    const rival = teams[(index + 1) % teams.length];
    const [home, away] = side === 'home' ? [club, rival] : [rival, club];
    const context = club.name + ' ' + side;
    const match = startMatch(home, away, { competitionRulesId: BSBL_RULES.id, tipOffOnly: true, homeTactics: press, awayTactics: press });
    let state = startLiveCoaching(match, side);
    const five = selectLiveFive(match, state, side);
    assert.equal(five.length, 5, context);
    state = setLiveFive(match, state, five);
    state.personalFouls[side] = Object.fromEntries(five.map((id) => [id, 4]));
    state.teamFouls[side][0] = 20;
    let foulOut;
    for (let seed = 1; seed < 100 && !foulOut; seed++) {
      const next = tickLiveCoaching(match, state, createSeededRng(seed));
      if (five.some((id) => next.personalFouls[side][id] === 5)) foulOut = next;
    }
    assert.ok(foulOut, context);
    const restored = JSON.parse(JSON.stringify(foulOut));
    assert.ok(validLiveCoaching(restored, match, club.id), context);
    assert.equal(restored.manualFive.length, 5, context);
    const out = five.filter((id) => restored.personalFouls[side][id] === 5);
    const incoming = restored.manualFive.filter((id) => !five.includes(id));
    assert.equal(incoming.length, out.length, context);
    assert.ok(incoming.every((id) => club.roster.some((p) => p.id === id)), context);
    assert.ok(out.every((id) => !eligibleLivePlayers(match, restored).some((p) => p.id === id)), context);
    assert.strictEqual(setLiveFive(match, restored, five), restored, context);
    assert.equal(restored.periods[0][side + 'BoxScore'].reduce((sum, row) => sum + row.minutes, 0), 5, context);
    assert.ok(incoming.every((id) => restored.periods[0][side + 'BoxScore'].some((row) => row.playerId === id && row.appeared)), context);
  }
});
