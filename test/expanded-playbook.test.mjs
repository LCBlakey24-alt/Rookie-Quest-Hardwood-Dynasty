import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { createServer } from 'vite';
const server=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>server.close());
const load=p=>server.ssrLoadModule('/src/game/'+p+'.ts');
const {setPlays,defaultTactics, chooseFeaturedPlay,validPlayFrequency}=await load('tactics');
const {playNotes,applicableSetPlay,usesPlayPair,playbookCall}=await load('playbook');
const {courtPlan}=await load('courtActions');
const {choosePlan,chooseOption}=await load('courtReads');
const {createSeededRng}=await load('rng');
const {playerSkills,resolvedRole}=await load('playerSkills');
const {playPossessionPeriod}=await load('possessionEngine');
const {teams}=await server.ssrLoadModule('/src/data/teams.ts');
const {createDefaultRotation}=await load('rotation');
const club=teams.find(t=>t.id==='bristol-breakers'),opponent=teams.find(t=>t.id==='glasgow-giants');
const five=club.roster.slice(0,5).map(p=>({id:p.id,position:p.position,role:resolvedRole(p),iq:78,skills:playerSkills(p)}));
const cast={lead:five[0],big:five[4],wing:five[1],corner:five[2],link:five[3]};
test('every named call has a genuine court plan, alternative reads and original source attribution',()=>{
 assert.equal(setPlays.length,27);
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
test('default motion systems change real half-court plan selection without calling a named set',()=>{
 const systems=[['5-Out Pass, Cut & Replace','fiveOutCutFill'],['5-Out Screen Away','fiveOutScreenAway'],['4-Out 1-In Motion','fourOutMotion'],['Continuity Ball Screen','continuityScreen']];
 for(const [offensiveRotation,id] of systems){
   const rng=createSeededRng(27);let count=0;
   for(let i=0;i<700;i++)if(choosePlan(cast,'set',{...defaultTactics,offensiveRotation,setPlayFrequency:0},'Man-to-Man',undefined,rng)===id)count++;
   assert.ok(count>450&&count<620,offensiveRotation+' '+count);
   assert.equal(choosePlan(cast,'set',{...defaultTactics,offensiveRotation,setPlayFrequency:100},'Man-to-Man','Hammer',createSeededRng(29)),'hammer');
   for(let i=0;i<40;i++)assert.notEqual(choosePlan(cast,'set',{...defaultTactics,offensiveRotation},'Zone',undefined,rng),id);
 }
});
test('five-out motion is recorded in actual match possessions even at zero set-play frequency',()=>{
 const squad=t=>({...t,roster:t.roster.slice(0,5)}),h=squad(club),a=squad(opponent);
 let count=0;
 for(let seed=1;seed<=6;seed++)playPossessionPeriod({team:h,rotation:createDefaultRotation(h),tactics:{...defaultTactics,setPlay:'Hammer',setPlayFrequency:0,offensiveRotation:'5-Out Pass, Cut & Replace'}},
  {team:a,rotation:createDefaultRotation(a),tactics:defaultTactics},createSeededRng(seed),false,8,true,{possessionsPerSide:32,observe(_line,_score,action){if(action?.side==='home'&&action.play?.id==='fiveOutCutFill')count++;}});
 assert.ok(count>20,count);
});
test('court tendencies are stable, independently observed and change actual choices without changing skills',async()=>{
 const {courtTendencies,tendencyChoiceWeight}=await load('courtTendencies');
 const {attributeRatings,regionalAttributeKeys,observeAttributes}=await load('scoutingAttributes');
 const profile=courtTendencies(club.roster[0]);
 assert.deepEqual(profile,courtTendencies({...club.roster[0],overall:99,morale:12}));
 const keys=regionalAttributeKeys(club.roster[0],8).filter(x=>x.startsWith('tendency:'));
 assert.equal(keys.length,3);
 for(const band of observeAttributes(club.roster[0],keys,5,'report'))assert.ok(attributeRatings(club.roster[0])[band.key]>=band.low&&attributeRatings(club.roster[0])[band.key]<=band.high);
 assert.equal(tendencyChoiceWeight(undefined,true,false,false),1);
 const plan=courtPlan('highPickAndRoll');
 const count=(tendencies,look,target)=>{
   const minds={...cast,lead:{...cast.lead,tendencies,iq:88}},rng=createSeededRng(132);let n=0;
   for(let i=0;i<1800;i++){const selection=chooseOption(plan,minds,look,75,()=>1,rng);if(target(plan.options[selection.option]))n++}
   return n;
 };
 const disciplined={structure:90,creativity:25,teamFirst:90},instinctive={structure:25,creativity:90,teamFirst:25};
 assert.ok(count(instinctive,'cheat',o=>o.improvised)>count(disciplined,'cheat',o=>o.improvised));
 assert.ok(count(instinctive,'drop',o=>o.by==='lead')>count(disciplined,'drop',o=>o.by==='lead'));
});
test('written reports use only observed bands and credible quality, with cautious roster comparisons',async()=>{
 const {scoutAssessment}=await load('scoutAssessment');
 const bands=[{key:'tendency:teamFirst',low:75,high:90},{key:'above',low:73,high:92},{key:'pass',low:71,high:89},{key:'handle',low:40,high:55}];
 const peak={low:77,high:91};
 const ref={...club.roster[0],id:'comparison',name:'Known teammate',overall:80};
 const good=scoutAssessment(bands,90,peak,[ref],club.roster[0],8),weak=scoutAssessment(bands,50,peak,[ref],club.roster[0],1);
 assert.equal(good.confidence,'Strong');
 assert.ok(good.strengths.length>weak.strengths.length);
 assert.ok(good.concerns.some(x=>x.includes('overpassing')));
 assert.match(good.comparison,/Known teammate/);
 assert.equal(weak.comparison,undefined);
 const unknown=scoutAssessment([],98,undefined,[],club.roster[0]);
 assert.deepEqual(unknown.strengths,[]);assert.deepEqual(unknown.concerns,[]);assert.match(unknown.projection,/not yet assessed/);
});
test('scoring priorities target only active players and influence actual shots',async()=>{
 const {priorityScorers}=await load('scoringPriority');
 assert.equal(priorityScorers(five,{...defaultTactics,scoringPriority:'Top three scorers'}).length,3);
 assert.equal(priorityScorers(five,{...defaultTactics,scoringPriority:'Selected players',scoringPlayerIds:['not-playing']}).length,0);
 assert.equal(priorityScorers(five,{...defaultTactics,scoringPriority:'Selected players',scoringPlayerIds:[five[0].id]})[0].id,five[0].id);
 const squad=t=>({...t,roster:t.roster.slice(0,5)}),h=squad(club),a=squad(opponent);
 const target=h.roster[2].id;
 function shots(mode){let count=0;for(let seed=1;seed<=24;seed++)playPossessionPeriod({team:h,rotation:createDefaultRotation(h),tactics:{...defaultTactics,scoringPriority:mode,scoringPlayerIds:[target]}},
  {team:a,rotation:createDefaultRotation(a),tactics:defaultTactics},createSeededRng(seed),false,8,true,{possessionsPerSide:40,observe(_line,_score,action){if(action?.side==='home'&&(action.kind==='make'||action.kind==='miss')&&action.playerId===target)count++;}});return count}
 assert.ok(shots('Selected players')>shots('Team balance'));
});
test('draft assessment never invents recorded games and is bounded and persistent',async()=>{
 const {emptyCollegeSeason,reportDraftProspect}=await load('collegeCompetition');
 const {recruitmentScouts}=await load('recruitment');
 const {openingDepartment}=await load('staffDepartment');
 const department=openingDepartment(club.id);
 const scout=recruitmentScouts(department)[0];
 assert.ok(scout,'opening department includes a scout');
 const state=emptyCollegeSeason(1);
 const next=reportDraftProspect(state,{player:club.roster[0],appearances:0},scout.id,department,club.roster);
 assert.equal(next.reports.length,1);assert.equal(next.reports[0].source,'draft workout');
 assert.equal(next.reports[0].reviewedGames,0);assert.equal(next.reports[0].assessment.confidence,'Tentative');
 assert.equal(reportDraftProspect(next,{player:club.roster[0],appearances:10},scout.id,department,club.roster),next);
 const film=reportDraftProspect(next,{player:club.roster[1],appearances:8},scout.id,department,club.roster);
 assert.equal(film.reports[1].source,'draft film');assert.equal(film.reports[1].reviewedGames,8);
});
test('six new manager calls have distinct original actions and actual shot selection; 0% does not call them',()=>{
 const names=['Chicago Action','Iverson Cut','Pistol','Ghost Screen','UCLA Cut','Wedge Screen'];
 const squad=t=>({...t,roster:t.roster.slice(0,5)}),h=squad(club),a=squad(opponent);
 const distinct=new Set(names.map(name=>playNotes[name].plan));assert.equal(distinct.size,6);
 for(const name of names){
   const id=playNotes[name].plan,plan=courtPlan(id);
   assert.equal(plan.weight,0);assert.ok(plan.moves.length>=4&&plan.options.length>=4);
   assert.ok(plan.options.some(o=>o.from)&&plan.options.some(o=>o.zones.rim));
   let actual=0,zero=0,actualShots=0;
   for(const frequency of [0,100])for(let seed=1;seed<=5;seed++){
      const result=playPossessionPeriod({team:h,rotation:createDefaultRotation(h),tactics:{...defaultTactics,setPlay:name,setPlayFrequency:frequency}}, {team:a,rotation:createDefaultRotation(a),tactics:defaultTactics},createSeededRng(seed),false,8,true,
      {possessionsPerSide:32,observe(_text,_score,action){if(action?.side==='home'&&action.play?.id===id){if(frequency===0)zero++;else {actual++;if(action.kind==='make'||action.kind==='miss'){actualShots++;assert.ok(plan.options[action.play.option].zones[action.zone]>0);}}}}},undefined,false,true);
      assert.equal(result.playbook.home[name]?.possessions??0,frequency===0?0:32);
   }
   assert.equal(zero,0,name);
   assert.ok(actual>30&&actualShots>10,JSON.stringify({name,actual,actualShots}));
 }
 assert.equal(courtPlan('ghostScreen').screens.length,0,'ghost intentionally avoids contact');
});
