import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});after(()=>vite.close());
const {createArgentinePyramid:create,argentinePyramidSchedule:schedule,argentinePyramidProgress:progress,
 acceptArgentinePyramidResult:accept,simulateNextArgentinePyramidGame:simulate,settleArgentinePyramid:settle}=await vite.ssrLoadModule('/src/game/argentinePyramid.ts');
const fixtureResult=(f,homeWins=true)=>({fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,homeScore:homeWins?80:65,awayScore:homeWins?65:80,
 winnerTeamId:homeWins?f.homeTeamId:f.awayTeamId,matchupLabel:'synthetic test fixture',topPerformers:[],summary:'Synthetic bracket test'});
test('52 fictional club IDs and distinct 408 lower-division player registrations; 544 conference fixtures and actual home/away parity',()=>{
 const s=create(12),fixtures=schedule(s),lower=fixtures.filter(f=>f.stage==='Lower regular');
 assert.equal(s.clubs.length,52);assert.equal(new Set(s.clubs.map(c=>c.id)).size,52);
 const l=s.clubs.filter(c=>c.id.startsWith('arg2-'));assert.equal(l.length,34);
 assert.equal(l.flatMap(c=>c.roster).length,408);
 assert.equal(new Set(l.flatMap(c=>c.roster.map(p=>p.id))).size,408);
 assert.equal(new Set(s.clubs.flatMap(c=>c.roster.map(p=>p.id))).size,s.clubs.flatMap(c=>c.roster).length);
 assert.ok(l.every(c=>c.nation==='Argentina'&&c.roster.every(p=>p.contract?.annualWage>0)));
 assert.equal(fixtures.length,850);assert.equal(lower.length,544);
 assert.equal(new Set(fixtures.map(f=>f.id)).size,850);
 for(const side of ['North','South']){
  const ids=s.membership[side];assert.equal(ids.length,17);
  assert.equal(lower.filter(f=>f.conference===side).length,272);
  for(const id of ids){
   const home=lower.filter(f=>f.homeTeamId===id),away=lower.filter(f=>f.awayTeamId===id);
   assert.equal(home.length,16);assert.equal(away.length,16);
   assert.equal(new Set(home.map(f=>f.awayTeamId)).size,16);
   assert.equal(new Set(away.map(f=>f.homeTeamId)).size,16);
   assert.ok([...home,...away].every(f=>ids.includes(f.homeTeamId)&&ids.includes(f.awayTeamId)));
  }
 }
 assert.equal(schedule(create(12,2)).some(f=>fixtures.some(g=>g.id===f.id)),false);
});
test('native seeded match resolves a genuinely scheduled fixture with actual player box scores and deterministic restart',()=>{
 const s=create(44),f=progress(s).next;assert.equal(f.stage,'Lower regular');
 const a=simulate(s),b=simulate(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(a.results,b.results);assert.equal(a.results.length,1);assert.equal(a.results[0].fixtureId,f.id);
 assert.ok(a.results[0].homeBoxScore.length>=5&&a.results[0].awayBoxScore.length>=5);
 assert.equal(a.results[0].homeBoxScore.reduce((n,p)=>n+p.points,0),a.results[0].homeScore);
 assert.equal(a.results[0].awayBoxScore.reduce((n,p)=>n+p.points,0),a.results[0].awayScore);
 assert.equal(accept(a,a.results[0]),a);
 assert.throws(()=>accept(a,{...a.results[0],homeScore:a.results[0].homeScore+1}),/Conflicting/);
 assert.throws(()=>settle(a),/must finish/);
 const second=simulate(a);assert.equal(second.results.length,2);assert.equal(s.results.length,0);
 assert.throws(()=>accept(s,second.results[1]),/not the next/);
});
test('full synthetic results pass all actual bracket transitions, 17th/18th survival, two lower boundary flags and one atomic rollover',()=>{
 let s=create(51),promoted,down;
 const originalClubs=JSON.stringify(s.clubs),regular=schedule(s);
 // Explicit synthetic score fixture, not a simulated historical result; all scheduled
 // fixtures must be present and all later series are derived from them.
 for(const f of regular) s=accept(s,fixtureResult(f,f.homeTeamId.localeCompare(f.awayTeamId)<0));
 let p=progress(s);assert.ok(p.regularComplete);assert.equal(p.top.every(r=>r.games===34),true);
 for(const side of ['North','South'])assert.equal(p.lower[side].every(r=>r.games===32),true);
 assert.equal(p.next.stage,'Survival');
 const last=p.top[17].id,secondLast=p.top[16].id;
 assert.deepEqual(new Set([p.next.homeTeamId,p.next.awayTeamId]),new Set([last,secondLast]));
 down=secondLast; // Play-out is not automatic relegation of the last seed.
 for(let i=0;i<200&&p.next;i++){
  const f=p.next;
  if(f.stage==='Survival')s=accept(s,fixtureResult(f,f.homeTeamId===last));
  else s=accept(s,fixtureResult(f,f.homeTeamId.localeCompare(f.awayTeamId)<0));
  p=progress(s);
 }
 assert.equal(p.next,undefined);assert.ok(p.champion);assert.equal(p.relegated,down);
 promoted=p.champion;assert.deepEqual(p.lowerBoundary,[p.lower.North[16].id,p.lower.South[16].id]);
 const byStage=stage=>p.series.filter(x=>x.series.stage===stage);
 assert.equal(byStage('Survival').length,1);assert.equal(byStage('Reclassification').length,8);
 assert.equal(byStage('Round of 16').length,8);assert.equal(byStage('Quarterfinal').length,4);
 assert.equal(byStage('Semifinal').length,2);assert.equal(byStage('Final').length,1);
 for(const side of ['North','South']){
  const expected=p.lower[side].slice(4,12).map(x=>x.id);
  const pairs=byStage('Reclassification').filter(x=>x.series.conference===side).flatMap(x=>[x.series.home,x.series.away]);
  assert.deepEqual(new Set(pairs),new Set(expected));
  const octavos=byStage('Round of 16').filter(x=>x.series.conference===side).flatMap(x=>[x.series.home,x.series.away]);
  assert.ok(p.lower[side].slice(0,4).every(r=>octavos.includes(r.id)));
 }
 assert.ok(byStage('Quarterfinal').every(x=>s.membership.North.includes(x.series.home)!==s.membership.North.includes(x.series.away)));
 assert.ok(p.series.every(x=>x.fixtures.length>=3&&x.fixtures.length<=5&&x.winner));
 assert.equal(s.membership.top.includes(promoted),false);assert.equal(s.rollover,undefined);
 const ending=settle(JSON.parse(JSON.stringify(s))),r=ending.rollover;
 assert.equal(r.promoted,promoted);assert.equal(r.relegated,down);
 assert.equal(r.next.top.includes(promoted),true);assert.equal(r.next.top.includes(down),false);
 assert.equal(new Set([...r.next.top,...r.next.North,...r.next.South]).size,52);
 assert.equal(r.next.top.length,18);assert.equal(r.next.North.length,17);assert.equal(r.next.South.length,17);
 assert.equal(JSON.stringify(ending.clubs),originalClubs);assert.equal(ending.results.length,s.results.length);
 assert.ok(r.lowerBoundary.every(id=>r.next.North.includes(id)||r.next.South.includes(id)));
 assert.equal(r.thirdTierStatus,'awaiting verified third-tier replacements');assert.equal(settle(ending),ending);
 assert.equal(simulate(ending),ending);
 assert.throws(()=>accept(ending,{...s.results.at(-1),fixtureId:'fake-extra'}),/already settled/);
});
