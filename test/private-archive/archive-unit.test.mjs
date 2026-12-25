import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {archiveQuery,connectorArchiveSQL,verifiedCiphertext,normalizedManifest,restoreDisposableArchive} from './archive-core.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const original=Object.fromEntries(['worlds','memberships','invites','action_receipts','fixture_settlements'].map(k=>[k,{count:0,sha256:sha('')}]));
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
// Syntactically shaped only; cryptographic validation is the native PG test.
const armor='-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nZW5jcnlwdGlvbiB0ZXN0\n-----END PGP PUBLIC KEY BLOCK-----\n';
const opts={ownerPublicKey:armor,expectedSyntheticIds:ids,expectedManifest:original};
test('archive query is exact, parameterized, ciphertext-only and fails closed on identity/key/manifest inputs',()=>{
 const q=archiveQuery(opts);
 assert.equal(q.params.length,4);
 assert.ok(q.sql.includes('extensions.pgp_pub_encrypt')&&q.sql.includes("cipher-algo=aes256,compress-algo=1"));
 assert.ok(q.sql.includes('WHERE ok AND manifest=$3::jsonb'));
 const sql=connectorArchiveSQL(opts);
 assert.ok(!/\$[1-4]\b/.test(sql));
 assert.ok(!sql.includes(armor));
 assert.equal((sql.match(/FROM hardwood_private\./g)||[]).length,8); // 5 aggregates + 3 FK checks
 assert.ok(!/CREATE EXTENSION|INSERT INTO|UPDATE hardwood_private|DELETE FROM|COPY /i.test(sql));
 assert.throws(()=>archiveQuery({...opts,ownerPublicKey:armor.replaceAll('PUBLIC','PRIVATE')}),/verification failed/);
 assert.throws(()=>archiveQuery({...opts,expectedSyntheticIds:[ids[0],ids[0]]}),/verification failed/);
 assert.throws(()=>archiveQuery({...opts,expectedSyntheticIds:["'; DROP TABLE accounts; --"]}),/verification failed/);
 assert.throws(()=>archiveQuery({...opts,expectedManifest:{...original,unexpected:{count:0,sha256:sha('')}}}),/verification failed/);
 assert.throws(()=>archiveQuery({...opts,maxCiphertextBytes:2000000}),/verification failed/);
 assert.deepEqual(normalizedManifest(original),original);
});
test('transport digest/length, exact manifest and truncation guard',()=>{
 const bytes=Buffer.from('only synthetic ciphertext'),valid={status:'ok',manifest:original,ciphertext_base64:bytes.toString('base64'),ciphertext_bytes:bytes.length,ciphertext_sha256:sha(bytes)};
 assert.equal(sha(verifiedCiphertext(valid,original)),sha(bytes));
 for(const change of [{status:'identity-mismatch'},{ciphertext_sha256:'0'.repeat(64)},{ciphertext_bytes:1},{ciphertext_base64:valid.ciphertext_base64.slice(0,-4)},{manifest:{...original,worlds:{...original.worlds,count:1}}}]){
  assert.throws(()=>verifiedCiphertext({...valid,...change},original),/verification failed/);
 }
});
test('disposable restore refuses unknown columns, wrong synthetic identities and hosted destination before any query',async()=>{
 const tables=Object.fromEntries(Object.keys(original).map(k=>[k,[]]));
 const bundle={format:'hardwood-private-archive-v1',syntheticAuthIds:ids,manifest:original,tables};
 let calls=0;
 const client={connectionParameters:{host:'remote.invalid',database:'hardwood_archive_restore_ci',ssl:true},async query(){calls++;throw Error('Unexpected query')}};
 for(const b of [bundle,{...bundle,syntheticAuthIds:[ids[0]]},{...bundle,tables:{...tables,auth:[]}}]){
  await assert.rejects(restoreDisposableArchive({client,plaintext:JSON.stringify(b),expectedSyntheticIds:ids,expectedManifest:original}),/verification failed/);
 }
 assert.equal(calls,0);
});
