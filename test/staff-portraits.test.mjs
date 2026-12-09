import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { advanceStaffPipeline, candidatesForDepartment, normaliseDepartment, staffCandidates } = await mod('game/staffDepartment');
const { makeCareerAppearance } = await mod('game/careerPortraits');
const { staffAptitude } = await mod('game/careerPipeline');
const { teams } = await mod('data/teams');

const cohort = { version: 1, seed: 909, firstSeason: 1 };

// staffAptitude draws from a per-ID RNG, so pick retiree IDs until one clears
// the 72-rating pipeline bar; the suffix keeps the player's real ID prefix.
function retire(base, appearance) {
  for (let i = 0; i < 40; i++) {
    const id = i ? `${base}${i}` : base;
    const player = { ...teams[0].roster[0], id, name: 'Marcus Vale', age: 36, appearance };
    const { teaching, spottingTalent } = staffAptitude(player);
    if (Math.max(teaching, spottingTalent) >= 72) return player;
  }
  throw new Error('No retiree cleared the pipeline bar');
}

test('a retiring player joins the staff pipeline with his saved face, and it survives save normalisation', () => {
  const player = retire('intake-9-4', undefined);
  const face = makeCareerAppearance(player.id, cohort);
  player.appearance = face;
  const { department } = advanceStaffPipeline(undefined, [player], 12, 4242);
  const alumni = department?.pipeline?.find(({ id }) => id === 'staff-alumni-' + player.id);
  assert.ok(alumni, 'The retiree joined the pipeline');
  assert.equal(alumni.formerPlayerId, player.id);
  assert.deepEqual(alumni.appearance, face);
  // The portrait follows the save through JSON and normalisation.
  const restored = normaliseDepartment(JSON.parse(JSON.stringify(department)));
  const kept = restored?.pipeline?.find(({ id }) => id === 'staff-alumni-' + player.id);
  assert.deepEqual(kept?.appearance, face);
  assert.ok(candidatesForDepartment(restored).some(row => row.id === alumni.id && row.appearance?.seed === face.seed));
});

test('a stock-roster retiree keeps his player ID so the illustrated face redraws, and named staff carry no face', () => {
  const player = retire('bristol-3', undefined);
  const { department } = advanceStaffPipeline(undefined, [player], 8, 77);
  const alumni = department?.pipeline?.find(({ id }) => id === 'staff-alumni-' + player.id);
  assert.ok(alumni, 'The retiree joined the pipeline');
  assert.equal(alumni.formerPlayerId, player.id);
  assert.equal(alumni.appearance, undefined);
  for (const member of staffCandidates) {
    assert.equal(member.appearance, undefined, member.id);
    assert.equal(member.formerPlayerId, undefined, member.id);
  }
});
