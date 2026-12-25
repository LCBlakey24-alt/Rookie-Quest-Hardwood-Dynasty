import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const game = name => server.ssrLoadModule('/src/game/' + name + '.ts');
const { courtPlan, courtPlanIds, parts, looks, answers, usablePlay, playSummary } = await game('courtActions');
const reads = await game('courtReads');
const { courtFrames } = await game('courtTape');
const { playPossessionPeriod, isPossessionEngine, LATEST_POSSESSION_ENGINE } = await game('possessionEngine');
const { startLiveCoaching, tickLiveCoaching, liveTime } = await game('liveCoaching');
const { startMatch } = await game('simulateGame');
const { createSeededRng } = await game('rng');
const { shotZones } = await game('playerSkills');
const { competitions } = await server.ssrLoadModule('/src/data/competitions.ts');
const { teams } = competitions.BSBL;
const metres = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) / (928 / 28);

const tactics = { pace: 'Balanced', offensiveFocus: 'Balanced', defensiveStyle: 'Man-to-Man', reboundingFocus: 'Balanced', usageFocus: 'Balanced' };
const five = team => { const pool = [...team.roster].sort((a, b) => b.overall - a.overall); return ['PG', 'SG', 'SF', 'PF', 'C'].map(position => pool.splice(Math.max(0, pool.findIndex(p => p.position === position)), 1)[0]); };
const side = (team, change = {}) => ({ team, rotation: five(team).map(p => ({ playerId: p.id, minutes: 1, isStarter: true })), tactics: { ...tactics, ...change } });
const record = (home, away, trips = 40, seed = 1, version = 7) => {
  const actions = [];
  const result = playPossessionPeriod(home, away, createSeededRng(seed), false, version, true, { possessionsPerSide: trips, neutralVenue: true, observe: (_line, _score, action) => actions.push(action) }, undefined, false, false, true, true, true);
  return { actions, result };
};
const other = end => end === 'home' ? 'away' : 'home';

test('every play is a full, spaced drawing that ends at the recorded shot', () => {
  assert.ok(courtPlanIds.length >= 15);
  for (const id of courtPlanIds) {
    const plan = courtPlan(id), places = parts.map(part => plan.starts[part]);
    assert.ok(plan.name && plan.note && places.every(Boolean), id);
    for (const [x, y] of places) assert.ok(x > 58 && x < 942 && y > 45 && y < 501, `${id} starts everyone on the court`);
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) assert.ok(metres(places[i], places[j]) > 2, `${id}: ${parts[i]} and ${parts[j]} start ${metres(places[i], places[j]).toFixed(1)} m apart`);
    if (!['fastBreak', 'pressBreak'].includes(id)) {
      const ys = places.map(([, y]) => y);
      assert.ok(Math.max(...ys) - Math.min(...ys) > 928 / 28 * 9, `${id} stretches the floor`);
    }
    assert.ok(Object.keys(plan.looks).every(look => look in looks));
    for (const option of plan.options) {
      assert.ok(option.id in answers && parts.includes(option.by) && option.from !== option.by && option.weight > 0, `${id} ${option.id}`);
      assert.ok(Object.keys(option.zones).length && Object.keys(option.zones).every(zone => shotZones.includes(zone)));
      assert.ok(option.beats.length && option.beats.every(look => look in plan.looks), `${id} ${option.id} answers something this play can be shown`);
      assert.ok(option.moves.some(([who, , to]) => who === option.by && to === 'shot'), `${id} ${option.id} ends at the shot`);
      const last = [...plan.passes.filter(([, at]) => at < (option.at ?? plan.read)), ...(option.passes ?? [])].at(-1);
      if (option.from) assert.deepEqual([last[0], last[2]], [option.from, option.by], `${id} ${option.id} final pass`);
    }
    for (const look of Object.keys(plan.looks)) assert.ok(plan.options.some(option => option.beats.includes(look)), `${id} has an answer to ${look}`);
  }
});

test('the ball only ever leaves the player who has it', () => {
  for (const id of courtPlanIds) for (const option of courtPlan(id).options) {
    const plan = courtPlan(id), start = option.at ?? plan.read;
    const passes = [...plan.passes.filter(([, at]) => at < start), ...(option.passes ?? []).map(([from, at, to]) => [from, start + at, to])];
    let holder = id === 'putback' ? 'big' : 'lead', last = -1;
    for (const [from, at, to] of passes) { assert.equal(from, holder, `${id} ${option.id} at ${at}`); assert.ok(at > last); holder = to; last = at; }
    assert.equal(holder, option.by, `${id} ${option.id} leaves the ball with the shooter`);
  }
});

