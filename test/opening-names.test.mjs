import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { allStockClubs, showOpeningNames, firstOpeningName } = await mod('data/competitions');
const { openingNames } = await mod('data/openingNames');
const { freeAgents } = await mod('data/freeAgents');
const names = await mod('game/peopleNames');
const { transferWorld } = await mod('game/transferWorld');
const { resumePortraitCohort } = await mod('game/portraitCohorts');
const { createEmptyCareerHistory } = await mod('types/careerSave');

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
const rosters = () => allStockClubs.map(club => club.roster.map(p => [p.id, p.name]));
const opening = revision => { showOpeningNames(revision); return allStockClubs.flatMap(club => club.roster); };
const cohort = { version: 1, seed: 4427, firstSeason: 1, faces: 3, worldBankFrom: 1, namesFrom: 1 };

test('no two people in a new career’s opening world share a name, and none is on the left-out list', () => {
  const now = opening(2), all = [...now, ...freeAgents].map(p => p.name);
  assert.equal(now.length, 3456);
  assert.equal(new Set(all).size, all.length);
  const { lists, leftOut } = names.nameLists(1);
  assert.deepEqual(all.filter(name => leftOut.includes(name)), []);
  assert.deepEqual(all.filter(name => /\.$/.test(name) || name.split(' ')[0] === name.split(' ')[1]), []);
  // Nobody who arrives later can be given a replacement name either.
  const later = new Set(Object.values(lists).flat());
  assert.deepEqual(Object.values(openingNames).filter(name => later.has(name)), []);
});

test('only the name differs, and every entry is used', () => {
  const was = opening(undefined), now = opening(2);
  const changed = now.filter((p, i) => p.name !== was[i].name);
  assert.equal(changed.length, Object.keys(openingNames).length);
  now.forEach((p, i) => {
    assert.deepEqual({ ...p, name: '' }, { ...was[i], name: '' });
    assert.equal(firstOpeningName(p), was[i].name);
    if (p.name !== was[i].name) assert.equal(p.name, openingNames[p.id]);
  });
});

test('a career begun before the replacements keeps its first names, and opening it changes no squad it holds', () => {
  showOpeningNames(undefined);
  // Pinned: these are the names in every career begun before the replacements.
  assert.equal(digest(rosters()), 'fa2e785349062787');
  const held = allStockClubs.find(club => club.id === 'leicester-foxes').roster;
  assert.equal(held.find(p => p.id === 'leicester-6').name, 'Dev Patel');
  showOpeningNames(2);
  // Pinned too: a career that has shown a replacement keeps it.
  assert.equal(digest(rosters()), 'b89432ddedd05cd6');
  assert.equal(held.find(p => p.id === 'leicester-6').name, 'Dev Patel');

  // Later seasons rebuild untouched leagues from the opening rosters.
  const managed = allStockClubs[0];
  const world = openingRevision => {
    showOpeningNames(openingRevision);
    const history = { ...createEmptyCareerHistory(), talentSeed: 4427, portraitCohort: { ...cohort, ...(openingRevision && { openingNames: openingRevision }) } };
    return transferWorld(managed, history, 2).flatMap(entry => entry.club.roster);
  };
  const first = world(undefined), second = world(2), back = world(undefined);
  const someone = second.find(p => Object.hasOwn(openingNames, p.id));
  assert.equal(someone.name, openingNames[someone.id]);
  assert.notEqual(first.find(p => p.id === someone.id).name, someone.name);
  assert.deepEqual(back.map(p => p.name), first.map(p => p.name));
  showOpeningNames(2);
});

test('resuming a career never adds or drops the marker', () => {
  const save = portraitCohort => ({ currentSeason: 1, careerPhase: 'Regular Season', rngSeed: 4427, careerHistory: { ...createEmptyCareerHistory(), portraitCohort } });
  const marker = portraitCohort => resumePortraitCohort(save(portraitCohort)).careerHistory.portraitCohort.openingNames;
  assert.equal(marker(undefined), undefined);
  assert.equal(marker(cohort), undefined);
  assert.equal(marker({ ...cohort, namesFrom: undefined }), undefined);
  assert.equal(marker({ ...cohort, openingNames: 2 }), 2);
});
