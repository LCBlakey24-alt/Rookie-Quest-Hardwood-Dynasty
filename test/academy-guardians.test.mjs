import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
const vite = await createServer({appType:'custom', optimizeDeps:{noDiscovery:true,include:[]}, server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {academyFor, promoteAcademyProspect, scoutAcademyProspect, ACADEMY_DEAL_WAGE} = await vite.ssrLoadModule('/src/game/britishAcademy.ts');
const {guardianReviewStatus, guardianLeads, reviewAcademyGuardian, guardianReviewHistory, guardianEligible, GM_GUARDIAN_REVIEW_SLOTS} = await vite.ssrLoadModule('/src/game/academyGuardians.ts');
const {playerSkills} = await vite.ssrLoadModule('/src/game/playerSkills.ts');
const {positionSkills} = await vite.ssrLoadModule('/src/game/positionFamiliarity.ts');
const {BritishAcademy} = await vite.ssrLoadModule('/src/components/BritishAcademy.tsx');
const {teams} = await vite.ssrLoadModule('/src/data/teams.ts');
const {getTeamAnnualWages} = await vite.ssrLoadModule('/src/game/contracts.ts');
const {openingDepartment} = await vite.ssrLoadModule('/src/game/staffDepartment.ts');
const team = teams[0];
const season = 1;
const fresh = academyFor(undefined,team,season,24);
const [young,second,adult] = fresh.prospects.map(entry=>entry.player);
const department = openingDepartment(team.id);
const preferred = (state,id)=>['Education and travel','Wellbeing'].includes(guardianReviewStatus(state,id).concern) ? 'balanced':'development';
const unpopular = (state,id)=>preferred(state,id)==='balanced' ? 'development':'balanced';

test('family concern is stable and only registered minors can hold fictional guardian reviews',()=>{
 const restored = academyFor(JSON.parse(JSON.stringify(fresh)),team,season,24);
 assert.deepEqual(restored,fresh);
 assert.equal(guardianReviewStatus(restored,young.id).concern,guardianReviewStatus(fresh,young.id).concern);
 assert.equal(guardianEligible(young),true);
 assert.equal(guardianEligible(adult),false);
 for(const args of [
 [adult.id,season,'balanced','GM',department],
 ['other-player',season,'balanced','GM',department],
 [young.id,season+1,'balanced','GM',department],
 [young.id,season,'unknown','GM',department],
 [young.id,season,'balanced','not-employed',department],
 ]) assert.strictEqual(reviewAcademyGuardian(fresh,team,...args),fresh);
 assert.strictEqual(reviewAcademyGuardian(fresh,teams[1],young.id,season,'balanced','GM',department),fresh);
});

test('actual family review changes trust and player morale by plan; repeat cannot compound or overwrite',()=>{
 const good = reviewAcademyGuardian(fresh,team,young.id,season,preferred(fresh,young.id),'GM',department);
 const bad = reviewAcademyGuardian(fresh,team,young.id,season,unpopular(fresh,young.id),'GM',department);
 const before = guardianReviewStatus(fresh,young.id);
 assert.equal(guardianReviewStatus(good,young.id).trust,before.trust+10);
 assert.equal(guardianReviewStatus(bad,young.id).trust,before.trust-6);
 assert.equal(good.prospects[0].player.morale,young.morale+4);
 assert.equal(bad.prospects[0].player.morale,young.morale-2);
 assert.equal(fresh.prospects[0].player.morale,young.morale);
 assert.strictEqual(reviewAcademyGuardian(good,team,young.id,season,'balanced','GM',department),good);
 assert.deepEqual(academyFor(JSON.parse(JSON.stringify(good)),team,season,24),good);
 assert.equal(guardianReviewStatus(good,young.id).directRemaining,GM_GUARDIAN_REVIEW_SLOTS-1);
});

test('finite direct review slots and genuine employed youth staff delegation',()=>{
 let state = reviewAcademyGuardian(fresh,team,young.id,season,preferred(fresh,young.id),'GM',department);
 state = reviewAcademyGuardian(state,team,second.id,season,preferred(state,second.id),'GM',department);
 assert.equal(guardianReviewStatus(state,young.id).directRemaining,0);
 const extra = {...young,id:`brit-academy-${team.id}-1-extra`};
 state = {...state,prospects:[...state.prospects,{player:extra,intakeSeason:1}]};
 assert.strictEqual(reviewAcademyGuardian(state,team,extra.id,season,'balanced','GM',department),state);
 const lead = guardianLeads(department)[0];
 assert.ok(lead);
 const delegated = reviewAcademyGuardian(state,team,extra.id,season,preferred(state,extra.id),lead.id,department);
 assert.equal(guardianReviewStatus(delegated,extra.id).reviewed.lead,lead.id);
 assert.equal(guardianReviewStatus(delegated,extra.id).directRemaining,0);
 assert.equal(guardianReviewHistory(delegated).length,3);
});

test('agreed supervised skill development occurs only on rollover and persists after reload without compounding',()=>{
 const prospect = [young,second].find(p=>preferred(fresh,p.id)==='development');
 // A deterministic concern need not favour development in this initial club, so find a real eligible
 // prospect in the stock league whose development plan is welcomed.
 const clubs = teams.flatMap(club=> {
  const academy=academyFor(undefined,club,1,24);
  return academy.prospects.filter(({player})=>guardianEligible(player)&&preferred(academy,player.id)==='development').map(({player})=>({club,academy,player}));
 });
 const choice = prospect ? {club:team,academy:fresh,player:prospect} : clubs[0];
 assert.ok(choice);
 const {club,academy,player} = choice;
 const skill = positionSkills[player.position][0];
 const before = playerSkills(player)[skill];
 const reviewed = reviewAcademyGuardian(academy,club,player.id,1,'development','GM',openingDepartment(club.id));
 assert.equal(guardianReviewStatus(reviewed,player.id).reviewed.developmentSkill,skill);
 assert.equal(playerSkills(reviewed.prospects.find(p=>p.player.id===player.id).player)[skill],before);
 const next = academyFor(reviewed,club,2,24);
 assert.equal(playerSkills(next.prospects.find(p=>p.player.id===player.id).player)[skill],Math.min(99,before+1));
 assert.deepEqual(academyFor(JSON.parse(JSON.stringify(next)),club,2,24),next);
 assert.equal(guardianReviewStatus(next,player.id).eligible,player.age===16);
 if(player.age===17) assert.equal(guardianReviewHistory(next).some(row=>row.playerId===player.id),false);
 assert.equal(guardianReviewStatus(next,player.id).directRemaining,GM_GUARDIAN_REVIEW_SLOTS);
});

test('guardian ledger rejects duplicates and malformed reviews, respects scout fog and adult progression',()=>{
 const reviewed=reviewAcademyGuardian(fresh,team,young.id,season,preferred(fresh,young.id),'GM',department);
 const row=reviewed.guardians.reviews[0];
 const malformed={...reviewed,guardians:{version:1,reviews:[row,row,{...row,playerId:adult.id}, {...row,trust:999}]}};
 assert.equal(guardianReviewHistory(malformed).length,1);
 const rendered = renderToStaticMarkup(createElement(BritishAcademy,{
  academy:reviewed,team,season,wageLimit:999999,department,onGuardianReview(){},onPromote(){},onScout(){},
 }));
 assert.match(rendered,/Parent and guardian reviews/);
 assert.match(rendered,/Family trust/);
 assert.doesNotMatch(rendered,/OVR|POT|confirmed ratings/);
 const adultPromoted=promoteAcademyProspect(reviewed,team,adult.id,season,getTeamAnnualWages(team)+ACADEMY_DEAL_WAGE);
 assert.ok(adultPromoted);
 const report=scoutAcademyProspect(reviewed,young.id,'staff-jalen-reece');
 assert.deepEqual(report.guardians,reviewed.guardians);
});
