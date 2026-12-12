import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { consultationPosts, currentFanConsultation, saveFanConsultation, matchFanFeed, recentFanMoves, recordFanMove } = await vite.ssrLoadModule('/src/game/fanFeed.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const history = createEmptyCareerHistory();

test('consultation uses the exact submitted options, saves only after submit and does not touch the club budget', () => {
  const start = { ...history, developmentFund: { season: 1, balance: 30000 } };
  const cheap = { ticket: 12, parking: 'shuttle', event: 'family' };
  const expensive = { ticket: 26, parking: 'reservations', event: 'retro' };
  assert.equal(currentFanConsultation(start, 1), undefined);
  assert.equal(saveFanConsultation(start, { ...cheap, ticket: -1 }, 1), start);
  const saved = saveFanConsultation(start, cheap, 1);
  assert.equal(saveFanConsultation(saved, cheap, 1), saved);
  assert.deepEqual(saved.developmentFund, start.developmentFund);
  const restored = JSON.parse(JSON.stringify(saved));
  assert.equal(currentFanConsultation(restored, 2), undefined);
  const first = consultationPosts(currentFanConsultation(restored, 1));
  const second = consultationPosts(currentFanConsultation(saveFanConsultation(saved, expensive, 1), 1));
  assert.deepEqual(first.map((post) => post.author), second.map((post) => post.author));
  ['£12', 'shuttle', 'family night'].forEach((phrase, i) => assert.ok(first[i].body.includes(phrase)));
  ['£26', 'reserve a space', 'throwback'].forEach((phrase, i) => assert.ok(second[i].body.includes(phrase)));
});

test('confirmed roster moves generate reactions, including releases; unsuccessful offers do not', () => {
  const p = { id: 'guard-1', name: 'Example Guard', position: 'PG' };
  const before = { roster: [] };
  const signed = { roster: [p] };
  assert.equal(recordFanMove(history, before, before, p.id, 1), history);
  assert.equal(recordFanMove(history, signed, { roster: [{ ...p, position: 'SG' }] }, p.id, 1), history);
  const join = recordFanMove(history, before, signed, p.id, 1);
  const leave = recordFanMove(join, signed, before, p.id, 1);
  assert.deepEqual(recentFanMoves(leave, 1).map(({ kind, name }) => [kind, name]), [['released', p.name], ['signed', p.name]]);
  assert.equal(recentFanMoves(leave, 2).length, 0);
});

test('supporters use actual club results, margin and leading scorer, and ignore other games', () => {
  const close = { homeTeamId: 'a', awayTeamId: 'b', homeScore: 82, awayScore: 79, winnerTeamId: 'a', matchupLabel: 'A vs B',
    homeBoxScore: [{ playerName: 'First', points: 7 }, { playerName: 'Second', points: 17 }] };
  const other = { ...close, homeTeamId: 'c', awayTeamId: 'd' };
  const loss = { ...close, homeScore: 75, awayScore: 92, winnerTeamId: 'b' };
  const [a, b] = matchFanFeed([close, other, loss], 'a');
  assert.equal(a.result, 'Loss');
  assert.equal(a.score, '75–92');
  assert.match(a.post.body, /defeat/);
  assert.equal(b.result, 'Win');
  assert.match(b.statsPost.body, /Second.*17 points/);
  assert.equal(matchFanFeed([other], 'a').length, 0);
});
