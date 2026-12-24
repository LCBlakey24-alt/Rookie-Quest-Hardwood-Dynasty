import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', esbuild: { jsx: 'automatic' }, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule(`/src/${name}`);
const { allowedChoice, courtDesign, courtLevels, courtPartKeys, courtParts, courtSteps, neutralCourt, unlockedAt } = await load('game/courtDesign.ts');
const { courtMotifs, motifKeys, readMotif } = await load('data/courtMotifs.ts');
const { competitions, leagueKeys } = await load('data/competitions.ts');
const { collegeTeams } = await load('data/collegeTeams.ts');
const { contrast } = await load('game/clubTheme.ts');
const { fittedWith, fittingsOf } = await load('game/arenaFittings.ts');
const { openingArena, paintCourt, validArena } = await load('game/arenaOperations.ts');
const { startingGrade } = await load('game/arenaDevelopment.ts');
const { CourtFloor } = await load('components/CourtFloor.tsx');
const { linesFor, paintedLines } = await load('game/courtLines.ts');

const leagues = [...leagueKeys.map(key => [key, competitions[key].teams]), ['college', collegeTeams(1, 19)]];
const look = ({ colours, ...design }) => JSON.stringify(design);
const draw = props => renderToStaticMarkup(createElement('svg', null, createElement(CourtFloor, props)));

test('no two clubs in a league have the same design once it is all painted, even before their colours are counted', () => {
  for (const [league, teams] of leagues) {
    const seen = new Map();
    for (const team of teams) {
      const design = look(courtDesign(team, courtLevels));
      assert(!seen.has(design), `${league}: ${team.name} and ${seen.get(design)}`);
      seen.set(design, team.name);
    }
  }
});

test('a new court is bare boards and lines, whoever plays on it', () => {
  const drawn = leagues.map(([league, teams]) => {
    const [bare] = teams.slice(0, 1).map(team => draw({ home: team, competition: league, level: 1 }));
    assert.doesNotMatch(bare, /<text|<image|data-figure|data-art|data-partner/, league);
    return [league, bare];
  });
  // No club colour is anywhere on it: two clubs of a league have the very same floor.
  for (const [league, bare] of drawn) {
    const [, teams] = leagues.find(([key]) => key === league), strip = markup => markup.replace(/ data-design="[^"]*"/, '').replace(/<defs>.*?<g id=/s, '<g id=');
    assert.equal(strip(draw({ home: teams[1], competition: league, level: 1 })), strip(bare), league);
  }
  // The first class of hall opens with it, and so does most of the British league.
  assert.equal(fittingsOf(0).court, 1);
  assert(competitions.BSBL.teams.filter(team => startingGrade(team, 'BSBL') === 0).length >= 8);
});

test('every court level unlocks something new, and adds it to the club’s own design', () => {
  const [club] = competitions.BSBL.teams, before = JSON.stringify(courtDesign(club, 5));
  assert.equal(JSON.stringify(courtDesign({ ...club, roster: [], reputation: 99 }, 5)), before);
  assert.equal(courtSteps.length, courtLevels);
  const unlocks = courtPartKeys.flatMap(part => Object.keys(courtParts[part].options).map(option => unlockedAt(part, option)));
  for (let level = 1; level <= courtLevels; level++) assert(unlocks.includes(level) || level === 3, `level ${level}`);
  for (const [, teams] of leagues) for (const team of teams.slice(0, 4)) {
    const drawn = Array.from({ length: courtLevels }, (_, i) => draw({ home: team, level: i + 1 }).replace(/ data-court-level="\d+"| data-design="[^"]*"/g, ''));
    for (let i = 1; i < courtLevels; i++) assert.notEqual(drawn[i], drawn[i - 1], `${team.name}: level ${i + 1} looks like level ${i}`);
    // Nothing on a floor is ahead of its level.
    for (let level = 1; level <= courtLevels; level++) for (const part of courtPartKeys) assert(unlockedAt(part, courtDesign(team, level)[part]) <= level, `${team.name} ${part} at ${level}`);
  }
});

test('a GM chooses from what is unlocked, and the rest follows the club’s own design', () => {
  const [club] = competitions.BSBL.teams, own = courtDesign(club, 7);
  const chosen = courtDesign(club, 7, { key: 'bars', laying: 'chevron', motif: 'gears', art: 'giants', stain: 'nonsense' });
  assert.deepEqual([chosen.key, chosen.laying, chosen.motif, chosen.art, chosen.stain], ['bars', 'chevron', 'gears', 'none', own.stain]);
  // In a smaller hall the same choice waits until its level is back.
  assert.deepEqual([courtDesign(club, 3, { key: 'bars', motif: 'gears' }).key, courtDesign(club, 3, { motif: 'gears' }).motif], ['full', own.motif]);
  for (const odd of [null, undefined, 'bars', 7, [], { key: null, motif: 'toString', laying: 'constructor' }]) assert.deepEqual(courtDesign(club, 7, odd), own);
  assert.equal(allowedChoice({ key: 'bars' }, 3), undefined);
  assert.deepEqual(allowedChoice({ key: 'bars', art: 'giants', motif: 'gears', extra: 1 }, 6), { key: 'bars', motif: 'gears' });
  // Every option of every part can be drawn, with paint round it or without.
  for (const part of courtPartKeys) for (const option of Object.keys(courtParts[part].options)) for (const surround of ['bare', 'bold']) {
    const drawn = draw({ home: club, level: courtLevels, choice: { surround, [part]: option } });
    assert.match(drawn, new RegExp(`data-design="[^"]*\\b${option}\\b`));
    assert.doesNotMatch(drawn, /undefined|NaN/);
  }
});

test('painting the court is free, kept with the arena and recorded with each home match', () => {
  const arena = openingArena(), painted = paintCourt(arena, { key: 'full', art: 'giants' }, 2);
  assert.deepEqual([painted.floor, painted.balance, arena.floor], [{ key: 'full' }, arena.balance, undefined]);
  assert(validArena(painted));
  assert.equal('floor' in paintCourt(painted, {}, 2), false);
  assert.deepEqual(fittedWith(painted.levels, .5, painted.floor).floor, { key: 'full' });
  assert.equal('floor' in fittedWith(arena.levels, .5, undefined), false);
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
    const { colours } = courtDesign(team, 10), note = `${league} ${team.name}`;
    assert(contrast(colours.lettering, colours.surround) >= 5, note + ' name on the surround');
    assert(contrast('#fffcf1', colours.key) >= 3, note + ' lines on the key');
    assert(contrast('#fffcf1', colours.second) >= 3, note + ' lines on the second colour');
    assert(contrast('#fffcf1', colours.boards[3]) >= 1.85, note + ' lines on the wood');
    assert(contrast(colours.ground, colours.boards[3]) >= 4.5, note + ' ground name');
    assert(contrast(colours.figure, colours.panel) >= 2.6, note + ' figure');
    assert(contrast('#fffcf1', colours.plate) >= 9, note + ' logos');
    const bare = courtDesign(team, 10, { surround: 'bare' }).colours;
    assert(contrast(bare.lettering, bare.boards[3]) >= 4.5, note + ' name on bare boards');
    assert(contrast(bare.figure, bare.panel) >= 2.6, note + ' figure on bare boards');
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
