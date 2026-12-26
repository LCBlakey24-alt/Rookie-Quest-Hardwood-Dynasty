import { useEffect,useState,useRef } from 'react';
import { SharedLeagueClientError,type BasicTactics,type LeagueAction,type LeagueCommand,type LeagueView,type SharedLeagueClient,type InviteState,type CampaignPage } from '../game/sharedLeagueClient';
import type { RotationPlan } from '../types/basketball';
import { tacticOptions,defaultTactics } from '../game/tactics';
import './private-league-panel.css';
import { PrivateFixturePanel } from './PrivateFixturePanel';
import {HostedLeagueSetup} from './HostedLeagueSetup';
import {decodeLeagueInvite,formatLeagueInvite} from '../game/sharedLeagueInvite.mjs';
const basic=(v=defaultTactics):BasicTactics=>({pace:v.pace,offensiveFocus:v.offensiveFocus,defensiveStyle:v.defensiveStyle,reboundingFocus:v.reboundingFocus,usageFocus:v.usageFocus});
const tabs=['Lobby','Club','Settings','Invites','Schedule','Results','Live match'] as const;
const tacticLabels:Record<keyof BasicTactics,string>={pace:'Pace',offensiveFocus:'Offense',defensiveStyle:'Defense',reboundingFocus:'Rebounding',usageFocus:'Player usage'};
const capacity=()=>typeof window==='undefined'?4:window.innerHeight<=500?2:window.innerHeight<=800?4:8;
export function PrivateLeaguePanel({client,initialWorldId='',initialView,timedDaysAvailable=true,actionsAvailable=true,liveCreationAvailable=true,onSignOut,onPrivacy,internalOwnerTest=false,hostedCreationAvailable=false,communityLeaguesAvailable=false}:{client:SharedLeagueClient;initialWorldId?:string;initialView?:LeagueView;timedDaysAvailable?:boolean;actionsAvailable?:boolean;liveCreationAvailable?:boolean;onSignOut?:()=>void;onPrivacy?:()=>void;internalOwnerTest?:boolean;hostedCreationAvailable?:boolean;communityLeaguesAvailable?:boolean}){
 const [worldId,setWorldId]=useState(initialView?.worldId??initialWorldId),[world,setWorld]=useState<LeagueView|null>(initialView??null),[joinToken,setJoinToken]=useState('');
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[pending,setPending]=useState<LeagueAction|null>(null);
 const [tab,setTab]=useState<typeof tabs[number]>('Lobby'),[club,setClub]=useState(''),[league,setLeague]=useState(''),[page,setPage]=useState(0);
 const [rotationMode,setRotationMode]=useState(false),[rotationPage,setRotationPage]=useState(0),[rotation,setRotation]=useState<RotationPlan>(()=>structuredClone(initialView?.own?.rotation??[]));
 const [draft,setDraft]=useState<BasicTactics>(basic(initialView?.own?.tactics)),[timed,setTimed]=useState(10),[invites,setInvites]=useState<InviteState[]>([]),[issued,setIssued]=useState('');
 const [displayClock,setDisplayClock]=useState(Date.now()),[campaigns,setCampaigns]=useState<CampaignPage|null>(null);
 const lock=useRef(false),epoch=useRef(0);
 const [accessMode,setAccessMode]=useState<'join'|'host'|'community'>('join');
 const openHosted=(view:LeagueView)=>{setWorldId(view.worldId);show(view);setDraft(basic(view.own?.tactics));setRotation(structuredClone(view.own?.rotation??[]));setTimed(view.timedDays?.minutes??10);setAccessMode('join');};
 const [size,setSize]=useState(capacity),[managerPage,setManagerPage]=useState(0),[invitePage,setInvitePage]=useState(0);
 useEffect(()=>{const resize=()=>setSize(capacity());window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize)},[]);
 const activeTab=world?.phase==='lobby'&&world.isHost?tab:tab==='Settings'||tab==='Invites'||(tab==='Live match'&&!world?.liveFixtures?.length)?'Lobby':tab;
 const show=(view:LeagueView)=>{setWorld(prev=>!prev||prev.worldId!==view.worldId||prev.revision<=view.revision?view:prev);};
 const refresh=async(id=worldId)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setNotice('');
  try{const next=await client.view(id);show(next);setDraft(basic(next.own?.tactics));setRotation(structuredClone(next.own?.rotation??[]));setTimed(next.timedDays?.minutes??10);}catch(e){setNotice(e instanceof SharedLeagueClientError?e.message:'League request failed');}finally{lock.current=false;setBusy(false);}
 };
 // Production build has no route importing this panel. Test-only callers inject their
 // verified session provider. Polling reads status and never advances a day.
 useEffect(()=>{if(!world?.worldId)return;const id=world.worldId,generation=epoch.current;let active=true;const timer=setInterval(()=>{if(!lock.current)void client.view(id).then(next=>{if(active&&generation===epoch.current)show(next)}).catch(()=>{});},5000);const clock=setInterval(()=>setDisplayClock(Date.now()),1000);return()=>{active=false;clearInterval(timer);clearInterval(clock)};},[client,world?.worldId]);
 const act=async(command?:LeagueCommand)=>{
  if(!actionsAvailable||!world||lock.current)return;const action=command?client.newAction(world.revision,command):pending;if(!action)return;
  lock.current=true;setBusy(true);setNotice('');
  try{const next=await client.action(world.worldId,action);show(next);setDraft(basic(next.own?.tactics));setRotation(structuredClone(next.own?.rotation??[]));setPending(null);setTimed(next.timedDays?.minutes??10);if(next.phase!=='lobby'){setIssued('');setInvites([]);}setNotice('Decision saved.');}
  catch(e){if(e instanceof SharedLeagueClientError){if(e.view)show(e.view);setPending(e.status===0||e.status>=500?action:null);setNotice(e.message);}else{setPending(action);setNotice('Connection lost; retry the same action.');}}
  finally{lock.current=false;setBusy(false);}
 };
 const discover=async(after?:string)=>{if(lock.current)return;lock.current=true;setBusy(true);setNotice('');try{const result=await client.campaigns(after);setCampaigns(result);}catch(e){setNotice(e instanceof SharedLeagueClientError?e.message:'Campaign list unavailable');}finally{lock.current=false;setBusy(false);}};
 const redeem=async()=>{if(!actionsAvailable||lock.current)return;const invitation=decodeLeagueInvite(joinToken,worldId);if(!invitation){setNotice('Enter a valid invitation code. Older codes also need the league ID.');return;}lock.current=true;setBusy(true);try{const next=await client.redeem(invitation.worldId,invitation.token);setWorldId(next.worldId);show(next);setJoinToken('');setDraft(basic(next.own?.tactics));setRotation(structuredClone(next.own?.rotation??[]));setNotice('Joined private league.');}catch(e){setNotice(e instanceof Error?e.message:'Invitation unavailable');}finally{lock.current=false;setBusy(false)}};
 const manage=async(op:'list'|'issue'|'revoke',id?:string)=>{
  if(!world||lock.current||(!actionsAvailable&&op!=='list'))return;lock.current=true;setBusy(true);
  try{if(op==='issue'){const made=await client.issue(world.worldId,world.revision);setIssued(formatLeagueInvite(world.worldId,made.token));}if(op==='revoke'&&id)await client.revoke(world.worldId,world.revision,id);
   const view=await client.view(world.worldId);show(view);const list=await client.invites(world.worldId);setInvites(list.invites);setNotice('');
  }catch(e){setNotice(e instanceof SharedLeagueClientError?e.message:'Invitation action failed');}finally{lock.current=false;setBusy(false)}
 };
 const leave=()=>{if(lock.current||pending)return;epoch.current++;setWorld(null);setWorldId('');setTab('Lobby');setPage(0);setNotice('');setClub('');setLeague('');setIssued('');setInvites([]);setJoinToken('');setCampaigns(null);setAccessMode('join');setManagerPage(0);setInvitePage(0);setRotationMode(false);setRotationPage(0);setRotation([]);};
 const names=new Map(world?.clubs.map(c=>[c.id,c.name])??[]);
 const me=world?.managers.find(m=>m.isSelf);
 const visibleClubs=(world?.clubs??[]).filter(c=>!c.claimed&&(!league||c.league===league));
 const deadline=world?.timedDays?.deadlineAt;
 const left=deadline?Math.max(0,Math.ceil((deadline-displayClock)/1000)):null;
 const canAct=actionsAvailable&&!busy&&!pending;
 const ownFixture=world?.liveFixtures?.[0];
 // Automatic requests carry the exact persisted due identity and revision.
 // No optimistic elapsed-time calculation, accumulation or manual fast-forward.
 // No in-flight pile-up: background ticks cannot block explicit Pause control.
 const tickInFlight=useRef(false);
 useEffect(()=>{
  if(!actionsAvailable||!world||ownFixture?.phase!=='playing'||ownFixture.nextStepAt==null)return;
  const id=world.worldId,generation=epoch.current,due=ownFixture.nextStepAt,key=ownFixture.fixture,revision=world.revision;
  let active=true;
  const requestTick=async()=>{
   if(!active||lock.current||tickInFlight.current)return;
   tickInFlight.current=true;
   try{
    const next=await client.action(id,client.newAction(revision,{kind:'fixture-clock',fixture:key,due}));
    if(active&&generation===epoch.current)show(next);
   }catch(e){
    if(active&&generation===epoch.current&&e instanceof SharedLeagueClientError&&e.view)show(e.view);
   }finally{tickInFlight.current=false;}
  };
  const timer=setInterval(()=>void requestTick(),4000);
  return()=>{active=false;clearInterval(timer)};
 },[client,world?.worldId,world?.revision,ownFixture?.fixture,ownFixture?.phase,ownFixture?.nextStepAt,actionsAvailable]);
 const fixtureIncomplete=!!ownFixture&&ownFixture.phase!=='complete';
 const fixturePlanLocked=!!ownFixture&&(ownFixture.phase!=='waiting'||ownFixture.ready[ownFixture.side]);
 const rotationReadOnly=world?.phase!=='match'||!!world?.own?.ready||!canAct||fixturePlanLocked;
 const rotationTotal=rotation.reduce((sum,r)=>sum+r.minutes,0),rotationTarget=5*(world?.own?.rotationMinutes??40);
 const rotationValid=rotationTotal===rotationTarget&&rotation.filter(r=>r.minutes>0).length<=(world?.own?.matchdayCap??0)&&rotation.filter(r=>r.isStarter&&r.minutes>0).length===5;
 const rotationStart=Math.min(rotationPage,Math.max(0,Math.ceil(rotation.length/size)-1))*size;
 const rosterById=new Map(world?.own?.roster.map(p=>[p.id,p])??[]);
 const sortedRotation=[...rotation].sort((a,b)=>Number(b.isStarter)-Number(a.isStarter)||a.benchOrder-b.benchOrder);
 const changeStarter=(incoming:string,outgoing:string)=>{
  const reserve=rotation.find(r=>r.playerId===incoming&&!r.isStarter),starter=rotation.find(r=>r.playerId===outgoing&&r.isStarter);
  if(!reserve||!starter)return;
  setRotation(rotation.map(r=>r.playerId===incoming?{...r,isStarter:true,benchOrder:0,minutes:starter.minutes}:r.playerId===outgoing?{...r,isStarter:false,benchOrder:reserve.benchOrder,minutes:reserve.minutes}:r));
 };
 const items=activeTab==='Schedule'?(world?.schedule??[]).filter(x=>!world?.calendar||x.day>=world.calendar.day):activeTab==='Results'?[...(world?.results??[])].reverse():[];
 const pageSize=size===2?4:size===4?6:8,actualPage=Math.min(page,Math.max(0,Math.ceil(items.length/pageSize)-1));
 const managerStart=Math.min(managerPage,Math.max(0,Math.ceil((world?.managers.length??0)/size)-1))*size,inviteStart=Math.min(invitePage,Math.max(0,Math.ceil(invites.length/size)-1))*size;
 const pages=(name:string,total:number,start:number,onPage:(n:number)=>void)=>total<=size?null:<nav className="private-page-controls" aria-label={name+' pages'}><button disabled={start===0} onClick={()=>onPage(start/size-1)}>Previous {name.toLowerCase()}</button><span>{start/size+1}/{Math.ceil(total/size)}</span><button disabled={start+size>=total} onClick={()=>onPage(start/size+1)}>Next {name.toLowerCase()}</button></nav>;
 return <main className="private-league-panel">
  <header><div><p>{internalOwnerTest?'INTERNAL OWNER TEST · TWO APPROVED ACCOUNTS':timedDaysAvailable?'PRIVATE MULTIPLAYER · DEVELOPMENT':'INVITATION-ONLY · UNTIMED TRIAL'}{!actionsAvailable?' · READ ONLY':!liveCreationAvailable?' · SAFE MODE':''}</p><h1>Shared league</h1></div>{world&&<span>{world.phase} · Revision {world.revision}</span>}{onPrivacy&&<button type="button" onClick={onPrivacy}>Privacy notice</button>}{onSignOut&&<button type="button" onClick={onSignOut}>Sign out</button>}</header>
  {!world&&accessMode!=='join'?<HostedLeagueSetup client={client} mode={accessMode} communityEnabled={communityLeaguesAvailable} timedDaysEnabled={timedDaysAvailable} onOpen={openHosted} onBack={()=>setAccessMode('join')}/>:!world?<section aria-label="Private campaign access"><h2>Open an existing private world</h2>{(hostedCreationAvailable||communityLeaguesAvailable)&&<div className="private-actions">{hostedCreationAvailable&&<button disabled={!actionsAvailable||busy} onClick={()=>setAccessMode('host')}>Host multiplayer league</button>}{communityLeaguesAvailable&&<button disabled={busy} onClick={()=>setAccessMode('community')}>Browse community leagues</button>}</div>}<div className="private-access-grid">
   <div className="private-card"><h3>My campaigns</h3><button disabled={busy} onClick={()=>void discover()}>Find my leagues</button>{campaigns&&<><label>My campaigns<select value={worldId} onChange={e=>setWorldId(e.target.value)}><option value="">Choose a saved campaign</option>{campaigns.campaigns.map(c=><option key={c.worldId} value={c.worldId}>{c.clubId??'Unclaimed club'} · {c.phase} · {c.worldId.slice(0,8)}</option>)}</select></label>{!campaigns.campaigns.length&&<p>No shared leagues yet.</p>}{campaigns.nextCursor&&<button disabled={busy} onClick={()=>void discover(campaigns.nextCursor??undefined)}>Next campaign page</button>}</>}<button disabled={busy||!worldId} onClick={()=>void refresh()}>Open league</button></div>
   <div className="private-card"><h3>Join with an invitation</h3><label>Invitation code<input type="password" autoComplete="off" maxLength={100} value={joinToken} onChange={e=>setJoinToken(e.target.value)}/></label><label>League ID <small>(older codes only)</small><input value={worldId} onChange={e=>setWorldId(e.target.value)}/></label><button disabled={!actionsAvailable||busy||!decodeLeagueInvite(joinToken,worldId)} onClick={()=>void redeem()}>Join invited league</button></div></div><p className="private-note">Account verification and world creation are handled by the private server.</p></section>:<>
  <nav className="private-tabs" aria-label="Shared league sections">{tabs.filter(x=>x==='Live match'?!!world.liveFixtures?.length:world.phase==='lobby'&&world.isHost||x!=='Settings'&&x!=='Invites').map(x=><button key={x} type="button" aria-pressed={activeTab===x} onClick={()=>{setTab(x);setPage(0)}}>{x}</button>)}<button disabled={busy} onClick={()=>void refresh(world.worldId)}>Refresh</button><button disabled={busy||!!pending} onClick={leave}>Campaigns</button></nav>
  {(notice||pending)&&<div className="private-status">{notice&&<p role="status">{notice}</p>}{pending&&<button disabled={!actionsAvailable||busy} onClick={()=>void act()}>Retry same decision</button>}</div>}
  {activeTab==='Lobby'&&<section aria-label="Shared league lobby"><h2>{world.calendar?.date??'Opening fixture'} {world.phase==='lobby'?'· Lobby':''}</h2>
   {left!==null&&<p>Time remaining: {Math.floor(left/60)}:{String(left%60).padStart(2,'0')} · Server advances when due.</p>}
   <ul className="private-managers" aria-label="Manager readiness">{world.managers.slice(managerStart,managerStart+size).map((m,i)=><li key={i}>{m.clubId?names.get(m.clubId):'Unclaimed'} {m.isSelf&&' · You'}: {(world.phase==='lobby'?m.lobbyReady:m.matchReady)?'Ready':'Waiting'}</li>)}</ul>{pages('Managers',world.managers.length,managerStart,setManagerPage)}
   {world.phase==='lobby'&&<>
    {!me?.clubId?<div className="private-actions private-claim"><label>League<select aria-label="League" value={league} onChange={e=>{setLeague(e.target.value);setClub('')}}><option value="">All</option>{[...new Set(world.clubs.map(c=>c.league))].map(x=><option key={x} value={x}>{x}</option>)}</select></label><label>Available club<select aria-label="Available club" value={club} onChange={e=>setClub(e.target.value)}><option value="">Choose</option>{visibleClubs.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label><button disabled={!canAct||!visibleClubs.some(c=>c.id===club)} onClick={()=>void act({kind:'claim',clubId:club})}>Claim club</button></div>:<div className="private-actions"><button disabled={!canAct} onClick={()=>void act({kind:'release'})}>Release club</button></div>}
    <div className="private-actions">{world.isHost&&<>     <button disabled={!canAct||(!timedDaysAvailable&&!!world.timedDays)||(!liveCreationAvailable&&!!world.fixtureLive)||world.managers.length<2||world.managers.some(m=>!m.clubId||!m.lobbyReady)} onClick={()=>void act({kind:'start'})}>Start shared league</button></>}
    <button disabled={!canAct||!me?.clubId} onClick={()=>void act({kind:'ready',ready:!me?.lobbyReady})}>{me?.lobbyReady?'Cancel lobby ready':'Ready for league start'}</button></div>
   </>}
   {world.phase==='match'&&fixtureIncomplete&&<button onClick={()=>setTab('Live match')}>Open your live fixture</button>}
   {world.phase==='match'&&<button disabled={!canAct||left===0||fixtureIncomplete} onClick={()=>void act(world.calendar?{kind:'day-ready',day:world.calendar.day,ready:!me?.matchReady}:{kind:'match-ready',ready:!me?.matchReady})}>{me?.matchReady?'Cancel day ready':'Ready for next day'}</button>}
  </section>}
  {activeTab==='Settings'&&world.phase==='lobby'&&world.isHost&&<section aria-label="Host settings"><h2>Host settings</h2><label>CPU difficulty<select value={world.difficulty} disabled={!canAct} onChange={e=>void act({kind:'difficulty',difficulty:e.target.value as LeagueView['difficulty']})}><option value="rookie">Rookie</option><option value="standard">Standard</option><option value="veteran">Veteran</option></select></label>
     {(liveCreationAvailable||world.fixtureLive)&&!world.timedDays&&world.calendar&&world.clubs.every(c=>c.league==='BSBL'||c.league==='NABL')&&<><button disabled={!canAct} onClick={()=>void act({kind:'fixture-live',enabled:!world.fixtureLive})}>{world.fixtureLive?'Disable live head-to-head':'Enable live head-to-head (private test)'}</button><p>{!liveCreationAvailable?'New live campaigns are unavailable. Disable live head-to-head to start this lobby in standard shared-day mode.':'Both managers must be ready before their match starts. Server-calculated shared game minutes; untimed days only.'}</p></>}
     {timedDaysAvailable&&!world.fixtureLive?<><label>Timed days (5–60 minutes)<input type="number" min="5" max="60" value={timed} onChange={e=>setTimed(Math.min(60,Math.max(5,Number(e.target.value)||10)))}/></label><div className="private-actions"><button disabled={!canAct} onClick={()=>void act({kind:'timed-days',enabled:true,minutes:timed})}>Enable timed days</button><button disabled={!canAct||!world.timedDays} onClick={()=>void act({kind:'timed-days',enabled:false})}>Use all-ready barrier</button></div><p>{world.timedDays?world.timedDays.minutes+' minutes per day':'All managers must be ready'}</p></>:<p>{world.timedDays?'Timed campaign is unavailable in this free trial; contact the operator.':'Untimed private trial. Every manager must be ready before the date advances.'}</p>}
</section>}
{activeTab==='Invites'&&world.phase==='lobby'&&world.isHost&&<section aria-label="Host invitations"><h2>Private invitations</h2>     <div className="private-actions"><button disabled={!canAct} onClick={()=>void manage('list')}>List invitations</button><button disabled={!canAct} onClick={()=>void manage('issue')}>Create one-hour invite</button></div>{issued&&<label>One-time code, share privately<input readOnly value={issued}/><button onClick={()=>setIssued('')}>Clear code</button></label>}<ul className="private-invites" aria-label="Invitation status">{invites.slice(inviteStart,inviteStart+size).map(x=><li key={x.inviteId}><span>Invite {x.inviteId.slice(0,6)} · {x.status}</span>{x.status==='pending'&&<button disabled={!canAct} onClick={()=>void manage('revoke',x.inviteId)}>Revoke invite {x.inviteId.slice(0,6)}</button>}</li>)}</ul>{pages('Invitations',invites.length,inviteStart,setInvitePage)}
</section>}
{activeTab==='Club'&&<section aria-label="Your club"><div className="private-actions private-club-head"><h2>{names.get(world.own?.clubId??'')??'Choose a club'}</h2>{world.own&&<button type="button" onClick={()=>{setRotationMode(!rotationMode);setRotationPage(0);setRotation(structuredClone(world.own?.rotation??[]))}}>{rotationMode?'Back to tactics':'Edit rotation'}</button>}</div>{world.own&&<>{rotationMode?<><p>{rotationTotal}/{rotationTarget} planned minutes · {rotation.filter(r=>r.minutes>0).length}/{world.own.matchdayCap} active players</p><div className="private-rotation">{sortedRotation.slice(rotationStart,rotationStart+size).map(row=><div key={row.playerId}><span>{rosterById.get(row.playerId)?.name} · {rosterById.get(row.playerId)?.position} · {row.isStarter?'Starter':'Bench '+row.benchOrder}</span><label>Minutes<input aria-label={'Minutes for '+rosterById.get(row.playerId)?.name} type="number" min="0" max={world.own?.rotationMinutes} disabled={rotationReadOnly} value={row.minutes} onChange={e=>setRotation(rotation.map(r=>r.playerId===row.playerId?{...r,minutes:Math.max(0,Math.min(world.own?.rotationMinutes??40,Math.round(Number(e.target.value)||0)))}:r))}/></label>{!row.isStarter&&<label>Start instead of<select aria-label={'Promote '+rosterById.get(row.playerId)?.name} disabled={rotationReadOnly} value="" onChange={e=>changeStarter(row.playerId,e.target.value)}><option value="">Choose starter</option>{rotation.filter(r=>r.isStarter).map(r=><option key={r.playerId} value={r.playerId}>{rosterById.get(r.playerId)?.name}</option>)}</select></label>}</div>)}</div><div className="private-rotation-actions">{pages('Rotation',rotation.length,rotationStart,setRotationPage)}<button disabled={rotationReadOnly||!rotationValid} onClick={()=>void act({kind:'rotation',rotation})}>Save rotation</button></div></>:<><div className="private-tactics">{(Object.keys(basic()) as (keyof BasicTactics)[]).map(key=><label key={key}>{tacticLabels[key]}<select aria-label={tacticLabels[key]} disabled={world.phase!=='match'||world.own?.ready||!canAct||fixturePlanLocked} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}>{tacticOptions[key].map(x=><option key={x}>{x}</option>)}</select></label>)}</div><button disabled={world.phase!=='match'||!!world.own.ready||!canAct||fixturePlanLocked} onClick={()=>void act({kind:'tactics',tactics:draft})}>Save private plan</button><p>Roster movement and transfer negotiations are not enabled in this private slice.</p></>}</>}</section>}
  {activeTab==='Live match'&&ownFixture&&<PrivateFixturePanel key={ownFixture.fixture+':'+ownFixture.phase+':'+ownFixture.ready[ownFixture.side]} fixture={ownFixture} matchup={world.fixtures.find(f=>f.league+':'+f.id===ownFixture.fixture)} names={names} canAct={canAct} actionsAvailable={actionsAvailable} onAction={command=>void act(command)} />}
  {(activeTab==='Schedule'||activeTab==='Results')&&<section aria-label={activeTab}><h2>{activeTab}</h2><ul className="private-fixtures">{items.slice(actualPage*pageSize,actualPage*pageSize+pageSize).map(x=><li key={'fixtureId' in x?x.fixtureId:x.id}>{names.get(x.homeTeamId)} {'homeScore' in x?`${x.homeScore}–${x.awayScore}`:'vs'} {names.get(x.awayTeamId)} · {'date' in x?x.date:'Day '+x.day}</li>)}</ul><nav aria-label="Fixture pages"><button disabled={actualPage===0} onClick={()=>setPage(actualPage-1)}>Previous</button><span>{actualPage+1}/{Math.max(1,Math.ceil(items.length/pageSize))}</span><button disabled={(actualPage+1)*pageSize>=items.length} onClick={()=>setPage(actualPage+1)}>Next</button></nav></section>}
  </>}
  {!world&&notice&&<p role="status">{notice}</p>}
 </main>;
}
