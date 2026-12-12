import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(() => vite.close());
const mod = path => vite.ssrLoadModule('/src/' + path + '.ts');
const {SAVE_VERSION,makeLocalSeasonSave,encodeLocalSeasonSave,decodeLocalSeasonSave} = await mod('game/localSave');
const {createEmptyCareerHistory} = await mod('types/careerSave');
const {defaultTactics} = await mod('game/tactics');
const {teams} = await mod('data/teams');

function sampleSave() {
  const history = {...createEmptyCareerHistory(), champions:[{season:41,teamId:'bristol-breakers'}]};
  return makeLocalSeasonSave([],defaultTactics,[],teams[0].id,'Balanced',null,teams[0],[],[],
    441,0,{currentSeason:42,careerPhase:'Regular Season',careerHistory:history});
}

test('modern save with a career history survives a complete export and import', () => {
  const save = sampleSave();
  assert.equal(save.version,SAVE_VERSION);
  const decoded=decodeLocalSeasonSave(encodeLocalSeasonSave(save));
  assert.ok(decoded);
  assert.deepEqual(decoded.careerHistory.champions,save.careerHistory.champions);
});

test('modern save with missing or damaged archive is rejected rather than silently reset', () => {
  const save=sampleSave();
  const noHistory={...save};
  delete noHistory.careerHistory;
  assert.equal(decodeLocalSeasonSave(JSON.stringify(noHistory)),null);
  assert.equal(decodeLocalSeasonSave(JSON.stringify({...save,careerHistory:{}})),null);
  assert.equal(decodeLocalSeasonSave(JSON.stringify({...save,careerHistory:{...save.careerHistory,champions:null}})),null);
});

test('unsupported future save version is rejected instead of downgraded', () => {
  const save=sampleSave();
  assert.equal(decodeLocalSeasonSave(JSON.stringify({...save,version:SAVE_VERSION+1})),null);
});

test('genuine legacy saves may still migrate without modern history fields', () => {
  const save=sampleSave();
  const legacy={...save,version:1};
  delete legacy.careerHistory;
  const migrated=decodeLocalSeasonSave(JSON.stringify(legacy));
  assert.ok(migrated);
  assert.equal(migrated.version,SAVE_VERSION);
  assert.ok(Array.isArray(migrated.careerHistory.champions));
});
