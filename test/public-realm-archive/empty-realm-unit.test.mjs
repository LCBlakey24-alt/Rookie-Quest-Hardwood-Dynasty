import assert from 'node:assert/strict';
import {test} from 'node:test';
import {emptyDigest,emptyManifestSQL,catalogSQL,presenceSQL,firstInstallSQL,declarations,installDisposableEmptyRealm} from './empty-realm.mjs';
test('initial empty archive is separately scoped to five campaign tables and one admission-hash manifest',()=>{
 assert.equal(emptyDigest,'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
 assert.equal(Object.keys(declarations).length,2);
 for(const q of [emptyManifestSQL,catalogSQL,presenceSQL]){assert.doesNotMatch(q,/hardwood_private|hc_career_checkpoints|auth\.users/)}
 assert.match(emptyManifestSQL,/hardwood_public_beta\.fixture_settlements/);assert.match(emptyManifestSQL,/hardwood_public_admissions\.slots/);
 assert.match(firstInstallSQL,/^BEGIN;/);assert.match(firstInstallSQL,/COMMIT;$/);
 assert.doesNotMatch(firstInstallSQL,/DROP\s+(SCHEMA|TABLE)|TRUNCATE|ALTER\s+TABLE\s+hardwood_private/i);
});
test('offline restore helper rejects non-disposable connection before issuing any SQL',async()=>{
 const c={connectionParameters:{host:'hosted.invalid',database:'postgres',port:5432,ssl:true},async query(){assert.fail('must not run SQL')}};
 await assert.rejects(installDisposableEmptyRealm(c),/verification failed/);
});
