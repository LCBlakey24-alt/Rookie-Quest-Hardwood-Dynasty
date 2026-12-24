import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { directorTake } = await vite.ssrLoadModule('/src/game/courtDirector.ts');

const play = { running: true, replay: false, position: 3, kind: 'make', rim: true, gone: 0, launch: 9, seconds: 12, star: 'home1' };
const from = (gallery, seconds, step = .05) => {
  const shots = [];
  for (let gone = 0; gone <= seconds; gone += step) {
    const { view, key } = directorTake({ ...gallery, gone }), last = shots.at(-1);
    if (last?.view === view && last.key === key) last.for += step;
    else shots.push({ view, key, for: step, from: gone });
  }
  return shots;
};

test('the television camera stays on the wide shot while the ball is live', () => {
  for (const kind of ['make', 'miss', 'steal', 'turnover', 'rebound', 'foul', undefined])
    for (let position = 0; position < 12; position++)
      assert.deepEqual(from({ ...play, kind, position }, 12).map(shot => shot.view), ['wide'], `${kind} at ${position}`);
});

test('a scorer gets a close look only once the basket is history and nobody can be on a fast break', () => {
  const basket = { key: 'away7', big: true };
  const [wide, close, back] = from({ ...play, basket }, 12);
  assert.deepEqual([wide.view, close.view, close.key, back.view], ['wide', 'close', 'away7', 'wide']);
  assert.ok(close.from + close.for < 3 && close.for > 1.3, 'long enough to see, and over before the ball is up the floor');
  assert.equal(from({ ...play, basket, seconds: 7 }, 7).length, 1, 'a quick trip is never interrupted');
  assert.equal(from({ ...play, basket: { key: 'away7', big: false }, position: 4 }, 12).length, 1, 'not after every basket');
});

test('the shot never depends on how the play on the floor will end', () => {
  // The kind of play is known to the recording before it is known to the viewer.
  const before = { ...play, basket: { key: 'home2', big: true } };
  for (let gone = 0; gone < 9; gone += .1)
    assert.deepEqual(directorTake({ ...before, gone, kind: 'make' }), directorTake({ ...before, gone, kind: 'miss' }));
});

test('the player at the line is shown until just before the ball goes up', () => {
  const line = { ...play, kind: 'freeThrows', shooter: 'home9', launch: 3.4, seconds: 4.6 };
  const shots = from(line, 4.6), tight = shots.find(shot => shot.view === 'line');
  assert.equal(tight.key, 'home9');
  assert.ok(tight.for >= 1.3 && tight.from + tight.for < 3.4, 'the wide shot is back before the ball leaves the hand');
  assert.equal(from({ ...line, launch: 1.4 }, 4.6).length, 1, 'no flicker when the ball goes up at once');
});

test('a foul shows whose it was between the fist and the report to the table', () => {
  const foul = after => directorTake({ ...play, kind: 'foul', gone: 9.4, launch: 9, seconds: 9.4, after });
  assert.equal(foul(.2).view, 'wide');
  assert.deepEqual(foul(1.2), { view: 'close', key: 'home1' });
  assert.equal(foul(2.4).view, 'wide');
  assert.equal(directorTake({ ...play, kind: 'turnover', gone: 9.4, launch: 9, seconds: 9.4, after: 1.2 }).view, 'wide');
});

test('replays and reels of chosen plays get another angle, the same one every time', () => {
  assert.equal(directorTake({ ...play, replay: true }).view, 'basket');
  assert.equal(directorTake({ ...play, replay: true, rim: false }).view, 'courtside');
  const reel = position => directorTake({ ...play, running: false, position }).view;
  const views = Array.from({ length: 12 }, (_, position) => reel(position));
  assert.deepEqual(new Set(views), new Set(['basket', 'courtside', 'wide']));
  assert.ok(views.filter(view => view === 'wide').length >= 4, 'mostly the shot that shows the whole play');
  assert.deepEqual(views, Array.from({ length: 12 }, (_, position) => reel(position)));
});
