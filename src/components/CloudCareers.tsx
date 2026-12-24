import { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { backupNamedCareer, cloudClient, deleteCloudCheckpoint, listCloudCareers, restoreCloudCareer, type Checkpoint } from '../game/cloudCareers';
import { cloudGoogleEnabled, cloudRecoveryEnabled, cloudReturnMode, cloudReturnUrl, clearCloudReturn } from '../game/cloudConfig';
import { type CareerCard } from '../game/namedSaves';
import type { LocalSeasonSave } from '../game/localSave';

type Props = {cards:CareerCard[];localSaving:boolean;onRestore:(save:LocalSeasonSave,name:string)=>void};
export function CloudCareers({cards,localSaving,onRestore}:Props){
  const [user,setUser]=useState<User|null>(null);
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [recovery,setRecovery]=useState<'waiting'|'ready'|null>(()=>cloudReturnMode()==='recovery'?'waiting':null);
  const [newPassword,setNewPassword]=useState('');
  const [verifyPassword,setVerifyPassword]=useState('');
  const recoveryAccount=useRef<string|null>(null);
  const returnMode=useRef(cloudReturnMode());
  const [checkpoints,setCheckpoints]=useState<Checkpoint[]>([]);
  const [selected,setSelected]=useState('');
  const [confirmDelete,setConfirmDelete]=useState<Checkpoint|null>(null);
  const lock=useRef(false);
  const mounted=useRef(true);
  const activeAccount=useRef<string|null>(null);
  useEffect(()=>{
    mounted.current=true;
    const supabase=cloudClient();
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      const next=session?.user??null;
      if(activeAccount.current!==next?.id){
        activeAccount.current=next?.id??null;
        setCheckpoints([]);setSelected('');setConfirmDelete(null);
      }
      setUser(next);
      if(event==='PASSWORD_RECOVERY'&&next?.id&&next.email_confirmed_at&&!next.is_anonymous&&cloudRecoveryEnabled()){
        recoveryAccount.current=next.id;
        setRecovery('ready');
      } else if(recoveryAccount.current&&recoveryAccount.current!==next?.id){
        recoveryAccount.current=null;setRecovery('waiting');setNewPassword('');setVerifyPassword('');
      }
      // Do not call any auth operation from this synchronous subscription.

    });
    if(returnMode.current){
      void supabase.auth.initialize().then(({error})=>{
        if(!mounted.current)return;
        if(error)setNotice('This account link could not be verified. If it expired or opened in another browser, request a fresh link here.');
        if(returnMode.current==='signin')clearCloudReturn();
      }).catch(()=>{if(mounted.current)setNotice('Account callback unavailable. Your local careers are unchanged.');});
    }
    return ()=>{mounted.current=false;subscription.unsubscribe();};
  },[]);
  async function refresh(){
    const id=activeAccount.current;
    const rows=await listCloudCareers();
    if(mounted.current&&id===activeAccount.current)setCheckpoints(rows);
  }
  useEffect(()=>{
    if(recovery||!user?.id||!user.email_confirmed_at||user.is_anonymous)return;
    const id=user.id;
    void listCloudCareers().then(rows=>{
      if(mounted.current&&activeAccount.current===id)setCheckpoints(rows);
    }).catch(()=>{if(mounted.current&&activeAccount.current===id)setNotice('Cloud list unavailable. Try refreshing.');});
  },[user?.id,user?.email_confirmed_at,user?.is_anonymous,recovery]);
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
      const {data,error}=signup?await auth.signUp({...credentials,options:{emailRedirectTo:cloudReturnUrl('signin')} }):await auth.signInWithPassword(credentials);
      if(error)throw new Error(signup?'Could not create account. Check email, password and beta invitation.':'Sign-in failed. Check your credentials and email confirmation.');
      if(mounted.current)setNotice(data.session?'Signed in. Backups are optional.':'Check your email to verify your account on this browser.');
    });
  }
  function requestRecovery(){
    if(!cloudRecoveryEnabled())return;
    const address=email.trim();
    if(!address||!address.includes('@'))return;
    void act(async()=>{
      // No per-address delivery or existence signal, including provider-controlled errors.
      try { await cloudClient().auth.resetPasswordForEmail(address,{redirectTo:cloudReturnUrl('recovery')}); }
      catch { /* The same message is shown for failed and accepted requests. */ }
      if(mounted.current)setNotice('If the address is eligible, open the reset link in this same browser. Delivery is not guaranteed; try later or contact beta support if no email arrives. Local careers are unchanged.');
    });
  }
  function google(){
    if(!cloudGoogleEnabled())return;
    void act(async()=>{
      const {error}=await cloudClient().auth.signInWithOAuth({provider:'google',options:{redirectTo:cloudReturnUrl('signin')}});
      if(error)throw new Error('Google sign-in could not start. Try email or return later.');
    });
  }
  function finishRecovery(){
    const id=recoveryAccount.current;
    if(recovery!=='ready'||!id||!cloudRecoveryEnabled()||newPassword.length<8||newPassword!==verifyPassword)return;
    void act(async()=>{
      const auth=cloudClient().auth;
      const {data,error}=await auth.getUser();
      if(error||data.user?.id!==id||activeAccount.current!==id||recoveryAccount.current!==id)throw new Error('Recovery session changed. Request a new link.');
      const password=newPassword;
      const updated=await auth.updateUser({password});
      if(updated.error||updated.data.user?.id!==id)throw new Error('Password could not be updated. Request another link if expired.');
      const out=await auth.signOut({scope:'local'});
      if(!mounted.current)return;
      recoveryAccount.current=null;setRecovery(null);setNewPassword('');setVerifyPassword('');clearCloudReturn();
      setNotice(out.error?'Password changed. Sign out manually before leaving this device.':'Password changed. Sign in again with your new password.');
    });
  }
  function cancelRecovery(){
    void act(async()=>{
      const {error}=await cloudClient().auth.signOut({scope:'local'});
      if(error)throw new Error('Could not end this account session. Try again.');
      if(!mounted.current)return;
      recoveryAccount.current=null;setRecovery(null);setNewPassword('');setVerifyPassword('');clearCloudReturn();setNotice('Recovery closed. Request a fresh link when ready.');
    });
  }
  const verified=!!user?.email_confirmed_at&&!user?.is_anonymous;
  const usable=cards.filter(card=>!card.damaged);
  const careerId=usable.some(card=>card.id===selected)?selected:usable[0]?.id??'';
  return <section className="gm-menu-slot" aria-label="Cloud accounts and backups" aria-busy={busy}>
    <h3>Hardwood account <small>Private beta</small></h3>
    <p>Use a verified game account to make optional cloud copies of named GM careers. Solo saves still work offline. Cloud copies are not shared online leagues.</p>
    {recovery?<form onSubmit={e=>{e.preventDefault();finishRecovery();}}>
      <h4>Reset your password</h4>
      {recovery==='ready'&&cloudRecoveryEnabled()?<>
        <p>Verified recovery session for {user?.email}. Choose a new password.</p>
        <label className="gm-career-name">New password <input type="password" minLength={8} required autoComplete="new-password" value={newPassword} disabled={busy} onChange={e=>setNewPassword(e.target.value)}/></label>
        <label className="gm-career-name">Repeat new password <input type="password" minLength={8} required autoComplete="new-password" value={verifyPassword} disabled={busy} onChange={e=>setVerifyPassword(e.target.value)}/></label>
        <button type="submit" className="gm-menu-button gm-menu-primary" disabled={busy||newPassword.length<8||newPassword!==verifyPassword}>Set new password</button>
      </>:<p>Waiting for a verified password recovery session. If the link has expired, was reopened or came from another browser, request a new one.</p>}
      <button type="button" className="gm-menu-button" disabled={busy} onClick={cancelRecovery}>Close recovery and sign out</button>
    </form>:!verified?<form onSubmit={e=>{e.preventDefault();authenticate(false);}}>
      <label className="gm-career-name">Email <input type="email" required autoComplete="email" maxLength={254} value={email} disabled={busy} onChange={e=>setEmail(e.target.value)}/></label>
      <label className="gm-career-name">Password <input type="password" required minLength={8} autoComplete="current-password" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
      <div className="gm-menu-actions">
        <button type="submit" className="gm-menu-button gm-menu-primary" disabled={busy}>Sign in</button>
        <button type="button" className="gm-menu-button" disabled={busy||!email.trim()||password.length<8} onClick={()=>authenticate(true)}>Create account</button>
      </div>
      {cloudRecoveryEnabled()&&<button type="button" className="gm-menu-button" disabled={busy||!email.trim()||!email.includes('@')} onClick={requestRecovery}>Send password reset link</button>}
      {cloudGoogleEnabled()&&<button type="button" className="gm-menu-button" disabled={busy} onClick={google}>Sign in with Google</button>}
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
