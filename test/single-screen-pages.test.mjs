import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const server = await createServer({ configFile:false, appType:'custom', optimizeDeps:{noDiscovery:true,include:[]}, server:{middlewareMode:true,watch:null,ws:false} });
after(()=>server.close());
const { rosterPageCapacity, pageWindow } = await server.ssrLoadModule('/src/singleScreen.ts');

test('normal-type desktop/TV chooses bounded roster capacity, accessible sizing and phone reflow never shrink content',()=>{
  assert.equal(rosterPageCapacity(1280,720,100),2);
  assert.equal(rosterPageCapacity(1920,1080,100),4);
  assert.equal(rosterPageCapacity(1366,768,100),2);
  assert.equal(rosterPageCapacity(915,412,100),0); // landscape mobile work is a separate follow-up
  assert.equal(rosterPageCapacity(390,844,100),0);
  for (const scale of [125,150,200]) assert.equal(rosterPageCapacity(1920,1080,scale),0);
});
test('every player belongs to exactly one bounded page, even after a filter, roster change, or resize',()=>{
  for(const size of [2,4,6])for(const total of [0,1,5,12,14,20]){
    const {count}=pageWindow(total,0,size), indices=[];
    for(let page=0;page<count;page++){
      const {start,end}=pageWindow(total,page,size);
      assert.ok(end-start<=size);
      for(let index=start;index<end;index++)indices.push(index);
    }
    assert.deepEqual(indices,Array.from({length:total},(_,i)=>i));
  }
  assert.deepEqual(pageWindow(2,8,6),{page:0,count:1,start:0,end:2});
  assert.deepEqual(pageWindow(14,-1,6),{page:0,count:3,start:0,end:6});
  assert.deepEqual(pageWindow(14,2,6),{page:2,count:3,start:12,end:14});
});
