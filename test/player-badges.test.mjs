import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const server=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>server.close());
const mod=name=>server.ssrLoadModule('/src/game/'+name+'.ts');
const { abilityBadges,badgeStatus,earnedBadges,settleAbilityEvidence,badgeShotEdge,mergeAbilityCounts }=await mod('playerBadges');
const { playPossessionPeriod }=await mod('possessionEngine');
const { createSeededRng }=await mod('rng');
const { startMatch,finishMatch,combineBoxScores }=await mod('simulateGame');
const { startLiveCoaching,tickLiveCoaching,mergeLivePeriods }=await mod('liveCoaching');
const { playerSkills }=await mod('playerSkills');
const { teams }=await server.ssrLoadModule('/src/data/teams.ts');
const [home,away]=teams;
const keys=Object.keys(abilityBadges);
const allCounts=Object.fromEntries(keys.map(k=>[k,abilityBadges[k].target]));
const fullTraining={gains:{corner:1,handle:1,contactDunk:1,protect:1},progress:{}};
const line=(player,counts)=>({playerId:player.id,playerName:player.name,teamId:home.id,teamName:home.name,minutes:20,points:0,rebounds:0,assists:0,abilityEvidence:counts});
const noBadges=new Set();

test('both training and actual evidence are required; no legacy retroactive badge',()=>{
  const player=home.roster[0];
  assert.equal(earnedBadges(player).size,0);
  const starting={...home,roster:home.roster.map(p=>p.id===player.id?{...p,teamTraining:fullTraining}:p)};
  assert.equal(earnedBadges(starting.roster[0]).size,0);
  const updated=settleAbilityEvidence(starting,[line(player,allCounts)],1,'fixture-A');
  assert.equal(earnedBadges(updated.roster[0]).size,4);
  assert.deepEqual(playerSkills(updated.roster[0]),playerSkills(starting.roster[0]));
  assert.equal(settleAbilityEvidence(updated,[line(player,allCounts)],1,'fixture-A'),updated);
  const copied=JSON.parse(JSON.stringify(updated));
  assert.equal(earnedBadges(copied.roster[0]).size,4);
  assert.equal(settleAbilityEvidence(copied,[line(player,allCounts)],1,'fixture-A'),copied);
  const noTraining=settleAbilityEvidence(home,[line(player,allCounts)],1,'fixture-A');
  assert.equal(earnedBadges(noTraining.roster[0]).size,0);
  const trainingLater={...noTraining.roster[0],teamTraining:fullTraining};
  assert.equal(earnedBadges(trainingLater).size,4);
  assert.equal(settleAbilityEvidence(home,[line(player,{spotUp:-3,posterizer:NaN})],1,'bad'),home);
  assert.equal(settleAbilityEvidence(home,[{...line(player,allCounts),teamId:away.id}],1,'wrong'),home);
  assert.equal(badgeStatus(updated.roster[0],'posterizer').evidence,abilityBadges.posterizer.target);
});
test('contextual boosts are bounded and never affect unrelated shots or stack',()=>{
  const all=new Set(keys);
  const edge=(zone,receivedPass,finish,attack=all,defence=noBadges)=>badgeShotEdge(attack,defence,{zone,receivedPass,finish});
  assert.equal(edge('above',true),.015);
  assert.equal(edge('mid',false),.015);
  assert.equal(edge('mid',true),0);
  assert.equal(edge('rim',false,'drivingDunk'),0);
  assert.equal(edge('rim',false,'contactDunk'),.015);
  assert.equal(edge('rim',false,'contactDunk',all,all),0);
  assert.equal(edge('paint',true,undefined,noBadges,all),-.015);
  assert.equal(edge('above',false,undefined,noBadges,all),0);
  assert.equal(edge('rim',true,'standingLayup',noBadges,noBadges),0);
});
const side=team=>({team,rotation:team.roster.slice(0,5).map(p=>({playerId:p.id,minutes:1,isStarter:true})),tactics:{pace:'Balanced',offensiveFocus:'Balanced',defensiveStyle:'Man-to-Man',reboundingFocus:'Balanced',usageFocus:'Balanced'}});
const play=(v,h=home,a=away,seed=102)=>{
  const tape=[];
  const result=playPossessionPeriod(side(h),side(a),createSeededRng(seed),false,v,true,{possessionsPerSide:80,neutralVenue:true,observe:(_line,_score,action)=>tape.push(action)},undefined,true,false,true,true,true);
  return {result,tape};
};
function strip(p){return {...p,homeBoxScore:p.homeBoxScore.map(({abilityEvidence,...r})=>r),awayBoxScore:p.awayBoxScore.map(({abilityEvidence,...r})=>r)}}
test('version 8 evidence equals real court events; no new RNG calls; v7 unchanged',()=>{
  const old=play(7),next=play(8);
  assert.deepEqual(next.tape,old.tape);
  assert.deepEqual(strip(next.result),old.result);
  const actual=new Map();
  for(const a of next.tape){
    const list=actual.get(a.playerId)??{};
    const put=k=>list[k]=(list[k]??0)+1;
    if(a.kind==='block')put('rimProtector');
    if(a.kind==='make'){
      if(a.points===3&&a.assistId)put('spotUp');
      if(a.handlerId===a.playerId&&(a.points===3||a.zone==='mid'))put('shotCreator');
      if(a.finish==='contactDunk')put('posterizer');
    }
    actual.set(a.playerId,list);
  }
  for(const p of [...next.result.homeBoxScore,...next.result.awayBoxScore])assert.deepEqual(p.abilityEvidence??{},actual.get(p.playerId)??{});
  const decorated={...home,roster:home.roster.map(p=>({...p,teamTraining:fullTraining,badgeProgress:{version:1,evidence:allCounts,season:1,settled:[]}}))};
  assert.deepEqual(play(7,decorated).result,play(7,{...home,roster:home.roster.map(p=>({...p,teamTraining:fullTraining}))}).result);
  const unbadged={...decorated,roster:decorated.roster.map(({badgeProgress,...p})=>p)};
  let delta=0;
  for(let seed=1;seed<15;seed++) if(JSON.stringify(play(8,decorated,away,seed).result)!==JSON.stringify(play(8,unbadged,away,seed).result))delta++;
  assert.ok(delta>0,'earned contextual boost changes actual outcomes');
});
test('quick and live period aggregation carries counts; old in-progress saves stay v7',()=>{
  const match=startMatch(home,away,{tipOffOnly:true,engineVersion:8,competitionRulesId:'BSBL',rng:createSeededRng(4)});
  const old={...JSON.parse(JSON.stringify(match)),engineVersion:7};
  const finish=m=>finishMatch(m,createSeededRng(18));
  const ended=finish(match),oldEnded=finish(old);
  assert.ok([...ended.homeBoxScore,...ended.awayBoxScore].some(r=>r.abilityEvidence));
  assert.ok(![...oldEnded.homeBoxScore,...oldEnded.awayBoxScore].some(r=>r.abilityEvidence));
  let live=startLiveCoaching(match,'home'),rng=createSeededRng(10);
  for(let i=0;i<15;i++)live=tickLiveCoaching(match,live,rng);
  const merged=mergeLivePeriods(match,live.periods);
  assert.ok([...merged.homeBoxScore,...merged.awayBoxScore].some(r=>r.abilityEvidence));
  const p=home.roster[0],first=line(p,{shotCreator:2}),next=line(p,{shotCreator:3,rimProtector:1});
  assert.deepEqual(combineBoxScores([first],[next],[],[{playerId:p.id}])[0].abilityEvidence,{shotCreator:5,rimProtector:1});
  assert.equal(mergeAbilityCounts(undefined,undefined),undefined);
});

