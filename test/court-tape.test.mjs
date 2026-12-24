import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { startMatch } = await mod('simulateGame');
const { BSBL_RULES, COLLEGE_RULES, NABL_RULES } = await mod('competitionRules');
const { createSeededRng } = await mod('rng');
const { courtFrames } = await mod('courtTape');
const { rimFinishLabels } = await mod('rimFinishing');
const { startLiveCoaching, tickLiveCoaching, selectLiveFive, setLiveFive, liveTime, finishLiveCoaching,
  revealedScore, discardOlderLiveReplay, validLiveCoaching } = await mod('liveCoaching');

const tip = (rules = BSBL_RULES, engineVersion = 6) =>
  startMatch(teams[0], teams[1], { tipOffOnly: true, collectSpots: true, competitionRulesId: rules.id, engineVersion });
const restore = value => JSON.parse(JSON.stringify(value));

test('tape agrees with each revealed score, both fives, the box and silent simulation without consuming any additional draws', () => {
  const kinds = new Set(), finishes = new Set();
  for (const rules of [BSBL_RULES, COLLEGE_RULES, NABL_RULES]) {
    const match = tip(rules), silent = tip(rules);
    match.home.tactics = silent.home.tactics = { ...match.home.tactics, defensiveStyle: 'Press' };
    match.away.tactics = silent.away.tactics = { ...match.away.tactics, defensiveStyle: 'Zone' };
    const rng = createSeededRng(29), silentRng = createSeededRng(29);
    let live = startLiveCoaching(match, 'away'), quick = startLiveCoaching(silent, 'away');
    for (let minute = 0; minute < 100 && !liveTime(live).finished; minute++) {
      const start = live.feed.length;
      const home = selectLiveFive(match, live, 'home'), away = selectLiveFive(match, live, 'away');
      live = tickLiveCoaching(match, live, rng);
      quick = tickLiveCoaching(silent, quick, silentRng, true);
      assert.equal(quick.court, undefined);
      assert.deepEqual(live.court.minutes.at(-1).home, home);
      assert.deepEqual(live.court.minutes.at(-1).away, away);
      if (minute === 15) {
        live = restore(live);
        assert.ok(validLiveCoaching(live, match, match.away.team.id));
      }
      const current = courtFrames(live.court, live.feed).filter(f => f.index >= start);
      assert.ok(current.length > 0);
      for (const frame of current) {
        const { action, index, period, homeScore, awayScore } = frame;
        kinds.add(action.kind);
        assert.equal(period, liveTime(live).index);
        assert.deepEqual({ home: homeScore, away: awayScore }, revealedScore(live.lastMinute, index - start + 1));
        const actor = match[action.side].team.roster.find(p => p.id === action.playerId);
        assert.ok(live.feed[index].includes(actor.name));
        // The 3D court shows the finish the commentary names, whether or not it dropped.
        if (action.zone === 'rim' && ['make', 'miss', 'block'].includes(action.kind)) {
          assert.ok(live.feed[index].includes(rimFinishLabels[action.finish].toLowerCase()), live.feed[index]);
          finishes.add(action.kind);
        } else assert.equal(action.finish, undefined);
        if (['make', 'miss'].includes(action.kind)) {
          assert.equal(action.defence, action.side === 'home' ? 'Zone' : 'Press');
          assert.ok(action.spot);
        }
      }
    }
    assert.equal(rng(), silentRng());
    assert.deepEqual(live.periods, quick.periods);
    const result = restore(finishLiveCoaching(match, live));
    const frames = courtFrames(result.liveReplay.court, result.liveReplay.lines);
    assert.equal(frames.at(-1).homeScore, result.homeScore);
    assert.equal(frames.at(-1).awayScore, result.awayScore);
    assert.equal(discardOlderLiveReplay(result).liveReplay, undefined);
    for (const row of [...result.homeBoxScore, ...result.awayBoxScore]) {
      const credited = frames.map(frame => frame.action).filter(a => a.playerId === row.playerId);
      assert.equal(credited.reduce((sum, a) => sum + (a.points ?? 0), 0), row.points);
      assert.equal(credited.filter(a => a.kind === 'rebound').length, row.rebounds);
      assert.equal(frames.filter(f => f.action.assistId === row.playerId).length, row.assists);
      for (const [spot, line] of Object.entries(row.shooting?.spots ?? {})) {
        const shots = frames.filter(({ action: a }) => a.spot === spot &&
          (a.kind === 'block' ? a.secondaryId : a.playerId) === row.playerId);
        assert.deepEqual([shots.filter(f => f.action.kind === 'make').length, shots.length], line);
      }
    }
  }
  for (const kind of ['make', 'miss', 'block', 'steal', 'turnover', 'rebound', 'freeThrows', 'foul']) assert.ok(kinds.has(kind), kind);
  for (const kind of ['make', 'miss', 'block']) assert.ok(finishes.has(kind), 'finish on a ' + kind);
});

