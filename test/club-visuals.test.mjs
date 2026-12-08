import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFileSync } from 'node:fs';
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
      assert.equal(side.trim, team.tertiaryColor ?? team.secondaryColor);
    }
    assert.equal(clubTypeface(team.id).family, clubTheme(team).family);
  }
  const p = generateProspectClass(8, 123)[0];
  assert.deepEqual(portraitTexture(p), portraitTexture(ageCareerPlayer(p)));
  assert.equal(clubStrip({ ...teams[0], name: 'Custom team', shortName: 'ABC' }, 'home').wordmark, 'ABC');
  const created = { ...teams[0], name: 'Spilsby Stags', city: 'Spilsby', shortName: 'STG', brand: { base: '#2a182d' } };
  assert.equal(clubStrip(created, 'home').wordmark, 'Stags');
  assert.equal(clubStrip(created, 'away').wordmark, 'Spilsby');
  assert.equal(clubStrip({ ...created, kit: { ...created.kit, homeText: 'Original wordmark' } }, 'home').wordmark, 'Original wordmark');
});

test('extreme custom palettes keep dark surfaces and readable accents without changing picked kit colours', async () => {
  const { clubTheme, contrast, blend } = await server.ssrLoadModule('/src/game/clubTheme.ts');
  const selections = ['#ffffff', '#000000', '#fff795', '#15959e', '#ff186b', '#672c82', '#565977', '#f7941e'];
  for (const base of selections) for (const primaryColor of selections) for (const secondaryColor of selections) {
    const team = { ...teams[0], primaryColor, secondaryColor, brand: { base, font: 'london-lionsgate' } };
    const t = clubTheme(team);
    assert.equal(t.family, 'Cinzel');
    assert.equal(t.rawBase, base);
    assert.equal(t.primary, primaryColor);
    assert.equal(clubStrip(team, 'home').body, primaryColor);
    assert.ok(contrast('#f3f5f7', t.canvas) >= 12);
    for (const surface of [t.canvas, t.ink, t.slate, t.supportingSurface, t.heroPrimary, t.heroSecondary, blend(t.ink,t.accent,.09)]) {
      assert.ok(contrast(t.accent,surface)>=4.5, JSON.stringify({ base, primaryColor, secondaryColor, surface, accent:t.accent }));
    }
  }
});

test('kit lettering, colour picks and separate strips survive save with chosen pigments and optional outline', () => {
  const team = { ...teams[0], name: 'Moonlight Ravens', primaryColor: '#fcf3b7', brand: { base: '#fff7aa', font: 'newcastle-knights' },
    kit: { pattern: 'bolt', awayPattern: 'tide', away: '#17172c', homeText: 'RAVENS', awayText: 'Moonlight', homeNumber: '#f9efb1',
      awayNumber: '#f8e982', outline: null } };
  const raw = JSON.stringify({ version: 12, results: [], tactics: {}, selectedTeamId: team.id, selectedTeamState: team });
  const saved = decodeLocalSeasonSave(encodeLocalSeasonSave(decodeLocalSeasonSave(raw))).selectedTeamState;
  assert.deepEqual(saved.brand, team.brand);
  assert.deepEqual(saved.kit, team.kit);
  const home = clubStrip(saved, 'home'), away = clubStrip(saved, 'away');
  assert.equal(home.lowContrast, true);
  assert.equal(home.number, team.kit.homeNumber);
  assert.equal(away.number, '#f8e982');
  assert.equal(away.outline, 'none');
  assert.equal(home.wordmark, 'RAVENS');
  assert.equal(away.wordmark, 'Moonlight');
  assert.equal(away.pattern, 'tide');
  const customOutline = { ...saved, kit: { ...saved.kit, outline: '#ffffff' } };
  assert.equal(clubStrip(customOutline, 'home').outline, '#ffffff');
});


test('alternate kit overrides survive a save without changing the home strip, club palette or face', () => {
  const team = teams[0];
  const design = { base: '#182327', trim: '#182327', number: '#182327', outline: null, pattern: 'tide',
    font: 'london-lionsgate', wordmark: 'HARBOUR' };
  const edited = { ...team, kit: normalizeClubKit({ pattern: 'breakwater', away: '#eceaea',
    strips: { alternate: design } }, team.id, team.primaryColor) };
  const raw = JSON.stringify({ version: 12, results: [], tactics: {}, selectedTeamId: team.id, selectedTeamState: edited });
  const restored = decodeLocalSeasonSave(encodeLocalSeasonSave(decodeLocalSeasonSave(raw))).selectedTeamState;
  const kit = clubStrip(restored, 'alternate');
  assert.deepEqual([kit.body, kit.trim, kit.number, kit.outline, kit.font, kit.pattern, kit.wordmark],
    [design.base, design.trim, design.number, 'none', design.font, design.pattern, design.wordmark]);
  assert.equal(kit.lowContrast, true);
  assert.deepEqual(clubStrip(restored, 'home'), clubStrip(team, 'home'));
  assert.deepEqual(portraitRecipe(restored.roster[0]), portraitRecipe(team.roster[0]));
  assert.equal(clubStrip({ ...team, kit: undefined }, 'alternate').body, team.secondaryColor);
});

