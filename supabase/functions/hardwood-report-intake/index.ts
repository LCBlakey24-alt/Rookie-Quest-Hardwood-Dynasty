// Deliberately narrow gateway: the Vercel server has a random report-only token,
// never the database's service key. Only its digest lives in Postgres.
const MAX_BODY = 3_400_000;
const response = (status: number, body: object) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const hex = (bytes: Uint8Array) => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const digest = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))));
function equalDigest(a: string, b: string) {
  if (a.length!==64 || b.length!==64) return false;
  let different=0;
  for(let i=0;i<64;i++) different |= a.charCodeAt(i)^b.charCodeAt(i);
  return different===0;
}
Deno.serve(async req=>{
  if(req.method!=='POST')return response(405,{error:'Method not allowed'});
  const token=req.headers.get('x-hardwood-report-token')??'';
  if(!/^[a-f0-9]{64}$/.test(token))return response(401,{error:'Unauthorized'});
  try{
    const base=Deno.env.get('SUPABASE_URL');
    const keys=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');
    const key=keys.default??Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if(!base||!key)return response(503,{error:'Unavailable'});
    const headers: Record<string,string>={apikey:key,'Content-Type':'application/json'};
    if(key.startsWith('ey'))headers.Authorization='Bearer '+key;
    const credentials=await fetch(base+'/rest/v1/hardwood_report_gateway?select=token_digest&id=eq.production',{headers});
    if(!credentials.ok)return response(503,{error:'Unavailable'});
    const records=await credentials.json();
    if(!Array.isArray(records)||records.length!==1||!equalDigest(await digest(token),records[0].token_digest))return response(401,{error:'Unauthorized'});
    const declared=Number(req.headers.get('content-length'));
    if(declared>MAX_BODY)return response(413,{error:'Too large'});
    if(!req.body)return response(400,{error:'Invalid report'});
    const reader=req.body.getReader();
    const chunks: Uint8Array[]=[];
    let length=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      length+=value.byteLength;
      if(length>MAX_BODY){await reader.cancel();return response(413,{error:'Too large'});}
      chunks.push(value);
    }
    const bytes=new Uint8Array(length);let offset=0;
    for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength;}
    let input;
    try {input=JSON.parse(new TextDecoder().decode(bytes));}catch{return response(400,{error:'Invalid report'});}
    const {report,rateKey}=input??{};
    if(!report||typeof report!=='object'||Array.isArray(report)||typeof report.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(report.id)||typeof rateKey!=='string'||!/^[0-9a-f]{64}$/.test(rateKey))return response(400,{error:'Invalid report'});
    const saved=await fetch(base+'/rest/v1/rpc/hardwood_submit_report',{method:'POST',headers,body:JSON.stringify({report_data:report,sender_key:rateKey})});
    if(!saved.ok)return response(503,{error:'Unavailable'});
    const outcome=await saved.json();
    if(!['accepted','limited','duplicate'].includes(outcome))return response(503,{error:'Unavailable'});
    return response(200,{outcome});
  }catch{return response(503,{error:'Unavailable'});}
});
