import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const game = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { followUpId, gmMessages, hasReadGMMessage, readGMMessage, replyToGMMessage, replyState } = await game('gmCommunications');
const { saveLocalSeason, decodeLocalSeasonSave, loadLocalSeasonSave, readCareerSlot } = await game('localSave');
const { packBrowserSave, unpackBrowserSave } = await game('savePacking');
const team = teams[0];
const report = { season: 1, playerId: 'bristol-2', playerName: 'Dante Vale', provider: 'Offence camp',
  fee: 22000, status: 'no-show', fatigue: 0, moraleChange: -5, changes: [] };
const saved = { ...createEmptyCareerHistory(), campResults: [report] };

test('week-one emails and texts arrive on simulation days, including when the GM skips Tuesday', () => {
  const run = (season, day, playedClubGame = false) => gmMessages(saved, team, { season, day, clubGamesPlayed: Number(playedClubGame) });
  assert.equal(run(1, 6).length, 0);
  assert.deepEqual(run(2, 0).map(({ channel }) => channel), ['Email']);
  assert.deepEqual(run(2, 1).map(({ channel }) => channel), ['Email', 'Texts']);
  assert.deepEqual(run(2, 0, true), run(2, 1));
  assert.deepEqual(run(3, 0), run(2, 1));
  assert.match(run(2, 0)[0].body, /Fee charged: £22k/);
});

test('reading is not an answer; different replies change trust and morale only once', () => {
  const [email, message] = gmMessages(saved, team, { season: 2, day: 1, clubGamesPlayed: 0 });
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

test('follow-ups wait for club time, survive reload, and keep a former player thread under its original ID', () => {
  const clock = { season: 2, day: 1, clubGamesPlayed: 0 };
  const text = gmMessages(saved, team, clock).find(({ channel }) => channel === 'Texts');
  const sent = replyToGMMessage(saved, team, text, 'support', clock);
  const state = JSON.parse(JSON.stringify(sent.history));
  const reply = state.gmCommunications.replies[text.id];
  assert.equal(reply.sentText, text.options.support);
  assert.equal(replyState(reply, clock), 'waiting');
  assert.equal(replyState(reply, { ...clock, day: 2 }), 'arrived');
  assert.equal(replyState(reply, { ...clock, day: 0, clubGamesPlayed: 1 }), 'arrived');
  assert.equal(replyState(reply, { ...clock, season: 3, day: 0 }), 'arrived');
  assert.equal(replyState({ choice: 'support' }, clock), 'sent');
  assert.equal(hasReadGMMessage(state, text.id), true);
  assert.equal(hasReadGMMessage(state, followUpId(text.id)), false);
  const formerTeam = { ...team, roster: team.roster.filter((p) => p.id !== text.playerId) };
  const former = gmMessages(state, formerTeam, { ...clock, day: 2 }).filter((m) => m.playerId === text.playerId);
  assert.equal(former.length, 1);
  assert.equal(former[0].id, text.id);
  assert.equal(former[0].sender, text.sender);
  assert.equal(former[0].archived, true);
  assert.equal(replyToGMMessage(saved, formerTeam, former[0], 'support', clock), null);
  const seen = readGMMessage(state, followUpId(text.id));
  assert.equal(hasReadGMMessage(seen, followUpId(text.id)), true);
  assert.equal(gmMessages(seen, team, { ...clock, day: 2 }).filter((m) => m.playerId === text.playerId).length, 1);
});
