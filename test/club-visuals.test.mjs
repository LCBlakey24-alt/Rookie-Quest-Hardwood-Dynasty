import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { clubStrip, portraitRecipe, makeAppearance, normalizeClubKit } = await server.ssrLoadModule('/src/game/clubVisuals.ts');
const { generateProspectClass, ageCareerPlayer } = await server.ssrLoadModule('/src/game/careerPipeline.ts');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await server.ssrLoadModule('/src/game/localSave.ts');

test('portrait appearance is seeded per career, stored with the player, and stable through aging and kit changes', () => {
  const p = generateProspectClass(2, 123)[0];
  const other = generateProspectClass(2, 456)[0];
  assert.equal(p.id, other.id);
  assert.notDeepEqual(p.appearance, other.appearance);
  const team = { ...teams[0], roster: [...teams[0].roster, p], kit: { pattern: 'tide', away: '#e3f2fa' } };
  const save = decodeLocalSeasonSave(JSON.stringify({ version: 12, results: [], tactics: {}, selectedTeamId: team.id, selectedTeamState: team }));
  const resumed = decodeLocalSeasonSave(encodeLocalSeasonSave(save));
  const signed = resumed.selectedTeamState.roster.find((x) => x.id === p.id);
  assert.deepEqual(signed.appearance, p.appearance);
  assert.deepEqual(portraitRecipe(ageCareerPlayer(signed)), portraitRecipe(p));
  assert.deepEqual(portraitRecipe({ id: p.id, appearance: p.appearance }), portraitRecipe(p));
  assert.deepEqual(resumed.selectedTeamState.kit, team.kit);
  assert.notEqual(clubStrip(teams[1], 'home').body, clubStrip(team, 'home').body);
});

test('all 12 stock patterns differ and away defaults contrast the home strip', () => {
  const home = teams.map((t) => clubStrip(t, 'home'));
  assert.equal(new Set(home.map(({ pattern }) => pattern)).size, 12);
  assert.ok(teams.every((t) => clubStrip(t, 'home').body !== clubStrip(t, 'away').body));
  assert.equal(clubStrip({ ...teams[0], kit: { pattern: 'crown', away: '#7c3aed' } }, 'away').body, '#7c3aed');
  assert.deepEqual(normalizeClubKit({ pattern: 'garbage', away: 'none' }, teams[0].id, teams[0].primaryColor),
    normalizeClubKit(undefined, teams[0].id, teams[0].primaryColor));
});

test('large generated population uses all visible portrait feature choices without exact repeated recipes', () => {
  const samples = Array.from({ length: 1000 }, (_, i) => portraitRecipe({ id: `sample-${i}`, appearance: makeAppearance(`career:${i}`) }));
  assert.equal(new Set(samples.map((a) => JSON.stringify(a))).size, 1000);
  assert.equal(new Set(samples.map(({ skin }) => skin)).size, 10);
  assert.equal(new Set(samples.map(({ hair }) => hair)).size, 10);
  assert.equal(new Set(samples.map(({ beard }) => beard)).size, 7);
  assert.equal(new Set(samples.map(({ face }) => face)).size, 5);
  assert.deepEqual(portraitRecipe({ id: 'old-save' }), portraitRecipe({ id: 'old-save' }));
});

test('stock wordmarks match the club and every home/away pairing meets the design contrast target', async () => {
  const { contrast, clubTypeface, clubTheme } = await server.ssrLoadModule('/src/game/clubTheme.ts');
  const { portraitTexture } = await server.ssrLoadModule('/src/game/clubVisuals.ts');
  for (const team of teams) {
    const home = clubStrip(team, 'home');
    const away = clubStrip(team, 'away');
    assert.ok(contrast(home.body.toLowerCase(), away.body.toLowerCase()) >= 3, team.name);
    for (const side of [home, away]) {
      assert.notEqual(side.wordmark, team.shortName);
      assert.ok(team.name.includes(side.wordmark), team.name);
      assert.ok(contrast(side.text, side.body) >= 4.5, team.name);
      assert.ok(contrast(side.trim, side.body) >= 2, team.name);
    }
    assert.equal(clubTypeface(team.id).family, clubTheme(team).family);
  }
  const p = generateProspectClass(8, 123)[0];
  assert.deepEqual(portraitTexture(p), portraitTexture(ageCareerPlayer(p)));
  assert.equal(clubStrip({ ...teams[0], name: 'Custom team', shortName: 'ABC' }, 'home').wordmark, 'ABC');
});
