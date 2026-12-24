import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const { allStockClubs,competitions,showOpeningNames }=await vite.ssrLoadModule('/src/data/competitions.ts');
const { balancedOpeningRoster }=await vite.ssrLoadModule('/src/game/openingTalent.ts');
const { simulateGame }=await vite.ssrLoadModule('/src/game/simulateGame.ts');
const { createSeededRng }=await vite.ssrLoadModule('/src/game/rng.ts');
const { playerSkills }=await vite.ssrLoadModule('/src/game/playerSkills.ts');
const {getPlayerContract,lockRosterContracts}=await vite.ssrLoadModule('/src/game/contracts.ts');
const stats=()=>{const data=new Map();for(const c of allStockClubs){if(!data.has(c.nation))data.set(c.nation,[]);data.get(c.nation).push(...c.roster.map(p=>p.overall));}return data;};
const capture=()=>allStockClubs.map(c=>c.roster.map(p=>[p.id,p.name,p.overall,p.potential,p.skills]));
test('all represented regions have overlapping weak and strong players; US floor is gone',()=>{
 showOpeningNames(2);const old=stats();assert.equal(old.get('United States').filter(r=>r<=65).length,0);
 showOpeningNames(2,1);const next=stats();
 for(const [country,ratings] of next){assert.ok(ratings.some(v=>v<=65),country+' weak depth');assert.ok(ratings.some(v=>v>=80),country+' strong players');}
 const us=next.get('United States'), before=old.get('United States');assert.equal(us.length,before.length);
 assert.ok(us.filter(r=>r>=80).length<before.filter(r=>r>=80).length);assert.ok(us.filter(r=>r<=65).length>=40);
 for(const club of allStockClubs)for(const player of club.roster){assert.ok(player.overall>=50&&player.overall<=94);assert.ok(player.potential>=player.overall&&player.potential<=99);assert.ok(getPlayerContract(player,club).annualWage>0);assert.ok(Object.values(playerSkills(player)).every(v=>Number.isFinite(v)));}
 assert.ok(competitions.IB2.teams.flatMap(c=>c.roster).reduce((sum,p)=>sum+p.overall,0)/216<us.reduce((sum,x)=>sum+x,0)/us.length);
 showOpeningNames(2);
});
test('opening balances are reproducible and preserve legacy career players, wages and identities',()=>{
 showOpeningNames(2);const old=capture();const snapshot=lockRosterContracts(competitions.NABL.teams[0]);const copy=JSON.stringify(snapshot);
 showOpeningNames(2,1);const first=capture();assert.notDeepEqual(first,old);
 assert.deepEqual(first.map(rows=>rows.map(p=>p.slice(0,2))),old.map(rows=>rows.map(p=>p.slice(0,2))));
 assert.equal(JSON.stringify(snapshot),copy);
 showOpeningNames(undefined);showOpeningNames(2);assert.deepEqual(capture(),old);
 showOpeningNames(2,1);assert.deepEqual(capture(),first);showOpeningNames(2);
});
test('a club or player name/country label is not an ability modifier',()=>{
 const club=competitions.NABL.teams[0], roster=club.roster;
 assert.deepEqual(balancedOpeningRoster(roster,'NABL').map(p=>p.overall),balancedOpeningRoster(roster.map(p=>({...p,name:'New name'})),'NABL').map(p=>p.overall));
 const [h,a]=competitions.BSBL.teams;
 const one=simulateGame(h,a,{rng:createSeededRng(325)}),two=simulateGame({...h,nation:'United States'},{...a,nation:'Japan'},{rng:createSeededRng(325)});
 assert.equal(one.homeScore,two.homeScore);assert.equal(one.awayScore,two.awayScore);
 assert.deepEqual(one.homeBoxScore,two.homeBoxScore);assert.deepEqual(one.awayBoxScore,two.awayBoxScore);
});
