import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false, watch: null } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { allStockClubs, competitions, leagueKeys, fixturesForLeague } = await load('data/competitions');
const { fixtureKits, shirtContrast } = await load('game/fixtureUniforms');
const { matchPresentation, reportClub, reportPlayer, withMatchPortraits } = await load('game/matchPresentation');
const { simulateGame, startMatch } = await load('game/simulateGame');
const { createSeededRng } = await load('game/rng');
const { startLiveCoaching, liveTime, tickLiveCoaching, finishLiveCoaching } = await load('game/liveCoaching');
const { archiveRecordings, readRecording } = await load('game/replayArchive');
const { gameStar } = await load('game/broadcast');
const { uniformFabric } = await load('game/uniformFabric');
const { clubOffer, startingManagement } = await load('game/clubOffer');
const { departmentMembers, normaliseDepartment, dutyLead } = await load('game/staffDepartment');
const { venueClasses } = await load('game/arenaDevelopment');
const { venueImage, roomImage } = await load('components/venueArt');
const copy = value => JSON.parse(JSON.stringify(value));

test('every opening schedule auto-pick passes the measured chest contrast threshold', () => {
  const teams = new Map(allStockClubs.map(t => [t.id, t]));
  let games = 0;
  for (const league of leagueKeys) {
    for (const game of fixturesForLeague(league, 1)) {
      const home = teams.get(game.homeTeamId), away = teams.get(game.awayTeamId);
      const kits = fixtureKits(home, away, 1, game.id);
      assert.ok(shirtContrast(home, kits.home, away, kits.away) >= 3, league + ' ' + game.id);
      games++;
    }
  }
  assert.ok(games > 0);
  const host = teams.get('newcastle-knights'), road = teams.get('glasgow-giants');
  const manual = { home: 'home', away: 'home', homeId: host.id, awayId: road.id, season: 1, fixtureId: 'test' };
  assert.ok(shirtContrast(host, 'home', road, 'home') < 1.33);
  assert.equal(fixtureKits(host, road, 1, 'test').away, 'away');
  assert.equal(fixtureKits(host, road, 1, 'test', manual).away, 'home');
});

test('archived stock and custom kits survive edits and JSON without saving duplicate rosters', () => {
  const [home, away] = competitions.BSBL.teams;
  const edited = { ...away, kit: { pattern: 'fade', away: '#dd4488', squadNumbers: { abc: '11' } } };
  const pair = { home: 'home', away: 'away' };
  const receipt = copy(matchPresentation(home, edited, pair, 0));
  assert.equal(receipt.grade, 0);
  assert.equal('fittings' in receipt, false, 'a rival hall has no levels to record');
  const fitted = copy(matchPresentation(home, edited, pair, 0, { levels: { concessions: 8, seating: 2, cameras: 3, court: 5, baskets: 4, lighting: 1 }, floor: { key: 'bars' } }));
  assert.deepEqual(fitted.fittings, { baskets: 4, lighting: 1, seating: 2, cameras: 3, court: 5, floor: { key: 'bars' } });
  assert.doesNotMatch(JSON.stringify(receipt), /roster|squadNumbers|logoUrl/);
  const later = { ...home, kit: { pattern: 'plain', away: '#112233' } };
  assert.deepEqual(uniformFabric(reportClub(later, receipt, 'home'), 'home'), uniformFabric(home, 'home'));
  assert.deepEqual(uniformFabric(reportClub(away, receipt, 'away'), 'away'), uniformFabric(edited, 'away'));
  assert.equal(reportClub(later, undefined, 'home'), later);
});

