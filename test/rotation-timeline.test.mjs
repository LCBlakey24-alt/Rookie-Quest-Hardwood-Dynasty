import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const server=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>server.close());
const load=p=>server.ssrLoadModule('/src/game/'+p+'.ts');
const {teams}=await server.ssrLoadModule('/src/data/teams.ts');
const {nablTeams}=await server.ssrLoadModule('/src/data/nabl.ts');
const {BSBL_RULES,NABL_RULES}=await load('competitionRules');
const {createDefaultRotation,regulationRotationMinutes,getTotalRotationMinutes}=await load('rotation');
const {balanceManualMinutes,advisedRotation,createTimeline,validTimeline,swapTimeline,rotationFromTimeline,timelineCounts,plannedFive}=await load('rotationTimeline');
const {selectFixtureRotation}=await load('matchdayList');
const {workloadRotation}=await load('fixtureWorkload');
const clubs=[teams.find(t=>t.id==='bristol-breakers'),nablTeams.find(t=>t.roster.length>=10)];
assert.ok(clubs.every(Boolean),'British and North American test fixtures exist');
for(const club of clubs){
 test(club.id+' exact league minutes, advice, valid chart and substitutions',()=>{
  const length=regulationRotationMinutes(club),ids=club.roster.map(p=>p.id),rotation=createDefaultRotation(club);
  assert.equal(getTotalRotationMinutes(rotation),5*length);
  const selected=club.roster.find(p=>!p.injury),manual=balanceManualMinutes(club,rotation,selected.id,12);
  assert.equal(manual.find(r=>r.playerId===selected.id).minutes,12);assert.equal(getTotalRotationMinutes(manual),5*length);
  for(const k of [45,92])assert.equal(getTotalRotationMinutes(advisedRotation(club,manual,k)),5*length);
  const fixture=selectFixtureRotation(club,manual,club.id.startsWith('nabl-')?NABL_RULES.id:BSBL_RULES.id);
  const safe=workloadRotation(club,fixture,{},length),timeline=createTimeline(safe,length);
  assert.ok(timeline);assert.ok(validTimeline(timeline,ids,length));assert.deepEqual(rotationFromTimeline(safe,timeline).map(x=>x.minutes),safe.map(x=>x.minutes));
  const first=timeline.minutes[0],out=first[0],incoming=fixture.find(x=>!first.includes(x.playerId)&&!club.roster.find(p=>p.id===x.playerId).injury)?.playerId;
  assert.ok(incoming);assert.equal(swapTimeline(timeline,out,first[1],0,1,ids),undefined);
  const changed=swapTimeline(timeline,out,incoming,0,1,ids);
  assert.ok(validTimeline(changed,ids,length));assert.equal(timelineCounts(changed).get(incoming),(timelineCounts(timeline).get(incoming)??0)+1);
  assert.equal(plannedFive(changed,ids,length,0)[0],incoming);assert.equal(plannedFive(changed,ids,length,length),undefined);
  assert.equal(plannedFive(changed,ids.filter(id=>id!==incoming),length,0),undefined);
 });
}

test('timeline changes the actual live five and falls back when eligibility changes',async()=>{
 const {startMatch}=await load('simulateGame'),{startLiveCoaching,selectLiveFive,tickLiveCoaching,liveMinutesPlayed,setLiveFive}=await load('liveCoaching');
 const {defaultTactics}=await load('tactics'),{createSeededRng}=await load('rng');
 const club=clubs[0],opponent=teams.find(t=>t.id==='glasgow-giants');
 const length=regulationRotationMinutes(club),fixture=selectFixtureRotation(club,createDefaultRotation(club),BSBL_RULES.id);
 const timeline=createTimeline(workloadRotation(club,fixture,{},length),length);
 const first=timeline.minutes[0],incoming=fixture.find(p=>!first.includes(p.playerId)&&!club.roster.find(x=>x.id===p.playerId).injury).playerId;
 const swapped=swapTimeline(timeline,first[0],incoming,0,1,fixture.map(p=>p.playerId));
 const planned=rotationFromTimeline(createDefaultRotation(club),swapped);
 const match=startMatch(club,opponent,{homeTactics:{...defaultTactics,rotationTimeline:swapped},homeRotation:planned,tipOffOnly:true,engineVersion:8,homeWorkload:{},awayWorkload:{}});
 let live=startLiveCoaching(match,'home');
 assert.deepEqual(selectLiveFive(match,live,'home'),swapped.minutes[0]);
 const manual=setLiveFive(match,live,first);assert.deepEqual(selectLiveFive(match,manual,'home'),first);
 live=tickLiveCoaching(match,live,createSeededRng(71));
 assert.equal(liveMinutesPlayed(live,'home').get(incoming),1);
 assert.deepEqual(selectLiveFive(match,live,'home'),swapped.minutes[1]);
});
test('lineup drawing uses real league court ratios and three point geometry',async()=>{const {lineupGeometry}=await load('lineupGeometry');const f=lineupGeometry('bristol-breakers'),n=lineupGeometry('nabl-test');assert.equal(f.width,28);assert.equal(f.height,15);assert.equal(f.arc,6.75);assert.ok(Math.abs(n.width-28.6512)<.0001);assert.equal(n.arc,23.75*.3048);assert.equal(n.corner,3*.3048);});
