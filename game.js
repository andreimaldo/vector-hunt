const vec=(x=0,y=0)=>({x,y}), arr=(n,f=()=>0)=>Array.from({length:n},f), matrix=(m,n)=>arr(m,()=>arr(n));
const WIDTH=1200;
const HEIGHT=620;
const LEFT=420;
const SCALE=2;
const STEP=(1.0/120);
const R=16;
const CAP=256;
const PLAYER=280;
const AI=246;
const TOP=74;
const FLOOR=548;
const MAX_BALLS=5;
const BOOST=8;
const ITEMS=9;

function newBall(){return {ball:vec(),old:vec(),velocity:vec(),goal:vec(),history:matrix(32,24),prev:arr(24),damageCost:0,dash:0,dashWait:0,buff:0,think:0,cursor:0,used:0,hp:0,maxhp:0,power:0,contact:0,example:0,alive:0}}
function newGame(seed){return {player:vec(),face:vec(),pv:vec(),bots:arr(5,newBall),shots:[],items:arr(9,()=>({p:vec(),life:0})),boosts:0,store:arr(4),delay:arr(4),elapsed:0,respawn:0,n:0,weapon:0,wins:0,score:0,levelKills:0,tipKills:0,keys:0,started:0,paused:0,hit:0,level:0,count:0,clones:0,rng:seed}}
const units=[24,8,5,1], net={w:arr(3,()=>matrix(8,25)),delta:arr(3,()=>matrix(8,25)),a:matrix(4,24),flash:0,loss:0,updates:0,run:0};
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
/* Fully connected 24 . 8 . 5 . 1 value model. Each row ends in a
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
            net.w[l][j][i]=((seed>>>16)/65536.0-.5)*1.15;
        }
    net.run=1;
}
function predict(x) {
    for(let i=0;i<24;i++) net.a[0][i]=x[i];
    for(let l=0;l<3;l++) for(let j=0;j<units[l+1];j++) {
        let z=net.w[l][j][units[l]];
        for(let i=0;i<units[l];i++) z+=net.w[l][j][i]*net.a[l][i];
        net.a[l+1][j]=l==2?z:z/(1+magnitude(z));
    }
    return clamp(net.a[3][0],-1,1);
}
/* Online SGD on observed outcomes. Gather all gradients before changing
   weights. Softsign derivative is (1-abs(activation)) squared. */
