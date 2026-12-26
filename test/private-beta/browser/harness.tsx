/** Synthetic browser test entry, never imported by the production game. */
import {createRoot} from 'react-dom/client';
import {PrivateLeaguePanel} from '../../../src/components/PrivateLeaguePanel';
import {createSharedLeagueClient} from '../../../src/game/sharedLeagueClient';
const seat=new URL(location.href).searchParams.get('seat');
if(seat!=='host'&&seat!=='friend')throw Error('Synthetic test seat required');
const client=createSharedLeagueClient({getToken:async()=>seat==='host'?'local-test-host':'local-test-friend'});
const hosting=new URL(location.href).searchParams.get('hosting')==='1';
createRoot(document.querySelector('#root')!).render(<PrivateLeaguePanel client={client} hostedCreationAvailable={hosting} communityLeaguesAvailable={hosting}/>);