test('career save export/import retains the earned badge ledger without rewriting player ratings',async()=>{
  const {makeLocalSeasonSave,encodeLocalSeasonSave,decodeLocalSeasonSave}=await mod('localSave');
  const {defaultTactics}=await mod('tactics');
  const {createEmptyCareerHistory}=await server.ssrLoadModule('/src/types/careerSave.ts');
  const p=home.roster[0],trained={...home,roster:home.roster.map(player=>player.id===p.id?{...player,teamTraining:fullTraining}:player)};
  const team=settleAbilityEvidence(trained,[line(p,allCounts)],1,'real-fixture');
  const save=makeLocalSeasonSave([],defaultTactics,[],team.id,'Balanced',null,team,[],[],44,0,{currentSeason:1,careerPhase:'Regular Season',careerHistory:createEmptyCareerHistory()});
  const restored=decodeLocalSeasonSave(encodeLocalSeasonSave(save));
  assert.deepEqual(restored.selectedTeamState.roster[0].badgeProgress,team.roster[0].badgeProgress);
  assert.equal(earnedBadges(restored.selectedTeamState.roster[0]).size,4);
  assert.deepEqual(playerSkills(restored.selectedTeamState.roster[0]),playerSkills(team.roster[0]));
});

test('actual completed spot shooting training unlocks a player who already met the match target',async()=>{
  const {runTeamTraining}=await mod('teamTrainingEffects');
  const athlete={...home.roster[0],age:20,overall:72,potential:96,fatigue:0,injury:undefined};
  let team=settleAbilityEvidence({...home,roster:[athlete,...home.roster.slice(1)]},[line(athlete,{spotUp:12})],1,'match');
  assert.equal(badgeStatus(team.roster[0],'spotUp').earned,false);
  const department={hires:['staff-farah-ali','staff-callum-shaw','staff-asha-singh']};
  for(let i=0;i<35&&!badgeStatus(team.roster[0],'spotUp').earned;i++){
    team=runTeamTraining({team,session:'spotShooting',department,coachId:'staff-farah-ali'}).team;
    team=runTeamTraining({team,session:'rest'}).team;
    team=runTeamTraining({team,session:'rest'}).team;
  }
  assert.equal(badgeStatus(team.roster[0],'spotUp').earned,true);
  const next=settleAbilityEvidence(team,[line(athlete,{spotUp:1})],2,'match');
  assert.equal(badgeStatus(next.roster[0],'spotUp').earned,true);
  assert.deepEqual(next.roster[0].badgeProgress.settled,['match']);
  assert.equal(next.roster[0].badgeProgress.season,2);
});
