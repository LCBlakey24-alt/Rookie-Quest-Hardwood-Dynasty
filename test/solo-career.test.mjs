import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { competitions, leagueKeys } = await server.ssrLoadModule('/src/data/competitions.ts');
const { listSoloCareers, readSoloCareers, saveSoloCareer, soloSavePrefix, soloUpgradeCost, soloDevelopment, soloGameXp, soloTrainingWindow, trainSoloSkill, upgradeSoloSkill, startSoloFixture, finishSoloFixture, soloFixtures, soloPlayer, soloOffers, signSoloOffer, soloSeasonNumber } = await server.ssrLoadModule('/src/game/soloCareer.ts');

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

function localSlots(t) {
  const slots = Object.create({
    getItem(key) { return this[key] ?? null; },
    setItem(key, text) { this[key] = text; },
  });
  const before = globalThis.window;
  globalThis.window = { localStorage: slots };
  t.after(() => { if (before === undefined) delete globalThis.window; else globalThis.window = before; });
  return slots;
}

test('saved halftime rosters, fixture order and results stay bound to one career across leagues', t => {
  const slots = localSlots(t);
  for (const league of leagueKeys) {
    const initial = { version: 1, id: 'reload', name: 'Reese Brooks', position: 'SG', number: '07', face: 5,
      seed: 271, league, clubId: competitions[league].teams[1].id, games: [] };
    saveSoloCareer(initial);
    const trained = trainSoloSkill(initial, 'mid', soloTrainingWindow(initial).key);
    saveSoloCareer(trained, initial);
    assert.throws(() => saveSoloCareer(initial, initial), /updated elsewhere/);
    const halftime = startSoloFixture(trained, 'corner', 'Corner Spacer');
    assert.equal(soloTrainingWindow(halftime).remaining, 0);
    saveSoloCareer(halftime, trained);
    const [loaded] = listSoloCareers();
    assert.equal(loaded.face, 5, league);
    const final = finishSoloFixture(loaded, 'Lead Creator');
    assert.deepEqual(final.games, finishSoloFixture(halftime, 'Lead Creator').games);
    saveSoloCareer(final, loaded);
    assert.deepEqual(listSoloCareers()[0].games, final.games);
    delete slots[soloSavePrefix + initial.id];
  }
});

test('invalid slots are counted, preserved on disk and isolated from resumable players', t => {
  const slots = localSlots(t);
  const good = { version: 1, id: 'kept', name: 'Jo Rivers', position: 'C', number: '20', face: 0,
    seed: 100, league: 'BSBL', clubId: competitions.BSBL.teams[0].id, games: [] };
  saveSoloCareer(good);
  const corrupt = [
    c => { c.halftime.match.home.team.id = 'wrong-team'; },
    c => { c.halftime.match.firstHalf.awayScore += 1; },
    c => { c.halftime.match.firstHalf.homeBoxScore = {}; },
    c => { c.halftime.match.home.team.roster = []; c.halftime.match.away.team.roster = []; },
    c => { c.games[0].points = -100; },
    c => { c.games[0].homeScore = c.games[0].awayScore; },
    c => { c.games[0].points = c.games[0].homeScore + c.games[0].awayScore + 1; },
    c => { c.games[0].assists = 1.5; },
    c => { c.upgrades = { mid: 99 }; },
  ];
  for (const [i, damage] of corrupt.entries()) {
    const slot = { ...good, id: 'broken-' + i };
    const finished = finishSoloFixture(startSoloFixture(slot, 'finish', 'Automatic'), 'Automatic');
    const pending = structuredClone(startSoloFixture(finished, 'pass', 'Lead Creator'));
    damage(pending);
    slots.setItem(soloSavePrefix + slot.id, JSON.stringify(pending));
  }
  const before = { ...slots };
  assert.deepEqual(readSoloCareers(), { careers: [good], unreadable: corrupt.length });
  assert.deepEqual({ ...slots }, before);
});

