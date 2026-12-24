import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { allStockClubs } = await server.ssrLoadModule('/src/data/competitions.ts');
const { collegeTeams } = await server.ssrLoadModule('/src/data/collegeTeams.ts');
const { clubInsignia, clubCrestImage, clubCrestPrefix } = await server.ssrLoadModule('/src/game/clubCrests.ts');
const { clubStrip } = await server.ssrLoadModule('/src/game/clubVisuals.ts');
const { createPlaceholderCrest } = await server.ssrLoadModule('/src/game/clubIdentity.ts');
const { getStockMark } = await server.ssrLoadModule('/src/data/teamLogos.ts');
const { TeamLogo } = await server.ssrLoadModule('/src/components/TeamLogo.tsx');

test('every professional and college team has a distinct game palette and a bundled display face', async () => {
  const { clubTheme, clubFontChoices } = await server.ssrLoadModule('/src/game/clubTheme.ts');
  const families = new Set(clubFontChoices.map(choice => choice.family));
  const faces = await readFile(new URL('../src/styles/world-fonts.css', import.meta.url), 'utf8');
  const seenFaces = new Set();
  const artwork = new Set();
  const schools = collegeTeams(1, 17);
  const palettes = new Map();
  for (const club of [...allStockClubs, ...schools]) {
    const { canvas, primary, secondary, trim, family } = clubTheme(club);
    const key = [canvas, primary, secondary, trim].join('/').toLowerCase();
    assert.ok(!palettes.has(key), `${club.name} shares its colours with ${palettes.get(key)}`);
    palettes.set(key, club.name);
    assert.ok(!seenFaces.has(family), club.name);
    seenFaces.add(family);
    if (!getStockMark(club.id)) {
      const rendered = renderToStaticMarkup(createElement(TeamLogo, { club, teamId: club.id, teamName: club.name, logoSrc: club.logoUrl }));
      assert.ok(rendered.includes(`/world-crests/${club.id}.webp`), club.name);
      const file = await readFile(new URL(`../public/world-crests/${club.id}.webp`, import.meta.url));
      const hash = createHash('sha256').update(file).digest('hex');
      const compact = await readFile(new URL(`../public/world-crests/compact/${club.id}.webp`, import.meta.url));
      assert.ok(compact.byteLength < file.byteLength, club.name);
      assert.ok(!artwork.has(hash), club.name);
      artwork.add(hash);
    }
    assert.ok(families.has(family) || faces.includes(`font-family: "${family}"`), `${club.name} uses an unbundled face`);
    assert.equal(clubStrip(club, 'home').body, primary);
    assert.equal(clubStrip(club, 'alternate').body, secondary);
    assert.equal(trim, club.tertiaryColor);
    for (const side of ['home', 'away', 'alternate']) assert.equal(clubStrip(club, side).trim, trim);
    if (getStockMark(club.id)) {
      const badge = await readFile(new URL(`../public/team-crests/${club.id}.svg`, import.meta.url), 'utf8');
      assert.ok(badge.toLowerCase().includes(trim.toLowerCase()), `${club.name} trim should match its badge`);
    }
  }
  // The next college intake changes the roster independently of school identity.
  assert.deepEqual(schools.map(clubTheme), collegeTeams(7, 99).map(clubTheme));
});

test('a managed club saved before national teams received trim retains its kit colours', async () => {
  const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await server.ssrLoadModule('/src/game/localSave.ts');
  const paris = allStockClubs.find(club => club.id === 'fpl-01');
  const old = { ...paris, secondaryColor: '#111a2b', tertiaryColor: undefined };
  const raw = { version: 11, selectedTeamId: old.id, selectedTeamState: old, tactics: {}, results: [] };
  const saved = decodeLocalSeasonSave(encodeLocalSeasonSave(decodeLocalSeasonSave(JSON.stringify(raw)))).selectedTeamState;
  assert.notEqual(paris.secondaryColor, old.secondaryColor);
  assert.equal(clubStrip(saved, 'home').trim, old.secondaryColor);
  assert.equal(clubStrip(saved, 'alternate').body, old.secondaryColor);
});

