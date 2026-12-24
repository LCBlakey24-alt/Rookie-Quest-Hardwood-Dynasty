import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {teams}=await vite.ssrLoadModule('/src/data/teams.ts');
const {rematchAdvice}=await vite.ssrLoadModule('/src/game/rematchAdvice.ts');
const [team,opponent,other]=teams;
const score={homeTeamId:opponent.id,awayTeamId:team.id,homeScore:83,awayScore:76,winnerTeamId:opponent.id};
test('no meeting means no invented opponent report; archival score is correct and explicitly limited',()=>{
 const args={team,opponent,season:3,games:[],archive:[]};
 assert.equal(rematchAdvice(args),undefined);
 const report=rematchAdvice({...args,archive:[{seasonNumber:2,regularSeasonResults:[score],playoffResults:[]}]});
 assert.equal(report.score,'76–83');assert.equal(report.season,2);assert.equal(report.archiveOnly,true);
 assert.ok(report.notes.every(n=>n.message.includes('Only the previous score')));
 assert.equal(rematchAdvice({...args,opponent:other,games:[score]}),undefined);
});
