// BunnyHeist: what everybody shouts about after a team round: a short film of the best moments, then who was who. Two halves.
//
// MH.replay.rec, pure logic, for the server and for the round alone (party.js calls it). All it knows lives in G.rec and must never
// be put into a view or an event: it knows who the thieves are.
//   start(G)  step(G,dt) once after every rule step  finish(G) -> {looks,clips}, only when the round is over; the answer is kept
//   looks: [{pid,name,role,looks:[{who,hue,t}],jail: seconds behind bars}]  who is a number in MH.party.WHO, t the second of the round; the last look is the main one
//   clips: at most 3, the best first: {kind:'steal'|'cross'|'close'|'caught'|'knock'|'escape', how, thief:pid, guard:pid|null, art:loot id|null, t, near: metres,
//     len, key: seconds into the clip of the big moment, dt: between frames, n: how many, frames: see pack(), ents:[{id,who,hue,sgt,pid|null}],
//     wrong: place in ents of the bunny that was blamed, was: first letter of each loot's state when the clip starts, fk: {loot id: how that copy looked},
//     arts: [[second,id,'e'mpty|'f'ake|'r'eal again|'v'an,copy]], doors: [[second,bits of the shut cubicles, bit 30: the cell door is open]],
//     end: after a catch, the throw into the cell, a short film of its own with walk: seconds from the whistle to the throw, pal: pid of the prisoner a friend let out}
//   draws: {number: a player's own drawing that is hung in one of the clips}, if there are any
//   how: grab take cut copy photo van (at the art, at the van), bag wet none (what the thief had to hide when they crossed), sketch loot sit (knocks), loot job none (catches),
//     broke wriggle friend (out of the cell alone, off the shoulder, let somebody out)
// MH.replay.play(host,results,done) -> true if a film started, then done() comes once. on, tick(dt,time) every frame, stop(): away with it, without done().
//   host: {scene,cam,W,world,figures,me,draws,size:()=>[w,h],touch,calm}
window.MH=window.MH||{};
(function(){
'use strict';
const AB='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-',TAU=Math.PI*2,clamp=(v,a,b)=>v<a?a:v>b?b:v,hyp=(ax,az,bx,bz)=>Math.hypot(ax-bx,az-bz);
const adiff=(a,b)=>{let d=(b-a)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d},r1=v=>Math.round(v*10)/10,r2=v=>Math.round(v*100)/100;

// ---------- the recorder ----------
const SLOTS=64,F=6,GRID=40,AIR=80,EVERY=.125,MAX=12000,WIDE=9,CAST_MAX=13; // positions in 1/40 m; SLOTS samples are about 8 s
const CELL=1<<30,STOLE={grab:1,take:1,cut:1,copy:1,photo:1};
const isBot=(R,p)=>p.left||p.away||(p.bot&&!R.all); // only what people did is worth a film; alone against the computer its thieves count too
const daub=f=>Math.round(f.score*10)+(typeof f.picks=='string'?f.picks:'')+':'+(f.tilt|0)+(f.n?'#'+f.n:'');
function start(G){
  const E=G.ents.length,R=G.rec={all:!!G.solo,E,buf:new Int16Array(SLOTS*E*F),tm:new Float64Array(SLOTS),sh:new Int32Array(SLOTS),n:0,acc:0,ix:G.players.map(p=>G.ents.indexOf(p.e)),looks:G.players.map(()=>[]),
    was:G.players.map(()=>null),pend:[],kept:[],enc:new Map(),cool:new Map(),jail:G.players.map(()=>0),art:G.loot.map(l=>l.state[0]),fk:G.loot.map(()=>''),arts:[],out:null};
  R.own=new Int8Array(E).fill(-1);R.ix.forEach((i,k)=>{R.own[i]=k});sample(G,R)}
function step(G,dt){const R=G.rec;if(!R||!R.buf)return;R.acc+=dt;if(R.acc<EVERY-1e-6&&G.status=='play')return;G.players.forEach((p,i)=>{if(p.locked&&!p.carrier)R.jail[i]+=R.acc});R.acc=0;sample(G,R);watch(G,R)}
function sample(G,R){
  const s=R.n++%SLOTS,b=R.buf;let o=s*R.E*F,m=0;R.tm[s]=G.t;
  for(let i=0;i<R.E;i++){const e=G.ents[i];let k=(e.tote?1:0)|(e.on?2:0)|(e.food?4:0)|(e.gone?8:0),st=e.st;
    if(e.pl!==null){const p=G.players[R.own[i]];if(p.desk)st|=32;if(p.bag.length){k|=Math.min(3,p.bag.length)<<4;if(p.bag.some(i=>G.loot[i].big))k|=1}}
    b[o]=e.x*GRID+.5|0;b[o+1]=e.z*GRID+.5|0;b[o+2]=Math.floor(e.a/TAU*64+.5)&63;b[o+3]=st;b[o+4]=e.air>0?k|Math.min(63,e.air*AIR+.5|0)<<6:k;b[o+5]=e.id;o+=F}
  G.stalls.forEach((c,i)=>{if(c.e&&i<30)m|=1<<i});if(G.jail&&(G.jailT>G.t||G.players.some(p=>p.hold&&(p.hold.type=='throw'||p.hold.type=='free'))))m|=CELL;R.sh[s]=m;
  G.players.forEach((p,i)=>{if(p.left)return;const l=R.looks[i],q=l[l.length-1];if(!q||q.who!==p.e.who||q.hue!==p.e.hue)l.push({who:p.e.who,hue:p.e.hue,t:Math.round(G.t)});if(l.length>6)l.splice(1,1)});
  for(const l of G.loot){const c=l.state[0];if(c===R.art[l.id])continue;const f=c=='f'?daub(l.fake):'';R.arts.push({t:G.t,id:l.id,s:c,f,s0:R.art[l.id],f0:R.fk[l.id]});R.art[l.id]=c;R.fk[l.id]=f}
  if(R.arts.length>60)R.arts.splice(0,20)}
const same=(G,a,b)=>Math.abs(MH.core.floorY(G.W,a.x,a.z)-MH.core.floorY(G.W,b.x,b.z))<.7,clear=(G,a,b)=>MH.core.clear(G.W,a,b,false);
const facing=(a,b)=>Math.abs(adiff(a.a,Math.atan2(b.z-a.z,b.x-a.x)))<1.05;
// Looks for moments. A moment waits until the seconds after it are on film too, then cut() decides what it is worth.
function watch(G,R){
  const P=G.players,old=R.was,add=m=>{R.pend.push(m)};
  R.was=P.map((p,i)=>({bag:old[i]&&!p.bag.length&&!old[i].bag.length?old[i].bag:p.bag.slice(),step:p.job?p.job.step:'',id:p.job?p.job.id:null,right:p.st.right,wrong:p.st.wrong,caught:p.st.caught,hold:p.hold?p.hold.type:'',held:p.e.held||0,load:p.load?P.indexOf(p.load):-1,broke:p.st.broke,freed:p.st.freed}));
  P.forEach((p,i)=>{
    const e=p.e,w=old[i],now=R.was[i];if(!w||isBot(R,p))return;
    if(p.role=='thief'){
      if(now.bag.length>w.bag.length)add({kind:'steal',how:STOLE[w.step]?w.step:'grab',ti:i,gi:-1,id:now.bag[now.bag.length-1],t:G.t,from:G.t-3.4,to:G.t+2.3});
      if(p.st.caught>w.caught){const g=P.findIndex((q,k)=>old[k]&&q.st.right>old[k].right),loot=w.bag.length>0;
        if(g>=0&&!isBot(R,P[g]))add({kind:'caught',how:loot?'loot':w.step||w.hold=='van'?'job':'none',ti:i,gi:g,id:loot?w.bag[0]:w.id,t:G.t,from:G.t-4.2,to:G.t+1.7})}
      else if(w.held==1&&now.held!=1){const g=old.findIndex(q=>q&&q.load==i);if(g>=0&&!isBot(R,P[g])){if(now.held)add({kind:'throw',ti:i,gi:g,id:null,t:G.t,from:G.t-1.5,to:G.t+1.4});else if(!p.locked)add({kind:'escape',how:'wriggle',ti:i,gi:g,id:null,t:G.t,from:G.t-3.2,to:G.t+2.4})}}
      else if(p.st.broke>w.broke)add({kind:'escape',how:'broke',ti:i,gi:-1,id:null,t:G.t,from:G.t-3.6,to:G.t+1.8});
      else if(p.st.freed>w.freed){const k=P.findIndex((q,k)=>old[k]&&old[k].held==2&&!q.e.held);if(k>=0)add({kind:'escape',how:'friend',ti:i,gi:-1,pal:k,id:null,t:G.t,from:G.t-3.2,to:G.t+2})}
      else if(w.hold=='van')for(const id of w.bag)if(!now.bag.includes(id))R.arts.push({t:G.t,id,s:'v'});
      return}
    if(p.st.wrong>w.wrong&&e.face){const q=G.ents.indexOf(e.face);let b=-1,bd=6;P.forEach((v,k)=>{if(v.role!='thief'||isBot(R,v)||v.locked||v.out||v.e.stall!==null)return;const d=hyp(v.e.x,v.e.z,e.x,e.z);if(d<bd&&same(G,v.e,e)&&clear(G,v.e,e)){bd=d;b=k}});
      if(b>=0&&q>=0)add({kind:'close',how:P[b].bag.length?'bag':'none',ti:b,gi:i,id:P[b].bag.length?P[b].bag[0]:null,wrong:q,t:G.t,from:G.t-3.2,to:G.t+2.4,d:bd})}
    if(now.hold=='knock'&&w.hold!='knock'){const c=G.stalls[p.hold.id],k=c&&c.e?P.findIndex(q=>q.e===c.e):-1,v=P[k];
      if(v&&v.role=='thief'&&!isBot(R,v)){const art=!!(v.job&&v.job.step=='sketch');add({kind:'knock',how:art?'sketch':v.photo!==null||v.sketch||v.bag.length?'loot':'sit',ti:k,gi:i,id:art?v.job.id:v.sketch?v.sketch.id:v.photo!==null?v.photo:null,t:G.t+2,from:G.t-2.2,to:G.t+4.2})}}});
  // a guard and a thief who has something to hide, passing each other: the closest point is the moment
  for(let i=0;i<P.length;i++){const p=P[i];if(p.role!='thief'||isBot(R,p))continue;
    for(let g=0;g<P.length;g++){const s=P[g];if(s.role!='sergeant'||isBot(R,s))continue;const key=i*8+g,E=R.enc.get(key),x=p.e.x-s.e.x,z=p.e.z-s.e.z;if(!E&&x*x+z*z>36)continue;
      const d=p.locked||p.out||p.e.stall!==null||s.e.stall!==null||s.desk?99:Math.sqrt(x*x+z*z);
      if(d<6&&!(R.cool.get(key)>G.t)&&same(G,p.e,s.e)&&clear(G,p.e,s.e)){const j=p.job&&STOLE[p.job.step]?p.job.step:p.hold&&p.hold.type=='van'?'van':'';
        if(!E||d<E.d-.03)R.enc.set(key,{d,t:G.t,seen:G.t,how:j||(p.bag.length?'bag':p.wet>0?'wet':'none'),id:j=='van'?p.bag[0]:j?p.job.id:p.bag.length?p.bag[p.bag.length-1]:null});else E.seen=G.t}
      const Q=R.enc.get(key);if(!Q||!(p.locked||G.t-Q.t>2.4||G.t-Q.seen>1.4))continue;R.enc.delete(key);R.cool.set(key,G.t+3);if(!p.locked)meet(R,i,g,Q)}} // locked: the catch is the better film
  for(let i=R.pend.length;i--;)if(G.t>=R.pend[i].to)cut(G,R,R.pend.splice(i,1)[0])}
function meet(R,ti,gi,Q){const at=STOLE[Q.how]||Q.how=='van';if(Q.d<(at?6:Q.how=='none'?1.8:3))R.pend.push({kind:at?'steal':'cross',how:Q.how,ti,gi,id:Q.id,t:Q.t,from:Q.t-3.3,to:Q.t+2.3})}
function cut(G,R,m){
  const a=R.ix[m.ti],b=R.buf,T=k=>R.tm[k%SLOTS],O=(k,i)=>((k%SLOTS)*R.E+i)*F;let k0=Math.max(0,R.n-SLOTS),k1=R.n-1;while(k0<k1&&T(k0)<m.from-.01)k0++;while(k1>k0&&T(k1)>m.to+.01)k1--;if(k1-k0<8)return;
  const at=(k,i)=>{const o=O(k,i);return{x:b[o]/GRID,z:b[o+1]/GRID,a:b[o+2]/64*TAU,gone:!!(b[o+4]&8),st:b[o+3]&31}},near=t=>{let k=k0;while(k<k1&&T(k)<t-.001)k++;return k},t0=T(k0),t1=T(k1);
  if(m.kind=='throw'){const q=R.kept.filter(q=>q.clip.kind=='caught'&&q.ti==m.ti&&q.gi==m.gi&&q.b<m.t+1.5).sort((p,q)=>q.b-p.b)[0];if(!q||q.clip.end||m.t-q.b>45)return; // the end of the film of that catch, without the walk
    const c=q.clip.end={len:r2(t1-t0),key:r2(m.t-t0),walk:Math.max(1,Math.round(m.t-q.clip.t))};pack(G,R,{k0,k1,t0,t1,T,O,b,kk:near(m.t),a,g:R.ix[m.gi]},c);q.s+=.05;return}
  // how near did a Sergeant come, and did they look that way?
  let best=null;for(let g=0;g<G.players.length;g++){const s=G.players[g];if(s.role!='sergeant'||(m.gi>=0?g!=m.gi:isBot(R,s)))continue;
    for(let k=k0;k<=k1;k++){if(m.kind=='caught'&&T(k)>=m.t-.01)break;const p=at(k,a),q=at(k,R.ix[g]);if(p.gone||q.gone)continue;const d=hyp(p.x,p.z,q.x,q.z);if(best&&d>=best.d-.02&&(best.see||d>9))continue;
      const see=m.kind=='knock'||d<9&&same(G,p,q)&&(m.kind=='escape'||clear(G,p,q));if(!best||(see&&!best.see)||(see==best.see&&d<best.d))best={d,see,g,t:T(k),look:see&&q.st!=13&&facing(q,p)}}}
  if(m.gi>=0&&!best)return;
  const see=!!best&&best.see,c=see?clamp((8-best.d)/7,0,1):0,worth=m.id===null?0:G.loot[m.id].worth,watched=see&&best.look;let key=m.t,s=0;
  if(m.kind=='steal'){if(m.how=='photo'&&!see)return;if(see&&best.d<8)key=clamp(best.t,t0+.6,t1-.6);s=.3+worth*.05+c*(m.how=='photo'?.4:.55)+(watched?.14:0)}
  if(m.kind=='cross'){if(!see||best.t<m.t-1.5)return;key=best.t;s=(m.how=='none'?.04:m.how=='wet'?.22:.27+worth*.03)+c*.4+(watched?.12:0)}
  if(m.kind=='close')s=.55+c*.4+(m.how=='bag'?.08:0);
  if(m.kind=='caught'){let fast=0;for(let k=k0+4;k<=k1&&T(k)<m.t-.1;k++){const p=at(k,a),q=at(k-4,a);fast=Math.max(fast,hyp(p.x,p.z,q.x,q.z)/(T(k)-T(k-4)))}s=.62+(m.how=='none'?0:.14)+(fast>2.7?.12:0)} // a chase
  if(m.kind=='knock'){key=Math.min(m.t,t1);s=m.how=='sketch'?.95:m.how=='loot'?.55:.3}
  if(m.kind=='escape')s=(m.how=='broke'?1.05:m.how=='wriggle'?.62:.5)+c*.2; // hardly anybody ever gets out of there
  const g=m.gi>=0?m.gi:see&&best.d<8?best.g:-1,K=R.kept;if(K.length>9&&s<=K[K.length-1].s)return;
  const C={kind:m.kind,how:m.how,thief:G.players[m.ti].pid,guard:g<0?null:G.players[g].pid,art:m.id,t:Math.round(key),near:best?r1(best.d):null,len:r2(t1-t0),key:r2(clamp(key,t0,t1)-t0)};
  if(m.pal!==undefined)C.pal=G.players[m.pal].pid;
  pack(G,R,{k0,k1,t0,t1,T,O,b,kk:near(m.kind=='caught'||m.kind=='escape'?m.t-.3:key),a,g:g<0?-1:R.ix[g],wrong:m.wrong,pal:m.pal===undefined?-1:R.ix[m.pal]},C);
  K.push({s,ti:m.ti,gi:g,a:t0,b:t1,clip:C});K.sort((p,q)=>q.s-p.s);
  if(K.length>10){let i=K.length-1;while(i>2&&K.filter(q=>q.clip.kind==K[i].clip.kind).length<2)i--;K.splice(i,1)}}
// Films are kept as letters. For each bunny, parted by dots: a letter saying what is new in this frame, 0 to 31, a sum of 1 moved (two letters, 32 is
// not at all), 2 turned, 4 does something else (what, flags), 8 height of a jump, 16 a new place (four letters); from 32 on: nothing new for that many frames less 31.
function pack(G,R,q,c){
  const {k0,k1,t0,t1,T,O,b,kk}=q,m=O(kk,q.a),mx=b[m]/GRID,mz=b[m+1]/GRID,list=[],out=[];
  for(let i=0;i<R.E;i++){let d=1e9;for(let k=k0;k<=k1;k+=2){const o=O(k,i);if(!(b[o+4]&8))d=Math.min(d,hyp(b[o]/GRID,b[o+1]/GRID,mx,mz))}
    const lead=i==q.a?-3:i==q.g?-2:i===q.wrong||i===q.pal?-1:0;if(lead||d<WIDE)list.push([lead||d,i])}
  list.sort((p,q)=>p[0]-q[0]);if(list.length>CAST_MAX)list.length=CAST_MAX;c.ents=[];
  for(const [,i] of list){const e=G.ents[i],pi=R.own[i],thief=pi>=0&&G.players[pi].role=='thief',id=b[O(thief?k0:kk,i)+5];let s='',v=null,hold=0;
    const flush=()=>{while(hold>0){const h=Math.min(32,hold);s+=AB[31+h];hold-=h}};let look=e;if(thief)for(const l of R.looks[pi])if(look===e||l.t<=t0+.5)look=l;
    for(let k=k0;k<=k1;k++){const o=O(k,i),gone=!!(b[o+4]&8)||b[o+5]!=id,x=gone&&v?v[0]:b[o],z=gone&&v?v[1]:b[o+1],a=gone&&v?v[2]:b[o+2],st=b[o+3],f=b[o+4]&55|(gone?8:0),h=b[o+4]>>6&63;let op=0,t='';
      const dx=v?x-v[0]:99,dz=v?z-v[1]:99;if(Math.abs(dx)>31||Math.abs(dz)>31)op|=16;else if(dx||dz)op|=1;if(!v||a!=v[2])op|=2;if(!v||st!=v[3]||f!=v[4])op|=4;if(!v||h!=v[5])op|=8;v=[x,z,a,st,f,h];
      if(!op){hold++;continue}flush();
      if(op&1)t+=AB[dx+32]+AB[dz+32];if(op&16)t+=AB[x>>6&63]+AB[x&63]+AB[z>>6&63]+AB[z&63];if(op&2)t+=AB[a];if(op&4)t+=AB[st]+AB[f];if(op&8)t+=AB[h];s+=AB[op]+t}
    flush();out.push(s);c.ents.push({id,who:look.who,hue:look.hue,sgt:!!e.sgt,pid:pi>=0?G.players[pi].pid:null})}
  c.n=k1-k0+1;c.dt=Math.round((t1-t0)/(k1-k0)*1e4)/1e4;c.frames=out.join('.');if(q.wrong!==undefined)c.wrong=list.findIndex(p=>p[1]==q.wrong);
  // the art: how it all was at the start, and what changed
  const was=R.art.slice(),fk=R.fk.slice();c.arts=[];for(let i=R.arts.length;i--;){const p=R.arts[i];if(p.t<t0-.01)break;if(p.s!='v'){was[p.id]=p.s0;fk[p.id]=p.f0}if(p.t<=t1+.01)c.arts.unshift([r2(p.t-t0),p.id,p.s,...(p.f?[p.f]:[])])}
  c.was=was.join('');c.fk={};was.forEach((s,i)=>{if(s=='f'&&hyp(G.loot[i].x,G.loot[i].z,mx,mz)<14)c.fk[i]=fk[i]});
  c.doors=[];for(let k=k0,p=-1;k<=k1;k++){const v=R.sh[k%SLOTS];if(v!=p){c.doors.push([r2(T(k)-t0),v]);p=v}}}
function unpack(c){ // -> one track for each of c.ents: x z a st f air, each c.n long
  return c.frames.split('.').map(s=>{const o={x:[],z:[],a:[],st:[],f:[],air:[]};let i=0,x=0,z=0,a=0,st=0,f=0,h=0;const g=()=>Math.max(0,AB.indexOf(s[i++]));
    while(o.x.length<c.n){let op=i<s.length?g():63,k=1;if(op>31)k=op-31;else{if(op&1){x+=g()-32;z+=g()-32}if(op&16){x=g()<<6;x|=g();z=g()<<6;z|=g()}if(op&2)a=g();if(op&4){st=g();f=g()}if(op&8)h=g()}
      while(k--&&o.x.length<c.n){o.x.push(x/GRID);o.z.push(z/GRID);o.a.push(a/64*TAU);o.st.push(st);o.f.push(f);o.air.push(h/AIR)}}
    return o})}
function choose(R){ // the best first, and not three times the same joke
  const left=R.kept.slice(),out=[];
  while(out.length<3&&left.length){let bi=-1,bs=0;left.forEach((q,i)=>{let v=q.s;for(const o of out){if(q.a<o.b-.8&&o.a<q.b-.8&&(q.ti==o.ti||(q.gi>=0&&q.gi==o.gi)))v=0;if(q.clip.kind==o.clip.kind)v*=out.length>1&&out[0].clip.kind==out[1].clip.kind?0:.5;if(q.ti==o.ti)v*=.8;if(q.clip.art!==null&&q.clip.art===o.clip.art)v*=.6}if(v>bs){bs=v;bi=i}});
    if(bi<0||(out.length&&bs<.3))break;out.push(left.splice(bi,1)[0])}
  return out.map(q=>q.clip)}
function finish(G){
  const R=G.rec;if(!R||(!R.out&&G.status=='play'))return{looks:[],clips:[]};if(R.out)return R.out; // not a moment too early
  for(const [key,Q] of R.enc)if(!G.players[key>>3].locked)meet(R,key>>3,key&7,Q);
  for(const m of R.pend.splice(0))cut(G,R,m);
  const out={looks:G.players.map((p,i)=>({pid:p.pid,name:p.name,role:p.role,looks:R.looks[i],...(R.jail[i]>=1?{jail:Math.round(R.jail[i])}:{})})),clips:choose(R)};
  for(let i=out.clips.length;i--&&JSON.stringify(out).length>MAX;)delete out.clips[i].end;
  while(out.clips.length&&JSON.stringify(out).length>MAX)out.clips.pop();
  // a player's own drawing that is hung in a film travels with it, as not everybody has seen it
  if(G.hung)for(const c of out.clips)for(const q of c.arts){const n=q[3]?+q[3].split('#')[1]:0,d=n&&G.hung.get(n);if(!d||(out.draws&&out.draws[n]))continue;out.draws=out.draws||{};out.draws[n]=d;if(JSON.stringify(out).length>MAX)delete out.draws[n]}
  G.rec={out};return out}

// ---------- the film (browser only) ----------
const CSS=`#film{position:fixed;inset:0;z-index:7;pointer-events:none;overflow:hidden;--bar:clamp(30px,7.5vh,58px);font:800 17px/1.25 Figtree,system-ui,sans-serif;color:var(--ink)}
.film #hud,.film #pad,.film #ov,.film #vig,.film #pops,.film #phone,.film #look{visibility:hidden}.film #hud *,.film #pad *{pointer-events:none!important}
#film .bar{position:absolute;left:0;right:0;height:calc(var(--bar) + var(--in));background:var(--ink);transition:transform .35s}
#film .bar::after{content:"";position:absolute;left:0;right:0;height:10px;background:repeating-linear-gradient(90deg,var(--cream) 0 14px,#0000 14px 28px);opacity:.9}
#film .up{--in:env(safe-area-inset-top,0px);top:0;border-bottom:4px solid var(--sun)}#film .up::after{bottom:6px}#film .dn{--in:env(safe-area-inset-bottom,0px);bottom:0;border-top:4px solid var(--sun)}#film .dn::after{top:6px}
#film.who .up{transform:translateY(-110%)}#film.who .dn{transform:translateY(110%)}
#film .rec{position:absolute;left:max(12px,env(safe-area-inset-left));top:calc(max(10px,env(safe-area-inset-top)) + 2px);display:flex;align-items:center;gap:8px;background:var(--coral);border:var(--o);border-radius:14px;padding:5px 13px 6px 10px;font:400 20px/1 var(--fun);rotate:-3deg;box-shadow:0 4px 0 var(--ink)}
#film .rec i{width:14px;height:14px;border-radius:50%;background:var(--red);border:2.5px solid var(--ink);animation:pulse 1s steps(2) infinite}#film .rec span{font:800 14px/1 Figtree,sans-serif;font-variant-numeric:tabular-nums}
#film .skip{position:absolute;right:max(12px,env(safe-area-inset-right));top:max(10px,env(safe-area-inset-top));pointer-events:auto;font:400 19px/1 var(--fun);min-height:48px;padding:8px 20px}
#film .cap{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + var(--bar)*.45);width:max-content;max-width:min(600px,calc(100% - 28px));background:var(--cream);border:4px solid var(--ink);border-radius:20px;padding:9px 20px 11px;text-align:center;box-shadow:0 6px 0 var(--ink);text-wrap:balance}
#film .cap p{margin:0}#film .cap b{display:block;font:400 clamp(20px,5.4vmin,30px)/1.1 var(--fun);margin-top:3px}#film.who .cap p{font:400 clamp(19px,5.2vmin,28px)/1.15 var(--fun)}#film .cap .in{animation:plop .3s cubic-bezier(.3,1.8,.5,1)}
#film .tg{position:absolute;left:0;top:0;display:grid;justify-items:center;white-space:nowrap;will-change:transform}
#film .tg span{overflow:hidden;text-overflow:ellipsis;max-width:min(220px,56vw);border:3px solid var(--ink);border-radius:14px;padding:3px 12px 4px;background:var(--c);font:400 19px/1.15 var(--fun);box-shadow:0 3px 0 var(--ink)}
#film .tg::after{content:"";width:13px;height:13px;margin-top:-7px;background:var(--c);border:3px solid var(--ink);border-width:0 3px 3px 0;rotate:45deg}
#film .th{--c:var(--coral);z-index:2}#film .th span{font-size:22px}#film .gu{--c:var(--sun)}#film .wr{--c:#fff}#film .wr span{font:800 15px/1.2 Figtree,sans-serif}
#film svg{position:absolute;inset:0;width:100%;height:100%}#film .gap{position:absolute;left:0;top:0;z-index:3;background:#fff;border:3px solid var(--ink);border-radius:12px;padding:2px 10px 3px;font:400 clamp(22px,6vmin,34px)/1.1 var(--fun);box-shadow:0 3px 0 var(--ink)}
#film .st::after{display:none}#film .st div{display:grid;justify-items:center;border:3px solid var(--ink);border-radius:14px;padding:3px 9px 5px;background:var(--c);max-width:var(--w,150px);box-shadow:0 3px 0 var(--ink);animation:plop .3s cubic-bezier(.3,1.8,.5,1)}#film .st .hid{background:var(--cream)}
#film .st b,#film .st small{max-width:100%;overflow:hidden;text-overflow:ellipsis}#film .st b{font:400 clamp(16px,4.2vmin,21px)/1.15 var(--fun)}#film .st small{font-size:13px;line-height:1.2}
#film .wipe{position:absolute;inset:-2px -12%;z-index:4;background:repeating-linear-gradient(115deg,var(--sun) 0 60px,#ffd673 60px 120px);border:solid var(--ink);border-width:0 8px;display:grid;place-items:center}#film .wipe b{font:400 clamp(34px,10vmin,76px)/1 var(--fun);rotate:-5deg;text-align:center;padding:0 14%;text-wrap:balance}#film .skip{z-index:5}
#film .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);margin:0}
#film [hidden]{display:none!important}
@media(max-height:430px){#film{--bar:26px}#film .cap{padding:4px 16px 6px;max-width:min(560px,calc(100% - 28px));font-size:15px;bottom:max(8px,env(safe-area-inset-bottom))}#film .bar::after{height:7px}#film .rec{font-size:17px}#film .cap b{font-size:20px;margin-top:0}#film .tg span{font-size:16px}#film .th span{font-size:18px}}
@media(prefers-reduced-motion:reduce){#film .in,#film .st div,#film .rec i{animation:none!important}}`;
const HUE=[['teal','#1fb5a9'],['coral','#e2705c'],['yellow','#ffd36b'],['blue','#5f86c9']],smooth=(a,b,v)=>{v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v)},damp=(a,b,k,dt)=>b+(a-b)*Math.exp(-k*dt),mix=(a,b,k)=>a+(b-a)*k;
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e},put=(e,t)=>{if(e.textContent!==t)e.textContent=t},veil=(e,v)=>{if(e._v!==v){e._v=v;e.toggleAttribute('hidden',v)}},sfx=n=>{if(MH.audio)MH.audio.play(n)};
const plop=e=>{e.classList.remove('in');void e.offsetWidth;e.classList.add('in')};
const far=v=>v<1?Math.max(10,Math.round(v*10)*10)+' cm':(v<10?r1(v):Math.round(v))+' m';
let S=null; // the show that is on

