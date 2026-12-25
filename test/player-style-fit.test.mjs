import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=name=>vite.ssrLoadModule('/src/game/'+name+'.ts');
const {offensiveRoles,playerSkills,resolvedRole,registeredOffensivePreference,preferredOffensiveRole,preferenceMismatchCost}=await load('playerSkills');
const {offensiveFit,offensiveFitReport,openingManagedPreferences,coachStyleResponse}=await load('playerRoleFit');
const {discussOffensiveStyle,playerPersonality,playerTrust,roomState,talkCooldown}=await load('dressingRoom');
const {lockRosterContracts}=await load('contracts');
const {createEmptyCareerHistory}=await vite.ssrLoadModule('/src/types/careerSave.ts');
const {decodeLocalSeasonSave,encodeLocalSeasonSave}=await load('localSave');
const {playPossessionPeriod}=await load('possessionEngine');
const {startMatch,finishMatch}=await load('simulateGame');
const {startLiveCoaching,tickLiveCoaching}=await load('liveCoaching');
const {resolveGameRotation}=await load('rotation');
const {defaultTactics}=await load('tactics');
const {createSeededRng}=await load('rng');
const {competitions}=await vite.ssrLoadModule('/src/data/competitions.ts');
const bristol=lockRosterContracts(competitions.BSBL.teams.find(t=>t.name==='Bristol Breakers'));
const opponent=competitions.BSBL.teams.find(t=>t.id!==bristol.id);
const clone=x=>JSON.parse(JSON.stringify(x));
const base=()=>createEmptyCareerHistory();

test('offensive preferences are independent of skills; all twelve core ratings contribute to estimated role fits',()=>{
  const player={...bristol.roster[0],skills:Object.fromEntries(Object.keys(playerSkills(bristol.roster[0])).map(k=>[k,60])),
    offensivePreference:{version:1,role:'Corner Spacer'}};
  const profile={...player,skills:{...player.skills,finish:95,paint:93,offensiveBoard:94,defensiveBoard:87,protect:91,corner:35,above:36}};
  const report=offensiveFitReport(profile);
  assert.equal(report.preferred,'Corner Spacer');assert.equal(report.best.role,'Roll Big');assert.ok(report.mismatch);
  for(const role of offensiveRoles)for(const key of Object.keys(player.skills)){
    assert.ok(offensiveFit({...player,skills:{...player.skills,[key]:70}},role)>offensiveFit(player,role),role+' / '+key);
  }
  assert.equal(resolvedRole(profile,undefined,true),'Corner Spacer');
  assert.equal(resolvedRole(profile,'Roll Big',true),'Roll Big');
  assert.ok(preferenceMismatchCost(profile,'Roll Big')>0);
  assert.equal(preferenceMismatchCost(profile,'Corner Spacer'),0);
  assert.equal(preferenceMismatchCost(profile,'Automatic'),0);
  assert.equal(registeredOffensivePreference({...player,offensivePreference:{version:3,role:'Roll Big'}}),undefined);
});

test('opening preference recipe is stable, diverse and never regenerates attributes or mutates the source roster',()=>{
  const clubs=Object.values(competitions).flatMap(c=>c.teams);
  let players=0,divergent=0,mismatched=0;
  for(const team of clubs){
    const seeded=openingManagedPreferences(team);
    assert.deepEqual(openingManagedPreferences(seeded),seeded);
    for(let i=0;i<team.roster.length;i++){
      const p=team.roster[i],q=seeded.roster[i];
      players++;
      if(q.offensivePreference.role!==resolvedRole(p))divergent++;
      if(offensiveFitReport(q).mismatch)mismatched++;
      assert.equal(p.offensivePreference,undefined);
      assert.deepEqual(playerSkills(p),playerSkills(q));
      assert.equal(p.archetype,q.archetype);
    }
  }
  assert.ok(clubs.length>=290);
  assert.ok(divergent/players>.2&&divergent/players<.5,`Divergent preferences ${divergent}/${players}`);
  assert.ok(mismatched/players>.10,`Strong fit mismatch ${mismatched}/${players}`);
});

test('GM role conversation can accept/refuse, changes real morale/trust but never ratings; serial/cooldown prevents repeated pressure',()=>{
  const team=openingManagedPreferences(bristol), history=base();
  let accepted,declined;
  for(const p of team.roster)for(const role of offensiveRoles.filter(x=>x!==preferredOffensiveRole(p)))for(const approach of ['film','challenge']){
    const r=discussOffensiveStyle(team,history,1,0,p.id,role,approach,0);
    assert.ok(r);
    if(r.response.accepted&&r.response.trust>0)accepted??={r,p,role,approach};
    if(!r.response.accepted&&r.response.trust<0)declined??={r,p,role,approach};
  }
  assert.ok(accepted&&declined);
  for(const {r,p,role,approach} of [accepted,declined]){
    const changed=r.team.roster.find(x=>x.id===p.id);
    assert.equal(preferredOffensiveRole(changed),r.response.accepted?role:preferredOffensiveRole(p));
    assert.equal(changed.archetype,p.archetype);
    assert.deepEqual(playerSkills(changed),playerSkills(p));
    assert.equal(playerTrust(r.history,p.id),r.response.trust);
    assert.equal(changed.morale,p.morale+r.response.morale);
    const room=roomState(r.history.gmCommunications,r.team,1);
    assert.equal(talkCooldown(room,p.id),3);
    assert.equal(room.events[0].subject,r.response.accepted?'Style accepted':'Style declined');
    assert.equal(discussOffensiveStyle(r.team,r.history,1,0,p.id,role,approach,0),null);
    assert.equal(discussOffensiveStyle(r.team,r.history,1,0,p.id,offensiveRoles.find(x=>x!==preferredOffensiveRole(changed)),approach,room.serial),null);
    const reloaded=decodeLocalSeasonSave(encodeLocalSeasonSave({version:12,selectedTeamId:r.team.id,
      currentSeason:1,selectedTeamState:r.team,careerHistory:r.history,tactics:{},results:[]}));
    assert.ok(reloaded);
    assert.deepEqual(reloaded.selectedTeamState.roster.find(x=>x.id===p.id).offensivePreference,changed.offensivePreference);
    assert.equal(roomState(reloaded.careerHistory.gmCommunications,reloaded.selectedTeamState,1).events[0].subject,room.events[0].subject);
  }
  // Different approaches are not always strictly better: even a direct
  // challenge that persuades someone loses trust; film can refuse.
  const challenger=team.roster.find(p=>playerPersonality(p).priority==='minutes'||playerPersonality(p).priority==='winning');
  const other=offensiveRoles.find(role=>role!==preferredOffensiveRole(challenger));
  let directSuccess=false,filmFailure=false;
  for(let i=0;i<30;i++){
    const direct=coachStyleResponse(challenger,other,'challenge',playerPersonality(challenger).priority,0,1,i,0);
    const film=coachStyleResponse(challenger,other,'film',playerPersonality(challenger).priority,0,1,i,0);
    if(direct.accepted){directSuccess=true;assert.ok(direct.trust<0)}
    if(!film.accepted)filmFailure=true;
  }
  assert.ok(directSuccess&&filmFailure);
});

