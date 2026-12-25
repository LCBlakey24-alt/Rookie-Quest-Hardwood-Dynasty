/** Local synthetic accounts only. Never included in the hosted trial build. */
import {createRoot} from 'react-dom/client';
import {PrivateTrialApp} from '../../../private-trial/PrivateTrialApp';
import type {ExistingAccountAuth} from '../../../private-trial/trialAuth';
let token:string|null=null;
const auth:ExistingAccountAuth={
 async signIn(email,password){token=password==='synthetic-test-only'?({'host@example.invalid':'local-test-host','friend@example.invalid':'local-test-friend','outsider@example.invalid':'local-test-outsider'} as Record<string,string>)[email]??null:null;return !!token},
 async getToken(){return token},
 async signOut(){token=null},
 onSignedOut(){return()=>{}},
};
createRoot(document.querySelector('#root')!).render(<PrivateTrialApp auth={auth} writeMode={new URLSearchParams(location.search).get('mode')==='readonly'?'readonly':'safe'}/>);
