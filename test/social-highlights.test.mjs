import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile:false, appType:'custom', optimizeDeps:{noDiscovery:true, include:[]},server:{middlewareMode:true,watch:null,ws:false} });
after(()=>vite.close());
const load = name => vite.ssrLoadModule('/src/game/'+name+'.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { BSBL_RULES } = await load('competitionRules');
const { startMatch } = await load('simulateGame');
const { createSeededRng } = await load('rng');
const { startLiveCoaching, liveTime, tickLiveCoaching, finishLiveCoaching } = await load('liveCoaching');
const { recordedCourt, compactRecording } = await load('replayArchive');
const { socialHighlights } = await load('socialHighlights');
const { savedCourtGame } = await vite.ssrLoadModule('/src/components/savedCourtGame.ts');
const [home,away] = teams;
const rng = createSeededRng(12);
const match = startMatch(home,away,{tipOffOnly:true,competitionRulesId:BSBL_RULES.id});
let live=startLiveCoaching(match,'home');
while(!liveTime(live).finished) live=tickLiveCoaching(match,live,rng);
const game = {...finishLiveCoaching(match,live),fixtureId:'soc-1'};
const before = JSON.stringify(game);

test('only real recorded events produce one club or fan clip per managed fixture',()=>{
 const court=recordedCourt(game);
 assert.ok(court);
 for (const source of ['club','fan']) {
  const [clip] = socialHighlights([game],home.id,source,1);
  assert.ok(clip);
  assert.equal(clip.source,source);
  const frame=court.frames.find(f=>f.index===clip.frameIndex);
  assert.ok(frame);
  assert.ok(['make','block','steal'].includes(frame.action.kind));
  assert.equal(clip.homeScore,frame.homeScore);
  assert.equal(clip.awayScore,frame.awayScore);
  const rows=frame.action.side==='home'?game.homeBoxScore:game.awayBoxScore;
  assert.equal(clip.playerName,rows.find(row=>row.playerId===frame.action.playerId).playerName);
  if(source==='club') assert.equal(frame.action.side,'home');
  const replay=savedCourtGame(clip.result,teams);
  assert.ok(replay.frames.some(f=>f.index===clip.frameIndex));
 }
 assert.equal(JSON.stringify(game),before,'no read-side mutation of saved results');
});

test('packed playback preserves clip identity and filters unavailable or mismatched recordings',()=>{
 const compact=compactRecording(game,1);
 assert.ok(compact.recording);
 const raw=socialHighlights([game],home.id,'fan',1)[0];
 const packed=socialHighlights([compact],home.id,'fan',1)[0];
 assert.equal(packed.id,raw.id);
 assert.equal(packed.playerName,raw.playerName);
 assert.equal(packed.frameIndex,raw.frameIndex);
 assert.deepEqual(socialHighlights([compact],home.id,'fan',2),[]);
 assert.deepEqual(socialHighlights([{...game,liveReplay:undefined}],home.id,'club',1),[]);
 assert.deepEqual(socialHighlights([{...compact,homeScore:game.homeScore+1}],home.id,'fan',1),[]);
 assert.deepEqual(socialHighlights([game],'unrelated','fan',1),[]);
 assert.equal(socialHighlights([game,game],home.id,'fan',1).length,1);
 assert.equal(socialHighlights(Array.from({length:6},(_,i)=>({...game,fixtureId:'soc-'+i})),home.id,'fan',1).length,3);
});
