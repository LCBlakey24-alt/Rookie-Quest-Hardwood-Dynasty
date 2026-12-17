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
const { matchPresentation, reportClub } = await load('game/matchPresentation');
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
  assert.doesNotMatch(JSON.stringify(receipt), /roster|squadNumbers|logoUrl/);
  const later = { ...home, kit: { pattern: 'plain', away: '#112233' } };
  assert.deepEqual(uniformFabric(reportClub(later, receipt, 'home'), 'home'), uniformFabric(home, 'home'));
  assert.deepEqual(uniformFabric(reportClub(away, receipt, 'away'), 'away'), uniformFabric(edited, 'away'));
  assert.equal(reportClub(later, undefined, 'home'), later);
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
