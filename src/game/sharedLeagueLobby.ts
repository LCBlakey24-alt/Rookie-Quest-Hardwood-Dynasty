/** Private shared-world lobby protocol. Pure server-side domain logic only.
 * A future authenticated API must supply actorId from its session, redeem
 * invitations separately, store the revision transactionally, and project
 * only authorized data to clients. This file does not create a network service. */
export type SharedClub = { id:string; league:string };
export type SharedManager = { accountId:string; clubId?:string; ready:boolean };
type SharedCommand =
  | {kind:'claim';clubId:string}
  | {kind:'release'}
  | {kind:'ready';ready:boolean}
  | {kind:'start'};
type Receipt = { actorId:string; id:string; command:string };
export type SharedLeagueLobby = {
  version:1; worldId:string; hostId:string; revision:number; phase:'lobby'|'started';
  availableClubs:readonly SharedClub[]; managers:readonly SharedManager[]; receipts:readonly Receipt[];
};
type Result = {ok:true;state:SharedLeagueLobby;duplicate?:true}|{ok:false;reason:string;state:SharedLeagueLobby};

/** memberIds must originate from already-verified invite redemption, never
 * an untrusted browser's member list. Club IDs are globally unique. */
export function newSharedLeagueLobby(worldId:string,hostId:string,memberIds:readonly string[],clubs:readonly SharedClub[]):SharedLeagueLobby {
  const ids=[...new Set([hostId,...memberIds])];
  if(!worldId||!hostId||ids.some(x=>!x)||!clubs.length||clubs.some(c=>!c.id||!c.league)||new Set(clubs.map(c=>c.id)).size!==clubs.length||ids.length>clubs.length)throw new Error('Invalid shared lobby');
  return {version:1,worldId,hostId,revision:0,phase:'lobby',availableClubs:clubs.map(c=>({...c})),managers:ids.map(accountId=>({accountId,ready:false})),receipts:[]};
}
export function applySharedLobbyCommand(state:SharedLeagueLobby,actorId:string,id:string,expectedRevision:number,command:SharedCommand):Result {
  const reject=(reason:string):Result=>({ok:false,reason,state});
  if(!state.managers.some(m=>m.accountId===actorId))return reject('Not a member');
  if(!id||id.length>128||!Number.isSafeInteger(expectedRevision))return reject('Invalid command');
  const signature=command.kind==='claim'?'claim:'+command.clubId:command.kind==='ready'?'ready:'+command.ready:command.kind;
  const receipt=state.receipts.find(r=>r.actorId===actorId&&r.id===id);
  if(receipt)return receipt.command===signature?{ok:true,state,duplicate:true}:reject('Action ID already used');
  if(expectedRevision!==state.revision)return reject('Refresh the league before continuing');
  if(state.phase!=='lobby')return reject('Club claims are closed');
  const manager=state.managers.find(m=>m.accountId===actorId)!;
  const update=(change:Partial<SharedManager>)=>state.managers.map(m=>m.accountId===actorId?{...m,...change}:m);
  let managers=state.managers,phase:SharedLeagueLobby['phase']=state.phase;
  switch(command.kind){
    case 'claim':
      if(!state.availableClubs.some(c=>c.id===command.clubId))return reject('Unknown club');
      if(state.managers.some(m=>m.accountId!==actorId&&m.clubId===command.clubId))return reject('Club already claimed');
      managers=update({clubId:command.clubId,ready:false});break;
    case 'release': managers=update({clubId:undefined,ready:false});break;
    case 'ready':
      if(typeof command.ready!=='boolean'||!manager.clubId)return reject('Choose a club first');
      managers=update({ready:command.ready});break;
    case 'start':
      if(actorId!==state.hostId)return reject('Only the host may start');
      if(state.managers.length<2||!state.managers.every(m=>m.clubId&&m.ready))return reject('All managers must choose a club and be ready');
      phase='started';break;
    default:return reject('Unknown command');
  }
  return {ok:true,state:{...state,managers,phase,revision:state.revision+1,receipts:[...state.receipts.slice(-127),{actorId,id,command:signature}]}};
}
