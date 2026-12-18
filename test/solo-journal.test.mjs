import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { competitions, leagueKeys } = await vite.ssrLoadModule('/src/data/competitions.ts');
const { soloFixtures, startSoloFixture, finishSoloFixture, signSoloOffer, soloOffers, saveSoloCareer, listSoloCareers } =
  await vite.ssrLoadModule('/src/game/soloCareer.ts');
const { soloJournal, soloPeer } = await vite.ssrLoadModule('/src/game/soloJournal.ts');
const rookie = (league = 'BSBL') => ({
  version: 1, progression: 2, id: 'story', seed: 23, name: 'Riley Hart', face: 2, number: '13', position: 'PG',
  league, clubId: competitions[league].teams[0].id, games: [],
});
const result = (career, index, overrides = {}) => {
  const fixture = soloFixtures(career)[index];
  const home = fixture.homeTeamId === career.clubId;
  return { fixtureId: fixture.id, drill: 'pass', role: 'Lead Creator', homeScore: home ? 92 : 90, awayScore: home ? 90 : 92,
    points: 5, rebounds: 3, assists: 4, minutes: 19, ...overrides };
};

test('all leagues record a real opposing player at the same position, and no rivalry at halftime', () => {
  for (const league of leagueKeys) {
    const career = rookie(league);
    const pending = startSoloFixture(career, 'finish', 'Automatic');
    const half = soloJournal(pending);
    assert.equal(half.headline.label, 'Halftime');
    assert.equal(half.totals.games, 0);
    assert.equal(half.moments.length, 0);
    assert.equal(half.rivals.length, 0);
    const current = finishSoloFixture(JSON.parse(JSON.stringify(pending)), 'Automatic');
    const first = soloJournal(current);
    const [record] = first.rivals;
    assert.equal(record.club.id, half.opponent.id);
    const comparison = soloPeer(record, current);
    assert.equal(comparison.games, 1, league);
    assert.equal(comparison.player.position, career.position);
    assert.equal(comparison.own, current.games[0].points);
    assert.ok(record.club.roster.some(p => p.id === comparison.player.id && p.name === comparison.player.name));
    assert.deepEqual(soloJournal(JSON.parse(JSON.stringify(current))), first);
  }
});

test('milestones cross multiple thresholds just once and retain the original club on a league switch', () => {
  const career = rookie();
  career.games = soloFixtures(career).map((_, i) => result(career, i));
  career.games[0] = result(career, 0, { points: 51, assists: 10, rebounds: 11 });
  const journal = soloJournal(career);
  for (const title of ['25 career points', '50 career points', 'First double-double', 'First triple-double', 'Pro debut']) {
    const events = journal.moments.filter(m => m.title === title);
    assert.equal(events.length, 1);
    assert.equal(events[0].entry.fixture.id, career.games[0].fixtureId);
  }
  assert.equal(journal.totals.games, 22);
  assert.equal(journal.totals.points, 156);
  assert.equal(journal.targets.find(t => t.stat === 'points').next, 250);
  assert.equal(journal.character.title, 'Team first');
  assert.ok(journal.rivals.every(row => row.wins === 2 && row.close === 2));
  assert.equal(soloPeer(journal.rivals[0], career), undefined);
  const offer = soloOffers(career)[2];
  const moved = signSoloOffer({ ...career, tracked: 'assists' }, offer.team.id);
  const updated = soloJournal(moved);
  assert.equal(updated.tracking, 'assists');
  assert.deepEqual(updated.totals, journal.totals);
  assert.deepEqual(updated.moments, journal.moments);
  assert.equal(updated.headline.label, 'Contract signed');
  assert.ok(updated.headline.text.includes(offer.team.name));
  assert.ok(updated.headline.text.includes(journal.club.name));
  assert.ok(updated.rivals.every(row => !row.next));
  moved.games = [result(moved, 0)];
  assert.equal(soloJournal(moved).totals.games, 23);
  assert.equal(soloJournal(moved).latest.season, 2);
});

test('club rivalries respect both score orientations and never imply individual games from missing evidence', () => {
  const career = rookie();
  const fixtures = soloFixtures(career);
  const opponentId = f => f.homeTeamId === career.clubId ? f.awayTeamId : f.homeTeamId;
  const rematch = fixtures.findIndex((f, i) => i > 0 && opponentId(f) === opponentId(fixtures[0]));
  const club = competitions.BSBL.teams.find(t => t.id === opponentId(fixtures[0]));
  const player = club.roster.find(p => p.position === career.position);
  const matchup = { id: player.id, name: player.name, position: player.position, age: player.age, points: 9 };
  career.games = fixtures.slice(0, rematch).map((_, i) => result(career, i));
  career.games[0].matchup = matchup;
  const upcoming = soloJournal(career);
  assert.equal(upcoming.rivals[0].next.id, fixtures[rematch].id);
  assert.equal(upcoming.rivals[0].club.id, club.id);
  const second = result(career, rematch, { points: 20 });
  [second.homeScore, second.awayScore] = [second.awayScore, second.homeScore];
  career.games.push(second);
  const get = () => soloJournal(career).rivals.find(r => r.club.id === club.id);
  assert.equal(get().wins, 1);
  assert.equal(soloPeer(get(), career).games, 1);
  second.matchup = { ...matchup, id: 'different-player' };
  assert.equal(soloPeer(get(), career).games, 1);
  second.matchup = matchup;
  const peer = soloPeer(get(), career);
  assert.deepEqual([peer.games, peer.own, peer.theirs], [2, 25, 18]);
});

test('the personality reflects recent choices, tracking survives reload and reading the journal makes no writes', t => {
  const before = globalThis.window;
  globalThis.window = { localStorage: Object.create({
    getItem(key) { return this[key] ?? null; },
    setItem(key, value) { this[key] = value; },
  }) };
  t.after(() => { if (before === undefined) delete globalThis.window; else globalThis.window = before; });
  const entry = rookie();
  delete entry.progression;
  entry.games.push(result(entry, 0));
  assert.equal(soloJournal(entry).character.title, 'Team first');
  saveSoloCareer(entry);
  const next = { ...entry, tracked: 'rebounds', games: [...entry.games] };
  for (let i = 1; i <= 5; i++) next.games.push(result(entry, i, { assists: 1, rebounds: 8, role: 'Automatic', drill: 'defensiveBoard' }));
  saveSoloCareer(next, entry);
  const snapshot = JSON.stringify(window.localStorage);
  const [loaded] = listSoloCareers();
  const journal = soloJournal(loaded);
  assert.equal(journal.character.title, 'The workhorse');
  assert.equal(journal.tracking, 'rebounds');
  assert.equal(journal.totals.rebounds, 43);
  assert.equal(journal.targets.find(t => t.stat === 'rebounds').next, 50);
  assert.equal(JSON.stringify(window.localStorage), snapshot);
  assert.deepEqual(loaded, next);
});
