import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {divisionConferences,divisionSchools,collegeEligibilityRemaining,mayEnterDomesticDraft}=await vite.ssrLoadModule('/src/data/collegeExpansion.ts');
const {divisionSchedule,divisionOverview,settleDivisionBatch,divisionDraftCandidates}=await vite.ssrLoadModule('/src/game/collegeExpansion.ts');
const {collegeTeams}=await vite.ssrLoadModule('/src/data/collegeTeams.ts');
const seed=20261225,teams=divisionSchools(seed),schedule=divisionSchedule(teams,1);
test('32 variable fictional conferences; legacy 96 untouched; 20–32 balanced fixtures without double-booking',()=>{
 assert.equal(divisionConferences.length,32);assert.equal(teams.length,352);
 assert.deepEqual([...new Set(divisionConferences.map(c=>c.size))],[8,10,12,14]);
 assert.equal(collegeTeams(1,seed).length,96);
 assert.equal(new Set(teams.map(t=>t.id)).size,352);
 assert.equal(new Set(teams.map(t=>t.name)).size,352);
 assert.equal(new Set(teams.flatMap(t=>t.roster.map(p=>p.id))).size,3520);
 assert.deepEqual(divisionSchools(seed),teams);
 const occupied=new Set();
 for(const g of schedule)for(const id of [g.homeTeamId,g.awayTeamId]){
  const key=g.round+':'+id;assert.ok(!occupied.has(key));occupied.add(key);
 }
 for(const club of teams){
  const count=divisionConferences.find(c=>c.id===club.divisionConferenceId).size-1+3;
  assert.equal(schedule.filter(g=>g.homeTeamId===club.id).length,count);
  assert.equal(schedule.filter(g=>g.awayTeamId===club.id).length,count);
 }
 const old=collegeTeams(1,seed);assert.ok(old.every(t=>t.id.startsWith('col-')));
});
test('age-clock transition, late enrollment, exhaustion and domestic draft age/class gate',()=>{
 const p={birthYear:2008,birthBeforeSeptember:true,firstEnrollmentYear:2026,seasonsUsed:4};
 assert.equal(collegeEligibilityRemaining(p,2030),1);
 assert.equal(collegeEligibilityRemaining(p,2031),0);
 assert.equal(collegeEligibilityRemaining(p,2030,true),0);
 const late={birthYear:2005,birthBeforeSeptember:true,firstEnrollmentYear:2028,seasonsUsed:0};
 assert.equal(collegeEligibilityRemaining(late,2028),1);
 assert.equal(collegeEligibilityRemaining({...late,birthBeforeSeptember:false},2028),2);
 assert.equal(mayEnterDomesticDraft({birthYear:2008,highSchoolClassYear:2026},2027),true);
 assert.equal(mayEnterDomesticDraft({birthYear:2009,highSchoolClassYear:2026},2027),false);
 assert.equal(mayEnterDomesticDraft({birthYear:2007,highSchoolClassYear:2027},2027),false);
});
test('settle every real simulation: 32 actual champions, 44 at-large, 12 openings, 63 national matches and eligible draft departure',t=>{
 let games=[],overview=divisionOverview(teams,schedule,games),passes=0;
 while(!overview.champion){
  assert.ok(++passes<70,overview.phase);
  if(overview.phase==='National opening round'){
   assert.equal(overview.auto.length,32);
   assert.equal(overview.atLarge.length,44);
   assert.equal(new Set(overview.field).size,76);
   assert.equal(overview.openingSlots.length,12);
   assert.equal(overview.next.length,12);
  }
  games=settleDivisionBatch(teams,schedule,games,seed,1);
  overview=divisionOverview(teams,schedule,games);
 }
 assert.equal(games.filter(g=>g.stage==='conference-tourney').length,320);
 assert.equal(games.filter(g=>g.stage==='opening').length,12);
 assert.equal(games.filter(g=>g.stage==='national').length,63);
 assert.equal(new Set(games.map(g=>g.id)).size,games.length);
 assert.ok(overview.field.includes(overview.champion));
 assert.ok(games.every(g=>g.score[0]!==g.score[1]&&g.halves.length===2));
 const id=teams.flatMap(c=>c.roster).find(p=>mayEnterDomesticDraft(p,2027)).id;
 const candidates=divisionDraftCandidates(teams,schedule,games,1,[id]);
 const candidate=candidates.find(c=>c.player.id===id);
 assert.ok(candidate?.appearances>0);
 assert.ok(divisionSchools(seed,2,[candidate.departure]).every(c=>c.roster.every(p=>p.id!==id)));
 assert.throws(()=>divisionDraftCandidates(teams,schedule,games,1,['bogus']));
 assert.throws(()=>divisionDraftCandidates(teams,schedule,[],1,[id]));
 t.diagnostic('Actual college engine fixtures: '+games.length+' / regular '+schedule.length+' / draft candidates '+candidates.length+' / winner '+overview.champion);
});
