import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType:'custom', esbuild:{ jsx:'automatic' },
  optimizeDeps:{ noDiscovery:true, include:[] }, server:{ middlewareMode:true, watch:null, ws:false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/' + name);
const { beyondArc, linesFor, paintedLines, perMetre } = await load('game/courtLines.ts');
const { courtPlans, parts } = await load('game/courtActions.ts');
const { playScene, setupScene, shotSpots } = await load('game/courtMotion.ts');
const { planStage, stageAt } = await load('game/courtStage.ts');
const { competitions, leagueKeys } = await load('data/competitions.ts');
const { CourtFloor } = await load('components/CourtFloor.tsx');

const world = linesFor('BSBL'), pro = linesFor('NABL'), college = linesFor('college'), books = [['world', world], ['pro', pro], ['college', college]];
const near = (a, b, by = .005) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const five = [...'abcde'], guards = [...'pqrst'], base = { period: 0, homeScore: 0, awayScore: 0, index: 0, home: five, away: guards };
const builds = new Map([...five.map(id => ['home' + id, { stature: 2, reach: 2.6, jump: .92, hand: 1 }]), ...guards.map(id => ['away' + id, { stature: 2.02, reach: 2.6, jump: .8, hand: 1 }])]);
/** Metres from the ring's middle and in from the nearer sideline, on the floor the players stand on. */
const place = (x, z) => ({ ring: Math.hypot(Math.abs(x) - 12.431, z), side: 247 / perMetre - Math.abs(z) });

test('the lines are the size each rule book says', () => {
  near(world.arc, 6.75); near(world.corner, .9); near(world.lane.wide, 4.9); near(world.lane.long, 5.8); near(world.charge, 1.3);
  near(pro.arc, 7.239); near(pro.corner, .914); near(pro.lane.wide, 4.877); near(pro.lane.long, 5.791);
  near(college.arc, 6.75); near(college.corner, 1.019); near(college.lane.wide, 3.658);
  // The two books that say so put the corner at 22 feet, and at 21 feet 7 7/8, on a floor fifty feet wide.
  near(25 * .3048 - pro.corner, 22 * .3048); near(25 * .3048 - college.corner, 21 * .3048 + 7.875 * .0254);
  assert.ok(pro.dashed && !world.dashed && !college.dashed);
  assert.deepEqual([world, pro, college].map(lines => lines.circles.length), [1, 2, 1]);
  for (const league of leagueKeys) assert.equal(linesFor(league), league === 'NABL' ? pro : world, league);
  for (const [name, lines] of books) {
    const drawn = paintedLines(lines), arc = drawn.arc.match(/^M36 ([\d.]+)H([\d.]+)A([\d.]+) /).slice(1).map(Number);
    // The bend starts where the arc and the straight part really meet.
    near(Math.hypot(arc[1] - 88, 273 - arc[0]), arc[2], .02); near((arc[2] + 1) / perMetre, lines.arc); near((arc[0] - 27) / perMetre, lines.corner);
    for (const path of Object.values(drawn)) assert.ok(!/NaN|undefined/.test(String(path)), name);
    for (const [from, wide] of lines.lane.marks) assert.ok(from > 1 && from + wide < lines.lane.long, name);
  }
});

test('the floor is painted with the lines of the league that plays on it', () => {
  const paint = competition => renderToStaticMarkup(createElement(CourtFloor, { home: competitions[competition]?.teams[0] ?? competitions.NABL.teams[0], competition }));
  const floors = { BSBL: paint('BSBL'), NABL: paint('NABL'), college: paint('college') };
  for (const [league, floor] of Object.entries(floors)) {
    const { arc, marks, dashes } = paintedLines(linesFor(league));
    assert.ok(floor.includes(arc + 'Z') && floor.includes(marks), league); assert.equal(floor.includes('stroke-dasharray="13.05"'), !!dashes, league);
    // Nothing that a partner paid for has a line through it, and neither does the name of the ground.
    const signs = [...floor.matchAll(/<image href="[^"]*" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g)].map(([, x, y, w]) => [+x, +y, +w, +w / 4]);
    const names = [...floor.matchAll(/data-arena-name="" x="(\d+)" y="(\d+)"[^>]*textLength="(\d+)"/g)].map(([, x, y, w]) => [x - w / 2, y - 15, +w, 15]);
    assert.ok(signs.length === 4 && names.length === 2, league);
    const ticks = [...paintedLines(linesFor(league)).ticks.matchAll(/M([\d.]+) ([-\d.]+)V([-\d.]+)/g)].flatMap(([, x, a, b]) => [[+x, +a, +b], [1000 - x, +a, +b]]);
    for (const [x, y, w, h] of [...signs, ...names]) for (const [at, a, b] of ticks) {
      assert.ok(at < x - 1 || at > x + w + 1 || Math.max(a, b) <= y || Math.min(a, b) >= y + h, `${league}: a mark at ${at} crosses ${x}–${x + w}, ${y}–${y + h}`);
    }
  }
  assert.equal(new Set(Object.values(floors).map(floor => floor.match(/M36 [\d.]+H[\d.]+A[^"]+Z/)[0])).size, 3);
});

test('threes are shot from behind the line and long twos from inside it, on every floor', () => {
  for (const [spot, [x, y]] of Object.entries(shotSpots)) for (const [name, lines] of books) assert.equal(beyondArc(lines, x, y), spot.startsWith('three'), `${name} ${spot}`);
  const seen = new Set();
  for (const [id, plan] of Object.entries(courtPlans)) plan.options.forEach((way, option) => {
    for (const spot of ['threeLeftCorner', 'threeRightCorner', 'threeLeftWing', 'threeTop', 'midLeftElbow', 'midRightBaseline']) {
      const three = spot.startsWith('three'), zone = !three ? 'mid' : spot.endsWith('Corner') ? 'corner' : 'above';
      if (!way.zones[zone]) continue;
      const action = { side: 'home', kind: 'make', points: three ? 3 : 2, playerId: five[parts.indexOf(way.by)], ...(way.from && { assistId: five[parts.indexOf(way.from)] }), defenderId: guards[parts.indexOf(way.by)],
        zone, spot, defence: plan.against?.[0] ?? 'Man-to-Man', play: { id, five, guards, when: 'set', option, look: way.beats[0] ?? 'drop', seen: true, good: true, cover: 'in time' } };
      const scene = playScene({ ...base, action }, 2), stage = planStage(setupScene(scene), scene, builds), shooter = stage.tracks.findIndex(t => t.role === 'shooter');
      const { feet } = stageAt(stage, stage.clock.of(stage.when.launch - .12)).actors[shooter];
      for (const [name, lines] of books) {
        // Twenty centimetres from under the ankle to the toe.
        const past = Object.values(feet).map(foot => { const { ring, side } = place(foot.x + Math.sin(foot.yaw) * .2, foot.z + Math.cos(foot.yaw) * .2); return Math.max(ring - lines.arc, lines.corner - side); });
        if (three) assert.ok(Math.min(...past) > 0, `${name}: a three from ${spot} in ${id} has a toe ${Math.min(...past).toFixed(2)} m past the line`);
        else assert.ok(Math.max(...past) < -.1, `${name}: a two from ${spot} in ${id}`);
      }
      seen.add(spot);
    }
  });
  assert.equal(seen.size, 6);
});

test('at a free throw everybody stands where that rule book puts them', () => {
  for (const [name, lines] of books) for (const playerId of five) for (const period of [0, 2]) {
    const scene = playScene({ ...base, period, action: { kind: 'freeThrows', side: 'home', playerId, attempts: 2, points: 1 } }, 2, undefined, lines);
    assert.equal(new Set(scene.tokens.map(t => t.side + t.id)).size, 10);
    const spots = scene.tokens.map(t => ({ ...t, at: period ? [1000 - t.at[0], 546 - t.at[1]] : t.at })), edge = lines.lane.wide / 2 * perMetre, line = 964 - lines.lane.long * perMetre;
    const [shooter] = spots.filter(t => t.id === playerId && t.side === 'home'), beside = spots.filter(t => t.at[0] > line), rest = spots.filter(t => t !== shooter && t.at[0] <= line);
    assert.equal(shooter.at[1], 273); assert.ok(line - shooter.at[0] > 6 && line - shooter.at[0] < 16);
    assert.deepEqual([beside.length, beside.filter(t => t.side === 'home').length], [lines.crowd, 2], name);
    // A place starts at the end of one mark and stops at the start of the next. The first has the backboard's side open.
    const gaps = lines.lane.marks.map(([from, wide], i, all) => [from + wide, all[i + 1]?.[0] ?? from + wide + .92]), open = name === 'world' ? gaps : [[lines.lane.marks[0][0] - .92, lines.lane.marks[0][0]], ...gaps];
    const row = beside.map(t => { const out = (964 - t.at[0]) / perMetre, n = open.findIndex(([a, b]) => out > a && out < b); assert.ok(n >= 0, `${name}: ${out.toFixed(2)} m is not a place`); assert.ok(Math.abs(t.at[1] - 273) - edge > 9 && Math.abs(t.at[1] - 273) - edge < 25); return [n, Math.sign(t.at[1] - 273), t.side]; });
    assert.equal(new Set(row.map(([n, way]) => n + ':' + way)).size, row.length, name);
    const order = [...new Set(row.map(([n]) => n))].sort((a, b) => a - b), sides = order.map(n => [...new Set(row.filter(r => r[0] === n).map(r => r[2]))].join());
    assert.deepEqual(sides, ['away', 'home', 'away'], name);
    // College keeps the two places under the block empty.
    if (name === 'college') assert.ok(beside.every(t => (964 - t.at[0]) / perMetre > lines.lane.marks[0][0] + lines.lane.marks[0][1]));
    for (const t of rest) assert.ok(beyondArc(lines, ...t.at) && Math.hypot(t.at[0] - 912, t.at[1] - 273) > lines.arc * perMetre + 9, `${name}: ${t.id} waits inside the arc`);
    for (const a of spots) for (const b of spots) if (a !== b) assert.ok(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) >= 44, `${name}: ${a.id} and ${b.id} share a place`);
    const stage = planStage(setupScene(scene), scene, builds), at = stage.tracks.findIndex(t => t.role === 'shooter'), away = period ? -1 : 1;
    const { feet } = stageAt(stage, stage.clock.of(stage.when.launch - .12)).actors[at];
    for (const foot of Object.values(feet)) assert.ok(away * (foot.x + Math.sin(foot.yaw) * .2) < 14 - lines.lane.long + .01, `${name}: the shooter is over the line at ${(away * (foot.x + Math.sin(foot.yaw) * .2)).toFixed(2)}`);
  }
});

test('fictional British sports and community halls paint transverse shared-court markings',()=>{
  const floor=(competition,venueGrade,neutral=false)=>renderToStaticMarkup(createElement(CourtFloor,{home:competitions[competition].teams[0],competition,venueGrade,neutral}));
  const shared=floor('BSBL',0);
  assert.ok(shared.includes('data-shared-hall-markings=""'));
  assert.ok(shared.includes(paintedLines(linesFor('BSBL')).arc+'Z'));
  assert.ok(floor('BSBL',1).includes('data-shared-hall-markings=""'));
  for(const markup of [floor('BSBL',2),floor('BSBL',undefined),floor('BSBL',0,true),floor('NABL',0)])
    assert.ok(!markup.includes('data-shared-hall-markings'));
});
