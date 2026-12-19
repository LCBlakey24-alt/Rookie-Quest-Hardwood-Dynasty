import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { matchVenueGrade, startingGrade, venueClasses, venueGrade } = await vite.ssrLoadModule('/src/game/arenaDevelopment.ts');
const { openingArena } = await vite.ssrLoadModule('/src/game/arenaOperations.ts');
const { competitions, leagueKeys } = await vite.ssrLoadModule('/src/data/competitions.ts');

// A fictional club; only its reputation matters to the opening venue.
const club = (reputation) => ({ id: 'test-harbour-club', name: 'Harbour Test Club', city: 'Harbour', reputation });

test('a club opens in the venue its league and standing give it, not one picked by league alone', () => {
  assert.equal(venueGrade(club(60), 'BSBL'), 0);
  assert.equal(venueGrade(club(80), 'BSBL'), 1);
  assert.equal(venueGrade(club(60), 'FPL'), 1);
  assert.equal(venueGrade(club(80), 'FPL'), 2);
  assert.equal(venueGrade(club(60), 'ECL'), 2);
  assert.equal(venueGrade(club(70), 'NABL'), 3);
  assert.equal(venueGrade(club(85), 'NABL'), 4);
  for (const league of leagueKeys) for (const team of competitions[league].teams) {
    const grade = venueGrade(team, league);
    assert.ok(Number.isInteger(grade) && venueClasses[grade], `${team.id} in ${league} has venue grade ${grade}`);
    assert.equal(grade, startingGrade(team, league));
  }
});

test('the backdrop grade follows the arena the career has built, from the day it opens', () => {
  const developed = { ...openingArena(), site: { grade: 3, extraSeats: 4000 } };
  assert.equal(venueGrade(club(60), 'BSBL', developed), 3);
  const building = { ...openingArena(), site: { grade: 1, extraSeats: 0,
    project: { stage: 'building', target: 2, delivery: 'phased', deadline: 200, decision: 'approval' } } };
  assert.equal(venueGrade(club(60), 'BSBL', building, 199), 1);
  assert.equal(venueGrade(club(60), 'BSBL', building, 200), 2);
});

test('neutral courts and college games use a large hall', () => {
  assert.equal(matchVenueGrade(0), 0);
  assert.equal(matchVenueGrade(2), 2);
  assert.equal(matchVenueGrade(0, { neutral: true }), 3);
  assert.equal(matchVenueGrade(4, { neutral: true }), 4);
  assert.equal(matchVenueGrade(0, { college: true }), 3);
});

test('every venue grade has a backdrop picture that exists', () => {
  const css = readFileSync('src/styles/world-presentation.css', 'utf8');
  const rules = [...css.matchAll(/(\[data-venue-grade(?:="(\d)")?\][^{]*)\{\s*--venue-art:\s*url\('([^']+)'\)/g)];
  assert.ok(rules.length >= 1, 'venue grade rules are present');
  for (const [, , , picture] of rules) assert.ok(existsSync('public' + picture), picture);
  assert.ok(rules.some(([, , grade]) => grade === undefined), 'a default picture covers every grade');
});
