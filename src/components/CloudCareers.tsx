import { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { backupNamedCareer, cloudClient, deleteCloudCheckpoint, listCloudCareers, restoreCloudCareer, type Checkpoint } from '../game/cloudCareers';
import { type CareerCard } from '../game/namedSaves';
import type { LocalSeasonSave } from '../game/localSave';

type Props = {cards:CareerCard[];localSaving:boolean;onRestore:(save:LocalSeasonSave,name:string)=>void};
export function CloudCareers({cards,localSaving,onRestore}:Props){
  const [user,setUser]=useState<User|null>(null);
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [checkpoints,setCheckpoints]=useState<Checkpoint[]>([]);
  const [selected,setSelected]=useState('');
  const [confirmDelete,setConfirmDelete]=useState<Checkpoint|null>(null);
  const lock=useRef(false);
  const mounted=useRef(true);
  const activeAccount=useRef<string|null>(null);
  useEffect(()=>{
    mounted.current=true;
    const supabase=cloudClient();
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
      const next=session?.user??null;
      if(activeAccount.current!==next?.id){
        activeAccount.current=next?.id??null;
        setCheckpoints([]);setSelected('');setConfirmDelete(null);
      }
      setUser(next);
    });
    return ()=>{mounted.current=false;subscription.unsubscribe();};
  },[]);
  async function refresh(){
    const id=activeAccount.current;
    const rows=await listCloudCareers();
    if(mounted.current&&id===activeAccount.current)setCheckpoints(rows);
  }
  useEffect(()=>{
    if(!user?.id||!user.email_confirmed_at||user.is_anonymous)return;
    const id=user.id;
    void listCloudCareers().then(rows=>{
      if(mounted.current&&activeAccount.current===id)setCheckpoints(rows);
    }).catch(()=>{if(mounted.current&&activeAccount.current===id)setNotice('Cloud list unavailable. Try refreshing.');});
  },[user?.id,user?.email_confirmed_at,user?.is_anonymous]);
  async function act(work:()=>Promise<void>){
    if(lock.current)return;
    setBusy(true);lock.current=true;setNotice('');
    try{await work();}catch(error){if(mounted.current)setNotice(error instanceof Error?error.message:'Cloud request failed. Local careers are unchanged.');}
    finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  function authenticate(signup:boolean){
    void act(async()=>{
      const auth=cloudClient().auth;
      const credentials={email:email.trim(),password};
      setPassword('');
      const {data,error}=signup?await auth.signUp({...credentials,options:{emailRedirectTo:window.location.origin+'/'} }):await auth.signInWithPassword(credentials);
      if(error)throw new Error(signup?'Could not create account. Check email, password and beta invitation.':'Sign-in failed. Check your credentials and email confirmation.');
      if(mounted.current)setNotice(data.session?'Signed in. Backups are optional.':'Check your email to verify your account on this browser.');
    });
  }
  const verified=!!user?.email_confirmed_at&&!user?.is_anonymous;
  const usable=cards.filter(card=>!card.damaged);
  const careerId=usable.some(card=>card.id===selected)?selected:usable[0]?.id??'';
  return <section className="gm-menu-slot" aria-label="Cloud accounts and backups" aria-busy={busy}>
    <h3>Hardwood account <small>Private beta</small></h3>
    <p>Use a verified game account to make optional cloud copies of named GM careers. Solo saves still work offline. Cloud copies are not shared online leagues.</p>
    {!verified?<form onSubmit={e=>{e.preventDefault();authenticate(false);}}>
      <label className="gm-career-name">Email <input type="email" required autoComplete="email" maxLength={254} value={email} disabled={busy} onChange={e=>setEmail(e.target.value)}/></label>
      <label className="gm-career-name">Password <input type="password" required minLength={8} autoComplete="current-password" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
      <div className="gm-menu-actions">
        <button type="submit" className="gm-menu-button gm-menu-primary" disabled={busy}>Sign in</button>
        <button type="button" className="gm-menu-button" disabled={busy||!email.trim()||password.length<8} onClick={()=>authenticate(true)}>Create account</button>
      </div>
      <p>Confirmation is required. Keep your password private. Free beta email delivery may be restricted.</p>
      {user&&<button type="button" className="gm-menu-button" disabled={busy} onClick={()=>void act(async()=>{await cloudClient().auth.signOut();})}>Sign out</button>}
    </form>:<>
      <p>Signed in as {user?.email}.</p>
      <div className="gm-menu-actions">
        <button className="gm-menu-button" disabled={busy} onClick={()=>void act(refresh)}>Refresh cloud list</button>
        <button className="gm-menu-button" disabled={busy} onClick={()=>void act(async()=>{const {error}=await cloudClient().auth.signOut();if(error)throw new Error('Sign out failed. Try again.');setNotice('Signed out.');})}>Sign out</button>
      </div>
      {usable.length>0&&<><label className="gm-career-name">Local career <select value={careerId} disabled={busy||localSaving} onChange={e=>setSelected(e.target.value)}>
        {usable.map(card=><option key={card.id} value={card.id}>{card.name}</option>)}
      </select></label>
      <button className="gm-menu-button gm-menu-primary" disabled={busy||localSaving||!careerId} onClick={()=>void act(async()=>{const message=await backupNamedCareer(careerId);await refresh();if(mounted.current)setNotice(message);})}>Back up last saved checkpoint</button></>}
      <p>Up to 16 checkpoints or 32 MB per account. Restoring always makes a new local career; nothing is overwritten.</p>
      {!checkpoints.length&&<p>No cloud checkpoints shown.</p>}
      {checkpoints.map(checkpoint=><section className="gm-legacy-entry" key={checkpoint.career_id+':'+checkpoint.revision}>
        <strong>{checkpoint.label}</strong><p>Checkpoint {checkpoint.revision} · {new Date(checkpoint.created_at).toLocaleString('en-GB')}</p>
        <div className="gm-menu-actions">
          <button className="gm-menu-button" disabled={busy} onClick={()=>void act(async()=>{const copy=await restoreCloudCareer(checkpoint);if(mounted.current)onRestore(copy.save,copy.name);})}>Restore as new career</button>
          <button className="gm-menu-button" disabled={busy} onClick={()=>setConfirmDelete(checkpoint)}>Remove cloud copy</button>
        </div>
      </section>)}
      {confirmDelete&&<section className="gm-menu-slot" role="group" aria-label="Confirm cloud removal"><p>Remove this cloud checkpoint? Local careers are unaffected.</p>
        <div className="gm-menu-actions"><button className="gm-menu-button" disabled={busy} onClick={()=>void act(async()=>{await deleteCloudCheckpoint(confirmDelete);setConfirmDelete(null);await refresh();setNotice('Cloud copy removed.');})}>Remove cloud copy permanently</button><button className="gm-menu-button" disabled={busy} onClick={()=>setConfirmDelete(null)}>Cancel</button></div>
      </section>}
    </>}
    {notice&&<p role="status">{notice}</p>}
  </section>;
}
