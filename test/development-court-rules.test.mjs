import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {developmentClubs}=await vite.ssrLoadModule('/src/data/developmentLeague.ts');
const {newDevelopmentSeason,newDevelopmentRulesSeason,simulateDevelopmentStage,developmentOverview}=await vite.ssrLoadModule('/src/game/developmentCompetition.ts');
const {simulateGame,startMatch}=await vite.ssrLoadModule('/src/game/simulateGame.ts');
const {tickLiveCoaching,liveTime}=await vite.ssrLoadModule('/src/game/liveCoaching.ts');
const {createSeededRng}=await vite.ssrLoadModule('/src/game/rng.ts');
const {playPossessionPeriod}=await vite.ssrLoadModule('/src/game/possessionEngine.ts');
const {competitions}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {defaultTactics}=await vite.ssrLoadModule('/src/game/tactics.ts');
const [home,away]=developmentClubs(20261225,1);
const rules={competitionRulesId:'nabl-pro-v1',developmentalRules:1};
const ft=(rows)=>rows.reduce((a,p)=>a+p.shooting.ft[0],0);
const ftPoints=rows=>rows.reduce((a,p)=>a+(p.shooting.freeThrowPoints??p.shooting.ft[0]),0);
const reconcile=rows=>rows.every(p=>p.points===p.shooting.zones.rim[0]*2+p.shooting.zones.paint[0]*2+p.shooting.zones.mid[0]*2+
 p.shooting.zones.corner[0]*3+p.shooting.zones.above[0]*3+(p.shooting.freeThrowPoints??p.shooting.ft[0]));
test('actual reserve weighted points distinct from makes; final two and OT individual attempts, no changes to other teams',()=>{
 const seed=10,rng=createSeededRng(seed);
 const match=startMatch(home,away,{...rules,rng});
 let clock=match.quickClock;
 assert.ok(clock?.developmentalRules===1);
 let weighted=ftPoints(match.firstHalf.homeBoxScore)+ftPoints(match.firstHalf.awayBoxScore)>ft(match.firstHalf.homeBoxScore)+ft(match.firstHalf.awayBoxScore);
 while(!liveTime(clock).finished){
  const before=liveTime(clock),old=clock.periods.at(-1);
  clock=tickLiveCoaching(match,clock,rng,true);
  const next=clock.periods.at(-1),same=clock.periods.length===before.index+1;
  const beforeMakes=same?ft(old.homeBoxScore)+ft(old.awayBoxScore):0;
  const beforePoints=same?ftPoints(old.homeBoxScore)+ftPoints(old.awayBoxScore):0;
  const makes=ft(next.homeBoxScore)+ft(next.awayBoxScore)-beforeMakes;
  const points=ftPoints(next.homeBoxScore)+ftPoints(next.awayBoxScore)-beforePoints;
  const index=clock.periods.length-1;
  if(index===3&&next.minutes>=11||index>=4)assert.equal(points,makes,'standard free throws in last two and untimed OT');
  else if(points>makes)weighted=true;
 }
 assert.ok(weighted);
 const result=simulateGame(home,away,{...rules,rng:createSeededRng(seed)});
 assert.equal(result.homeScore,liveTime(clock).home);assert.equal(result.awayScore,liveTime(clock).away);
 assert.ok(reconcile(result.homeBoxScore)&&reconcile(result.awayBoxScore));
 assert.throws(()=>simulateGame(competitions.NABL.teams[0],competitions.NABL.teams[1],{...rules,rng:createSeededRng(seed)}));
 const old=simulateGame(home,away,{competitionRulesId:'nabl-pro-v1',rng:createSeededRng(seed)});
 assert.ok([...old.homeBoxScore,...old.awayBoxScore].every(p=>p.shooting.freeThrowPoints===undefined));
 assert.equal(old.developmentalRules,undefined);
});
test('real target overtime from tied regulation; final possession/free-throw stops at target without extra scorer',t=>{
 let overtime;
 for(let i=1;i<=250;i++){
  const game=simulateGame(home,away,{...rules,rng:createSeededRng(i)});
  if(game.targetOvertime){overtime={game,i};break;}
 }
 assert.ok(overtime,'find tied regulation among real seeded fixtures');
 const {game,i}=overtime,regHome=game.quarterScores.reduce((n,p)=>n+p.homeScore,0),regAway=game.quarterScores.reduce((n,p)=>n+p.awayScore,0);
 assert.equal(regHome,regAway);assert.equal(game.targetOvertime.score,regHome+7);
 assert.equal(game.overtimePeriods.length,1);
 assert.ok(Math.max(game.homeScore,game.awayScore)>=regHome+7&&Math.max(game.homeScore,game.awayScore)<=regHome+9);
 assert.ok(Math.min(game.homeScore,game.awayScore)<regHome+7);
 assert.deepEqual(simulateGame(home,away,{...rules,rng:createSeededRng(i)}),game);
 const build=team=>({team,tactics:defaultTactics,rotation:team.roster.slice(0,5).map(p=>({playerId:p.id,minutes:1,isStarter:true}))});
 let observed=false;
 for(let s=1;s<=500;s++){
  const actions=[];
  const part=playPossessionPeriod(build(home),build(away),createSeededRng(s),false,8,false,{
   possessionsPerSide:20,gameScore:{home:106,away:106},targetScore:107,fouls:{home:4,away:4},observe:(text,score,action)=>actions.push({text,score,action})});
  assert.ok(Math.max(part.homeScore,part.awayScore)>=1);
  assert.ok(Math.min(part.homeScore,part.awayScore)===0);
  const last=actions.at(-1);
  assert.ok(last?.score?.points>0);
  if(last.action.kind==='freeThrows'){
   assert.ok(last.action.points===1&&last.action.attempts<=3);
   const previous=actions.at(-2);
   if(previous?.action.kind==='foul'&&/two free throws|[23] free throws/.test(previous.text)&&last.action.attempts===1){
    observed=true;break;
   }
  }
 }
 assert.ok(observed,'actual two/three-shot foul stops immediately after made winning first free throw');
 t.diagnostic('True target OT seed '+i+' / final '+game.homeScore+'-'+game.awayScore+' / target '+game.targetOvertime.score);
});
test('new opt-in reserve schedule uses authenticated rules only in verified stages, no legacy mutation',()=>{
 let current=newDevelopmentRulesSeason(20261225,1);
 current=simulateDevelopmentStage(current);
 assert.equal(current.games.length,217);
 assert.ok(current.games.every(g=>g.courtRules==='developmental-2026-v1'));
 assert.ok(current.games.some(g=>[...g.homeBox,...g.awayBox].some(p=>p.shooting.freeThrowPoints!==undefined)));
 const old=newDevelopmentSeason(20261225,1);
 assert.throws(()=>developmentOverview({...current,courtRecipe:undefined}));
 const resumed=JSON.parse(JSON.stringify(current));
 const showcase=simulateDevelopmentStage(resumed);
 assert.ok(showcase.games.slice(current.games.length).every(g=>g.courtRules==='nabl-approximation'));
 assert.equal(old.courtRecipe,undefined);
});
