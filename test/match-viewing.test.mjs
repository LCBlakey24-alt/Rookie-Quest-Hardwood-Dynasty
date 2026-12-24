import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { startMatch } = await mod('simulateGame');
const { BSBL_RULES, COLLEGE_RULES, NABL_RULES, regulationPeriods } = await mod('competitionRules');
const { createSeededRng } = await mod('rng');
const { courtFrames } = await mod('courtTape');
const { crowdedTransition, sceneAt, setupScene, tipScene, transition } = await mod('courtMotion');
const { naturalClock } = await mod('courtClock');
const { movementTime, nextCourtBeat, rest, settledCursor, watchingMinutes } = await mod('courtPlayback');
const { timedFrames } = await mod('matchClock');
const { playbackSpeed, playbackSpeeds } = await mod('liveMatchSettings');
const { startLiveCoaching, tickLiveCoaching, liveTime, revealedScore } = await mod('liveCoaching');

/** Watch a whole recorded match at every setting. What is shown may differ. What happened may not. */
function watch(rules, seed) {
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true, collectSpots: true, competitionRulesId: rules.id });
  const rng = createSeededRng(seed), half = regulationPeriods(rules.id) / 2, seen = {};
  let live = startLiveCoaching(match, 'away');
  for (const coverage of ['match', 'all', 'highlights']) for (const speed of Object.keys(playbackSpeeds)) seen[`${coverage} ${speed}`] = { coverage, speed, ms: 0, plays: 0, cursor: settledCursor(0, 0, [], coverage) };
  while (!liveTime(live).finished) {
    live = tickLiveCoaching(match, live, rng);
    const plain = courtFrames(live.court, live.feed), timed = timedFrames(live.court, plain, live.feed, live.rules), { length } = live.lastMinute.events, start = live.feed.length - length, fives = plain[0];
    for (const view of Object.values(seen)) {
      const running = view.coverage === 'match', frames = running ? timed : plain;
      let cursor = { ...view.cursor, minute: view.cursor.minute + 1, count: 0, inFlight: false };
      while (cursor.count < length) {
        let real;
        if (cursor.inFlight) {
          const play = transition(frames, cursor.position, cursor.previous, fives, half);
          assert.equal(transition(frames.slice(0, cursor.position + 1), cursor.position, cursor.previous, fives, half), play, 'one play has one clock');
          real = naturalClock(play.from, play.scene).seconds;
          view.plays++;
          view.longest = Math.max(view.longest ?? 0, real);
        }
        const beat = nextCourtBeat(cursor, frames, start, length, view.coverage, view.speed, rules.id, real);
        assert.ok(beat.duration >= 0 && beat.duration < (running ? 30000 : 16000), `${view.speed} ${beat.duration}`);
        view.ms += beat.duration;
        cursor = beat.next;
      }
      view.ms += running ? rest(frames[cursor.position], undefined, false, 'match', view.speed) : playbackSpeeds[view.speed].gap;
      view.cursor = cursor;
      const { home, away } = liveTime(live);
      assert.deepEqual(revealedScore(live.lastMinute, cursor.count), { home, away });
    }
  }
  return { seen, minutes: liveTime(live).total };
}

test('the time each choice says it takes is the time it takes, in every kind of competition', () => {
  for (const [rules, seed] of [[BSBL_RULES, 29], [COLLEGE_RULES, 5], [NABL_RULES, 29]]) {
    const { seen, minutes } = watch(rules, seed);
    for (const { coverage, speed, ms, longest } of Object.values(seen)) {
      // How many key plays there are depends on the game, and a trip to the line among them can be one throw or three, so
      // highlights can be further out than the rest.
      const said = watchingMinutes(coverage, speed, minutes);
      assert.ok(Math.abs(said - ms / 60000) <= Math.max(1.2, said * (coverage === 'highlights' ? .35 : .16)), `${rules.id} ${coverage} ${speed}: says ${said}, takes ${(ms / 60000).toFixed(1)}`);
      assert.ok(longest < (coverage === 'match' ? 30 : 16), `${coverage} ${longest}`);
    }
    assert.equal(new Set(Object.values(seen).filter(view => view.coverage !== 'highlights').map(view => view.plays)).size, 1);
    assert.ok(seen['all Real time'].plays > seen['highlights Real time'].plays * 3);
    assert.ok(seen['match Real time'].ms > minutes * 60000 && seen['match Real time'].ms > seen['all Real time'].ms * 1.15);
    assert.ok(seen['all Real time'].ms > seen['all Slow'].ms && seen['all Slow'].ms > seen['all Medium'].ms && seen['all Medium'].ms > seen['all Fast'].ms);
  }
});

