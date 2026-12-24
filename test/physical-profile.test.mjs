import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());

const { physicalProfile, physicalCourtEffects, heightFeetInches, physicalProfileRows } = await server.ssrLoadModule('/src/game/physicalProfile.ts');
const { playerSkills } = await server.ssrLoadModule('/src/game/playerSkills.ts');
const { detailedSkills } = await server.ssrLoadModule('/src/game/courtSkills.ts');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { startMatch, finishMatch } = await server.ssrLoadModule('/src/game/simulateGame.ts');
const { startLiveCoaching, tickLiveCoaching } = await server.ssrLoadModule('/src/game/liveCoaching.ts');
const { createSeededRng } = await server.ssrLoadModule('/src/game/rng.ts');

const roster = teams.flatMap(({ roster }) => roster);
const derive = (player) => physicalProfile(player, detailedSkills(player, playerSkills(player)));
test('combine measurements are repeatable, plausible in game and distinguish height from jump reach', () => {
  for (const player of roster) {
    const p = derive(player);
    assert.deepEqual(derive(JSON.parse(JSON.stringify(player))), p);
    assert.ok(p.height >= 181 && p.height <= 219);
    assert.ok(p.handLength >= 17 && p.handLength <= 28);
    assert.ok(p.footLength >= 25 && p.footLength <= 36);
    assert.ok(p.handSpan >= 18 && p.handSpan <= 26);
    assert.ok(p.weight >= 70 && p.weight <= 126);
    assert.ok(p.wingspan >= p.height - 2 && p.wingspan <= p.height + 16);
    assert.ok(p.reach > p.height && p.approachJump > p.standingJump);
    assert.ok(p.benchFive % 2.5 === 0 && p.legStrength <= 99);
  }
  const all = roster.map(derive);
  assert.ok(all.some((p) => all.some((q) => q.height >= p.height + 8 && q.reach + q.approachJump < p.reach + p.approachJump)));
  assert.equal(heightFeetInches(213), '7′0″');
});

test('different measurements give bounded advantages only in their relevant outcomes', () => {
  const base = { reach: 246, height: 195, wingspan: 202, weight: 98, handSpan: 22, standingJump: 64, approachJump: 77, benchFive: 72.5, legStrength: 72 };
  const neutral = physicalCourtEffects(base);
  const running = physicalCourtEffects({ ...base, approachJump: 95 });
  assert.ok(running.rimFinish > neutral.rimFinish);
  assert.equal(running.rimContest, neutral.rimContest);
  const standing = physicalCourtEffects({ ...base, standingJump: 80 });
  assert.ok(standing.rimContest > neutral.rimContest && standing.boxOut > neutral.boxOut);
  assert.equal(standing.rimFinish, neutral.rimFinish);
  assert.ok(physicalCourtEffects({ ...base, benchFive: 90 }).contactContest > neutral.contactContest);
  assert.ok(physicalCourtEffects({ ...base, weight: 109 }).contactContest > neutral.contactContest);
  assert.ok(physicalCourtEffects({ ...base, legStrength: 85 }).boxOut > neutral.boxOut);
  assert.ok(physicalCourtEffects({ ...base, wingspan: 215 }).perimeterContest > neutral.perimeterContest);
  assert.ok(physicalCourtEffects({ ...base, handSpan: 24 }).ballControl > neutral.ballControl);
  assert.equal(physicalCourtEffects({ ...base, approachJump: 150 }).rimFinish, .024);
});

test('new fixtures apply body measurements in quick and live simulations, preserving old fixtures and saved rules', () => {
  const [home, away] = teams;
  const game = startMatch(home, away, { tipOffOnly: true, collectSpots: true, rimFinishes: false });
  const copy = JSON.parse(JSON.stringify(game));
  assert.equal(copy.physicalMatchups, true);
  const old = { ...copy, physicalMatchups: undefined };
  const finish = (match) => finishMatch(match, createSeededRng(311));
  assert.deepEqual(finish(game), finish(copy));
  assert.notDeepEqual(finish(game), finish(old));
  const runLive = (match) => {
    let state = startLiveCoaching(match, 'home');
    const rng = createSeededRng(381);
    for (let i = 0; i < 12; i++) state = tickLiveCoaching(match, state, rng);
    return state.periods;
  };
  assert.deepEqual(runLive(game), runLive(copy));
  assert.notDeepEqual(runLive(game), runLive(old));
});


test('descriptive physical measurements preserve legacy fields and protect unscouted profiles', () => {
  const sample = roster[0], traits = detailedSkills(sample, playerSkills(sample)), saved = JSON.stringify(sample);
  const body = derive(sample), aged = derive({...sample, age:sample.age+1});
  for (const key of ['height','weight','wingspan','reach','handSpan','handLength','footLength']) assert.equal(body[key],aged[key],key);
  const old = ({height,wingspan,reach,weight,handSpan,standingJump,approachJump,benchFive,legStrength}) =>
    ({height,wingspan,reach,weight,handSpan,standingJump,approachJump,benchFive,legStrength});
  assert.deepEqual(physicalCourtEffects(body),physicalCourtEffects(old(body)));
  const rows = mode => Object.fromEntries(physicalProfileRows(sample,traits,mode).flatMap(g=>g.rows));
  assert.ok(Object.values(rows('unknown')).every(v=>v==='Unknown'));
  const familiar=rows('public');
  assert.match(familiar.Height,/^\d+–\d+ cm$/);
  assert.match(familiar.Weight,/^\d+–\d+ kg$/);
  assert.ok(Object.entries(familiar).filter(([k])=>k!=='Height'&&k!=='Weight').every(([,v])=>v==='Unknown'));
  const assessed=rows('assessed');
  for(const key of ['Height','Weight','Wingspan','Hand length','Foot length','Running vertical']) assert.match(assessed[key],/^\d+–\d+ (cm|kg)$/);
  assert.equal(assessed.Acceleration,'Unknown');
  const exact=rows('exact');
  assert.equal(exact['Foot length'],body.footLength+' cm');
  assert.equal(exact['Hand length'],body.handLength+' cm');
  assert.equal(exact.Acceleration,String(traits.acceleration));
  assert.equal(JSON.stringify(sample),saved,'viewing measurements must never mutate an old save');
});
