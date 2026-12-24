import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const game=name=>vite.ssrLoadModule('/src/game/'+name+'.ts');
const {careerDifficulties,careerDifficulty,careerCpuTactics,defaultCareerDifficulty}=await game('careerDifficulty');
const {defaultTactics,tacticOptions,setPlays}=await game('tactics');
const {simulateGame,startMatch,finishMatch}=await game('simulateGame');
const {createSeededRng}=await game('rng');
const {makeLocalSeasonSave,encodeLocalSeasonSave,decodeLocalSeasonSave}=await game('localSave');
const {createEmptyCareerHistory}=await vite.ssrLoadModule('/src/types/careerSave.ts');
const {competitions}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {teams}=competitions.BSBL;

test('all levels distinct, deterministic, legal, and legacy defaults remain identical',()=>{
  assert.equal(careerDifficulty(undefined),defaultCareerDifficulty);
  assert.equal(careerDifficulty('wrong'),'Sixth Man');
  const plans=new Map(careerDifficulties.map(level=>[level,new Set()]));
  const clubs=Object.values(competitions).flatMap(c=>c.teams);
  for(let i=0;i<clubs.length;i+=3){
    const team=clubs[i],opponent=clubs[(i+5)%clubs.length],before=JSON.stringify([team,opponent]);
    assert.deepEqual(careerCpuTactics(undefined,team,opponent),defaultTactics);
    for(const level of careerDifficulties){
      const tactics=careerCpuTactics(level,team,opponent);plans.get(level).add(JSON.stringify(tactics));
      assert.deepEqual(tactics,careerCpuTactics(level,JSON.parse(JSON.stringify(team)),JSON.parse(JSON.stringify(opponent))));
      for(const key of Object.keys(tacticOptions))assert.ok(tacticOptions[key].includes(tactics[key]),level+' '+key);
      if(tactics.setPlay)assert.ok(setPlays.includes(tactics.setPlay));
    }
    assert.equal(JSON.stringify([team,opponent]),before,'AI must not alter ratings or roster');
  }
  assert.deepEqual([...plans.values()].map(s=>s.size).slice(0,2),[1,1]);
  assert.ok(plans.get('All-Star').size>1&&plans.get('MVP').size>1&&plans.get('Hall of Fame').size>1);
  assert.ok(plans.get('Hall of Fame').size>plans.get('MVP').size);
});
test('actual tactics change real seeded matches; identical legacy results and old paused fixtures survive',()=>{
 const [home,away]=teams;
 const hidden={...away,roster:away.roster.map(p=>({...p,overall:99,skills:{...p.skills,finish:99,handle:99,protect:99},fatigue:99}))};
 for(const level of careerDifficulties)assert.deepEqual(careerCpuTactics(level,home,away),careerCpuTactics(level,home,hidden),'never read hidden rival skills');
 const play=(level,seed)=>simulateGame(home,away,{homeTactics:careerCpuTactics(level,home,away),awayTactics:defaultTactics,rng:createSeededRng(seed)});
 for(let seed=1;seed<=8;seed++){
   const legacy=simulateGame(home,away,{rng:createSeededRng(seed)});
   assert.deepEqual(play(undefined,seed),legacy);
   assert.deepEqual(play('Sixth Man',seed),legacy);
 }
 for(const level of ['Rookie','All-Star','MVP','Hall of Fame']){
   let diff=0;for(let seed=1;seed<=8;seed++)if(JSON.stringify(play(level,seed))!==JSON.stringify(play(undefined,seed)))diff++;
   assert.ok(diff>0,`${level} should affect actual play`);
 }
 const old=startMatch(home,away,{tipOffOnly:true,rng:createSeededRng(44)});
 const serialized=JSON.parse(JSON.stringify(old));
 const freshPlan=careerCpuTactics('Hall of Fame',away,home);
 assert.ok(freshPlan);
 assert.deepEqual(finishMatch(old,createSeededRng(19)),finishMatch(serialized,createSeededRng(19)));
});
test('each career difficulty survives a real save export/import, legacy remains default',()=>{
 for(const difficulty of [...careerDifficulties,undefined]){
   const history={...createEmptyCareerHistory(),...(difficulty?{difficulty}:{})};
   const save=makeLocalSeasonSave([],defaultTactics,[],teams[0].id,'Balanced',null,teams[0],[],[],123,0,{currentSeason:1,careerPhase:'Regular Season',careerHistory:history});
   const restored=decodeLocalSeasonSave(encodeLocalSeasonSave(save));
   assert.ok(restored);assert.equal(careerDifficulty(restored.careerHistory.difficulty),difficulty??defaultCareerDifficulty);
 }
});
test('benchmark many seeded matches without forcing results or changing the roster',()=>{
 const evidence={};
 for(const level of careerDifficulties){
   let wins=0,games=0,margin=0;
   for(let i=0;i<12;i++){
     const home=teams[i],away=teams[(i+6)%teams.length];
     const plan=careerCpuTactics(level,home,away);
     for(let seed=1;seed<=16;seed++){
       const result=simulateGame(home,away,{homeTactics:plan,awayTactics:defaultTactics,neutralVenue:true,rng:createSeededRng(seed)});
       games++;wins+=Number(result.winnerTeamId===home.id);margin+=result.homeScore-result.awayScore;
     }
   }
   evidence[level]={games,wins,winRate:wins/games,margin:margin/games};
   assert.ok(wins>0&&wins<games,level+' never guarantees a result');
 }
 console.log('Tactical difficulty representative benchmark',JSON.stringify(evidence));
});
