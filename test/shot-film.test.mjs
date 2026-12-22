import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { shotFilm, markerShots } = await vite.ssrLoadModule('/src/game/shotFilm.ts');
const { savedCourtGame } = await vite.ssrLoadModule('/src/components/savedCourtGame.ts');

test('film indexes field goals on the attacking side, including blocks, with no feed or name matching', () => {
  const frames = [
    { kind: 'miss', side: 'away', playerId: '7' },
    { kind: 'block', side: 'away', playerId: '2', secondaryId: '7', spot: 'rimCentre' },
    { kind: 'freeThrows', side: 'home', playerId: '7', points: 1 },
    { kind: 'make', side: 'home', playerId: '7', spot: 'rimCentre' },
    { kind: 'block', side: 'home', playerId: '7', secondaryId: '2', spot: 'rimLeft' },
    { kind: 'miss', side: 'home', playerId: '7', spot: 'rimCentre' },
    { kind: 'make', side: 'home', playerId: '2', spot: 'rimLeft' },
  ].map((action, i) => ({ action, index: i + 34 }));
  const home = shotFilm(frames, 'home', '7');
  const positions = list => list.map(shot => shot.position);
  assert.deepEqual(positions(home), [1, 3, 5]);
  assert.deepEqual(positions(shotFilm(frames, 'away', '7')), [0]);
  assert.deepEqual(positions(shotFilm(frames, 'home')), [1, 3, 5, 6]);
  assert.deepEqual(positions(shotFilm(frames, 'away')), [0, 4]);
  assert.deepEqual(positions(markerShots(home, 1, 3)), [3, 1, 5]);
  assert.deepEqual(positions(home), [1, 3, 5]);
  assert.deepEqual(markerShots(home.slice(1), 1, 3), [], 'incomplete recordings cannot identify individual marks');
  assert.deepEqual(markerShots(home, 2, 3), [], 'inconsistent recordings cannot identify individual marks');
  assert.deepEqual(shotFilm([], 'home'), []);
});

test('recordings that cannot be tied to both teams and the final score do not enable shot playback', () => {
  const clubs = [{id:'home'}, {id:'away'}];
  const game = { homeTeamId: 'home', awayTeamId: 'away', homeScore: 2, awayScore: 0 };
  assert.equal(savedCourtGame(game, clubs), undefined);
  const liveReplay = { lines: ['A made shot'], court: { version: 1, minutes: [{
    home: ['7'], away: ['2'], period: 0, fromHome: 0, fromAway: 0,
    plays: [{ index: 0, action: { kind: 'make', side: 'home', playerId: '7', points: 2 } }],
  }] } };
  assert.equal(savedCourtGame({...game, liveReplay}, clubs).frames.length, 1);
  assert.equal(savedCourtGame({...game, liveReplay}, clubs.slice(1)), undefined);
  assert.equal(savedCourtGame({...game, liveReplay, homeScore: 3}, clubs), undefined);
  assert.equal(savedCourtGame({...game, liveReplay: {...liveReplay, lines: []}}, clubs), undefined);
});
