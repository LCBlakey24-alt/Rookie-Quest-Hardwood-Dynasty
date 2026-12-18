// Run with node test/soak/solo-career.mjs NABL 7 [legacy].
// Use every training opportunity to expose early ceilings on long schedules.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
const { competitions } = await server.ssrLoadModule('/src/data/competitions.ts');
const solo = await server.ssrLoadModule('/src/game/soloCareer.ts');
const { scheduledRoundDay } = await server.ssrLoadModule('/src/game/fixtureCalendar.ts');
const league = process.argv[2] ?? 'NABL';
const years = Number(process.argv[3] ?? 7);
const storage = Object.create({
  getItem(key) { return this[key] ?? null; },
  setItem(key, value) { this[key] = value; },
  removeItem(key) { delete this[key]; },
});
globalThis.window = { localStorage: storage };

function save(next, previous, reload = false) {
  solo.saveSoloCareer(next, previous);
  if (!reload) return next;
  const [loaded] = solo.listSoloCareers();
  assert.deepEqual(loaded, JSON.parse(JSON.stringify(next)));
  return loaded;
}

function train(career) {
  const slot = solo.soloTrainingWindow(career);
  let next = career;
  if (slot.remaining) {
    const skills = solo.soloPlayer(career).skills;
    const weakest = Object.keys(skills).sort((a, b) => skills[a] - skills[b])[0];
    next = save(solo.trainSoloSkill(career, weakest, slot.key), career);
    assert.notEqual(next, career);
  }
  return spend(next);
}

function spend(career) {
  while (true) {
    const skills = solo.soloPlayer(career).skills;
    const points = solo.soloDevelopment(career).spendable;
    const target = Object.keys(skills).filter(k => skills[k] < 99 && solo.soloUpgradeCost(career, k) <= points)
      .sort((a, b) => skills[a] - skills[b])[0];
    if (!target) return career;
    const next = solo.upgradeSoloSkill(career, target);
    assert.notEqual(next, career);
    career = save(next, career);
  }
}

try {
  assert.ok(competitions[league] && Number.isInteger(years) && years > 0);
  let career = save({ version: 1, ...(process.argv[4] === 'legacy' ? {} : { progression: 2 }), id: 'solo-audit', seed: 191,
    face: 4, number: '00', league, clubId: competitions[league].teams[0].id, position: 'PG', name: 'Casey Mason', games: [] }, undefined, true);
  let day = 0;
  for (let season = 1; season <= years; season++) {
    const schedule = solo.soloFixtures(career);
    assert.equal(new Set(schedule.map(f => f.id)).size, schedule.length);
    for (const [index, fixture] of schedule.entries()) {
      const today = scheduledRoundDay(career.league, season, fixture.round);
      assert.ok(today > day);
      day = today;
      career = train(career);
      const skills = solo.soloPlayer(career).skills;
      const drill = [...solo.soloDrills].sort((a, b) => skills[a] - skills[b])[0];
      const last = index === schedule.length - 1;
      const half = save(solo.startSoloFixture(career, drill, 'Lead Creator'), career, index === 0 || last);
      const played = solo.finishSoloFixture(half, 'Automatic');
      if (!index) assert.deepEqual(solo.finishSoloFixture(JSON.parse(JSON.stringify(half)), 'Automatic').games, played.games);
      const game = played.games.at(-1);
      assert.ok(game.minutes > 0 && Number.isInteger(game.minutes) && game.homeScore !== game.awayScore);
      career = spend(save(played, half, last));
    }
    for (let i = 0; i < solo.campSessions; i++) career = train(career);
    const player = solo.soloPlayer(career);
    const ratings = Object.values(player.skills);
    const { level, xp, maxed } = solo.soloDevelopment(career);
    assert.ok(ratings.every(r => r >= 1 && r <= 99));
    assert.equal(maxed, ratings.every(r => r === 99));
    assert.equal(solo.soloOffers(career).length, 3);
    console.log(JSON.stringify({ league, season, games: career.games.length, level, xp, overall: player.overall,
      average: Number((ratings.reduce((a, b) => a + b) / ratings.length).toFixed(1)), maxed }));
    career = save(solo.signSoloOffer(career, career.clubId), career, true);
    assert.deepEqual(solo.soloPlayer(career).skills, player.skills);
  }
} finally {
  await server.close();
}
