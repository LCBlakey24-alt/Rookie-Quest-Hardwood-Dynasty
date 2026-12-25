import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const server=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>server.close());
const load=p=>server.ssrLoadModule('/src/game/'+p+'.ts');
const {setPlays,defaultTactics, chooseFeaturedPlay,validPlayFrequency}=await load('tactics');
const {playNotes,applicableSetPlay,usesPlayPair,playbookCall}=await load('playbook');
const {courtPlan}=await load('courtActions');
const {choosePlan}=await load('courtReads');
const {createSeededRng}=await load('rng');
const {playerSkills,resolvedRole}=await load('playerSkills');
const {playPossessionPeriod}=await load('possessionEngine');
const {teams}=await server.ssrLoadModule('/src/data/teams.ts');
const {createDefaultRotation}=await load('rotation');
const club=teams.find(t=>t.id==='bristol-breakers'),opponent=teams.find(t=>t.id==='glasgow-giants');
const five=club.roster.slice(0,5).map(p=>({id:p.id,position:p.position,role:resolvedRole(p),iq:78,skills:playerSkills(p)}));
const cast={lead:five[0],big:five[4],wing:five[1],corner:five[2],link:five[3]};
test('every named call has a genuine court plan, alternative reads and original source attribution',()=>{
 assert.equal(setPlays.length,21);
 for(const name of setPlays){const note=playNotes[name];assert.equal(playbookCall(name),name);
  assert.ok(note.description&&note.fit&&note.when&&note.risk&&note.source.url.startsWith('https://'));
  assert.ok(courtPlan(note.plan).options.length>=2,name);
 }
 assert.equal(usesPlayPair('Isolation'),false);
 assert.equal(applicableSetPlay('Zone Flash','Man-to-Man'),undefined);
 assert.equal(applicableSetPlay('Zone Overload','Press'),undefined);
 assert.equal(applicableSetPlay('Press Break','Zone'),undefined);
 assert.equal(applicableSetPlay('Press Break','Press'),'Press Break');
});
test('new featured calls actually increase frequency of their drawn plan, not force every possession',()=>{
 for(const name of setPlays.slice(3)){
  const id=playNotes[name].plan,defence=name.startsWith('Zone')?'Zone':name==='Press Break'?'Press':'Man-to-Man';
  const count=call=>{const rng=createSeededRng(893);let n=0;for(let i=0;i<1400;i++)if(choosePlan(cast,'set',defaultTactics,defence,call,rng)===id)n++;return n;};
  const base=count(undefined),called=count(name);
  assert.ok(called>base+10,`${name}: ${called} vs ${base}`);
  assert.ok(called<1400,name);
 }
 for(const name of ['Zone Flash','Zone Overload','Press Break']){
   const rng=createSeededRng(9),bad=name==='Press Break'?'Zone':'Man-to-Man';
   for(let i=0;i<100;i++)assert.notEqual(choosePlan(cast,'set',defaultTactics,bad,name,rng),playNotes[name].plan);
 }
});
test('pick-and-pop is recorded in actual five-player possessions and shifts draws on equal seeds',()=>{
 const squad=t=>({...t,roster:t.roster.slice(0,5)});
 const h=squad(club),a=squad(opponent);
 function count(call){
  let n=0;
  for(let seed=1;seed<=12;seed++){
    playPossessionPeriod({team:h,rotation:createDefaultRotation(h),tactics:{...defaultTactics,setPlay:call}},
      {team:a,rotation:createDefaultRotation(a),tactics:{...defaultTactics,offensiveFocus:'Balanced'}},
      createSeededRng(seed),false,8,true,{possessionsPerSide:32,observe(_text,_score,action){if(action?.side==='home'&&action.play?.id==='pickAndPop')n++;}});
  }
  return n;
 }
 assert.ok(count('Pick-and-Pop')>count(undefined));
});

test('frequency clamps invalid inputs and preserves automatic RNG sequence',()=>{
 const noRng=()=>{throw Error('unnecessary RNG')};
 assert.equal(chooseFeaturedPlay('Hammer',undefined,noRng),'Hammer');
 assert.equal(chooseFeaturedPlay('Hammer',0,noRng),undefined);
 assert.equal(chooseFeaturedPlay('Hammer',100,noRng),'Hammer');
 assert.equal(chooseFeaturedPlay(undefined,40,noRng),undefined);
 assert.equal(validPlayFrequency(-20),0);
 assert.equal(validPlayFrequency(120),100);
 assert.equal(validPlayFrequency(NaN),undefined);
 assert.equal(chooseFeaturedPlay('Hammer',40,()=>.39),'Hammer');
 assert.equal(chooseFeaturedPlay('Hammer',40,()=>.40),undefined);
});
test('frequency changes real recorded match trips, not just the slider value',()=>{
 const squad=t=>({...t,roster:t.roster.slice(0,5)});
 const h=squad(club),a=squad(opponent);
 function run(f,call='Hammer'){
   let shown=0,called=0,rest=0;
   for(let seed=1;seed<=10;seed++){
     const out=playPossessionPeriod({team:h,rotation:createDefaultRotation(h),tactics:{...defaultTactics,setPlay:call,setPlayFrequency:f}},
      {team:a,rotation:createDefaultRotation(a),tactics:defaultTactics},createSeededRng(seed),false,8,true,
      {possessionsPerSide:40,observe(_text,_score,action){if(action?.side==='home'&&action.play?.id==='hammer')shown++;}},undefined,false,true);
     called+=out.playbook.home.Hammer?.possessions??0;
     rest+=out.playbook.home['No set play']?.possessions??0;
   }
   return {shown,called,rest};
 }
 const zero=run(0),mixed=run(40),full=run(100);
 assert.equal(zero.called,0);assert.equal(zero.shown,0);assert.equal(zero.rest,400);
 assert.ok(mixed.called>125&&mixed.called<195,JSON.stringify(mixed));
 assert.equal(full.called,400);
 assert.ok(full.shown>mixed.shown&&mixed.shown>0,JSON.stringify({zero,mixed,full}));
});
test('advanced sets have real distinct starts, screens and passing decisions',()=>{
 for(const name of ['Spain Pick-and-Roll','Double Drag','Stagger Screens','High-Low Post','Hammer']){
   const plan=courtPlan(playNotes[name].plan);
   assert.equal(new Set(Object.values(plan.starts).map(String)).size,5,name);
   assert.ok(plan.moves.length>=4&&plan.options.length>=4,name);
   assert.ok(plan.options.some(o=>o.passes?.length),name);
   assert.ok(plan.options.some(o=>o.zones.rim),name);
 }
});