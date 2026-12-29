const vec=(x=0,y=0)=>({x,y}), arr=(n,f=()=>0)=>Array.from({length:n},f), matrix=(m,n)=>arr(m,()=>arr(n));
const WIDTH=1200;
const HEIGHT=620;
const LEFT=420;
const SCALE=2;
const STEP=(1.0/120);
const R=16;
const CAP=256;
const PLAYER=280;
// Arena units per second. Reach the hard and expert anchors exactly.
function nominalSpeed(g,b){
    const original=b===g.bots[0],l=clamp(g.level,1,100);
    const start=original?162:206,mid=original?259:253,hard=original?287:282,peak=original?306:298;
    if(l<=25)return start+(mid-start)*(l-1)/24;
    return l<=50?mid+(hard-mid)*(l-25)/25:hard+(peak-hard)*(l-50)/50;
}
const TOP=74;
const FLOOR=548;
const MAX_BALLS=5;
const BOOST=8;
const ITEMS=9;

function newBall(){return {ball:vec(),old:vec(),velocity:vec(),goal:vec(),history:[],prev:[],saved:false,prevCover:0,useful:false,since:0,risk:0,credit:0,claim:0,guard:0,life:0,total:0,dash:0,dashWait:0,buff:0,think:0,cursor:0,used:0,hp:0,maxhp:0,power:0,contact:0,example:0,alive:0}}
function newGame(seed){return {player:vec(),face:vec(),pv:vec(),bots:arr(5,newBall),shots:[],items:arr(9,()=>({p:vec(),life:0})),boosts:0,store:arr(4),delay:arr(4),elapsed:0,respawn:0,n:0,weapon:0,shotId:0,melee:0,pressure:0,habits:arr(5),score:0,levelKills:0,tipKills:0,keys:0,started:0,paused:0,hit:0,level:0,count:0,clones:0,rng:seed}}
const units=[48,16,8,1], weights=()=>arr(3,(_,l)=>matrix(units[l+1],units[l]+1)), net={w:weights(),delta:weights(),a:matrix(4,48),flash:0,loss:0,updates:0,run:0};
function add(a,b) {return vec(a.x+b.x,a.y+b.y);}
function sub(a,b) {return vec(a.x-b.x,a.y-b.y);}
function mul(a,k) {return vec(a.x*k,a.y*k);}
function dot(a,b) {return a.x*b.x+a.y*b.y;}
function sq(a) {return dot(a,a);}
function root(a) {
    if(a<=0) return 0;
    let t=a>10000?550:a>100?85:5;
    for(let i=0;i<9;i++) t=.5*(t+a/t);
    return t;
}
function clamp(x,a,b) { return x<a?a:x>b?b:x; }
function random01(g) {
    let x=g.rng?g.rng:42;
    x^=x<<13; x^=x>>>17; x^=x<<5; g.rng=x;
    return (x&0xffffff)/16777216.0;
}
/* Fully connected 48 . 16 . 8 . 1 value model. Each row ends in a
   trainable bias. The linear output estimates safety in [-1,1]. */
function magnitude(x) {return x<0?-x:x;}
function initialize() {
    net.w.forEach(layer=>layer.forEach(row=>row.fill(0)));
    net.delta.forEach(layer=>layer.forEach(row=>row.fill(0)));
    net.a.forEach(row=>row.fill(0));
    net.loss=net.flash=net.updates=0;
    let seed=42;
    for(let l=0;l<3;l++) for(let j=0;j<units[l+1];j++)
        for(let i=0;i<units[l];i++) {
            seed=(1664525*seed+1013904223)>>>0;
            net.w[l][j][i]=((seed>>>16)/65536.0-.5)*.55;
        }
    net.run=1;
}
function predict(x) {
    for(let i=0;i<48;i++) net.a[0][i]=x[i];
    for(let l=0;l<3;l++) for(let j=0;j<units[l+1];j++) {
        const row=net.w[l][j],a=net.a[l],n=units[l];let z=row[n];
        for(let i=0;i<n;i++) z+=row[i]*a[i];
        net.a[l+1][j]=l==2?z:z/(1+magnitude(z));
    }
    return clamp(net.a[3][0],-1,1);
}
/* Online SGD on observed outcomes. Gather all gradients before changing
   weights. Softsign derivative is (1-abs(activation)) squared. */
