import {useEffect,useMemo,useState,type FormEvent} from 'react';
import {PrivateLeaguePanel} from '../src/components/PrivateLeaguePanel';
import {createTrialSession,type ExistingAccountAuth,type TrialWriteMode} from './trialAuth';
import './trial.css';
export function PrivateTrialApp({auth,fetchImpl=fetch,writeMode='readonly'}:{auth:ExistingAccountAuth;fetchImpl?:typeof fetch;writeMode?:TrialWriteMode}){
 const session=useMemo(()=>createTrialSession(auth,fetchImpl),[auth,fetchImpl]);
 const [signedIn,setSignedIn]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 useEffect(()=>auth.onSignedOut(()=>{session.invalidate();setSignedIn(false);setPassword('');setNotice('Sign in again to reopen your private campaign.')}),[auth,session]);
 async function signIn(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setNotice('');
  try{const ok=await session.signIn(email.trim(),password);setSignedIn(ok);if(!ok)setNotice('Sign-in unavailable. Use an existing invited Hardwood account or contact the trial operator.');else setEmail('');}
  finally{setPassword('');setBusy(false)}
 }
 async function signOut(){setSignedIn(false);setPassword('');setEmail('');setNotice('Signed out. Your shared campaign is preserved on the server.');await session.signOut();}
 if(signedIn)return <PrivateLeaguePanel client={session.client} timedDaysAvailable={false} actionsAvailable={writeMode!=='readonly'} liveCreationAvailable={writeMode==='live'} onSignOut={()=>void signOut()}/>;
 return <main className="private-trial-login"><section><p className="trial-eyebrow">INVITATION-ONLY · UNTIMED TRIAL</p><h1>Hardwood Champions</h1><h2>Sign in to a private campaign</h2>
 <p>Use an existing invited Hardwood account. New account registration, email recovery, and timed days are not available in this trial.</p>
 <form onSubmit={e=>void signIn(e)}><label>Email<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/></label>
 <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></label>
 <button type="submit" disabled={busy||!email||!password}>{busy?'Signing in…':'Sign in'}</button></form>
 {notice&&<p role="status">{notice}</p>}<p className="trial-note">Your session stays in this tab. Sign in again on another device to find your shared league.</p>
 </section></main>;
}