test('a trip to the line records which throws went in, and an older recording shows its makes first', async () => {
  const { throwsMade } = await mod('courtTape'), trips = [];
  for (const [rules, seed] of [[BSBL_RULES, 29], [COLLEGE_RULES, 31], [NABL_RULES, 37]]) {
    const match = tip(rules), rng = createSeededRng(seed);
    let live = startLiveCoaching(match, 'home');
    for (let minute = 0; minute < 100 && !liveTime(live).finished; minute++) live = tickLiveCoaching(match, live, rng);
    trips.push(...restore(courtFrames(live.court, live.feed)).map(frame => frame.action).filter(action => action.kind === 'freeThrows'));
  }
  assert.ok(trips.length > 20, String(trips.length));
  for (const trip of trips) {
    assert.equal(trip.made.length, trip.attempts);
    assert.equal(trip.made.filter(Boolean).length, trip.points);
    assert.equal(throwsMade(trip), trip.made);
  }
  assert.ok(trips.some(trip => trip.made.length > 1 && !trip.made[0] && trip.made.at(-1)), 'a miss before a make is kept in that order');
  assert.deepEqual(throwsMade({ attempts: 3, points: 1 }), [true, false, false]);
  assert.deepEqual(throwsMade({ attempts: 2, points: 1, made: [false, true] }), [false, true]);
  // A list that disagrees with the recorded totals is not believed.
  for (const made of [[true, true], [true], 'yes', [1, 0]]) assert.deepEqual(throwsMade({ attempts: 2, points: 1, made }), [true, false]);
  assert.deepEqual(throwsMade({}), []);
});

test('the fifth foul shows the defender until the replacement event and a later manual change takes effect once', () => {
  const match = tip(BSBL_RULES, 5);
  let live = startLiveCoaching(match, 'home');
  const five = selectLiveFive(match, live, 'home');
  live = setLiveFive(match, live, five);
  live.personalFouls.home[five[0]] = 4;
  live.teamFouls.home[0] = 4;
  live = tickLiveCoaching(match, live, createSeededRng(6));
  const frames = courtFrames(live.court, live.feed);
  const cut = frames.findIndex(f => f.action.kind === 'substitution');
  assert.ok(cut > 0);
  assert.equal(frames[cut - 1].action.kind, 'foul');
  assert.deepEqual(frames[cut - 1].home, five);
  assert.equal(frames[cut].action.playerId, five[0]);
  assert.equal(frames[cut].action.secondaryId, live.manualFive[0]);
  assert.ok(frames.slice(cut).every(frame => !frame.home.includes(five[0])));
  const newFive = [...live.manualFive.slice(0, 4), 'bristol-7'];
  const changed = tickLiveCoaching(match, setLiveFive(match, live, newFive), createSeededRng(4));
  const replay = courtFrames(changed.court, changed.feed);
  assert.deepEqual(replay.slice(0, frames.length), frames);
  assert.equal(replay[frames.length].action.kind, 'substitution');
  assert.deepEqual(replay[frames.length].home, newFive);
});

test('a legacy match can begin recording mid-game and a malformed tape never replaces text with incorrect frames', () => {
  const match = tip();
  const live = tickLiveCoaching(match, startLiveCoaching(match, 'home'), createSeededRng(1));
  delete live.court;
  assert.ok(validLiveCoaching(live, match, match.home.team.id));
  assert.deepEqual(courtFrames(live.court, live.feed), []);
  const next = tickLiveCoaching(match, live, createSeededRng(2));
  const frames = courtFrames(next.court, next.feed);
  assert.equal(frames[0].index, live.feed.length);
  assert.equal(frames.at(-1).homeScore, liveTime(next).home);
  assert.equal(frames.at(-1).awayScore, liveTime(next).away);
  for (const tape of [null, { version: 2 }, { version: 1, minutes: [null] }, { version: 1, minutes: [{}] }]) {
    assert.deepEqual(courtFrames(tape, next.feed), []);
  }
  const damaged = restore(next);
  damaged.court.minutes[0].plays[0].action.playerId = 'missing';
  assert.deepEqual(courtFrames(damaged.court, damaged.feed), []);
  assert.ok(validLiveCoaching(damaged, match, match.home.team.id));
  // A tape from before finishes were recorded still plays; a finish nobody has heard of does not.
  const older = restore(next), odd = restore(next);
  const rim = tape => tape.court.minutes.flatMap(minute => minute.plays).filter(play => play.action.finish);
  assert.ok(rim(older).length);
  rim(older).forEach(play => delete play.action.finish);
  assert.equal(courtFrames(older.court, older.feed).length, frames.length);
  rim(odd)[0].action.finish = 'windmill';
  assert.deepEqual(courtFrames(odd.court, odd.feed), []);
});

test('overtime uses the actual period and original feed index', () => {
  const match = tip();
  const live = startLiveCoaching(match, 'home');
  live.periods = [10,10,10,10,5].map(minutes => ({ minutes, homeScore: 0, awayScore: 0, homeBoxScore: [], awayBoxScore: [] }));
  live.feed = ['OT1 ends · 0–0'];
  const next = tickLiveCoaching(match, live, createSeededRng(23));
  const frames = courtFrames(next.court, next.feed);
  assert.equal(frames[0].period, 5);
  assert.equal(frames[0].index, 1);
  assert.match(next.feed[frames[0].index], /^OT2 · 5:00/);
});