function learn(x,target) {
    let d=matrix(4,48);
    predict(x);
    let err=target-net.a[3][0];
    net.loss+=.05*(magnitude(err)-net.loss);
    d[3][0]=clamp(err,-1,1)*.032;
    for(let l=2;l>=0;l--) for(let j=0;j<units[l+1];j++) {
        let h=1-magnitude(net.a[l+1][j]);
        let grad=d[l+1][j]*(l==2?1:h*h);
        for(let i=0;i<units[l];i++) {
            d[l][i]+=grad*net.w[l][j][i];
            net.delta[l][j][i]=grad*net.a[l][i];
        }
        net.delta[l][j][units[l]]=grad;
    }
    for(let l=0;l<3;l++) for(let j=0;j<units[l+1];j++)
        for(let i=0;i<=units[l];i++) {
            let w=net.w[l][j][i];
            net.w[l][j][i]=clamp(w+net.delta[l][j][i],-3,3);
        }
    net.updates++;net.flash=.105;
}
function bound(p,pad) {
    return vec(clamp(p.x,LEFT+pad,WIDTH-pad),clamp(p.y,TOP+pad,FLOOR-pad));
}
function turn(v) {return vec(.866025403784*v.x-.5*v.y,.5*v.x+.866025403784*v.y);}
/* The same vertex coordinates drive rendering, muzzle placement and tip hits. */
function vertex(g,i) {
    let u=g.face, side=vec(-u.y,u.x);
    return add(g.player,i?add(mul(u,-14),mul(side,i==1?15:-15)):mul(u,28));
}
function cooldown(i) {return i==0?.23:i==1?.39:i==2?1.20:.69;}
function emit(g,p,v) {
    if(g.n<CAP) g.shots[g.n++]={p,v,id:++g.shotId};
}
function fire(g) {
    let type=g.weapon;
    if(g.delay[type]>1e-8) return;
    g.delay[type]+=cooldown(type);
    if(type==3) {
        /* Five rays at -14, -7, 0, +7, +14 degrees. */
        let u=g.face;
        for(let i=-2;i<=2;i++) {
            let c=i==0?1:(i==1||i==-1)?.992546152:.970295726;
            let sn=i==0?0:(i<0?-1:1)*((i==1||i==-1)?.121869343:.241921896);
            emit(g,vertex(g,0),mul(vec(c*u.x-sn*u.y,sn*u.x+c*u.y),435));
        }
    } else if(type==2) {
        let u=g.face;
        for(let i=0;i<12;i++,u=turn(u)) emit(g,add(g.player,mul(u,22)),mul(u,355));
    } else for(let i=0;i<(type?3:1);i++) {
        let p=vertex(g,i), u=sub(p,g.player);
        emit(g,p,mul(u,(type?480:520)/root(sq(u))));
    }
}
/* A shared network means every clone inherits current knowledge instantly.
   Only movement, powers, and the previous training example are per ball.
   A vacant slot is reusable immediately. The lifetime clone count is
   telemetry only and never limits the supply of D pickups. */
