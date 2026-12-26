import {validHostedLeagueMetadata,hostedWorldCapacity} from '../src/game/hostedLeaguePolicy.mjs';
/** Server-only transaction adapter for a node-postgres-compatible Pool. The caller
 * supplies a private server pool; no driver, connection string or listener is created.
 * Use the accompanying least-privilege migration only after isolated DB validation. */
import {isDeepStrictEqual} from 'node:util';

const CACHE_SIZE=128;
const actionIdPattern=/^[A-Za-z0-9_-]{1,128}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const key=(...parts)=>JSON.stringify(parts);
const asJson=value=>JSON.parse(JSON.stringify(value));
const rev=value=>{const n=Number(value);if(!Number.isSafeInteger(n)||n<0)throw new Error('Invalid persisted revision');return n;};
function equal(a,b,message){if(!isDeepStrictEqual(asJson(a),asJson(b)))throw new Error(message);}
function keyed(items,getKey){const map=new Map();for(const item of items){const k=getKey(item);if(map.has(k))throw new Error('Duplicate mirror key');map.set(k,item);}return map;}
const one=result=>{if(result.rowCount!==1)throw new Error('Shared world write conflict');};
const memberKey=m=>m.account_id;
const receiptKey=r=>key(r.account_id,r.action_id);
const fixtureKey=f=>key(f.season,f.league,f.fixture_id);
const inviteKey=i=>i.hash;
const membersOf=s=>s.lobby.managers.map(m=>({account_id:m.accountId,club_id:m.clubId??null}));
const receiptsOf=s=>s.receipts.map(r=>({account_id:r.actorId,action_id:r.actionId,signature:r.signature}));
const fixturesOf=s=>s.settled.map(f=>({season:s.opening.season,league:f.fixture.league,fixture_id:f.fixture.game.id,result:asJson(f)}));
const byKeyEqual=(left,right,getKey,message)=>{
 const a=keyed(left,getKey),b=keyed(right,getKey);
 if(a.size!==b.size)throw new Error(message);
 for(const [k,v] of a){if(!b.has(k))throw new Error(message);equal(v,b.get(k),message);}
};
function validState(s,id){
 if(!s||s.version!==1||s.lobby?.worldId!==id||!uuid.test(s.lobby.hostId)||!Number.isSafeInteger(s.lobby.revision)||s.lobby.revision<0)throw new Error('Invalid world snapshot');
 if(s.hostedLeague!==undefined&&(!validHostedLeagueMetadata(s.hostedLeague,s.opening)||s.lobby.managers.length>hostedWorldCapacity(s)))throw new Error('Invalid hosted league scope or capacity');
 const members=membersOf(s);
 if(members.some(m=>!uuid.test(m.account_id))||!members.some(m=>m.account_id===s.lobby.hostId))throw new Error('Invalid world members');
 keyed(members,memberKey);keyed(members.filter(m=>m.club_id!==null),m=>m.club_id);
 if(s.receiptPolicy!==undefined&&s.receiptPolicy!=='ledger-v1')throw new Error('Unknown action receipt policy');
 if(!Array.isArray(s.receipts)||s.receipts.length>(s.receiptPolicy==='ledger-v1'?CACHE_SIZE:1024))throw new Error('Invalid action receipt cache');
 const memberIds=new Set(members.map(m=>m.account_id));
 if(s.receipts.some(r=>!memberIds.has(r.actorId)||typeof r.actionId!=='string'||!actionIdPattern.test(r.actionId)||typeof r.signature!=='string'||r.signature.length>16384))throw new Error('Invalid action receipt');
 keyed(receiptsOf(s),receiptKey);keyed(fixturesOf(s),fixtureKey);
 const timer=s.timedDays;
 if(timer!==undefined){
  if(!s.calendar||!Number.isSafeInteger(timer.minutes)||timer.minutes<5||timer.minutes>60||
   (s.phase==='match'?(!Number.isSafeInteger(timer.deadlineAt)||timer.deadlineAt<0):timer.deadlineAt!==null))throw new Error('Invalid timed-day state');
  if(timer.lastAdvance){
   const a=timer.lastAdvance;
   if(!Number.isSafeInteger(a.day)||!Number.isSafeInteger(a.deadlineAt)||a.deadlineAt<0||!Number.isSafeInteger(a.advancedAt)||a.advancedAt<0||
    !['all-ready','deadline'].includes(a.reason)||(a.reason==='deadline'?a.advancedAt<a.deadlineAt:a.advancedAt>=a.deadlineAt)||
    (s.phase==='match'?a.day!==s.calendar.day-1:a.day!==s.calendar.day)||s.phase==='lobby')throw new Error('Invalid timed-day advance receipt');
  }
 }
 // Older private manual snapshots omit nextStepAt. Automatic due identity
 // is persisted only for an actually playing fixture.
 if(s.headsUp!==undefined){
  if(!Array.isArray(s.headsUp)||s.headsUp.length>16)throw new Error('Invalid live fixture snapshot');
  keyed(s.headsUp,f=>f.key);
  for(const f of s.headsUp){
   if(typeof f.key!=='string'||!['waiting','playing','paused','complete'].includes(f.phase))throw new Error('Invalid live fixture identity');
   if(f.nextStepAt!==undefined&&(f.phase==='playing'?(!Number.isSafeInteger(f.nextStepAt)||!Number.isSafeInteger(f.lastStepAt)||f.nextStepAt!==f.lastStepAt+4000):f.nextStepAt!==null))throw new Error('Invalid fixture clock');
  }
 }
 const claimed=new Set(members.map(m=>m.club_id).filter(Boolean));
 const messages=s.managerMessages??[],blocks=s.managerBlocks??[];
 const participants=(a,b)=>a!==b&&claimed.has(a)&&claimed.has(b);
 if(!Array.isArray(messages)||messages.length>256||!Array.isArray(blocks)||blocks.length>240||(s.phase==='lobby'&&(messages.length||blocks.length)))throw new Error('Invalid private contact snapshot');
 keyed(messages,m=>m.id);keyed(blocks,b=>key(b.byClubId,b.blockedClubId));
 for(const m of messages)if(!participants(m.fromClubId,m.toClubId)||!/^message-[1-9][0-9]*$/.test(m.id)||Number(m.id.slice(8))>s.lobby.revision||!['phone','email'].includes(m.channel)||typeof m.text!=='string'||!m.text||m.text.length>500||(m.day!==null&&!Number.isSafeInteger(m.day)))throw new Error('Invalid private message');
 for(const b of blocks)if(!participants(b.byClubId,b.blockedClubId))throw new Error('Invalid manager block');
}
const dates=i=>({hash:i.token_hash,expiresAt:new Date(i.expires_at).getTime(),...(i.redeemed_by?{redeemedBy:i.redeemed_by,redeemedAt:new Date(i.redeemed_at).getTime()}: {})});
function validInvites(invites){
 keyed(invites,inviteKey);
 for(const i of invites){if(!/^[a-f0-9]{64}$/.test(i.hash)||!Number.isSafeInteger(i.expiresAt)||i.expiresAt<=0||((i.redeemedBy!==undefined)!==(i.redeemedAt!==undefined))||(i.redeemedBy!==undefined&&(!uuid.test(i.redeemedBy)||!Number.isSafeInteger(i.redeemedAt)||i.redeemedAt>=i.expiresAt)))throw new Error('Invalid invitation mirror');}
}