// What is said about a clip: a line when it starts, and one for the big moment. Whoever is watching is "you".
function words(s,c){
  const you=p=>p===s.host.me,name=p=>s.names.get(p)||'Somebody',N=p=>you(p)?'You':name(p),n=p=>you(p)?'you':name(p),was=p=>you(p)?'were':'was';
  const T=c.thief,g=c.guard,l=c.art!==null&&s.W.loot[c.art],A=l&&(l.n||l.name)||'some art',d=c.near===null?'':far(c.near),G=g===null?'':`${N(g)} ${was(g)} ${d} away!`,x=c.t%3,opened=c.doors.some((q,i)=>i&&q[0]>c.key-.4&&(q[1]^c.doors[i-1][1])&~CELL),jail=!!s.W.jail;
  if(c.kind==='steal')return[{grab:[`${N(T)} stole ${A}.`,`${N(T)} borrowed ${A}. For ever.`,`${N(T)} took ${A} for a walk.`][x],take:[`${N(T)} stole ${A}.`,`${N(T)} gave ${A} a new home.`,`${N(T)} tucked ${A} away.`][x],
    cut:[`${N(T)} swapped ${A} for a drawing.`,`${N(T)} took ${A} and left a doodle.`,`${N(T)} hung up a homemade ${A}.`][x],copy:`${N(T)} ${was(T)} busy painting a fake ${A}.`,photo:`${N(T)} took a photo of ${A}. Very suspicious.`,van:`${N(T)} threw ${A} in the van.`}[c.how],
    G||(c.near===null?'Nobody saw a thing.':c.near>6?`The nearest Sergeant was ${d} away. Easy!`:`A Sergeant was only ${d} away, and saw nothing.`)];
  if(c.kind==='cross')return c.how==='bag'?[[`${N(T)} strolled past ${n(g)} with ${A} in the bag.`,`${N(T)} carried ${A} right past ${n(g)}.`,`${N(T)} and ${A} met ${n(g)}.`][x],[`${d}! And not even a whistle.`,`Only ${d}! Nothing to see here.`,`${d} apart. What a poker face!`][x]]:
    c.how==='wet'?[`${N(T)} still had wet paint on both paws.`,`${G} Nobody looked down.`]:[`${N(T)} and ${n(g)} crossed paths.`,`${d}! So close, so clueless.`];
  if(c.kind==='close')return[`${N(g)} blew the whistle. Wrong bunny!`,you(T)?`The real thief was you, ${d} away!`:`The real thief, ${name(T)}, was ${d} away!`];
  if(c.kind==='caught')return[c.how==='loot'?`${N(T)} had ${A} in the bag...`:c.how==='job'?`${N(T)} ${was(T)} right in the middle of it...`:`${N(T)} tried to look like a visitor...`,[`Gotcha! ${N(g)} blew the whistle.`,`Tweeet! ${N(g)} caught ${n(T)}.`,`${N(g)} caught ${n(T)}. ${jail?'Off to jail!':'To the broom cupboard!'}`][x]];
  if(c.kind==='throw')return[`${N(g)} carried ${n(T)} for ${c.walk} second${c.walk>1?'s':''}.`,['And in you go!','Wheee! Straight into jail.','One bunny, delivered.'][x]];
  if(c.kind==='escape')return c.how==='broke'?[`${N(T)} ${was(T)} locked up. Nobody ever gets out of here...`,c.guard!==null&&c.near<8?`...but ${n(T)} did! ${G}`:`...but ${n(T)} did! Bye bye!`]:c.how==='wriggle'?[`${N(g)} had ${n(T)} over the shoulder...`,`Wriggle, wriggle, gone! ${N(T)} got away.`]:
    [`${N(T)} came to visit ${n(c.pal)} in jail.`,G?`Jail door open! ${G}`:'Jail door open! Nobody saw a thing.'];
  return[c.how==='sketch'?`${N(T)} ${was(T)} drawing ${A} behind this door.`:c.how==='loot'?`${N(T)} hid a secret in here.`:`${N(T)} just needed a quiet moment.`,!opened?`Knock knock! ${N(g)} walked off again. Phew!`:c.how==='sketch'?`Knock knock! ${N(g)} found an artist in the toilet.`:`Knock knock! ${N(g)} opened the door on ${n(T)}.`]}
