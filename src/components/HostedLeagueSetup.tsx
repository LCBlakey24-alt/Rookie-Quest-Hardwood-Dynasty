import {useState,useRef} from 'react';
import {hostedLeagueSystems} from '../game/hostedLeaguePolicy.mjs';
import {SharedLeagueClientError,type CommunityPage,type HostedLeagueSettings,type LeagueView,type SharedLeagueClient} from '../game/sharedLeagueClient';
export function HostedLeagueSetup({client,mode,communityEnabled,timedDaysEnabled,onOpen,onBack}:{
 client:SharedLeagueClient;mode:'host'|'community';communityEnabled:boolean;timedDaysEnabled:boolean;onOpen:(view:LeagueView)=>void;onBack:()=>void
}){
 const [system,setSystem]=useState('britain'),[visibility,setVisibility]=useState<'private'|'public'>('private'),[difficulty,setDifficulty]=useState<HostedLeagueSettings['difficulty']>('standard'),[capacity,setCapacity]=useState(4),[timed,setTimed]=useState(false),[minutes,setMinutes]=useState(10);
 const [filter,setFilter]=useState(''),[page,setPage]=useState<CommunityPage|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[subpage,setSubpage]=useState(0),[retryPending,setRetryPending]=useState(false);
 const lock=useRef(false),pending=useRef<{id:string;settings:HostedLeagueSettings}|null>(null);
 const change=()=>{if(!pending.current)setNotice('');};
 const wrap=async(run:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setNotice('');try{await run()}catch(e){setNotice(e instanceof Error?e.message:'League unavailable. Retry the same request.')}finally{lock.current=false;setBusy(false)}};
 const create=()=>wrap(async()=>{
  const settings:HostedLeagueSettings={systemId:system,visibility:communityEnabled?visibility:'private',difficulty,maxManagers:capacity,timedDayMinutes:timedDaysEnabled&&timed?minutes:null};
  if(!pending.current)pending.current={id:crypto.randomUUID(),settings};setRetryPending(true);
  let result;try{result=await client.host(pending.current.id,pending.current.settings)}catch(e){if(e instanceof SharedLeagueClientError&&[400,401,403,404,409].includes(e.status)){pending.current=null;setRetryPending(false)}throw e;}
  const view=await client.view(result.worldId);pending.current=null;setRetryPending(false);onOpen(view);
 });
 const browse=(after?:string)=>wrap(async()=>{setPage(await client.communityLeagues(filter||undefined,after));setSubpage(0)});
 const join=(id:string)=>wrap(async()=>onOpen(await client.joinPublic(id)));
 return <section aria-label={mode==='host'?'Host league setup':'Community league browser'}>
  <div className="private-actions"><h2>{mode==='host'?'Host a multiplayer league':'Community leagues'}</h2><button disabled={busy} onClick={onBack}>Back to multiplayer</button></div>
  {mode==='host'?<>
   <div className="private-tactics">
    <label>Country / connected league system<select disabled={busy||retryPending} value={system} onChange={e=>{setSystem(e.target.value);change()}}>{hostedLeagueSystems.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
    <label>League privacy<select disabled={busy||retryPending} value={communityEnabled?visibility:'private'} onChange={e=>{setVisibility(e.target.value as 'private'|'public');change()}}><option value="private">Private (invitation code)</option><option value="public" disabled={!communityEnabled}>Public (community listing)</option></select></label>
    <label>CPU difficulty<select disabled={busy||retryPending} value={difficulty} onChange={e=>{setDifficulty(e.target.value as HostedLeagueSettings['difficulty']);change()}}><option value="rookie">Rookie</option><option value="standard">Standard</option><option value="veteran">Veteran</option></select></label>
    <label>Maximum managers<select disabled={busy||retryPending} value={capacity} onChange={e=>{setCapacity(Number(e.target.value));change()}}>{Array.from({length:15},(_,i)=>i+2).map(n=><option key={n}>{n}</option>)}</select></label>
   </div>
   {timedDaysEnabled&&<div className="private-actions"><label><input type="checkbox" disabled={busy||retryPending} checked={timed} onChange={e=>{setTimed(e.target.checked);change()}}/>Timed days</label>{timed&&<label>Minutes per day<input type="number" min="5" max="60" disabled={busy||retryPending} value={minutes} onChange={e=>{setMinutes(Math.max(5,Math.min(60,Number(e.target.value)||10)));change()}}/></label>}</div>}
   <p>Managers stay in one connected system. The first multiplayer season uses the common regular schedule; future linked-division season rollover is not yet available.</p>
   <button disabled={busy} onClick={()=>void create()}>{busy?'Creating…':retryPending?'Retry same league creation':'Create league lobby'}</button>
  </>:<>
   <div className="private-actions"><label>Filter by league system<select disabled={busy} value={filter} onChange={e=>{setFilter(e.target.value);setPage(null);setSubpage(0)}}><option value="">All systems</option>{hostedLeagueSystems.map(x=><option value={x.id} key={x.id}>{x.label}</option>)}</select></label><button disabled={busy} onClick={()=>void browse()}>Find open leagues</button></div>
   {page&&<><ul className="private-fixtures">{page.leagues.slice(subpage*4,subpage*4+4).map(row=><li key={row.worldId}>{row.label} · {row.difficulty} · {row.managers}/{row.maxManagers}<button disabled={busy} onClick={()=>void join(row.worldId)}>Join league</button></li>)}</ul>{!page.leagues.length&&<p>No open community leagues in this system.</p>}{page.leagues.length>4&&<nav className="private-page-controls" aria-label="Community listing pages"><button disabled={busy||subpage===0} onClick={()=>setSubpage(subpage-1)}>Previous</button><span>{subpage+1}/{Math.ceil(page.leagues.length/4)}</span><button disabled={busy||subpage+1>=Math.ceil(page.leagues.length/4)} onClick={()=>setSubpage(subpage+1)}>Next</button></nav>}{page.nextCursor&&subpage+1>=Math.ceil(page.leagues.length/4)&&<button disabled={busy} onClick={()=>void browse(page.nextCursor??undefined)}>More leagues</button>}</>}
  </>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
