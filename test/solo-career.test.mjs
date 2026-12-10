import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { competitions, leagueKeys } = await server.ssrLoadModule('/src/data/competitions.ts');
const { startSoloFixture, finishSoloFixture, soloFixtures, soloPlayer } = await server.ssrLoadModule('/src/game/soloCareer.ts');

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
