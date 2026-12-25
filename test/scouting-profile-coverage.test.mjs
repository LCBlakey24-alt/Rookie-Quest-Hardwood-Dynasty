import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
const vite=await createServer({appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {DirectoryPlayerProfile}=await vite.ssrLoadModule('/src/components/WorldPlayerDirectory.tsx');
const {createEmptyCareerHistory}=await vite.ssrLoadModule('/src/types/careerSave.ts');
const {teams}=await vite.ssrLoadModule('/src/data/teams.ts');
const {observeAttributes, fullAttributeKeys}=await vite.ssrLoadModule('/src/game/scoutingAttributes.ts');
const team=teams[0],rival=teams[1],player={...rival.roster[0],overall:45,role:'Depth',age:19};
const row={player,team:rival,league:'BSBL'};
const history=createEmptyCareerHistory(),clock={season:1,day:1,clubGamesPlayed:0};
const render=(state=history)=>renderToStaticMarkup(createElement(DirectoryPlayerProfile,{row,context:{team,clubs:teams,history:state,clock,round:1},publicGames:{season:1,league:[],playoffs:[]},recruitment:{history:state,onShortlist(){},onReport(){}}}));
const old={id:'trip',clubId:team.id,season:1,scoutId:'scout',scout:'Scout',country:rival.nation,weeks:2,startDay:1,dueDay:15,completedDay:15,wages:0,travel:0,quality:80,
 findings:[{playerId:player.id,clubId:rival.id,low:65,high:83}]};
test('older regional confidence is separate from actual coverage and old findings do not fabricate attributes',()=>{
 const markup=render({...history,regionalScouting:[old]});
 assert.match(markup,/82% estimate confidence/);
 assert.match(markup,/0 of 48 individual attributes/);
 assert.match(markup,/Older regional report recorded only an overall estimate/);
 assert.match(markup,/Left-hand handling<\/dt><dd>Unknown/);
 assert.match(markup,/Left corner three<\/dt><dd>Unknown/);
 assert.match(markup,/Plan commitment<\/dt><dd>Unknown/);
});
test('recorded attributes are current, old named values are stale and unscouted other fields remain unknown',()=>{
 const stored={...history,recruitmentReports:[{playerId:player.id,focus:'Spacing',author:'Scout',season:0,gamesPlayed:2,bands:[{skill:'corner',low:30,high:40}]}]};
 assert.match(render(stored),/30–40 \(Season 0 · stale\)/);
 assert.match(render(stored),/0 of 48 individual attributes/);
 const attributes=observeAttributes(player,fullAttributeKeys,8,'recorded');
 const updated=render({...stored,regionalScouting:[{...old,findings:[{...old.findings[0],attributes}]}]});
 assert.match(updated,/48 of 48 individual attributes/);
 assert.doesNotMatch(updated,/Left-hand handling<\/dt><dd>Unknown/);
 assert.doesNotMatch(updated,/Left corner three<\/dt><dd>Unknown/);
 assert.doesNotMatch(updated,/Plan commitment<\/dt><dd>Unknown/);
});
