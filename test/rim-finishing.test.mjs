import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());

const { canDunk, chooseRimFinish, rimFinishingInput, rimFinishingRatings, rimFinishLabels } = await server.ssrLoadModule('/src/game/rimFinishing.ts');
const { physicalProfile } = await server.ssrLoadModule('/src/game/physicalProfile.ts');
const { playerSkills } = await server.ssrLoadModule('/src/game/playerSkills.ts');
const { detailedSkills } = await server.ssrLoadModule('/src/game/courtSkills.ts');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { startMatch, finishMatch } = await server.ssrLoadModule('/src/game/simulateGame.ts');
const { startLiveCoaching, tickLiveCoaching } = await server.ssrLoadModule('/src/game/liveCoaching.ts');
const { createSeededRng } = await server.ssrLoadModule('/src/game/rng.ts');

const body = { reach: 260, height: 206, wingspan: 218, weight: 105, handSpan: 23, standingJump: 62, approachJump: 82, benchFive: 80, legStrength: 83 };
const ratings = Object.fromEntries(Object.keys(rimFinishLabels).map((key) => [key, 75]));

test('all six finishing styles use distinct ratings; no dunk is selected below the required reach', () => {
  for (const [roll, context] of [[.03, 'contact'], [.45, 'driving'], [.95, 'standing']]) {
    const dunk = chooseRimFinish(ratings, body, false, 72, roll, .04);
    const layup = chooseRimFinish(ratings, body, false, 72, roll, .95);
    assert.equal(dunk.style, context + 'Dunk');
    assert.equal(layup.style, context + 'Layup');
    const lowReach = { ...body, reach: 219 };
    assert.equal(chooseRimFinish(ratings, lowReach, false, 72, roll, 0).style, context + 'Layup');
  }
  const approachOnly = { ...body, reach: 240 };
  assert.equal(canDunk(approachOnly, 'standingDunk'), false);
  assert.equal(canDunk(approachOnly, 'drivingDunk'), true);
  assert.equal(canDunk(approachOnly, 'contactDunk'), false);
  assert.ok(rimFinishingInput(70, 85) > rimFinishingInput(70, 65));
});

test('jump and strength feed different technique ratings, while players keep varied profiles', () => {
  const player = teams[0].roster[1];
  const skills = playerSkills(player);
  const traits = detailedSkills(player, skills);
  const measured = physicalProfile(player, traits);
  const base = rimFinishingRatings(player, skills.finish, traits, measured);
  const stronger = rimFinishingRatings(player, skills.finish, traits, { ...measured, benchFive: measured.benchFive + 15, legStrength: measured.legStrength + 10 });
  assert.ok(stronger.contactDunk > base.contactDunk && stronger.contactLayup > base.contactLayup);
  assert.equal(stronger.drivingLayup, base.drivingLayup);
  const spring = rimFinishingRatings(player, skills.finish, traits, { ...measured, standingJump: measured.standingJump + 10 });
  assert.ok(spring.standingDunk > base.standingDunk);
  assert.equal(spring.drivingDunk, base.drivingDunk);
  assert.equal(Object.keys(base).length, 6);
});

test('live play names all six techniques across games; old paused fixtures retain original play calls', () => {
  const [home, away] = teams;
  const match = startMatch(home, away, { tipOffOnly: true, collectSpots: true });
  const old = startMatch(home, away, { tipOffOnly: true, collectSpots: true, rimFinishes: false });
  assert.equal(JSON.parse(JSON.stringify(match)).rimFinishes, true);
  const phrases = Object.values(rimFinishLabels).map((name) => name.toLowerCase());
  const seen = new Set();
  for (let seed = 1; seed <= 10; seed++) {
    let live = startLiveCoaching(match, 'home');
    const rng = createSeededRng(seed);
    for (let i = 0; i < 40; i++) live = tickLiveCoaching(match, live, rng);
    for (const phrase of phrases) if (live.feed.some((line) => line.includes(phrase))) seen.add(phrase);
  }
  assert.equal(seen.size, 6);
  const next = (m) => tickLiveCoaching(m, startLiveCoaching(m, 'home'), createSeededRng(85));
  assert.deepEqual(next(JSON.parse(JSON.stringify(match))), next(match));
  assert.ok(phrases.every((phrase) => next(old).feed.every((line) => !line.includes(phrase))));
  assert.notDeepEqual(finishMatch(match, createSeededRng(222)), finishMatch(old, createSeededRng(222)));
});
