// BunnyHeist: the silly part. Dares, the one goal of the moment, funny lines, titles.
// Loads after core.js and before ui.js. No drawing, no DOM. It only ever reads W and views: everything it remembers is in here.
//
// MH.fun.dares(W,seed) -> [{id,t,coins,n,of,done,failed}] x3 (easy, medium, hard). The same objects are updated by tick.
//   tick(W,dt)        after every MH.core.step
//   events(W,list)    W.events before they are drained
//   goal(W)           -> {t,sub,at:{x,z,y}|null,icon}    solo
//   teamGoal(view)    -> the same for a view made by MH.party.apply
//   exit(view)        -> {x,z,y,chute,n}|null: where a thief should go with the loot now, the van or a garbage chute
//   keeper(view)      -> the nearest guard with a key whom this thief can see, or null
//   line(kind,seed)   -> a short funny line. Seeds that count up (1,2,3...) never repeat a line until all were used
//   awards(results)   -> [{pid,title,why}]    rank(result) -> title
// Icon names used in goals are in MH.fun.ICONS.
window.MH=window.MH||{};
(function(){
'use strict';
const C=()=>MH.core||{},TAU=Math.PI*2,NB=[[1,0],[-1,0],[0,1],[0,-1]];
const num=v=>typeof v=='number'&&v===v&&Math.abs(v)<1e9,dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const adiff=(a,b)=>{let d=(b-a)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d};
const fl=Math.floor,arr=a=>Array.isArray(a)?a:[],s=(n,w)=>n==1?`1 ${w}`:`${n} ${w}s`;
const at=(W,x,z)=>W.R&&W.R[z]&&W.R[z][x]||'#';
const hash=v=>{let h=2166136261;for(const c of String(v))h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>13;h=Math.imul(h,0x5bd1e995);return(h^h>>>15)>>>0};
const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

// ---------- finding the way ----------
// Steps from a place to every tile, as an array (-1 = cannot get there). open: locked doors count as open.
function field(W,p,open){
  const w=W.w,h=W.h,f=new Int16Array(w*h).fill(-1),V=open&&!W._open?Object.create(W,{_open:{value:true}}):W,go=C().walkable,q=[],a=fl(p.x)+fl(p.z)*w;
  if(!(a>=0&&a<f.length)||!go)return f;f[a]=0;q.push(a);
  for(let i=0;i<q.length;i++){const c=q[i],x=c%w,z=c/w|0;for(const [dx,dz] of NB){const X=x+dx,Z=z+dz,k=X+Z*w;if(X>=0&&Z>=0&&X<w&&Z<h&&f[k]<0&&go(V,x,z,dx,dz)){f[k]=f[c]+1;q.push(k)}}}
  return f}
function steps(W,f,o){ // steps to where you stand to use o, or Infinity
  const x=fl(o.x),z=fl(o.z),w=W.w,g=(X,Z)=>X>=0&&Z>=0&&X<w&&Z<W.h&&f[X+Z*w]>=0?f[X+Z*w]:Infinity;let b=g(x,z);
  if(o.k=='f')return g(x+(o.nx||0),z+(o.nz||0));
  for(const [dx,dz] of NB){const d=g(x+dx,z+dz);if(d<b&&!C().edgeBlocked(W,x,z,dx,dz))b=d}
  return b}
const front=l=>l.k=='f'?{x:l.x+(l.nx||0)*.55,z:l.z+(l.nz||0)*.55,y:l.y}:{x:l.x,z:l.z,y:l.y};
const spot=o=>o?{x:o.x,z:o.z,y:o.y}:null;
const centre=o=>({x:o.x,z:o.z,y:o.y,o}); // W.stalls already hold the middle of each cubicle, which may lie on a line between tiles

// ---------- reading W ----------
const loot=W=>arr(W.loot),prizeOf=W=>loot(W).find(l=>l.prize);
const bagOf=W=>Array.isArray(W.p.bag)?W.p.bag:W.van?loot(W).filter(l=>l.got&&!l.van).map(l=>l.id):[];
const capOf=W=>num(W.p.cap)?W.p.cap:num(W.cap)?W.cap:3+(W.up&&W.up.bag||0);
const owls=W=>arr(W.gs).filter(o=>o.kind=='owl');
const canDraw=W=>!!(W.van&&arr(W.stalls).length); // photo, cubicle, sketch
const needsPhoto=(W,l)=>!!l.master&&canDraw(W);
const level=(W,a,b)=>Math.abs(C().floorY(W,a.x,a.z)-C().floorY(W,b.x,b.z))<.7;
const watched=W=>owls(W).some(o=>o.st=='chase'||C().sees(W,o,W.p));

// ================= DARES =================
// lv: 1 easy, 2 medium, 3 hard. fam: two dares of one family never come together. vs: families it does not go with.
// can(W,I): is it possible on this map? step(W,d,S,dt): d.v is the exact count, S what happened just now.
const NOW=W=>W.p.pose||W.job||W.crack||W.p.stall;
const left=(W,I,f)=>loot(W).filter(l=>!l.got&&I.ok(l)&&(!f||f(l))).length;
const clock=t=>`${fl(t/60)}:${String(Math.round(t%60)).padStart(2,'0')}`;
const limit=W=>Math.ceil(((W.L&&W.L.par)||300)/30)*30;
const nearTruck=W=>dist(W.p,W.truck)<3.6;
const DARES=[
 {id:'hops',lv:1,fam:['jump'],of:20,t:'Jump 20 times. You are a bunny',can:()=>!!C().jump,step(W,d,S){d.v+=S.jump}},
 {id:'zoomies',lv:1,fam:['slow'],of:5,t:'Run in 5 little circles, very fast',can:()=>1,step(W,d,S){const p=W.p;
   if(!d.o||dist(d.o,p)>2.4){d.o={x:p.x,z:p.z};d.a=0}if(p.speed>1.5&&!p.sneak)d.a+=S.turn;if(Math.abs(d.a)>=TAU){d.v++;d.a=0;d.o={x:p.x,z:p.z}}}},
 {id:'nap',lv:1,fam:['slow','rest'],of:15,t:'Do nothing at all for 15 seconds',can:()=>1,step(W,d,S,dt){if(W.p.speed>.1)d.go=1;if(d.go&&W.p.speed<.1&&!W.p.air&&!NOW(W))d.v+=dt;else d.v=0}},
 {id:'tiptoe',lv:1,fam:['slow'],of:30,t:'Tiptoe 30 steps like a ballet bunny',can:()=>1,step(W,d,S){if(W.p.sneak&&!W.p.air)d.v+=S.moved}},
 {id:'tourist',lv:1,fam:['slow','look'],of:4,t:'Admire 4 pieces up close, 3 seconds each',can:(W,I)=>left(W,I)>=5,step(W,d,S,dt,I){d.s=d.s||{};
   let l=null;if(W.p.speed<.3&&!NOW(W)){let bd=1.9;for(const q of loot(W))if(!q.got&&!(d.s[q.id]>=3)){const c=dist(front(q),W.p);if(c<bd&&(q.k!='f'||(W.p.x-q.x)*q.nx+(W.p.z-q.z)*q.nz>0)&&level(W,front(q),W.p)){bd=c;l=q}}}
   if(l&&(d.s[l.id]=(d.s[l.id]||0)+dt)>=3)d.v++;if(S.got.length&&left(W,I,q=>!(d.s[q.id]>=3))<d.of-d.v)d.fail=1}},
 {id:'stare',lv:1,fam:['slow','look'],of:8,t:'Stare at the prize for 8 seconds. No touching',can:(W,I)=>left(W,I,l=>l.prize)>0,step(W,d,S,dt){const l=prizeOf(W);
   if(l.got)d.fail=1;else if(W.p.speed<.3&&!NOW(W)&&dist(front(l),W.p)<2.3&&level(W,front(l),W.p))d.v+=dt}},
 {id:'statues',lv:1,fam:['slow','pose'],of:4,t:'Pose on 4 different stands. Work it',can:(W,I)=>I.stands.length>=5,step(W,d){const o=W.p.pose&&W.p.on;if(!o)return;d.s=d.s||[];const k=o.x+','+o.z;if(!d.s.includes(k)){d.s.push(k);d.v++}}},
 {id:'snack',lv:1,fam:['slow','truck'],of:10,t:'Smell the food truck for 10 seconds',can:W=>!!(W.truck&&W.van),step(W,d,S,dt){if(W.p.speed<1&&nearTruck(W))d.v+=dt}},
 {id:'toilet',lv:1,fam:['slow','rest'],of:15,t:'Sit in a closed cubicle for 15 seconds. Peace',can:W=>canDraw(W),step(W,d,S,dt){if(W.p.stall)d.v+=dt}},

 {id:'statue10',lv:2,fam:['slow','pose'],of:10,t:'Be a statue for 10 seconds, 3 steps from a warden',can:(W,I)=>I.stands.some(o=>I.walks(q=>dist(q,o)<2.6&&level(W,q,o))),
   step(W,d,S,dt){if(W.p.pose&&W.p.cover!==false&&owls(W).some(o=>o.st!='chase'&&dist(o,W.p)<3.2&&level(W,o,W.p)))d.v+=dt}},
 {id:'trinket',lv:2,fam:['trick'],of:1,t:'Fool a warden with a thrown trinket',can:W=>W.throwN>0&&owls(W).length>0,step(W,d,S){
   if(S.clink)d.w=.25;if(d.w>0){d.w-=S.dt;if(S.alert)d.v=1}else if(!W.throwN&&!arr(W.thrown).length)d.fail=1}},
 {id:'happy',lv:2,fam:['jump'],of:3,t:'Steal, then do a happy jump. 3 times',can:(W,I)=>!!C().jump&&left(W,I)>=4,step(W,d,S,dt,I){if(S.got.length)d.w=4;
   if(d.w>0&&!W.job){if(S.jump){d.v++;d.w=0}else d.w-=dt}else if(!(d.w>0)&&left(W,I)<d.of-d.v)d.fail=1}},
 {id:'vases',lv:2,fam:['order'],of:2,t:'Steal 2 vases before anything else',can:(W,I)=>left(W,I,l=>l.k=='v'&&!l.prize&&!l.master)>=2,step(W,d,S){for(const l of S.got)if(l.k=='v')d.v++;else if(d.v<d.of)d.fail=1}},
 {id:'mix',lv:2,fam:['order'],of:3,t:'Steal one painting, one vase and one statue',can:(W,I)=>'fvs'.split('').every(k=>left(W,I,l=>l.k==k)),step(W,d){d.v='fvs'.split('').filter(k=>loot(W).some(l=>l.got&&l.k==k)).length}},
 {id:'beam',lv:2,fam:['jump'],of:1,t:'Jump over a light beam like a cow over the moon',can:(W,I)=>!!C().jump&&arr(W.las).some(l=>!l.steady&&I.ok({x:(l.x1+l.x2)/2,z:(l.z1+l.z2)/2})),step(W,d,S){const p=W.p;d.s=d.s||[];
   arr(W.las).forEach((l,i)=>{const vx=l.x2-l.x1,vz=l.z2-l.z1,k=((p.x-l.x1)*vx+(p.z-l.z1)*vz)/(vx*vx+vz*vz),side=(p.x-l.x1)*vz-(p.z-l.z1)*vx>0?1:-1;
    if(d.s[i]&&side!=d.s[i]&&l.on&&p.air>.3&&k>0&&k<1&&Math.abs(l.y-p.y)<.9)d.v=1;d.s[i]=side})}},
 {id:'safe',lv:2,fam:['safe'],of:1,t:'Crack the safe without one slip',can:(W,I)=>left(W,I,l=>l.k=='S')>0,step(W,d,S,dt,I){const c=W.crack;
   if(c){if(d.c==c.id&&c.i<d.i)d.slip=1;d.c=c.id;d.i=c.i}else d.c=undefined;
   if(d.slip){d.slip=0;(d.bad=d.bad||[]).push(d.c)}if(S.got.some(l=>l.k=='S'&&!arr(d.bad).includes(l.id)))d.v=1;else if(!left(W,I,l=>l.k=='S'&&!arr(d.bad).includes(l.id)))d.fail=1},
   event(W,d,e){if(e.type=='sfx'&&e.name=='miss'&&W.crack)d.slip=1}},
 {id:'chase',lv:2,fam:['loud'],of:1,t:'Make a warden chase you, then lose him',can:W=>owls(W).length>0,step(W,d,S,dt){if(S.chase){d.on=1;d.w=1}else if(d.on&&(d.w-=dt)<=0)d.v=1}},
 {id:'bag',lv:2,fam:['bag'],of:3,t:'Carry 3 stolen pieces at once',can:(W,I)=>!!W.van&&capOf(W)>=3&&left(W,I)>=4,step(W,d,S,dt,I){d.v=bagOf(W).length;if(d.v+left(W,I)<d.of)d.fail=1}},
 {id:'quiet',lv:2,fam:['bag'],of:3,t:'Throw 3 pieces in the van with nobody watching',can:(W,I)=>!!W.van&&left(W,I)>=5,step(W,d,S,dt,I){if(S.van&&!watched(W))d.v+=S.van;if(bagOf(W).length+left(W,I)<d.of-d.v)d.fail=1}},
 {id:'cheeky',lv:2,fam:['slow','truck'],of:5,t:'Wait at the food truck with stolen art, 5 seconds',can:(W,I)=>!!(W.truck&&W.van)&&left(W,I)>=2,step(W,d,S,dt,I){if(!bagOf(W).length){if(!left(W,I))d.fail=1}else if(W.p.speed<1&&nearTruck(W))d.v+=dt}},
 {id:'tv',lv:2,fam:['slow'],of:2,t:'Be on TV: stand still by a red camera, 2 seconds',can:W=>arr(W.cctv).length>0&&!(W.phoner<0)&&owls(W).length>0,step(W,d,S,dt){const p=W.p;if(p.speed<.1&&!p.air&&!p.stall&&W.cctv.some(c=>c.live&&dist(c,p)<7&&C().clear(W,p,c,false)))d.v+=dt}},
 {id:'artist',lv:2,fam:['draw'],of:1,t:'Make a great sketch, 8 out of 10 or better',can:(W,I)=>canDraw(W)&&left(W,I,l=>l.master)>0,step(W,d,S,dt,I){if(W.sketch&&W.sketch.score>=.795)d.v=1;else if(!W.sketch&&!left(W,I,l=>l.master))d.fail=1}},
 {id:'heavy',lv:2,fam:['end'],vs:['jump'],of:1,t:'Finish the job without one jump',can:()=>!!C().jump,step(W,d,S){if(S.jump)d.fail=1;else if(S.won)d.v=1}},

 {id:'boo',lv:3,fam:['jump','loud'],of:1,t:'Jump right behind a warden',can:W=>!!C().jump&&owls(W).length>0,step(W,d,S){if(S.jump&&owls(W).some(o=>o.st!='chase'&&dist(o,W.p)<2.1&&Math.abs(adiff(o.a,Math.atan2(W.p.z-o.z,W.p.x-o.x)))>1.4&&level(W,o,W.p)))d.v=1}},
 {id:'shadow',lv:3,fam:['trick'],of:6,t:'Walk behind a warden like his shadow, 6 seconds',can:(W,I)=>owls(W).some(o=>arr(o.r).length>1),step(W,d,S,dt){const p=W.p;
   if(p.speed>.2&&owls(W).some(o=>o.st!='chase'&&o.speed>.2&&dist(o,p)<3.2&&Math.abs(adiff(o.a,Math.atan2(p.z-o.z,p.x-o.x)))>1.3&&level(W,o,p)&&C().clear(W,o,p)))d.v+=dt}},
 {id:'nod',lv:3,fam:['draw'],of:1,t:'Make a fake so good that a warden nods at it',can:(W,I)=>!!MH.games&&loot(W).some(l=>!l.got&&!l.prize&&I.ok(l)&&I.spots(l)),step(W,d){if(owls(W).some(o=>o.react&&o.react.kind=='nod'))d.v=1},event(W,d,e){if(e.type=='react'&&e.kind=='nod')d.v=1}},
 {id:'ghost',lv:3,fam:['end'],vs:['loud'],of:1,t:'Finish the job and never be spotted',can:W=>!W.seen,step(W,d,S){if(W.seen>0)d.fail=1;else if(S.won)d.v=1}},
 {id:'fast',lv:3,fam:['end'],vs:['slow'],of:1,t:W=>`Finish the job before ${clock(limit(W))}. Zoom`,can:W=>W.t<5,step(W,d,S){if(W.t-(W.drawT||0)>limit(W))d.fail=1; /* drawing takes no time */else if(S.won)d.v=1}},
 {id:'smoke',lv:3,fam:['end'],of:1,t:W=>W.van?'Get away from inside your own smoke. So cool':'Climb out from inside your own smoke. So cool',can:W=>W.smokeN>0,step(W,d,S){const c=arr(W.clouds);if(S.won&&c.some(q=>dist(q,W.p)<2.2))d.v=1;else if(!W.smokeN&&!c.length)d.fail=1}},
 {id:'ugly',lv:3,fam:['end','draw'],of:2,t:'Leave a terrible copy, then get away with it',can:(W,I)=>!!MH.games&&left(W,I,l=>l.k=='f'&&!needsPhoto(W,l))>1,step(W,d,S){
   d.v=loot(W).some(l=>l.k=='f'&&l.got&&l.fake&&l.fake.score<.4)?1:0;if(d.v&&S.won)d.v=2}},
 {id:'potato',lv:3,fam:['end','draw'],of:2,t:'Swap a masterpiece for a terrible sketch and get away',can:(W,I)=>canDraw(W)&&left(W,I,l=>l.master)>0,step(W,d,S,dt,I){
   d.v=loot(W).some(l=>l.master&&l.got&&l.fake&&l.fake.score<.4)?1:0;if(d.v){if(S.won)d.v=2}else if(!left(W,I,l=>l.master))d.fail=1}}
];
const COINS=[0,40,80,140],FRESH=['snack','toilet','quiet','bag','cheeky','tv','artist','potato']; // the new toys come up more often
const clash=(a,b)=>a.fam.some(f=>b.fam.includes(f)||arr(b.vs).includes(f))||arr(a.vs).some(f=>b.fam.includes(f));
const MEM=new WeakMap(),mem=o=>{let m=MEM.get(o);if(!m)MEM.set(o,m={});return m};

const survey=W=>mem(W).I||(mem(W).I=look(W));
function look(W){ // what the map offers. Worked out once a job
  const f=field(W,W.p,true),ok=o=>steps(W,f,o)<Infinity;let path=null;
  const beats=()=>{if(path)return path;path=[]; // the tiles the wardens walk, with their direction
    for(const o of owls(W)){const r=arr(o.r);if(r.length<2){path.push({x:o.x,z:o.z,a:o.a,o});continue}
      r.forEach((e,i)=>{const b=r[(i+1)%r.length],g=field(W,{x:b[0]+.5,z:b[1]+.5}),w=W.w;let c=e[0]+e[1]*w;
        for(let n=0;g[c]>0&&n<200;n++){const x=c%w,z=c/w|0;let k=-1;for(const [dx,dz] of NB){const m=c+dx+dz*w;if(g[m]==g[c]-1&&C().walkable(W,x,z,dx,dz)){k=m;path.push({x:x+.5,z:z+.5,a:Math.atan2(dz,dx),o});break}}if(k<0)break;c=k}})}
    return path};
  return{ok,stands:arr(W.plinths).filter(ok),walks:t=>beats().some(t),
    spots:l=>{const q=front(l);return beats().some(b=>{const d=dist(b,q);return d>.5&&d<Math.min(b.o.range||0,5)-.4&&Math.abs(adiff(b.a,Math.atan2(l.z-b.z,l.x-b.x)))<.5&&(l.k!='f'||(b.x-q.x)*l.nx+(b.z-q.z)*l.nz>.3)&&C().clear(W,b,q)})}}}

function dares(W,seed){
  if(!W||!W.p||!W.R)return[];
  const r=rng(hash('dare'+seed+':'+W.i)),I=survey(W),got=[],can=new Map(),able=d=>{if(!can.has(d))can.set(d,!!d.can(W,I));return can.get(d)};
  for(const lv of [1,2,3]){let pool=[];
    for(const want of [lv,2,1,3]){pool=DARES.filter(d=>d.lv==want&&!got.includes(d)&&!got.some(g=>clash(g,d)));while(pool.length){ // draw until one is possible here
        const w=pool.map(d=>W.van&&FRESH.includes(d.id)?2:1);let x=r()*w.reduce((a,b)=>a+b,0),i=0;while(i<w.length-1&&(x-=w[i])>0)i++;
        const d=pool.splice(i,1)[0];if(able(d)){got.push(d);pool=null;break}}if(!pool)break}}
  const list=got.map(d=>({id:d.id,t:typeof d.t=='function'?d.t(W):d.t,coins:COINS[d.lv],n:0,of:d.of,done:false,failed:false}));
  track(W,I,got.map((def,i)=>({def,pub:list[i],d:{v:0,of:def.of}})));return list}
function track(W,I,run){const p=W.p;Object.assign(mem(W),{I,run,was:{x:p.x,z:p.z,a:p.a,air:p.air||0,got:new Set(loot(W).filter(l=>l.got).map(l=>l.id)),van:0,thrown:arr(W.thrown).length,st:{}}});mem(W).was.van=vanCount(W)}
const vanCount=W=>num(W.vanN)?W.vanN:loot(W).reduce((n,l)=>n+(l.van?1:0),0);
const S={dt:0,jump:0,moved:0,turn:0,got:[],van:0,clink:false,alert:false,chase:false,won:false};
function tick(W,dt){
  const m=W&&MEM.get(W);if(!m||!m.run)return;dt=num(dt)?Math.max(0,Math.min(dt,.25)):0;
  const p=W.p,b=m.was,air=p.air||0;S.dt=dt;S.jump=(air>0||p.vy>0)&&!b.air?1:0;b.air=air>0||p.vy>0?1:0;
  const mv=Math.hypot(p.x-b.x,p.z-b.z);S.moved=mv<1?mv:0;S.turn=adiff(b.a,p.a);b.x=p.x;b.z=p.z;b.a=p.a;
  if(S.got.length)S.got=[];for(const l of loot(W))if(l.got&&!b.got.has(l.id)){b.got.add(l.id);S.got.push(l)}
  const v=vanCount(W);S.van=Math.max(0,v-b.van);b.van=v;const n=arr(W.thrown).length;S.clink=n<b.thrown;b.thrown=n;
  S.alert=S.chase=false;for(const o of arr(W.gs)){if(o.st=='chase')S.chase=true;if(o.st=='look'&&b.st[o.id]=='patrol')S.alert=true;b.st[o.id]=o.st}
  S.won=W.status=='won';const over=S.won||W.status=='caught';
  for(const r of m.run){const u=r.pub,d=r.d;if(u.done||u.failed)continue;r.def.step(W,d,S,dt,m.I);settle(u,d);if(over&&!u.done)u.failed=true}}
function settle(u,d){if(d.v>=u.of-1e-6){u.done=true;u.n=u.of}else{u.n=Math.max(0,fl(d.v+1e-6));if(d.fail)u.failed=true}}
function events(W,list){const m=W&&MEM.get(W);if(!m||!m.run||!Array.isArray(list))return;
  for(const r of m.run)if(r.def.event&&!r.pub.done&&!r.pub.failed){for(const e of list)if(e)r.def.event(W,r.d,e);if(r.d.v>=r.pub.of)settle(r.pub,r.d)}}

// ================= THE GOAL OF THE MOMENT =================
const ICONS=['bolt','dance','art','bag','blend','camera','clock','door','eye1','friend','hostage','bin','key','pencil','rope','run','safe','star','swap','van','whistle'];
const G=(t,sub,at,icon)=>({t,sub:sub||'',at:at||null,icon});
function fieldNow(W,p){ // refreshed when you change tile or a door opens
  const m=mem(W),k=fl(p.x)+fl(p.z)*W.w;if(m.fk!==k||m.fo!==!!W._open){m.fk=k;m.fo=!!W._open;m.f=field(W,p)}return m.f}
function nearest(W,p,list,slot){ // the nearest by foot; it only changes its mind when another is clearly nearer
  const f=fieldNow(W,p),m=mem(W);let b=null,bd=Infinity,o=null,od=Infinity;for(const q of list){const d=steps(W,f,q);if(d<bd){bd=d;b=q}if(q===m[slot]){o=q;od=d}}
  if(o&&od<=bd+3){b=o;bd=od}m[slot]=b;return b?{o:b,d:bd}:null}
// The ways out: the van and, in the big museums, the garbage chutes. The nearest one by foot, but not one with a guard next to it if there is another.
function wayOut(W,p,van,cops){const l=arr(W.chutes),a=(van?[van]:[]).concat(l);if(!a.length)return null;let b=a;
  if(l.length&&cops){const m=mem(W),shy=m.shy=m.shy||new Set();for(const o of a){const d=Math.min(99,...cops.map(g=>dist(g,o)));if(d<4)shy.add(o);else if(d>8)shy.delete(o)}b=a.filter(o=>!shy.has(o));if(!b.length)b=a}
  const n=l.length&&nearest(W,p,b,'way'),o=n?n.o:b[0];return{x:o.x,z:o.z,y:o.y,chute:o!==van,n:o.n||'',shy:b.length<a.length}}
const short=n=>{n=String(n||'it');return n.length>30?'the big one':n};
const JOB={photo:['Hold still. Take the photo','Say cheese, painting','camera'],sketch:['Draw it from your photo','No hurry. Press Done when you like it','pencil'],cut:['Cut it out, then hang your sketch','Slow and steady','swap'],
  grab:['Take it off the wall','Gently, gently','art'],copy:['Paint a quick copy','Close enough is good enough','pencil'],take:['Take it quietly','Shhh','art'],mould:['Squeeze the clay','Make it look like the real one','pencil'],wires:['Snip the wires','Not when it sparks!','bolt'],fuses:['Put the fuses in','Round goes in round','bolt'],jail:['Break out of jail','Really hard. Stay calm','key'],
  cuff:['Cuff the thief','Be faster than them','key'],slip:['Slip out of the cuffs','Before both cuffs are shut','run']};
const jobGoal=(j,o)=>{const q=JOB[j.step]||JOB.take;return G(q[0],q[1],o,q[2])};

function goal(W){
  if(!W||!W.p)return G('','',null,'star');
  if(W.status=='won')return G('You did it!','Hop home. Act normal','','star');if(W.status=='caught')return G('Caught!','Try again. The art is still there','','eye1');
  const p=W.p,L=loot(W),prize=prizeOf(W),bag=bagOf(W),van=W.van||null,done=!prize||(van?prize.van:prize.got);
  const out=spot(W.ex)||spot(van),chased=arr(W.gs).some(o=>o.st=='chase'),find=id=>L.find(l=>l.id===id);
  const more=L.filter(l=>!l.got&&l!==prize).length,extra=more?`Or stay for ${s(more,'more piece')}`:'You took everything. Wow';
  const way=van?wayOut(W,p,W.ex||van):null,down=way&&way.chute,wat=way?spot(way):out,wic=down?'bin':'van';
  const leave=van?(bag.length?G(down?'Throw it all down the chute':'Throw it all in the van',down?'Then slide out':'Then drive off',wat,wic):G(down?'Slide out!':'Drive off!',extra,wat,wic)):G('Climb the rope',extra,out,'rope');
  // trouble first
  if(chased){if(p.pose)return G('Jump down and run!','He knows you are not a statue',null,'run');
    if(done&&!(van&&bag.length&&dist(p,wat)>8)){leave.sub='Run! He is right behind you';return leave}
    return G('Run! Get out of sight',W.smokeN?'Smoke helps a lot':'Turn corners. Do not stop',null,'run')}
  if(p.stall&&p.cover!==false&&arr(W.gs).some(o=>o.knock>0&&o.st=='look'&&dist(o,p)<2.5))return G(W.job?'Stop drawing! Sit still':'Sit very still','Somebody is knocking',null,'door');
  if(p.held=='carried'&&C().wiggle)return G('Wiggle free!','Before you are in jail',null,'run');
  if(p.held&&p.held!='cell')return G('Caught!','Off to jail you go',null,'eye1');
  if(p.held&&!W.job)return G('Break out of jail',W.arrest&&W.arrest.tries?W.arrest.tries==1?'Your last try':`${W.arrest.tries} tries left`:'',null,'key');
  if(W.job){const l=find(W.job.id);return jobGoal(W.job,/^(jail|wires|fuses|mould)$/.test(W.job.step)?null:l&&W.job.step!='sketch'?front(l):spot(p))}
  if(W.crack)return G('Crack the safe','Press when the needle hits the mark',spot(find(W.crack.id)),'safe');
  if(p.pose){if(p.cover===false&&arr(W.gs).some(o=>o.st!='patrol'))return G('Jump down and go!','They saw you climb up',null,'run');
    if(owls(W).some(o=>dist(o,p)<7&&level(W,o,p)))return G('Hold still','You are a statue. Do not sneeze',null,'blend')}
  const ph=W.photo!==null&&W.photo!==undefined?find(W.photo):null,sk=W.sketch?find(W.sketch.id):null,photo=ph&&!ph.got&&canDraw(W)?ph:null,sketch=sk&&!sk.got?sk:null;
  if(p.stall){const c=num(p.stall.x)?spot(centre(p.stall)):spot(p);return photo?G('Sketch it','The door is shut. Take your time',c,'pencil'):G('Open the door',sketch?'Then swap the painting for your sketch':'Look left, look right, go',c,'door')}
  if(done)return leave;
  const full=van&&bag.length>=capOf(W),load=van&&bag.length?`Bag: ${bag.length} of ${capOf(W)}`:'';
  if(van&&bag.includes(prize.id))return G(down?'Throw the prize down the chute':'Take the prize to the van','Everybody act normal',wat,wic);
  if(full)return G(down?'Throw your loot down the chute':'Take your bag to the van','Your bag is full',wat,wic);
  if(sketch)return G('Swap it for your sketch',short(sketch.n),front(sketch),'swap');
  if(photo){const free=arr(W.stalls).filter(c=>!c.shut),c=nearest(W,p,(free.length?free:W.stalls).map((q,i)=>stallAt(W,q)),'stall');if(c)return G('Find a toilet cubicle','Shut the door and sketch your photo',spot(c.o),'door')}
  // what to steal next: something easy, then a masterpiece, then the prize. Whatever is close enough jumps the queue
  const open=L.filter(l=>!l.got&&!l.prize&&!l.tape&&!(l.shut>0)&&!l.back&&!l.left),any=L.some(l=>l.got),to=nearest(W,p,[prize],'pz');let pick=null,why='';
  if(!any)pick=nearest(W,p,open.filter(l=>!needsPhoto(W,l)),'first'),why='Start small. '+'Any piece will do';
  else if(canDraw(W)&&!L.some(l=>l.master&&l.got))pick=nearest(W,p,open.filter(l=>l.master),'master'),why='This one needs a photo first';
  if(pick&&to&&to.d<Math.min(8,pick.d))pick=null;
  if(pick){const l=pick.o;return needsPhoto(W,l)?G('Take a photo of a masterpiece',load||why,front(l),'camera'):G('Steal something',why,front(l),'art')}
  if(!to){ // the prize is behind a lock
    if(!W.key&&W.keyAt)return G('Find the key','The prize is behind a locked door',spot(W.keyAt),'key');
    const d=!W._open&&nearest(W,p,arr(W.doors).filter(d=>!d.open),'door');if(d&&W.key)return G('Open the locked door','You have the key',spot(d.o),'door')}
  if(needsPhoto(W,prize))return G('Take a photo of the prize',short(prize.n),front(prize),'camera');
  return prize.k=='S'?G('Crack the big safe',load||short(prize.n),front(prize),'safe'):G('Steal the prize',load||short(prize.n),front(prize),'star')}
function stallAt(W,q){const m=mem(q);return m.at||(m.at=centre(q))}

const SCARF=['teal','coral','yellow','blue'];
const P_WHO=w=>num(w)?arr(MH.party&&MH.party.WHO)[w]:w,WHO=v=>{const c=arr(MH.CAST).find(c=>c.id==v);return c?c.name:null};
// the nearest guard with a key on the belt, if this thief can see one; and the spot behind that guard's back
const caught=t=>t.state=='locked'||t.state=='prison',behind=g=>({x:g.x-Math.cos(g.a)*.8,z:g.z-Math.sin(g.a)*.8,y:g.y});
function keeper(view){const m=view.me;return m.key||!C().clear?null:arr(view.ents).filter(e=>e.sgt&&e.key!==0&&dist(e,m)<20&&C().clear(view.W,m,e,false)).sort((a,b)=>dist(a,m)-dist(b,m))[0]||null}
function teamGoal(view){
  const m=view&&view.me,W=view&&view.W;if(!m||!W)return G('','',null,'star');
  if(view.over){const r=view.results,w=r&&r.winner;return w?G((w=='thieves')==(m.role=='thief')?'Your team won!':'Your team lost','That was silly. Again?',null,'star'):G('Round over','',null,'star')}
  if(m.job&&/^(cuff|slip)$/.test(m.job.step))return jobGoal(m.job,null);
  if(m.prison)return G('Wait for a friend','A friend with a key can let you out',null,'friend');
  const L=arr(view.loot),p=m,c=view.cup,hurry=num(view.left)&&view.left<45,van=view.van||W.van||null,drop=W.ex&&van&&dist(W.ex,van)<5?W.ex:van;
  if(m.stun>0)return G('Oops. Wrong bunny','Everybody is laughing. Wait a moment',null,'clock');
  if(m.role=='sergeant'){
    if(m.hold)return m.hold.type=='knock'?G('Knock knock','Who is in there?',null,'door'):G('Hold still and look','Is it real?',null,'eye1');
    if(m.phone!==null&&m.phone!==undefined)return G(m.desk?'Watch the big screens':'Watch the rooms','Look for a bunny who runs or jumps',null,'camera');
    if(num(m.load))return G('Throw them in jail',m.loadWig>.45?'They are wiggling! Hurry':m.loadLeft<15?`Quick! Free again in ${Math.ceil(m.loadLeft)} s`:'Before they wriggle free',spot(c),'key');
    if(m.job)return jobGoal(m.job,null);
    if(view.power&&view.power.on===false)return G('Fix the power',num(view.power.t)?`Or wait ${Math.ceil(view.power.t)} s in the dark`:'Follow the arrow',spot(view.power),'bolt');
    const al=arr(view.alerts).slice().sort((a,b)=>a.t-b.t)[0];
    const ck=String(m.checks||''),caught=arr(view.roster).filter(r=>r.kind=='locked'||r.kind=='prison').length;
    if(view.thieves&&caught>=view.thieves)return G(view.jail?'Guard the jail':'Guard the broom cupboard',num(view.last)?`Only ${Math.ceil(num(view.left)?Math.min(view.last,view.left):view.last)} seconds more`:'All thieves are inside. Keep it that way',spot(c),'eye1');
    if(al)return G('Somebody made a mistake','Look inside the red circle',{x:al.x,z:al.z},'run');
    const gap=nearest(W,p,L.filter((l,i)=>l.look=='empty'&&ck[i]!='F'&&!l.tape),'gap');if(gap)return G('Check the empty frame','Somebody was here',front(gap.o),'art');
    if(!m.whistles)return find('Find a fake','It gives you one whistle back');
    const tr=arr(m.trails).filter(t=>t.length).pop();if(tr){const e=tr[tr.length-1];return G('Follow the paint prints','They are still wet',{x:e.x,z:e.z},'run')}
    const cl=arr(m.clues)[arr(m.clues).length-1];
    if(m.look)return find('Find the thief and whistle',`Now: ${WHO(P_WHO(m.look.who))||'a bunny'}, ${SCARF[m.look.hue]||'funny'} scarf`,'whistle'); // both, from the visitor in toilet paper
    if(cl)return find('Find the thief and whistle',cl.kind=='who'&&WHO(cl.value)?`Clue: looks like ${WHO(cl.value)}`:`Clue: a ${SCARF[cl.value]||'funny'} scarf`,'whistle');
    return find('Look for fakes',hurry?'The time is almost up':'Then whistle at the thief');
    function find(t,sub,ic){const n=nearest(W,p,L.filter((l,i)=>ck[i]!='F'&&ck[i]!='k'&&!l.tape),'look');return G(t,sub,ic?null:n&&front(n.o),ic||'eye1')}}
  // thieves
  const eats=m.stall!==null&&m.stall!==undefined&&m.stall!==false,mates=arr(m.team);
  if(m.held=='carried')return G('Wiggle free!',m.wig>.7?'Almost out!':'Before you are in jail',null,'run');
  if(m.held&&m.spec)return G('Watching a friend','A friend with a key can let you out',null,'friend');
  if(m.held)return G('Break out of jail',num(view.last)?'This is the last chance!':num(m.tries)&&m.tries==1?'Last try, or wait for a friend with a key':mates.some(t=>t.state=='free')?'Or wait for a friend with a key':'Really hard. Stay calm',null,'key');
  if(m.isLocked)return m.hold?G('Pick the lock','Nearly there',null,'key'):m.pins>0?m.locked>12?G('Pick the lock','You have a hairpin',spot(c),'key'):G('Wait for a quiet moment','You have a hairpin',null,'clock'):G('Wait for a friend','Count the brooms',null,'friend');
  if(m.out||(!eats&&arr(view.ents).length&&!view.ents.some(e=>e.id==m.eid)))return G('You got away!','Cheer for your friends',null,'star');
  const hot=m.heat>.6,q=`Loot: ${m.stashed||0} of ${m.quota||0}`,sub=hot?'Careful, act normal':hurry?`Hurry! ${q}`:q;
  const bag=Array.isArray(m.bag)?m.bag:m.carry!==null&&m.carry!==undefined?[m.carry]:[],cap=num(m.cap)?m.cap:van?3:1;
  if(m.hold){const h=m.hold.type;return h=='drive'||h=='escape'||h=='slide'?G('Go go go!','Do not move',null,h=='drive'?'van':h=='slide'?'bin':'rope'):G('Hold on','Almost done',null,h=='van'||h=='stash'||h=='chute'?'bag':h=='swap'?'swap':'clock')}
  if(m.job)return jobGoal(m.job,/^(sketch|jail|wires|fuses|mould)$/.test(m.job.step)?null:front(L[m.job.id]||m));
  const ph=num(m.photo)&&L[m.photo]?L[m.photo]:null,sk=m.sketch&&L[m.sketch.id]?L[m.sketch.id]:null;
  const real=l=>{if(l.tape||l.shut>0||l.back)return false;const i=L.indexOf(l),t=String(m.states||'')[i];return t?t=='r':l.look!='empty'&&l.look!='fake'};
  if(num(m.host)){if(eats)return G('Swap clothes','Nobody can see you in here',null,'swap');const n=nearest(W,p,arr(view.stalls||W.stalls).filter(q=>!q.shut).map(q=>stallAt(W,q)),'stall');return n?G('Bring them to a cubicle','Then swap clothes. Be quick',spot(n.o),'hostage'):G('Wait for a free cubicle','Hold on to your visitor',null,'clock')}
  if(eats)return ph&&!sk?G('Sketch it','Before somebody knocks',spot(m),'pencil'):G('Open the door',sk?'Then swap the painting for your sketch':'Look innocent',spot(m),'door');
  const way=van?wayOut(W,p,drop,arr(view.ents).filter(e=>e.sgt)):null,down=way&&way.chute,wat=way&&spot(way),wic=down?'bin':'van';
  const store=()=>van?G(down?'Throw it down the chute':'Throw it in the van',sub,wat,wic):arr(view.baskets).length?(b=>G('Hide it in a laundry basket',sub,spot(b&&b.o),'bag'))(nearest(W,p,view.baskets,'basket')):G('Hide the loot',sub,null,'bag');
  if(m.rope){if(!van)return G('Climb the rope','That is enough loot. Go!',spot(W.ex),'rope');return bag.length?G(down?'Throw it down the chute':'Throw it in the van',down?'Then slide out':'Then drive off',wat,wic):G(down?'Slide down the chute':'Get in and drive off','That is enough loot. Go!',wat,wic)}
  const enough=bag.reduce((n,id)=>{const l=L[id];return n+(l?l.master||l.k=='S'?3:l.k=='f'?2:1:0)},0)+(m.stashed||0)>=(m.quota||1e9);
  if(bag.length&&(enough||bag.length>=cap))return store();
  if(view.jail&&mates.some(caught)&&c){ // two steps: a guard's key, then the door
    const g=keeper(view),alone=mates.every(t=>t.state!='free');
    if(m.key){if(nearest(W,p,[c],'cup'))return G('Open the jail','Your key lets everybody out',spot(c),'friend')}
    else if(g&&(alone||dist(g,p)<14))return G('Snatch a guard\'s key','Sneak up from behind',behind(g),'key');
    else if(alone&&arr(view.ents).some(e=>e.sgt&&e.key!==0))return G('Snatch a guard\'s key','Find a guard. The map shows them',null,'key')}
  else if(mates.some(caught)&&c){const n=nearest(W,p,[c],'cup');if(n&&(n.d<14||mates.every(t=>t.state!='free')))return G('Let your friend out','The broom cupboard is boring',spot(c),'friend')}
  if(sk&&real(sk))return G('Swap it for your sketch',sub,front(sk),'swap');
  if(ph&&real(ph)&&arr(view.stalls||W.stalls).length){const all=arr(view.stalls||W.stalls),n=nearest(W,p,all.filter(q=>!q.shut).map(q=>stallAt(W,q)),'stall');return n?G('Find a toilet cubicle',hot?sub:'Shut the door and sketch your photo',spot(n.o),'door'):G('Wait for a free cubicle','Cross your legs. Act normal',null,'clock')}
  if(m.wet>0&&bag.length)return store();
  const draw=van&&arr(view.stalls||W.stalls).length,plain=nearest(W,p,m.wet>0?[]:L.filter(l=>real(l)&&!(l.master&&draw)),'steal'),master=draw?nearest(W,p,L.filter(l=>real(l)&&l.master),'photo'):null;
  if(master&&(!plain||master.d<plain.d-2))return G('Take a photo of a masterpiece',hot?sub:'It is worth 3 points',front(master.o),'camera');
  if(plain)return G('Steal something',sub,front(plain.o),'art');
  if(m.wet>0){ // something silly to do while the paint dries: a snack for a cover, then stand next to the next piece like an art lover
    const s=Math.ceil(m.wet),me=arr(view.ents).find(e=>e.id==m.eid),bun=me&&!me.food&&me.st!='eat'&&m.wet>20?nearest(W,p,arr(view.eat),'eat'):null;
    if(bun&&bun.d<16)return G('Buy a snack',`Thieves never eat, right? Paint dries in ${s} s`,spot(bun.o),'blend');
    const nx=m.wet>3?nearest(W,p,L.filter(l=>real(l)&&!(l.master&&draw)),'next'):null;
    return nx?G('Admire your next piece',`Paint dries in ${s} s`,front(nx.o),'eye1'):G('Look innocent',`Paint on your paws: ${s} s`,null,'blend')}
  return bag.length?store():G('Mingle with the visitors',sub,null,'blend')}

// ================= FUNNY LINES =================
const LINES={
 spotted:['Uh oh. Eye contact!','Hello, sir. Nice hat, sir.','He saw my ears. It is always the ears.','I am a lamp. I am a lamp. I am not a lamp.','Oops. Be cool. Too late.','That is a warden face. Not a happy one.',
  'Do I look guilty? I feel guilty.','Run now, cry later!','He waved. No wait, he is pointing.','Quick, think of an excuse!','I was looking for the toilet, sir!','My cover was so good. In my head.','Hide! Not there! Anywhere!','He knows. He knows a lot.'],
 chased:['Run, bunny, run!','My legs are short! This is not fair!','Why is he so fast? He eats donuts!','Left! No, right! No, my other left!','I am too fluffy for prison!','This is my cardio for the year.','Sorry! Sorry! Not sorry! Sorry!',
  'Do not look back. He has big teeth.','Can we talk about this?','I regret my lunch!','Keep going! He is getting tired. So am I.','Whoever is slow is a sandwich!','Fast feet, small brain, big dreams!','Mama, I am running!'],
 caught:['Caught by the ears. Ouch.','I can explain. Actually, no.','It was my twin. My evil twin.','Tell my carrots I love them.','Is there wifi in bunny jail?','Fine. But I want a snack.','I was only borrowing it. Forever.',
  'Okay, okay. Mind the ears, please.','The painting followed me, sir!','Next time, more tiptoe.','So this is what cuddling a warden is like.','Oof. That warden has strong arms.','Put me down! Slowly!'],
 stolen:['Yoink!','Mine now. Finders keepers.','It fits in the bag. It is a magic bag.','Shhh, little painting. You are safe now.','Look at that. It fell into my paws.','One for me, zero for the museum.','It will look great above my toilet.',
  'I will take good care of it. Maybe.','So shiny. So heavy. So mine.','Nobody was using it anyway.','Grab now, think later.','Sticky paws strike again!','This was on my wish list.','Buy one, get all of them free.'],
 sketched:['Wow. I am basically a genius.','Look, it has eyes and everything!','My art teacher would cry. Happy tears.','Is it real? Even I do not know.','Ten out of ten. I asked myself.','My paws are full of talent.','Perfect. Do not touch, it is wet.',
  'Move over, old masters!','I drew that on a toilet. Respect.','Good enough for a museum. Literally.','Mama always said I was special.','The best art ever made in a bathroom.'],
 badsketch:['Is that a horse or a sofa?','It has feelings. Bad ones.','I ran out of talent halfway.','It looks better if you close your eyes.','My cat could do this. I do not have a cat.','It is called style. Look it up.','The nose was not my fault.',
  'Hang it fast and walk away.','Modern art! Nobody can say it is wrong.','It is a potato. A sad potato.','From very far away it is okay.','I drew it with love. And my foot.','Oh no. It is looking at me.'],
 stall:['Do not mind me. Just drawing.','Occupied! Very occupied!','My office. Please knock.','No paper. Only art paper.','Smells like creativity in here.','Every artist needs a quiet place.','Please hum a song. For privacy.',
  'I have been here for one hour. It is fine.','This seat is cold.','Who wrote carrot on the wall?','Door shut. Pencil out. Pants on.','Do not flush the painting!','The best ideas happen here.'],
 shout:['Help! I am too cute for this!','Put me down! I can walk!','My lawyer is a carrot!','Not the ears! Not the ears!','I was only looking!','This is a big mistake!','Oof. Your shoulder is bony.','Tell mum I love her!','I will be good! Maybe!','Heeelp! Bunny theft!','Wrong bunny! Right bunny is over there!','I want a snack and a phone call!'],
 jailout:['Bye bye, bucket!','Told you. Slippery.','Nobody move. Only me.','That spoon was worth it.','Fresh air! Well, museum air.','Act normal. You were never here.'],
 jailed:['Home sweet home. For now.','One bucket. No towels.','The bench is hard. So is life.','Who drew all those lines on the wall?','Five stars. Would not stay again.'],
 jailfail:['The spoon slipped. Again.','He opened one eye. Shhh.','So close. Not really.','Sneaky is harder than it looks.'],
 occupied:['Occupied! Try the bush outside.','Somebody is in there. Humming.','Shut. And it smells like carrots.','Knock knock? No. Wait your turn.'],
 colleague:['Oops. That is a colleague. Say nothing.','Your boss? No, just a Sergeant with a comic book.','Occupied by the law. How embarrassing.'],
 knock:['Knock knock. Who is there? Not a thief!','Occupied! Come back tomorrow!','One minute! Or ten!','There is nobody in here!','I ate a bad burrito, sir!','Use the other one, please!','Do not open! I am shy!','It is not what it sounds like!',
  'Sorry, wrong door. Your door. Any door.','Just washing my ears!','I am doing my best in here!','Go away, I am a mop!','Who knocks on a toilet? Rude!'],
 van:['Fly, little painting, fly!','Straight into the van. What an arm!','Just a normal van. Nothing to see.','Please do not break. Please do not break.','Careful! That is older than grandma!','In you go. Mind your head.','The van is hungry today.',
  'We are movers. Very sneaky movers.','Free delivery!','That van smells like old carrots.','Bonk. It is fine. Probably.','Who parked this? Not me. Bye.','More! There is still room in the back!'],
 truck:['One carrot dog, please. Extra carrot.','I am a normal customer. Yum.','Crime makes me hungry.','Extra sauce, no questions.','Do you take paintings? Kidding!','The smell alone is worth the trip.','Two snacks. One for my other paw.',
  'Is it art? No. It is better. It is fries.','First we eat, then we steal.','I came for the art. I stayed for the snacks.','What van? I see only food.','Save me a napkin. I have to draw something.','Best soup in town. Worst parking.'],
 phone:['Hmm, camera three. Nothing. Camera four. Also nothing.','Wait, who is that fluffy one?','One more cat video, then work.','Low battery. Of course.','Zoom in. More. Now it is just dots.','I can see my own back. Weird.','Who put a sock on camera two?',
  'Everything is quiet. Too quiet. Nice.','Ooh, a bunny. Ooh, another bunny.','I see everything! Except the stairs. Ouch.','The hall looks fine. My hair does not.','Mama is calling. Not now, Mama.','Is that vase moving?'],
 jump:['Boing!','Wheee!','Hop hop hooray!','I believe I can fly. A little.','Big jump! Small bunny!','Up! And down again. Classic.','My knees! My beautiful knees!','Boing is my middle name.','Look, no feet!','Hop first, think later.','The floor is hot soup!','That was one meter! Maybe less!','Ten points for style.'],
 won:['We did it! Snacks for everybody!','Drive, drive, drive! Seat belts first!','Nobody saw a thing. I hope.','The perfect crime. Almost perfect. Okay, a crime.','Tonight we eat the big carrot!','Mama, I am famous! Secretly!','Good job, bunny. Now act normal.',
  'That went exactly as planned. We had a plan?','Best museum trip ever!','Easy peasy, carrot squeezy.','They will notice on Monday.','High paw!','Goodbye museum. Thank you for the gifts.'],
 lost:['Well, that was a disaster. Again?','Even the statue is laughing.','Almost! Okay, not almost.','The art stays. For now.','A good bunny never gives up.','Next time we wear the fake moustache.','Let us never talk about this.','Bunny jail has bad food. Try again!',
  'You did your best. Your best was funny.','Oh well. At least you were cute.','Shake it off. Shake the tail too.','The plan was good. The bunny was loud.','Deep breath. Fix your ears. Go again.'],
 idle:['La la la. Just a normal bunny.','Are we stealing or are we standing?','My foot is asleep. Lucky foot.','Hello? Is anybody driving this bunny?','I could eat a carrot. Or nine.','This floor is very clean. Good job, floor.','Thinking about soup.',
  'Did I leave the oven on?','If I stand still, I am invisible. Right?','Nice ceiling.','Take your time. I live here now.','Scratch, scratch. Ahh. Better.','I spy something shiny.','One bunny, two bunny, sleepy bunny.'],
 loading:['Ironing the ears...','Filling the van with snacks...','Teaching wardens to blink...','Hiding the key. Forgetting where...','Polishing the carrots...','Sharpening pencils...','Painting the paintings...','Asking the statues to stay still...',
  'Putting socks on the wardens...','Checking the toilet paper...','Counting bunnies. Lost count...','Turning on the moon...','Stretching our little legs...','Making a very good plan...'],
 visitor:['Is this art or a door?','My feet hurt. Beautifully.','I could paint that. I will not. But I could.','Hmm. Yes. Very square.','Where is the toilet?','That statue looks like my uncle.','I like the frame more.','Why is nobody smiling in these?','Is it lunch time yet?',
  'I should have worn soft shoes.','Did that vase just blink?','This one smells old. I like it.','So deep. So blue. So blue and deep.','I came for the food truck.','My phone is full. Of soup photos.','Do they sell this as a pillow?','I understand it. No, I lost it.',
  'That bunny is walking funny.','Which way is out? Which way is snacks?','I will tell everybody I cried.','Nice nose on that one.','Do not touch. Do not touch. I want to touch.','Grandma has the same vase. With candy.','Is the guard asleep or thinking?',
  'Ooh, a bench! My favourite art.','What a strange van outside.','I have looked at this wall for ten minutes. It is a wall.','Some of these are a bit wonky.','My horoscope said to see a museum.','Quiet, please. I am pretending to read.','I bet this one is worth ten soups.',
  'Who paints a carrot at midnight?','I lost my friend. I am free!','It follows me with its eyes. Hello.','Should I grow a moustache?','That was a very loud hop.','The gift shop is the best room.','I need to sneeze. Not here. Not now.','Art makes me sleepy. In a good way.',
  'Is he drawing in the toilet?','Look busy. Look clever. Nod.','One more room, then fries.','I think it is upside down.','Am I in the picture? No. Shame.'],
 guard:['Quiet night. I like quiet.','My shoes squeak. Or is it a mouse?','Who moved that vase? Me? Maybe me.','One more round, then soup.','I am not sleepy. My eyes are resting.','Did that statue wear shoes before?','Nobody gets past me. Except yesterday.','My lamp is bigger than your lamp.',
  'I heard a hop. Or my tummy.','Count the paintings. One, two, many.','Stairs again. Why always stairs?','I should have been a baker.','That frame is a little crooked. Like me.','Stop! Oh. It is my shadow.','Mama says I am very good at this job.','La la la. Security song. La la.',
  'If I were a thief, where would I hide?','This hall is long. My legs are not.','Somebody smells like carrots.','I love my whistle. My whistle loves me.','Do not run. Do not touch. Do not chew.','Is that painting new? It looks wet.','My back! I sneezed too hard.','The big carrot is safe. I checked. Twice.',
  'Who is a good guard? I am a good guard.','I will just lean here. For safety.','Why does the toilet line never move?','Eyes open. Ears open. Mouth open. Snack.','I once caught a thief. It was a coat.','Nothing here. Nothing there. Easy money.','That bunny has a very big bag.',
  'Everybody is so fluffy today.','I know every tile here. Hello, tile.','My hat is itchy. My hat is important.','The food truck closes soon. Walk faster.','Who parked that van? No music, no snacks. Odd.','Hmm. This statue is breathing. Old building.','Left foot, right foot. Still got it.',
  'I do not blink on duty. Ow. I blinked.','Tonight I will catch one. I feel it.','Shhh. I am listening. To my tummy.','A clean museum is a happy museum.']
};
let count=0;
function line(kind,seed){
  const a=LINES[kind]||LINES.idle,n=a.length;if(seed===undefined||seed===null)seed=count++;
  const v=num(seed)&&Number.isInteger(seed)?Math.abs(seed):hash(seed),r=rng(hash(kind)+fl(v/n)),o=a.map((_,i)=>i); // a fresh shuffle for every n seeds
  for(let i=n-1;i>0;i--){const j=fl(r()*(i+1));[o[i],o[j]]=[o[j],o[i]]}
  return a[o[v%n]]}

// ================= TITLES =================
const pct=v=>Math.round((num(v)?v:0)*100)+'%',N=v=>num(v)?v:0;
// [title, how well it fits (0 = not at all), why]. Everything said in the reason is true.
const AWARDS={
 thief:[
  ['Getaway Bunny',p=>p.escaped?95:0,()=>'Made the big escape'],
  ['Sticky Paws',(p,A)=>N(p.stole)>=2&&N(p.stole)==A.stole?90:0,p=>`Took ${s(p.stole,'piece')}. Nobody took more`],
  ['Jail Regular',p=>N(p.caught)>=2?88:0,p=>`Caught ${p.caught} times. The bench knows you`],
  ['Light Paws',p=>N(p.keys)>0?89:0,()=>'Took a key and nobody noticed'],
  ['Slippery Bunny',p=>N(p.broke)>0?93:0,p=>`Broke out of jail${p.broke>1?` ${p.broke} times`:''}`],
  ['Hero of the Jail',p=>N(p.freed)>0?86:0,p=>`Let ${s(p.freed,'friend')} out`],
  ['Almost a Real Artist',(p,A)=>N(p.art)>=.8&&N(p.art)==A.art?84:0,p=>`Made a ${pct(p.art)} copy`],
  ['Modern Art, Probably',p=>N(p.stole)>0&&N(p.art)>0&&p.art<.5?82:0,p=>`Best copy: ${pct(p.art)}. Brave`],
  ['Lost and Found',p=>N(p.lost)>0?74:0,p=>`${s(p.lost,'piece')} went back to the museum`],
  ['Delivery Bunny',(p,A)=>N(p.stashed)>=3&&N(p.stashed)==A.stashed?72:0,p=>`Hid ${s(p.stashed,'point')} of loot`],
  ['Forgot the Last Step',p=>N(p.stole)>0&&!(p.stashed>0)?70:0,p=>`Took ${s(p.stole,'piece')}, kept none`],
  ['Invisible Bunny',p=>N(p.stole)>0&&!p.caught?60:0,()=>'Stole art and was never caught'],
  ['One Night Only',p=>N(p.caught)==1?55:0,()=>'Caught one time. The bucket was cosy'],
  ['One Is Enough',p=>N(p.stole)==1?50:0,()=>'Took one piece. Very polite']],
 sergeant:[
  ['Big Ears of the Law',(p,A)=>N(p.right)>=2&&N(p.right)==A.right?95:0,p=>`Caught ${s(p.right,'thief').replace('thiefs','thieves')}`],
  ['Whistled at Everybody',p=>N(p.wrong)>=2?92:0,p=>`${p.wrong} wrong bunnies. So sorry`],
  ['Fake Detector',(p,A)=>N(p.found)>=3&&N(p.found)==A.found?90:0,p=>`Found ${p.found} fakes`],
  ['Perfect Whistle',p=>N(p.right)>0&&!p.wrong?85:0,()=>'Never whistled at the wrong bunny'],
  ['Sorry, Wrong Bunny',p=>N(p.wrong)==1?75:0,()=>'Whistled at one innocent bunny'],
  ['Bunny Taxi',(p,A)=>N(p.threw)>=2?72:0,p=>`Carried ${p.threw} bunnies to jail. No tips`],
  ['Got You',p=>N(p.right)>0?70:0,p=>`Caught ${s(p.right,'thief').replace('thiefs','thieves')}`],
  ['Sharp Eyes, Soft Paws',p=>N(p.found)>0?65:0,p=>`Found ${s(p.found,'fake')}`],
  ['Sleepy Sergeant',p=>!p.right&&!p.found?30:0,()=>'Found nothing, but the hat looked great'],
  ['Saw Nothing, Heard Nothing',p=>!p.right&&!p.found?29:0,()=>'No thieves, no fakes, no worries'],
  ['Nice Long Walk',p=>!p.right?28:0,()=>'Caught nobody. Good exercise']],
 // for anybody who is still without one
 none:['Actual Visitor','Here for the Snacks','Innocent, Sadly','Very Good at Standing','Museum Fan Number One','Undercover. Still Undercover','Just Looking, Thanks','Professional Bystander'],
 any:['Fluffy Menace','Soft Paws, Busy Paws','Cool Under Pressure','Big Ears, Big Plans','Certified Sneaky','Carrot-Powered Crook','Bunny of Mystery','Tiny Feet, Large Crimes']
};
function awards(res){
  const P=arr(res&&res.players).filter(p=>p&&p.pid!==undefined&&p.pid!==null);if(!P.length)return[];
  const max={};for(const k of ['stole','art','stashed','right','found'])max[k]=Math.max(...P.map(p=>N(p[k])));
  const list=[],used=new Set(),has=new Map(),give=(p,t,why)=>{used.add(t);has.set(p.pid,{pid:p.pid,title:t,why})};
  P.forEach((p,i)=>AWARDS[p.role=='sergeant'?'sergeant':'thief'].forEach(([t,f,why])=>{const w=f(p,max);if(w>0)list.push({p,t,why,w:w-i*.01})}));
  list.sort((a,b)=>b.w-a.w);for(const q of list)if(!has.has(q.p.pid)&&!used.has(q.t))give(q.p,q.t,q.why(q.p));
  const r=rng(hash(P.map(p=>p.pid+N(p.stole)).join()+N(res.time))),mix=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=fl(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a},pools={none:mix(AWARDS.none),any:mix(AWARDS.any)};
  for(const p of P)if(!has.has(p.pid)){const sg=p.role=='sergeant',idle=!sg&&!N(p.stole)&&!N(p.caught),pool=idle?[...pools.none,...pools.any]:pools.any,t=pool.find(t=>!used.has(t))||`Bunny Number ${has.size+1}`;
    give(p,t,sg?`Caught ${N(p.right)}, found ${s(N(p.found),'fake')}`:idle?'Touched nothing. Suspicious':`Took ${s(N(p.stole),'piece')}, caught ${s(N(p.caught),'time')}`)}
  return P.map(p=>has.get(p.pid))}
const RANKS=[ // the first that fits
 [r=>r.all&&r.unseen&&r.fast,'Grand Carrot of Crime'],[r=>r.all&&r.unseen,'The Ghost with the Fluffy Tail'],[r=>r.all&&r.fast,'Vacuum Cleaner with Ears'],[r=>r.unseen&&r.fast,'Whoosh, Who Was That?'],
 [r=>r.all,'Took It All, Even the Dust'],[r=>r.unseen&&r.part>=.5,'Silk-Footed Snatcher'],[r=>r.unseen,'Invisible, Mostly'],[r=>r.fast&&r.part>=.5,'Speedy Paws'],[r=>r.fast,'In, Out, Snack Time'],
 [r=>r.part>=.75,'Bag Full, Brain Empty'],[r=>r.part>=.5,'Loud but Lovely Crook'],[r=>r.part>=.25,'Clumsy but Rich'],[r=>r.taken>1,'Beginner Bunny Burglar'],[()=>1,'Accidental Thief']];
function rank(r){r=r||{};const q={unseen:!!r.unseen,fast:!!r.fast,taken:N(r.taken),part:N(r.taken)/(N(r.total)||1),all:N(r.total)>0&&N(r.taken)>=r.total};return RANKS.find(k=>k[0](q))[1]}

const exit=view=>{const W=view&&view.W,m=view&&view.me,van=view&&(view.van||W&&W.van);if(!W||!m||!van)return null;return wayOut(W,m,W.ex&&dist(W.ex,van)<5?W.ex:van,arr(view.ents).filter(e=>e.sgt))};
MH.fun={exit,keeper,dares,tick,events,goal,teamGoal,line,awards,rank,ICONS,
  // for tests
  KINDS:Object.keys(LINES),LINES,DARES,clash,survey,field,steps};
})();
