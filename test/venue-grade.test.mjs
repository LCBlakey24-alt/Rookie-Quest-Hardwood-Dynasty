import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { startingGrade, venueAt, venueClasses } = await vite.ssrLoadModule('/src/game/arenaDevelopment.ts');
const { openingArena } = await vite.ssrLoadModule('/src/game/arenaOperations.ts');
const { competitions, leagueKeys } = await vite.ssrLoadModule('/src/data/competitions.ts');
const { venueArt, venueImage } = await vite.ssrLoadModule('/src/components/venueArt.ts');

// A fictional club; only its reputation matters to the opening venue.
const club = (reputation) => ({ id: 'test-harbour-club', name: 'Harbour Test Club', city: 'Harbour', reputation });
// The grade a match, briefing or header shows for a club whose career has not developed its arena.
const opening = (team, league) => venueAt(openingArena(), team, league, 0).site.grade;

test('a club opens in the venue its league and standing give it, not one picked by league alone', () => {
  assert.equal(opening(club(60), 'BSBL'), 0);
  assert.equal(opening(club(80), 'BSBL'), 1);
  assert.equal(opening(club(60), 'FPL'), 1);
  assert.equal(opening(club(80), 'FPL'), 2);
  assert.equal(opening(club(60), 'ECL'), 2);
  assert.equal(opening(club(70), 'NABL'), 3);
  assert.equal(opening(club(85), 'NABL'), 4);
  let clubs = 0;
  for (const league of leagueKeys) for (const team of competitions[league].teams) {
    const grade = opening(team, league);
    assert.ok(Number.isInteger(grade) && venueClasses[grade], `${team.id} in ${league} has venue grade ${grade}`);
    assert.equal(grade, startingGrade(team, league));
    // Every club's backdrop resolves to that grade's own picture.
    assert.equal(venueArt(grade)['--venue-image'], `url("${venueImage(grade)}")`, `${team.id} backdrop`);
    clubs++;
  }
  assert.equal(clubs, 290);
});

test('the backdrop grade follows the arena the career has built, from the day it opens', () => {
  const developed = { ...openingArena(), site: { grade: 3, extraSeats: 4000 } };
  assert.equal(venueAt(developed, club(60), 'BSBL', 0).site.grade, 3);
  const building = { ...openingArena(), site: { grade: 1, extraSeats: 0,
    project: { stage: 'building', target: 2, delivery: 'phased', deadline: 200, decision: 'approval' } } };
  assert.equal(venueAt(building, club(60), 'BSBL', 199).site.grade, 1);
  assert.equal(venueAt(building, club(60), 'BSBL', 200).site.grade, 2);
});

test('a court with no recorded grade, such as a neutral one, falls back to the stock arena', () => {
  assert.equal(venueArt(undefined), undefined);
  assert.equal(venueArt(venueClasses.length), undefined);
  assert.equal(venueArt(1.5), undefined);
  assert.equal(new Set(venueClasses.map((_, grade) => venueImage(grade))).size, venueClasses.length, 'one picture per grade');
});
