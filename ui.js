// Vector Hunt 5.0 • Browser presentation. The simulation runs independently at 120 Hz.
const $=id=>document.getElementById(id);
const icons={
help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.1"/>',
full:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
fit:'<path d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5"/>',
ship:'<path d="M3 20 10 3l11 15-10-3z" fill="currentColor" transform="rotate(32 12 12)"/>',
ball:'<circle cx="12" cy="12" r="9" fill="#ef4754" stroke="none"/><path d="M7 11q1-4 4-4" stroke="white"/>',
network:'<path d="m5 5 14 7-14 7V5l7 7-7 7m7-7 7 0"/>'+[[5,5],[5,19],[19,12],[12,12]].map(([x,y])=>'<circle fill="white" cx="'+x+'" cy="'+y+'" r="2.6"/>').join(''),
target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
trend:'<path d="M3 19h18M4 15l6-6 4 4 7-8m-6 0h6v6"/>',
bolt:'<path d="M14 2 5 14h6l-1 8 9-13h-6z"/>',
play:'<path d="M6 4v16l13-8z" fill="white" stroke="white"/>',
};
const svg=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[k]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=svg(i.dataset.icon));
const colors=['#245ff0','#e8711a','#8845d8','#07865e','#04879d','#d23682','#ae7109','#7445c0','#e99a08','#405880'];
const names=['Pulse','Tri-fire','Ring','Fan','Shield','Phase','Boost','Clone','Fire boost','Dash'];
const desc=['Single shot from the nose','Shots from all three tips','12 shots in a circle','Five shots in a narrow fan','Absorbs shots for up to 7 seconds. The tip bypasses it.','Projectile immunity for 3 seconds','Triple speed for 2 seconds','Adds one ball, up to five','Increases fire rate for this level','A fast burst of movement'];
// One 24-unit drawing for each sidebar badge and its arena pickup.
const symbols=[
 {d:'M1 12 Q10 5 15 5 A7 7 0 1 1 15 19 Q10 19 1 12Z',solid:true}, // Pulse
 {d:'M12 12H22 M12 12L7 3.34 M12 12L7 20.66',width:3.2}, // Tri-fire
 {d:'M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 1 1 19 0Z M16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0Z'}, // Ring
 {d:'M2 12L18 2Q26 12 18 22Z',solid:true}, // Fan
 {d:'M3 4Q8 7 12 2Q16 7 21 4Q21 17 12 22Q3 17 3 4Z'}, // Shield
 {d:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0Z',dash:[3.15,3.919]}, // Phase
 {d:'M14 1L4 14H11L9 23L20 9H13Z',solid:true}, // Boost
 {d:'M15 12a6.5 6.5 0 1 1-13 0a6.5 6.5 0 1 1 13 0Z M22 12a6.5 6.5 0 1 1-13 0a6.5 6.5 0 1 1 13 0Z'}, // Clone
 {d:'M5 5L12 12L5 19M13 5L20 12L13 19',width:3}, // Fire boost
 {d:'M21.5 8.5a6 6 0 1 1-12 0a6 6 0 1 1 12 0Z M6 9L2 13M9 14L2 21M14 17L10 21'} // Dash
].map(icon=>({width:2.4,dash:[],...icon,path:new Path2D(icon.d)}));
function badge(i){
 const {d,solid,width,dash}=symbols[i];
 return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="${solid?'white':'none'}" stroke="${solid?'none':'white'}" stroke-width="${width}" stroke-dasharray="${dash.join(' ')||'none'}"/></svg>`;
}
function drawPickup(c,i,x,y){
 const {path,solid,width,dash}=symbols[i];
 c.save();
 c.translate(x,y);c.scale(.75,.75);c.translate(-12,-12);
 c.fillStyle=c.strokeStyle='white';
 c.lineCap=c.lineJoin='round';c.lineWidth=width;c.setLineDash(dash);
 if(solid)c.fill(path);else c.stroke(path);
 c.restore();
}
for(const i of [0,1,2,3,8,9,4,5,6,7]){
 const slot=document.createElement('div'); slot.className='skill';slot.id='slot'+i;slot.title=desc[i];slot.style.setProperty('--color',colors[i]);
 slot.innerHTML='<em>'+badge(i)+'</em>'+names[i]+'<small id="s'+i+'"></small><i id="bar'+i+'"></i>';
 $(i<4||i===8?'weapons':'powers').append(slot);
}
$('bots').innerHTML=arr(5,(_,i)=>'<div class="bot" id="b'+i+'"><b>'+(i+1)+'</b><label></label><span></span><i></i></div>').join('');
const g=newGame(crypto.getRandomValues(new Uint32Array(1))[0]);
initialize();reset_game(g);
const records=[],pad=v=>String(v).padStart(2,'0');
const put=(id,v)=>{let e=$(id);if(e.textContent!==String(v))e.textContent=v};
const fmt=v=>v.toFixed(1)+'s';
function weaponTimers(){
 const strip=$('timers');
 for(let i=1;i<=3;i++){
  let tile=$('timer'+i);
  const seconds=Math.ceil(g.store[i]);
  if(!seconds){tile?.remove();continue}
  if(!tile){
   tile=document.createElement('span');
   tile.id='timer'+i;
   tile.style.backgroundColor=colors[i];
   if(i===1)tile.style.color='#171f32';
   tile.title=names[i];
   strip.append(tile);
  }
  if(tile.textContent!==String(seconds)){
   tile.textContent=seconds;
   tile.setAttribute('aria-label',names[i]+', '+seconds+' seconds left');
  }
 }
}
function hud(){
 weaponTimers();
 put('status',g.expired?'Time’s up':g.paused?'Paused':!g.started?'Ready':g.hit?'Cleared':'Playing');
 $('status').style.setProperty('--dot',g.paused?'#eaa623':'#0eb182');
 put('level',pad(g.level-(g.hit?1:0)));put('balls',g.count+' / 5');put('clones',g.clones);put('hits',g.wins);put('points',g.score);
 const remaining=Math.max(0,Math.ceil((levelSeconds(g.level-(g.hit?1:0))*120-g.ticks)/120));
 put('time','00:'+pad(remaining));
 $('time').classList.toggle('urgent',remaining<=5&&!g.hit);
 put('updates',net.updates.toLocaleString());put('value',net.updates?clamp(net.a[3][0],-1,1).toFixed(3):'—');
 put('rate',rate(g).toFixed(2)+'×');put('s8','×'+g.boosts);
 put('dash','AI dash   ·   '+Math.round(dash_speed(g))+' px/s   ·   '+Math.round(dash_speed(g)*duration(g))+' px   ·   '+recharge(g).toFixed(2)+'s cooldown');
 for(let i=0;i<4;i++){
  let on=g.weapon===i;
  $('slot'+i).classList.toggle('on',on);
  put('s'+i,i&&g.store[i]?fmt(g.store[i]):on?'Active':'—');
  $('bar'+i).style.width=(!g.started||(!g.store[i]&&i)?0:94*clamp(1-g.delay[i]/cooldown(i),0,1))+'%';
 }
 const alive=g.bots.filter(b=>b.alive);
 for(let i=4;i<8;i++){
  const active=alive.filter(b=>b.power===i);
  put('s'+i,i===7?g.clones+' used':active.length?fmt(Math.max(...active.map(b=>b.buff))):'—');
  $('slot'+i).classList.toggle('on',!!active.length);
 }
 put('s9',alive.some(b=>b.dash)?'Dashing':!alive.length?'—':!g.started?'Default':alive.some(b=>!b.dashWait&&b.power!==6)?'Ready':'Cooling');
 for(let i=0;i<5;i++){
  const b=g.bots[i],el=$('b'+i);el.hidden=!b.alive;if(!b.alive)continue;
  let t=b.power?names[b.power]+' '+fmt(b.buff):'No power';
  let d=!g.started?'Dash':b.dash?'Dashing':b.power===6?'Boosting':b.dashWait?'Dash '+fmt(b.dashWait):'Dash ready';
  if(el.children[1].textContent!==t)el.children[1].textContent=t;
  if(el.children[2].textContent!==d)el.children[2].textContent=d;
  el.lastChild.style.width=(g.started?100*(1-b.dashWait/recharge(g)):0)+'%';
 }
 $('intro').hidden=!!g.started&&!g.paused&&!g.expired;
 $('intro').classList.toggle('finished',g.expired);
 $('endRun').hidden=!g.expired;
 if(g.expired)put('summary','Level '+g.level+'  ·  Score '+g.score);
 $('clear').hidden=!g.hit||!!g.paused;
 put('or',g.expired?'New run starts at level 1':g.paused?'or press P to resume':'or use WASD or arrow keys');
 put('action',g.expired?'Play again':g.paused?'Resume':'Start game');
}
const field=$('field').getContext('2d');
function disc(c,x,y,r,col){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill()}
function segment(c,x,y,X,Y,col,w){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function paint(){
 const c=field;c.setTransform(2,0,0,2,-2*LEFT,-2*TOP);c.clearRect(LEFT,TOP,780,474);
 c.textAlign='center';c.textBaseline='middle';c.font='bold 15px Arial';
 for(let i=1;i<9;i++){
  const {life,p:{x,y}}=g.items[i];if(life<=0||(!g.started&&Math.abs(x-810)<125&&Math.abs(y-311)<85))continue;
  if(i===8){
   for(let a of [x-11,x]){c.beginPath();c.moveTo(a,y-9);c.lineTo(a+9,y);c.lineTo(a,y+9);c.lineWidth=5;c.strokeStyle='#f9a811';c.stroke()}continue;
  }
  c.beginPath();c.roundRect(x-10,y-10,20,20,4);c.fillStyle=colors[i];c.fill();drawPickup(c,i,x,y);
 }
 for(let i=0;i<g.n;i++){let p=g.shots[i].p;disc(c,p.x,p.y,4,'#141f39')}
 const p=vertex(g,0),q=vertex(g,1),r=vertex(g,2);
 if(!g.started){disc(c,560,310,35,'#2466fc10');disc(c,560,310,26,'#2466fc10')}
 c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.lineTo(r.x,r.y);c.closePath();c.fillStyle=colors[g.weapon];c.fill();
 g.bots.forEach((b,i)=>{
  if(!b.alive)return;const {x,y}=b.ball;
  if(!g.started){disc(c,x,y,31,'#ff3d4b10');disc(c,x,y,23,'#ff3d4b13')}
  c.globalAlpha=b.power===5?.7:1;disc(c,x,y,R,'#ef404e');c.globalAlpha=1;
  c.fillStyle='white';c.font='bold 17px Arial';c.fillText(i+1,x,y+1);
  if(b.hp){let u=clamp(x-20,LEFT,WIDTH-40),v=y+(y<TOP+28?21:-25);c.fillStyle='#dce3ea';c.fillRect(u,v,40,4);c.fillStyle=colors[4];c.fillRect(u,v,40*b.hp/b.maxhp,4)}
 });
}
function surface(id){
 const el=$(id),{width:w,height:h}=el.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,3),c=el.getContext('2d');
 if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
 c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);return {w,h,c};
}
const tip=$('tip');
function showTip(e,t){
 tip.hidden=!t;if(!t)return;
 tip.textContent=t;tip.style.left=Math.max(0,Math.min(innerWidth-tip.offsetWidth-8,e.clientX+14))+'px';
 tip.style.top=Math.max(0,Math.min(innerHeight-tip.offsetHeight-6,e.clientY+14))+'px';
}
const inputNames=['Tip distance','Shot clearance','Wall safety','Pickup value','Power active','Dash action','Velocity X','Velocity Y','Aim X','Aim Y','Shot density','Dash cooldown','Shield HP','Power time','Phase','Boost',...arr(8,(_,i)=>'Ally '+(1+(i>>1))+' '+(i%2?'Y':'X'))];
let zoom=1,panX=0,panY=0,drag=null,pointer=null;
const graph=$('brain');
function network(){
 const {w,h,c}=surface('brain'),dx=(w-52)/3,dy=(h-50)/23;
 const pos=(l,j)=>({x:26+dx*l,y:(h-17)/2+(j-(units[l]-1)/2)*[dy,(h-95)/7,(h-155)/4,0][l],r:l===0?Math.min(7,dy*.415):l===3?11:9});
 const nodes=units.map((n,l)=>arr(n,(_,i)=>pos(l,i)));
 c.save();c.translate(w/2+panX,h/2+panY);c.scale(zoom,zoom);c.translate(-w/2,-h/2);
 let hover=null,edge=null,distance=4/zoom,peak=0;
 const at=pointer?vec((pointer.offsetX-w/2-panX)/zoom+w/2,(pointer.offsetY-h/2-panY)/zoom+h/2):null;
 nodes.forEach((col,l)=>col.forEach((a,i)=>{if(at&&sq(sub(at,a))<(a.r+2)**2)hover={l,i}}));
 for(let l=0;l<3;l++)for(let j=0;j<units[l+1];j++)for(let i=0;i<units[l];i++)peak=Math.max(peak,Math.abs(net.delta[l][j][i]));
 let front=[];
 for(let l=0;l<3;l++)nodes[l].forEach((a,i)=>nodes[l+1].forEach((b,j)=>{
  const v=net.w[l][j][i],d=net.delta[l][j][i],lit=net.flash>0&&Math.abs(d)>peak*.48;
  const focus=hover&&((hover.l===l&&hover.i===i)||(hover.l===l+1&&hover.i===j));
  if(at&&!hover){let dist=Math.sqrt(closest(sub(a,at),sub(b,a)));if(dist<distance){distance=dist;edge={a,b,v,d,l,i,j}}}
  if(lit||focus)front.push([a.x,a.y,b.x,b.y,lit?'#efa100':'#2466ed',1.25]);
  else segment(c,a.x,a.y,b.x,b.y,hover?'#dce4eb55':v>0?'#142940b8':'#697f9b96',.38+Math.min(1.4,Math.abs(v)*1.7));
 }));
 front.forEach(a=>segment(c,...a));
 if(edge)segment(c,edge.a.x,edge.a.y,edge.b.x,edge.b.y,'#215cf4',2);
 nodes.forEach((col,l)=>{col.forEach(({x,y,r},i)=>{
  disc(c,x,y,r,hover&&hover.l===l&&hover.i===i?'#145fee':'#172d44');
  disc(c,x,y,r-1.35,'#bcd4ea');
  let v=net.a[l][i];if(Math.abs(v)>.03)disc(c,x,y,(r-1.5)*Math.min(1,Math.abs(v)),v>0?'#3786ef':'#627493');
 });c.textAlign='center';c.font='bold 11px Arial';c.fillStyle='#667b94';c.fillText(['24','8','5','1'][l],col[0].x,h-5)});
 c.restore();
 if(pointer&&!drag)showTip(pointer,hover?(hover.l===0?inputNames[hover.i]:hover.l===3?'Survival value':'Hidden '+hover.l+' · Node '+(hover.i+1))+'\nActivation  '+net.a[hover.l][hover.i].toFixed(4):edge?'Layer '+(edge.l+1)+' · '+(edge.i+1)+' → '+(edge.j+1)+'\nWeight  '+edge.v.toFixed(5)+'\nChange  '+edge.d.toFixed(6):'');
}
function scaleView(f,x=graph.clientWidth/2,y=graph.clientHeight/2){
 let next=clamp(zoom*f,.5,6),k=next/zoom;
 panX=panX*k+(x-graph.clientWidth/2)*(1-k);panY=panY*k+(y-graph.clientHeight/2)*(1-k);
 zoom=next;put('zoom',Math.round(100*zoom)+'%');network();
}
graph.onwheel=e=>{e.preventDefault();scaleView(Math.exp(-.0015*e.deltaY),e.offsetX,e.offsetY)};
graph.onpointerdown=e=>{graph.setPointerCapture(e.pointerId);drag=[e.clientX-panX,e.clientY-panY];tip.hidden=true};
graph.onpointermove=e=>{pointer=e;if(drag){panX=e.clientX-drag[0];panY=e.clientY-drag[1]}network()};
graph.onpointerup=graph.onpointercancel=()=>{drag=null};
graph.onpointerleave=()=>{pointer=null;tip.hidden=true;network()};
$('plus').onclick=()=>scaleView(1.25);$('minus').onclick=()=>scaleView(.8);
$('fit').onclick=()=>{panX=panY=0;zoom=1;scaleView(1)};
function chart(){
 const {w,h,c}=surface('chart'),n=records.length,first=Math.max(n-16,0),xs=records.slice(first),max=Math.max(5,Math.ceil(Math.max(0,...xs)/5)*5);
 $('empty').hidden=!!n;
 const x=i=>35+(w-60)*i/Math.max(5,xs.length-1),y=t=>h-24-(h-36)*t/max;
 c.font='11px Arial';c.textAlign='right';c.fillStyle='#647590';
 for(let j=0;j<=2;j++){let t=max*j/2;c.fillText(t+'s',30,y(t)+4);c.setLineDash([4,4]);segment(c,37,y(t),w-3,y(t),'#dce4ef',1)}
 c.setLineDash([]);c.textAlign='center';
 for(let i=0;i<Math.max(6,xs.length);i++)if(w>500||i%2===0)c.fillText('L'+(first+i+1),x(i),h-4);
 if(!n)return;
 const delta=records[n-1]-records[n-2];
 put('trend','Survival  '+fmt(records[n-1])+(n>1?'  ('+(delta>=0?'+':'')+fmt(delta)+')':''));
 put('historyText','Best AI survival  '+fmt(records.reduce((a,b)=>Math.max(a,b),0))+'   ·   '+n+' levels cleared');
 c.beginPath();xs.forEach((t,i)=>c.lineTo(x(i),y(t)));c.lineWidth=2.5;c.strokeStyle='#2462ee';c.stroke();
 c.lineTo(x(xs.length-1),y(0));c.lineTo(x(0),y(0));c.closePath();let gradient=c.createLinearGradient(0,0,0,h);gradient.addColorStop(0,'#2264ff38');gradient.addColorStop(1,'#2264ff02');c.fillStyle=gradient;c.fill();
 xs.forEach((t,i)=>{disc(c,x(i),y(t),5,'white');disc(c,x(i),y(t),3.5,'#2462ee')});
 $('chart').onpointermove=e=>{let i=Math.round((e.offsetX-35)/(x(1)-35));showTip(e,xs[i]?'Level '+(first+i+1)+'\nSurvival  '+fmt(xs[i]):'')};
 $('chart').onpointerleave=()=>tip.hidden=true;
}
let opening=false;
async function start(){
 if(opening||!leaderboard.requireLogin())return;
 if(!g.started||g.expired){
  opening=true;$('start').disabled=true;
  const value=await leaderboard.begin();
  opening=false;$('start').disabled=false;
  if(value===null){held.clear();g.keys=0;return}
  const keys=g.keys;
  initialize();Object.assign(g,newGame(value));reset_game(g);g.keys=keys;
  previousScore=0;records.length=0;acc=0;last=performance.now();
  put('trend','Survival time by level');
  put('historyText','Learning continues across levels in this session.');
  chart();network();paint();
 }
 g.started=1;g.paused=+(document.hidden||!!document.querySelector('dialog[open]'));
 if(!g.paused)document.activeElement.blur();
 hud()}
function pause(){held.clear();g.keys=0;g.paused=g.expired?0:g.started;hud()}
$('start').onclick=start;
$('help').onclick=()=>{pause();$('guide').showModal()};
$('closeHelp').onclick=()=>$('guide').close();
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('full').title='Use F11 for full screen'}};
if(!document.fullscreenEnabled)$('full').hidden=true;
const movement={ArrowLeft:1,ArrowRight:2,ArrowUp:4,ArrowDown:8,KeyA:1,KeyD:2,KeyW:4,KeyS:8};
const held=new Set();
function syncKeys(){
 g.keys=0;
 for(const code of held)g.keys|=movement[code];
}
window.addEventListener('keydown',e=>{
 if(g.expired||document.querySelector('dialog[open]')||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.code==='KeyP'&&g.started){
  e.preventDefault();
  if(!e.repeat)g.paused?start():pause();
 }else if(movement[e.code]){
  e.preventDefault();
  if(e.repeat||g.paused)return;
  if(!g.started)start();
  held.add(e.code);syncKeys();
 }else if(e.code==='Space'&&g.started&&!g.paused){e.preventDefault();if(!g.respawn&&!e.repeat){cycle(g);leaderboard.cycled()}}
});
window.addEventListener('keyup',e=>{if(held.delete(e.code))syncKeys()});
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
let previousScore=0,last=performance.now(),acc=0,uiTime=0;
function frame(t){
 acc+=clamp((t-last)/1000,0,.1);last=t;
 if(g.started&&!g.paused&&!g.expired){
  while(acc>=STEP){
   let level=g.level,playing=!g.respawn;update(g,STEP);acc-=STEP;
   if(g.expired){
    held.clear();g.keys=0;acc=0;hud();network();break;
   }
   if(playing)leaderboard.step(g);
   if(level!==g.level){put('clear','Level cleared!  +'+(g.score-previousScore));previousScore=g.score;records.push(g.elapsed);chart();hud()}
  }
  paint();
  if(t-uiTime>=48){hud();network();uiTime=t}
 }else acc=0;
 requestAnimationFrame(frame);
}
new ResizeObserver(()=>{network();chart()}).observe($('graph'));
new ResizeObserver(chart).observe($('plot'));
hud();paint();chart();network();leaderboard.requireLogin();requestAnimationFrame(frame);