function can_clone(g) {return g.count>0 && g.count<MAX_BALLS;}
function spawn_ball(g,p) {
    for(let i=0;i<MAX_BALLS;i++) if(!g.bots[i].alive) {
        let b=g.bots[i];
        Object.assign(b,newBall());
        if(i)b.total=b.life=cloneLife(g.level);
        b.alive=1;b.ball=b.old=p;b.dashWait=.45;
        g.count++;return;
    }
}
function clone_ball(g,parent) {
    if(!can_clone(g)) return;
    let u=vec(1,0),best=parent.ball;
    let high=-1;
    for(let k=0;k<12;k++,u=turn(u)) {
        let p=bound(add(parent.ball,mul(u,64)),R);
        let gap=sq(sub(p,g.player));
        for(let i=0;i<MAX_BALLS;i++) if(g.bots[i].alive) {
            let d=sq(sub(p,g.bots[i].ball));if(d<gap)gap=d;
        }
        if(gap>high){best=p;high=gap;}
    }
    reward(parent,g.bots.some(a=>a.alive&&a.total&&a.life<1.5)?.25:.20);
    spawn_ball(g,best);g.clones++;
}
function place(g,i) {
    for(let k=0;k<60;k++) {
        let p=vec(LEFT+40+700*random01(g),104+412*random01(g));
        if(sq(sub(p,g.player))<100*100) continue;
        let ok=1;
        for(let j=0;j<MAX_BALLS;j++) if(g.bots[j].alive &&
           sq(sub(p,g.bots[j].ball))<65*65) ok=0;
        for(let j=1;j<ITEMS;j++) if(j!=i && g.items[j].life>0 &&
            sq(sub(p,g.items[j].p))<85*85) ok=0;
        if(ok) {g.items[i]={p,life:i==7?3.8:7+random01(g)*5};return;}
    }
    g.items[i].life=-.2;
}
// Both client and verifier use the same whole-frame deadline at 120 Hz.
function progressAt(level){
    return Math.round((1-Math.exp(-.1*(level-1)))*1e9)/1e9;
}
function levelTicks(level){
    return Math.round(120*(50-12*progressAt(level)));
}
function reset_game(g) {
    g.ticks=0;g.expired=false;
    if(!g.level)g.level=1;
    g.player=vec(560,310);g.face=vec(1,0);
    g.elapsed=g.respawn=0;
    g.levelKills=g.tipKills=g.hit=g.n=g.clones=g.count=0;
    for(let i=0;i<MAX_BALLS;i++)g.bots[i].alive=0;
    spawn_ball(g,vec(1000,150+320*random01(g)));
    for(let i=0;i<4;i++)g.delay[i]=.30;
    for(let i=1;i<ITEMS;i++)g.items[i].life=0;
    g.boosts=0;
    for(let i=ITEMS-1;i>0;i--)place(g,i);
}
/* Closest approach of a moving dot relative to a moving ball. */
function closest(offset,motion) {
    let t=clamp(-dot(offset,motion)/(sq(motion)+1e-10),0,1);
    return sq(add(offset,mul(motion,t)));
}
/* Smooth diminishing returns. Even late levels leave a recovery window. */
function difficulty(g){const l=Math.min(g.level,50);return (l-1)/(l+9);}
function dash_speed(g){return 485+340*difficulty(g);}
function recharge(g){return 3.8-2.45*difficulty(g);}
function duration(g){return .135+.045*difficulty(g);}
/* Cycle in slot order. Pulse is permanent. Do not reset firing timers
   when switching, even if a player cycles through all the slots at once. */
function cycle(g) {
    for(let k=1;k<=4;k++) {
        let slot=(g.weapon+k)%4;
        if(!slot || g.store[slot]>0) {g.weapon=slot;return;}
    }
}
/* Timers use unboosted weapon seconds. Accelerating the clock applies a
   pickup to an in-progress cooldown without changing projectile velocity.
   Diminishing returns approach 3x, with no fixed number of pickups. */