test('real time lasts as long as the play does, and only when it is chosen', () => {
  const shot = { action: { kind: 'make', playerId: 'a', side: 'home' } }, board = { action: { kind: 'rebound', playerId: 'a', side: 'home' } };
  assert.equal(movementTime(shot, 'all', 'Real time', 4.2504), 4250);
  assert.equal(movementTime(shot, 'all', 'Medium', 4.25), playbackSpeeds.Medium.event);
  assert.equal(movementTime(shot, 'highlights', 'Fast', 4.25), playbackSpeeds.Fast.highlight);
  assert.ok(movementTime(board, 'all', 'Real time') < movementTime(shot, 'all', 'Real time'));
  // A rebound follows a miss at once. A basket and a jump to another highlight both get a breath.
  const frames = [{ ...shot, index: 0 }, { ...board, index: 1 }, { ...shot, index: 2 }, { ...shot, index: 3 }].map(frame => ({ ...frame, period: 0, home: [], away: [] }));
  const wait = (position, speed) => nextCourtBeat({ minute: 1, count: position + 1, position, previous: position - 1, inFlight: false }, frames, 0, 4, 'all', speed).duration;
  assert.equal(wait(0, 'Real time'), 0);
  assert.ok(wait(2, 'Real time') > wait(1, 'Real time'));
  assert.equal(wait(0, 'Slow'), playbackSpeeds.Slow.hold);
});

test('a speed nobody has picked follows the view; a saved one, old or new, is kept', () => {
  assert.equal(playbackSpeed(null, 'Real time'), 'Real time');
  assert.equal(playbackSpeed('no such speed', 'Real time'), 'Real time');
  assert.equal(playbackSpeed('Slow', 'Real time'), 'Slow');
  assert.equal(playbackSpeed('Real time'), 'Real time');
  assert.equal(playbackSpeed(null), 'Medium');
});

test('a play sets off from where the last one ended, unless something was skipped between them', () => {
  const base = { period: 0, homeScore: 0, awayScore: 0, home: ['p','q','r','s','t'], away: ['a','b','c','d','e'] };
  const play = (index, extra) => ({ ...base, index, action: { kind: 'miss', side: 'home', playerId: 'p', defenderId: 'a', zone: 'mid', spot: 'midCentre', ...extra } });
  const frames = [play(0), play(1, { kind: 'rebound', side: 'away', playerId: 'c', offensive: false }), play(2, { side: 'away', playerId: 'b', defenderId: 'q' }), { ...play(3), period: 1 }];
  for (const [position, previous] of [[0, -1], [1, 0], [2, 1], [2, 0], [3, 2]]) {
    const { last, from, scene, cut } = transition(frames, position, previous, base, 2);
    assert.deepEqual(last, previous < 0 ? tipScene(base) : sceneAt(frames, previous, 2));
    assert.deepEqual(scene, sceneAt(frames, position, 2));
    assert.equal(cut, previous !== position - 1 || position === 3 || crowdedTransition(last, scene), `${previous} to ${position}`);
    assert.deepEqual(from, cut ? setupScene(scene) : last);
  }
  assert.notEqual(transition(frames, 2, 0, base, 2), transition(frames, 2, 1, base, 2));
  const waiting = transition([], -1, -2, base, 2);
  assert.deepEqual([waiting.scene, waiting.cut], [tipScene(base), false]);
});