test('basketball IQ decides who sees the opening and who turns up on time', () => {
  for (let iq = 50; iq < 95; iq += 5) {
    assert.ok(reads.readChance(iq + 5, 78) >= reads.readChance(iq, 78));
    assert.ok(reads.readChance(78, iq + 5) <= reads.readChance(78, iq));
    assert.ok(reads.lateChance(iq + 5, true) <= reads.lateChance(iq, true));
    assert.ok(reads.lapse(iq + 5) <= reads.lapse(iq));
    assert.ok(reads.stallChance(iq + 5, 78) <= reads.stallChance(iq, 78));
  }
  assert.ok(reads.lateChance(78, true) > reads.lateChance(78, false), 'a good read moves the defence');
  const plan = courtPlan('highPickAndRoll'), mind = iq => ({ id: 'x', position: 'PG', role: 'Automatic', iq, skills: {} });
  const run = iq => {
    const rng = createSeededRng(5), cast = Object.fromEntries(parts.map(part => [part, mind(iq)])), tally = { good: 0, first: 0, improvised: 0 };
    const choose = look => reads.chooseOption(plan, cast, look, 78, () => 1, rng);
    for (let i = 0; i < 4000; i++) { const choice = choose('tag'); tally.good += choice.good; tally.first += choice.option === 0; }
    for (let i = 0; i < 4000; i++) tally.improvised += Boolean(plan.options[choose('cheat').option].improvised);
    return tally;
  };
  const sharp = run(92), slow = run(60);
  assert.ok(sharp.good > slow.good * 1.25, `reads ${sharp.good} v ${slow.good}`);
  assert.ok(slow.first > sharp.first * 1.5, `a slow reader forces the first option: ${slow.first} v ${sharp.first}`);
  assert.ok(sharp.improvised > slow.improvised * 2, `a sharp one turns the screen down when the defender cheats: ${sharp.improvised} v ${slow.improvised}`);
});

test('the engine runs plays that fit the moment, the defence and the call', () => {
  const [home, away] = teams;
  const mix = (attack, defence) => {
    const seen = {};
    for (let seed = 1; seed <= 6; seed++) for (const { kind, side: end, play } of record(side(home, attack), side(away, defence), 60, seed).actions) {
      if (play && ['make', 'miss', 'block', 'steal', 'turnover'].includes(kind) && (kind === 'block' || kind === 'steal' ? other(end) : end) === 'home') seen[play.id] = (seen[play.id] ?? 0) + 1;
    }
    const all = Object.values(seen).reduce((a, b) => a + b, 0);
    return id => (seen[id] ?? 0) / all;
  };
  const plain = mix({}, {}), zone = mix({}, { defensiveStyle: 'Zone' }), press = mix({}, { defensiveStyle: 'Press' });
  assert.ok(plain('zoneFlash') === 0 && plain('pressBreak') === 0);
  assert.ok(zone('zoneFlash') + zone('zoneOverload') > .35 && zone('sidePickAndRoll') < plain('sidePickAndRoll'));
  assert.ok(press('pressBreak') > .1);
  assert.ok(mix({ setPlay: 'High Pick-and-Roll' }, {})('highPickAndRoll') > plain('highPickAndRoll') * 1.5);
  assert.ok(mix({ setPlay: 'Corner Kickout' }, {})('driveAndKick') > plain('driveAndKick') * 1.5);
  assert.ok(mix({ setPlay: 'Early Outlet' }, {})('fastBreak') > plain('fastBreak'));
  assert.ok(mix({ offensiveFocus: 'Inside' }, {})('postUp') > plain('postUp'));
  const preferences=[['Spain Pick-and-Roll','spainPickAndRoll'],['Double Drag','doubleDrag'],['Stagger Screens','staggerScreen'],['High-Low Post','highLow'],['Hammer','hammer'],['Chicago Action','chicagoAction'],['Iverson Cut','iversonCut'],['Pistol','pistolAction'],['Ghost Screen','ghostScreen'],['UCLA Cut','uclaCut'],['Wedge Screen','wedgeScreen']];
  const rotations=[['5-Out Pass, Cut & Replace','fiveOutCutFill'],['5-Out Screen Away','fiveOutScreenAway'],['4-Out 1-In Motion','fourOutMotion'],['Continuity Ball Screen','continuityScreen']];
  const extra=new Set([...preferences,...rotations].map(([,id])=>id));
  assert.deepEqual(courtPlanIds.filter(id => !extra.has(id) && !(plain(id) + zone(id) + press(id))), [], 'every default play in the library is used');
  for(const [setPlay,id] of preferences){
    assert.equal(plain(id)+zone(id)+press(id),0,`${id} remains opt-in for old careers`);
    assert.ok(mix({setPlay,setPlayFrequency:100},{}) (id)>.25,`${id} is run as a real recorded call`);
  }
  for(const [offensiveRotation,id] of rotations){
    assert.equal(plain(id)+zone(id)+press(id),0,`${id} remains opt-in for old careers`);
    assert.ok(mix({offensiveRotation,setPlayFrequency:0},{}) (id)>.25,`${id} is run as recorded motion`);
  }
});

