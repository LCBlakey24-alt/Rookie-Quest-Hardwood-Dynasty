/** Trusted operator-only provisioning. Deliberately not an HTTP endpoint.
 * Use a separately reviewed restricted pool, NOT the normal shared server
 * or browser credentials. No raw world received from clients.
 */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function createPrivateLeagueProvisioner({enabled=false,pool,newSharedWorld,allowedAccountIds}={}){
  if(enabled!==true||typeof pool?.connect!=='function'||typeof newSharedWorld!=='function'||
    !Array.isArray(allowedAccountIds)||!allowedAccountIds.length||allowedAccountIds.some(id=>typeof id!=='string'||!uuid.test(id)))
    throw new Error('Explicit trusted private provisioner configuration required');
  const permitted=new Set(allowedAccountIds);
  return async function provision({worldId,hostId,seed,leagues}={}){
    if(!uuid.test(worldId)||!uuid.test(hostId)||!permitted.has(hostId)||!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||
      !Array.isArray(leagues)||!leagues.length||leagues.length>2||new Set(leagues).size!==leagues.length||
      leagues.some(league=>typeof league!=='string'||league.length>32))
      throw new Error('Invalid private league provisioning request');
    // Only authored balanced opening, at most two leagues in private beta.
    const state=newSharedWorld(worldId,hostId,[],seed,'balanced-v1',leagues,'calendar');
    if(state.phase!=='lobby'||state.lobby.worldId!==worldId||state.lobby.hostId!==hostId||state.lobby.revision!==0||
      state.lobby.managers.length!==1||state.lobby.managers[0].accountId!==hostId||state.lobby.managers[0].clubId||
      state.receipts.length||state.settled.length||!state.calendar)throw new Error('Invalid opening world');
    const c=await pool.connect();let begun=false,committed=false,discard;
    try{
      await c.query('BEGIN');begun=true;
      const world=await c.query('INSERT INTO hardwood_private.worlds(id,host_id,revision,engine_version,difficulty,phase,snapshot) VALUES($1,$2,0,$3,$4,$5,$6::jsonb)',
        [worldId,hostId,String(state.opening.engineVersion),state.difficulty,state.phase,JSON.stringify(state)]);
      if(world.rowCount!==1)throw new Error('World creation conflict');
      const membership=await c.query('INSERT INTO hardwood_private.memberships(world_id,account_id) VALUES($1,$2)',[worldId,hostId]);
      if(membership.rowCount!==1)throw new Error('Host membership creation conflict');
      await c.query('COMMIT');committed=true;
      return {worldId,revision:0};
    }catch(e){
      if(begun&&!committed){try{await c.query('ROLLBACK');}catch(rollback){discard=rollback;}}else discard=e;
      throw e;
    }finally{c.release(discard);}
  };
}
