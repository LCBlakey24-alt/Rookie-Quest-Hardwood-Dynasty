import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { nextCourtBeat, courtCoverage, settledCursor } = await vite.ssrLoadModule('/src/game/courtPlayback.ts');
const { revealedScore } = await vite.ssrLoadModule('/src/game/liveCoaching.ts');

const batch = { fromHome: 12, fromAway: 6, events: [
  {line:'Coaching change'}, {line:'Layup',side:'home',points:2}, {line:'Miss'}, {line:'Rebound'},
  {line:'Corner three',side:'home',points:3}, {line:'Steal'}, {line:'Miss'}, {line:'End'},
] };
const base = {period:0,homeScore:14,awayScore:6,home:['a'],away:['x']};
const first = 29;
const frames = ['make','miss','rebound','make','steal','miss'].map((kind,i) => ({
  ...base, index:first+i+1, homeScore:i >= 3 ? 17 : 14,
  action:{ kind, side:'home',playerId:'a',points:i===0 ? 2 : i===3 ? 3 : undefined },
}));
const start = settledCursor(3,0,[],'highlights');
const advance = (cursor, mode='highlights') => nextCourtBeat(cursor,frames,first,batch.events.length,mode,'Medium').next;

test('highlights collect skipped points and delay the current basket until it lands', () => {
  assert.equal(courtCoverage(null),'highlights');
  assert.equal(courtCoverage('broken'),'highlights');
  assert.equal(courtCoverage('all'),'all');
  const shot = advance(start);
  assert.equal(shot.inFlight,true);
  assert.equal(shot.position,3);
  assert.equal(shot.count,4);
  assert.deepEqual(revealedScore(batch,shot.count),{ home:14,away:6 });
  const scored = advance(shot);
  assert.equal(scored.inFlight,false);
  assert.deepEqual(revealedScore(batch,scored.count),{home:17,away:6});
  const stop = advance(scored);
  assert.equal(stop.previous,shot.position);
  assert.equal(stop.position,4);
  const end = advance(advance(stop));
  assert.equal(end.count,batch.events.length);
  assert.equal(end.position,4);
  assert.equal(settledCursor(3,end.count,frames,'highlights').position,end.position);
});

test('coverage may change during a play without skipping the outcome, replaying it or revealing future lines', () => {
  const layup = advance(start,'all');
  const scored = advance(layup,'highlights');
  assert.equal(layup.position,0);
  assert.equal(scored.count,2);
  const three = advance(scored);
  assert.equal(three.position,3);
  assert.equal(three.previous,0);
  let cursor = start;
  const shown = [];
  while (cursor.count < batch.events.length) {
    const before = cursor;
    cursor = advance(cursor,'all');
    assert.ok(cursor.count > before.count || (!before.inFlight && cursor.inFlight));
    if (cursor.inFlight) shown.push(cursor.position);
  }
  assert.deepEqual(shown,[0,1,2,3,4,5]);
  assert.deepEqual(revealedScore(batch,cursor.count),{ home:17,away:6 });
});

test('uneventful minutes advance once, and text-only recordings remain readable', () => {
  const empty = nextCourtBeat(start,frames,first,4,'highlights','Fast');
  assert.equal(empty.next.count,4);
  assert.equal(empty.next.position,-1);
  assert.equal(empty.next.inFlight,false);
  const text = nextCourtBeat(start,[],first,4,'highlights','Medium');
  assert.equal(text.next.count,1);
  assert.equal(text.next.inFlight,false);
});
