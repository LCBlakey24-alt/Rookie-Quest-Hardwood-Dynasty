import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { seriesHistory, clubPlayerTotals, nextTarget } = await vite.ssrLoadModule('/src/game/clubStory.ts');
const { takeQuestion, pressNotes, pressBrief, mediaProfile } = await vite.ssrLoadModule('/src/game/postgamePress.ts');
const { gmMessages } = await vite.ssrLoadModule('/src/game/gmCommunications.ts');
const { pressQuote } = await vite.ssrLoadModule('/src/game/broadcast.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const [team, rival, other] = teams;
const season = 2;
const history = createEmptyCareerHistory();
const game = { homeTeamId: team.id, awayTeamId: rival.id, winnerTeamId: team.id, homeScore:80, awayScore:78 };
const loss = { homeTeamId: rival.id, awayTeamId: team.id, winnerTeamId: rival.id, homeScore:72, awayScore:71 };
const book = seriesHistory(history, season, team, teams, [game], []);
const player = { teamId: team.id, points:14, assists:10, rebounds:4, minutes:22, playerId:'p', playerName:'Player' };
const archive = { seasonNumber:1, managedClubId: team.id, regularSeasonResults:[loss], playoffResults:[] };

test('meeting history spans only seasons in charge, with venue and stage from the original game', () => {
  const previous = { ...history, resultArchive:[archive] };
  const current = seriesHistory(previous, season, team, teams, [game], []);
  assert.equal(current.series[0].title, 'Nail-biter rivalry');
  assert.deepEqual(current.meetings.map(g => [g.venue,g.scored]), [['Away',71],['Home',80]]);
  assert.match(pressBrief(game, team, rival, current).question, /71–72/);
  const post = seriesHistory(previous, season, team, teams, [], [{ ...game, fixtureId:'nabl-post-0-78-1' }, { ...game, neutralVenue:true }]);
  assert.equal(post.against(rival).title, 'Postseason rivalry');
  assert.equal(post.against(rival).knockouts, 2);
  assert.equal(post.meetings[1].stage, 'Play-in');
  assert.equal(post.meetings[2].venue, 'Neutral');
  assert.equal(seriesHistory(previous, season, rival, teams, [], []).meetings.length, 0);
  assert.equal(seriesHistory(previous, 1, team, teams, [], []).meetings.length, 0);
});

test('stock rivals, custom replacements and milestones use club identity and actual results', () => {
  assert.equal(book.against(rival).title, 'Traditional rivals');
  const replacement = { ...team, name:'New club' };
  const custom = seriesHistory(history, season, replacement, [replacement, rival], [game], []);
  assert.equal(custom.against(rival).title, 'Head to head');
  const run = seriesHistory(history, season, team, teams, [...Array(9).fill(game), loss, { ...game, homeScore:100 }], []);
  assert.deepEqual([run.wins, run.streak, run.best, run.biggest.scored], [10,1,9,100]);
  assert.deepEqual(run.landmarks.map(l => l.label), ['First win','10 wins']);
});

test('player milestones include only recorded appearances with this club', () => {
  const old = { ...archive, managedClubPlayers: { league:[{ ...player, games:3 }], playoffs:[{ ...player, teamId:other.id, games:4 }] } };
  const games = [{ ...game, homeBoxScore:[{ ...player, minutes:0 }] }, { ...game, topPerformers:[player] },
    { ...loss, awayBoxScore:[{ ...player, minutes:0, appeared:true }] }, { ...game, homeBoxScore:[{ ...player,teamId:other.id }] }];
  assert.deepEqual(clubPlayerTotals('p', team.id, [archive,old], games), { games:4, points:28, assists:20, rebounds:8 });
  assert.deepEqual([0,10,28,100,888,1499,1500].map(nextTarget), [10,25,50,250,1000,1500,2000]);
});

function interview(profile, trust = 0, age = 25) {
  const id = Array.from({length:100}, (_,i) => 'p' + i).find(id => mediaProfile(id).label === profile);
  assert.ok(id);
  const subject = { ...team, roster:[{ id, name:player.playerName, age }] };
  const result = { ...game, homeBoxScore:[{ ...player, playerId:id }], awayBoxScore:[{ ...player, teamId:rival.id, points:50 }] };
  const input = { ...history, gmCommunications:{trust:{ [id]:trust }, read:['earlier']} };
  const answer = takeQuestion(input,season,subject,rival,result,book,'focus');
  assert.equal(input.gmCommunications.trust[id], trust);
  return { ...answer, id, subject, result };
}
test('an on-record answer survives reload, reaches the phone and changes trust only once', () => {
  const { history: saved, id, subject, game: answered, result } = interview('Private');
  const reloaded = JSON.parse(JSON.stringify(saved));
  const [note] = pressNotes(reloaded);
  assert.equal(reloaded.gmCommunications.trust[id], -2);
  assert.deepEqual(reloaded.gmCommunications.read, ['earlier']);
  assert.equal(pressQuote(answered, team.id), note.quote);
  assert.match(note.quote, /10 assists/);
  const clock = { season, day:2, clubGamesPlayed:1 };
  const [message] = gmMessages(reloaded,subject,clock).filter(m => m.id === note.id);
  assert.equal(message.playerId,id);
  assert.equal(message.body, note.reaction.message);
  assert.equal(message.interviewTrust, -2);
  assert.ok(!gmMessages(reloaded,rival,clock).some(m => m.id === note.id));
  assert.equal(takeQuestion(reloaded,season,subject,rival,result,book,'team'), undefined);
  assert.equal(takeQuestion(history,season,subject,rival,answered,book,'focus'), undefined);
  assert.equal(takeQuestion(history,season,subject,rival,{ ...result, awayTeamId:other.id },book,'focus'), undefined);
  assert.equal(takeQuestion(history,season,subject,rival,result,book,'own'), undefined);
});

test('public backing can gain trust and a departing player gets no private reaction', () => {
  const { history: saved, result } = interview('Big stage');
  assert.equal(pressNotes(saved)[0].reaction.change, 2);
  assert.equal(pressNotes(interview('Big stage', 29).history)[0].reaction.change, 1);
  assert.equal(pressNotes(interview('Private', -30).history)[0].reaction.change, 0);
  for (const g of [result,game]) {
    const next = takeQuestion(history,season,team,rival,g,book,'focus');
    assert.equal(pressNotes(next.history)[0].reaction, undefined);
    assert.match(pressQuote(next.game, team.id), /./);
  }
});

test('malformed or older histories are safe and only 24 recent interviews are kept', () => {
  const note = pressNotes(interview('Private').history)[0];
  const previous = { ...history, gmCommunications:{ press:{ version:1, notes:[null, {}, { ...note, reaction:{} },
    ...Array.from({ length:31 }, (_,i) => ({ ...note, id:'old'+i }))] } } };
  const next = takeQuestion(previous,season,team,rival,game,book,'team');
  assert.equal(pressNotes(next.history).length, 24);
  assert.equal(pressNotes(next.history).at(-1).id, 'old22');
  assert.deepEqual(pressNotes({}), []);
});

test('the press desk asks about the actual double-double and result, including an 18-point loss', () => {
  const report = { ...game, homeScore:80, awayScore:98, winnerTeamId:rival.id };
  const question = stats => pressBrief({ ...report, homeBoxScore:[{ ...player, ...stats }] }, team, rival, book).question;
  assert.match(question({ points:12, assists:3, rebounds:14 }), /12 points and 14 rebounds.*today’s 18-point loss/);
  assert.match(question({ points:0, assists:1, rebounds:0 }), /with 1 assist\./);
  assert.match(question({ rebounds:10 }), /a triple-double/);
});

// The public press answer is allowed, but the private reaction requires verified adulthood.
test('public press statements never generate a private youth or age-unverified reaction',()=>{
 for(const age of [17,null,NaN]){
  const result=interview('Big stage',0,age);
  const note=pressNotes(result.history)[0];
  assert.ok(note.quote);assert.equal(note.reaction,undefined);
  assert.equal(result.history.gmCommunications.trust[result.id],0);
  assert.equal(gmMessages(result.history,result.subject,{season,day:2,clubGamesPlayed:1}).some(m=>m.id===note.id),false);
 }
});
