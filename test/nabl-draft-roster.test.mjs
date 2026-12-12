import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const v=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>v.close());
const mod=(f)=>v.ssrLoadModule('/src/'+f+'.ts');
const { collegeTeams }=await mod('data/collegeTeams');
const { nablTeams }=await mod('data/nabl');
const { availableRookieRights,finishDraftYear,rosterWithRookies,claimRookie,placeRivalRookies,unsignedPlayerForSeason }=await mod('game/nablDraftRoster');
const { applyRivalRosters }=await mod('game/rivalMarket');
const { createEmptyCareerHistory }=await mod('types/careerSave');
const college=collegeTeams(1,42),user=nablTeams[0];
const grade=college.flatMap(school=>school.roster.map(player=>({player,school:school.name,classYear:player.classYear,
  declaredEarly:player.classYear<4,appearances:12,points:100,rebounds:50,assists:20}))).slice(0,65);
const order=Array.from({length:60},(_,i)=>({number:i+1,round:i<30?1:2,teamId:nablTeams[i%30].id}));
const selections=order.map((p,i)=>({...p,playerId:grade[i].player.id}));
const draft={season:1,prospects:grade,order,selections};
test('rollover places draft choices under unique professional identities and archives the order',()=>{
  const history={...createEmptyCareerHistory(),competitionRulesId:'nabl-pro-v1',nablDraft:draft};
  const joined=rosterWithRookies(user,availableRookieRights(history,1),2);
  assert.equal(joined.roster.length,14);
  assert.equal(joined.roster.at(-2).id,selections[0].playerId);
  assert.equal(joined.roster.at(-2).contract.yearsRemaining,2);
  const closed=finishDraftYear(history,1);
  assert.equal(closed.nablDraft,undefined);
  assert.equal(closed.nablDraftArchive[0].selections.length,60);
  assert.ok(closed.freeAgentMarket.every(x=>!selections.some(s=>s.playerId===x.player.id)));
  const rolled=placeRivalRookies(closed,nablTeams,joined,2);
  assert.equal(rolled.rivalSignings.length,58);
  assert.equal(rolled.nablRookieRights.length,0);
  const clubs=applyRivalRosters(nablTeams.map(t=>t.id===user.id?joined:t),rolled,2,user.id);
  const ids=clubs.flatMap(t=>t.roster.map(p=>p.id));
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(clubs.every(t=>t.roster.length<=14));
  assert.ok(ids.includes(selections[30].playerId));
});
test('full roster holds unsigned rights and a signed early entrant leaves the next college class',()=>{
  const joined={...user,roster:[...user.roster,...nablTeams[1].roster.slice(0,2)]};
  const rights=availableRookieRights({...createEmptyCareerHistory(),nablDraft:draft},1).filter(r=>r.teamId===user.id);
  const history={...createEmptyCareerHistory(),nablRookieRights:rights};
  assert.equal(roomClaim(joined),null);
  const released={...joined,roster:joined.roster.slice(0,-1)};
  assert.equal(roomClaim(released).team.roster.at(-1).id,rights[0].player.id);
  const old=college[0].roster.find(p=>p.classYear<4);
  assert.ok(collegeTeams(2,42).some(team=>team.roster.some(player=>player.id===old.id)));
  assert.ok(!collegeTeams(2,42,[{playerId:old.id,season:1}]).some(team=>team.roster.some(p=>p.id===old.id)));
  function roomClaim(team){return claimRookie(history,team,rights[0].player.id,2);}
});

test('new draft class gets first use of open spots and older unsigned players age on all signing paths',()=>{
  const club=nablTeams[1];
  const [one,two]=availableRookieRights({...createEmptyCareerHistory(),nablDraft:draft},1)
    .filter(right=>right.teamId===club.id);
  const earlier={...one,season:1}, current={...two,season:4};
  const history={...createEmptyCareerHistory(),nablRookieRights:[earlier,current]};
  const almostFull={...club,roster:[...club.roster,nablTeams[2].roster[0]]};
  assert.equal(rosterWithRookies(almostFull,[earlier,current],5).roster.at(-1).id,current.player.id);
  const allocated=placeRivalRookies(history,[user,almostFull],user,5);
  assert.equal(allocated.rivalSignings[0].player.id,current.player.id);
  assert.deepEqual(allocated.nablRookieRights,[earlier]);
  const veteran=unsignedPlayerForSeason(earlier,5);
  assert.equal(veteran.age,earlier.player.age+3);
  assert.deepEqual(claimRookie(history,club,earlier.player.id,5).team.roster.at(-1),veteran);
  assert.deepEqual(rosterWithRookies(club,[earlier],5).roster.at(-1),veteran);
  assert.deepEqual(placeRivalRookies({...history,nablRookieRights:[earlier]},[user,club],user,5).rivalSignings[0].player,veteran);
  assert.ok(!unsignedPlayerForSeason(earlier,60));
  assert.equal(claimRookie(history,club,earlier.player.id,60),null);
  assert.equal(placeRivalRookies(history,[user,club],user,60).nablRookieRights.length,0);
  assert.equal(availableRookieRights(history,59).length,0);
});

if (process.env.HARDWOOD_ROOKIE_FIXTURE) test('write unsigned rookie browser fixture', async () => {
  const { writeFileSync } = await import('node:fs');
  const { makeLocalSeasonSave, encodeLocalSeasonSave } = await mod('game/localSave');
  const { defaultTactics } = await mod('game/tactics');
  const { defaultRoutine } = await mod('game/managerRoutine');
  const league = {...createEmptyCareerHistory(),competitionRulesId:'nabl-pro-v1',nablDraft:draft};
  const right = availableRookieRights(league,1).find(item=>item.teamId===user.id);
  const history={...createEmptyCareerHistory(),competitionRulesId:'nabl-pro-v1',nablRookieRights:[right]};
  const save=makeLocalSeasonSave([],defaultTactics,[],user.id,'Balanced',null,user,[],[],42,0,
    {currentSeason:5,careerPhase:'Regular Season',careerHistory:history},defaultRoutine);
  writeFileSync(process.env.HARDWOOD_ROOKIE_FIXTURE,encodeLocalSeasonSave(save));
});