export function createSharedLeaguePostgresStore(pool){
 if(typeof pool?.connect!=='function')throw new Error('Server PostgreSQL pool required');
 return {async transact(worldId,callback,lookup){
  if(!uuid.test(worldId)||typeof callback!=='function'||(lookup!==undefined&&(!uuid.test(lookup.actorId)||typeof lookup.actionId!=='string'||!actionIdPattern.test(lookup.actionId))))throw new Error('Invalid transaction request');
  const c=await pool.connect();let begun=false,committed=false,discard;
  try{
   await c.query('BEGIN');begun=true;
   const rows=await c.query('SELECT id, host_id, revision, engine_version, difficulty, phase, snapshot FROM hardwood_private.worlds WHERE id=$1 FOR UPDATE',[worldId]);
   if(rows.rows.length>1)throw new Error('Duplicate world');
   const row=rows.rows[0];
   if(!row){const result=callback(undefined);if(!result||typeof result.then==='function'||!Object.hasOwn(result,'response'))throw new Error('Synchronous transaction callback required');if(result.next)throw new Error('World creation must use a separate trusted operation');await c.query('COMMIT');committed=true;return result.response;}
   const current=row.snapshot;
   validState(current,worldId);
   if(rev(row.revision)!==current.lobby.revision||row.host_id!==current.lobby.hostId||row.engine_version!==String(current.opening.engineVersion)||row.difficulty!==current.difficulty||row.phase!==current.phase)throw new Error('World projection mismatch');
   const memberRows=(await c.query('SELECT account_id, club_id FROM hardwood_private.memberships WHERE world_id=$1',[worldId])).rows;
   const inviteRows=(await c.query('SELECT token_hash, expires_at, redeemed_by, redeemed_at FROM hardwood_private.invites WHERE world_id=$1',[worldId])).rows;
   const bounded=current.receiptPolicy==='ledger-v1';
   // Validate the full legacy mirror before the first bounded commit; after
   // migration, check only the bounded tail against the immutable ledger.
   const receiptRows=(await c.query('SELECT account_id, action_id, signature, revision FROM hardwood_private.action_receipts WHERE world_id=$1'+(bounded?' ORDER BY revision DESC, account_id, action_id LIMIT 128':''),[worldId])).rows;
   const lookupRows=lookup?(await c.query('SELECT account_id, action_id, signature, revision FROM hardwood_private.action_receipts WHERE world_id=$1 AND account_id=$2 AND action_id=$3',[worldId,lookup.actorId,lookup.actionId])).rows:[];
   if(lookupRows.length>1||lookupRows.some(r=>r.account_id!==lookup.actorId||r.action_id!==lookup.actionId||rev(r.revision)>current.lobby.revision||typeof r.signature!=='string'))throw new Error('Action receipt lookup mismatch');
   const receiptAuthority=lookup?{...lookup,receipt:lookupRows.length?{actorId:lookupRows[0].account_id,actionId:lookupRows[0].action_id,signature:lookupRows[0].signature}:null}:undefined;
   const fixtureRows=(await c.query('SELECT season, league, fixture_id, result FROM hardwood_private.fixture_settlements WHERE world_id=$1',[worldId])).rows;
   byKeyEqual(memberRows,membersOf(current),memberKey,'Membership projection mismatch');
   if(receiptRows.some(r=>rev(r.revision)>current.lobby.revision))throw new Error('Receipt revision ahead of world');
   const sortedReceipts=[...receiptRows].sort((a,b)=>rev(a.revision)-rev(b.revision));
   if(new Set(sortedReceipts.map(r=>rev(r.revision))).size!==sortedReceipts.length)throw new Error('Receipt revisions are not unique');
   equal(sortedReceipts.map(({account_id,action_id,signature})=>({account_id,action_id,signature})),receiptsOf(current),'Receipt projection mismatch');
   byKeyEqual(fixtureRows,fixturesOf(current),fixtureKey,'Settlement projection mismatch');
   const invites=inviteRows.map(dates);validInvites(invites);
   const outcome=callback(structuredClone({state:current,invites,...(receiptAuthority?{receiptAuthority}:{})}));
   if(!outcome||typeof outcome.then==='function'||!Object.hasOwn(outcome,'response'))throw new Error('Synchronous transaction callback required');
   if(outcome.next){
    const next=outcome.next.state, nextInvites=outcome.next.invites;
    validState(next,worldId);validInvites(nextInvites);
    if(next.lobby.revision!==current.lobby.revision+1||next.lobby.hostId!==current.lobby.hostId||next.seed!==current.seed)throw new Error('Invalid next world revision or identity');
    equal(next.opening,current.opening,'Cannot change immutable opening');
    equal(next.hostedLeague??null,current.hostedLeague??null,'Cannot change hosted league visibility or scope');
    if(current.phase!=='lobby'){
     if(current.timedDays?.minutes!==next.timedDays?.minutes)throw new Error('Cannot change started world timing');
     if(current.timedDays){
      const advancing=next.phase!==current.phase||next.calendar?.day!==current.calendar?.day;
      if(!advancing)equal(next.timedDays,current.timedDays,'Cannot change current deadline');
      else {
       const receipt=next.timedDays.lastAdvance;
       if(!receipt||receipt.day!==current.calendar.day||receipt.deadlineAt!==current.timedDays.deadlineAt||
        (next.phase==='match'&&(next.calendar.day!==current.calendar.day+1||next.timedDays.deadlineAt!==receipt.advancedAt+next.timedDays.minutes*60_000))||
        (next.phase==='complete'&&(current.calendar.day!==current.calendar.lastDay||next.calendar.day!==current.calendar.day)))throw new Error('Invalid timed-day transition');
      }
     }
    }
    // Private messages travel in the existing locked, server-only snapshot.
    // Old messages are immutable; a trusted adapter may append at most one.
    const oldMessages=current.managerMessages??[],newMessages=next.managerMessages??[];
    equal(newMessages.slice(0,oldMessages.length),oldMessages,'Cannot rewrite private messages');
    if(newMessages.length>oldMessages.length+1)throw new Error('Cannot append multiple private messages');
    if(newMessages.length>oldMessages.length&&newMessages.at(-1).id!=='message-'+next.lobby.revision)throw new Error('Private message revision mismatch');
    const oldMembers=keyed(memberRows,memberKey), newMembers=keyed(membersOf(next),memberKey);
    for(const old of oldMembers.values())if(!newMembers.has(memberKey(old)))throw new Error('Membership removal not supported');
    // Club-based message privacy depends on fixed ownership after the lobby.
    // Future manager replacement needs an explicit account-bound migration.
    if(current.phase!=='lobby')byKeyEqual([...newMembers.values()],[...oldMembers.values()],memberKey,'Cannot change started world ownership');
    for(const m of newMembers.values()){
     const old=oldMembers.get(memberKey(m));
     if(!old)one(await c.query('INSERT INTO hardwood_private.memberships(world_id,account_id,club_id) VALUES($1,$2,$3)',[worldId,m.account_id,m.club_id]));
     else if(old.club_id!==m.club_id)one(await c.query('UPDATE hardwood_private.memberships SET club_id=$3 WHERE world_id=$1 AND account_id=$2',[worldId,m.account_id,m.club_id]));
    }
    const oldInvites=keyed(invites,inviteKey), newInvites=keyed(nextInvites,inviteKey);
    for(const old of oldInvites.values()){
     const i=newInvites.get(old.hash);
     if(!i){if(old.redeemedBy)throw new Error('Cannot remove redeemed invite');one(await c.query('DELETE FROM hardwood_private.invites WHERE world_id=$1 AND token_hash=$2 AND redeemed_by IS NULL',[worldId,old.hash]));}
     else {if(i.expiresAt!==old.expiresAt||old.redeemedBy&&(i.redeemedBy!==old.redeemedBy||i.redeemedAt!==old.redeemedAt))throw new Error('Cannot rewrite invite');
      if(!old.redeemedBy&&i.redeemedBy)one(await c.query('UPDATE hardwood_private.invites SET redeemed_by=$3, redeemed_at=$4 WHERE world_id=$1 AND token_hash=$2 AND redeemed_by IS NULL',[worldId,i.hash,i.redeemedBy,new Date(i.redeemedAt)]));}
    }
    for(const i of newInvites.values())if(!oldInvites.has(i.hash)){
     if(i.redeemedBy)throw new Error('New invite cannot already be redeemed');
     one(await c.query('INSERT INTO hardwood_private.invites(world_id,token_hash,expires_at) VALUES($1,$2,$3)',[worldId,i.hash,new Date(i.expiresAt)]));
    }
    const oldReceipts=receiptsOf(current),newReceipts=receiptsOf(next);
    if(bounded&&next.receiptPolicy!=='ledger-v1')throw new Error('Cannot downgrade receipt policy');
    if(isDeepStrictEqual(oldReceipts,newReceipts)){
     if(next.receiptPolicy!==current.receiptPolicy)throw new Error('Cannot change receipt policy without a new action');
    }else{
     // All new actions come from the authenticated request's exact lookup.
     // A cached/evicted action cannot be reinserted even by a faulty callback.
     const appended=newReceipts.at(-1);
     if(!lookup||receiptAuthority.receipt||!appended||appended.account_id!==lookup.actorId||appended.action_id!==lookup.actionId||next.receiptPolicy!=='ledger-v1')throw new Error('Invalid action receipt append');
     equal(newReceipts,[...oldReceipts,appended].slice(-CACHE_SIZE),'Cannot rewrite action receipt cache');
     one(await c.query('INSERT INTO hardwood_private.action_receipts(world_id,account_id,action_id,signature,revision) VALUES($1,$2,$3,$4,$5)',[worldId,appended.account_id,appended.action_id,appended.signature,next.lobby.revision]));
    }
    const oldFixtures=keyed(fixturesOf(current),fixtureKey),newFixtures=keyed(fixturesOf(next),fixtureKey);
    for(const old of oldFixtures.values())equal(newFixtures.get(fixtureKey(old))??null,old,'Cannot rewrite settlement');
    for(const f of newFixtures.values())if(!oldFixtures.has(fixtureKey(f)))one(await c.query('INSERT INTO hardwood_private.fixture_settlements(world_id,season,league,fixture_id,result) VALUES($1,$2,$3,$4,$5::jsonb)',[worldId,f.season,f.league,f.fixture_id,JSON.stringify(f.result)]));
    one(await c.query('UPDATE hardwood_private.worlds SET revision=$2, engine_version=$3, difficulty=$4, phase=$5, snapshot=$6::jsonb WHERE id=$1 AND revision=$7',[worldId,next.lobby.revision,String(next.opening.engineVersion),next.difficulty,next.phase,JSON.stringify(next),current.lobby.revision]));
   }
   await c.query('COMMIT');committed=true;return outcome.response;
  }catch(error){
   if(begun&&!committed){try{await c.query('ROLLBACK');}catch(rollbackError){discard=rollbackError;}}
   else discard=error;
   throw error;
  }finally{c.release(discard);}
 }};
}
