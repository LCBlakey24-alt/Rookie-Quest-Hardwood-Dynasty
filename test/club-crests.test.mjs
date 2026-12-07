import assert from 'node:assert/strict';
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
