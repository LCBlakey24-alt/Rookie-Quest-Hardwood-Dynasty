import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

test('tutorial chapters cover actual GM destinations, not future-only modes', async () => {
  const server=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
  try {
    const {topicsForLeague,walkthrough,chapterForScreen}=await server.ssrLoadModule('/src/game/careerGuide.ts');
    const app=await readFile('src/App.tsx','utf8');
    const groups=app.slice(app.indexOf('const navGroups = ['),app.indexOf('const DEFAULT_TEAM_ID'));
    const screens=[...groups.matchAll(/label: '([^']+)'/g)].map(m=>m[1]);
    const all=topicsForLeague(true,true), british=topicsForLeague(false), nabl=topicsForLeague(true), apl=topicsForLeague(false,true);
    assert.equal(new Set(all.map(t=>t.title)).size,all.length);
    assert.equal(walkthrough.length,7);
    assert.ok(walkthrough.every(t=>t.description.trim()&&t.next.trim()));
    assert.deepEqual(new Set(all.flatMap(t=>t.screen?[t.screen]:[])),new Set(screens));
    assert.ok(!british.some(t=>t.nablOnly||t.aplCupOnly));
    assert.ok(!nabl.some(t=>t.aplCupOnly));
    assert.ok(!apl.some(t=>t.nablOnly));
    assert.ok(apl.some(t=>t.screen==='Argentine cup'));
    assert.ok(british.every(t=>t.description.trim()&&t.next.trim()));
    for(const screen of screens)assert.equal(all[chapterForScreen(screen,all)].screen,screen);
    assert.equal(chapterForScreen('Landing',all),-1);
  } finally { await server.close(); }
});