test('all professional and college club slots resolve to a named motif or an existing original British badge', () => {
  const fullMarks = new Set();
  for (const team of [...allStockClubs, ...collegeTeams(1, 17)]) {
    if (getStockMark(team.id)) { fullMarks.add(team.id); continue; }
    assert.ok(clubInsignia(team.name), team.name);
    assert.ok(team.logoUrl.startsWith(clubCrestPrefix), team.name);
    assert.ok(!fullMarks.has(team.logoUrl), team.name);
    fullMarks.add(team.logoUrl);
    assert.equal(team.logoUrl, clubCrestImage(team), team.name);
    assert.doesNotMatch(decodeURIComponent(clubCrestImage(team, 'small')), /<text|data:image\/png/);
    assert.equal(new Set(decodeURIComponent(clubCrestImage(team, 'mono')).match(/#[0-9a-f]{6}/gi)).size, 1);
  }
});

test('old generated shields adopt the club mark while uploaded artwork stays on the club', () => {
  const club = allStockClubs.find(club => club.id === 'nabl-orl');
  assert.equal(clubStrip(club, 'home').wordmark, 'Comets');
  assert.equal(clubStrip(club, 'away').wordmark, 'Orlando');
  const rendered = logoSrc => renderToStaticMarkup(createElement(TeamLogo, { club, teamId: club.id,
    teamName: club.name, size: 24, logoSrc, decorative: true }));
  const old = createPlaceholderCrest(club.shortName, club.primaryColor, club.secondaryColor);
  assert.equal(rendered(old), rendered(club.logoUrl));
  assert.match(rendered(old), /world-crests\/compact\/nabl-orl.webp/);
  const edited = { ...club, primaryColor: '#fefe00' };
  assert.match(renderToStaticMarkup(createElement(TeamLogo, { club: edited, teamName: edited.name, logoSrc: club.logoUrl })), /data-club-crest/);
  assert.match(rendered('/uploaded-crest.webp'), /src="\/uploaded-crest.webp"/);
  assert.doesNotMatch(rendered('/uploaded-crest.webp'), /data-club-crest/);
});

test('NABL team colours, customised saves and the Orlando one-ink mark resolve independently', async () => {
  const { nablTeams } = await server.ssrLoadModule('/src/data/nabl.ts');
  const { clubTypeface } = await server.ssrLoadModule('/src/game/clubTheme.ts');
  const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await server.ssrLoadModule('/src/game/localSave.ts');
  assert.equal(new Set(nablTeams.map(team => team.secondaryColor + team.tertiaryColor)).size, 30);
  const team = nablTeams.find(team => team.id === 'nabl-orl');
  assert.equal(clubTypeface(team.id).family, 'Orlando Comets Display');
  const old = { ...team, secondaryColor: '#111827', tertiaryColor: '#e2e8f0',
    brand: { base: '#192922', font: 'london-lionsgate' }, kit: { pattern: 'tide', away: '#faf6e8' } };
  const raw = { version: 11, selectedTeamId: old.id, selectedTeamState: old, tactics: {}, results: [] };
  const saved = decodeLocalSeasonSave(encodeLocalSeasonSave(decodeLocalSeasonSave(JSON.stringify(raw)))).selectedTeamState;
  assert.equal(clubStrip(saved, 'home').trim, old.tertiaryColor);
  assert.equal(clubStrip(saved, 'alternate').body, old.secondaryColor);
  assert.deepEqual(saved.brand, old.brand);
  const mono = logoSrc => renderToStaticMarkup(createElement(TeamLogo, {
    club: team, teamId: team.id, teamName: team.name, logoSrc, variant: 'mono',
  }));
  assert.match(mono(team.logoUrl), /background-color:currentColor;mask:/);
  assert.match(mono('/uploaded.svg'), /src="\/uploaded.svg"/);
});

test('every fictional partner has packaged art and the jersey matches the club office', async () => {
  const { sponsorFor } = await server.ssrLoadModule('/src/data/sponsors.ts');
  const { SponsorLockup } = await server.ssrLoadModule('/src/components/SponsorLockup.tsx');
  const { ClubKits } = await server.ssrLoadModule('/src/components/ClubKits.tsx');
  const partners = new Map(allStockClubs.map(team => {
    const partner = sponsorFor(team.id);
    return [partner.name, partner.artwork];
  }));
  assert.equal(partners.size, 8);
  assert.equal(new Set(partners.values()).size, partners.size);
  for (const path of partners.values()) {
    const asset = await readFile(new URL(`../public${path}`, import.meta.url), 'utf8');
    assert.match(asset, /<path /);
  }
  const club = allStockClubs.find(team => team.id === 'nabl-orl');
  const { artwork } = sponsorFor(club.id);
  const jersey = renderToStaticMarkup(createElement(ClubKits, { team: club }));
  assert.ok(jersey.includes(`href="${artwork}"`));
  assert.ok(jersey.includes('/world-crests/compact/nabl-orl.webp'));
  const office = renderToStaticMarkup(createElement(SponsorLockup, { owner: club.id, label: 'Club partner' }));
  assert.ok(office.includes(`src="${artwork}"`));
});

test('every senior and college club has a distinct identity and home crowd, stable across intakes', async () => {
  const { clubCulture, clubArena } = await server.ssrLoadModule('/src/data/clubCulture.ts');
  const clubs = [...allStockClubs, ...collegeTeams(1, 19)];
  const seen = new Map();
  assert.equal(clubs.length, 386);
  for (const team of clubs) {
    const { arena, tradition } = clubCulture(team.id);
    assert.equal(clubArena(team.id, team.city), arena);
    assert.equal(clubArena(team), arena);
    assert.match(team.shortName, /^[A-Z]{3}$/);
    assert.ok(team.name.startsWith(team.city + ' '));
    const nickname = team.name.slice(team.city.length + 1).replace(/ College$/, '');
    for (const [key, value] of Object.entries({ nickname, code: team.shortName, arena, tradition })) {
      assert.ok(value.trim().length, team.id);
      const canonical = key + '/' + value.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase();
      assert.ok(!seen.has(canonical), team.name + ' shares ' + key + ' with ' + seen.get(canonical));
      seen.set(canonical, team.name);
    }
    if (getStockMark(team.id)) continue;
    assert.equal(clubStrip(team, 'home').wordmark, nickname);
    assert.equal(clubStrip(team, 'away').wordmark, team.city);
    assert.doesNotMatch(decodeURIComponent(clubCrestImage(team, 'mono')), /undefined|NaN/);
  }
  assert.equal(clubCulture('unlisted'), undefined);
  assert.equal(clubArena('unlisted', 'My Club'), 'My Club');
});

test('expansion clubs sharing a slot keep their own home city and avoid inherited traditions', async () => {
  const { clubCulture, clubArena } = await server.ssrLoadModule('/src/data/clubCulture.ts');
  const { matchdayVenue } = await server.ssrLoadModule('/src/game/matchdayFinance.ts');
  for (const id of ['bristol-breakers', 'nabl-orl']) {
    const team = allStockClubs.find(t => t.id === id);
    assert.equal(matchdayVenue(team), clubCulture(team.id).arena);
    for (const changed of [{ name: 'Expansion Club' }, { city: 'Lincoln' }]) {
      const expansion = { ...team, ...changed };
      assert.equal(clubCulture(expansion), undefined);
      assert.equal(clubArena(expansion), expansion.city);
      assert.equal(matchdayVenue(expansion), expansion.city);
    }
  }
});

test('old stock careers refresh codes and badges without touching edits, rosters or historical text', async () => {
  const { currentClubIdentity } = await server.ssrLoadModule('/src/game/legacyClubIdentity.ts');
  const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await server.ssrLoadModule('/src/game/localSave.ts');
  const paris = allStockClubs.find(t => t.id === 'fpl-01');
  const old = { ...paris, name: 'Paris Signal', shortName: 'PA1', kit: { pattern: 'tide', away: '#faf6e8' },
    brand: { base: '#192922', font: 'london-lionsgate' }, primaryColor: '#fcb12c' };
  const raw = { version: 11, selectedTeamId: old.id, selectedTeamState: old, tactics: {}, results: [] };
  const save = decodeLocalSeasonSave(JSON.stringify(raw));
  const { roster, ...former } = old;
  save.careerHistory.formerManagedClubs = { [old.id]: { ...former, logoUrl: '/uploaded.webp' } };
  const restored = decodeLocalSeasonSave(encodeLocalSeasonSave(save));
  assert.deepEqual(restored.selectedTeamState, { ...old, name: paris.name, shortName: paris.shortName,
    logoUrl: clubCrestImage({ ...old, name: paris.name, shortName: paris.shortName }) });
  assert.deepEqual(restored.careerHistory.formerManagedClubs[old.id], {
    ...former, name: paris.name, shortName: paris.shortName, logoUrl: '/uploaded.webp',
  });
  for (const change of [{ name: 'Paris Custom' }, { shortName: 'CTM' }, { city: 'Bruges' }]) {
    const edited = { ...old, ...change };
    assert.equal(currentClubIdentity(edited), edited);
  }

  // North American clubs first used their id as the scoreboard code. The id stays; the code and crest move together.
  const { worldClubArt } = await server.ssrLoadModule('/src/data/worldClubArt.ts');
  for (const club of allStockClubs.filter(t => t.id.startsWith('nabl-'))) {
    const before = { ...club, shortName: club.id.slice(5).toUpperCase() };
    const after = currentClubIdentity(before);
    assert.equal(after.shortName, club.shortName);
    assert.equal(after.id, club.id);
    assert.ok(worldClubArt(after.id, after), club.name);
    const renamed = { ...before, name: 'Custom Club' };
    assert.equal(currentClubIdentity(renamed), renamed);
  }
});

test('each stock club theme has AA contrast on active controls and title Continue card', async () => {
  const { clubTheme, contrast, blend } = await server.ssrLoadModule('/src/game/clubTheme.ts');
  for (const club of allStockClubs) {
    const t = clubTheme(club);
    for (const surface of [t.ink, t.canvas, t.slate, t.heroPrimary, t.heroSecondary, t.supportingSurface, blend(t.ink, t.accent, .09), '#26313e']) {
      assert.ok(contrast(t.accent, surface) >= 4.5, club.name + ' active text on ' + surface);
    }
    assert.ok(contrast('#0c141a', t.accent) >= 4.5, club.name + ' Continue label');
    for (const surface of [t.heroPrimary, t.heroSecondary, t.canvas, t.slate]) {
      assert.ok(contrast('#f3f5f7', surface) >= 4.5, club.name + ' light heading');
    }
  }
});
