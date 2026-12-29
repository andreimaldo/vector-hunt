const leaderboard = (() => {
 const url=SUPABASE_URL.trim().replace(/\/+$/,'');
 const key=SUPABASE_PUBLISHABLE_KEY.trim();
 const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && key.startsWith('sb_publishable_');
 const byId=id=>document.getElementById(id);
 async function request(path,body,token){
  if(!configured)throw new Error('Supabase is not configured.');
  const headers={apikey:key,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const response=await fetch(url+path,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Object.assign(new Error('Request failed'),{status:response.status});
  return response.status===204?null:response.json();
 }
 let loadId=0;
 async function loadBoard(){
  const id=++loadId;
  const ranking=byId('ranking'),message=byId('boardMessage');
  ranking.replaceChildren();
  message.hidden=false;
  message.textContent='Loading scores…';
  try{
   const rows=await request('/rest/v1/rpc/vh_top100',{});
   if(id!==loadId)return;
   for(const [index,row] of rows.slice(0,100).entries()){
    const tr=document.createElement('tr');
    for(const value of [index+1,row.username,row.games_played,row.highest_level,row.highest_score]){
     const td=document.createElement('td');
     td.textContent=String(value);
     tr.append(td);
    }
    ranking.append(tr);
   }
   message.hidden=rows.length>0;
   message.textContent=rows.length?'':'No games played yet.';
  }catch{
   message.textContent=configured?'Scores unavailable. Reopen the leaderboard to retry.':'Supabase is not configured yet.';
  }
 }
 byId('showBoard').onclick=()=>{
  pause();
  byId('leaderboard').showModal();
  loadBoard();
 };
 byId('closeBoard').onclick=()=>byId('leaderboard').close();
 const msg=text=>byId('sync').textContent=text;
 const login=byId('login'),dialog=byId('account'),form=byId('authForm');
 let lastVerified=0,session=null,ticket=null,queue=Promise.resolve(),moves=[],cycles=0,failed=false,busy=false;
 if(!configured){login.hidden=true;msg('Local play · Leaderboard not connected')}
 login.onclick=async()=>{
  login.disabled=true;
  msg('Checking leaderboard…');
  try{
   const headers={apikey:key};
   const [settings,board,verifier]=await Promise.all([
    fetch(url+'/auth/v1/settings',{headers,signal:AbortSignal.timeout(10000)}),
    fetch(url+'/rest/v1/rpc/vh_top100',{method:'HEAD',headers,signal:AbortSignal.timeout(10000)}),
    fetch(url+'/functions/v1/hyper-worker',{method:'OPTIONS',headers,signal:AbortSignal.timeout(10000)})
   ]);
   const auth=await settings.json();
   if(login.hidden)return;
   if(!settings.ok||!auth.mailer_autoconfirm||!board.ok||!verifier.ok){
    msg('Leaderboard setup pending · Local play available');
    return;
   }
   msg('Sign in before playing to rank.');
   dialog.showModal();
  }catch{if(!login.hidden)msg('Leaderboard unavailable · Local play available')}
  finally{login.disabled=false}
 };
 byId('dismiss').onclick=()=>dialog.close();
 dialog.onclose=()=>form.reset();
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  busy=true;
  const name=byId('username').value.toLowerCase();
  const signup=e.submitter?.value==='register';
  const error=byId('accountError');
  const buttons=dialog.querySelectorAll('button');
  buttons.forEach(b=>b.disabled=true);
  error.textContent='';
  try{
   const result=await request(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password',
    {email:name+'@players.vectorhunt.invalid',password:byId('password').value});
   if(!result.access_token){error.textContent='No session returned. Check the email confirmation settings.';return}
   session=result;
   byId('accountName').textContent=name;
   login.hidden=true;
   msg('Signed in · Ready to play');
   dialog.close();
  }catch(err){
   error.textContent=err.status===429?'Too many attempts. Please wait before retrying.':
    signup?'Registration failed. Check your connection or try another username.':'Sign-in failed. Check your connection, username and password.';
  }finally{busy=false;buttons.forEach(b=>b.disabled=false)}
 };
 async function invoke(body){
  if(session.expires_at*1000<Date.now()+60000)
   session=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token});
  return request('/functions/v1/hyper-worker',body,session.access_token);
 }
 function begin(){
  login.hidden=true;
  if(!session){msg('Local play · Reload to sign in');return null}
  msg('Starting game…');
  return invoke({action:'start'}).then(data=>{
   ticket=data.ticket;msg('Score tracking on');return data.seed;
  }).catch(err=>{
   msg(err.status===429?'Wait 3 seconds before starting again.':'Could not connect. Press Start to retry.');
   return null;
  });
 }
 function step(game){
  if(!ticket||failed)return;
  moves.push(game.keys+16*cycles);cycles=0;
  if(!game.hit&&moves.length<3600)return;
  const batch=moves;moves=[];
  const result=game.hit?{score:game.score,level:game.level,kills:game.levelKills,tips:game.tipKills,frames:Math.round(game.elapsed/STEP)}:null;
  if(result)msg('Verifying score…');
  queue=queue.then(async()=>{
   if(failed)return;
   const delay=250-(Date.now()-lastVerified);
   if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));
   const data=await invoke({action:'verify',ticket,moves:batch,result});
   ticket=data.ticket;lastVerified=Date.now();
   if(result){
    msg('Score verified · '+result.score);
    if(byId('leaderboard').open)loadBoard();
   }
  }).catch(err=>{
   failed=true;
   msg(err.status===409?'Session replaced or expired · Local play only':
    err.status===422?'Replay rejected · Local play only':'Connection lost · Score not saved. Local play only');
  });
 }
 return {loadBoard,begin,step,cycled(){cycles=(cycles+1)%12}};
})();
