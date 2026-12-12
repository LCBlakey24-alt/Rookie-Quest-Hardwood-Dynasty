import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { competitions, leagueKeys } = await server.ssrLoadModule('/src/data/competitions.ts');
const { soloDevelopment, soloGameXp, soloTrainingWindow, trainSoloSkill, upgradeSoloSkill, startSoloFixture, finishSoloFixture, soloFixtures, soloPlayer, soloOffers, signSoloOffer, soloSeasonNumber } = await server.ssrLoadModule('/src/game/soloCareer.ts');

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

test('current and archived fixtures fund levels and upgrades exactly once; a halftime save keeps its roster', () => {
  const old = { version: 1, id: 'player-growth', seed: 17, face: 1, number: '11', league: 'BSBL',
    clubId: competitions.BSBL.teams[0].id, position: 'PG', name: 'Alex Mason', games: [] };
  const fixtures = soloFixtures(old);
  const prior = fixtures.slice(0, 3).map(f => ({ fixtureId: f.id, drill: 'pass', role: 'Automatic',
    homeScore: 82, awayScore: 70, minutes: 20, points: 10, rebounds: 3, assists: 2 }));
  const legacy = { ...old, games: prior };
  assert.equal(soloDevelopment(legacy).xp, 120);
  assert.equal(soloDevelopment(legacy).points, 2);
  assert.equal(soloGameXp({ points: 40, rebounds: 20, assists: 20 }), 40);
  const slot = soloTrainingWindow(legacy);
  const trained = trainSoloSkill(legacy, 'handle', slot.key);
  assert.equal(soloPlayer(trained).skills.handle, soloPlayer(legacy).skills.handle + 1);
  assert.equal(soloDevelopment(trained).xp, 145);
  assert.equal(trainSoloSkill(trained, 'mid', slot.key), trained);
  const improved = upgradeSoloSkill(trained, 'mid');
  assert.equal(soloPlayer(improved).skills.mid, soloPlayer(trained).skills.mid + 1);
  const spent = upgradeSoloSkill(improved, 'mid');
  assert.equal(soloDevelopment(spent).points, 0);
  assert.equal(upgradeSoloSkill(spent, 'mid'), spent);
  const pending = startSoloFixture(spent, 'finish', 'Automatic');
  const side = pending.halftime.match.home.team.id === old.clubId ? 'home' : 'away';
  assert.equal(pending.halftime.match[side].team.roster.at(-1).skills.mid, soloPlayer(spent).skills.mid);
  assert.equal(trainSoloSkill(pending, 'mid', soloTrainingWindow(pending).key), pending);
  const pendingWithPoints = startSoloFixture(legacy, 'finish', 'Automatic');
  assert.equal(upgradeSoloSkill(pendingWithPoints, 'mid'), pendingWithPoints);
  const done = finishSoloFixture(JSON.parse(JSON.stringify(pending)), 'Automatic');
  assert.equal(soloDevelopment(done).xp, 145 + soloGameXp(done.games.at(-1)));
  assert.equal(soloTrainingWindow(done).remaining, 1);
});

test('three offseason sessions award permanent skill and XP gains and the next season unlocks a fresh workout', () => {
  const entry = { version: 1, id: 'camp', name: 'Riley Gray', position: 'SF', number: '12', face: 0, seed: 91, league: 'BSBL',
    clubId: competitions.BSBL.teams[1].id, games: [] };
  const games = soloFixtures(entry).map(f => ({ fixtureId: f.id, drill: 'pass', role: 'Automatic',
    homeScore: 80, awayScore: 69, minutes: 13, points: 3, rebounds: 1, assists: 1 }));
  let career = { ...entry, games };
  const base = soloDevelopment(career);
  const original = soloPlayer(career).skills.freeThrow;
  for (let remaining = 3; remaining > 0; remaining--) {
    const slot = soloTrainingWindow(career);
    assert.equal(slot.phase, 'offseason');
    assert.equal(slot.remaining, remaining);
    career = trainSoloSkill(career, 'freeThrow', slot.key);
    assert.equal(trainSoloSkill(career, 'above', slot.key), career);
  }
  assert.equal(trainSoloSkill(career, 'mid', soloTrainingWindow(career).key), career);
  assert.equal(soloDevelopment(career).xp, base.xp + 150);
  assert.ok(soloDevelopment(career).level > base.level);
  assert.equal(soloPlayer(career).skills.freeThrow, original + 6);
  const veteran = { ...entry, history: [{ league: entry.league, clubId: entry.clubId, games },
    { league: entry.league, clubId: entry.clubId, games }] };
  assert.ok(soloDevelopment(veteran).points > 0);
  assert.equal(soloPlayer(veteran).skills.pass, 99);
  assert.equal(upgradeSoloSkill(veteran, 'pass'), veteran);
  assert.equal(trainSoloSkill(veteran, 'pass', soloTrainingWindow(veteran).key), veteran);
  const advanced = signSoloOffer(career, soloOffers(career)[2].team.id);
  assert.deepEqual(soloDevelopment(advanced), soloDevelopment(career));
  assert.deepEqual(soloPlayer(advanced).skills, soloPlayer(career).skills);
  assert.equal(advanced.history[0].workouts.length, 3);
  assert.equal(soloTrainingWindow(advanced).phase, 'season');
  assert.equal(soloTrainingWindow(advanced).remaining, 1);
});
