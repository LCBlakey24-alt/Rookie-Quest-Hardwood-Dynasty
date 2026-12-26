/** Exact central #40 backchannel signature framing, title-side only. */
import {Buffer} from 'node:buffer';
import {createHmac,randomBytes} from 'node:crypto';
import {sha256,opaque} from './titleOidcClient.mjs';
export const BACKCHANNEL_PATH='/api/account-backchannel';
const safeOpaque=v=>typeof v==='string'&&opaque.test(v);
function key(raw){
 if(typeof raw!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(raw))return null;
 const bytes=Buffer.from(raw,'base64');return bytes.length===32&&bytes.toString('base64')===raw?bytes:null;
}
const signature=(secret,timestamp,nonce,body)=>createHmac('sha256',secret).update(JSON.stringify(['rq-hardwood-backchannel-v1','POST',BACKCHANNEL_PATH,timestamp,nonce,sha256(body)])).digest('hex');
export function signTitleBackchannelRequest({sharedKey,body,clock=Date.now,nonce=randomBytes(32).toString('base64url')}={}){
 const secret=key(sharedKey);
 if(!secret||!safeOpaque(nonce))throw Error('Backchannel unavailable.');
 const raw=JSON.stringify(body),timestamp=String(clock());
 if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>40000||!/^\d{13}$/.test(timestamp))throw Error('Backchannel unavailable.');
 return Object.freeze({method:'POST',path:BACKCHANNEL_PATH,headers:Object.freeze({'content-type':'application/json','x-rq-timestamp':timestamp,'x-rq-nonce':nonce,'x-rq-signature':signature(secret,timestamp,nonce,raw)}),body:raw});
}