const TITLE={steal:'The big grab',cross:'So close!',close:'Wrong bunny!',caught:'Gotcha!',knock:'Knock knock!',escape:'Jailbreak!',throw:'A little later...'};

function play(host,results,done){
  stop();const rv=results&&results.reveal;if(typeof document==='undefined'||document.hidden||!window.THREE||!MH.actors||!MH.actors.figure||!host||!host.W||!rv||!Array.isArray(rv.looks))return false;
  const people=rv.looks.filter(l=>l&&l.looks&&l.looks.length),thieves=people.filter(l=>l.role==='thief'),clips=[];
  for(const c of rv.clips||[])try{const tr=unpack(c);if(!(tr.length===c.ents.length&&tr.every(t=>t.x.every(v=>v===v))))continue;clips.push({c,tr});if(c.end&&host.W.jail){const e={...c.end,kind:'throw',how:'',thief:c.thief,guard:c.guard,art:null,near:null,t:c.t+c.end.walk};clips.push({c:e,tr:unpack(e)})}}catch(e){console.error('replay',e)}
  if(!thieves.length&&!clips.length)return false;
  const W=host.W,s=S={host,W,results,rv,done,clips,people,thieves,names:new Map(people.map(l=>[l.pid,l.name])),at:-1,clock:0,real:0,figs:[],props:[],off:[],cam:{yaw:0,pitch:0,fov:50,snap:true},wipe:null,
    keep:{p:{...W.p},fov:host.cam.fov,figures:!host.figures||host.figures.visible,clouds:W.clouds,rings:W.rings,cell:!!(W.jail&&W.jail.open),shut:(W.stalls||[]).map(c=>c.shut),loot:W.loot.map(l=>({state:l.state,look:l.look,got:l.got,fake:l.fake,tilt:l.tilt}))}};
  try{W.clouds=[];W.rings=[];if(host.figures)host.figures.visible=false;screen(s);MH.replay.on=true;go(s,clips.length?0:'who')}catch(e){console.error('replay',e);stop();return false}
  return true}

