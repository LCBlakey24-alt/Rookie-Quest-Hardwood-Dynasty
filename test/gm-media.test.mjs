import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { openCampMediaCase, visibleMediaCase, verifyMediaCase, resolveMediaCase } = await vite.ssrLoadModule('/src/game/gmMedia.ts');
const { gmMessages, readGMMessage } = await vite.ssrLoadModule('/src/game/gmCommunications.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const team = teams.find(({ id }) => id === 'bristol-breakers');
const player = team.roster.find(({ id }) => id === 'bristol-2');
const report = { season: 1, playerId: player.id, playerName: player.name, fee: 22000, status: 'no-show', provider: 'Offence camp', changes: [] };
const history = { ...createEmptyCareerHistory(), campResults: [report] };
const monday = { season: 2, clubGamesPlayed: 0, day: 0 };
const wednesday = { ...monday, day: 2 };
const story = openCampMediaCase(history, team, 2, 'Elsie Ward');

test('only the paid no-show creates this one story; the staff tip waits until Wednesday, even if sim skips days', () => {
  assert.equal(openCampMediaCase({ ...history, campResults: [{ ...report, fee: 0 }] }, team, 2, 'Elsie Ward').mediaCase, undefined);
  assert.equal(openCampMediaCase(history, team, 3, 'Elsie Ward'), history);
  assert.equal(openCampMediaCase(story, team, 2, 'Other Coach'), story);
  assert.equal(visibleMediaCase(story, monday), undefined);
  const tip = gmMessages(story, team, wednesday).find((message) => message.mediaLink);
  assert.equal(tip.sender, 'Elsie Ward');
  assert.match(tip.body, /photo alone doesn’t tell us/);
  assert.deepEqual(gmMessages(story, team, { ...monday, clubGamesPlayed: 1 }).find((m) => m.mediaLink), tip);
  assert.equal(gmMessages(readGMMessage(story, tip.id), team, wednesday).filter((m) => m.mediaLink).length, 1);
});

test('verification unlocks correction, and the private, public and no-comment outcomes differ without rewriting attendance', () => {
  assert.equal(verifyMediaCase(story, monday), story);
  assert.equal(resolveMediaCase(story, team, wednesday, 'correction'), story);
  const verified = verifyMediaCase(story, wednesday);
  assert.equal(verified.mediaCase.verified, true);
  assert.equal(verified.gmCommunications, undefined);
  for (const [choice, delta] of [['private', 2], ['correction', -1], ['none', 0]]) {
    const saved = JSON.parse(JSON.stringify(verified));
    const outcome = resolveMediaCase(saved, team, wednesday, choice);
    assert.deepEqual(outcome.mediaCase.decision, { reply: choice, trust: delta });
    assert.equal(outcome.gmCommunications?.trust?.[player.id] ?? 0, delta);
    assert.deepEqual(outcome.campResults[0], report);
    assert.equal(resolveMediaCase(outcome, team, wednesday, 'private'), outcome);
  }
});

test('a departed player cannot receive a private interaction or named correction', () => {
  const verified = verifyMediaCase(story, wednesday);
  const departed = { ...team, roster: team.roster.filter(({ id }) => id !== player.id) };
  assert.equal(resolveMediaCase(verified, departed, wednesday, 'private'), verified);
  assert.equal(resolveMediaCase(verified, departed, wednesday, 'correction'), verified);
  assert.equal(resolveMediaCase(verified, departed, wednesday, 'none').mediaCase.decision.reply, 'none');
});

test('protected players never get a new camp scandal or a private media-case response, even after aging up',()=>{
 for(const age of [17,18,undefined]){
  const protectedTeam={...team,roster:team.roster.map(p=>p.id===player.id?{...p,age}:p)};
  assert.equal(openCampMediaCase(history,protectedTeam,2,'Elsie Ward'),history);
  const saved=verifyMediaCase(story,wednesday);
  assert.equal(resolveMediaCase(saved,protectedTeam,wednesday,'private'),saved);
  assert.equal(resolveMediaCase(saved,protectedTeam,wednesday,'correction'),saved);
  assert.equal(gmMessages(saved,protectedTeam,wednesday).some(m=>m.mediaLink),false);
  assert.equal(resolveMediaCase(saved,protectedTeam,wednesday,'none').mediaCase.decision.reply,'none');
 }
});
