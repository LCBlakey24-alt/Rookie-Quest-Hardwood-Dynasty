import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { studioRecipe, makeCareerAppearance, isStudioAppearance, studioPlatePath } = await mod('game/careerPortraits');
const { resumePortraitCohort } = await mod('game/portraitCohorts');
const { createEmptyCareerHistory } = await mod('types/careerSave');

test('established careers keep the exact recipe maths their faces were saved with', () => {
  // Frozen draws: a change here would redraw every face in existing saves.
  const expected = [
    [{ version: 2, seed: 97, detailSeed: 1 }, [5, 0, 1, 0]],
    [{ version: 2, seed: 7, detailSeed: 2 }, [20, 0, 1, 0]],
    [{ version: 2, seed: 123456, detailSeed: 654321 }, [13, 1, 2, 1]],
  ];
  for (const [appearance, [plate, eyes, nose, mouth]] of expected) {
    const r = studioRecipe(appearance);
    assert.deepEqual([r.plate, r.eyes, r.nose, r.mouth], [plate, eyes, nose, mouth]);
  }
});

test('a career cast from the third donor bank widens every donor pool without moving the head', () => {
  const sameHead = [
    [{ version: 2, seed: 97, detailSeed: 1, faces: 3 }, [5, 3, 0, 1]],
    [{ version: 2, seed: 7, detailSeed: 2, faces: 3 }, [20, 2, 0, 1]],
    [{ version: 2, seed: 123456, detailSeed: 654321, faces: 3 }, [13, 1, 2, 2]],
  ];
  for (const [appearance, [plate, eyes, nose, mouth]] of sameHead) {
    const r = studioRecipe(appearance);
    assert.deepEqual([r.plate, r.eyes, r.nose, r.mouth], [plate, eyes, nose, mouth]);
    assert.equal(studioRecipe({ ...appearance, faces: undefined }).plate, r.plate);
  }
  const cohort = { version: 1, seed: 424242, firstSeason: 1, faces: 3 };
  const seen = { eyes: new Set(), nose: new Set(), mouth: new Set() };
  for (let i = 0; i < 400; i++) {
    const appearance = makeCareerAppearance('intake-5-' + i, cohort);
    assert.equal(appearance.version, 2);
    assert.equal(appearance.faces, 3);
    assert.ok(isStudioAppearance(appearance));
    const r = studioRecipe(appearance);
    for (const feature of ['eyes', 'nose', 'mouth']) {
      assert.ok(r[feature] >= 0 && r[feature] <= 3, feature);
      seen[feature].add(r[feature]);
    }
    // A generated face always includes a new photographic feature.
    assert.ok(r.eyes !== 0 || r.nose !== 0);
    // The identity itself is the cohort's: only the donor pool widened.
    const established = makeCareerAppearance('intake-5-' + i, { ...cohort, faces: undefined });
    assert.deepEqual([established.seed, established.detailSeed], [appearance.seed, appearance.detailSeed]);
  }
  for (const feature of ['eyes', 'nose', 'mouth']) assert.equal(seen[feature].size, 4, feature);
});

test('resumed careers never opt into the new bank, and the atlas path and validator agree on it', () => {
  const resumed = resumePortraitCohort({ careerHistory: createEmptyCareerHistory(), currentSeason: 7,
    careerPhase: 'Regular Season', rngSeed: 11 });
  assert.equal(resumed.careerHistory.portraitCohort.faces, undefined);
  assert.ok(isStudioAppearance({ version: 2, seed: 1, detailSeed: 1, faces: 3 }));
  assert.ok(!isStudioAppearance({ version: 2, seed: 1, detailSeed: 1, faces: 2 }));
  assert.match(studioPlatePath(0, false, 3), /\/01-features2\.webp$/);
  assert.match(studioPlatePath(0, true, 3), /compact\/01-features2\.webp$/);
  assert.match(studioPlatePath(0, false, true), /\/01-features\.webp$/);
});
