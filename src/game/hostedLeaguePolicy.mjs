// Explicit connected competition systems, not country-name or continent matching.
// Existing cross-country test worlds remain readable; only new player-hosted
// worlds use this catalogue. A cross-border competition remains one league.
const system=(id,label,leagues)=>Object.freeze({id,label,leagues:Object.freeze(leagues)});
export const hostedLeagueSystems=Object.freeze([
 system('britain','Great Britain',['BSBL']),system('north-america','North American league (US & Canada)',['NABL']),
 system('iberia','Iberian promotion and relegation system',['IBL','IB2']),system('continental-europe','European Continental League',['ECL']),
 system('france','France',['FPL']),system('germany','Germany',['GBL']),system('italy','Italy',['IPL']),
 system('turkiye','Türkiye',['TSL']),system('lithuania','Lithuania',['LPL']),system('greece','Greece',['HBL']),
 system('brazil','Brazil',['BPL']),system('argentina','Argentina',['APL']),system('oceania','Oceania league (Australia & New Zealand)',['OPS']),
 system('south-korea','South Korea',['KPL']),system('china','China',['CPL']),system('japan','Japan',['JPL'])
]);
export const hostedLeagueSystem=id=>typeof id==='string'?hostedLeagueSystems.find(s=>s.id===id):undefined;
const exact=(value,...keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const validCap=n=>Number.isSafeInteger(n)&&n>=2&&n<=16;
export function parseHostedLeagueSettings(input,{communityEnabled=false,timedDaysEnabled=false}={}){
 if(!exact(input,'systemId','visibility','difficulty','maxManagers','timedDayMinutes')||!hostedLeagueSystem(input.systemId)||
 !['private','public'].includes(input.visibility)||input.visibility==='public'&&communityEnabled!==true||
 !['rookie','standard','veteran'].includes(input.difficulty)||!validCap(input.maxManagers)||
 !(input.timedDayMinutes===null||timedDaysEnabled===true&&Number.isSafeInteger(input.timedDayMinutes)&&input.timedDayMinutes>=5&&input.timedDayMinutes<=60))return null;
 return {systemId:input.systemId,visibility:input.visibility,difficulty:input.difficulty,maxManagers:input.maxManagers,timedDayMinutes:input.timedDayMinutes};
}
export function validHostedLeagueMetadata(meta,opening){
 if(!exact(meta,'systemId','visibility','maxManagers')||!hostedLeagueSystem(meta.systemId)||!['private','public'].includes(meta.visibility)||!validCap(meta.maxManagers)||
 !Array.isArray(opening?.clubs)||opening.clubs.length<meta.maxManagers||!Array.isArray(opening?.fixtures))return false;
 const allowed=hostedLeagueSystem(meta.systemId).leagues;
 const actual=new Set(opening.clubs.map(c=>c.league));
 // Both connected divisions must be present; no unrelated or missing leagues,
 // including fixtures referencing a different competition.
 return actual.size===allowed.length&&allowed.every(l=>actual.has(l))&&opening.fixtures.every(f=>actual.has(f.league));
}
export function hostedWorldCapacity(state){
 const clubs=Array.isArray(state?.opening?.clubs)?state.opening.clubs.length:0;
 if(state?.hostedLeague===undefined)return Math.min(16,clubs);
 return validHostedLeagueMetadata(state.hostedLeague,state.opening)?state.hostedLeague.maxManagers:0;
}
