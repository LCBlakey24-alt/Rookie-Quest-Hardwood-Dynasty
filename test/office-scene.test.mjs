import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {officeScene}=await vite.ssrLoadModule('/src/game/officeScene.ts');
const {OfficeSceneArt}=await vite.ssrLoadModule('/src/components/OfficeSceneArt.tsx');
const {venueAt}=await vite.ssrLoadModule('/src/game/arenaDevelopment.ts');
const {openingArena}=await vite.ssrLoadModule('/src/game/arenaOperations.ts');
const {competitions}=await vite.ssrLoadModule('/src/data/competitions.ts');
const team=competitions.BSBL.teams.find(t=>t.city==='Bristol');
const scene=(grade,support,today=28,context)=>officeScene(team,{grade,support},today,context);

test('grassroots and genuine youth context use home desk; shared and installed offices differ without changing state',()=>{
 assert.equal(scene(0).room,'home');
 assert.equal(scene(1).room,'club');
 assert.equal(scene(2).room,'club');
 assert.equal(scene(2,{office:29}).room,'club');
 assert.equal(scene(2,{office:28}).room,'regional');
 assert.equal(scene(3).room,'regional');
 assert.equal(scene(3,{office:28}).room,'executive');
 assert.equal(scene(4).room,'regional');
 assert.equal(scene(4,{office:28}).room,'executive');
 assert.equal(scene(4,undefined,28,'youth').room,'home');
 assert.equal(scene(4,{office:28},28,'youth').room,'executive');
 assert.equal(scene(99,{office:0}).room,'home');
});
test('construction does not pre-render a proposed office; actual completed state changes at exact installation day',()=>{
 const arena={...openingArena(),site:{grade:2,extraSeats:0,project:{stage:'building',target:2,delivery:'phased',deadline:42,retrofit:true,quote:{version:1,facilities:['office'],priority:'Facilities first',cost:18000,days:28,confidence:40}}}};
 const before=JSON.stringify(arena);
 const pending=venueAt(arena,team,'BSBL',41);
 assert.equal(officeScene(team,pending.site,41).room,'club');
 const installed=venueAt(arena,team,'BSBL',42);
 assert.equal(officeScene(team,installed.site,42).room,'regional');
 assert.equal(JSON.stringify(arena),before);
 assert.deepEqual(officeScene(team,JSON.parse(JSON.stringify(installed.site)),42),officeScene(team,installed.site,42));
});
test('location follows club city not venue grade, and country qualifies ambiguous cities',()=>{
 const bristol=scene(2,{office:0});
 const london=officeScene({city:'London',nation:'England'},{grade:2},0);
 const otherLondon=officeScene({city:'London',nation:'Canada'},{grade:2},0);
 assert.equal(bristol.view,'waterfront');assert.equal(london.view,'river');
 assert.equal(otherLondon.view,'neutral');
 assert.notEqual(london.seed,otherLondon.seed);
 assert.equal(scene(4,{office:28}).seed,scene(0).seed);
 assert.equal(officeScene({city:'',nation:''},undefined,0).locationLabel,'Unspecified location');
 assert.equal(bristol.locationLabel,'Bristol, England');
});
test('real art component composes each room with its own clipped location SVG, never requiring saved image data',()=>{
 for(const s of [scene(0),scene(1),scene(2,{office:0}),scene(4,{office:0})]){
   const markup=renderToStaticMarkup(createElement(OfficeSceneArt,{scene:s}));
   assert.match(markup,/data-scene-version="1"/);assert.match(markup,/data-window-view="waterfront"/);
   assert.match(markup,/clipPath/);assert.match(markup,/<img/);
   assert.match(markup,s.room==='home'?/data:image\/svg\+xml/:new RegExp('art/office/'+s.room+'\\.webp'));
 }
});

test('all shipped clubs receive a deterministic, usable scene without any saved presentation fields',()=>{
 const clubs=Object.values(competitions).flatMap(league=>league.teams);
 assert.ok(clubs.length>250);
 for(const club of clubs){
   const original=JSON.stringify(club);
   const venue={grade:2,support:{office:0}};
   const a=officeScene(club,venue,100), b=officeScene(club,venue,100);
   assert.deepEqual(a,b);
   assert.ok(a.locationLabel.includes(club.city));
   assert.equal(a.room,'regional');
   assert.ok(Number.isInteger(a.seed));
   assert.equal(JSON.stringify(club),original);
 }
});
