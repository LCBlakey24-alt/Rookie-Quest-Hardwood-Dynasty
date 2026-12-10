import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { competitions, leagueKeys } = await server.ssrLoadModule('/src/data/competitions.ts');
const { startSoloFixture, finishSoloFixture, soloFixtures, soloPlayer, soloOffers, signSoloOffer, soloSeasonNumber } = await server.ssrLoadModule('/src/game/soloCareer.ts');

test('a rookie plays the correct league fixture and the same second half after a save round-trip', () => {
  for (const league of leagueKeys) {
    const club = competitions[league].teams[1];
    const career = { version: 1, id: 'fixture-test', seed: 48, face: 3, number: '00', league,
      clubId: club.id, position: 'SF', name: 'Casey Mason', games: [] };
    const fixture = soloFixtures(career)[0];
    const pending = startSoloFixture(career, 'pass', 'Lead Creator');
    assert.equal(pending.halftime.fixtureId, fixture.id);
    assert.equal(startSoloFixture(pending, 'pass', 'Lead Creator'), pending);
    const side = fixture.homeTeamId === club.id ? 'home' : 'away';
    const match = pending.halftime.match;
    const id = soloPlayer(career).id;
    assert.equal(match[side].tactics.playerRoles[id], 'Lead Creator');
    assert.ok(match[side].team.roster.some(p => p.id === id));
    assert.ok(!club.roster.some(p => p.id === id));
    const reloaded = JSON.parse(JSON.stringify(pending));
    const final = finishSoloFixture(reloaded, 'Corner Spacer');
    assert.deepEqual(final.games, finishSoloFixture(pending, 'Corner Spacer').games);
    const [game] = final.games;
    assert.equal(game.fixtureId, fixture.id);
    assert.equal(game.role, 'Corner Spacer');
    assert.ok(game.minutes > 0, league);
    assert.ok(game.homeScore >= match.firstHalf.homeScore && game.awayScore >= match.firstHalf.awayScore);
    assert.equal(soloPlayer(final).skills.pass, soloPlayer(career).skills.pass + 1);
    assert.equal(finishSoloFixture(final, 'Corner Spacer'), final);
  }
});

test('offseason offers match the new club rotation and preserve the completed year in every league', () => {
  for (const league of leagueKeys) {
    const first = { version: 1, id: 'returning-player', seed: 191, face: 4, number: '00',
      league, clubId: competitions[league].teams[0].id, position: 'PG', name: 'Casey Mason', games: [] };
    const games = soloFixtures(first).map(f => ({ fixtureId: f.id, drill: 'pass', role: 'Lead Creator',
      homeScore: 93, awayScore: 89, minutes: 20, points: 9, rebounds: 3, assists: 5 }));
    const end = { ...first, games };
    assert.deepEqual(soloOffers({ ...end, games: games.slice(0, -1) }), []);
    assert.deepEqual(soloOffers(startSoloFixture(first, 'pass', 'Automatic')), []);
    assert.equal(signSoloOffer(end, 'missing-club'), end);
    const offers = soloOffers(end);
    assert.equal(new Set(offers.map(o => o.team.id)).size, 3);
    assert.equal(offers[0].team.id, first.clubId);
    assert.equal(offers[1].league, league);
    assert.notEqual(offers[2].league, league);
    assert.deepEqual(soloOffers(JSON.parse(JSON.stringify(end))).map(o => o.team.id), offers.map(o => o.team.id));
    for (const offer of offers) {
      const next = signSoloOffer(end, offer.team.id);
      assert.equal(soloSeasonNumber(next), 2);
      assert.equal(soloPlayer(next).age, 20);
      assert.deepEqual(soloPlayer(next).skills, soloPlayer(end).skills);
      assert.equal(soloPlayer(next).overall, soloPlayer(end).overall);
      assert.deepEqual(next.games, []);
      assert.deepEqual(next.history[0], { league, clubId: first.clubId, games });
      assert.equal(signSoloOffer(next, offer.team.id), next);
      const half = startSoloFixture(next, 'finish', 'Automatic').halftime;
      const side = half.match.home.team.id === next.clubId ? half.match.home : half.match.away;
      const rotation = side.rotation.find(r => r.playerId === soloPlayer(next).id);
      assert.equal(rotation.minutes, offer.minutes);
      assert.equal(rotation.isStarter, offer.starter);
      assert.equal(half.fixtureId, soloFixtures(next)[0].id);
    }
    const transfer = signSoloOffer(end, offers[2].team.id);
    const yearTwo = soloFixtures(transfer).map(f => ({ ...games[0], fixtureId: f.id }));
    const renewal = signSoloOffer({ ...transfer, games: yearTwo }, transfer.clubId);
    assert.equal(soloSeasonNumber(renewal), 3);
    assert.deepEqual(renewal.history.map(h => h.clubId), [first.clubId, transfer.clubId]);
  }
});
