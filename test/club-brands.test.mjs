import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { clubBrands, clubThemeStyle, contrast } = await server.ssrLoadModule('/src/data/clubBrands.ts');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { getTeamLogoPath } = await server.ssrLoadModule('/src/data/teamLogos.ts');

test('every stock club has its own shipped font, crest and derived home palette', async () => {
  assert.equal(Object.keys(clubBrands).length, teams.length);
  assert.equal(new Set(teams.map(team => clubBrands[team.id].font)).size, teams.length);
  const crests = [], backgrounds = [];
  for (const team of teams) {
    const brand = clubBrands[team.id];
    const file = `public/fonts/clubs/${brand.font.toLowerCase().replaceAll(' ', '-')}.woff2`;
    assert.equal((await readFile(file)).subarray(0,4).toString(), 'wOF2');
    const crest = await readFile(`public${getTeamLogoPath(team.id)}`, 'utf8');
    crests.push(crest);
    const theme = clubThemeStyle(team);
    backgrounds.push(theme['--hd-bg']);
    assert.equal(theme['--club-primary'], team.primaryColor);
    assert(contrast(theme['--club-primary'], theme['--club-action-ink']) >= 4.5, `${team.name} primary text contrast`);
    assert(contrast(theme['--club-highlight'], theme['--hd-panel']) >= 4.5, `${team.name} title contrast`);
  }
  assert.equal(new Set(crests).size, teams.length);
  assert.equal(new Set(backgrounds).size, teams.length);
});

test('custom palettes remain authoritative and get legible buttons at both extremes', () => {
  for (const primaryColor of ['#000000','#FFFFFF','#FF00AA','#223344']) {
    const theme = clubThemeStyle({id:'unknown-club',primaryColor,secondaryColor:'#CCFF00',tertiaryColor:'#00DDFF'});
    assert.equal(theme['--team-primary'],primaryColor);
    assert.equal(theme['--team-tertiary'],'#00DDFF');
    assert(contrast(primaryColor,theme['--club-action-ink'])>=4.5);
    assert(theme['--club-font'].includes('Barlow Condensed'));
  }
});
