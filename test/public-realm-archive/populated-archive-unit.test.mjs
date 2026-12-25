import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveQuery,connectorArchiveSQL,manifestSQL,normalizedManifest,restoreDisposableArchive,verifiedCiphertext} from './populated-archive-core.mjs';
const digest='0'.repeat(64),ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
const manifest=Object.fromEntries(['worlds','memberships','invites','action_receipts','fixture_settlements','admission_slots'].map(name=>[name,{count:1,sha256:digest}]));
const ownerPublicKey='-----BEGIN PGP PUBLIC KEY BLOCK-----\nZmFrZQ==\n-----END PGP PUBLIC KEY BLOCK-----';
test('only fixed public relations, referenced identity check and separate admission digest',()=>{
 const opts={ownerPublicKey,expectedSyntheticIds:ids,expectedManifest:manifest};
 const q=archiveQuery(opts);assert.equal(q.params.length,4);
 for(const sql of [q.sql,connectorArchiveSQL(opts),manifestSQL]){
  assert.doesNotMatch(sql,/hardwood_private|hc_career_checkpoints/);
  assert.match(sql,/hardwood_public_admissions\.slots/);
  assert.match(sql,/hardwood_public_beta\.fixture_settlements/);
 }
 assert.match(q.sql,/count\(\*\) FROM auth.users WHERE id=ANY/);
 assert.match(q.sql,/pgp_pub_encrypt/);
 assert.throws(()=>archiveQuery({...opts,expectedSyntheticIds:[ids[0],ids[0]]}),/verification failed/);
 assert.throws(()=>archiveQuery({...opts,ownerPublicKey:ownerPublicKey.replace('PUBLIC','PRIVATE')}),/verification failed/);
 assert.throws(()=>normalizedManifest({...manifest,admission_slots:undefined}),/verification failed/);
 assert.throws(()=>verifiedCiphertext({status:'identity-mismatch'},manifest),/verification failed/);
});
test('rejects foreign/hosted destination before SQL even with valid empty bundle',async()=>{
 const zero=Object.fromEntries(Object.keys(manifest).map(k=>[k,{count:0,sha256:digest}]));
 const payload=JSON.stringify({format:'hardwood-public-populated-synthetic-archive-v1',syntheticAuthIds:ids,manifest:zero,tables:Object.fromEntries(Object.keys(zero).map(k=>[k,[]]))});
 await assert.rejects(restoreDisposableArchive({client:{connectionParameters:{host:'hosted.invalid'},query:()=>assert.fail('no SQL')},plaintext:payload,expectedSyntheticIds:ids,expectedManifest:zero}),/verification failed/);
});
