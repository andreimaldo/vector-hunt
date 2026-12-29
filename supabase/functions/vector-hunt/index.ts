import { replay } from './replay.js';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
const answer=(body,status=200)=>Response.json(body,{status,headers:{...cors,'Cache-Control':'no-store'}});
async function fingerprint(value){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return answer({},405);
 try{
  const auth=req.headers.get('authorization');
  if(!auth?.startsWith('Bearer '))return answer({},401);
  const url=Deno.env.get('SUPABASE_URL');
  const secret=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!secret||!url)throw Error('configuration');
  const who=await fetch(url+'/auth/v1/user',{headers:{apikey:secret,Authorization:auth}});
  if(!who.ok)return answer({},401);
  const user=await who.json();
  if(!user.id||!user.email_confirmed_at||!/^[a-z0-9_]{3,20}@players\.vectorhunt\.invalid$/.test(user.email))return answer({},403);
  const rpc=async(action:string,oldHash:string|null,newHash:string|null,result:{level:number,score:number}|null=null)=>{
   const headers:Record<string,string>={apikey:secret,'Content-Type':'application/json'};
   if(!secret.startsWith('sb_secret_'))headers.Authorization='Bearer '+secret;
   const res=await fetch(url+'/rest/v1/rpc/vh_guard',{method:'POST',headers,body:JSON.stringify({
    p_user:user.id,p_action:action,p_old:oldHash,p_new:newHash,
    p_level:result?.level??null,p_score:result?.score??null
   })});
   if(!res.ok)throw Error('database');
   return await res.json()===true;
  };
  const raw=await req.text();
  if(raw.length>600000)return answer({},413);
  const body=JSON.parse(raw);
  if(body.action==='start'){
   const seed=crypto.getRandomValues(new Uint32Array(1))[0]||42;
   const ticket=JSON.stringify({seed,started:Date.now(),ticks:0,score:0,nonce:crypto.randomUUID()});
   if(!await rpc('start',null,await fingerprint(ticket)))return answer({},429);
   return answer({ticket,seed});
  }
  if(body.action!=='verify'||!Array.isArray(body.moves)||typeof body.ticket!=='string')return answer({},400);
  const old=await fingerprint(body.ticket);
  if(!await rpc('check',old,null))return answer({},409);
  const data=JSON.parse(body.ticket);
  const ticks=data.ticks+body.moves.length;
  if(ticks>120*((Date.now()-data.started)/1000+.25))return answer({},422);
  let state;
  try{state=replay(data,body.moves,body.result)}catch{return answer({},422)}
  const ticket=JSON.stringify({state,started:data.started,ticks,score:body.result?.score??data.score});
  if(!await rpc('advance',old,await fingerprint(ticket),body.result))return answer({},409);
  return answer({ticket});
 }catch{return answer({},500)}
});
