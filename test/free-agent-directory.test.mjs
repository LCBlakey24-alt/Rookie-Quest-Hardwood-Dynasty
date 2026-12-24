import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {freeAgentDirectoryRows,freeAgentEvidence}=await vite.ssrLoadModule('/src/game/freeAgentDirectory.ts');
const {FreeAgentsScreen}=await vite.ssrLoadModule('/src/components/FreeAgentsScreen.tsx');
const {teams}=await vite.ssrLoadModule('/src/data/teams.ts');
const {createEmptyCareerHistory}=await vite.ssrLoadModule('/src/types/careerSave.ts');
const team=teams[0],clock={season:2,day:2,clubGamesPlayed:3};
const market=['Zed','Abel','Brian','Cora'].map((name,i)=>({player:{...teams[1].roster[i],id:'free'+i,name,age:19+i*3,position:i%2?'C':'PG',
 overall:95-i*15,archetype:'Hidden style '+i}}));
const full={...createEmptyCareerHistory(),recruitmentReports:[
 {playerId:'free0',focus:'Spacing',author:'Scout',season:2,gamesPlayed:3,bands:[{skill:'corner',low:70,high:90}],background:{role:'Observed wing',confidence:'tentative'}},
 {playerId:'free1',focus:'Creation',author:'Scout',season:2,gamesPlayed:3,bands:[{skill:'pass',low:55,high:70},{skill:'handle',low:60,high:77}],background:{role:'Observed creator',confidence:'moderate'}},
 {playerId:'free1',focus:'Creation',author:'Scout',season:2,gamesPlayed:2,bands:[{skill:'pass',low:55,high:70}]},
 {playerId:'free2',focus:'Spacing',author:'Scout',season:1,gamesPlayed:3,bands:[{skill:'corner',low:70,high:90}],background:{role:'Old style',confidence:'tentative'}},
 {playerId:'free3',focus:'Creation',author:'Scout',season:2,gamesPlayed:3,bands:[{skill:'pass',low:55,high:70}],requestedAt:clock,background:{role:'Pending style',confidence:'tentative'}},
]};
const filters={query:'',position:'All',sort:'name'};
const rows=override=>freeAgentDirectoryRows({market,history:full,team,clock,filters:{...filters,...override}}).map(({entry})=>entry.player.name);
test('free agent directory combines filters and sorts actual unique current attributes, not private quality',()=>{
 assert.deepEqual(rows({sort:'scouted'}),['Abel','Zed','Brian','Cora']);
 assert.deepEqual(rows({minAge:20,maxAge:28,position:'C'}),['Abel','Cora']);
 assert.deepEqual(rows({style:'Observed creator'}),['Abel']);
 assert.deepEqual(rows({style:'unknown',sort:'age'}),['Brian','Cora']);
 assert.deepEqual(rows({style:'Hidden style 0'}),[]);
 assert.equal(freeAgentEvidence(full,team.id,'free1',clock).coverage,2);
 assert.equal(freeAgentEvidence(full,team.id,'free3',clock).coverage,0);
 const html=renderToStaticMarkup(createElement(FreeAgentsScreen,{market,team,history:[],matchInProgress:false,decisions:[],
 recruitment:{history:full,clock,onShortlist(){},onReport(){}},onOpenOffers(){}}));
 assert.match(html,/Most scouted to least/);assert.match(html,/Minimum age/);assert.match(html,/Scouted playing style/);
 assert.doesNotMatch(html,/Hidden style|Pending style|Old style/);
});

test('affordability uses existing registration limits and does not alter the unfiltered pool',()=>{
 const fullRoster={...team,roster:Array.from({length:14},(_,i)=>({...team.roster[i%team.roster.length],id:'active-'+i}))};
 const args={market,history:full,team:fullRoster,clock,filters};
 assert.equal(freeAgentDirectoryRows(args).length,market.length);
 assert.equal(freeAgentDirectoryRows({...args,filters:{...filters,affordableOnly:true}}).length,0);
});
