import assert from 'node:assert/strict';
import {test} from 'node:test';
import {formatLeagueInvite,decodeLeagueInvite} from '../src/game/sharedLeagueInvite.mjs';
const world='00000000-0000-4000-8000-000000000001',token='A'.repeat(43);
test('single versioned invitation round trips without separately entering a world ID',()=>{
 const code=formatLeagueInvite(world,token);assert.equal(code.length,84);
 assert.deepEqual(decodeLeagueInvite(code),{worldId:world,token});
 assert.deepEqual(decodeLeagueInvite('  '+code+' '),{worldId:world,token});
 // A selected campaign is not the authority over the ID encoded in the new code.
 assert.deepEqual(decodeLeagueInvite(code,'00000000-0000-4000-8000-000000000002'),{worldId:world,token});
});
test('legacy pair supported; malformed, URL and oversized codes fail without network access',()=>{
 assert.deepEqual(decodeLeagueInvite(token,world),{worldId:world,token});
 for(const code of [token,'HC2.'+world+'.'+token,'HC1.'+world+'.'+token+'.x','https://example.invalid/'+token,'A'.repeat(101),'HC1.'+world+'.'+token.slice(1)])assert.equal(decodeLeagueInvite(code),null);
 assert.throws(()=>formatLeagueInvite('wrong',token));
});
