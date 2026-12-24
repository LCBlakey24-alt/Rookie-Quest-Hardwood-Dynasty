import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=name=>vite.ssrLoadModule('/src/'+name+'.ts');
const {competitions,allStockClubs,showOpeningNames,openingWorldClubSnapshot}=await load('data/competitions');
const {freeAgents}=await load('data/freeAgents');
const {openingClubBudget}=await load('game/clubBudgets');
const {getTeamAnnualWages,lockRosterContracts}=await load('game/contracts');
const {nameLists}=await load('game/peopleNames');
const {resumePortraitCohort}=await load('game/portraitCohorts');
const {isOpeningDepthId}=await load('game/openingDepth');
const {createDefaultRotation}=await load('game/rotation');
const {createSeededRng}=await load('game/rng');
const {simulateGame}=await load('game/simulateGame');
const {createEmptyCareerHistory}=await load('types/careerSave');
const {rollRivalClubsForward,rivalWageBudget}=await load('game/rivalRollover');
const {applyRivalRosters}=await load('game/rivalMarket');
const {transferWorld}=await load('game/transferWorld');
const capture=()=>Object.fromEntries(allStockClubs.map(c=>[c.id,structuredClone(c.roster)]));
test('new opening recipe adds two funded contracts to every British and North American club only; no original ratings or identity changed',()=>{
 showOpeningNames(2,1);const earlier=capture();
 const payroll=Object.fromEntries(allStockClubs.map(c=>[c.id,getTeamAnnualWages(c)]));
 const limits=Object.fromEntries(['BSBL','NABL'].flatMap(l=>competitions[l].teams.map(c=>[c.id,openingClubBudget(c,competitions[l].id).limit])));
 const previousRoster=lockRosterContracts(competitions.BSBL.teams[0]);const previousJSON=JSON.stringify(previousRoster);
 const lists=nameLists(1).lists;
 showOpeningNames(2,2);
 const ids=new Set(),names=new Set(),generated=new Set(Object.values(lists).flat());
 for(const c of allStockClubs){
  const league=Object.keys(competitions).find(l=>competitions[l].teams.includes(c));
  const newCount=league==='BSBL'?12:league==='NABL'?14:earlier[c.id].length;
  assert.equal(c.roster.length,newCount,c.id);
  assert.deepEqual(c.roster.slice(0,earlier[c.id].length),earlier[c.id]);
  if(limits[c.id]){
   assert.ok(getTeamAnnualWages(c)<=limits[c.id],c.id);
   assert.ok(getTeamAnnualWages(c)>payroll[c.id],c.id);
   assert.equal(c.roster.filter(p=>isOpeningDepthId(p.id)).length,2);
   assert.ok(c.roster.filter(p=>isOpeningDepthId(p.id)).every(p=>p.role!=='Starter'&&p.contract.annualWage>0&&p.potential>=p.overall&&!generated.has(p.name)));
   for(const position of ['PG','SG','SF','PF','C'])assert.ok(c.roster.filter(p=>p.position===position).length>=2,c.id+' '+position);
  }
  for(const p of c.roster){assert.ok(!ids.has(p.id));assert.ok(!names.has(p.name),p.name);ids.add(p.id);names.add(p.name);}
 }
 assert.ok(freeAgents.every(p=>!ids.has(p.id)&&!names.has(p.name)));
 assert.equal(JSON.stringify(previousRoster),previousJSON);
 const expanded=capture();
 showOpeningNames(2,1);assert.deepEqual(capture(),earlier);
 showOpeningNames(2);assert.equal(competitions.BSBL.teams[0].roster.length,10);
 showOpeningNames(undefined);assert.equal(competitions.NABL.teams[0].roster.length,12);
 showOpeningNames(2,2);assert.deepEqual(capture(),expanded);
 const oldWorld=openingWorldClubSnapshot('balanced-v1',['BSBL','NABL']);
 assert.equal(oldWorld.find(x=>x.league==='BSBL').club.roster.length,10);
 assert.equal(oldWorld.find(x=>x.league==='NABL').club.roster.length,12);
 const cohort={version:1,seed:1,firstSeason:1,worldBankFrom:1,namesFrom:1,openingNames:2,talentBalance:2};
 const loaded=resumePortraitCohort({careerHistory:{portraitCohort:cohort},currentSeason:1,careerPhase:'Regular Season',rngSeed:1});
 assert.equal(loaded.careerHistory.portraitCohort.talentBalance,2);
 showOpeningNames(2);
});
test('expanded teams can play a legal opening game and rollover AI rosters remain unique, funded, and within existing roster limits',()=>{
 showOpeningNames(2,2);
 for(const league of ['BSBL','NABL']){
  const clubs=competitions[league].teams,rules=competitions[league].id;
  const managed=lockRosterContracts(clubs[0]),rival=clubs[1];
  const rot=createDefaultRotation(managed);
  assert.equal(rot.length,managed.roster.length);
  assert.equal(rot.filter(e=>e.isStarter).length,5);
  const game=simulateGame(managed,rival,{rng:createSeededRng(5),rules});
  assert.ok(game.homeScore>0&&game.awayScore>0);
  const history={...createEmptyCareerHistory(),competitionRulesId:rules,clubBudgetVersion:1,talentSeed:12,
     portraitCohort:{version:1,seed:12,firstSeason:1,openingNames:2,talentBalance:2}};
  const rolled=rollRivalClubsForward(history,clubs,managed,2);
  const next=applyRivalRosters(clubs,rolled,2,managed.id);
  const ids=new Set();
  for(const c of next){
   if(c.id!==managed.id)assert.ok(getTeamAnnualWages(c)<=rivalWageBudget(clubs.find(base=>base.id===c.id),history),c.id);
   assert.ok(c.roster.length>=8&&c.roster.length<=14,c.id);
   for(const p of c.roster){assert.ok(!ids.has(p.id),p.id);ids.add(p.id);}
  }
  const world=transferWorld(managed,rolled,2,clubs);
  assert.ok(world.find(e=>e.club.id===managed.id).club.roster.length===managed.roster.length);
 }
 showOpeningNames(2);
});

test('fourteen-player opening NABL squads reserve unsigned draft rights rather than exceed roster limits',async()=>{
 const {claimRookie,rosterWithRookies,placeRivalRookies}=await load('game/nablDraftRoster');
 showOpeningNames(2,2);
 const clubs=competitions.NABL.teams,[managed,rival]=clubs;
 const drafted=(club,index)=>({teamId:club.id,season:1,number:index+1,player:{...club.roster.at(-1),id:'draft-depth-test-'+index,name:'Draft test '+index}});
 const rights=[drafted(managed,0),drafted(rival,1)];
 const history={...createEmptyCareerHistory(),competitionRulesId:competitions.NABL.id,clubBudgetVersion:1,nablRookieRights:rights};
 assert.equal(claimRookie(history,managed,rights[0].player.id,2),null);
 assert.equal(rosterWithRookies(managed,rights,2),managed);
 const placed=placeRivalRookies(history,clubs,managed,2);
 assert.deepEqual(placed.nablRookieRights,rights);assert.equal(placed.rivalSignings.length,0);
 const slot={...managed,roster:managed.roster.slice(0,-1)};
 assert.equal(claimRookie(history,slot,rights[0].player.id,2).team.roster.length,14);
 showOpeningNames(2);
});
