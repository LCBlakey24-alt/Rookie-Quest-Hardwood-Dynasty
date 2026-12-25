import {useEffect,useRef} from 'react';
import {betaPrivacyController,betaPrivacyNoticeVersion,betaPrivacySections} from './privacyNotice';
/** A native modal keeps the notice available before collection and during
 * gameplay without sending any new request or exposing session/invite details. */
export function PrivacyNotice({open,onClose,supportEmail}:{open:boolean;onClose:()=>void;supportEmail:string}){
 const dialog=useRef<HTMLDialogElement>(null),closeButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  const d=dialog.current;if(!d)return;
  if(open&&!d.open){d.showModal();closeButton.current?.focus()}
  else if(!open&&d.open)d.close();
 },[open]);
 return <dialog ref={dialog} className="beta-privacy-dialog" aria-labelledby="beta-privacy-title" onClose={onClose}>
  <header><div><h2 id="beta-privacy-title">Privacy notice</h2><p>Hardwood Champions internal owner test · Notice version {betaPrivacyNoticeVersion}</p></div><button ref={closeButton} type="button" onClick={onClose}>Close privacy notice</button></header>
  <div className="beta-privacy-content" tabIndex={0} aria-label="Privacy notice content">
   <p><strong>Controller:</strong> {betaPrivacyController}</p>
   <p><strong>Privacy contact:</strong> <a href={'mailto:'+supportEmail}>{supportEmail}</a></p>
   {betaPrivacySections.map(s=><section key={s.title}><h3>{s.title}</h3><p>{s.text}</p></section>)}
   <p>To complain to the regulator, visit the <a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noreferrer">Information Commissioner’s Office</a>.</p>
  </div>
 </dialog>;
}