function targetSide(role,configured,enable=true){
  const target=bristol.roster.find(p=>p.role==='Starter');
  const id=target.id;
  const roster=bristol.roster.map(p=>p.id===id?{...p,overall:90,skills:{...playerSkills(p),finish:92,paint:86,corner:50,above:50,handle:85,pass:83},
    offensivePreference:{version:1,role}}:p);
  const team={...bristol,roster};
  return {id,side:{team,rotation:resolveGameRotation(team),tactics:{...defaultTactics,offensiveFocus:'Balanced',usageFocus:'Star Player',
    ...(configured?{playerRoles:{[id]:configured}}:{})},...(enable?{rolePreferenceVersion:1}:{})}};
}
function tally(role,configured,enable=true){
  const {id,side}=targetSide(role,configured,enable);
  const rival={team:opponent,rotation:resolveGameRotation(opponent),tactics:{...defaultTactics,offensiveFocus:'Balanced'}};
  let shots=0,corner=0,rim=0,quality=0;
  for(let seed=1;seed<=40;seed++){
    const result=playPossessionPeriod(side,rival,createSeededRng(seed),false,8,true,{possessionsPerSide:30},undefined,true,true,true,true,true);
    const row=result.homeBoxScore.find(x=>x.playerId===id);
    if(!row)continue;
    corner+=row.shooting.zones.corner[1];rim+=row.shooting.zones.rim[1];
    for(const q of Object.values(row.shooting.quality??{})){shots+=q.coveredAttempts;quality+=q.expectedMakes;}
  }
  return {corner:corner/shots,rim:rim/shots,quality:quality/shots,shots};
}

test('agreed personal style affects actual shots; explicit instructions stay valid but disagreement has a small execution cost',()=>{
  const spread=tally('Corner Spacer'),roll=tally('Roll Big');
  assert.ok(spread.shots>100&&roll.shots>100);
  assert.ok(spread.corner>roll.corner,`Corner preference ${JSON.stringify(spread)} vs roll preference ${JSON.stringify(roll)}`);
  assert.ok(roll.rim>spread.rim);
  const disagreed=tally('Corner Spacer','Roll Big'),agreed=tally('Roll Big','Roll Big');
  assert.ok(agreed.quality>disagreed.quality,`Quality: ${JSON.stringify(agreed)} vs ${JSON.stringify(disagreed)}`);
  assert.deepEqual(tally('Corner Spacer',undefined,false),tally('Roll Big',undefined,false),'legacy engine ignores metadata');
});

test('managed-side role rules are frozen in fixture snapshots; opponent roles and an older pending match are not changed',()=>{
  const a=targetSide('Corner Spacer').side.team,b=targetSide('Roll Big').side.team;
  const old=startMatch(a,opponent,{tipOffOnly:true,competitionRulesId:competitions.BSBL.id});
  const modern=startMatch(b,opponent,{tipOffOnly:true,competitionRulesId:competitions.BSBL.id,homeRolePreferences:true});
  assert.equal(old.home.rolePreferenceVersion,undefined);
  assert.equal(modern.home.rolePreferenceVersion,1);
  assert.equal(modern.away.rolePreferenceVersion,undefined);
  const saved=clone(old), changedOpponent=openingManagedPreferences(opponent);
  saved.away.team=changedOpponent;
  const compare=clone(saved);
  compare.home.team=b; // changed personal metadata alone cannot affect legacy matches
  const rngA=createSeededRng(7),rngB=createSeededRng(7);
  let liveA=startLiveCoaching(saved,'home'),liveB=startLiveCoaching(compare,'home');
  for(let i=0;i<10;i++){liveA=tickLiveCoaching(saved,liveA,rngA);liveB=tickLiveCoaching(compare,liveB,rngB)}
  assert.deepEqual(liveA.periods,liveB.periods);
  assert.deepEqual(liveA.feed,liveB.feed);
  assert.equal(rngA(),rngB());
  const quickA=startMatch(a,opponent,{competitionRulesId:competitions.BSBL.id,homeRolePreferences:true,rng:createSeededRng(4)});
  assert.equal(quickA.home.rolePreferenceVersion,1);
  assert.ok(quickA.quickClock);
  assert.ok(finishMatch(quickA,createSeededRng(8)).homeBoxScore.length);
});