test('only managed final boxes capture match-day faces, without copying private or image data', () => {
  const [home, away] = copy(competitions.BSBL.teams);
  const appearance = { version: 2, seed: 121, detailSeed: 4, bank: 2, faces: 3 };
  home.roster[0].appearance = { ...appearance, image: 'data:image/webp;base64,private' };
  const game = simulateGame(home, away, { rng: createSeededRng(46) });
  const original = copy(game);
  const saved = copy(withMatchPortraits(game, home, away));
  assert.deepEqual(copy(game), original);
  assert.equal(JSON.stringify(original).includes('appearance'), false);
  assert.deepEqual(saved.firstHalf, original.firstHalf);
  assert.deepEqual(saved.topPerformers, original.topPerformers);
  assert.ok(JSON.stringify(saved).length - JSON.stringify(original).length < 700);
  const row = saved.homeBoxScore.find(p => p.playerId === home.roster[0].id);
  assert.deepEqual(row.appearance, appearance);
  assert.ok(saved.awayBoxScore.every(p => p.position && !p.appearance));
  const moved = { ...home, roster: [] };
  assert.deepEqual(copy(reportPlayer(moved, row)), {
    id: row.playerId, name: row.playerName, position: home.roster[0].position, appearance, age: home.roster[0].age,
  });
  assert.equal(reportPlayer(away, row), undefined);
  // Existing reports can still recover a known starter after a transfer.
  const legacy = original.homeBoxScore.find(p => p.playerId === row.playerId);
  assert.equal(reportPlayer(moved, legacy).name, legacy.playerName);
  for (const club of [moved, home]) {
    assert.equal(reportPlayer(club, legacy).age, undefined);
    assert.equal(reportPlayer(club, { ...row, age: undefined }).age, undefined);
    assert.equal(reportPlayer(club, { ...row, age: '25' }).age, undefined);
  }
  assert.equal(reportPlayer(moved, { ...legacy, playerName: 'Different identity' }), undefined);
  assert.equal(reportPlayer(moved, { ...row, playerId: 'missing', appearance: { version: 2, seed: -1 } }), undefined);
});

test('archived film keeps a generated award winner’s face and position after the roster changes', () => {
  const [home, away] = copy(competitions.BSBL.teams);
  for (const team of [home, away]) team.roster.forEach((p, i) => {
    p.id = 'intake-' + team.id + '-' + i;
    p.appearance = { version: 2, seed: i, detailSeed: i + 31, reserve: i, faces: 3 };
  });
  const match = startMatch(home, away, { tipOffOnly: true, collectSpots: true });
  const rng = createSeededRng(37);
  let live = startLiveCoaching(match, 'away');
  while (!liveTime(live).finished) live = tickLiveCoaching(match, live, rng);
  const result = withMatchPortraits(finishLiveCoaching(match, live), home, away);
  const archive = copy(archiveRecordings(1, [result], []));
  assert.equal(archive[0].game.homeBoxScore, undefined);
  const restored = readRecording(archive[0].game);
  const star = gameStar(restored);
  const team = star.teamId === home.id ? home : away;
  const player = team.roster.find(p => p.id === star.playerId);
  const replacement = { ...player, age: player.age + 8, position: 'C', appearance: { version: 1, seed: 5 } };
  for (const roster of [[], [replacement]]) {
    const portrait = reportPlayer({ ...team, roster }, star);
    assert.deepEqual(copy(portrait.appearance), player.appearance);
    assert.equal(portrait.position, player.position);
    assert.equal(portrait.age, player.age);
  }
});

test('all opening clubs retain separate identities, staff portraits, delegated duties and report authors', () => {
  const ids = new Set(), names = new Set();
  for (const club of allStockClubs) {
    const offered = clubOffer(club).currentStaff;
    assert.equal(offered.length, 4);
    assert.equal(new Set(offered.map(person => person.portrait)).size, 4);
    const routine = startingManagement('staff-led', offered[1].id, club.id);
    const dept = normaliseDepartment(copy(routine).department);
    assert.deepEqual(departmentMembers(dept), offered);
    assert.equal(routine.reportLeadId, offered[1].id);
    assert.equal(dutyLead(dept, 'training').member.name, offered[2].name);
    assert.equal(dutyLead(dept, 'lineup').member.id, offered[0].id);
    for (const person of offered) {
      assert.ok(!ids.has(person.id), person.id);
      assert.ok(!names.has(person.name), person.name);
      ids.add(person.id);
      names.add(person.name);
      assert.ok(existsSync('public/art/staff-portraits/' + person.portrait + '.webp'));
    }
  }
  assert.equal(departmentMembers(normaliseDepartment({ hires: [] }))[0].id, 'staff-mara-owen');
});

test('each building grade has a panorama and a complete set of interior views', () => {
  const unique = new Set();
  for (const grade of venueClasses.keys()) {
    const photo = venueImage(grade);
    assert.ok(!unique.has(photo));
    unique.add(photo);
    for (const file of [photo, ...['locker', 'office', 'training'].map(key => roomImage(grade, key))]) {
      assert.ok(existsSync('public/' + file.replace(/^\.?\//, '')), file);
    }
  }
});
