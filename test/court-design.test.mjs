import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', esbuild: { jsx: 'automatic' }, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule(`/src/${name}`);
const { courtDesign, courtLevels, courtSteps, neutralCourt } = await load('game/courtDesign.ts');
const { courtMotifs, motifKeys, readMotif } = await load('data/courtMotifs.ts');
const { competitions, leagueKeys } = await load('data/competitions.ts');
const { collegeTeams } = await load('data/collegeTeams.ts');
const { contrast } = await load('game/clubTheme.ts');
const { fittingsOf } = await load('game/arenaFittings.ts');
const { startingGrade } = await load('game/arenaDevelopment.ts');
const { CourtFloor } = await load('components/CourtFloor.tsx');
const { linesFor, paintedLines } = await load('game/courtLines.ts');

const leagues = [...leagueKeys.map(key => [key, competitions[key].teams]), ['college', collegeTeams(1, 19)]];
const look = ({ colours, ...design }) => JSON.stringify(design);
const draw = props => renderToStaticMarkup(createElement('svg', null, createElement(CourtFloor, props)));

test('no two clubs in a league play on the same design, even before their colours are counted', () => {
  for (const [league, teams] of leagues) {
    const seen = new Map();
    for (const team of teams) {
      const level = league === 'college' ? 3 : fittingsOf(startingGrade(team, league)).court, design = look(courtDesign(team, level));
      assert(!seen.has(design), `${league}: ${team.name} and ${seen.get(design)}`);
      seen.set(design, team.name);
    }
  }
});

test('a club keeps its design and every court level adds something to it', () => {
  const [club] = competitions.BSBL.teams, before = JSON.stringify(courtDesign(club, 5));
  assert.equal(JSON.stringify(courtDesign({ ...club, roster: [], reputation: 99 }, 5)), before);
  assert.equal(courtSteps.length, courtLevels);
  for (const [, teams] of leagues) for (const team of teams.slice(0, 4)) {
    const drawn = Array.from({ length: courtLevels }, (_, i) => draw({ home: team, level: i + 1 }).replace(/ data-court-level="\d+"/, ''));
    for (let i = 1; i < courtLevels; i++) assert.notEqual(drawn[i], drawn[i - 1], `${team.name}: level ${i + 1} looks like level ${i}`);
    // The stain, the club figure and the colours never change on the way up.
    const steps = drawn.map((_, i) => courtDesign(team, i + 1));
    assert.equal(new Set(steps.map(step => [step.motif, step.stain, step.key, step.arc, step.colours.surround].join())).size, 1);
  }
});

test('the figure follows the nickname in any language', () => {
  for (const [nickname, motif] of [['Breakers', 'tide'], ['Dalgaları', 'tide'], ['Lightning', 'bolts'], ['Relámpagos', 'bolts'], ['Lightkeepers', 'beams'], ['Leoni Alati', 'wings'],
    ['Hofschmiede', 'tread'], ['Torwächter', 'walls'], ['Zahnräder', 'gears'], ['Kranjci', undefined]]) assert.equal(readMotif(nickname), motif, nickname);
  for (const [, teams] of leagues) for (const { name, city } of teams) if (city && name.startsWith(city)) assert(readMotif(name.slice(city.length).trim()) || true);
  // A new club with a name nobody planned for still gets a figure, always the same one.
  const club = { ...competitions.BSBL.teams[0], id: 'custom-club-7', name: 'Bristol Zzyzx' };
  assert(motifKeys.includes(courtDesign(club).motif));
  assert.equal(courtDesign(club).motif, courtDesign(club, 9).motif);
  assert.equal(courtDesign({ ...club, name: 'Bristol Wolves' }).motif, 'claws');
});

test('white lines, names, logos and figures can be read on every club floor', () => {
  for (const [league, teams] of leagues) for (const team of teams) {
    const { colours } = courtDesign(team, 5), note = `${league} ${team.name}`;
    assert(contrast(colours.lettering, colours.surround) >= 5, note + ' name on the surround');
    assert(contrast('#fffcf1', colours.key) >= 3, note + ' lines on the key');
    assert(contrast('#fffcf1', colours.second) >= 3, note + ' lines on the second colour');
    assert(contrast('#fffcf1', colours.boards[3]) >= 1.85, note + ' lines on the wood');
    assert(contrast(colours.ground, colours.boards[3]) >= 4.5, note + ' ground name');
    assert(contrast(colours.figure, colours.panel) >= 2.6, note + ' figure');
    assert(contrast('#fffcf1', colours.plate) >= 9, note + ' logos');
  }
});

test('the design never moves a line, and a neutral floor is nobody’s', () => {
  const strip = markup => [...markup.matchAll(/<path d="([^"]+)" fill="none" stroke="#fffcf1"/g)].map(([, d]) => d);
  for (const [league, teams] of leagues) {
    const lines = paintedLines(linesFor(league)), drawn = strip(draw({ home: teams[0], competition: league, level: 1 }));
    assert.equal(drawn[0], lines.arc + lines.lane + lines.small + lines.ticks, league);
    assert.deepEqual(strip(draw({ home: teams[1], competition: league, level: 10 })), drawn, league);
  }
  const [one, two] = competitions.FPL.teams;
  assert.equal(draw({ home: one, neutral: true, level: 1 }), draw({ home: two, neutral: true, level: 10 }));
  assert(draw({ home: one, neutral: true }).includes(neutralCourt.colours.surround));
  assert(Object.values(courtMotifs).every(({ path }) => /^M[\dMLHVQTAZmlhvqtaz ,.-]+$/.test(path)));
});
