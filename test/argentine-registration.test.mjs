import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {argentineCohort,argentineOfficialDay,argentineRegistrationDecision:decide,applyArgentineRegistration:apply,argentineTransferApproval}=await vite.ssrLoadModule('/src/game/argentineRegistration.ts');
const season=()=>({version:1,gameSeason:1,competition:'APL',officialSeason:'2026/27',calendarAuthorityRef:'TEST synthetic date evidence',
 dayOne:'2026-09-27',generalDeadline:'2027-03-01',regularSeasonEnd:'2027-04-30',reservedLateClubs:['club'],approvals:[],receipts:[]});
const proof=(i=1,overrides={})=>({id:'proof-'+i,clubId:'club',playerId:'player-'+i,replacedPlayerId:'out-'+i,sourceClubId:'seller',sourceLeague:'BSBL',
 nationalStatus:'non-national',birthYear:2004,ownRegistered:false,kind:'replacement',reason:'ordinary',approvedDay:'2027-02-01',authorityRef:'TEST synthetic approval '+i,...overrides});
const commit=(s,p)=>apply({...s,approvals:[...s.approvals,p]},p,p.approvedDay);
test('actual birth years, never age or name, determine male 2026/27 cohort',()=>{
 assert.equal(argentineCohort(2004),'senior');for(const y of [2005,2006])assert.equal(argentineCohort(y),'senior-u21');
 for(const y of [2007,2008,2009,2010,2011])assert.equal(argentineCohort(y),'minor');
 for(const y of [2012,NaN,undefined,0])assert.equal(argentineCohort(y),'unknown');
});
test('calendar dates are required and exact, not guesses from fixture or age',()=>{
 const s=season();assert.equal(argentineOfficialDay(s,{season:1,day:1}),'2026-09-27');
 assert.equal(argentineOfficialDay(s,{season:2,day:1}),undefined);
 assert.equal(argentineOfficialDay({...s,generalDeadline:'2027-02-30'},{season:1,day:1}),undefined);
 assert.equal(decide({...s,calendarAuthorityRef:''},proof(),'2027-02-01').ok,false);
 assert.equal(decide(s,proof(1,{birthYear:undefined}),'2027-02-01').ok,false);
 assert.equal(decide(s,proof(1,{nationalStatus:undefined}),'2027-02-01').ok,false);
 assert.equal(decide(s,proof(),'2027-02-02').ok,false);
});
test('three counted replacements, independently per club, immutable receipt and duplicate protection',()=>{
 let s=season();for(let i=1;i<=3;i++){const r=commit(s,proof(i));assert.equal(r.decision.ok,true);s=JSON.parse(JSON.stringify(r.season));}
 assert.equal(s.receipts.length,3);assert.equal(s.receipts.every(x=>x.counted),true);assert.equal(s.approvals.length,0);
 assert.equal(commit(s,proof(4)).decision.ok,false);assert.equal(commit(s,proof(1)).decision.ok,false);
 assert.equal(commit(s,proof(4,{clubId:'other-club'})).decision.ok,true);
 assert.equal(commit(s,proof(4,{replacedPlayerId:'out-1'})).decision.ok,false);
 assert.equal(apply(s,proof(4),'2027-02-01').decision.ok,false);
 assert.equal(season().receipts.length,0);
});
test('one reserved unused late slot, deadline inclusive, official end inclusive',()=>{
 let s=commit(commit(season(),proof(1)).season,proof(2)).season;
 assert.equal(commit(s,proof(3,{approvedDay:s.generalDeadline})).decision.ok,true);
 const last=proof(3,{approvedDay:s.regularSeasonEnd});
 const r=commit(s,last);assert.equal(r.decision.ok,true);assert.equal(r.decision.late,true);
 assert.equal(commit(r.season,proof(4,{approvedDay:s.regularSeasonEnd})).decision.ok,false);
 assert.equal(commit({...s,reservedLateClubs:[]},last).decision.ok,false);
 assert.equal(commit(s,proof(3,{approvedDay:'2027-05-01'})).decision.ok,false);
 let one=commit(season(),proof(1,{approvedDay:'2027-03-02'})).season;
 assert.equal(commit(one,proof(2,{approvedDay:'2027-03-03'})).decision.ok,false);
});
test('medical and minor replacements and certified international-only temporary loan do not count; own U21 late with evidence',()=>{
 let s=season();const events=[
 proof(1,{reason:'medical',medicalApprovalRef:'test medical certificate'}),
 proof(2,{reason:'minor',birthYear:2007}),
 proof(3,{kind:'international-loan-out',reason:'international-only-loan',ownRegistered:true,internationalCompetitionRef:'test tournament'}),
 proof(4,{kind:'international-loan-return',reason:'international-only-loan',ownRegistered:true,internationalCompetitionRef:'test tournament',approvedDay:s.regularSeasonEnd}),
 proof(5,{kind:'own-registration',reason:'own-u21',ownRegistered:true,birthYear:2006,approvedDay:s.regularSeasonEnd}),
 proof(6,{reason:'minor',birthYear:2011,approvedDay:s.regularSeasonEnd})
 ];
 for(const p of events){const r=commit(s,p);assert.equal(r.decision.ok,true,p.id);assert.equal(r.decision.counted,false);s=r.season;}
 assert.equal(s.receipts.filter(r=>r.counted).length,0);
 assert.equal(commit(s,proof(7,{reason:'minor',birthYear:2006})).decision.ok,false);
 assert.equal(commit(s,proof(7,{reason:'medical'})).decision.ok,false);
 assert.equal(commit(s,proof(7,{kind:'own-registration',reason:'own-u21',birthYear:2005,approvedDay:s.regularSeasonEnd})).decision.ok,false);
 assert.equal(commit(s,proof(7,{kind:'international-loan-out',reason:'international-only-loan',ownRegistered:true})).decision.ok,false);
 assert.equal(commit(s,proof(7,{reason:'medical',medicalApprovalRef:'test',approvedDay:s.regularSeasonEnd})).decision.ok,false);
});
test('national same-tier acquisition blocked exactly 30 days before top tier deadline, 15 in second tier, not foreign or other tier',()=>{
 for(const [competition,boundary,prior] of [['APL','2027-01-30','2027-01-29'],['Argentine second tier','2027-02-14','2027-02-13']]){
 const s={...season(),competition};const p=proof(1,{sourceLeague:competition,nationalStatus:'national',approvedDay:boundary});
 assert.equal(commit(s,p).decision.ok,false);
 assert.equal(commit(s,{...p,approvedDay:s.generalDeadline}).decision.ok,false);
 assert.equal(commit(s,{...p,approvedDay:prior}).decision.ok,true);
 assert.equal(commit(s,{...p,nationalStatus:'non-national'}).decision.ok,true);
 assert.equal(commit(s,{...p,sourceLeague:'BSBL'}).decision.ok,true);
 assert.equal(commit(s,{...p,approvedDay:s.regularSeasonEnd}).decision.ok,false);
 }
});
test('ordinary transfer authorization needs unique match, exact date and does not accept international-only purpose',()=>{
 let s=season();const p=proof(1,{approvedDay:s.dayOne});const clock={season:1,day:1};
 const move={playerId:p.playerId,clubId:p.clubId,sourceClubId:p.sourceClubId,sourceLeague:p.sourceLeague,kind:'permanent'};
 assert.ok(argentineTransferApproval(s,clock,move).reason);
 s={...s,approvals:[p]};assert.deepEqual(argentineTransferApproval(s,clock,move).proof,p);
 assert.ok(argentineTransferApproval(s,{...clock,day:2},move).reason);
 assert.ok(argentineTransferApproval(s,clock,{...move,kind:'loan'}).reason);
 assert.ok(argentineTransferApproval({...s,approvals:[p,p]},clock,move).reason);
 assert.ok(argentineTransferApproval({...s,approvals:[{...p,reason:'medical'}]},clock,move).reason);
});
test('real permanent transfer gate and atomic settlement write the ledger only when verified',async()=>{
 const {competitions}=await vite.ssrLoadModule('/src/data/competitions.ts');
 const {createEmptyCareerHistory}=await vite.ssrLoadModule('/src/types/careerSave.ts');
 const {transferDesk,member,registrationBlock,registerMove}=await vite.ssrLoadModule('/src/game/transferRegistry.ts');
 const buyerStock=competitions.APL.teams[0],sellerStock=competitions.BSBL.teams[0];
 const low=(p)=>({...p,injury:null,contract:{annualWage:1000,yearsRemaining:2,promisedMinutes:8,status:'Secure'}});
 const buyer={...buyerStock,roster:buyerStock.roster.slice(0,9).map(low)};
 const seller={...sellerStock,roster:sellerStock.roster.map(low)};
 const p=seller.roster[0],clock={season:1,day:1,clubGamesPlayed:0};
 const history={...createEmptyCareerHistory(),competitionRulesId:competitions.APL.id,rivalRosters:{[seller.id]:seller.roster}};
 const s={...season(),approvals:[]};
 const p1=proof(1,{playerId:p.id,clubId:buyer.id,sourceClubId:seller.id,sourceLeague:'BSBL',replacedPlayerId:'confirmed departed player',approvedDay:s.dayOne});
 const context=h=>({team:buyer,clubs:[buyer,seller],history:h,clock,round:1});
 const desk=h=>transferDesk(context(h));const terms={fee:1000,minutes:8};
 let d=desk({...history,argentineRegistration:{1:s}}),from=member(d,seller.id),to=member(d,buyer.id);
 assert.ok(registrationBlock(d,from,to,p,'permanent',terms)?.includes('approval'));
 assert.equal(registerMove(d,d,from,to,p,'permanent',terms),null);
 d=desk({...history,argentineRegistration:{1:{...s,approvals:[p1]}}});from=member(d,seller.id);to=member(d,buyer.id);
 assert.equal(registrationBlock(d,from,to,p,'permanent',terms),undefined);
 const result=registerMove(d,d,from,to,p,'permanent',terms);assert.ok(result);
 assert.equal(result.team.roster.filter(row=>row.id===p.id).length,1);
 assert.equal(result.history.argentineRegistration[1].receipts.length,1);
 assert.equal(result.history.argentineRegistration[1].receipts[0].proof.id,p1.id);
 assert.equal(result.history.argentineRegistration[1].approvals.length,0);
 assert.equal(d.context.history.argentineRegistration[1].receipts.length,0);
 const legacy=desk(history),legacyResult=registerMove(legacy,legacy,member(legacy,seller.id),member(legacy,buyer.id),p,'permanent',terms);
 assert.ok(legacyResult);assert.equal(legacyResult.history.argentineRegistration,undefined);
});
