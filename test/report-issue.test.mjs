import test from 'node:test';
import assert from 'node:assert/strict';
import { retainRecentClips, MAX_REPORT_BYTES } from '../src/game/reportCapture.ts';
import { handleBugReport, validateReport } from '../server/bugReportRequest.mjs';
const clip = (ms, size=100) => ({blob:new Blob([new Uint8Array(size)], {type:'video/webm'}), durationMs:ms});
test('capture buffer retains up to fifteen seconds and bounded bytes, no invalid segments',()=>{
  let list=[];
  for(let i=0;i<8;i++) list=retainRecentClips(list,clip(5000));
  assert.equal(list.length,3);
  assert.equal(list.reduce((n,x)=>n+x.durationMs,0),15000);
  list=retainRecentClips(list,clip(100,MAX_REPORT_BYTES));
  assert.equal(list.length,1);
  assert.equal(list[0].blob.size,MAX_REPORT_BYTES);
  assert.deepEqual(retainRecentClips(list,clip(7000)),list);
});
const payload = { id:'ba2a18f0-e3be-42a1-8fee-22e13a1e851f', version:'0.1.1',build:'local build',screen:'GM Office',device:'Browser',viewport:'1280x720',description:'Synthetic test report',attachments:[] };
const headers = {origin:'https://hardwoodchampions.vercel.app','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.1'};
test('report validates only selected fields and recognized media signatures',()=>{
  assert.deepEqual(validateReport({...payload, save:'not included'}),payload);
  assert.equal(validateReport({...payload,attachments:[{type:'video/webm',data:'AAAA'}]}),null);
  const data=Buffer.from([0x1a,0x45,0xdf,0xa3]).toString('base64');
  assert.ok(validateReport({...payload,attachments:[{type:'video/webm',data,durationMs:5000}]}));
  assert.equal(validateReport({...payload,attachments:[{type:'video/webm',data,durationMs:15000}]}),null);
});
test('upload only confirms a durable receipt; gated service, origin, rate limit and failures',async()=>{
  const request={method:'POST',headers,body:payload};
  let calls=0;
  const deps={enabled:true,origins:[headers.origin],hashKey:'test-secret-not-production-32-characters',store:async (report,hash)=>{ calls++;assert.deepEqual(report,payload);assert.match(hash,/^[a-f0-9]{64}$/);return 'accepted'; }};
  assert.equal((await handleBugReport(request,{...deps,enabled:false})).status,503);
  assert.equal((await handleBugReport({...request,headers:{...headers,origin:'https://untrusted.invalid'}},deps)).status,403);
  assert.equal(calls,0);
  assert.deepEqual(await handleBugReport(request,deps),{status:201,body:{receipt:payload.id}});
  assert.equal(calls,1);
  assert.equal((await handleBugReport(request,{...deps,store:async()=> 'limited'})).status,429);
  assert.equal((await handleBugReport(request,{...deps,store:async()=>{throw Error('secret');}})).status,503);
});

test('Vercel gateway uses only the report token server-side and confirms the returned receipt', async () => {
  const { default: handler } = await import('../api/report-issue.mjs');
  const keys = ['HARDWOOD_REPORT_DB_URL','HARDWOOD_REPORT_EDGE_TOKEN','HARDWOOD_REPORT_RATE_KEY','HARDWOOD_REPORT_INBOX_ENABLED'];
  const previous = Object.fromEntries(keys.map(key=>[key,process.env[key]]));
  const oldFetch=globalThis.fetch;
  const msg={};
  const res={setHeader(){},status(status){msg.status=status;return this;},json(body){msg.body=body;}};
  try {
    process.env.HARDWOOD_REPORT_DB_URL='https://test-project.supabase.co';
    process.env.HARDWOOD_REPORT_EDGE_TOKEN='f'.repeat(64);
    process.env.HARDWOOD_REPORT_RATE_KEY='temporary-test-key-not-real-secret';
    process.env.HARDWOOD_REPORT_INBOX_ENABLED='true';
    globalThis.fetch=async(url,options)=>{
      assert.equal(url,'https://test-project.supabase.co/functions/v1/hardwood-report-intake');
      assert.equal(options.headers['x-hardwood-report-token'],'f'.repeat(64));
      assert.equal(options.headers.Authorization,undefined);
      const body=JSON.parse(options.body);
      assert.deepEqual(body.report,payload);
      assert.match(body.rateKey,/^[a-f0-9]{64}$/);
      return Response.json({outcome:'accepted'});
    };
    await handler({method:'GET',headers:{}},res);
    assert.deepEqual(msg.body,{available:true});
    await handler({method:'POST',headers,body:payload},res);
    assert.deepEqual(msg,{status:201,body:{receipt:payload.id}});
    process.env.HARDWOOD_REPORT_INBOX_ENABLED='false';
    await handler({method:'POST',headers,body:payload},res);
    assert.equal(msg.status,503);
  } finally {
    globalThis.fetch=oldFetch;
    for(const key of keys) {if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}
  }
});