test('each recorded play names the ten on the floor, the shooter, the last passer and what was read', () => {
  const sides = { home: side(teams[2]), away: side(teams[3]) }, ids = end => sides[end].rotation.map(p => p.playerId);
  let shots = 0, assisted = 0;
  for (const action of record(sides.home, sides.away, 150, 9).actions) {
    const { play, kind } = action;
    if (['freeThrows', 'rebound', 'substitution'].includes(kind)) { assert.equal(play, undefined); continue; }
    const attack = ['block', 'steal', 'foul'].includes(kind) ? other(action.side) : action.side;
    assert.deepEqual([...play.five].sort(), ids(attack).sort());
    assert.deepEqual([...play.guards].sort(), ids(other(attack)).sort());
    if (kind === 'turnover') assert.equal(play.five[0], action.playerId);
    if (play.option === undefined) continue;
    const option = courtPlan(play.id).options[play.option], shooter = kind === 'block' || kind === 'foul' ? action.secondaryId : action.playerId;
    assert.equal(play.five[parts.indexOf(option.by)], shooter);
    assert.equal(play.good, option.beats.includes(play.look));
    assert.ok(option.zones[action.zone] > 0);
    if (kind === 'foul') continue;
    shots++;
    assert.equal(action.handlerId, option.from ? play.five[parts.indexOf(option.from)] : shooter);
    if (action.assistId) { assisted++; assert.equal(action.assistId, action.handlerId); assert.ok(option.from); }
    const words = playSummary(play);
    assert.ok(words.name && words.look && words.answer && ['first', 'later', 'improvised'].includes(words.choice));
  }
  assert.ok(shots > 200 && assisted > 40, `${shots} shots, ${assisted} assisted`);
});

test('watching a match never changes it, and older engines never run a play', () => {
  const [home, away] = [side(teams[0]), side(teams[1])];
  for (const version of [5, 6, 7, 8]) {
    const quiet = playPossessionPeriod(home, away, createSeededRng(4), false, version, true, { possessionsPerSide: 50, neutralVenue: true }, undefined, false, false, true, true, true);
    const { actions, result } = record(home, away, 50, 4, version);
    assert.deepEqual(result, quiet);
    assert.equal(actions.some(action => action.play), version >= 7);
  }
  assert.ok([3, 4, 5, 6, 7, 8].every(isPossessionEngine) && ![2, 9, undefined, '7'].some(isPossessionEngine));
  assert.equal(LATEST_POSSESSION_ENGINE, 8);
});

test('a match half played on an older engine finishes on it', () => {
  const [home, away] = teams;
  for (const version of [5, 6, 7, 8]) {
    const match = startMatch(home, away, { tipOffOnly: true, competitionRulesId: 'BSBL', engineVersion: version, rng: createSeededRng(3) }), rng = createSeededRng(77);
    let live = startLiveCoaching(match, 'home');
    for (let i = 0; i < 6; i++) live = tickLiveCoaching(match, live, rng);
    const saved = JSON.parse(JSON.stringify({ match, live }));
    live = saved.live;
    for (let i = 0; i < 4; i++) live = tickLiveCoaching(saved.match, live, rng);
    assert.equal(liveTime(live).total, 10);
    const plays = live.court.minutes.flatMap(minute => minute.plays).map(({ action }) => action), frames = courtFrames(live.court, live.feed);
    assert.equal(plays.some(action => action.play), version >= 7);
    assert.deepEqual(frames.map(({ action }) => action), plays, 'every recorded play passes its own check');
  }
});

test('a play nobody can draw is dropped and the event is kept', () => {
  const [home, away] = teams, on = { home: five(home).map(p => p.id), away: five(away).map(p => p.id) };
  const good = { id: 'highPickAndRoll', five: on.home, guards: on.away, when: 'set', option: 0, look: 'switch', seen: true, good: true, cover: 'late' };
  const action = { kind: 'make', side: 'home', playerId: on.home[0], points: 2, zone: 'rim' };
  const frame = play => courtFrames({ version: 1, minutes: [{ period: 0, ...on, fromHome: 0, fromAway: 0, plays: [{ index: 0, action: { ...action, play } }] }] }, ['a line'])[0];
  assert.deepEqual(frame(good).action.play, good);
  const { option: _option, ...unfinished } = good;
  const bad = [null, 7, {}, unfinished, { ...good, id: 'toString' }, { ...good, id: 'moonball' }, { ...good, five: on.home.slice(1) }, { ...good, five: [on.home[0], ...on.home.slice(0, 4)] }, { ...good, guards: on.home },
    { ...good, option: 99 }, { ...good, option: 1.5 }, { ...good, option: 1 }, { ...good, look: 'constructor' }, { ...good, when: 'later' }, { ...good, opening: 'x' }, { ...good, first: 'x' }, { ...good, seen: 1 }, { ...good, cover: 'x' }];
  for (const play of bad) {
    const kept = frame(play);
    assert.ok(kept, JSON.stringify(play));
    assert.ok(!('play' in kept.action), JSON.stringify(play));
    assert.equal(kept.action.playerId, on.home[0]);
  }
  assert.ok(usablePlay({ ...unfinished }, on.home, on.away), 'a ball lost before anyone chose is still a play');
});
