import assert from 'node:assert/strict';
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
  const schools = collegeTeams(1, 17);
  const palettes = new Map();
  for (const club of [...allStockClubs, ...schools]) {
    const { canvas, primary, secondary, trim, family } = clubTheme(club);
    const key = [canvas, primary, secondary, trim].join('/').toLowerCase();
    assert.ok(!palettes.has(key), `${club.name} shares its colours with ${palettes.get(key)}`);
    palettes.set(key, club.name);
    assert.ok(families.has(family), `${club.name} uses an unbundled face`);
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
  const raw = { version: 12, selectedTeamId: old.id, selectedTeamState: old, tactics: {}, results: [] };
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
  assert.match(rendered(old), /data-club-crest/);
  assert.match(rendered('/uploaded-crest.webp'), /src="\/uploaded-crest.webp"/);
  assert.doesNotMatch(rendered('/uploaded-crest.webp'), /data-club-crest/);
});

test('NABL team colours, customised saves and the Orlando one-ink mark resolve independently', async () => {
  const { nablTeams } = await server.ssrLoadModule('/src/data/nabl.ts');
  const { clubTypeface } = await server.ssrLoadModule('/src/game/clubTheme.ts');
  const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await server.ssrLoadModule('/src/game/localSave.ts');
  assert.equal(new Set(nablTeams.map(team => team.secondaryColor + team.tertiaryColor)).size, 30);
  const team = nablTeams.find(team => team.id === 'nabl-orl');
  assert.equal(clubTypeface(team.id).family, 'Chakra Petch');
  const old = { ...team, secondaryColor: '#111827', tertiaryColor: '#e2e8f0',
    brand: { base: '#192922', font: 'london-lionsgate' }, kit: { pattern: 'tide', away: '#faf6e8' } };
  const raw = { version: 12, selectedTeamId: old.id, selectedTeamState: old, tactics: {}, results: [] };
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
