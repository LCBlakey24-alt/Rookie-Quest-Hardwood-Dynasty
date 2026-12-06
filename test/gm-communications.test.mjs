import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const game = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { gmMessages, hasReadGMMessage, readGMMessage, replyToGMMessage } = await game('gmCommunications');
const { saveLocalSeason, decodeLocalSeasonSave, loadLocalSeasonSave, readCareerSlot } = await game('localSave');
const { packBrowserSave, unpackBrowserSave } = await game('savePacking');
const team = teams[0];
const report = { season: 1, playerId: 'bristol-2', playerName: 'Dante Vale', provider: 'Offence camp',
  fee: 22000, status: 'no-show', fatigue: 0, moraleChange: -5, changes: [] };
const saved = { ...createEmptyCareerHistory(), campResults: [report] };

test('week-one emails and texts arrive on simulation days, including when the GM skips Tuesday', () => {
  const run = (season, day, playedClubGame = false) => gmMessages(saved, team, { season, day, playedClubGame });
  assert.equal(run(1, 6).length, 0);
  assert.deepEqual(run(2, 0).map(({ channel }) => channel), ['Email']);
  assert.deepEqual(run(2, 1).map(({ channel }) => channel), ['Email', 'Texts']);
  assert.deepEqual(run(2, 0, true), run(2, 1));
  assert.deepEqual(run(3, 0), run(2, 1));
  assert.match(run(2, 0)[0].body, /Fee charged: £22k/);
});

test('reading is not an answer; different replies change trust and morale only once', () => {
  const [email, message] = gmMessages(saved, team, { season: 2, day: 1, playedClubGame: false });
  const read = readGMMessage(saved, message.id);
  assert.equal(hasReadGMMessage(read, message.id), true);
  assert.deepEqual(readGMMessage(read, message.id), read);
  assert.equal(read.gmCommunications.replies, undefined);
  assert.equal(replyToGMMessage(read, team, email, 'support'), null);
  const support = replyToGMMessage(read, team, message, 'support');
  const accountability = replyToGMMessage(read, team, message, 'accountability');
  assert.equal(support.history.gmCommunications.trust[report.playerId], 4);
  assert.equal(accountability.history.gmCommunications.trust[report.playerId], -3);
  const player = team.roster.find(({ id }) => id === report.playerId);
  assert.equal(support.team.roster.find(({ id }) => id === player.id).morale, player.morale + 2);
  assert.equal(replyToGMMessage(support.history, support.team, message, 'support'), null);
});

test('large career writes keep slots lossless under quota; exports stay ordinary JSON', () => {
  const quota = 1000000;
  const layout = new Map();
  const before = globalThis.window;
  globalThis.window = { localStorage: {
    getItem: (key) => layout.get(key) ?? null,
    setItem: (key, value) => {
      const other = [...layout].filter(([k]) => k !== key).reduce((n, [, v]) => n + v.length, 0);
      if (value.length + other > quota) throw new DOMException('test quota', 'QuotaExceededError');
      layout.set(key, value);
    },
  } };
  try {
    const rows = [{ homeScore: 93, awayScore: 79, summary: 'Jalén scored a three in transition. '.repeat(27000) }];
    const write = (summary) => saveLocalSeason(summary, {}, [], team.id, 'Balanced', null, team,
      [], [], 23, 2, { currentSeason: 2, careerPhase: 'Offseason', careerHistory: saved });
    const first = write(rows);
    assert.equal(first.primary, 'saved');
    assert.ok(first.encoded.startsWith('{'));
    const second = write(rows.map((r) => ({ ...r, homeScore: 94 })));
    assert.equal(second.primary, 'saved');
    assert.equal(second.backup, 'updated');
    assert.equal(readCareerSlot('backup').save.results[0].homeScore, 93);
    assert.equal(loadLocalSeasonSave().results[0].homeScore, 94);
    assert.deepEqual(decodeLocalSeasonSave(second.encoded).careerHistory, saved);
    assert.equal(unpackBrowserSave(packBrowserSave(second.encoded)), second.encoded);
    assert.equal(decodeLocalSeasonSave('hardwood-gzip-v1:invalid'), null);
  } finally { globalThis.window = before; }
});
