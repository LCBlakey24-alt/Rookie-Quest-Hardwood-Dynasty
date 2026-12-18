import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom',
  optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { playerLandmarks, portraitFit } = await server.ssrLoadModule('/src/game/portraitFit.ts');
const { PlayerPortrait } = await server.ssrLoadModule('/src/components/PlayerPortrait.tsx');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { allStockClubs } = await server.ssrLoadModule('/src/data/competitions.ts');
const { portraitPlate } = await server.ssrLoadModule('/src/game/clubVisuals.ts');
const { studioPlatePath } = await server.ssrLoadModule('/src/game/careerPortraits.ts');
const { default: original } = await server.ssrLoadModule('/src/data/studioGeometry.json');
const { default: world } = await server.ssrLoadModule('/src/data/worldStudioGeometry.json');

test('the studio and media-day frames keep each jaw clear of the jersey across both player sizes', () => {
  const studio = [...original, ...world];
  const photos = Array.from({ length: 6 }, (_, i) => playerLandmarks(i));
  assert.equal(studio.length + photos.length, 52);
  for (const [index, g] of [...studio, ...photos].entries()) {
    assert.ok(g);
    const [l, r] = g.neck;
    assert.ok(l > 0 && r < g.width && l < g.width / 2 && r > g.width / 2);
    if (index < studio.length) assert.equal(playerLandmarks(undefined, index), g);
    for (const compact of [true, false]) {
      if (g.file) assert.equal(playerLandmarks(undefined, undefined, studioPlatePath(index, compact)), g);
      for (const generated of [true, false]) {
        const fit = portraitFit(g, generated, compact);
        const scale = fit.height / g.height;
        const chin = fit.y + scale * g.chinY;
        assert.ok(fit.y >= 1.99 && fit.x >= 0 && fit.x + fit.width <= 120, 'hair and ears fit, plate ' + index);
        assert.ok(chin <= 89 && fit.join > chin && fit.join < 93, 'only lower neck extends into the collar');
        assert.ok(fit.sample > 0 && fit.join + fit.sample < fit.y + fit.height, 'no empty strip');
        assert.ok(Math.abs(fit.x + fit.width / 2 + scale * (l + r - g.width) / 2 - 60) < .01);
        assert.ok(fit.radius > 15 && fit.radius < 28, 'shoulder fit, plate ' + index);
        const full = portraitFit(g, generated, false);
        assert.equal(fit.y, full.y);
        assert.equal(fit.radius, full.radius);
      }
    }
  }
  const players = allStockClubs.flatMap(team => team.roster).filter(p => portraitPlate(p));
  assert.equal(players.length, world.length);
  for (const player of players) {
    const plate = playerLandmarks(undefined, undefined, portraitPlate(player));
    assert.ok(plate);
    assert.equal(plate, playerLandmarks(undefined, undefined, portraitPlate(player, true)));
  }
});

test('portraits use the selected club strip at the correct resolution and respect maker, staff and free agent settings', () => {
  const team = teams.find(t => t.id === 'bristol-breakers');
  const render = props => renderToStaticMarkup(createElement(PlayerPortrait, { player: team.roster[0], ...props }));
  const home = render({ team });
  assert.match(home, /bristol-breakers\/home\.webp/);
  assert.match(home, /data-layer="manufacturer"/);
  assert.match(home, /data-layer="crest"/);
  assert.match(home, /BREAKERS/);
  assert.match(render({ team, kitSide: 'away', compact: true }), /bristol-breakers\/away-thumb\.webp/);
  assert.match(render({ team, kitSide: 'alternate' }), /bristol-breakers\/third\.webp/);
  assert.doesNotMatch(render({ team: { ...team, kit: { maker: 'none' } } }), /data-layer="manufacturer"/);
  assert.doesNotMatch(render({}), /data-layer="manufacturer"|data-layer="crest"|BREAKERS/);
  assert.doesNotMatch(render({ team, staffFace: 1, staffOutfit: 'polo' }), /data-portrait-layer="jersey"|\/kits\//);
});