function screen(s){
  if(!document.getElementById('filmcss')){const st=el('style');st.id='filmcss';st.textContent=CSS;document.head.append(st)}
  const r=s.root=el('div'),NS='http://www.w3.org/2000/svg',svg=s.svg=document.createElementNS(NS,'svg'),mute=e=>{e.setAttribute('aria-hidden','true');return e};r.id='film';r.setAttribute('role','region');r.setAttribute('aria-label','Replay');
  s.line=[0,1].map(i=>{const l=document.createElementNS(NS,'line');l.setAttribute('stroke',i?'#ffc94d':'#2b0a16');l.setAttribute('stroke-width',i?5:11);l.setAttribute('stroke-linecap','round');if(i)l.setAttribute('stroke-dasharray','2 12');svg.append(l);return l});
  s.tags=mute(el('div'));s.gap=mute(el('div','gap'));s.rec=mute(el('div','rec'));s.rec.append(el('i'),'Replay',s.time=el('span'));s.cap=mute(el('div','cap'));s.cap.append(s.p1=el('p'),s.p2=el('b'));
  s.skip=el('button','skip go','Skip');s.skip.type='button';s.say=el('p','sr');s.say.setAttribute('role','status');s.wiper=mute(el('div','wipe'));s.wiper.append(el('b'));
  r.append(el('div','bar up'),el('div','bar dn'),mute(svg),s.tags,s.gap,s.cap,s.rec,s.wiper,s.skip,s.say);veil(s.gap,true);veil(svg,true);veil(s.cap,true);
  const on=(t,e,f,o)=>{t.addEventListener(e,f,o);s.off.push(()=>t.removeEventListener(e,f,o))};let last=0;
  const next=()=>{const t=performance.now();if(S!==s||t-last<250)return;last=t;skip(s)};on(s.skip,'click',next);
  on(window,'keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||!/^(Enter|NumpadEnter|Space|Escape|KeyX)$/.test(e.code))return;e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)next()},true); // a key still held from play skips nothing
  on(document,'visibilitychange',()=>{if(document.hidden)end(s)});
  document.body.classList.add('film');document.body.append(r);s.skip.focus({preventScroll:true})}
function skip(s){if(s.at==='who'||s.wipe&&s.wipe.to==='who'||!s.thieves.length)end(s);else go(s,'who')} // first to the reveal, then to the results
function end(s){if(S!==s)return;const d=s.done;stop();if(d)d()}
function stop(){
  const s=S;MH.replay.on=false;if(!s)return;S=null;
  try{for(const f of s.off)f();if(s.root)s.root.remove();document.body.classList.remove('film');clean(s)}catch(e){console.error('replay',e)}
  const W=s.W,k=s.keep,p=W.p;for(const a in p)if(!(a in k.p))delete p[a];Object.assign(p,k.p);W.clouds=k.clouds;W.rings=k.rings;(W.stalls||[]).forEach((c,i)=>{c.shut=k.shut[i]});if(W.jail)W.jail.open=k.cell;
  W.loot.forEach((l,i)=>{Object.assign(l,k.loot[i]);delete l.van});if(s.host.figures)s.host.figures.visible=k.figures;s.host.cam.fov=k.fov;s.host.cam.updateProjectionMatrix()}
function clean(s){for(const f of s.figs){if(f.f.group.parent)f.f.group.parent.remove(f.f.group);f.f.dispose()}s.figs=[];for(const o of s.props){if(o.parent)o.parent.remove(o);o.traverse(q=>{if(q.geometry)q.geometry.dispose();for(const m of q.material?[].concat(q.material):[]){if(m.map)m.map.dispose();m.dispose()}})}s.props=[];s.tags.replaceChildren()}

// A striped curtain sweeps over the picture; what is new gets built behind it.
function go(s,to){
  if(s.wipe&&s.wipe.to==='who')return;s.wipe={to,t:0,built:false,hold:to===0||to==='who'?.45:.3};put(s.wiper.firstChild,to==='who'?s.clips.length?'Who was it?':s.thieves.length>1?'Who were the thieves?':'Who was the thief?':TITLE[s.clips[to].c.kind]);
  if(to==='who')put(s.skip,'Results');sfx(to==='who'?'stamp':'throw');veil(s.wiper,false);sweep(s,0)}
function sweep(s,dt){const w=s.wipe,IN=.22;if(!w)return;w.t+=dt;let x=0;
  if(w.t<IN)x=-1+smooth(0,IN,w.t);else if(!w.built){w.built=true;w.t=IN;clean(s);veil(s.gap,true);veil(s.svg,true);s.at=w.to;if(w.to==='who')stage(s);else scene(s,w.to)}else if(w.t>IN+w.hold)x=smooth(IN+w.hold,IN*2+w.hold,w.t);
  s.wiper.style.transform=s.host.calm?'none':`translateX(${(x*112).toFixed(1)}%)`;s.wiper.style.opacity=s.host.calm?1-Math.abs(x):1;if(w.built&&x>=1){s.wipe=null;veil(s.wiper,true)}}
function tick(dt,time){const s=S;if(!s)return;
  try{sweep(s,dt);s.real+=dt;const run=!s.wipe||s.wipe.built&&s.wipe.t>.4?dt:0;let sp=1;
    if(s.at==='who')parade(s,run,dt);else if(s.at>=0)sp=reel(s,run,dt);if(S!==s)return;
    for(let i=s.W.clouds.length;i--;)if((s.W.clouds[i].t-=dt)<=0)s.W.clouds.splice(i,1);
    if(s.fresh){s.fresh=false;s.host.world.sync(s.W,1,time);s.host.world.sync(s.W,1,time)}else s.host.world.sync(s.W,dt*sp,time);
  }catch(e){console.error('replay',e);end(s)}}

// ----- a clip -----
const fig=(s,kind,who,hue,floor)=>{const id=MH.party.WHO[who]||MH.party.WHO[0],h=HUE[hue]||HUE[0],f=MH.actors.figure(kind,id,kind==='sergeant'?{floor}:{floor,outfit:{seed:id+h[0],neck:'scarf',scarf:h[1],bag:'none'}}),o={f,q:{x:0,y:0,z:0,a:0,speed:0,act:null}};s.host.scene.add(f.group);s.figs.push(o);return o};
const tag=(s,cls,text)=>{const e=el('div','tg '+cls);e.append(el('span','',text));s.tags.append(e);return e};
function dress(s,id,st,copy){ // one piece of art as it was then
  const l=s.W.loot[id],k=s.keep.loot[id];if(!l)return;if(st==='v'){l.van=true;return}
  if(st==='f'){const m=/^(\d+?)([cxyz-]*):(-?\d+)(?:#(\d+))?$/.exec(copy||''),n=m&&m[4]?+m[4]:0,d=n?(s.rv.draws&&s.rv.draws[n])||(s.host.draws&&s.host.draws.get&&s.host.draws.get(n)):null;
    if(m&&(!n||d)){const C=MH.art&&MH.art.copyShapes?MH.art.copyShapes(l.seed).answers:null,f={score:+m[1]/10,picks:[...m[2]].map((q,i)=>q==='-'?null:((C?C[i]:0)+'cxyz'.indexOf(q))%4),tilt:+m[3]/100};if(d)f.draw=d;Object.assign(l,{state:'fake',look:'fake',got:false,fake:f,tilt:f.tilt});return}
    st=n?'r':'e'} // a drawing that did not come along is never made up
  if(st==='e')Object.assign(l,{state:'empty',look:'empty',got:true,fake:null,tilt:0});else Object.assign(l,{state:'real',look:'real',got:false,fake:null,tilt:k.look==='real'?k.tilt:0})}
function scene(s,i){
  const {c,tr}=s.clips[i],W=s.W,floor=(x,z)=>MH.core.floorY(W,x,z),n=s.clips.filter(q=>q.c.kind!=='throw').length,want=Math.min(c.len,c.kind==='throw'?9:[5.4,4.5,3.7][n-1]||3.7);
  let a=clamp(c.key-want*.6,0,c.len-want),b=a+want;const big=c.art!==null&&c.kind==='steal'?c.arts.find(q=>q[1]===c.art&&q[2]!=='v'):null;if(big){a=Math.max(0,Math.min(a,big[0]-.8));b=Math.min(c.len,Math.max(b,big[0]+.7))}
  if(c.kind==='caught')b=Math.min(c.len,Math.max(b,c.key+1.5));
  const o=s.clip={c,tr,a,b,u:a,arts:c.arts.slice(),doors:c.doors.slice(),said:0,hold:0,floor,cast:[],shots:[],shot:-1,words:words(s,c)};
  W.loot.forEach((l,j)=>{delete l.van;dress(s,j,c.was[j]||'r',c.fk[j])});W.clouds.length=0;(W.stalls||[]).forEach(q=>{q.shut=false});if(W.jail)W.jail.open=false;news(s,o,true);s.fresh=true;s.cam.snap=true;
  c.ents.forEach((e,j)=>{o.cast.push(Object.assign(fig(s,e.sgt?'sergeant':'bunny',e.who,e.hue,floor),{lead:j===0||j===1&&c.guard!==null}))});
  const T=THREE,ring=o.ring=new T.Mesh(new T.RingGeometry(.42,.56,40),new T.MeshBasicMaterial({color:MH.col('#ff7d6b'),transparent:true,opacity:.9,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.renderOrder=4;s.host.scene.add(ring);s.props.push(ring);
  o.tT=tag(s,'th',s.names.get(c.thief)||'The thief');if(c.guard!==null)o.tG=tag(s,'gu','Sergeant '+(s.names.get(c.guard)||''));if(c.wrong>0)o.tW=tag(s,'wr','Just a visitor');
  direct(s,o);put(s.time,`${c.t/60|0}:${String(Math.floor(c.t%60)).padStart(2,'0')}`);put(s.p1,o.words[0]);put(s.p2,'');veil(s.p2,true);veil(s.cap,false);put(s.say,o.words.join(' '))}
// where everybody is at second u, between the frames
function spot(o,j,u){const t=o.tr[j],n=o.c.n,q=clamp(u/o.c.dt,0,n-1),i=Math.min(n-2,Math.floor(q)),f=q-i,far=(i,k)=>Math.hypot(t.x[k]-t.x[i],t.z[k]-t.z[i]),jump=far(i,i+1)>1.1,h=i>0&&far(i-1,i)<1.1?i-1:i,l=i<n-2&&far(i+1,i+2)<1.1?i+2:i+1;
  const C=v=>{if(jump)return v[f<.5?i:i+1];const b=v[i],c=v[i+1],m0=(c-v[h])/(i+1-h),m1=(v[l]-b)/(l-i);return b+f*(m0+f*(3*(c-b)-2*m0-m1+f*(2*(b-c)+m0+m1)))},k=f<.5?i:i+1;
  return{x:C(t.x),z:C(t.z),a:t.a[i]+adiff(t.a[i],t.a[i+1])*f,air:Math.max(0,mix(t.air[i],t.air[i+1],f)),st:t.st[k]&31,f:t.f[k],speed:jump?0:far(i,i+1)/o.c.dt}}
function news(s,o,quiet){ // the art and the doors that changed up to now
  while(o.arts.length&&o.arts[0][0]<=o.u){const q=o.arts.shift();dress(s,q[1],q[2],q[3]);if(!quiet&&q[1]===o.c.art)sfx(q[2]==='v'?'van':q[2]==='f'?'clink':'take')}
  while(o.doors.length&&o.doors[0][0]<=o.u){const m=o.doors.shift()[1];(s.W.stalls||[]).forEach((c,i)=>{const v=!!(m>>i&1);if(c.shut!==v){c.shut=v;if(!quiet&&o.c.kind==='knock')sfx('door')}});const j=s.W.jail,v=!!(m&CELL);if(j&&j.open!==v){j.open=v;if(!quiet&&/throw|escape/.test(o.c.kind))sfx('door')}}}
function pose(s,o,dt){
  const c=o.c,ST=MH.party.STATES,now=o.cast.map((f,j)=>spot(o,j,o.u)),load=new Map(); // who carries whom: somebody over a shoulder is exactly where the Sergeant is
  now.forEach((p,j)=>{if(ST[p.st]!=='carried'||p.f&8)return;let b=-1,d=.6;now.forEach((g,i)=>{const e=g.f&8||!c.ents[i].sgt?9:Math.hypot(g.x-p.x,g.z-p.z);if(e<d){d=e;b=i}});if(b>=0){load.set(b,c.ents[j].id);p.x=now[b].x;p.z=now[b].z;p.a=now[b].a;p.air=0}});
  o.at=o.cast.map((f,j)=>{const p=now[j],q=f.q;let gone=!!(p.f&8),act=ST[p.st]||null;
    if(j===0&&c.kind==='caught'&&act!=='carried'&&!s.W.jail&&(gone||o.u>c.key-.05)){gone=o.u-c.key>.75;act='caught'} // the old levels: held still for a moment, then off to the cupboard
    if(gone&&f.here&&c.ents[j].pid!==null&&!c.ents[j].sgt){s.W.clouds.push({x:p.x,y:o.floor(p.x,p.z),z:p.z,t:1.4});sfx('puff')}f.here=!gone;
    if(act==='thrown'){const t=o.tr[j];let i=Math.min(c.n-1,Math.round(o.u/c.dt));while(i>0&&t.st[i-1]===p.st)i--;q.k=clamp((o.u-i*c.dt)/MH.party.JAIL.fly,0,1)}
    q.x=p.x;q.z=p.z;q.y=o.floor(p.x,p.z)+(p.f&2?MH.PLINTH:0);q.a=p.a;q.speed=/^(caught|carried|thrown|jailed)$/.test(act)?0:p.speed;q.act=act==='idle'?null:act;q.pose=act==='pose';q.air=p.air;q.food=!!(p.f&4);q.roll=p.f>>4&3;q.carry=c.ents[j].sgt?load.has(j)?load.get(j):null:!!(p.f&1);q.own=f.lead;f.f.group.visible=!gone;if(!gone)f.f.sync(q,dt,s.clock);
    return{x:p.x,y:q.y+p.air,z:p.z,a:p.a,gone}});
  const t=o.at[0];o.ring.visible=!t.gone;o.ring.position.set(t.x,o.floor(t.x,t.z)+.035,t.z);o.ring.scale.setScalar(1+.1*Math.sin(s.real*5))}
function reel(s,run,dt){
  const o=s.clip,c=o.c;let k=mix(.3,1,smooth(.16,.62,Math.abs(o.u-c.key)));if(o.u<o.b)o.u=Math.min(o.b,o.u+run*k);else{k=.25;o.hold+=run}if(!run)k=0; // slow motion round the closest moment
  s.clock+=dt*k;news(s,o);pose(s,o,dt*k);
  if(!o.said&&(o.u>=c.key-.12||o.u>=o.b)){o.said=1;put(s.p2,o.words[1]);veil(s.p2,false);plop(s.p2);sfx(c.kind==='caught'||c.kind==='close'?'spot':c.kind==='throw'?'clang':c.kind==='escape'?'win':c.kind==='knock'?'knock':'pop')}
  shoot(s,o,dt);labels(s,o);
  if(o.hold>(c.kind==='caught'||c.kind==='throw'?.6:.9)&&!s.wipe){if(s.at+1<s.clips.length)go(s,s.at+1);else if(s.thieves.length)go(s,'who');else end(s)}
  return k}

// ----- the camera: tries places all round the action and takes the one that sees most, without looking through anything -----
const awning=(W,x,y,z)=>{const L=W.L,t=L&&L.main&&L.truck,e=t&&L.eat&&L.eat[0];if(!e||y<1.6)return false;const X=t[0]+.5,Z=t[1]+.5,c=Math.cos(t[2]),s=Math.sin(t[2]),v=(x,z)=>(z-Z)*c-(x-X)*s,q=v(x,z)*(v(e[0]+.5,e[1]+.5)<0?-1:1),f=MH.core.floorY(W,x,z);return q>.6&&q<1.8&&Math.abs((x-X)*c+(z-Z)*s)<2.3&&y<f+2.9&&y>f+1.85}; // the food truck's awning and its lamps
const blocked=(W,x,y,z)=>MH.world.blocks(W,x,y,z)||awning(W,x,y,z),PAD=[[0,0,0],[.24,0,0],[-.24,0,0],[0,0,.24],[0,0,-.24],[0,.2,0],[0,-.2,0]],free=(W,x,y,z)=>PAD.every(([a,b,c])=>!blocked(W,x+a,y+b,z+c));
function sees(W,a,b){const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,n=Math.max(2,Math.ceil(Math.hypot(dx,dy,dz)/.16));for(let i=1;i<n;i++){const k=i/n;if(blocked(W,a.x+dx*k,a.y+dy*k,a.z+dz*k))return false}return true}
function open(s,a,b){ // nothing solid that is really drawn stands between a and b
  const T=THREE,R=s.ray=s.ray||new T.Raycaster(),A=new T.Vector3(a.x,a.y,a.z),D=new T.Vector3(b.x-a.x,b.y-a.y,b.z-a.z),far=D.length();if(!s.solid){const ours=new Set(s.figs.map(f=>f.f.group).concat(s.props));s.solid=[];const go=o=>{if(ours.has(o)||o===s.host.figures||o.isSprite||o.isPoints)return;if(o.isMesh&&o.geometry&&o.geometry.attributes.position){const m=[].concat(o.material)[0];if(m&&!m.transparent&&m.depthWrite!==false&&m.side!==T.BackSide){if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();s.solid.push(o)}}o.children.forEach(go)};go(s.host.scene)}
  R.set(A,D.normalize());R.near=0;R.far=Math.max(.1,far-.35);const S0=new T.Sphere(),hits=[];for(const o of s.solid){S0.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);if(A.distanceTo(S0.center)>S0.radius+far||!R.ray.intersectsSphere(S0))continue;o.raycast(R,hits);if(hits.length)return false}return true}
const shape=s=>{const [w,h]=s.host.size();return w/h},widest=a=>a<.8?70:56,head=(p,h)=>({x:p.x,y:p.y+(h||.8),z:p.z});
function fit(C,pts,asp){ // where to look and how wide, to have all of pts in the picture. pts: {x,y,z,w: how much it matters,h}, the first is the thief
  const m=pts[0],yaw=Math.atan2(m.z-C.z,m.x-C.x);let lo=9,hi=-9,up=-9,dn=9;
  for(const p of pts){const d=Math.max(.6,Math.hypot(p.x-C.x,p.z-C.z)),y=adiff(yaw,Math.atan2(p.z-C.z,p.x-C.x))*p.w,e=Math.min(.6,.5/d),a=Math.atan2(m.y+1.45-C.y,d),b=Math.atan2(m.y-C.y,d),k=p===m?1:p.w;lo=Math.min(lo,y-e*k);hi=Math.max(hi,y+e*k);if(p===m){up=a;dn=b}up=Math.max(up,mix(up,Math.atan2(p.y+(p.h||1.45)-C.y,d),k));dn=Math.min(dn,mix(dn,Math.atan2(p.y-C.y,d),k))}
  const v=(up-dn)*.75,h=Math.atan(Math.tan(Math.min(1.3,(hi-lo)/2))/asp),fov=Math.max(v,h)*2;return{yaw:yaw+(lo+hi)/2,pitch:(up+dn)/2-fov*.07,fov:fov*180/Math.PI}}
function points(s,o,at,u){
  const P=j=>{if(at)return at[j];const p=spot(o,j,u);p.y=o.floor(p.x,p.z)+p.air;return p},t=P(0),c=o.c,out=[{x:t.x,y:t.y,z:t.z,w:1}],to=(g,a,b)=>1-smooth(a,b,Math.hypot(g.x-t.x,g.z-t.z));
  if(c.guard!==null){const g=P(1);out.push({x:g.x,y:g.y,z:g.z,w:c.kind==='knock'?1:c.kind==='throw'?mix(1,.35,smooth(c.key,c.key+.6,u)):to(g,6,9.5),h:1.75,g:1})}
  if(c.wrong>0){const g=P(c.wrong);out.push({x:g.x,y:g.y,z:g.z,w:to(g,5,8)})}
  if(c.art!==null&&c.kind==='steal'){const l=s.W.loot[c.art],g={x:l.x+(l.nx||0)*.1,z:l.z+(l.nz||0)*.1};out.push({...g,y:o.floor(l.x+(l.nx||0)*.6,l.z+(l.nz||0)*.6)+.5,w:.7*to(g,2,4),h:1.4,art:l})}
  return out}
function direct(s,o){ // one shot if it can show it all, or a second one from shortly before the big moment
  const c=o.c,one=pick(s,o,o.a,o.b);if(c.kind!=='throw'&&one.vis<.84&&c.key-o.a>1.7){const m=c.key-1.05,A=pick(s,o,o.a,m),B=pick(s,o,m,o.b);if(A.vis+B.vis>one.vis*2+.12){o.shots=[{...A,to:m},{...B,to:99}];return}}o.shots=[{...one,to:99}]}
function pick(s,o,u0,u1){
  const W=s.W,c=o.c,asp=shape(s),max=widest(asp),key=clamp(c.kind==='throw'?c.key+.75:c.key,u0,u1),K=points(s,o,null,key),t=K[0],g=K.find(p=>p.g),near=g&&g.w>.3,mx=near?(t.x+g.x)/2:t.x,mz=near?(t.z+g.z)/2:t.z,by=t.y;
  const us=[key];for(let i=0;i<6;i++)us.push(mix(u0,u1,i/5));const P=us.map(u=>points(s,o,null,u)),all=o.tr.map((_,j)=>us.map(u=>spot(o,j,u))),stall=c.kind==='knock'?(W.stalls||[]).find(q=>MH.core.inStall(q,t)):null,facing=spot(o,0,key).a,list=[],art=K.find(p=>p.art);
  for(const r of asp<.8?[3.4,4.4,5.6,7.2]:[2.6,3.4,4.5,6])for(const h of [1.15,1.75,2.5])for(let i=0;i<24;i++){const a=i/24*TAU,C={x:mx+Math.cos(a)*r,y:by+h,z:mz+Math.sin(a)*r};if(!free(W,C.x,C.y,C.z)||(stall&&(C.x-stall.x)*stall.dx+(C.z-stall.z)*stall.dz<stall.d/2+.35))continue;
    const vT=sees(W,C,head(t)),vG=!g||sees(W,C,head(g,1.1));if(!vT&&!vG)continue;const f=fit(C,K,asp),d=Math.hypot(C.x-t.x,C.z-t.z),fov=clamp(f.fov,26,max);
    let v=(vT?2.4:0)+(vG?near?1.8:.4:0)+Math.min(.5,.55/(d*Math.tan(fov*Math.PI/360)))*2-Math.max(0,f.fov-max)*.07-Math.max(0,26-f.fov)*.02-Math.abs(h-1.6)*.12+.35*Math.cos(adiff(facing,Math.atan2(C.z-t.z,C.x-t.x)));
    if(near){const q=Math.abs(Math.sin(adiff(Math.atan2(g.z-t.z,g.x-t.x),a)));v+=asp<.8?.6-q*.5:q*.7}
    if(art&&art.w>.3){const l=art.art,wall=l.nx||l.nz;v+=(!wall||(C.x-l.x)*l.nx+(C.z-l.z)*l.nz>.6)&&sees(W,C,{x:l.x+(l.nx||0)*.35,y:art.y+1,z:l.z+(l.nz||0)*.35})?.8:-.3}
    list.push({C,v})}
  list.sort((a,b)=>b.v-a.v);let best=null;const good=[];
  for(const {C,v} of list.slice(0,26)){let vis=0,sum=0,hit=0;us.forEach((u,i)=>{const w=i?1:2.5,p=P[i],e=p[0],q=p.find(p=>p.g);sum+=w*1.6;if(sees(W,C,head(e)))vis+=w;if(!q||q.w<.3||sees(W,C,head(q,1.1)))vis+=w*.6;
      const D=(e.x-C.x)**2+(e.z-C.z)**2||1;all.forEach((tr,j)=>{const b=tr[i];if(b.f&8)return;if(Math.hypot(b.x-C.x,b.z-C.z)<1.15)hit++;if(!j||j===1&&g)return;const k=((b.x-C.x)*(e.x-C.x)+(b.z-C.z)*(e.z-C.z))/D;if(k>.1&&k<.9&&C.y<by+2&&Math.hypot(C.x+(e.x-C.x)*k-b.x,C.z+(e.z-C.z)*k-b.z)<.3)hit+=.35*w})}); // nobody in front of the lens
    good.push({C,vis:vis/sum,n:v+vis/sum*5-hit*.6})}
  // the best few have to pass a look at the real things in the way as well: stands, plants, statues, lamps
  good.sort((a,b)=>b.n-a.n);let top=-99;for(const q of good.slice(0,8)){let bad=0,sum=0;if(!stall)for(const [u,w] of [[0,2],[1,1],[3,1],[6,1]]){const p=P[u],g=p.find(p=>p.g);sum+=w*1.5;if(!open(s,q.C,head(p[0],.7)))bad+=w;if(g&&g.w>.3&&!open(s,q.C,head(g,1.1)))bad+=w*.5}const n=q.n-(sum?bad/sum*8:0);if(n>top){top=n;best={...q,n,vis:q.vis*(sum?1-bad/sum:1)}}if(!bad)break}
  if(!best){const a=facing+Math.PI*.8,y=by+1.7;let r=.4;while(r<3.4&&free(W,t.x+Math.cos(a)*(r+.2),y,t.z+Math.sin(a)*(r+.2)))r+=.2;best={C:{x:t.x+Math.cos(a)*r,y,z:t.z+Math.sin(a)*r},vis:.5,n:0}}
  const dx=mx-best.C.x,dz=mz-best.C.z,l=Math.hypot(dx,dz)||1,m=Math.min(.55,l*.14),E={x:best.C.x+dx/l*m,y:best.C.y,z:best.C.z+dz/l*m};best.E=!s.host.calm&&free(W,E.x,E.y,E.z)?E:best.C;best.from=u0;best.till=u1;return best} // a slow push forward, where there is room
function shoot(s,o,dt){
  let i=0;while(o.shots[i].to<o.u)i++;const q=o.shots[i],cut=i!==o.shot;o.shot=i;const k=smooth(q.from,q.till,o.u),C={x:mix(q.C.x,q.E.x,k),y:q.C.y,z:mix(q.C.z,q.E.z,k)},asp=shape(s),f=fit(C,points(s,o,o.at,o.u),asp);
  if(!s.host.calm)f.fov*=mix(.93,1.04,smooth(.2,1,Math.abs(o.u-o.c.key)));aim(s,C,f,dt,cut,24,widest(asp));
  const p=s.W.p,t=o.at[0],inside=o.c.kind==='knock'&&(s.W.stalls||[]).some(c=>c.shut&&MH.core.inStall(c,t));p.x=inside?t.x:C.x;p.z=inside?t.z:C.z;p.y=o.floor(p.x,p.z);p.stall=null} // the world shows what can be seen from here, and makes the door of the cubicle you are in thin
function aim(s,C,f,dt,snap,lo,hi){const c=s.cam,cam=s.host.cam,fov=clamp(f.fov,lo,hi);if(snap||c.snap){c.yaw=f.yaw;c.pitch=f.pitch;c.fov=fov;c.snap=false}else{c.yaw+=adiff(c.yaw,f.yaw)*(1-Math.exp(-dt*5));c.pitch=damp(c.pitch,f.pitch,5,dt);c.fov=damp(c.fov,fov,3.5,dt)}
  cam.position.set(C.x,C.y,C.z);cam.lookAt(C.x+Math.cos(c.yaw)*Math.cos(c.pitch),C.y+Math.sin(c.pitch),C.z+Math.sin(c.yaw)*Math.cos(c.pitch));if(Math.abs(cam.fov-c.fov)>.01){cam.fov=c.fov;cam.updateProjectionMatrix()}cam.updateMatrixWorld(true)}
let V3=null;const project=(s,x,y,z)=>{V3=V3||new THREE.Vector3();const [w,h]=s.host.size();V3.set(x,y,z).project(s.host.cam);return{x:(V3.x+1)/2*w,y:(1-V3.y)/2*h,off:V3.z>1||Math.abs(V3.x)>1.02||Math.abs(V3.y)>1.05}};
const move=(e,x,y,ax,ay)=>{e.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${ax}%,${ay}%)`};
function labels(s,o){
  const [w,h]=s.host.size(),t=o.at[0],put1=(e,p,up)=>{if(!e)return;const q=p.gone?{off:true}:project(s,p.x,p.y+up,p.z);veil(e,q.off);if(q.off)return;const wide=e._w=e._w||e.offsetWidth,half=wide/2+8;list.push({e,wide,x:clamp(q.x,half,Math.max(half,w-half)),y:clamp(q.y,Math.min(104,h*.27),h)})},list=[];
  put1(o.tT,t,1.42);put1(o.tG,o.at[1],1.95);put1(o.tW,o.at[o.c.wrong],1.42);
  list.sort((p,q)=>q.y-p.y);for(let i=1;i<list.length;i++)for(let k=0;k<i;k++){const p=list[i],q=list[k];if(Math.abs(p.x-q.x)<(p.wide+q.wide)/2+4&&q.y-p.y<42)p.y=q.y-42} // never one name on top of another
  for(const p of list)move(p.e,p.x,p.y,-50,-100);
  const on=o.tG&&o.said&&o.c.near!==null&&!t.gone&&o.c.kind!=='knock'&&o.c.kind!=='caught'&&Math.abs(o.u-o.c.key)<.5,p=on&&project(s,t.x,t.y+.62,t.z),q=on&&project(s,o.at[1].x,o.at[1].y+.8,o.at[1].z),show=!!(on&&!p.off&&!q.off);veil(s.svg,!show);veil(s.gap,!show);
  if(show){for(const l of s.line){l.setAttribute('x1',p.x);l.setAttribute('y1',p.y);l.setAttribute('x2',q.x);l.setAttribute('y2',q.y)}put(s.gap,far(o.c.near));move(s.gap,(p.x+q.x)/2,(p.y+q.y)/2+18,-50,0)}}

// ----- who was who: a little theatre of its own beside the museum, under the same light -----
function theatre(wide){
  const T=THREE,g=new T.Group(),col=MH.col,add=(geo,m,x,y,z)=>{const q=new T.Mesh(geo,m);q.position.set(x,y,z);g.add(q);return q},cv=document.createElement('canvas');cv.width=1024;cv.height=640;
  const k=cv.getContext('2d');k.fillStyle='#ffc94d';k.fillRect(0,0,1024,640);k.fillStyle='#ffdc8a';for(let i=0;i<18;i++){const a=i/18*TAU;k.beginPath();k.moveTo(512,420);k.arc(512,420,900,a,a+TAU/36);k.fill()}
  k.lineWidth=7;k.strokeStyle='#2b0a16';k.lineJoin='round';for(const m of [1,-1])for(let i=4;i>=0;i--){const x=512+m*(512-i*44);k.fillStyle=i%2?'#e9604f':'#ff7d6b';k.beginPath();k.moveTo(x,-10);k.lineTo(x-m*46,-10);k.quadraticCurveTo(x-m*(40-i*2),320,x-m*(62-i*5),660);k.lineTo(x,660);k.closePath();k.fill();k.stroke()}
  for(let i=0;i<13;i++){const x=i*86;k.fillStyle=i%2?'#e9604f':'#ff7d6b';k.beginPath();k.moveTo(x-43,-10);k.lineTo(x-43,40);k.arc(x,40,43,Math.PI,0,true);k.lineTo(x+43,-10);k.fill();k.stroke()}
  const tx=new T.CanvasTexture(cv);tx.encoding=T.sRGBEncoding;const bw=Math.max(17,wide*2+12);add(new T.PlaneGeometry(bw,bw*.625),new T.MeshBasicMaterial({map:tx}),0,bw*.625/2-1.6,-4.6);
  add(new T.BoxGeometry(bw+4,.4,13),new T.MeshLambertMaterial({color:col('#d9925a')}),0,-.2,1.5).receiveShadow=true;const seam=new T.MeshBasicMaterial({color:col('#a5603a')});for(let i=-7;i<8;i++)add(new T.PlaneGeometry(.04,13),seam,i*bw/14,.004,1.5).rotation.x=-Math.PI/2;
  return g}
function stage(s){
  const W=s.W,asp=shape(s),T=THREE,guards=s.people.filter(l=>l.role==='sergeant'),th=s.thieves,per=asp<.8?3:asp<1.8?4:8,rows=[],gap=asp<.8?1.42:1.5;
  if(per===8||th.length+guards.length<=per)rows.push([...guards.slice(0,1),...th,...guards.slice(1)]);else{for(let i=0;i<th.length;i+=per)rows.push(th.slice(i,i+per));if(guards.length)rows.push(guards)}
  const wide=Math.max(...rows.map(r=>r.length))*gap/2,o=s.stage={t:0,x:-90,z:-60,cards:[],wide,gap,high:(rows.length-1)*.8},g=theatre(wide);g.position.set(o.x,0,o.z);s.host.scene.add(g);s.props.push(g);
  rows.forEach((r,i)=>{if(!i)return;const box=(w,h,d,c,y)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:MH.col(c)}));b.position.set(0,y,-i*1.2);b.receiveShadow=b.castShadow=true;g.add(b)};box(r.length*gap+.5,i*.8-.1,1.1,i%2?'#8fe3c0':'#ffb5a3',i*.4-.05);box(r.length*gap+.62,.1,1.22,'#fff6ea',i*.8-.05)}); // steps for those behind
  rows.forEach((r,i)=>r.forEach((l,j)=>{const sg=l.role==='sergeant',c={l,sg,x:o.x+(j-(r.length-1)/2)*gap,y:i*.8,z:o.z-i*1.2,looks:l.looks.slice(sg?-1:-3),k:0,hop:0,open:sg};
    c.figs=c.looks.map((q,n)=>{const f=fig(s,sg?'sergeant':'bunny',q.who,q.hue,()=>c.y);Object.assign(f.q,{x:c.x,y:c.y,z:c.z,a:Math.PI/2,own:true});f.f.group.visible=!n;return f});
    c.tag=el('div','tg st '+(sg?'gu':'th'));c.card=el('div',sg?'':'hid');c.card.append(c.b=el('b','',sg?l.name:'?'),c.small=el('small','',sg?'Sergeant':fur(c.looks[0])));c.tag.append(c.card);s.tags.append(c.tag);o.cards.push(c)}));
  o.turn=o.cards.filter(c=>!c.sg);o.jailbird=o.turn.filter(c=>c.l.jail>=10&&W.jail).sort((a,b)=>b.l.jail-a.l.jail)[0]||null;o.each=clamp(4.6/Math.max(1,o.turn.length),.85,1.7);let t=.45;for(const c of o.turn){c.at=t;c.change=(c.looks.length-1)*.4;t+=o.each+c.change}o.last=t+.25;o.end=o.last+3;
  for(const l of W.loot)delete l.van;W.clouds.length=0;s.root.classList.add('who');veil(s.rec,true);veil(s.p2,true);put(s.p1,th.length>1?'The thieves were...':'The thief was...');veil(s.cap,!th.length);s.cam.snap=true;s.fresh=true;
  put(s.say,[...o.turn.map((c,i)=>line(s,c,i)),ending(s)].join(' '))}
const fur=q=>{const c=(MH.CAST||[]).find(c=>c.id===MH.party.WHO[q.who]);return c?c.name:'a bunny'};
function line(s,c,i){const you=c.l.pid===s.host.me,n=you?'you':c.l.name,N=you?'You':c.l.name,L=c.looks,q=L[L.length-1],D=fur(q),was=you?'were':'was',scarf=`the ${(HUE[q.hue]||HUE[0])[0]} scarf`;
  if(c===s.stage.jailbird)return`${N} ${was} ${D}, and sat in jail for ${ages(c.l.jail)}!`;
  if(L.length>1&&fur(L[L.length-2])!==D)return`First ${fur(L[L.length-2])}, then ${D}: both were ${n}!`;return[`${D} with ${scarf} was ${n} all along!`,`${N} ${was} hiding inside ${D}!`,`That nice ${D}? It was ${n}!`,`${D} with ${scarf}? ${N}, of course!`][(i+Math.floor(s.results.time||0))%4]}
const ages=t=>t<60?t+' seconds':t<90?'a whole minute':Math.round(t/60)+' minutes';
const ending=s=>s.results.winner==='thieves'?'And they got away with it!':s.results.winner?'And the museum is safe.':'What a night!';
function parade(s,run,dt){
  const o=s.stage,win=s.results.winner,asp=shape(s),all=o.t>=o.last;o.t+=run;s.clock+=dt;let hot=null;const say=t=>{put(s.p1,t);plop(s.p1)};
  o.turn.forEach((c,i)=>{const k=o.t-c.at;if(k<0)return;if(k<o.each+c.change)hot=c;const n=Math.min(c.looks.length-1,Math.floor(k/.4));
    if(c.shown===undefined){c.shown=0;c.hop=.001;sfx('pop')}if(n!==c.shown){c.shown=n;c.figs.forEach((f,j)=>{f.f.group.visible=j===n});s.W.clouds.push({x:c.x,y:c.y,z:c.z+.1,t:.5});put(c.small,fur(c.looks[n]));sfx('puff')} // the change of clothes, once more
    if(!c.open&&k>.18+c.change){c.open=true;c.card.className='';put(c.b,c.l.name);put(c.small,'was '+fur(c.looks[c.looks.length-1]));const e=c.card.cloneNode(true);c.card.replaceWith(e);c.card=e;c.b=e.firstChild;c.small=e.lastChild;say(line(s,c,i));sfx('clink')}});
  if(all&&!o.done){o.done=1;say(ending(s))}
  for(const c of o.cards){if(c.hop&&(c.hop+=dt)>.5)c.hop=0;c.k=damp(c.k,c===hot?1:0,9,dt);const won=win===(c.sg?'sergeants':'thieves');
    for(const f of c.figs)if(f.f.group.visible){const q=f.q;q.z=c.z+c.k*(c.y?.25:.75);q.air=c.hop&&!s.host.calm?Math.sin(c.hop/.5*Math.PI)*.42:0;q.act=all?won?'win':c.sg?null:'caught':c===hot&&c.open?'laugh':null;f.f.sync(q,dt,s.clock);c.top=c.y+q.air+(c.sg?1.85:1.42);c.front=q.z}}
  // the whole company in the picture, a little nearer to whoever is on
  const fov=asp<.8?46:38,t=Math.tan(fov*Math.PI/360),tallness=o.high+2.3,D=Math.max((o.wide+.35)/(t*asp),tallness/2/t*1.32)+.9;o.zoom=damp(o.zoom||0,s.host.calm||o.turn.length>4||!hot?0:.25,4,dt);o.cx=damp(o.cx===undefined?o.x:o.cx,hot?mix(o.x,hot.x,o.zoom*1.5):o.x,4,dt);
  aim(s,{x:o.cx,y:tallness/2+.6,z:o.z+D*(1-o.zoom)},{yaw:-Math.PI/2,pitch:-Math.atan2(.6+D*t*.16,D),fov},dt,true,20,60);
  const p=s.W.p;p.x=o.x;p.z=o.z+1;p.y=0;p.stall=null;const wd=Math.round(clamp(Math.abs(project(s,o.x+o.gap,1,o.z).x-project(s,o.x,1,o.z).x)-6,64,190));if(Math.abs(wd-(o.wd||0))>3){o.wd=wd;s.tags.style.setProperty('--w',wd+'px')}
  for(const c of o.cards){const q=project(s,c.x,c.top,c.front);veil(c.tag,q.off);if(!q.off)move(c.tag,q.x,q.y,-50,-100)}
  if(o.t>o.end&&!s.wipe)end(s)}

const rec={start,step,finish,unpack};
MH.replay={rec,on:false,play,tick,stop};
})();
