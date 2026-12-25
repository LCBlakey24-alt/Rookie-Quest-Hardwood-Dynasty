import { useEffect,useState,useRef } from 'react';
import { SharedLeagueClientError,type BasicTactics,type LeagueAction,type LeagueCommand,type LeagueView,type SharedLeagueClient,type InviteState,type CampaignPage } from '../game/sharedLeagueClient';
import { tacticOptions,defaultTactics } from '../game/tactics';
import './private-league-panel.css';
const basic=(v=defaultTactics):BasicTactics=>({pace:v.pace,offensiveFocus:v.offensiveFocus,defensiveStyle:v.defensiveStyle,reboundingFocus:v.reboundingFocus,usageFocus:v.usageFocus});
const tabs=['Lobby','Club','Schedule','Results'] as const;
export function PrivateLeaguePanel({client,initialWorldId='',initialView}:{client:SharedLeagueClient;initialWorldId?:string;initialView?:LeagueView}){
 const [worldId,setWorldId]=useState(initialView?.worldId??initialWorldId),[world,setWorld]=useState<LeagueView|null>(initialView??null),[joinToken,setJoinToken]=useState('');
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[pending,setPending]=useState<LeagueAction|null>(null);
 const [tab,setTab]=useState<typeof tabs[number]>('Lobby'),[club,setClub]=useState(''),[league,setLeague]=useState(''),[page,setPage]=useState(0);
 const [draft,setDraft]=useState<BasicTactics>(basic(initialView?.own?.tactics)),[timed,setTimed]=useState(10),[invites,setInvites]=useState<InviteState[]>([]),[issued,setIssued]=useState('');
 const [displayClock,setDisplayClock]=useState(Date.now()),[campaigns,setCampaigns]=useState<CampaignPage|null>(null);
 const lock=useRef(false);
 const show=(view:LeagueView)=>{setWorld(prev=>!prev||prev.worldId!==view.worldId||prev.revision<=view.revision?view:prev);};
 const refresh=async(id=worldId)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setNotice('');
  try{const next=await client.view(id);show(next);setDraft(basic(next.own?.tactics));}catch(e){setNotice(e instanceof SharedLeagueClientError?e.message:'League request failed');}finally{lock.current=false;setBusy(false);}
 };
 // Production build has no route importing this panel. Test-only callers inject their
 // verified session provider. Polling reads status and never advances a day.
 useEffect(()=>{if(!world?.worldId)return;const id=world.worldId;const timer=setInterval(()=>{if(!lock.current)void client.view(id).then(show).catch(()=>{});},5000);const clock=setInterval(()=>setDisplayClock(Date.now()),1000);return()=>{clearInterval(timer);clearInterval(clock)};},[client,world?.worldId]);
 const act=async(command?:LeagueCommand)=>{
  if(!world||lock.current)return;const action=command?client.newAction(world.revision,command):pending;if(!action)return;
  lock.current=true;setBusy(true);setNotice('');
  try{const next=await client.action(world.worldId,action);show(next);setDraft(basic(next.own?.tactics));setPending(null);setNotice('Decision saved.');}
  catch(e){if(e instanceof SharedLeagueClientError){if(e.view)show(e.view);setPending(e.status===0||e.status>=500?action:null);setNotice(e.message);}else{setPending(action);setNotice('Connection lost; retry the same action.');}}
  finally{lock.current=false;setBusy(false);}
 };
 const discover=async(after?:string)=>{if(lock.current)return;lock.current=true;setBusy(true);setNotice('');try{const result=await client.campaigns(after);setCampaigns(result);}catch(e){setNotice(e instanceof SharedLeagueClientError?e.message:'Campaign list unavailable');}finally{lock.current=false;setBusy(false);}};
 const redeem=async()=>{if(lock.current)return;lock.current=true;setBusy(true);try{const next=await client.redeem(worldId,joinToken);show(next);setJoinToken('');setDraft(basic(next.own?.tactics));setNotice('Joined private league.');}catch(e){setNotice(e instanceof Error?e.message:'Invitation unavailable');}finally{lock.current=false;setBusy(false)}};
 const manage=async(op:'list'|'issue'|'revoke',id?:string)=>{
  if(!world||lock.current)return;lock.current=true;setBusy(true);
  try{if(op==='issue'){const made=await client.issue(world.worldId,world.revision);setIssued(made.token);}if(op==='revoke'&&id)await client.revoke(world.worldId,world.revision,id);
   const view=await client.view(world.worldId);show(view);const list=await client.invites(world.worldId);setInvites(list.invites);setNotice('');
  }catch(e){setNotice(e instanceof SharedLeagueClientError?e.message:'Invitation action failed');}finally{lock.current=false;setBusy(false)}
 };
 const names=new Map(world?.clubs.map(c=>[c.id,c.name])??[]);
 const me=world?.managers.find(m=>m.isSelf);
 const visibleClubs=(world?.clubs??[]).filter(c=>!c.claimed&&(!league||c.league===league));
 const deadline=world?.timedDays?.deadlineAt;
 const left=deadline?Math.max(0,Math.ceil((deadline-displayClock)/1000)):null;
 const canAct=!busy&&!pending;
 const items=tab==='Schedule'?(world?.schedule??[]).filter(x=>!world?.calendar||x.day>=world.calendar.day):tab==='Results'?[...(world?.results??[])].reverse():[];
 const pageSize=6,actualPage=Math.min(page,Math.max(0,Math.ceil(items.length/pageSize)-1));
 return <main className="private-league-panel">
  <header><div><p>PRIVATE MULTIPLAYER · DEVELOPMENT</p><h1>Shared league</h1></div>{world&&<span>{world.phase} · Revision {world.revision}</span>}</header>
  {!world?<section><h2>Open an existing private world</h2><button disabled={busy} onClick={()=>void discover()}>Find my leagues</button>{campaigns&&<><label>My campaigns<select value={worldId} onChange={e=>setWorldId(e.target.value)}><option value="">Choose a saved campaign</option>{campaigns.campaigns.map(c=><option key={c.worldId} value={c.worldId}>{c.clubId??'Unclaimed club'} · {c.phase} · {c.difficulty} · {c.worldId.slice(0,8)}</option>)}</select></label>{!campaigns.campaigns.length&&<p>No shared leagues yet.</p>}{campaigns.nextCursor&&<button disabled={busy} onClick={()=>void discover(campaigns.nextCursor??undefined)}>Next campaign page</button>}</>}<label>League ID<input value={worldId} onChange={e=>setWorldId(e.target.value)} /></label><button disabled={busy||!worldId} onClick={()=>void refresh()}>Open league</button><label>Invitation code<input type="password" autoComplete="off" value={joinToken} onChange={e=>setJoinToken(e.target.value)} /></label><button disabled={busy||!joinToken} onClick={()=>void redeem()}>Join invited league</button><p>Account verification and world creation are handled by the private server.</p></section>:<>
  <nav aria-label="Shared league sections">{tabs.map(x=><button key={x} type="button" aria-pressed={tab===x} onClick={()=>{setTab(x);setPage(0)}}>{x}</button>)}<button disabled={busy} onClick={()=>void refresh(world.worldId)}>Refresh</button></nav>
  {notice&&<p role="status">{notice}</p>}{pending&&<button disabled={busy} onClick={()=>void act()}>Retry same decision</button>}
  {tab==='Lobby'&&<section><h2>{world.calendar?.date??'Opening fixture'} {world.phase==='lobby'?'· Lobby':''}</h2>
   {left!==null&&<p>Time remaining: {Math.floor(left/60)}:{String(left%60).padStart(2,'0')} · Server advances when due.</p>}
   <ul aria-label="Manager readiness">{world.managers.map((m,i)=><li key={i}>{m.clubId?names.get(m.clubId):'Unclaimed'} {m.isSelf&&' · You'}: {(world.phase==='lobby'?m.lobbyReady:m.matchReady)?'Ready':'Waiting'}</li>)}</ul>
   {world.phase==='lobby'&&<>
    {!me?.clubId?<><label>League<select value={league} onChange={e=>{setLeague(e.target.value);setClub('')}}><option value="">All</option>{[...new Set(world.clubs.map(c=>c.league))].map(x=><option key={x}>{x}</option>)}</select></label><label>Available club<select value={club} onChange={e=>setClub(e.target.value)}><option value="">Choose</option>{visibleClubs.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label><button disabled={!canAct||!club} onClick={()=>void act({kind:'claim',clubId:club})}>Claim club</button></>:<button disabled={!canAct} onClick={()=>void act({kind:'release'})}>Release club</button>}
    {world.isHost&&<><label>CPU difficulty<select value={world.difficulty} disabled={!canAct} onChange={e=>void act({kind:'difficulty',difficulty:e.target.value as LeagueView['difficulty']})}><option value="rookie">Rookie</option><option value="standard">Standard</option><option value="veteran">Veteran</option></select></label>
     <label>Timed days (5–60 minutes)<input type="number" min="5" max="60" value={timed} onChange={e=>setTimed(Math.min(60,Math.max(5,Number(e.target.value)||10)))}/></label><button disabled={!canAct} onClick={()=>void act({kind:'timed-days',enabled:true,minutes:timed})}>Enable timed days</button><button disabled={!canAct||!world.timedDays} onClick={()=>void act({kind:'timed-days',enabled:false})}>Use all-ready barrier</button><p>{world.timedDays?world.timedDays.minutes+' minutes per day':'All managers must be ready'}</p>
     <button disabled={!canAct} onClick={()=>void manage('list')}>List invitations</button><button disabled={!canAct} onClick={()=>void manage('issue')}>Create one-hour invite</button>{issued&&<label>One-time code, share privately<input readOnly value={issued}/><button onClick={()=>setIssued('')}>Clear code</button></label>}{invites.filter(x=>x.status==='pending').map(x=><button key={x.inviteId} disabled={!canAct} onClick={()=>void manage('revoke',x.inviteId)}>Revoke invite {x.inviteId.slice(0,6)}</button>)}
     <button disabled={!canAct||world.managers.length<2||world.managers.some(m=>!m.clubId||!m.lobbyReady)} onClick={()=>void act({kind:'start'})}>Start shared league</button></>}
    <button disabled={!canAct||!me?.clubId} onClick={()=>void act({kind:'ready',ready:!me?.lobbyReady})}>{me?.lobbyReady?'Cancel lobby ready':'Ready for league start'}</button>
   </>}
   {world.phase==='match'&&<button disabled={!canAct||left===0} onClick={()=>void act(world.calendar?{kind:'day-ready',day:world.calendar.day,ready:!me?.matchReady}:{kind:'match-ready',ready:!me?.matchReady})}>{me?.matchReady?'Cancel day ready':'Ready for next day'}</button>}
  </section>}
  {tab==='Club'&&<section><h2>{names.get(world.own?.clubId??'')??'Choose a club'}</h2>{world.own&&<><p>{world.own.roster.length} registered players · your private plan</p><div className="private-tactics">{(Object.keys(basic()) as (keyof BasicTactics)[]).map(key=><label key={key}>{key}<select disabled={world.phase!=='match'||world.own?.ready||!canAct} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}>{tacticOptions[key].map(x=><option key={x}>{x}</option>)}</select></label>)}</div><button disabled={world.phase!=='match'||!!world.own.ready||!canAct} onClick={()=>void act({kind:'tactics',tactics:draft})}>Save private plan</button><p>Roster movement and transfer negotiations are not enabled in this private slice.</p></>}</section>}
  {(tab==='Schedule'||tab==='Results')&&<section><h2>{tab}</h2><ul>{items.slice(actualPage*pageSize,actualPage*pageSize+pageSize).map(x=><li key={'fixtureId' in x?x.fixtureId:x.id}>{names.get(x.homeTeamId)} {'homeScore' in x?`${x.homeScore}–${x.awayScore}`:'vs'} {names.get(x.awayTeamId)} · {'date' in x?x.date:'Day '+x.day}</li>)}</ul><nav aria-label="Fixture pages"><button disabled={actualPage===0} onClick={()=>setPage(actualPage-1)}>Previous</button><span>{actualPage+1}/{Math.max(1,Math.ceil(items.length/pageSize))}</span><button disabled={(actualPage+1)*pageSize>=items.length} onClick={()=>setPage(actualPage+1)}>Next</button></nav></section>}
  </>}
  {!world&&notice&&<p role="status">{notice}</p>}
 </main>;
}
