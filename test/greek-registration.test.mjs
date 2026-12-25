import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {competitions}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {HBL_REGISTRATION_RECIPE,validateGreekRoster,selectGreekMatchday,simulateGreekRegisteredMatch}=await vite.ssrLoadModule('/src/game/greekRegistration.ts');
const date=x=>Date.parse(x);
const fixture={season:1,fixtureId:'hbl-reg-trial-1',kickoffAt:date('2026-10-03T18:00:00Z'),seasonStartsAt:date('2026-09-26T00:00:00Z'),kind:'league',
 homeClubId:competitions.HBL.teams[0].id,awayClubId:competitions.HBL.teams[1].id};
function setup(template,pro=14,foreign=8,youth=0,foreignYouth=0){
 const roster=Array.from({length:pro+youth},(_,i)=>({...template.roster[i%template.roster.length],id:template.id+'-test-'+i}));
 const team={...template,roster};
 const players=roster.map(({id},i)=>{
  const young=i>=pro; const isForeign=young?i<pro+foreignYouth:i<foreign;
  const identity={playerId:id,eligibility:isForeign?'foreign':'domestic',birthDate:young?'2009-11-01':'1999-11-01',
   cardIssuedOn:young?'2023-11-01':'2020-01-01',healthValidThrough:'2027-09-01'};
  return young?{...identity,kind:'youth',affiliated:true,declaredAt:date('2026-10-02T09:00:00Z')}:
   {...identity,kind:'professional',activeContract:true,contractApprovedAt:date('2026-09-01T12:00:00Z')};
 });
 const registration={recipe:HBL_REGISTRATION_RECIPE,season:1,clubId:team.id,revision:1,players};
 const foreignIds=players.filter(p=>p.kind==='professional'&&p.eligibility==='foreign').slice(0,6).map(p=>p.playerId);
 const dressedIds=[...foreignIds,...players.filter(p=>p.kind==='professional'&&p.eligibility==='domestic').map(p=>p.playerId)].slice(0,12);
 const declaration={season:1,clubId:team.id,fixtureId:fixture.fixtureId,registrationRevision:1,submittedAt:fixture.kickoffAt-3*3600000,playerIds:foreignIds};
 return {team,registration,dressedIds,declaration};
}
const home=setup(competitions.HBL.teams[0]),away=setup(competitions.HBL.teams[1]);
test('register 25 professionals + 10 youth, separately max8 foreign pros and one verified under15-card foreign youth',()=>{
 const max=setup(competitions.HBL.teams[0],25,8,10,1);
 assert.equal(validateGreekRoster(max.team,max.registration,fixture).size,35);
 for(const [pros,foreign,youth,foreignYouth] of [[26,8,0,0],[25,9,0,0],[25,8,11,0],[25,8,10,2]]){
  const x=setup(competitions.HBL.teams[0],pros,foreign,youth,foreignYouth);assert.throws(()=>validateGreekRoster(x.team,x.registration,fixture));
 }
 assert.throws(()=>validateGreekRoster(home.team,{...home.registration,players:home.registration.players.slice(1)},fixture));
 assert.throws(()=>validateGreekRoster(home.team,{...home.registration,players:[...home.registration.players.slice(1),home.registration.players[1]]},fixture));
 assert.throws(()=>validateGreekRoster(home.team,{...home.registration,players:home.registration.players.map((p,i)=>i===0?{...p,eligibility:'unknown'}:p)},fixture));
 const youth=setup(competitions.HBL.teams[0],14,6,5,1);
 const changeYoung=patch=>({...youth.registration,players:youth.registration.players.map((p,i)=>i===14?{...p,...patch}:p)});
 assert.throws(()=>validateGreekRoster(youth.team,changeYoung({cardIssuedOn:'2024-11-01'}),fixture));
 assert.throws(()=>validateGreekRoster(youth.team,changeYoung({declaredAt:date('2026-10-02T09:00:01Z')}),fixture));
 assert.throws(()=>validateGreekRoster(youth.team,changeYoung({birthDate:'2008-10-03'}),fixture));
 const domestic=youth.registration.players.filter(p=>p.kind==='professional'&&p.eligibility==='domestic').slice(0,7).map(p=>p.playerId);
 const youthIds=youth.registration.players.filter(p=>p.kind==='youth').map(p=>p.playerId);
 assert.throws(()=>selectGreekMatchday(youth.team,youth.registration,fixture,[...domestic,...youthIds]));
 assert.equal(selectGreekMatchday(youth.team,youth.registration,fixture,[...domestic,...youthIds.slice(0,4)]).team.roster.length,11);
});
test('three-hour declaration boundary, exact six, previous receipt only immediate same fixture sequence, no previous foreign ineligible',()=>{
 const select=(ids=home.dressedIds,d=home.declaration,f=fixture,p)=>selectGreekMatchday(home.team,home.registration,f,ids,d,p);
 const first=select();assert.equal(first.receipt.foreignIds.length,6);assert.equal(first.receipt.declarationSource,'current');
 const seven=home.registration.players.slice(0,7).map(p=>p.playerId);
 assert.throws(()=>select(home.dressedIds,{...home.declaration,playerIds:seven}));
 assert.throws(()=>select(home.dressedIds,{...home.declaration,playerIds:[...home.declaration.playerIds.slice(0,5),home.declaration.playerIds[0]]}));
 assert.throws(()=>select([...home.dressedIds.slice(1),home.registration.players[6].playerId]));
 assert.throws(()=>select(home.dressedIds,{...home.declaration,registrationRevision:0}));
 assert.throws(()=>select(home.dressedIds,{...home.declaration,submittedAt:home.declaration.submittedAt+1}));
 assert.throws(()=>selectGreekMatchday(home.team,home.registration,fixture,home.dressedIds));
 const next={...fixture,fixtureId:'hbl-reg-trial-2',kickoffAt:fixture.kickoffAt+86400000,previousFixtureByClub:{[home.team.id]:fixture.fixtureId}};
 const late={...home.declaration,fixtureId:next.fixtureId,submittedAt:next.kickoffAt-1000,playerIds:home.registration.players.slice(2,8).map(p=>p.playerId)};
 const previous={fixtureId:fixture.fixtureId,receipt:JSON.parse(JSON.stringify(first.receipt))};
 assert.equal(select(home.dressedIds,late,next,previous).receipt.declarationSource,'previous');
 assert.deepEqual(select(home.dressedIds,late,next,previous).receipt.foreignIds,first.receipt.foreignIds);
 assert.throws(()=>select(home.dressedIds,late,{...next,previousFixtureByClub:{[home.team.id]:'hbl-unrelated'}},previous));
 assert.throws(()=>select(home.dressedIds,late,next,{...previous,receipt:{...previous.receipt,season:0}}));
 assert.throws(()=>select(home.dressedIds,late,next,{...previous,receipt:{...previous.receipt,clubId:away.team.id}}));
 const domestics=home.registration.players.slice(8).map(p=>p.playerId);
 assert.equal(selectGreekMatchday(home.team,home.registration,fixture,domestics).receipt.declarationSource,'none');
});
test('actual match uses only approved 12-player selection, reserves stay on original roster, gated Super Cup',t=>{
 const before=JSON.stringify([home.team,away.team]);
 const x=simulateGreekRegisteredMatch(20261225,fixture,home,away);
 assert.equal(x.game.quarterScores.length,4);assert.notEqual(x.game.homeScore,x.game.awayScore);
 for(const [box,input] of [[x.game.homeBoxScore,home],[x.game.awayBoxScore,away]]){
  assert.ok(box.every(p=>input.dressedIds.includes(p.playerId)));
  assert.ok(box.reduce((sum,p)=>sum+p.minutes,0)>=195);
 }
 assert.equal(JSON.stringify([home.team,away.team]),before);
 assert.throws(()=>simulateGreekRegisteredMatch(20261225,{...fixture,kind:'supercup'},home,away));
 const cup=simulateGreekRegisteredMatch(20261225,{...fixture,kind:'supercup',superCupGeneralRulesVerified:true},home,away);
 assert.equal(cup.game.neutralVenue,true);
 assert.throws(()=>simulateGreekRegisteredMatch(20261225,fixture,{...home,declaration:undefined},away));
 assert.throws(()=>simulateGreekRegisteredMatch(20261225,fixture,{...home,registration:{...home.registration,players:home.registration.players.map((p,i)=>i===0?{...p,healthValidThrough:'2026-10-02'}:p)}},away));
 assert.deepEqual(simulateGreekRegisteredMatch(20261225,fixture,home,away),x);
 t.diagnostic('Actual registered fixture '+x.game.homeScore+'-'+x.game.awayScore+', eligible ids '+x.receipts.map(r=>r.dressedIds.length).join('/'));
});