test('career XP keeps accumulating after every skill reaches 99 without offering unusable points or sessions', t => {
  localSlots(t);
  let career = { version: 1, id: 'veteran', name: 'Jo Rivers', position: 'PG', number: '00', face: 2,
    seed: 101, league: 'NABL', clubId: competitions.NABL.teams[0].id, games: [] };
  // Give a long-running player enough real fixture XP to buy every remaining rating.
  for (let year = 1; year <= 5; year++) {
    const games = soloFixtures(career).map(f => ({ fixtureId: f.id, drill: 'pass', role: 'Automatic',
      homeScore: 80, awayScore: 69, minutes: 23, points: 12, rebounds: 3, assists: 4 }));
    career = signSoloOffer({ ...career, games }, career.clubId);
  }
  const ratings = soloPlayer(career).skills;
  const budget = Object.values(ratings).reduce((sum, rating) => sum + 99 - rating, 0);
  assert.equal(soloDevelopment(career).spendable, budget);
  for (const [skill, rating] of Object.entries(ratings)) {
    for (let n = rating; n < 99; n++) career = upgradeSoloSkill(career, skill);
  }
  const progress = soloDevelopment(career);
  assert.equal(progress.maxed, true);
  assert.equal(progress.spendable, 0);
  assert.equal(progress.points, Math.floor(progress.xp / 100) * 2 - budget);
  assert.equal(soloTrainingWindow(career).remaining, 0);
  saveSoloCareer(career);
  const [veteran] = listSoloCareers();
  assert.deepEqual(soloDevelopment(veteran), progress);
  const after = finishSoloFixture(startSoloFixture(veteran, 'finish', 'Automatic'), 'Lead Creator');
  assert.ok(soloDevelopment(after).xp > progress.xp);
  assert.equal(soloDevelopment(after).spendable, 0);
  assert.deepEqual(soloPlayer(after).skills, soloPlayer(career).skills);
});

function progressionRookie() {
  return { version: 1, id: 'progression', name: 'Casey Mason', position: 'SF', number: '37', face: 4,
    seed: 191, league: 'NABL', clubId: competitions.NABL.teams[0].id, games: [] };
}

function gameSample(career, count) {
  const games = soloFixtures(career).slice(0, count).map(f => ({ fixtureId: f.id, drill: 'pass', role: 'Automatic',
    homeScore: 80, awayScore: 69, minutes: 23, points: 12, rebounds: 3, assists: 4 }));
  return { ...career, games };
}

test('unversioned players preserve original overall, passive growth, paid prices, identity and contract rules', t => {
  localSlots(t);
  const rookie = progressionRookie();
  const start = soloPlayer(rookie);
  const legacy = { ...gameSample(rookie, 12), upgrades: { mid: 6 } };
  saveSoloCareer(legacy);
  const [loaded] = listSoloCareers();
  assert.deepEqual(loaded, legacy);
  assert.equal(soloPlayer(loaded).overall, 70);
  assert.equal(soloPlayer(loaded).skills.pass, start.skills.pass + 12 + 4);
  assert.equal(soloPlayer(loaded).skills.finish, start.skills.finish + 4);
  assert.equal(soloPlayer(loaded).skills.mid, start.skills.mid + 6);
  assert.equal(soloUpgradeCost(loaded, 'mid'), 1);
  assert.equal(soloDevelopment(loaded).points, 2);
  assert.throws(() => saveSoloCareer({ ...loaded, progression: 2 }, loaded), /original development rules/);
  const end = gameSample(loaded, 82);
  const signed = signSoloOffer(end, soloOffers(end)[2].team.id);
  assert.equal(signed.progression, undefined);
  assert.equal(soloPlayer(signed).overall, 88);
  assert.equal(signed.face, 4);
  assert.equal(signed.number, '37');
});

