// Vector Hunt 5.0 • Browser presentation. The simulation runs independently at 120 Hz.
const $=id=>document.getElementById(id);
const icons={
help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.1"/>',
full:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
fit:'<path d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5"/>',
network:'<path d="m5 5 14 7-14 7V5l7 7-7 7m7-7 7 0"/>'+[[5,5],[5,19],[19,12],[12,12]].map(([x,y])=>'<circle fill="white" cx="'+x+'" cy="'+y+'" r="2.6"/>').join(''),
target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
bolt:'<path d="M14 2 5 14h6l-1 8 9-13h-6z"/>',
play:'<path d="M6 4v16l13-8z" fill="white" stroke="white"/>',
};
const svg=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[k]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=svg(i.dataset.icon));
const colors=['#215dec','#007caf','#7844dc','#00876f','#be2039','#c52074','#df530e','#9d164d','#3546b7','#ae341d'];
const ballAbility=i=>i===9||(i>=4&&i<=7);
const names=['Pulse','Tri-fire','Ring','Fan','Shield','Phase','Nitro','Clone','Upgrade','Dash'];

// One 24-unit drawing for each sidebar badge and its arena pickup.
const symbols=[
 {d:'M1 12 Q10 5 15 5 A7 7 0 1 1 15 19 Q10 19 1 12Z',solid:true}, // Pulse
 {d:'M12 12H22 M12 12L6 3 M12 12L6 21',width:3.2}, // Tri-fire
 {d:'M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 1 1 19 0Z M16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0Z'}, // Ring
 {d:'M2 12L18 2M2 12H22M2 12L18 22M18 2Q25 12 18 22',width:2.65}, // Fan
 {d:'M3 4Q8 7 12 2Q16 7 21 4Q21 17 12 22Q3 17 3 4Z M12 6V18'}, // Shield
 {d:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0Z',width:2.9,dash:[4.0,5.425]}, // Phase
 {d:'M5 5L12 12L5 19M13 5L20 12L13 19',width:3}, // Nitro
 {d:'M15 12a6.5 6.5 0 1 1-13 0a6.5 6.5 0 1 1 13 0Z M22 12a6.5 6.5 0 1 1-13 0a6.5 6.5 0 1 1 13 0Z'}, // Clone
 {d:'M14 1L4 14H11L9 23L20 9H13Z',solid:true}, // Upgrade
 {d:'M21.5 8.5a6 6 0 1 1-12 0a6 6 0 1 1 12 0Z M6 9L2 13M9 14L2 21M14 17L10 21'} // Dash
].map(icon=>({width:2.65,dash:[],...icon,path:new Path2D(icon.d)}));
function badge(i){
 const {d,solid,width,dash}=symbols[i];
 return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="${solid?'white':'none'}" stroke="${solid?'none':'white'}" stroke-width="${width}" stroke-dasharray="${dash.join(' ')||'none'}"/></svg>`;
}
function drawToken(c,i,x,y){
 c.save();
 c.beginPath();
 if(ballAbility(i))c.arc(x,y,12,0,Math.PI*2);
 else c.roundRect(x-11,y-11,22,22,4);
 c.fillStyle=colors[i];c.fill();
 c.strokeStyle=ballAbility(i)?'#62152c':'#102f6d';c.lineWidth=1.35;c.stroke();
 c.restore();
 drawPickup(c,i,x,y);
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
const g=newGame(crypto.getRandomValues(new Uint32Array(1))[0]);
initialize();reset_game(g);
const pad=v=>String(v).padStart(2,'0');
const put=(id,v)=>{let e=$(id);if(e.textContent!==String(v))e.textContent=v};
const fmt=v=>v.toFixed(1)+'s';
function hud(){
 // The HUD stays visible on small screens even when the network is closed.
 networkSkin(displayLevel());
 weaponTimers();
 put('status',g.expired?'Time’s up':g.paused?'Paused':!g.started?'Ready':g.hit?'Cleared':'Playing');
 $('status').style.setProperty('--dot',g.paused?'#ffca6c':'var(--hot)');
 put('level',pad(g.level-(g.hit?1:0)));put('balls',g.count+' / 5');put('clones',g.clones);put('hits',g.levelKills);put('points',g.score);
 const remaining=Math.max(0,Math.ceil((levelTicks(g.level)-g.ticks)/120));
 put('time',g.hit||remaining>15?'-':'00:'+pad(remaining));
 $('time').classList.toggle('urgent',remaining<=5&&!g.hit);
 put('updates',net.updates.toLocaleString());put('value',net.updates?clamp(net.a[3][0],-1,1).toFixed(3):'—');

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
// Visual state stays outside the simulation and replay data.
const glowStarts=new WeakMap(),headings=new WeakMap();
function pickupGlow(c,item,color,now){
 if(!glowStarts.has(item))glowStarts.set(item,now);
 const phase=(now-glowStarts.get(item))%650;
 // Quick attack, then a gradual return to a visible base glow.
 const wave=phase<125?Math.sin(phase*Math.PI/250):.5+.5*Math.cos((phase-125)*Math.PI/525);
 const radius=16+7*wave;
 const {x,y}=item.p;
 const glow=c.createRadialGradient(x,y,8,x,y,radius);
 glow.addColorStop(0,color);
 glow.addColorStop(.45,color+'85');
 glow.addColorStop(1,color+'00');
 c.save();
 c.globalAlpha=.35+.48*wave;
 disc(c,x,y,radius,glow);
 c.restore();
}
// Each spawn has its own history buffer, even when a clone reuses a slot.
function trackHeadings(){
 for(const b of g.bots){
  if(!b.alive)continue;
  const dx=b.ball.x-b.old.x,dy=b.ball.y-b.old.y;
  if(dx*dx+dy*dy<1e-12)continue;
  const target=Math.atan2(dy,dx);
  const angle=headings.get(b.history)??target;
  const arc=Math.atan2(Math.sin(target-angle),Math.cos(target-angle));
  // Cover 95% of the shortest arc in 50 ms.
  headings.set(b.history,angle+arc*(1-Math.exp(-60*STEP)));
 }
}
function directionMarker(c,b){
 const angle=headings.get(b.history);
 if(angle===undefined)return;
 c.save();
 c.translate(b.ball.x,b.ball.y);c.rotate(angle);
 c.beginPath();c.moveTo(R+10,-5);c.lineTo(R+17,0);c.lineTo(R+10,5);c.closePath();
 c.globalAlpha*=.6;c.fillStyle=b.power===5?'#080808':'#ef404e';c.fill();c.restore();
}
function paint(now=performance.now()){
 const c=field;c.setTransform(2,0,0,2,-2*LEFT,-2*TOP);c.clearRect(LEFT,TOP,780,474);
 c.textAlign='center';c.textBaseline='middle';c.font='bold 15px Arial';
 for(let i=1;i<9;i++){
  const {life,p:{x,y}}=g.items[i];if(life<=0||(!g.started&&Math.abs(x-810)<125&&Math.abs(y-311)<85))continue;
  pickupGlow(c,g.items[i],colors[i],now);
  drawToken(c,i,x,y);
 }
 for(let i=0;i<g.n;i++){let p=g.shots[i].p;disc(c,p.x,p.y,4,'#141f39')}
 const p=vertex(g,0),q=vertex(g,1),r=vertex(g,2);
 if(!g.started){disc(c,560,310,35,'#2466fc10');disc(c,560,310,26,'#2466fc10')}
 c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.lineTo(r.x,r.y);c.closePath();c.fillStyle=colors[g.weapon];c.fill();
 // Paint the original last so its double outline stays visible in a crowd.
 for(let i=g.bots.length-1;i>=0;i--){
  const b=g.bots[i];if(!b.alive)continue;
  const {x,y}=b.ball,phase=b.power===5;
  c.save();
  if(i)c.globalAlpha=.2+.6*(1-(1-sat(b.life/b.total))**2);
  if(!g.started){disc(c,x,y,31,'#ff3d4b10');disc(c,x,y,23,'#ff3d4b13')}
  directionMarker(c,b);
  disc(c,x,y,R,phase?'#fff':'#ef404e');
  c.strokeStyle=phase?'#060606':'#930e25';c.lineWidth=phase?2:1.6;
  for(const radius of i?[R]:[R,R+3.5]){
   c.beginPath();c.arc(x,y,radius,0,2*Math.PI);
   if(phase)c.setLineDash([radius*Math.PI*.12,radius*Math.PI*.08]);
   c.stroke();
  }
  c.fillStyle=phase?'black':'white';c.font='bold 17px Arial';c.fillText(i+1,x,y+1);
  if(b.hp){let u=clamp(x-20,LEFT,WIDTH-40),v=y+(y<TOP+28?21:-25);c.fillStyle='#dce3ea';c.fillRect(u,v,40,4);c.fillStyle=colors[4];c.fillRect(u,v,40*b.hp/b.maxhp,4)}
  c.restore();
 }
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
const inputNames=['Tip distance', 'Shot clearance', 'Wall safety', 'Shot density', 'Velocity X', 'Velocity Y', 'Direction X', 'Direction Y', 'Dash action', 'Dash cooldown', 'Player X', 'Player Y', 'Original', 'Lifetime remaining', 'Shield HP', 'Phase', 'Nitro', 'Power time', 'Original X', 'Original Y', 'Original velocity X', 'Original velocity Y', 'Tip danger to original', 'Shot danger to original', 'Original shield HP', 'Original Phase', 'Original Nitro', 'Original Dash ready', 'Time to impact', 'Intercept X', 'Intercept Y', 'Interception feasibility', 'Defensive alignment', 'Existing cover', 'Nearest ally', 'Clone count', 'Shortest clone lifetime', 'Player pickup X', 'Player pickup Y', 'Denial priority', 'AI pickup X', 'AI pickup Y', 'Pickup value', 'Arrival advantage', 'Ally competition', 'Level time remaining', 'Melee aggression', 'Projectile pressure'];
let zoom=1,panX=0,panY=0,drag=null,pointer=null;
const graph=$('brain');
// Level changes the artwork only. The graph continues to use real weights.
function displayLevel(){return clamp(g.level-(g.hit?1:0),1,100)}
let lastSkin;
function networkSkin(level){
 if(lastSkin?.level===level)return lastSkin;
 const t=clamp((level-1)/99,0,1);
 function ramp(a,b,d){
  const p=Math.min(1,t/.42),q=Math.max(0,(t-.42)/.58);
  return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*p+(d[i]-b[i])*q).toString(16).padStart(2,'0')).join('');
 }
 const hot=ramp([83,222,255],[209,106,255],[255,45,46]);
 const cool=ramp([140,153,238],[129,149,255],[255,152,95]);
 const accent=ramp([118,228,255],[229,161,255],[255,142,116]);
 const base=ramp([6,14,30],[14,8,30],[19,5,12]);
 const panel=ramp([14,27,47],[30,19,49],[41,15,25]);
 const root=document.body.style;
 for(const [key,value] of Object.entries({hot,cool,accent,base,panel})){
  root.setProperty('--'+key,value);
 }
 root.setProperty('--ember',clamp((level-66)/34,0,1));
 return lastSkin={level,t,hot,cool,accent};
}
function drawOrb(c,w,h,cap,{level,hot,cool}){
 const bg=c.createRadialGradient(w/2,cap*.52,0,w/2,cap*.52,h*.88);
 bg.addColorStop(0,hot+'44');bg.addColorStop(.55,hot+'11');bg.addColorStop(1,'#090b18');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 const horns=clamp((level-1)/31,0,1);
 const cape=clamp((level-32)/34,0,1);
 const fire=clamp((level-66)/34,0,1);
 const time=g.elapsed;
 c.save();c.beginPath();c.rect(0,0,w,h);c.clip();c.translate(w/2,cap*.53);
 const k=Math.min(w/205,cap/110);c.scale(k,k);
 function paintPath(fill,outline,width=1){
  c.closePath();c.fillStyle=fill;c.fill();
  if(outline){c.strokeStyle=outline;c.lineWidth=width;c.stroke()}
 }
 c.lineJoin='round';
 if(fire){
  const glow=c.createRadialGradient(0,0,11,0,0,89);
  glow.addColorStop(0,'#ff9827cc');glow.addColorStop(.56,'#ff381962');glow.addColorStop(1,'#ef0a1000');
  c.save();c.globalAlpha=fire;disc(c,0,0,89,glow);c.restore();
  // Layered, bending flames behind the silhouette, animated on the game clock.
  for(let j=-5;j<=5;j++){
   const phase=time*5+j*2.37;
   const x=j*(10+4*fire),y=10+Math.abs(j)*3;
   const height=(9+fire*(47+6*Math.cos(j*3.1)+5*Math.sin(phase)))*(1-.07*Math.abs(j));
   const bend=6*Math.sin(phase*.7)+j*1.6;
   const width=6+fire*10;
   for(const [scale,fill] of [[1,'#fe361b'],[.76,'#ff931d'],[.46,'#ffe785']]){
    c.save();c.translate(x,y);c.scale(scale,scale);
    c.beginPath();c.moveTo(0,6);
    c.bezierCurveTo(-width,0,-width,-height*.42,-width*.48,-height*.68);
    c.quadraticCurveTo(-width*.48,-height*.43,-2,-height*.44);
    c.bezierCurveTo(-6,-height*.74,bend-7,-height*.75,bend,-height);
    c.bezierCurveTo(bend-3,-height*.68,width,-height*.53,width*.75,-height*.27);
    c.quadraticCurveTo(width,-height*.36,width,-height*.5);
    c.quadraticCurveTo(width*1.24,-height*.07,0,6);
    paintPath(fill);c.restore();
   }
  }
  for(let j=0;j<14*fire;j++){
   const a=(time*.85+j*.618)%1;
   disc(c,(j%2?1:-1)*(38+((j*17)%44)+Math.sin(7*a+j)*4),13-a*64,1.6*(1-a)+.25,j%3?'#ff9a35':'#ffe792');
  }
 }
 if(cape){
  c.save();c.translate(0,3);c.scale(.46+.54*cape,.28+.72*cape);
  const cloth=c.createLinearGradient(0,-12,0,43);
  cloth.addColorStop(0,hot);cloth.addColorStop(.4,'#491940');cloth.addColorStop(1,'#1b0b26');
  c.beginPath();c.moveTo(-27,-12);
  c.bezierCurveTo(-41,0,-43,28,-69,35);
  c.quadraticCurveTo(-46,31,-34,43);
  c.quadraticCurveTo(-18,37,0,46);
  c.quadraticCurveTo(18,37,34,43);
  c.quadraticCurveTo(46,31,69,35);
  c.bezierCurveTo(43,28,41,0,27,-12);
  paintPath(cloth,hot,1.55);
  c.save();c.globalAlpha=.82*cape;c.fillStyle='#060614';c.fill();c.restore();
  for(const side of [-1,1]){
   c.save();c.scale(side,1);
   c.beginPath();c.moveTo(18,1);c.quadraticCurveTo(32,27,49,33);c.quadraticCurveTo(36,32,34,40);paintPath(hot+'55');
   c.beginPath();c.moveTo(13,11);c.lineTo(23,39);c.lineTo(12,40);paintPath(cool+'35');
   c.beginPath();c.moveTo(14,9);c.lineTo(40,-17);c.lineTo(32,2);c.lineTo(21,14);paintPath('#1c0b25',hot,1.4);
   c.restore();
  }
  c.restore();
 }
 if(horns){
  for(const side of [-1,1]){
   c.save();c.scale(side,1);c.translate(16,-13);c.scale(horns,horns);
   const horn=c.createLinearGradient(0,0,21,-33);
   horn.addColorStop(0,'#190f2c');horn.addColorStop(.58,hot);horn.addColorStop(1,'#fff3e7');
   c.beginPath();c.moveTo(-8,-4);c.bezierCurveTo(8,-5,24,-12,20,-36);
   c.bezierCurveTo(36,-17,22,5,0,9);paintPath(horn,cool,1.1);
   c.beginPath();c.moveTo(0,6);c.quadraticCurveTo(21,0,24,-20);c.quadraticCurveTo(24,-3,0,9);paintPath('#150921a6');
   c.restore();
  }
 }
 disc(c,0,0,22,'#ef404e');
 c.restore();
 segment(c,12,cap,w-12,cap,hot+'44',1);
}
function network(){
 if(!graph.clientHeight)return;
 const {w,h,c}=surface('brain'),dx=(w-52)/3;
 if(w<1||h<1)return;
 const level=displayLevel();
 const skin=networkSkin(level),cap=Math.min(w*.52,h*.245,142);
 const span=Math.max(12,h-cap-45),cy=cap+14+span/2;
 const pos=(l,j)=>({x:26+dx*l,y:cy+(j-(units[l]-1)/2)*[span/47,span*.83/15,span*.63/7,0][l],
 r:l===0?Math.max(1.6,Math.min(6,span/110)):l===3?11:Math.max(3,Math.min(8,span/42))});
 drawOrb(c,w,h,cap,skin);
 c.save();c.beginPath();c.rect(0,cap,w,h-cap);c.clip();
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
  if(lit||focus)front.push([a.x,a.y,b.x,b.y,lit?'#ffc749':'#ffffff',1.25]);
  else segment(c,a.x,a.y,b.x,b.y,hover?'#bbc9ed16':v>0?skin.hot+'42':skin.cool+'27',.32+Math.min(.9,Math.abs(v)*1.5));
 }));
 front.forEach(a=>segment(c,...a));
 if(edge)segment(c,edge.a.x,edge.a.y,edge.b.x,edge.b.y,'#ffffff',2);
 nodes.forEach((col,l)=>{col.forEach(({x,y,r},i)=>{
  const active=hover&&hover.l===l&&hover.i===i;
  const v=net.a[l][i],power=Math.min(1,Math.abs(v));
  if(l===3){
   c.save();c.translate(x,y);
   c.shadowBlur=8+8*skin.t;c.shadowColor=skin.hot;
   disc(c,0,0,11,active?'#fff':skin.hot);
   c.shadowBlur=0;disc(c,0,0,9,'#100e22');
   disc(c,0,0,5+3*power,'#ef404e');c.restore();
  }else{
   disc(c,x,y,r,active?'white':skin.hot);
   disc(c,x,y,r-1.2,'#100e22');
   if(r>2)disc(c,x,y,(r-1.6)*(.23+.77*power),v>=0?skin.hot:skin.cool);
  }
 });c.textAlign='center';c.font='bold 11px monospace';c.fillStyle='#e4e6ff';c.fillText(String(units[l]),col[0].x,h-6)});
 c.restore();c.restore();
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
let opening=false;
async function start(){
 if(opening||document.querySelector('dialog[open]'))return;
 if(!g.started||g.expired){
  opening=true;$('start').disabled=true;
  const value=await leaderboard.begin();
  opening=false;$('start').disabled=false;
  if(value===null){held.clear();g.keys=0;return}
  const keys=g.keys;
  initialize();Object.assign(g,newGame(value));reset_game(g);g.keys=keys;
  previousScore=0;acc=0;last=performance.now();
  network();paint();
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
   let level=g.level,playing=!g.respawn;update(g,STEP);trackHeadings();acc-=STEP;
   if(g.expired){
    held.clear();g.keys=0;acc=0;hud();network();break;
   }
   if(playing)leaderboard.step(g);
   if(level!==g.level){put('clear','Level cleared!  +'+(g.score-previousScore));previousScore=g.score;hud()}
  }
  paint(t);
  if(t-uiTime>=48){hud();network();uiTime=t}
 }else{
  acc=0;
  if(t-uiTime>=32){paint(t);uiTime=t}
 }
 requestAnimationFrame(frame);
}
new ResizeObserver(()=>{network()}).observe($('graph'));
// Keep existing buttons mounted while their countdowns change.
const tiles=new Map();
function weaponTimers(){
 const keep=new Set();
 function tile(key,i,value,num=0,selected=false,fill=0){
  keep.add(key);
  let el=tiles.get(key);
  if(!el){
   el=document.createElement('button');
   el.className=i===10?'mult':i===9?'tile dashIcon':'tile';
   el.style.setProperty('--ink',colors[i]||'#596b82');
   el.innerHTML=i===10?'<strong></strong>':'<em>'+badge(i)+(num?'<sup>'+num+'</sup>':'')+'</em>'+(i===9?'':'<strong></strong>');
   el.title=(num?'Ball '+num+' · ':'')+(names[i]||'Fire rate');
   el.onclick=()=>preview(i);
   tiles.set(key,el);
   el.style.order=key;
   $(num?'aiRack':'playerRack').append(el);
  }
  if(i===9){
   el.setAttribute('aria-label',el.title);
   return;
  }
  const text=el.lastElementChild;
  if(text.textContent!==value){text.textContent=value;el.setAttribute('aria-label',el.title+' '+value)}
  el.classList.toggle('equipped',selected);
  if(i!==10)el.style.setProperty('--fill',Math.round(100*clamp(fill,0,1))+'%');
 }
 // One firing event is one volley, irrespective of projectile count.
 const relative=rate(g)*cooldown(0)/cooldown(g.weapon);
 const shown=relative.toFixed(2)+'×';
 tile(0,10,shown);
 const change=Math.round(100*(relative-1));
 const comparison=names[g.weapon]+' fires '+(change===0?'at the same rate as':Math.abs(change)+'% '+(change>0?'faster':'slower')+' than')+' unboosted Pulse.';
 const meter=tiles.get(0);
 if(meter.title!==comparison){
  meter.title=comparison;
  meter.setAttribute('aria-label','Fire rate '+shown+'. '+comparison);
 }
 if(currentDemo===10)put('description',comparison);
 tile(1,8,'+'+g.boosts);
 for(let i=0;i<4;i++)if(!i||g.store[i]>0){
  const delay=g.started?Math.max(0,g.delay[i]):0;
  tile(2+i,i,i?Math.ceil(g.store[i])+'s':delay?(delay/rate(g)).toFixed(2)+'s':'Ready',0,g.weapon===i,1-delay/cooldown(i));
 }
 g.bots.forEach((b,j)=>{
  if(!b.alive)return;
  if(!b.dash && b.dashWait<=0 && b.power!==6)tile(10+j,9,'',j+1);
  if(b.power)tile(20+5*j+b.power,b.power,fmt(b.buff),j+1,false,b.buff/(b.power===4?7:b.power===5?3:2));
 });
 for(const [k,el] of tiles)if(!keep.has(k)){el.remove();tiles.delete(k)}
}
const sequence=[10,8,0,1,2,3,9,4,5,6,7];
const notes=[
 'Fires a single shot from the tip in the direction you face.',
 'Fires from all three tips at once. Collect it for 16 seconds of use.',
 'Sends 12 shots in a circle. Useful against balls on multiple sides.',
 'Fires five shots in a narrow arc to cover a moving target.',
 'Absorbs shots for up to 7 seconds. Your pointy tip breaks through.',
 'Shots pass through the white ball. Your tip can still hit it.',
 'Double chevrons triple ball speed for 2 seconds. Dash waits until Nitro ends.',
 'Any ball can create a fading defender. Hit the double outline to win.',
 'Collect lightning bolts to fire faster this level. The counter shows Upgrades gained.',
 'A numbered icon appears when that ball can dash. It disappears as the dash begins.',
 'Unboosted Pulse sets the baseline of 1.00×.'
];
let currentDemo=3;
function preview(i){
 currentDemo=i;
 $('abilityName').classList.toggle('ballPower',ballAbility(i));
 $('abilityName').innerHTML='<em style="background:'+(colors[i]||'#596b82')+'">'+(i===10?'×':badge(i))+'</em>'+(names[i]||'Fire rate')+'<small class="push">'+(i<4||i>=8&&i!==9?'Player':'AI ball')+'</small>';
 put('description',i===10?tiles.get(0).title:notes[i]);
 drawDemo(600);
}
for(const [id,offset] of [['prevAbility',-1],['nextAbility',1]]){
 $(id).onclick=()=>preview(sequence[(sequence.indexOf(currentDemo)+offset+sequence.length)%sequence.length]);
}
function drawDemo(ms){
 const c=$('demo').getContext('2d'),i=currentDemo,t=ms/1700%1;
 c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,280,103);
 const blue=['#639aff','#46c8ff','#b48aff','#36deb8'][i<4?i:0],red='#ff5862';
 const ship=x=>{c.fillStyle=blue;c.beginPath();c.moveTo(x+18,51);c.lineTo(x-12,39);c.lineTo(x-12,63);c.fill()};
 const ball=x=>disc(c,x,51,13,red);
 if(i===10){
  // Compare volley spacing on the same time and distance scales.
  for(const [y,label,interval,color] of [[28,'Pulse',cooldown(0),'#639aff'],[75,names[g.weapon],cooldown(g.weapon)/rate(g),lastSkin.accent]]){
   c.fillStyle='#e5eafa';c.font='13px Arial';c.fillText(label,8,y+4);
   const spacing=interval*160;
   for(let x=69+(ms/1000%interval)*160;x<272;x+=spacing)disc(c,x,y,3,color);
  }
 }else if(i<=3||i===8){
  const x=i===1||i===2?140:45;
  ship(x);
  const angles=i===2?arr(12,(_,k)=>k*Math.PI/6):i===1?[0,2.36,-2.36]:i===3?[-.244,-.122,0,.122,.244]:[0];
  if(i===8)drawToken(c,8,87,24);
  for(let a of angles){
   let dist=i===2?30:i===1?43:177;
   for(let d=21+t*dist;d<260;d+=dist){
    const y=51+Math.sin(a)*d;if(y<4||y>99)break;
    disc(c,x+Math.cos(a)*d,y,3,blue);
   }
  }
  if(i>=8)for(let d=65+(t*4%1)*44;d<265;d+=44)disc(c,d,51,3,blue);
 }else if(i===4||i===5){
  ship(48);if(i===5)disc(c,185,51,22,'white');else ball(185);
  c.strokeStyle=i===5?"black":colors[i];c.lineWidth=2.5;c.setLineDash(i===5?[5,4]:[]);c.beginPath();c.arc(185,51,22,0,Math.PI*2);c.stroke();c.setLineDash([]);
  for(let x=68+t*54;x<(i===4?163:268);x+=54)disc(c,x,51,3,blue);
 }else if(i===7){
  const d=48*Math.min(1,t*3);ball(140-d);c.save();c.globalAlpha=.8-.6*t*t;ball(140+d);c.restore();
 }else{
  const x=40+200*(i===9?clamp((t-.25)*3,0,1):t);
  for(let j=-1;j<=1;j++)segment(c,x-19,51+7*j,x-45+Math.abs(j)*10,51+7*j,colors[i],2);
  ball(x);
 }
}
preview(3);
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)setInterval(()=>{if(!document.hidden)drawDemo(performance.now())},50);
const compact=matchMedia('(max-width: 960px), (max-height: 555px)');
const aiDialog=$('aiDetails');
function restoreNetwork(){
 if(aiDialog.contains($('network')))document.querySelector('main').prepend($('network'));
}
compact.onchange=()=>{if(!compact.matches){aiDialog.close();restoreNetwork()}};
$('showAI').onclick=()=>{
 pause();aiDialog.append($('network'));aiDialog.showModal();network();
};
aiDialog.onclose=restoreNetwork;
$('closeAI').onclick=()=>aiDialog.close();
hud();paint();network();requestAnimationFrame(frame);
leaderboard.loadBoard();
