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
  if(!response.ok){
   let details;
   try{details=await response.json()}catch{ /* Some network errors have no JSON body. */ }
   const code=details?.error_code||details?.code;
   const message=details?.msg||details?.message||details?.error_description||'';
   const taken=path==='/auth/v1/signup'&&response.status>=400&&response.status<500&&
    (code==='user_already_exists'||code==='email_exists'||/^(user|email)( is)? already (registered|exists)\.?$/i.test(message));
   throw Object.assign(new Error('Request failed'),{status:response.status,taken});
  }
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
   const mini=byId('miniRanks');
   mini.replaceChildren();
   byId('miniMsg').hidden=rows.length>0;
   byId('miniMsg').textContent=rows.length?'':'No games played yet.';
   for(const [index,row] of rows.slice(0,100).entries()){
    const tr=document.createElement('tr');
    for(const value of [index+1,row.username,row.games_played,row.highest_level,row.highest_score]){
     const td=document.createElement('td');
     td.textContent=String(value);
     tr.append(td);
    }
    ranking.append(tr);
    if(index<10){
     const line=document.createElement('div');
     line.className='rankLine';
     for(const v of [index+1,row.username,row.highest_level,Number(row.highest_score).toLocaleString('en-US')]){
      const cell=document.createElement('span');
      cell.textContent=String(v);cell.title=String(v);line.append(cell);
     }
     mini.append(line);
    }
   }
   message.hidden=rows.length>0;
   message.textContent=rows.length?'':'No games played yet.';
  }catch{
   if(id!==loadId)return;
   if(!byId('miniRanks').childElementCount)byId('miniMsg').textContent='Scores unavailable. Open the full list to retry.';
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
 const dialog=byId('account'),form=byId('authForm');
 let lastVerified=0,session=null,ticket=null,queue=Promise.resolve(),moves=[],cycles=0,failed=false,busy=false,signup=false;
 function identity(name){
  byId('accountName').textContent=name||'Guest';
  byId('arenaActions').hidden=byId('boardActions').hidden=!!name;
  byId('boardHint').textContent=name?'Signed in as '+name:'Sign in to compete on the global leaderboard.';
 }
 function showAccount(register){
  if(busy||session)return;
  pause();
  if(!dialog.open)dialog.showModal();
  setMode(register);
 }
 for(const place of ['arena','board']){
  byId(place+'Login').onclick=()=>showAccount(false);
  byId(place+'Register').onclick=()=>showAccount(true);
 }
 byId('closeAccount').onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 dialog.onclose=()=>form.reset();
 byId('authSwitch').onclick=()=>setMode(!signup);
 function setMode(register){
  username.ariaInvalid='false';
  signup=register;
  byId('accountTitle').textContent=signup?'Create your account':'Sign in';
  byId('rankHint').textContent=g.started&&!g.expired?'This guest run stays local. Your next run will be ranked.':'Save your best score on the global leaderboard.';
  byId('authSubmit').textContent=signup?'Register':'Sign in';
  byId('authSwitch').textContent=signup?'Already registered? Sign in':'Create an account';
  byId('password').autocomplete=signup?'new-password':'current-password';
  byId('password').value='';
  byId('createHint').hidden=!signup;
  byId('accountError').textContent='';
  byId('username').focus();
 };
 const username=byId('username');
 username.oninput=()=>{
  if(username.ariaInvalid==='true'){
   username.ariaInvalid='false';
   byId('accountError').textContent='';
  }
 };
 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  busy=true;
  username.ariaInvalid='false';
  const name=username.value.toLowerCase();

  const error=byId('accountError');
  const buttons=dialog.querySelectorAll('button');
  buttons.forEach(b=>b.disabled=true);
  error.textContent='';
  try{
   const result=await request(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password',
    {email:name+'@players.vectorhunt.invalid',password:byId('password').value});
   if(!result.access_token||!result.user?.id){error.textContent='No session returned. Check the email confirmation settings.';return}
   session=result;
   identity(name);
   msg(g.started&&!g.expired?'Guest run · Ranking starts next run':'Ready for ranked play');
   dialog.close();
   byId(byId('leaderboard').open?'closeBoard':'start').focus({preventScroll:true});
  }catch(err){
   if(signup&&err.taken&&err.status!==429){
    if(username.value.toLowerCase()!==name)return;
    error.textContent='Username already taken. Choose another username or sign in.';
    username.ariaInvalid='true';
    username.focus();
    username.select();
    return;
   }
   error.textContent=err.status===429?'Too many attempts. Please wait before retrying.':
    signup?'Registration failed. Check your connection or try another username.':'Sign-in failed. Check your connection, username and password.';
  }finally{busy=false;buttons.forEach(b=>b.disabled=false)}
 };
 async function invoke(body){
  if(session.expires_at*1000<Date.now()+60000)
   session=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token});
  return request('/functions/v1/hyper-worker',body,session.access_token);
 }
 async function begin(){
  if(!session){
   ticket=null;moves=[];cycles=0;failed=false;
   msg('Guest run · Scores stay local');
   return crypto.getRandomValues(new Uint32Array(1))[0]||42;
  }
  msg('Starting game…');
  await queue;
  try{
   const data=await invoke({action:'start'});
   if(!data.ticket||!Number.isInteger(data.seed))throw Error('Invalid game session');
   ticket=data.ticket;failed=false;moves=[];cycles=0;lastVerified=0;
   msg('Score tracking on');return data.seed;
  }catch(err){
   if(err.status===401||err.status===403){
    session=null;ticket=null;identity(null);
    msg('Session expired. Sign in or start again as a guest.');
    return null;
   }
   msg(err.status===429?'Wait 3 seconds before starting again.':'Could not start. Check your connection and retry.');
   return null;
  }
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
    loadBoard();
   }
  }).catch(err=>{
   failed=true;
   msg(err.status===409?'Session replaced or expired · Local play only':
    err.status===422?'Replay rejected · Local play only':'Connection lost · Score not saved. Local play only');
  });
 }
 return {loadBoard,begin,step,cycled(){if(ticket)cycles=(cycles+1)%12}};
})();