function learn(x,target) {
    let d=matrix(4,24);
    predict(x);
    let err=target-net.a[3][0];
    net.loss+=.05*(magnitude(err)-net.loss);
    d[3][0]=clamp(err,-1,1)*.012;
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
    if(g.n<CAP) g.shots[g.n++]={p,v};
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
function difficulty(g){return (g.level-1.)/(g.level+9.);}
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
    b.dash=0; b.think=0;
}
function feedback(g,b,hit,next) {
    if(!b.example) return;
    let d=sq(sub(b.ball,vertex(g,0)));
    if(b.power!=5) for(let i=0;i<g.n;i++) {
        let q=sq(sub(b.ball,g.shots[i].p));
        if(q<d) d=q;
    }
    /* On-policy temporal difference learning with a discount of 0.965.
       The terminal penalty also reaches up to 32 recent decisions. */
    let safe=clamp((root(d)-95)/150,-1,1);
    let reward=.016+.012*safe-.025*b.prev[5]-b.damageCost;
    b.damageCost=0;
    if(hit) {
        let credit=1;
        for(let i=0;i<b.used;i++) {
            let past=b.history[(b.cursor+31-i)%32];
            learn(past,(1-credit)*predict(past)-credit);
            credit*=.91;
        }
    } else learn(b.prev,clamp(reward+.965*next,-1,1));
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
/* Evaluate movement headings. Roll out the motion of visible projectiles,
   and prefer accessible letter items if the ball lacks a power. */
function evade(g,b) {
    const skill=progressAt(g.level);
    const headings=8+Math.round(16*skill);
    const [cos,sin]=turnPairs[headings-8];
    let choice=arr(24),next=0;
    let u=vec(1,0),tip=vertex(g,0);
    let best=-1e9,threat=sq(sub(tip,b.ball));
    if(b.power!=5) for(let i=0;i<g.n;i++) {
        let q=closest(sub(g.shots[i].p,b.ball),mul(g.shots[i].v,.16));
        if(q<threat) threat=q;
    }
    /* Score both actions when the dash is available. */
    let ready=b.dashWait<=0 && b.power!=6;
    let urgency=clamp(1-root(threat)/115,0,1);
    for(let dash=0;dash<=ready;dash++) {
    u=vec(1,0);
        let speed=dash?dash_speed(g):(AI+54*difficulty(g))*(b.power==6?3:1);
        let horizon=dash?duration(g):b.power==6?.145:(.12+.20*skill);
        for(let k=0;k<headings;k++) {
            let v=mul(u,speed),p=add(b.ball,mul(v,horizon));
            let wall=sq(sub(bound(p,30),p));
            let future=add(tip,mul(g.pv,horizon*.18));
            let range=root(sq(sub(p,future))),clear=260*260,seek=0,density=0;
            for(let i=0;i<g.n;i++) {
                let s=g.shots[i];
                let q=closest(sub(s.p,b.ball),mul(sub(s.v,v),horizon));
                density+=clamp(1-q/22500,0,1);
                if((b.power!=5 || b.buff<horizon) && q<clear) clear=q;
            }
            for(let i=4;i<8;i++) if((!b.power || i==7) && g.items[i].life>0) {
                let q=1-root(sq(sub(g.items[i].p,p)))/310;
                if(i==7)q*=1.6;
                if(q>seek) seek=q;
            }
            let x=[clamp((range-155)/175,-1,1),clamp((root(clear)-90)/120,-1,1),
                clamp(1-wall/500,-1,1),seek,b.power?1:0,dash?1:0,
                g.pv.x/PLAYER,g.pv.y/PLAYER,g.face.x,g.face.y,
                density/(density+3),b.dashWait/recharge(g),
                b.maxhp?b.hp/b.maxhp:0,
                b.buff/(b.power==4?7:b.power==5?3:2),
                +(b.power==5),+ (b.power==6),0,0,0,0,0,0,0,0];
            /* The last eight inputs encode relative positions of other balls. */
            let idx=16;
            for(let m=0;m<MAX_BALLS;m++) if(g.bots[m]!=b) {
                if(g.bots[m].alive) {
                    let rel=sub(g.bots[m].ball,p);
                    x[idx]=rel.x/800; x[idx+1]=rel.y/500;
                }
                idx+=2;
            }
            let estimate=predict(x);
            let value=116*x[0]+127*x[1]+115*seek+(15+61*skill)*estimate-18*x[10]+dash*(95*urgency-35)-.42*wall+
                .035*dot(u,b.velocity)-.00049*sq(sub(p,vec(810,344)))+random01(g)*10;
            for(let m=0;m<MAX_BALLS;m++) if(g.bots[m].alive && g.bots[m]!=b)
                value-=85*clamp(1-sq(sub(p,g.bots[m].ball))/15000,0,1);
            let delta=sub(b.ball,g.player);
            value+=clamp(1-sq(delta)/95000,0,1)*magnitude(delta.x*u.y-delta.y*u.x)*.74;
            if(value>best) {
                best=value;b.goal=v;
                next=estimate;
                for(let i=0;i<24;i++) choice[i]=x[i];
            }
            u=vec(cos*u.x-sin*u.y,sin*u.x+cos*u.y);
        }
    }
    feedback(g,b,0,next);
    for(let i=0;i<24;i++) b.history[b.cursor][i]=b.prev[i]=choice[i];
    b.cursor=(b.cursor+1)%32;
    if(b.used<32)b.used++;
    let dash=choice[5]>0;
    if(dash) {b.dash=duration(g);b.dashWait=recharge(g);}
    b.example=1;predict(b.prev);
    b.think=dash?duration(g):.30-.21*skill;
}
function finish(g,b,reason) {
    feedback(g,b,1,0);b.alive=0;g.wins++;
    g.levelKills++;
    if(reason===1)g.tipKills++;
    if(--g.count==0){
        g.hit=reason;g.respawn=1.05;g.level++;
        const bonus=1+.25*g.tipKills/g.levelKills;
        g.score+=Math.round(1000*bonus/(g.levelKills*(1+g.elapsed/30)));
    }
}
function damage(g,b,reason) {
    if(reason==2 && b.power==5) return;
    if(reason==2 && b.hp>0) {
        b.damageCost=.23;
        if(--b.hp==0) {b.power=0;b.buff=0;}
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
function pickups(g,dt) {
    for(let i=1;i<ITEMS;i++) {
        let it=g.items[i];
        if(i==7 && !can_clone(g)){it.life=-.6;continue;}
        if(it.life<=0) {if((it.life+=dt)>=0)place(g,i);continue;}
        it.life-=dt;
        if(it.life<=0) {it.life=i==7?-.35:-1;continue;}
        if(player_touches(g,it.p)) {
            if(i==BOOST) {++g.boosts;it.life=-2.5;continue;}
            if(i<4)g.store[i]=16;
            it.life=i==7?-1.65:i<4?-4:-5;
            continue;
        }
        for(let j=0;j<MAX_BALLS;j++) {
            let b=g.bots[j];
            if(!b.alive || !touches(b.ball,it.p,R)) continue;
            if(i==7)clone_ball(g,b);
            else if(i>=4 && i!=BOOST) { if(b.power)continue;grant(g,b,i); }
            it.life=i==7?-1.65:(i<4||i==BOOST)?-2.4:-7;
            break;
        }
    }
}
function update(g,dt) {
    if(g.paused || !g.started || g.expired) return;
    const active=g.respawn<=0;
    simulate(g,dt);
    // Resolve all collisions on the final tick before calling time.
    if(active && ++g.ticks>=levelTicks(g.level) && !g.hit)g.expired=true;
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
    tick_weapons(g,dt);
    pickups(g,dt);
    let tip=vertex(g,0);
    fire(g);
    for(let m=0;m<MAX_BALLS;m++) {
        let b=g.bots[m];if(!b.alive)continue;
        let old=b.old=b.ball;
    b.dashWait=clamp(b.dashWait-dt,0,4);
    if(b.power && (b.buff-=dt)<=0) {
        if(b.power==6) b.velocity=mul(b.velocity,1./3);
        b.power=b.hp=0;b.buff=0;b.think=0;
    }
    if((b.think-=dt)<=0) evade(g,b);
    if(b.dash>0 || b.power==6) b.velocity=b.goal;
    else b.velocity=add(b.velocity,mul(sub(b.goal,b.velocity),dt*12));
    let travelVelocity=b.velocity;
    let travel=dt;
    if(b.dash>0) {
        if(b.dash<dt) travel=b.dash;
        b.dash=clamp(b.dash-dt,0,duration(g));
        if(!b.dash) {b.think=0;b.velocity=mul(b.goal,AI/dash_speed(g));}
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
            g.items[j].life=j==7?-1.65:-6;used=1;break;
        }
        for(let m=0;m<MAX_BALLS && !used;m++) {
            let b=g.bots[m];
            if(!b.alive || b.power==5)continue;
            if(closest(sub(s.p,b.old),sub(step,sub(b.ball,b.old)))<=(R+4)*(R+4)) {
                damage(g,b,2);used=1;
                if(!g.count)return;
            }
        }
        if(used) {g.shots[i]=g.shots[--g.n];continue;}
        s.p=add(s.p,step);
        if(s.p.x<LEFT||s.p.x>WIDTH||s.p.y<TOP||s.p.y>FLOOR)
            g.shots[i]=g.shots[--g.n];
    }
}
