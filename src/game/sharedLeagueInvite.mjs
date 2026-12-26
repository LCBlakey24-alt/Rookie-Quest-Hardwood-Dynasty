// One shareable invitation contains the non-secret world ID and the existing
// one-time, server-generated 256-bit token. It is never a URL or a new credential.
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
export function formatLeagueInvite(worldId,token){
 if(typeof worldId!=='string'||!idPattern.test(worldId)||typeof token!=='string'||!tokenPattern.test(token))throw Error('Invalid league invitation');
 return 'HC1.'+worldId.toLowerCase()+'.'+token;
}
export function decodeLeagueInvite(code,legacyWorldId=''){
 if(typeof code!=='string'||code.length>100)return null;
 const value=code.trim(), parts=value.split('.');
 if(parts.length===3&&parts[0]==='HC1'&&idPattern.test(parts[1])&&tokenPattern.test(parts[2]))return {worldId:parts[1].toLowerCase(),token:parts[2]};
 // Old invitations still work with the separately supplied league ID.
 if(tokenPattern.test(value)&&typeof legacyWorldId==='string'&&idPattern.test(legacyWorldId.trim()))return {worldId:legacyWorldId.trim().toLowerCase(),token:value};
 return null;
}
