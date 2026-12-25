import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {combineScoutingBands,currentScoutingEstimate}=await vite.ssrLoadModule('/src/game/scoutingEvidence.ts');
test('no report reveals nothing; independent overlapping observations tighten estimates',()=>{
  assert.equal(combineScoutingBands([]),undefined);
  const single=combineScoutingBands([{low:60,high:80}]);
  const multiple=combineScoutingBands([{low:60,high:80},{low:65,high:81},{low:64,high:79}]);
  assert.ok(multiple.high-multiple.low<single.high-single.low);
  assert.ok(multiple.confidence>single.confidence);
});
test('disagreement is expressed as reduced confidence, no exact external rating or impossible score',()=>{
  const clash=combineScoutingBands([{low:35,high:47},{low:75,high:88}]);
  assert.ok(clash.confidence<70);
  for(const rating of [25,99]) {const band=combineScoutingBands([{low:rating,high:rating}]);assert.ok(band.low>=25&&band.high<=99&&band.high>band.low);}
});
test('public ranges are fallback only, current reports narrow overlap and conflicts retain evidence',()=>{
 const prior={low:35,high:75},report={low:47,high:61};
 const before=currentScoutingEstimate([],prior);
 const after=currentScoutingEstimate([report],prior);
 assert.ok(after.high-after.low<before.high-before.low);
 assert.deepEqual(currentScoutingEstimate([{low:80,high:90}],prior),combineScoutingBands([{low:80,high:90}]));
 assert.equal(currentScoutingEstimate([]),undefined);
});

test('contradictory observations retain every band even with an extreme minority and overlapping public prior',()=>{
 const low={low:25,high:30},high={low:90,high:95};
 for(const observed of [[low,low,high],[high,high,low]]){
  const combined=combineScoutingBands(observed);assert.equal(combined.low,25);assert.equal(combined.high,95);assert.ok(combined.confidence<=30);
  assert.deepEqual(currentScoutingEstimate(observed,{low:25,high:45}),combined);
  assert.equal(combineScoutingBands(observed,1).high,98);
 }
 const agreed=combineScoutingBands([{low:45,high:68},{low:53,high:72},{low:54,high:67}]);
 assert.ok(agreed.low>45&&agreed.high<72&&agreed.high>agreed.low);
});