test('new rookie skills grow from training and purchases, with a temporary warm-up after five uses', t => {
  localSlots(t);
  const rookie = { ...progressionRookie(), progression: 2 };
  const base = soloPlayer(rookie);
  assert.deepEqual(base, soloPlayer(progressionRookie()));
  let career = gameSample(rookie, 10);
  assert.equal(soloDevelopment(career).level, 5);
  assert.equal(soloDevelopment(career).nextOverallLevel, 7);
  assert.equal(soloPlayer(career).overall, 70);
  assert.equal(soloPlayer(career).skills.pass, base.skills.pass + 5);
  assert.equal(soloPlayer(career).skills.finish, base.skills.finish);
  assert.equal(soloPlayer(career, 'pass').skills.pass, base.skills.pass + 6);
  for (const expected of [1, 1, 1, 2, 2]) {
    assert.equal(soloUpgradeCost(career, 'mid'), expected);
    const before = soloDevelopment(career).points;
    career = upgradeSoloSkill(career, 'mid');
    assert.equal(soloDevelopment(career).points, before - expected);
  }
  assert.equal(soloDevelopment(career).points, 1);
  assert.equal(upgradeSoloSkill(career, 'mid'), career);
  assert.equal(soloUpgradeCost(career, 'handle'), 1);
  career = trainSoloSkill(career, 'mid', soloTrainingWindow(career).key);
  assert.equal(soloPlayer(career).skills.mid, base.skills.mid + 6);
  assert.equal(soloUpgradeCost(career, 'mid'), 2);
  assert.equal(soloDevelopment(career).points, 1);
  const half = startSoloFixture(career, 'pass', 'Automatic');
  saveSoloCareer(half);
  const [loaded] = listSoloCareers();
  const match = loaded.halftime.match;
  const side = match.home.team.id === career.clubId ? match.home : match.away;
  assert.equal(side.team.roster.find(p => p.id === base.id).skills.pass, base.skills.pass + 6);
  const finished = finishSoloFixture(loaded, 'Automatic');
  assert.deepEqual(soloPlayer(finished).skills, soloPlayer(career).skills);
  const end = gameSample(finished, 82);
  const camp = trainSoloSkill(end, 'pass', soloTrainingWindow(end).key);
  assert.equal(soloPlayer(camp).skills.pass, base.skills.pass + 7);
  const signed = signSoloOffer(camp, soloOffers(camp)[2].team.id);
  assert.equal(signed.progression, 2);
  assert.equal(signed.face, 4);
  assert.equal(signed.number, '37');
  assert.equal(soloUpgradeCost(signed, 'mid'), 2);
  assert.deepEqual(soloDevelopment(signed), soloDevelopment(camp));
  assert.deepEqual(soloPlayer(signed).skills, soloPlayer(camp).skills);
});

test('the new overall curve tapers through long seasons and reaches 88 at level 110', () => {
  let career = { ...progressionRookie(), progression: 2 };
  for (const overall of [78, 82, 86]) {
    const end = gameSample(career, 82);
    assert.equal(soloPlayer(end).overall, overall);
    career = signSoloOffer(end, career.clubId);
  }
  const before = soloDevelopment(gameSample(career, 26));
  assert.equal(before.level, 109);
  assert.equal(before.overall, 87);
  assert.equal(before.nextOverallLevel, 110);
  const after = soloDevelopment(gameSample(career, 27));
  assert.equal(after.level, 110);
  assert.equal(after.overall, 88);
  assert.equal(after.nextOverallLevel, undefined);
});

test('individual workout progress carries across camp, signing and reload, separately from purchases', t => {
  localSlots(t);
  const rookie = { ...progressionRookie(), progression: 2 };
  const base = soloPlayer(rookie).skills.mid;
  let career = rookie;
  for (const [i, gain] of [1, 2, 3, 3].entries()) {
    career = gameSample(career, i);
    career = trainSoloSkill(career, 'mid', soloTrainingWindow(career).key);
    assert.equal(soloPlayer(career).skills.mid, base + gain);
    assert.equal(soloDevelopment(career).xp, i * 40 + (i + 1) * 25);
    assert.equal(soloUpgradeCost(career, 'mid'), 1);
  }
  const end = gameSample(career, 82);
  const camp = trainSoloSkill(end, 'mid', soloTrainingWindow(end).key);
  const signed = signSoloOffer(upgradeSoloSkill(camp, 'mid'), soloOffers(camp)[1].team.id);
  saveSoloCareer(signed);
  const [loaded] = listSoloCareers();
  assert.equal(soloPlayer(loaded).skills.mid, base + 6);
  const trained = trainSoloSkill(loaded, 'mid', soloTrainingWindow(loaded).key);
  assert.equal(soloPlayer(trained).skills.mid, base + 7);
  assert.equal(soloDevelopment(trained).workouts.mid, 5);
  assert.equal(soloPlayer({ ...trained, progression: undefined }).skills.mid,
    Math.min(99, soloPlayer({ ...trained, progression: undefined, history: trained.history.map(x => ({ ...x, workouts: [] })), workouts: [] }).skills.mid + 7));
});
