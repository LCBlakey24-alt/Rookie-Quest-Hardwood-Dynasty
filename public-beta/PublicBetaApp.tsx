import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {PrivateLeaguePanel} from '../src/components/PrivateLeaguePanel';
import {createTrialSession} from '../private-trial/trialAuth';
import {type PublicAccountAuth,type PublicBetaConfig,type Callback,validEmail,validPassword} from './accountAuth';
import '../private-trial/trial.css';
import './account.css';
import {PrivacyNotice} from './PrivacyNotice';
type Page='signin'|'signup'|'reset'|'resend'|'callback'|'new-password';
export function PublicBetaApp({auth,config,callback,fetchImpl=fetch}:{auth:PublicAccountAuth;config:PublicBetaConfig;callback:Callback|null;fetchImpl?:typeof fetch}){
 const session=useMemo(()=>createTrialSession(auth,fetchImpl),[auth,fetchImpl]);
 const [page,setPage]=useState<Page>(callback?'callback':'signin'),[signedIn,setSignedIn]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[repeat,setRepeat]=useState(''),[adult,setAdult]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[privacyOpen,setPrivacyOpen]=useState(false);
 const link=useRef(callback),lock=useRef(false),lastEmail=useRef(0);
 useEffect(()=>auth.onSignedOut(()=>{session.invalidate();setSignedIn(false)}),[auth,session]);
 function go(next:Page){link.current=null;setPage(next);setPassword('');setRepeat('');setAdult(false);setNotice('');}
 async function act(work:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setNotice('');try{await work()}catch{setNotice('Account service unavailable. Try again later.')}finally{setBusy(false);lock.current=false;setPassword('');setRepeat('')}}
 function submit(e:FormEvent){e.preventDefault();void act(async()=>{
  if(page==='signin'){const ok=await session.signIn(email.trim(),password);setSignedIn(ok);setNotice(ok?'':'Sign-in unavailable. Verify your email, check credentials, or contact beta support about account approval.');if(ok)setEmail('');return}
  if(page==='new-password'){const ok=await auth.changePassword(password,repeat);if(ok){go('signin');setNotice('Password changed. Sign in with your new password.')}else setNotice('Password could not be changed. Request a fresh recovery link.');return}
  if(lastEmail.current>Date.now()-60000){setNotice('Please wait a minute before requesting another email.');return}
  lastEmail.current=Date.now();if(page==='signup'&&config.admissionsOpen)await auth.register(email.trim(),password,adult);else if(page==='resend')await auth.resend(email.trim());else if(page==='reset')await auth.requestReset(email.trim());
  go('signin');setNotice('If this address is eligible, check its inbox for the account link. Delivery may take a few minutes. No account status is disclosed here.');
 })}
 async function openLink(){await act(async()=>{const c=link.current;link.current=null;if(!c)return;
  if(c.kind==='recovery'&&await auth.beginRecovery(c)){setPage('new-password');return}
  const ok=c.kind==='email'&&await auth.confirm(c);go('signin');setNotice(ok?'Email verified. Sign in after beta approval.':'Link invalid, used or expired. Request a fresh one.');})}
 async function out(){setSignedIn(false);go('signin');await session.signOut();setNotice('Signed out; your campaigns are stored on the server.')}
 const support=<><p className="trial-note">Account approval, export or deletion: <a href={'mailto:'+config.supportEmail}>{config.supportEmail}</a>. Never send a password, verification link or child details. Internal owner test only: two preapproved adult accounts, no public sign-up, directory or chat.</p><button type="button" onClick={()=>setPrivacyOpen(true)}>Privacy notice</button></>;
 const privacy=<PrivacyNotice open={privacyOpen} onClose={()=>setPrivacyOpen(false)} supportEmail={config.supportEmail}/>;
 if(signedIn)return <><PrivateLeaguePanel client={session.client} timedDaysAvailable={false} actionsAvailable={config.writeMode==='safe'} liveCreationAvailable={false} onSignOut={()=>void out()} onPrivacy={()=>setPrivacyOpen(true)} internalOwnerTest/>{privacy}</>;
 return <><main className="private-trial-login"><section><p className="trial-eyebrow">INTERNAL OWNER TEST · TWO APPROVED ACCOUNTS</p><h1>Hardwood Champions</h1>
 <h2>{page==='signup'?'Create an account':page==='reset'?'Request password reset':page==='resend'?'Resend verification':page==='callback'?'Account email link':page==='new-password'?'Set a new password':'Sign in to your league'}</h2>
 {page==='callback'?<><p>Confirm the account request below. Opening this page alone does not use the email link.</p><button disabled={busy||!link.current} onClick={()=>void openLink()}>{callback?.kind==='recovery'?'Continue password reset':'Verify email'}</button><button disabled={busy} onClick={()=>go('signin')}>Cancel</button></>:
 <form onSubmit={submit}>
 {page!=='new-password'&&<label>Email<input required type="email" maxLength={254} autoComplete="email" value={email} disabled={busy} onChange={e=>setEmail(e.target.value)}/></label>}
 {!['reset','resend'].includes(page)&&<label>{page==='new-password'?'New password':'Password'}<input required type="password" autoComplete={page==='signin'?'current-password':'new-password'} maxLength={128} minLength={page==='signin'?1:12} value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>}
 {page==='new-password'&&<label>Repeat new password<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={repeat} disabled={busy} onChange={e=>setRepeat(e.target.value)}/></label>}
 {page==='signup'&&<><p>Use 12 or more characters. Email verification and operator approval are required. Read the privacy notice before creating your account. We use email, password authentication and your adult declaration to register you.</p><label><input type="checkbox" checked={adult} required disabled={busy} onChange={e=>setAdult(e.target.checked)}/> I am 18 or over and this is one of the two owner-approved internal test addresses.</label></>}
 <button type="submit" disabled={busy||(page!=='new-password'&&!validEmail(email))||(page==='signin'&&!password)||(page==='signup'&&(!adult||!validPassword(password)))||(page==='new-password'&&(!validPassword(password)||password!==repeat))}>{busy?'Please wait…':page==='signup'?'Create account':page==='reset'?'Send reset link':page==='resend'?'Send verification link':page==='new-password'?'Change password':'Sign in'}</button>
 </form>}
 {page==='signin'?<>{config.admissionsOpen?<button disabled={busy} onClick={()=>go('signup')}>Create account</button>:<p>Internal test registrations are paused. Existing approved owner accounts and recovery still work.</p>}<button disabled={busy} onClick={()=>go('reset')}>Forgot password?</button><button disabled={busy} onClick={()=>go('resend')}>Resend verification link</button></>:page!=='callback'&&<button disabled={busy} onClick={()=>void act(async()=>{await auth.cancel();go('signin')})}>Return to sign in</button>}
 {notice&&<p role="status">{notice}</p>}{support}</section></main>{privacy}</>;
}
