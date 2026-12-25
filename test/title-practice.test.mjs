import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {titlePractice}=await vite.ssrLoadModule('/src/game/titlePractice.ts');
const {createDefaultRotation}=await vite.ssrLoadModule('/src/game/rotation.ts');
const {teams}=await vite.ssrLoadModule('/src/data/teams.ts');
const {transition}=await vite.ssrLoadModule('/src/game/courtMotion.ts');
test('practice uses actual starters and separate healthy bench with no score or save mutation',()=>{
 const club=structuredClone(teams.find(t=>t.id==='bristol-breakers'));
 const rotation=createDefaultRotation(club);
 const unavailable=rotation.find(p=>!p.isStarter).playerId;
 club.roster.find(p=>p.id===unavailable).injury={type:'Knock',severity:'Minor',gamesRemaining:2};
 const before=JSON.stringify({club,rotation}), practice=titlePractice(club,rotation);
 assert.ok(practice.frames.length);
 assert.equal(practice.home.length,practice.away.length);
 assert.ok(practice.home.every(id=>rotation.some(p=>p.playerId===id&&p.isStarter)));
 assert.ok(practice.away.every(id=>id!==unavailable&&rotation.some(p=>p.playerId===id&&!p.isStarter)));
 assert.equal(new Set([...practice.home,...practice.away]).size,practice.home.length+practice.away.length);
 for(const [i,frame] of practice.frames.entries()){
  assert.equal(frame.homeScore,0);assert.equal(frame.awayScore,0);
  assert.ok(frame[frame.action.side].includes(frame.action.playerId));
  const v=transition(practice.frames,i,i-1,practice,2);
  assert.ok(v.scene.tokens.length);
 }
 assert.equal(JSON.stringify({club,rotation}),before);
 assert.deepEqual(titlePractice(club,rotation),practice);
});
test('too few healthy substitutes retains static rather than inventing players',()=>{
 const club=structuredClone(teams.find(t=>t.id==='bristol-breakers')),rotation=createDefaultRotation(club);
 for(const player of club.roster)if(rotation.some(r=>r.playerId===player.id&&!r.isStarter))player.injury={type:'Knock',severity:'Minor',gamesRemaining:2};
 assert.equal(titlePractice(club,rotation).frames.length,0);
});
