import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const v=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});after(()=>v.close());
const load=p=>v.ssrLoadModule('/src/'+p+'.ts');
const {competitions}=await load('data/competitions');
const {careerAmbition,leaguePrestige}=await load('game/leaguePrestige');
const {transferResponse,transferDemand,transferPreference,transferInterest}=await load('game/transferAgents');
const {freeAgentCareerTerms}=await load('game/freeAgentAmbition');
const {lockRosterContracts}=await load('game/contracts');
const high=lockRosterContracts(competitions.NABL.teams[0]),low=lockRosterContracts(competitions.BSBL.teams[0]);
function candidate(pred,patch={}){const club=competitions.NABL.teams.find(c=>c.roster.some(pred));const p=club.roster.find(pred);const player={...p,...patch,contract:{annualWage:130000,yearsRemaining:2,status:'Secure',promisedMinutes:patch.role==='Rotation'?12:24}};return {player,seller:{...club,roster:club.roster.map(p=>p.id===player.id?player:p)}};}
const money=500000;
test('prime established high-ego elite players decline a large drop even for the fee and maximum minutes',()=>{
 const {player,seller}=candidate(p=>careerAmbition(p).ego>=85,{age:27,overall:88,potential:90,role:'Starter'});
 const normal=transferResponse(player,seller,low,'permanent',money,28,false,{from:'NABL',to:'BSBL'});
 assert.equal(normal.status,'declined');assert.match(normal.reason,/stronger league|step down/i);
 assert.equal(transferInterest(player,seller,low,'permanent',false,{from:'NABL',to:'BSBL'}),undefined);
 // Existing accepted offers use no new context, preserving their original reply.
 assert.equal(transferResponse(player,{...seller,reputation:low.reputation},low,'permanent',money,28).status,'accepted');
});
test('underused young players can take a lower-league loan; prime stars prefer higher league at same role',()=>{
 const {player,seller}=candidate(p=>careerAmbition(p).ego<65,{age:21,overall:76,potential:90,role:'Rotation'});
 const answer=transferResponse(player,seller,low,'loan',money,28,false,{from:'NABL',to:'BSBL'});
 assert.equal(answer.status,'accepted');
 const same={...low,reputation:72},elite={...player,overall:84,potential:90};assert.ok(transferPreference(elite,same,'permanent',24,'NABL')>transferPreference(elite,same,'permanent',24,'BSBL'));
 assert.ok(leaguePrestige.NABL>leaguePrestige.BSBL&&leaguePrestige.IBL>leaguePrestige.IB2);
 assert.equal(transferDemand(player,seller,low,'permanent',false,{from:'NABL',to:'NABL'}).minutes,transferDemand(player,seller,low,'permanent').minutes);
});
test('out-of-contract prime star can wait for top league; money and role matter for flexible free agents',()=>{
 const {player,seller}=candidate(p=>careerAmbition(p).ego>=85,{age:26,overall:88,potential:90,role:'Starter'});
 const departure={club:seller.name,clubId:seller.id,kind:'Expired',annualWage:130000};
 const entry={player,departure};
 assert.match(freeAgentCareerTerms(entry,low,28,400000,'BSBL').refusal,/stronger level/i);
 assert.equal(freeAgentCareerTerms(entry,high,18,130000,'NABL').premium,0);
 const flexible=candidate(p=>careerAmbition(p).ego<40,{age:30,overall:81,potential:81,role:'Rotation'});
 const target={player:flexible.player,departure:{...departure,clubId:flexible.seller.id,club:flexible.seller.name}};
 const weak=freeAgentCareerTerms(target,low,28,130000,'BSBL');
 assert.ok(weak.premium>0);assert.ok(weak.warning);assert.equal(freeAgentCareerTerms(target,low,28,400000,'BSBL').warning,undefined);
 assert.equal(freeAgentCareerTerms({...target,departure:undefined},low,18,50000,'BSBL').premium,0);
});