function rate(g) {return 1+2.0*g.boosts/(9.0+g.boosts);}
function tick_weapons(g,dt) {
    for(let i=0;i<4;i++) {
        let left=g.delay[i]-dt*rate(g);
        g.delay[i]=(i==g.weapon && g.delay[i]>0)?left:clamp(left,0,2);
        g.store[i]=clamp(g.store[i]-dt,0,16);
        if(i && g.weapon==i && !g.store[i]) g.weapon=0;
    }
}
function grant(g,b,i) {

    /* Only one defensive effect can be active. A nose hit bypasses B. */
    b.power=i;
    b.buff=i==4?7:i==5?3:2;
    b.hp=b.maxhp=i==4?2+Math.floor(clamp(g.elapsed/20,0,3)):0;
    if(b.dash)b.goal=b.velocity=mul(b.goal,nominalSpeed(g,b)/dash_speed(g));
    b.dash=0;
    if(i===6)b.goal=mul(b.velocity,3);
}
// Fixed rotation pairs keep 8 to 24 equally spaced headings consistent across runtimes.
const turnPairs=[
    [0.7071067812,0.7071067812],
    [0.7660444431,0.6427876097],
    [0.8090169944,0.5877852523],
    [0.8412535328,0.5406408175],
    [0.8660254038,0.5000000000],
    [0.8854560257,0.4647231720],
    [0.9009688679,0.4338837391],
    [0.9135454576,0.4067366431],
    [0.9238795325,0.3826834324],
    [0.9324722294,0.3612416662],
    [0.9396926208,0.3420201433],
    [0.9458172417,0.3246994692],
    [0.9510565163,0.3090169944],
    [0.9555728058,0.2947551744],
    [0.9594929736,0.2817325568],
    [0.9629172873,0.2697967712],
    [0.9659258263,0.2588190451]
];
// The network starts with random weights. Only outcomes of this run update it.
function cloneLife(level){
    const s=l=>1/(1+Math.exp(-.16*(l-25)));
    return Math.round(1e6*(3+7*(s(clamp(level,1,50))-s(1))/(s(50)-s(1))))/1e6;
}
function reaction(g){
    if(g.level>50)return (130+(110-130)*Math.min(1,(g.level-50)/50))/1000;
    const times=[350,320,280,240,210,185,170,158,146,137,130];
    const x=g.level<=5?(g.level-1)/4:Math.min(10,g.level/5),j=Math.floor(x);
    return (times[j]+(times[Math.min(j+1,10)]-times[j])*(x-j))/1000;
}
const dist=(a,b)=>Math.sqrt(sq(sub(a,b))),sat=x=>clamp(x,0,1);
function reward(b,r){if(b.example)b.credit+=r}
function feedback(g,b,next,end=null){
    if(!b.example)return;
    const dt=g.elapsed-b.since;
    const r=b.credit+.015*dt/.25-(b.prev[8]&&!b.useful?.03:0);
    const target=clamp(r+(end===null?(1-.14*dt)*next:end),-1,1);
    const change=clamp(target-predict(b.prev),-1,1);
    // Short eligibility trace. Split team learning across active agents.
    const depth=end===null&&Math.abs(b.credit)<.065?1:Math.min(6,b.used);
    for(let k=0;k<depth;k++){
        const past=b.history[(b.cursor+5-k)%6];
        learn(past,predict(past)+change*(.68**k)/Math.max(1,g.count));
    }
    b.credit=0;b.useful=false;
}
function terminal(g,outcome){
    for(const b of g.bots)if(b.alive)feedback(g,b,0,outcome);
}
// Linear projection of visible motion only. A shot moving away cannot be intercepted.
function impact(s,o){
    if(o.power===5)return 2;
    const d=sub(o.ball,s.p),v=sub(s.v,o.velocity),t=dot(d,v)/(sq(v)+1e-9);
    return t>0&&t<.8&&sq(sub(d,mul(v,t)))<=400?t:2;
}
function plan(g,b){
    const o=g.bots[0],main=b===o,tip=vertex(g,0),mates=g.bots.filter(a=>a.alive&&a!==b);
    const life=main?1:sat(b.life/b.total),skill=(Math.min(50,g.level)-1)/49;
    let soon=1,coverage=0,shot=null,eta=2;
    for(const a of g.bots)if(a.alive&&a!==o){
        soon=Math.min(soon,a.life/a.total);
        if(a!==b&&a.power!==5)coverage=Math.max(coverage,cover(g,a.ball));
    }
    for(let i=0;i<g.n;i++){
        const s=g.shots[i],t=impact(s,o);
        if(t<eta){eta=t;shot=s}
    }
    const danger=sat(1-dist(o.ball,tip)/180),risk=Math.max(danger,sat(1-eta/.8));
    // Aim for the nearest feasible point along the path before impact.
    let block=o.ball,at=0;
    const taken=shot&&mates.some(a=>a.guard===shot.id&&a.power!==5);
    const speed=nominalSpeed(g,b)*(b.power===6?3:1);
    const canDash=b.dashWait<=0&&b.power!==6;
    let possible=0;
    if(shot){
        block=add(shot.p,mul(shot.v,.7*eta));
        if(!main&&!taken&&b.power!==5)for(let t=.2*eta;t<.94*eta&&t<b.life;t+=.12*eta){
            const q=add(shot.p,mul(shot.v,t));
            const reach=speed*t+(canDash?(dash_speed(g)-speed)*Math.min(duration(g),t):0);
            const chance=sat((reach+22-dist(b.ball,q))/36);
            if(chance>possible){block=q;at=t;possible=chance}
        }
    }
    // Rank available targets by travel, competing claims, and current needs.
    let ai=null,deny=null;
    for(let i=1;i<ITEMS;i++){
        const it=g.items[i],enemy=i<4||i===BOOST;
        if(it.life<=0||(!enemy&&i!==7&&b.power)||(i===7&&!can_clone(g)))continue;
        const d=dist(it.p,b.ball),travel=d/speed;
        if(travel>it.life||(!main&&travel>b.life+.1))continue;
        const race=clamp((dist(it.p,g.player)/PLAYER-travel)/1.5,-1,1);
        const claimed=mates.some(a=>a.claim===i&&dist(a.ball,it.p)<d+75);
        const reserve=!main&&!enemy&&i!==7&&!o.power&&dist(it.p,o.ball)<165;
        let value=enemy?(i===BOOST?1:i===3?.88:.72):i===7?
          Math.min(1,[0,1,.84,.6,.35][g.count]+.4*(1-soon)):i===4?1:i===5?.9:.8;
        // Remember observed play across levels, never between runs.
        if(enemy)value=sat(value*(.82+.36*g.habits[i===BOOST?4:i]));
        if(i===7)value=sat(value+.19*g.habits[0]);
        if(reserve)value*=.16;
        const rank=value*(1+.22*race)*(claimed?.32:1)/(1+d/240);
        const option={i,p:it.p,rank,value,race,claimed:+claimed};
        if(enemy){if(!deny||rank>deny.rank)deny=option}
        else if(!ai||rank>ai.rank)ai=option;
    }
    return {o,main,tip,mates,life,skill,soon,coverage,shot,eta,danger,risk,block,at,possible,speed,canDash,ai,deny};
}
function cover(g,p){
    const o=g.bots[0].ball,v=sub(g.player,o),len=Math.sqrt(sq(v))||1;
    const point=add(o,mul(v,Math.min(.48,82/len)));
    return sat(1-dist(p,point)/155);
}
function evade(g,b){
    const {o,main,tip,mates,life,skill,soon,coverage,shot,eta,danger,risk,block,at,possible,speed,canDash,ai,deny}=plan(g,b);
    if(main&&b.risk>.55&&risk<.2){reward(b,.15);b.useful=true}
    b.risk=risk;
    const focus=ai&&(!deny||ai.rank>=deny.rank)?ai:deny;
    const headings=8+Math.round(8*skill),[cos,sin]=turnPairs[headings-8];
    const urgency=main?risk:Math.max(possible,sat(1-dist(tip,b.ball)/105));
    const shield=b.power===4,phase=b.power===5,nitro=b.power===6;
    const guard=!main&&!phase,late=1-life;
    const role=guard?(.46+.42*shield+.34*late)*(1-.65*coverage):0;
    const startCover=cover(g,b.ball),team=.24+.76*skill;
    const spread=55+45*g.pressure+30*g.habits[1]+55*g.habits[3];
    const chase=sub(b.ball,g.player),distance=Math.sqrt(sq(chase))||1;
    const ready=canDash&&(!b.dash);
    let best=-Infinity,choice,next,goal;
    const towards=(item,p)=>item?clamp((dist(item.p,b.ball)-dist(item.p,p))/85,-1,1)*item.rank:0;
    const rel=(target,p)=>target?[(target.x-p.x)/780,(target.y-p.y)/474]:[0,0];
    for(let dash=0;dash<=+ready;dash++){
        let u=vec(1,0);
        const horizon=dash?duration(g):nitro?.145:.21+.08*skill;
        for(let k=0;k<headings;k++){
            const v=mul(u,dash?dash_speed(g):speed),raw=add(b.ball,mul(v,horizon)),p=bound(raw,R);
            const wall=dist(raw,bound(raw,30));
            const range=dist(p,add(tip,mul(g.pv,horizon*(.15+.35*skill))));
            let clear=260*260,density=0;
            for(let i=0;i<g.n;i++){
                const s=g.shots[i],q=closest(sub(s.p,b.ball),mul(sub(s.v,v),horizon));
                density+=sat(1-q/22500);
                if(!phase||b.buff<horizon)clear=Math.min(clear,q);
            }
            let near=780;
            for(const a of mates)near=Math.min(near,dist(p,a.ball));
            const alignment=main?Math.max(0,...mates.map(a=>a.power===5?0:sat(1-Math.sqrt(closest(sub(a.ball,p),sub(p,g.player)))/65)*sat(dist(a.ball,p)/50))):cover(g,p);
            const intercept=possible*sat(1-dist(add(b.ball,mul(v,Math.min(horizon,at))),block)/105);
            const x=[
              sat(range/320),sat(Math.sqrt(clear)/180),1-sat(wall/60),density/(3+density),
              b.velocity.x/950,b.velocity.y/950,u.x,u.y,dash,sat(b.dashWait/recharge(g)),...rel(g.player,p),
              +main,life,b.hp/4,+phase,+nitro,b.buff/7,
              ...rel(main?null:o.ball,p),o.velocity.x/950,o.velocity.y/950,danger,sat(1-eta/.8),
              o.hp/4,+(o.power===5),+(o.power===6),+(o.dashWait<=0&&o.power!==6),
              sat(eta/.8),...rel(shot?block:null,p),intercept,alignment,coverage,sat(near/180),(g.count-1)/4,soon,
              ...rel(deny?.p,p),deny?.value||0,...rel(ai?.p,p),ai?.value||0,focus?.race||0,focus?.claimed||0,
              sat(1-g.ticks/levelTicks(g.level)),g.melee,g.pressure
            ];
            const estimate=predict(x);
            // Motion constraints and opportunities are evaluated at play time.
            // The action value comes entirely from session experience.
            const safety=main?1:.34+.28*life;
            const dodge=main?1:phase?0:(.15+.48*life)*(1-possible)*(shield?.3:1);
            const access=towards(ai,p),denial=towards(deny,p);
            const lateral=Math.abs(chase.x*u.y-chase.y*u.x)/distance;
            const value=skill*(18*g.melee*lateral+23*g.habits[2]*sat(range/250))
              +(108+32*g.melee)*safety*x[0]+dodge*((72+44*skill)*x[1]-30*x[3])
              -wall*1.45-65*sat(1-near/spread)-.00026*sq(sub(p,vec(810,311)))
              +.024*dot(u,b.velocity)+dash*((54+26*skill)*urgency-39)
              +access*(main?102*(1-.8*risk):team*(85+35*(ai?.i===7)+25*nitro)*(1-.55*late))
              +denial*(main?12*(1-risk):team*(53+68*phase+44*nitro)*(1-.65*late))
              +team*((main?35:84*role)*(1+.35*g.pressure)*alignment+intercept*(158+65*late+50*shield))
              +(8+88*skill)*estimate+(34-26*skill)*random01(g);
            if(value>best){best=value;choice=x;next=estimate;goal=v}
            u=vec(cos*u.x-sin*u.y,sin*u.x+cos*u.y);
        }
    }
    if(guard&&b.example)reward(b,.04*(startCover-b.prevCover)*(1-coverage));
    b.prevCover=startCover;
    feedback(g,b,next);
    b.goal=goal;b.since=g.elapsed;b.guard=choice[31]>.25?shot.id:0;
    b.claim=0;
    for(const item of [ai,deny])if(item&&towards(item,add(b.ball,mul(goal,.18)))>.12){b.claim=item.i;break}
    b.history[b.cursor]=b.prev=choice;
    b.cursor=(b.cursor+1)%6;b.used=Math.min(32,b.used+1);
    if(choice[8]){b.dash=duration(g);b.dashWait=recharge(g)}
    b.example=1;predict(choice);
    b.think=Math.max(b.dash,reaction(g));
}
function finish(g,b,reason){
    if(b!==g.bots[0]){
        feedback(g,b,0,reason===0||b.saved?0:-.10);b.alive=0;g.count--;
        if(reason)g.levelKills++;
        return;
    }
    terminal(g,-1);
    for(const a of g.bots)a.alive=0;
    g.count=0;g.tipKills=+(reason===1);
    g.hit=reason;g.respawn=1.05;g.level++;
    g.score+=Math.round(1000*(1+.25*g.tipKills)/((1+g.elapsed/30)*(1+.03*g.levelKills)));
}
function damage(g,b,reason,s=null){
    if(reason===2&&b.power===5)return;
    const o=g.bots[0];
    if(s&&b!==o&&impact(s,o)<1){
        b.saved=!b.hp;b.useful=true;
        reward(b,b.saved&&!o.hp?.50:.30);
    }
    if(reason===2&&b.hp>0){
        if(b===o)for(const a of g.bots)if(a.alive)reward(a,-.15);
        if(--b.hp===0){b.power=0;b.buff=0}
        return;
    }
    finish(g,b,reason);
}
function touches(p,center,r) {
    let x=clamp(magnitude(p.x-center.x)-9,0,2000);
    let y=clamp(magnitude(p.y-center.y)-9,0,2000);
    return x*x+y*y<=r*r;
}
/* Separating axes for the player's triangle and the square pickup.
   Test the square axes and the three edge normals, including the nose. */