test('unconfigured overseas clubs keep a stable packaged font and tinted canvas on neutral panels', async () => {
  const { nablTeams } = await server.ssrLoadModule('/src/data/nabl.ts');
  const { clubTheme, clubFontChoices, normalizeClubBrand } = await server.ssrLoadModule('/src/game/clubTheme.ts');
  const themes = nablTeams.map(clubTheme);
  assert.ok(new Set(themes.map(theme => theme.family)).size > 1);
  assert.ok(new Set(themes.map(theme => theme.canvas)).size > 1);
  assert.equal(new Set(themes.map(theme => theme.slate)).size, 1);
  for (const club of nablTeams) {
    const theme = clubTheme(club);
    assert.ok(clubFontChoices.some(font => font.family === theme.family));
    assert.equal(clubTheme({ ...club, name: 'Renamed' }).family, theme.family);
    assert.equal(normalizeClubBrand(undefined, club).base, theme.canvas);
    assert.equal(clubTheme({ ...club, brand: { base: '#111322', font: 'london-lionsgate' } }).family, 'Cinzel');
  }
});

test('media-day head plates follow the exact player through reload and transfer, while a different seed keeps its own face', async () => {
  const { portraitPlate } = await server.ssrLoadModule('/src/game/clubVisuals.ts');
  const { nablTeams } = await server.ssrLoadModule('/src/data/nabl.ts');
  const orlando = nablTeams.find(t => t.id === 'nabl-orl');
  const players = [...teams[0].roster, ...orlando.roster];
  assert.equal(new Set(players.map(player => portraitPlate(player))).size, players.length);
  for (const player of players) {
    const file = player.name.toLowerCase().replaceAll(' ', '-');
    const compact = portraitPlate(player, true);
    assert.ok(compact.endsWith('/art/portraits/compact/' + file + '.webp'));
    const thumbnail = readFileSync(new URL('../public' + compact, import.meta.url));
    const dossier = readFileSync(new URL('../public' + portraitPlate(player), import.meta.url));
    assert.equal(thumbnail.toString('ascii', 8, 12), 'WEBP');
    assert.ok(thumbnail.length < dossier.length);
    const plate = portraitPlate(player);
    assert.ok(plate.endsWith('/art/portraits/' + file + '.webp'));
    const signed = { ...player, age: player.age + 3, appearance: makeAppearance(player.id) };
    const team = { ...teams[1], roster: [...teams[1].roster, signed] };
    const raw = JSON.stringify({ version: 12, results: [], tactics: {}, selectedTeamId: team.id, selectedTeamState: team });
    const resumed = decodeLocalSeasonSave(encodeLocalSeasonSave(decodeLocalSeasonSave(raw)));
    assert.equal(portraitPlate(resumed.selectedTeamState.roster.find(p => p.id === player.id)), plate);
    const other = { ...player, appearance: makeAppearance(player.id + '-alternate') };
    assert.equal(portraitPlate(other), undefined);
    assert.equal(portraitPlate(other, true), undefined);
  }
  assert.equal(portraitPlate({ id: 'future-draft-player', appearance: makeAppearance('bristol-3') }), undefined);
});

test('unconfigured international kits have stable varied patterns and a separate alternate cut', async () => {
  const { nablTeams } = await server.ssrLoadModule('/src/data/nabl.ts');
  assert.ok(new Set(nablTeams.map(team => clubStrip(team, 'home').pattern)).size >= 8);
  for (const team of nablTeams) {
    const home = clubStrip(team, 'home').pattern;
    const alternate = clubStrip(team, 'alternate').pattern;
    assert.notEqual(home, alternate);
    const kit = normalizeClubKit(undefined, team.id, team.primaryColor);
    assert.equal(clubStrip({ ...team, kit }, 'alternate').pattern, alternate);
    for (const side of ['home', 'away', 'alternate']) {
      assert.equal(clubStrip({ ...team, kit: { pattern: 'crown', away: '#fefefe' } }, side).pattern, 'crown');
    }
  }
});

test('every opening pro and college player has individual facial features that survive changing clubs', async () => {
  const { allStockClubs } = await server.ssrLoadModule('/src/data/competitions.ts');
  const { collegeTeams } = await server.ssrLoadModule('/src/data/collegeTeams.ts');
  const { portraitTexture } = await server.ssrLoadModule('/src/game/clubVisuals.ts');
  const clubs = [...allStockClubs, ...collegeTeams(1, 123)];
  const faces = new Set();
  for (const club of clubs) {
    for (const player of club.roster) {
      const face = p => JSON.stringify([portraitRecipe(p), portraitTexture(p)]);
      const signature = face(player);
      assert.ok(!faces.has(signature), 'Repeated face on ' + club.name + ': ' + player.name);
      faces.add(signature);
      assert.equal(face({ ...player, age: player.age + 1, teamId: 'new-club' }), signature);
    }
  }
  assert.equal(faces.size, clubs.reduce((n, club) => n + club.roster.length, 0));
});
