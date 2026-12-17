import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { clubTitles } = await vite.ssrLoadModule('/src/game/clubTitles.ts');

const club = { id: 'fictional-club', championships: 3 };
const won = (seasonNumber, championTeamId = club.id) => ({ seasonNumber, championTeamId, championTeamName: 'Fictional' });

test('a club keeps its record before the career when it wins nothing', () => {
  assert.equal(clubTitles(club), 3);
  assert.equal(clubTitles(club, [won(1, 'someone-else')]), 3);
});

test('titles won in archived seasons are added', () => {
  assert.equal(clubTitles(club, [won(1), won(2, 'someone-else'), won(3)]), 5);
});

test('the season just finished counts once, before and after it is archived', () => {
  const archived = [won(1)];
  assert.equal(clubTitles(club, archived, { seasonNumber: 2, championTeamId: club.id }), 5);
  assert.equal(clubTitles(club, [...archived, won(2)], { seasonNumber: 2, championTeamId: club.id }), 5);
  assert.equal(clubTitles(club, archived, { seasonNumber: 2, championTeamId: 'someone-else' }), 4);
  assert.equal(clubTitles(club, archived, { seasonNumber: 2 }), 4);
});