function player_touches(g,center) {
    if(sq(sub(g.player,center))>42*42) return 0;
    let v=[];
    for(let i=0;i<3;i++)v[i]=sub(vertex(g,i),center);
    for(let i=0;i<5;i++) {
        let e=sub(v[(i+1)%3],v[i%3]);
        let axis=i==3?vec(1,0):i==4?vec(0,1):vec(e.y,-e.x);
        let r=9*(magnitude(axis.x)+magnitude(axis.y));
        let a=dot(axis,v[0]),b=dot(axis,v[1]),c=dot(axis,v[2]);
        if((a>r&&b>r&&c>r)||(a< -r&&b< -r&&c< -r))return 0;
    }
    return 1;
}
// Shorten the delay between Clone pickups as levels advance.
function cloneDelay(level) {
    const l=clamp(level,1,50);
    return l<=25 ? 1.3+(0.65-1.3)*(l-1)/24 : 0.65+(0.35-0.65)*(l-25)/25;
}
function upgradeDelay(level){
    return 1.35-.65*clamp((level-1)/49,0,1);
}
function pickups(g,dt) {
    for(let i=1;i<ITEMS;i++) {
        let it=g.items[i];
        if(i==7 && !can_clone(g)){it.life=-.25;continue;}
        if(it.life<=0) {if((it.life+=dt)>=0)place(g,i);continue;}
        it.life-=dt;
        if(it.life<=0) {it.life=i==7?-.18:i===BOOST?-.35:-1;continue;}
        if(player_touches(g,it.p)) {
            if(i==BOOST) {g.habits[4]=sat(g.habits[4]+.4);++g.boosts;it.life=-upgradeDelay(g.level);continue;}
            if(i<4)g.store[i]=16;
            it.life=i==7?-cloneDelay(g.level):i<4?-4:-5;
            continue;
        }
        for(let j=0;j<MAX_BALLS;j++) {
            let b=g.bots[j];
            if(!b.alive || !touches(b.ball,it.p,R)) continue;
            if(i===7)clone_ball(g,b);
            else if(i>=4 && i!=BOOST) { if(b.power)continue;
                const o=g.bots[0],near=!o.power&&dist(o.ball,it.p)<165;
                reward(b,j&&near?-.08:.15);
                if(!j)for(const a of g.bots.slice(1))if(a.alive&&!a.power&&dist(a.ball,it.p)<110&&a.claim!==i&&dot(a.goal,sub(it.p,a.ball))<0)reward(a,.10);
                grant(g,b,i);
            }else reward(b,i===BOOST?.25:.15);
            b.useful=true;
            for(const a of g.bots)if(a.alive&&a!==b&&a.claim===i&&dist(a.ball,it.p)<90)reward(a,-.04);
            it.life=i==7?-cloneDelay(g.level):i===BOOST?-upgradeDelay(g.level):i<4?-2.4:-7;
            break;
        }
    }
}
function update(g,dt) {
    if(g.paused || !g.started || g.expired) return;
    const active=g.respawn<=0;
    simulate(g,dt);
    // Resolve all collisions on the final tick before calling time.
    if(active && ++g.ticks>=levelTicks(g.level) && !g.hit){g.expired=true;terminal(g,1)}
}
function simulate(g,dt){
    net.flash=clamp(net.flash-dt,0,1);
    if(g.respawn>0) {
        g.respawn-=dt;
        if(g.respawn<=0) {++net.run;reset_game(g);}
        return;
    }
    g.elapsed+=dt;
    let before=g.player;
    let dir=vec(!!(g.keys&2)-!!(g.keys&1),!!(g.keys&8)-!!(g.keys&4));
    if(sq(dir)>0) {
        g.face=mul(dir,sq(dir)>1?.70710678118655:1);
        g.player=bound(add(g.player,mul(g.face,PLAYER*dt)),28);
    }
    g.pv=mul(sub(g.player,before),1/dt);
    for(const a of g.bots)if(a.alive&&a.total&&(a.life-=dt)<=1e-9)finish(g,a,0);
    const chase=sub(g.bots[0].ball,g.player);
    g.melee+=dt*.65*(sat(dot(chase,g.pv)/(PLAYER*(dist(g.player,g.bots[0].ball)||1)))*sat(1-sq(chase)/160000)-g.melee);
    g.pressure+=dt*.65*(sat(g.n/7)-g.pressure);
    g.habits[0]+=dt*.4*(+(sq(g.pv)<1)-g.habits[0]);
    for(let j=1;j<4;j++)g.habits[j]+=dt*.18*(+(g.weapon===j)-g.habits[j]);
    g.habits[4]*=1-dt*.035;
    tick_weapons(g,dt);
    pickups(g,dt);
    let tip=vertex(g,0);
    fire(g);
    for(let m=0;m<MAX_BALLS;m++) {
        let b=g.bots[m];if(!b.alive)continue;
        let old=b.old=b.ball;
    b.dashWait=clamp(b.dashWait-dt,0,4);
    if(b.power && (b.buff-=dt)<=0) {
        if(b.power==6) b.goal=b.velocity=mul(b.velocity,1./3);
        b.power=b.hp=0;b.buff=0;
    }
    if((b.think-=dt)<=0) evade(g,b);
    if(b.dash>0 || b.power==6) b.velocity=b.goal;
    else b.velocity=add(b.velocity,mul(sub(b.goal,b.velocity),dt*12));
    let travelVelocity=b.velocity;
    let travel=dt;
    if(b.dash>0) {
        if(b.dash<dt) travel=b.dash;
        b.dash=clamp(b.dash-dt,0,duration(g));
        if(!b.dash){b.goal=b.velocity=mul(b.goal,nominalSpeed(g,b)/dash_speed(g));}
    }
    b.ball=bound(add(old,mul(travelVelocity,travel)),R);
    let contact=closest(sub(old,tip),sub(b.ball,old))<=R*R;
    if(contact && !b.contact) damage(g,b,1);
    b.contact=contact;
    }
    if(!g.count)return;
    for(let i=g.n-1;i>=0;i--) {
        let s=g.shots[i];
        let step=mul(s.v,dt);
        let used=0;
        for(let j=4;j<8;j++) if(g.items[j].life>0 && touches(add(s.p,step),g.items[j].p,4)) {
            g.items[j].life=j==7?-cloneDelay(g.level):-6;used=1;break;
        }
        for(let m=0;m<MAX_BALLS && !used;m++) {
            let b=g.bots[m];
            if(!b.alive || b.power==5)continue;
            if(closest(sub(s.p,b.old),sub(step,sub(b.ball,b.old)))<=(R+4)*(R+4)) {
                damage(g,b,2,s);used=1;
                if(!g.count)return;
            }
        }
        if(used) {g.shots[i]=g.shots[--g.n];continue;}
        s.p=add(s.p,step);
        if(s.p.x<LEFT||s.p.x>WIDTH||s.p.y<TOP||s.p.y>FLOOR)
            g.shots[i]=g.shots[--g.n];
    }
}
