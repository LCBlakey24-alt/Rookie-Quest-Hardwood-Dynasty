import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { margins, gameStar, onRecord, pressQuote, intervalRead } = await vite.ssrLoadModule('/src/game/broadcast.ts');
const star = { points: 14, rebounds: 9, assists: 4, teamId: 'a' };
const other = { points: 23, rebounds: 1, assists: 1, teamId: 'a' };
const game = { homeTeamId: 'h', awayTeamId: 'a', winnerTeamId: 'a', awayBoxScore: [other,star],
  homeBoxScore: [{...other, points: 36, teamId:'h'}] };

test('report honours a winning all-rounder without sorting or rewriting the box', () => {
  assert.equal(gameStar(game),star);
  assert.equal(game.awayBoxScore[0],other);
  assert.equal(gameStar({...game, awayBoxScore:undefined}),undefined);
  assert.equal(gameStar({...game, awayBoxScore:[...game.homeBoxScore]}),undefined);
});

test('margin snapshots use revealed scores, retain ties and include overtime', () => {
  const points = [{label:'H1',homeScore:42,awayScore:35},{label:'H2',homeScore:30,awayScore:37}];
  assert.deepEqual(margins(points,{label:'OT1',home:72,away:74}),[
    { label:'H1',lead:7 },{ label:'H2',lead:0 },{ label:'OT1',lead:-2 },
  ]);
  assert.match(intervalRead(42,35,false),/Down 7/);
  assert.match(intervalRead(42,35,true),/Up 7/);
});

test('only the participating GM can give an appropriate quote once, including after reload', () => {
  assert.equal(onRecord(game,'z','work'),game);
  assert.equal(onRecord(game,'h','team'),game);
  const saved = JSON.parse(JSON.stringify(onRecord(game,'h','own')));
  assert.match(pressQuote(saved,'h'),/responsibility/);
  assert.equal(pressQuote(saved,'a'),undefined);
  assert.equal(onRecord(saved,'h','work'),saved);
  assert.equal(onRecord(saved,'a','work'),saved);
  assert.equal(pressQuote({...game,pressReply:{teamId:'h',line:'invalid'}},'h'),undefined);
});

test('starting lineups cannot reuse an opposing club’s authored media-day photos as fallback faces', async () => {
  const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
  const { competitions } = await load('data/competitions');
  const { rosterBankAppearance } = await load('data/worldPortraitBank');
  const { portraitPlate } = await load('game/clubVisuals');
  const { studioPlatePath, studioRecipe } = await load('game/careerPortraits');
  for (const { teams } of Object.values(competitions)) {
    const players = teams.flatMap(team => team.roster);
    const authored = new Set(players.map(p => portraitPlate(p)).filter(Boolean));
    if (!authored.size) continue;
    for (const player of players) {
      if (portraitPlate(player)) continue;
      const base = studioRecipe(rosterBankAppearance(player.id)).plate;
      assert.equal(authored.has(studioPlatePath(base, false)), false, player.id);
    }
  }
});
