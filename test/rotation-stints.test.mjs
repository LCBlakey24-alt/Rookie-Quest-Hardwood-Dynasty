import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { startMatch } = await mod('simulateGame');
const { BSBL_RULES, NABL_RULES } = await mod('competitionRules');
const { createSeededRng } = await mod('rng');
const { dueTimeouts, startLiveCoaching, tickLiveCoaching, liveTime, finishLiveCoaching, selectLiveFive, setLiveFive, validLiveCoaching } = await mod('liveCoaching');

/** A whole match on the automatic rotation: who was on in each minute, and the minute of the period it was. */
function played(home, away, rules, seed, engineVersion) {
  const match = startMatch(home, away, { tipOffOnly: true, competitionRulesId: rules.id, onCourtFatigue: true, ...(engineVersion ? { engineVersion } : {}) }), rng = createSeededRng(seed);
  let live = startLiveCoaching(match, 'home');
  const minutes = [];
  while (!liveTime(live).finished) {
    const into = live.periods.at(-1).minutes, fouled = live.personalFouls;
    minutes.push({ into, home: selectLiveFive(match, live, 'home'), away: selectLiveFive(match, live, 'away'), fouled, stopped: dueTimeouts(match, live).length > 0 });
    live = tickLiveCoaching(match, live, rng, true);
  }
  return { match, live, minutes, result: finishLiveCoaching(match, live) };
}
const stints = (minutes, end) => {
  const on = new Map(), done = [];
  for (const minute of minutes) {
    for (const [id, n] of on) if (!minute[end].includes(id)) { done.push(n); on.delete(id); }
    for (const id of minute[end]) on.set(id, (on.get(id) ?? 0) + 1);
  }
  return [...done, ...on.values()];
};
const mean = values => values.reduce((total, value) => total + value, 0) / values.length;

test('from engine 8 the automatic rotation plays people in stints instead of changing the five every minute', () => {
  for (const [rules, seed] of [[BSBL_RULES, 5], [BSBL_RULES, 6], [NABL_RULES, 7]]) {
    const before = played(teams[2], teams[3], rules, seed, 7), now = played(teams[2], teams[3], rules, seed);
    assert.ok(now.match.engineVersion >= 8);
    for (const end of ['home', 'away']) {
      assert.ok(mean(stints(before.minutes, end)) < 2.2, 'the older rule changed most of the five every minute');
      assert.ok(mean(stints(now.minutes, end)) > 4, `stints average ${mean(stints(now.minutes, end)).toFixed(1)} minutes`);
      // The starters start, and five are on in every minute.
      assert.deepEqual([...now.minutes[0][end]].sort(), now.match[end].rotation.filter(row => row.isStarter).map(row => row.playerId).sort());
      assert.ok(now.minutes.every(minute => minute[end].length === 5 && new Set(minute[end]).size === 5));
      // Nobody is taken off between the coach's looks at the bench, a timeout included, unless they have fouled out.
      now.minutes.forEach((minute, i) => {
        if (!i || minute.into % 2 === 0 || minute.stopped) return;
        const off = now.minutes[i - 1][end].filter(id => !minute[end].includes(id)), limit = rules === NABL_RULES ? 6 : 5;
        assert.ok(off.every(id => (minute.fouled?.[end]?.[id] ?? 0) >= limit), `${off} left the floor in the middle of a stint`);
      });
      // Everybody still gets close to the minutes the plan gave them, unless fouls took them off.
      const box = end === 'home' ? now.result.homeBoxScore : now.result.awayBoxScore, share = box.reduce((total, row) => total + row.minutes, 0) / now.match[end].rotation.reduce((total, row) => total + row.minutes, 0);
      assert.equal(box.reduce((total, row) => total + row.minutes, 0), 5 * now.minutes.length);
      const out = new Set(box.filter(row => (row.personalFouls ?? 0) >= (rules === NABL_RULES ? 6 : 5)).map(row => row.playerId));
      for (const row of now.match[end].rotation) {
        const got = box.find(line => line.playerId === row.playerId)?.minutes ?? 0;
        if (!out.size) assert.ok(Math.abs(got - row.minutes * share) <= 4, `${row.playerId} was planned ${row.minutes} and played ${got}`);
        if (row.minutes >= 4) assert.ok(got > 0, `${row.playerId} never got on`);
      }
    }
  }
});

test('a saved match carries who is on the floor, continues the same way after a reload and refuses a made-up five', () => {
  const run = reload => {
    // The first minute draws each side's shooting touch into the match itself, so each run needs a match of its own.
    let match = startMatch(teams[0], teams[1], { tipOffOnly: true, competitionRulesId: BSBL_RULES.id, onCourtFatigue: true }), live = startLiveCoaching(match, 'home');
    const rng = createSeededRng(41);
    for (let i = 0; i < 17; i++) {
      live = tickLiveCoaching(match, live, rng);
      if (reload) ({ match, live } = JSON.parse(JSON.stringify({ match, live })));
      assert.ok(validLiveCoaching(live, match, teams[0].id));
    }
    return { match, live };
  };
  const { match, live: straight } = run(false), { live: reloaded } = run(true);
  assert.deepEqual(reloaded, JSON.parse(JSON.stringify(straight)));
  assert.equal(straight.onCourt.home.length, 5);
  assert.deepEqual([...straight.onCourt.away].sort(), [...straight.court.minutes.at(-1).away].sort());
  const [a, b, c, d, e] = straight.onCourt.home, stranger = teams[1].roster[0].id, spare = teams[0].roster.find(player => !straight.onCourt.home.includes(player.id)).id;
  for (const home of [[a, b, c, d, stranger], [a, b, c, d, d], [a, b, c, d, e, spare], 'abcde', null]) {
    assert.equal(validLiveCoaching({ ...straight, onCourt: { ...straight.onCourt, home } }, match, teams[0].id), false);
  }
  // A match begun before engine 8 has no such record and is still a good save.
  const { onCourt: _onCourt, timeouts: _timeouts, ball: _ball, ...older } = straight;
  assert.ok(validLiveCoaching(older, { ...match, engineVersion: 7 }, teams[0].id));
});

test('the manager is still obeyed at once: a chosen five goes on in any minute', () => {
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true, competitionRulesId: BSBL_RULES.id, onCourtFatigue: true }), rng = createSeededRng(9);
  let live = startLiveCoaching(match, 'home');
  for (let i = 0; i < 3; i++) live = tickLiveCoaching(match, live, rng);
  assert.equal(live.periods.at(-1).minutes % 2, 1, 'this is a minute in which the automatic rotation would change nobody');
  const bench = match.home.rotation.map(row => row.playerId).filter(id => !live.onCourt.home.includes(id)).slice(0, 2), chosen = [...live.onCourt.home.slice(0, 3), ...bench];
  const next = tickLiveCoaching(match, setLiveFive(match, live, chosen), rng);
  assert.deepEqual([...next.court.minutes.at(-1).home].sort(), [...chosen].sort());
  assert.deepEqual([...next.onCourt.home].sort(), [...chosen].sort());
});
