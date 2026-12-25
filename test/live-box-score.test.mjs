import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});after(()=>vite.close());
const load=n=>vite.ssrLoadModule('/src/'+n+'.ts');
const {teams}=await load('data/teams');const {startMatch}=await load('game/simulateGame');const {startLiveCoaching,tickLiveCoaching,liveTime,mergeLivePeriods}=await load('game/liveCoaching');const {courtFrames}=await load('game/courtTape');const {revealedBoxScore}=await load('game/liveBoxScore');const {createSeededRng}=await load('game/rng');const {shotFilm}=await load('game/shotFilm');const {shotSpots}=await load('game/shotCoordinates');
test('actual live minute reveals stats one event at a time and completed lines reconcile to engine totals',()=>{
 const match=startMatch(teams[0],teams[1],{tipOffOnly:true,collectSpots:true});let live=startLiveCoaching(match,'home');const rng=createSeededRng(117);let seen=0;
 const clubs={home:match.home.team,away:match.away.team};
 for(let i=0;i<8;i++){
  live=tickLiveCoaching(match,live,rng);const frames=courtFrames(live.court,live.feed);const total=liveTime(live);assert.ok(frames.length>seen);
  for(let j=seen;j<frames.length;j++){
   const frame=frames[j],score={home:frame.homeScore,away:frame.awayScore};const box=revealedBoxScore(clubs,frames,live.court,frame.index+1,total.total-1,total.total,score);assert.ok(box);
   assert.equal(box.home.reduce((n,p)=>n+p.points,0),score.home);assert.equal(box.away.reduce((n,p)=>n+p.points,0),score.away);
   const prior=frames[j-1],before={home:prior?.homeScore??0,away:prior?.awayScore??0};const partial=revealedBoxScore(clubs,frames,live.court,frame.index,total.total-1,total.total,before);assert.ok(partial);
   assert.equal(partial[frame.action.side].reduce((n,p)=>n+p.points,0)+(frame.action.points??0),score[frame.action.side]);
  }
  seen=frames.length;
  const box=revealedBoxScore(clubs,frames,live.court,live.feed.length,total.total,total.total,total);assert.ok(box);
  const engine=mergeLivePeriods(match,live.periods);
  for(const side of ['home','away'])for(const row of engine[side+'BoxScore']){const b=box[side].find(p=>p.id===row.playerId);assert.equal(b.minutes,row.minutes);assert.equal(b.points,row.points);assert.equal(b.assists,row.assists);assert.equal(b.rebounds,row.rebounds);assert.equal(b.turnovers,row.shooting.turnovers);}
  for(const side of ['home','away'])for(const s of shotFilm(frames,side)){if(s.spot)assert.deepEqual(s.release,shotSpots[s.spot]);}
  assert.equal(revealedBoxScore(clubs,frames,undefined,live.feed.length,total.total,total.total,total),undefined);
 }
 const old=shotFilm([{action:{kind:'make',side:'home',playerId:'x',spot:'rimCentre'}}],'home');assert.equal(old[0].release,undefined);
});
