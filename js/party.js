// Dibs After Dark: Late Opening, the team mode. Pure logic: no rendering, no network. Needs core.js first.
//
// MH.party.create({level,seed,players:[{pid,name,who,want,bot}],fill}) -> G    level 1..5 is an index into MH.LEVELS, anything else picks one
//   step(G,dt)  over(G)  results(G)  setBot(G,pid,on)
//   input(G,pid,{mx,mz,a,sneak,seq})   speed follows the length of (mx,mz): send MH.party.STROLL (.6) to walk like a visitor and 1 to run
//   action(G,pid,{type,...}) -> true if it was allowed
//     act (does whatever near() offers), stop, gaze, sit, pose, chat, photo, whistle {id: bunny, optional}, noise {r}, cancel,
//     job {step,score,picks,tilt}: the result of a mini-game. picks is a string, one letter a shape, see picks() below
//   viewFor(G,pid) -> compact snapshot holding only what that player may know. This is what to send.
//   snapshot(G) -> everything, secrets included, for tests and replays. viewFor(snapshot,pid) works too.
//   apply(view,snap) -> view (pass {} the first time): easy to read state for rendering, see the bottom of this file
//   move(W,p,input,dt): the movement step itself, for prediction on the client
//   picks(seed,[pots]) -> string: copycat's pots written as c (right colour), x y z (one, two, three pots further on) or - (never painted)
window.MH=window.MH||{};
(function(){
'use strict';
const C=MH.core,{WALK,SNEAK}=C.K,adiff=C.adiff,TAU=Math.PI*2;
const STROLL=.6,ROUND=300,CARRY=.88;
const REACH=2.8,WHISTLES=3,TRAIL=20;
const WHO=['dibs','pudge','noodle','patches','crumb','moth'],HUES=4;
const NAMES=['Bramble','Button','Clover','Pickle','Mabel','Thimble','Biscuit','Fern','Waffle','Juniper','Socks','Turnip'];
const ST={idle:0,gaze:1,lean:2,sit:3,pose:4,chat:5,laugh:6,stare:7,climb:8,inspect:9,whistle:10,stun:11,photo:12},STN=Object.keys(ST);
const VISITORS=14;
// How each table is balanced, by Sergeants then thieves: the quota, then in seconds how long paint takes to dry,
// how long loot must sit in a basket before it is safe, how long the cupboard stays shut, and how long an inspection takes.
const BAL={1:{1:[6,36,35,15,2],2:[9,43,35,15,2],3:[11,57,45,28,1.6],4:[12,64,80,40,1.2]},2:{3:[9,42,35,15,2],4:[10,58,38,17,2],5:[12,51,38,17,2],6:[12,65,45,25,2]}};
// Extra places on each level: two drop baskets and the broom cupboard.
const PLACE={1:{b:[[8,1],[22,16]],c:[15,15]},2:{b:[[1,1],[25,12]],c:[7,16]},3:{b:[[1,1],[26,18]],c:[8,18]},4:{b:[[1,1],[11,18]],c:[28,13]},5:{b:[[4,1],[25,19]],c:[7,20]}};

const clamp=(v,a,b)=>v<a?a:v>b?b:v,dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),num=v=>typeof v=='number'&&v===v&&Math.abs(v)<1e7;
const rnd=G=>{G.r=G.r+0x6D2B79F5|0;let t=Math.imul(G.r^G.r>>>15,1|G.r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const rr=(G,a,b)=>a+rnd(G)*(b-a),pickOne=(G,a)=>a[Math.floor(rnd(G)*a.length)];
const shuffle=(G,a)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd(G)*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const levelOf=(W,o)=>C.floorY(W,o.x,o.z),same=(W,a,b)=>Math.abs(levelOf(W,a)-levelOf(W,b))<.7;
const clearTo=(W,a,b)=>C.clear(W,a,b,false);

// ---------- movement, shared with the client ----------
function move(W,p,i,dt){
  let mx=i.mx||0,mz=i.mz||0,m=Math.hypot(mx,mz);if(m>1){mx/=m;mz/=m;m=1}if(m<.12)m=0;
  const top=i.sneak?SNEAK:WALK,k=1-Math.exp(-dt*(m?16:20));
  p.vx+=((m?mx*top:0)-p.vx)*k;p.vz+=((m?mz*top:0)-p.vz)*k;if(!m&&Math.hypot(p.vx,p.vz)<.05)p.vx=p.vz=0;
  const x0=p.x,z0=p.z;p.x+=p.vx*dt;p.z+=p.vz*dt;C.push(W,p);
  if(dt>0){const rx=(p.x-x0)/dt,rz=(p.z-z0)/dt,r=Math.hypot(rx,rz),v=Math.hypot(p.vx,p.vz);p.speed=Math.min(r,top);if(r<v){p.vx=rx;p.vz=rz}}
  if(m)turn(p,Math.atan2(mz,mx),dt*14);
  if(p.on&&Math.hypot(p.x-p.on.x,p.z-p.on.z)>.74)p.on=null}
const turn=(p,a,m)=>{p.a+=clamp(adiff(p.a,a),-m,m)};

// ---------- setting up ----------
function create(o){
  o=o||{};const G={r:(num(o.seed)?o.seed:Math.random()*2**31)|0,t:0,n:0,status:'play'};for(let i=0;i<4;i++)rnd(G);
  G.level=[1,2,3,4,5].includes(o.level)?o.level:1+Math.floor(rnd(G)*5);
  const W=G.W=hall(G.level);G.left=ROUND;
  const s=Math.floor(W.start.x)+Math.floor(W.start.z)*W.w,seen=new Set([s]),q=[s];
  for(const n of q){const x=n%W.w,z=(n/W.w)|0;for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const m=n+dx+dz*W.w;if(!seen.has(m)&&C.walkable(W,x,z,dx,dz)){seen.add(m);q.push(m)}}}
  G.floor=q.map(n=>({x:n%W.w+.5,z:((n/W.w)|0)+.5}));
  const pl=places(G.level);G.baskets=pl.baskets.map(b=>({...b,held:[]}));G.cup=pl.cup;
  G.loot=W.loot.map(l=>{const f=l.k=='f'?{x:l.x+l.nx*.55,z:l.z+l.nz*.55}:{x:l.x,z:l.z},e={id:l.id,k:l.k,x:l.x,z:l.z,nx:l.nx,nz:l.nz,seed:l.seed,name:l.n,face:f,worth:l.k=='S'?3:l.k=='f'?2:1,big:l.k!='f',state:'real',fake:null,at:0,by:null,trail:[],hot:0,found:0,rest:Math.round(rr(G,-6,6))};
    e.near=G.floor.filter(c=>reach(W,e,c));e.far=G.floor.filter(c=>{const d=dist(c,f);return d>1.3&&d<3.2&&(l.k!='f'||(c.x-f.x)*l.nx+(c.z-f.z)*l.nz>.8)&&same(W,c,e.near[0]||c)&&clearTo(W,c,f)});return e});
  G.sits=G.floor.filter(c=>[[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>W.R[Math.floor(c.z)+b]?.[Math.floor(c.x)+a]=='#')&&!W.S[Math.floor(c.z)][Math.floor(c.x)]);
  // who is who
  const list=[],ids=new Set();for(const p of Array.isArray(o.players)?o.players.slice(0,8):[]){if(!p||p.pid===undefined||p.pid===null||ids.has(String(p.pid)))continue;ids.add(String(p.pid));list.push(p)}
  const want=clamp(num(o.fill)?Math.floor(o.fill):5,2,8),free=shuffle(G,NAMES.slice());
  for(let i=1;list.length<want;i++)if(!ids.has('bot'+i))list.push({pid:'bot'+i,name:free.pop(),bot:true,want:'any'});
  const n=list.length,ns=n>5?2:1;
  const role=new Map(),left=()=>list.filter(p=>!role.has(p));
  const busy=n>=4&&shuffle(G,list.filter(p=>!p.bot&&(p.want=='busybody'||p.want=='visitor')))[0];if(busy)role.set(busy,'busybody');
  const sg=[...shuffle(G,left().filter(p=>p.want=='sergeant')),...shuffle(G,left().filter(p=>p.want!='sergeant'&&p.want!='thief'&&!p.bot)).filter(()=>rnd(G)<.5),...shuffle(G,left().filter(p=>p.bot)),...shuffle(G,left().filter(p=>p.want!='thief')),...left()];
  for(const p of sg){if([...role.values()].filter(r=>r=='sergeant').length>=ns)break;if(!role.has(p))role.set(p,'sergeant')}
  G.ents=[];G.used=new Set();
  G.players=list.map(p=>({pid:p.pid,name:String(p.name||'Bunny').slice(0,32),who:p.who,role:role.get(p)||'thief',bot:!!p.bot,inp:{mx:0,mz:0,a:0,sneak:false},seq:0,e:null,job:null,hold:null,carry:null,whistles:WHISTLES,cool:0,stun:0,wrongT:-99,shots:[false,false],
    pins:0,locked:false,lockT:0,out:false,heat:0,wet:0,study:{},look:{},checks:{},trails:[],clues:[],box:[],en:0,b:p.bot?{}:null,st:{stole:0,stashed:0,art:0,caught:0,right:0,wrong:0,found:0,freed:0,lost:0}}));
  const th=G.players.filter(p=>p.role=='thief'),bal=BAL[ns][th.length]||[9,50,35,15,2];
  G.quota=num(o.quota)?o.quota:Math.min(bal[0]+(bal[0]<9?0:{1:-1,5:1}[G.level]||0),G.loot.reduce((n,l)=>n+l.worth,0)-1); // cramped and roomy buildings differ
  [G.dry,G.bank,G.shut,G.peer]=num(o.dry)?[o.dry,o.bank||35,o.shut||15,o.peer||2]:bal.slice(1); // after a theft your paws are covered in paint, and the whole team shares one towel
  if(th.length==1)th[0].pins=1; // a lone thief has one hairpin
  const looks=shuffle(G,Array.from({length:24},(_,i)=>[i%6,(i/6)|0]));let li=0;
  for(const p of G.players){const sgt=p.role=='sergeant';p.e=ent(G,sgt?[Math.max(0,WHO.indexOf(p.who)),0]:looks[li++%24],p);p.e.sgt=sgt;
    place(G,p.e,sgt?W.start:pickOne(G,G.floor.filter(c=>dist(c,W.start)>6)),sgt?.5:.2)}
  // visitors repeat the thieves' looks, so that nobody is the only bunny of a kind
  for(let i=0;i<VISITORS;i++){const e=ent(G,i<li?looks[i]:looks[li++%24],null);e.tote=rnd(G)<.25;place(G,e,pickOne(G,G.floor),.2);e.n={do:'rest',t:rr(G,0,3),pace:rnd(G)<.5?1:rr(G,.84,1),next:null};G.ents.push(e)}
  for(const p of G.players)G.ents.push(p.e);shuffle(G,G.ents);
  G.nT=th.length;for(const p of G.players)seeArt(G,p);return G}
function hall(i){const W=C.create(i);W.gs=[];W.cams=[];W.las=[];W.power=false;W._open=true;W.doors.forEach(d=>d.open=true);W.keyAt=null;return W}
function places(i){const p=PLACE[i],at=([x,z])=>({x:x+.5,z:z+.5});return{baskets:p.b.map(at),cup:at(p.c)}}
function newId(G){let i;do i=1+Math.floor(rnd(G)*250);while(G.used.has(i));G.used.add(i);if(G.used.size>200)G.used=new Set([i,...G.ents.map(e=>e.id)]);return i}
function ent(G,look,p){return{id:newId(G),who:look[0],hue:look[1],pl:p?p.pid:null,x:0,z:0,a:rr(G,0,TAU),vx:0,vz:0,speed:0,st:0,stT:0,on:null,face:null,sgt:false,tote:false,gone:false,nav:null,cry:0}}
function place(G,e,c,j){e.x=c.x+rr(G,-j,j);e.z=c.z+rr(G,-j,j);e.vx=e.vz=0;C.push(G.W,e)}
const reach=(W,l,c)=>{const f=l.face;if(l.k=='f'){if((c.x-f.x)*l.nx+(c.z-f.z)*l.nz<.02)return false}return dist(c,f)<(l.k=='f'?1.2:1.4)&&Math.abs(levelOf(W,c)-levelOf(W,{x:l.x+l.nx,z:l.z+l.nz}))<.7&&clearTo(W,c,l.k=='f'?f:{x:l.x+(c.x-l.x)*.45,z:l.z+(c.z-l.z)*.45})};
const who=(G,pid)=>G.players.find(p=>p.pid===pid);
const free=p=>p.role=='thief'&&!p.locked&&!p.out;
const stashed=G=>G.baskets.reduce((n,b)=>n+b.held.reduce((m,h)=>m+G.loot[h.id].worth,0),0)+(G.banked||0);
const ropeDown=G=>stashed(G)>=G.quota;

// ---------- telling players things ----------
function tell(G,p,t,o){p.box.push({n:++p.en,t,...o,_:G.t});if(p.box.length>8)p.box.shift()}
function tellAll(G,t,o,f){for(const p of G.players)if(!f||f(p))tell(G,p,t,o)}
const r1=v=>Math.round(v*10)/10;
function sound(G,x,z,r,t){tellAll(G,t||'squeak',{x:r1(x),z:r1(z),r:r1(r)},p=>dist(ear(G,p),{x,z})<r);
  for(const p of G.players)if(p.b&&p.role=='sergeant'&&dist(p.e,{x,z})<r)p.b.heard={x,z,t:G.t}}
const ear=(G,p)=>p.locked?G.cup:p.e;

// ---------- what can this player do here? ----------
function near(G,p){
  const W=G.W,e=p.e;if(G.status!='play'||p.out||p.stun>0||p.job||p.hold)return null;
  if(p.role=='thief'){
    if(p.locked)return p.pins>0&&p.lockT>12?{type:'pick',label:'Pick the lock'}:null;
    if(p.carry!==null&&G.baskets.some(b=>dist(b,e)<1.3&&same(W,b,e)))return{type:'stash',label:'Drop it in the basket'};
    if(ropeDown(G)&&dist(W.ex,e)<1.1&&same(W,W.ex,e))return{type:'escape',label:'Climb the rope'};
    if(dist(G.cup,e)<1.5&&same(W,G.cup,e)&&G.players.some(q=>q.locked&&q.lockT>G.shut))return{type:'free',label:'Let your friend out'};
  }
  if(p.role=='sergeant'){const b=G.baskets.findIndex(b=>dist(b,e)<1.3&&same(W,b,e));if(b>=0)return{type:'search',id:b,label:'Search the basket'}}
  let best=null,bs=9;for(const l of G.loot){if(!reach(W,l,e))continue;const s=dist(e,l.face)-.35*Math.cos(adiff(e.a,Math.atan2(l.z-e.z,l.x-e.x)));if(s>=bs)continue;
    let n=null;if(p.role=='sergeant')n={type:'inspect',id:l.id,label:'Inspect it'};
    else if(p.role=='thief'&&l.state=='real'&&p.carry===null&&!p.wet)n={type:'steal',id:l.id,label:'Take it'};
    else if(p.role=='thief'&&l.state=='empty'&&l.k=='f')n={type:'paint',id:l.id,label:'Hang a copy'};
    if(n){bs=s;best=n}}
  if(best)return best;
  if(!e.st)for(const o of W.plinths)if(dist(o,e)<1.15&&same(W,{x:o.x,z:o.z},e))return{type:'pose',label:'Pose'};
  return null}

// ---------- actions ----------
const holdFor=(G,t)=>t=='inspect'?G.peer:HOLD[t],HOLD={search:2,free:2.5,stash:.7,escape:2.2,pick:6},LOOKS={inspect:ST.inspect,search:ST.inspect,free:ST.lean,stash:ST.lean,escape:ST.climb,pick:ST.lean};
function rest(e){e.st=0;e.face=null;e.stT=0}
function begin(G,e,st,face){e.st=st;e.stT=0;e.face=face||null;e.vx=e.vz=0}
function startJob(G,p,l,step){const s=p.study[l.id]||0;p.job={id:l.id,step,t:0,ease:clamp(.2+s*.13,0,.75)};begin(G,p.e,ST.lean,l)}
function dropWork(p){p.job=p.hold=null;rest(p.e)}
function noise(G,p,r){sound(G,p.e.x,p.e.z,r);p.e.cry=1}
function action(G,pid,a){
  const p=who(G,pid);if(!p||!a||typeof a!='object'||typeof a.type!='string'||G.status!='play'||p.out)return false;
  const e=p.e,W=G.W,t=a.type;
  if(p.stun>0)return false;
  if(t=='cancel'||t=='stop'){if(!p.job&&!p.hold&&!e.st)return false;dropWork(p);return true}
  if(t=='noise'){if(!p.job||!num(a.r)||a.r<=0||G.t<(p.quiet||0))return false;p.quiet=G.t+.4;noise(G,p,clamp(a.r,1,6)*1.3);return true}
  if(t=='job')return finish(G,p,a);
  if(t=='act'){if(p.hold||p.job)return false;
    const n=near(G,p);if(!n){if(e.st){rest(e);return true}return false}
    if(n.type=='steal'){const l=G.loot[n.id];startJob(G,p,l,l.k=='f'?'grab':'take');return true}
    if(n.type=='paint'){startJob(G,p,G.loot[n.id],'copy');return true}
    if(n.type=='pose')return action(G,pid,{type:'pose'});
    p.hold={type:n.type,t:0,id:n.id};begin(G,e,LOOKS[n.type],n.type=='inspect'?G.loot[n.id]:n.type=='search'?G.baskets[n.id]:n.type=='free'?G.cup:null);
    if(n.type=='escape')sound(G,e.x,e.z,8,'rope');return true}
  if(p.locked||p.job||p.hold)return false;
  if(t=='whistle')return whistle(G,p,a.id);
  if(t=='gaze'){let l=null,bd=3.4;for(const q of G.loot){const d=dist(q.face,e);if(d<bd&&clearTo(W,e,q.face)&&same(W,e,{x:q.x+q.nx,z:q.z+q.nz})){bd=d;l=q}}if(!l)return false;begin(G,e,ST.gaze,l);e.look=l.id;return true}
  if(t=='sit'){begin(G,e,ST.sit);return true}
  if(t=='pose'){const o=W.plinths.find(o=>dist(o,e)<1.15&&same(W,o,e)&&!G.ents.some(q=>q!=e&&q.on==o));begin(G,e,ST.pose);if(o){e.on=o;e.x=o.x;e.z=o.z}return true}
  if(t=='chat'){let q=null,bd=2.2;for(const o of G.ents)if(o!=e&&!o.gone&&!o.sgt&&(o.n?o.speed<.3:o.st!=ST.lean)){const d=dist(o,e);if(d<bd){bd=d;q=o}}if(!q)return false;begin(G,e,ST.chat,q);if(q.n&&q.n.do!='chat'){q.n.do='chat';q.n.t=rr(G,4,8);begin(G,q,ST.chat,e)}return true}
  if(t=='photo'){if(p.cool>0||p.role=='sergeant')return false;p.cool=3;const a0=p.bot?e.a:p.inp.a;begin(G,e,ST.photo);e.a=a0;if(p.role=='busybody')snap(G,p,a0);return true}
  return false}
function finish(G,p,a){
  const j=p.job;if(!j||!num(a.score)||(a.step!==undefined&&a.step!==j.step))return false;const l=G.loot[j.id];
  if(a.score<0){if(j.t<.3)return false;noise(G,p,7);dropWork(p);return true}
  if(j.t<{grab:2,copy:3,take:2.5}[j.step])return false; // nobody is that quick
  const score=Math.min(1,a.score);if(score<.4)noise(G,p,5);
  if(j.step=='copy'){if(l.state!='empty'){dropWork(p);return false}}else if(l.state!='real'||p.carry!==null){dropWork(p);return false}
  if(j.step!='copy'){p.carry=l.id;p.wet=G.dry;p.st.stole++;l.by=p.pid;l.at=G.t;l.trail=[];l.found=0;tellAll(G,'got',{id:l.id,pid:p.pid},q=>q.role=='thief');l.wore={who:p.e.who,hue:p.e.hue}}
  if(j.step=='grab'){l.state='empty';l.fake=null;startJob(G,p,l,'copy');return true}
  l.state='fake';l.at=G.t;l.hot=G.t;l.painter=p.pid;l.fake={score:Math.round(score*10)/10,picks:typeof a.picks=='string'&&/^[cxyz-]{1,5}$/.test(a.picks)?a.picks:'',tilt:num(a.tilt)?Math.round(clamp(a.tilt,-.6,.6)*100):0};
  p.st.art=Math.max(p.st.art,score);dropWork(p);tell(G,p,'hung',{id:l.id,s:l.fake.score});return true}
function whistle(G,p,id){
  if(p.role!='sergeant'||p.whistles<1||p.cool>0)return false;const e=p.e;
  const ok=q=>q&&!q.gone&&!q.sgt&&dist(q,e)<REACH&&clearTo(G.W,e,q);let q=null;
  if(id!==undefined&&id!==null){q=G.ents.find(o=>o.id===id);if(!ok(q))return false}
  else{let bs=9;for(const o of G.ents)if(ok(o)){const s=dist(o,e)+1.6*Math.abs(adiff(p.bot?e.a:p.inp.a,Math.atan2(o.z-e.z,o.x-e.x)));if(s<bs){bs=s;q=o}}if(!q)return false}
  p.cool=4;dropWork(p);begin(G,e,ST.whistle,q);const v=q.pl===null?null:who(G,q.pl),good=!!v&&v.role=='thief';
  tellAll(G,'whistle',{x:r1(q.x),z:r1(q.z),e:q.id,ok:good?1:0,by:p.pid});
  if(good){p.st.right++;v.st.caught++;if(v.carry!==null)putBack(G,v,v.carry);v.carry=null; // a caught thief gives up whatever is not safe yet
    for(const b of G.baskets)b.held=b.held.filter(h=>{if(h.by!==v.pid)return true;v.st.stashed-=G.loot[h.id].worth;putBack(G,v,h.id);return false});dropWork(v);v.locked=true;v.lockT=0;v.known=true;v.e.gone=true;v.e.nav=null;v.e.x=G.cup.x;v.e.z=G.cup.z;v.e.vx=v.e.vz=0;tellAll(G,'busted',{pid:v.pid})}
  else{p.whistles--;p.st.wrong++;p.stun=2;p.wrongT=G.t;e.st=ST.stun;e.stT=0;
    for(const o of G.ents)if(!o.sgt&&!o.gone&&dist(o,e)<7&&clearTo(G.W,o,e)){if(o.n){if(rnd(G)<.8){o.n.keep=o.n.keep||{do:o.n.do,t:o.n.t};o.n.hush=rr(G,1.6,2.8);begin(G,o,ST.laugh,e)}}else if(o.st!=ST.lean&&o.speed<.3&&!who(G,o.pl).job)begin(G,o,ST.laugh,e)}}
  return true}
function putBack(G,v,id){const l=G.loot[id];v.st.lost++;Object.assign(l,{state:'real',fake:null,found:0,by:null,trail:[],hot:0});for(const p of G.players)delete p.checks[l.id];tellAll(G,'back',{id:l.id},q=>q.role!='busybody')}
function snap(G,p,a){const see=q=>dist(q,p.e)<8&&Math.abs(adiff(a,Math.atan2(q.z-p.e.z,q.x-p.e.x)))<.5&&clearTo(G.W,p.e,q);
  for(const q of G.players){if(q==p||q.out||q.locked)continue;
    if(q.role=='thief'&&q.job&&!p.shots[0]&&see(q.e)){p.shots[0]=true;tell(G,p,'photo',{of:'thief'})}
    if(q.role=='sergeant'&&G.t-q.wrongT<5&&!p.shots[1]&&see(q.e)){p.shots[1]=true;tell(G,p,'photo',{of:'whistle'})}}}
function endHold(G,p){
  const h=p.hold,e=p.e;p.hold=null;rest(e);
  if(h.type=='stash'){const b=G.baskets.find(b=>dist(b,e)<1.6);if(b&&p.carry!==null){const was=ropeDown(G);b.held.push({id:p.carry,t:G.t,by:p.pid});p.st.stashed+=G.loot[p.carry].worth;p.carry=null;tellAll(G,'stash',{pid:p.pid,sum:stashed(G)},q=>q.role=='thief');if(!was&&ropeDown(G))tellAll(G,'rope',{down:1},q=>q.role=='thief')}}
  if(h.type=='escape'){if(ropeDown(G)){p.out=true;e.gone=true;finishRound(G,'thieves','escape')}}
  if(h.type=='pick'){p.pins--;letOut(G,p)}
  if(h.type=='free'){const q=G.players.filter(q=>q.locked&&q.lockT>G.shut).sort((a,b)=>b.lockT-a.lockT)[0];if(q){p.st.freed++;letOut(G,q)}}
  if(h.type=='search'){const b=G.baskets[h.id],n=b.held.length;for(const x of b.held){const l=G.loot[x.id],t=who(G,x.by);t.st.stashed-=l.worth;Object.assign(l,{state:'real',fake:null,found:0,by:null,trail:[],hot:0});for(const q of G.players)delete q.checks[l.id]}b.held=[];tell(G,p,'searched',{n});if(n)tellAll(G,'raid',{n,sum:stashed(G)},q=>q.role=='thief');if(p.b)p.b.basketT=G.t}
  if(h.type=='inspect'){const l=G.loot[h.id];
    if(l.state=='real'){p.checks[l.id]={t:G.t,bad:0};tell(G,p,'clean',{id:l.id});return}
    const age=G.t-l.at,first=!l.found,sg=q=>q.role=='sergeant';l.found=l.found||G.t;for(const q of G.players)if(sg(q))q.checks[l.id]={t:G.t,bad:1};
    if(!first){tell(G,p,'old',{id:l.id});return}p.st.found++;if(p.whistles==0)p.whistles=1; // good police work earns a whistle back
    const ev={id:l.id,age:age<20?0:age<60?1:2,by:p.pid},t=who(G,l.painter&&l.state=='fake'?l.painter:l.by);
    if(age<60&&t){const k=rnd(G)<.5?'who':'hue';ev.clue=k;ev.v=l.wore?l.wore[k]:t.e[k];G.players.filter(sg).forEach(q=>{q.clues.push({k,v:ev.v,t:G.t});q.clues=q.clues.slice(-3)})}
    if(age<45)G.players.filter(sg).forEach(q=>{q.trails.push({id:l.id,t:G.t});if(q.b)q.b.trail={l,t:G.t}});
    tellAll(G,'found',ev,sg)}}
// A freed thief walks in again through the front door in new clothes, along with any visitors who had stepped out.
function letOut(G,p){const e=p.e,v=G.ents.filter(o=>o.n&&!o.gone);const m=pickOne(G,v);G.used.delete(e.id);e.id=newId(G);e.who=m.who;e.hue=Math.floor(rnd(G)*HUES);p.locked=false;p.lockT=0;e.gone=false;rest(e);place(G,e,G.W.start,.5);e.nav=null;p.b=p.bot?{}:null;
  for(const o of G.ents)if(o.n&&o.gone)o.n.t=Math.min(o.n.t,rnd(G)*.8);tellAll(G,'freed',{});}
function finishRound(G,win,why){if(G.status!='play')return;G.status='over';G.win=win;G.why=why;for(const p of G.players)p.job=p.hold=null}

// ---------- walking somewhere like a person ----------
function goTo(G,e,x,z,run){e.nav={path:C.route(G.W,e,{x,z}),x,z,run:!!run,err:0,rt:0,sx:e.x,sz:e.z,st:0,bad:0}}
function follow(G,e,dt,pace){ // returns the stick position; clears e.nav on arrival
  const v=e.nav,o={mx:0,mz:0};if(!v)return o;
  while(v.path.length&&dist(v.path[0],e)<(v.path.length>1?.34:.2))v.path.shift();
  let g=v.path[0];if(!g){if(Math.hypot(v.x-e.x,v.z-e.z)>.18&&Math.hypot(v.x-e.x,v.z-e.z)<1&&!v.last){v.path=[{x:v.x,z:v.z}];v.last=1;g=v.path[0]}else{e.nav=null;return o}}
  if((v.rt-=dt)<=0){v.rt=rr(G,.25,.7);v.err=rr(G,-.13,.13);v.side=0;for(const q of G.ents)if(q!=e&&!q.gone&&dist(q,e)<.95){const b=adiff(Math.atan2(g.z-e.z,g.x-e.x),Math.atan2(q.z-e.z,q.x-e.x));if(Math.abs(b)<.9)v.side=b>0?-.5:.5}}
  if((v.st+=dt)>1.3){if(Math.hypot(e.x-v.sx,e.z-v.sz)<.25){if(++v.bad>3){e.nav=null;return o}v.path=C.route(G.W,e,v);v.side=0;v.rt=.6;v.err=0}v.sx=e.x;v.sz=e.z;v.st=0}
  const d=dist(g,e),a=Math.atan2(g.z-e.z,g.x-e.x)+(d>.8?v.err+(v.side||0):0),m=(v.run?1:STROLL*(pace||1))*(v.path.length<2?clamp(d/.35,.35,1):1);o.mx=Math.cos(a)*m;o.mz=Math.sin(a)*m;return o}

// ---------- visitors ----------
const taken=(G,c,e)=>G.ents.some(o=>o!=e&&!o.gone&&(dist(o,c)<.7||(o.nav&&Math.hypot(o.nav.x-c.x,o.nav.z-c.z)<.6)));
function spot(G,list,e){for(let i=0;i<8;i++){const c=pickOne(G,list);if(c&&!taken(G,c,e))return{x:c.x+rr(G,-.2,.2),z:c.z+rr(G,-.2,.2)}}return null}
function plan(G,e){const n=e.n,W=G.W,x=rnd(G);let c=null;n.next=null;rest(e);
  if(x<.5){const l=pickOne(G,G.loot.slice().sort((a,b)=>dist(a,e)-dist(b,e)).slice(0,6)),close=rnd(G)<.45;c=spot(G,close?l.near:l.far.length?l.far:l.near,e);if(c)n.next={do:'gaze',t:rr(G,4,12),l,lean:close&&rnd(G)<.7?rr(G,.5,3):0}}
  else if(x<.62){const q=G.ents.filter(o=>o!=e&&!o.gone&&!o.sgt&&o.speed<.3&&o.n&&(o.n.do=='gaze'||o.n.do=='rest'||o.n.do=='sit')&&dist(o,e)<14);const o=q.length&&pickOne(G,q);if(o){const a=rr(G,0,TAU);c={x:o.x+Math.cos(a)*.95,z:o.z+Math.sin(a)*.95};if(C.solid(W,Math.floor(c.x),Math.floor(c.z))||!same(W,c,o))c=null;else n.next={do:'chat',t:rr(G,5,12),q:o}}}
  else if(x<.72){c=spot(G,G.sits,e);n.next={do:'sit',t:rr(G,7,16)}}
  else if(x<.8&&W.plinths.length){const o=pickOne(G,W.plinths),s=G.floor.filter(f=>dist(f,o)<1.1&&same(W,f,o));c=s.length&&!G.ents.some(q=>q.on==o)?pickOne(G,s):null;n.next={do:'pose',t:rr(G,3,7),o}}
  else if(x<.86){c={x:W.start.x+rr(G,-.4,.4),z:W.start.z+rr(G,-.4,.4)};n.next={do:'away',t:rr(G,4,12)}}
  else if(x<.9){const b=pickOne(G,G.baskets);c={x:b.x,z:b.z};n.next={do:'poke',t:rr(G,.8,1.6)}}
  else if(x<.95){n.next={do:'photo',t:1.2};c=spot(G,pickOne(G,G.loot).far,e)}
  if(!c){c=pickOne(G,G.floor);n.next={do:'rest',t:rr(G,.6,4)}}
  n.do='walk';n.pause=0;goTo(G,e,c.x,c.z,false)}
function visitor(G,e,dt){
  const n=e.n;e.cry=0;n.t-=dt;let i={mx:0,mz:0};
  if(n.do=='away'){if(n.t<=0){G.used.delete(e.id);e.id=newId(G);e.who=Math.floor(rnd(G)*6);e.hue=Math.floor(rnd(G)*HUES);e.tote=rnd(G)<.3;e.gone=false;place(G,e,G.W.start,.5);plan(G,e)}return}
  if(n.hush>0){n.hush-=dt;if(n.hush<=0){e.st=0;e.face=null;if(n.do=='walk'){n.keep=null}else{const k=n.keep;n.keep=null;if(k){n.do='rest';n.t=rr(G,.3,1.5)}}}move(G.W,e,i,dt);return}
  if(n.do=='walk'){
    if(n.pause>0)n.pause-=dt;else if(rnd(G)<dt*.05)n.pause=rr(G,.3,1.4);else i=follow(G,e,dt,n.pace);
    if(!e.nav){const k=n.next||{do:'rest',t:1};n.do=k.do;n.t=k.t;
      if(k.do=='gaze'){begin(G,e,ST.gaze,k.l);n.leanAt=k.lean?k.t-k.lean:-1;n.leanFor=rr(G,3,9);if(k.lean)n.t=Math.max(n.t,k.lean+n.leanFor)}
      if(k.do=='chat'){const o=k.q;if(o.gone||dist(o,e)>1.9||!o.n||o.n.do=='walk'||o.n.do=='away'){n.do='rest';n.t=rr(G,.4,1.5)}else{begin(G,e,ST.chat,o);if(o.n.do!='chat'){o.n.do='chat';o.n.t=k.t+rr(G,-1,1);begin(G,o,ST.chat,e)}}}
      if(k.do=='sit')begin(G,e,ST.sit);if(k.do=='photo')begin(G,e,ST.photo);if(k.do=='poke')begin(G,e,ST.lean);
      if(k.do=='pose'){begin(G,e,ST.pose);if(dist(k.o,e)<1.4&&!G.ents.some(q=>q.on==k.o)){e.on=k.o;e.x=k.o.x;e.z=k.o.z}}
      if(k.do=='away'){e.gone=true;rest(e)}}}
  else{
    if(n.do=='gaze'){if(n.lean===undefined)n.lean=0;const el=e.stT;const L=n.next&&n.next.lean;if(L){const w=el>L&&el<L+n.leanFor;e.st=w?ST.lean:ST.gaze}}
    if(n.t<=0){if(n.do=='gaze'&&rnd(G)<.25&&n.next&&n.next.l){const l=n.next.l,c=spot(G,l.far.length?l.far:l.near,e);if(c){n.next={do:'gaze',t:rr(G,2,6),l,lean:0};n.do='walk';rest(e);goTo(G,e,c.x,c.z,false);return}}plan(G,e)}}
  move(G.W,e,i,dt)}
function gossip(G){ // heads turn at runners, and an empty frame draws gasps
  for(const o of G.ents)if(!o.sgt&&!o.gone&&!o.n&&o.speed>2.75)for(const e of G.ents)if(e.n&&!e.gone&&!(e.n.hush>0)&&e.n.do!='pose'&&dist(e,o)<4&&G.t>(e.n.calm||0)&&clearTo(G.W,e,o)){e.n.calm=G.t+7;e.n.hush=rr(G,.9,1.6);e.n.keep=e.n.keep||{do:e.n.do};begin(G,e,ST.stare,o)}
  for(const l of G.loot)if(l.state=='empty'&&G.t-l.at>9&&G.t>(l.gasp||0)&&!G.players.some(p=>p.job&&p.job.id==l.id)){const e=G.ents.find(e=>e.n&&!e.gone&&!(e.n.hush>0)&&e.n.do!='pose'&&dist(e,l.face)<4&&clearTo(G.W,e,l.face));if(e){l.gasp=G.t+10;e.n.hush=2.2;e.n.keep=e.n.keep||{do:e.n.do};begin(G,e,ST.stare,l);sound(G,e.x,e.z,9,'gasp')}}}

// ---------- computer players ----------
// They press the same buttons as people do, through action(), and only use what somebody standing there could see.
const sees=(G,e,q,r,h)=>{const d=dist(q,e);return d<r&&(d<1.5||Math.abs(adiff(e.a,Math.atan2(q.z-e.z,q.x-e.x)))<h)&&clearTo(G.W,e,q)};
const guards=G=>G.players.filter(p=>p.role=='sergeant');
const watched=(G,e,r)=>guards(G).some(p=>dist(p.e,e)<r&&clearTo(G.W,p.e,e));
function mingle(G,p,b){ // do as the visitors do
  const x=rnd(G),e=p.e;b.after=null;let c=null;
  if(x<.6){const l=pickOne(G,G.loot);c=spot(G,l.far.length?l.far:l.near,e);b.after='gaze'}else if(x<.75){c=spot(G,G.sits,e);b.after='sit'}else if(x<.85){c=pickOne(G,G.floor);b.after='chat'}else{c=pickOne(G,G.floor);b.after=rnd(G)<.5?'pose':null}
  if(!c)c=pickOne(G,G.floor);b.do='mingle';b.t=rr(G,3,7);goTo(G,e,c.x,c.z,false)}
function thiefBot(G,p,dt){
  const b=p.b,e=p.e;b.t=(b.t||0)-dt;if(b.skill===undefined){b.skill=rr(G,.45,.92);b.nerve=rr(G,.3,1);b.t=rr(G,2,7);b.do='wait';b.shy=Math.floor(rr(G,1,3.5))}
  if(p.locked){if(!p.hold&&p.pins>0&&p.lockT>14)action(G,p.pid,{type:'act'});return null}
  if(p.job){ // playing the mini-game
    const j=p.job;if(!b.len||b.step!=j.step||b.jid!=j.id){b.step=j.step;b.jid=j.id;b.len=j.step=='grab'?rr(G,3.2,5):j.step=='copy'?rr(G,5,7.5):rr(G,4,7.5);b.scare=rnd(G)<b.nerve*.75}
    if(!b.scare&&j.step!='copy'&&watched(G,e,4.5)){b.len=0;action(G,p.pid,{type:'cancel'});mingle(G,p,b);return null}
    if(rnd(G)<dt*.035)action(G,p.pid,{type:'noise',r:2});
    if(j.t>=b.len){b.len=0;let s=clamp(b.skill+j.ease*.25+rr(G,-.3,.2),.05,1);if(rnd(G)<.07*(1.2-j.ease))s=-1;
      let picks='';if(j.step=='copy')for(let i=0;i<5;i++)picks+=rnd(G)<.35+Math.max(0,s)*.65?'c':pickOne(G,['x','y','z']);
      action(G,p.pid,{type:'job',step:j.step,score:s,picks,tilt:(1-Math.max(0,s))*rr(G,-.4,.4)});if(!p.job){b.do='leave';b.t=rr(G,.2,.9)}}
    return null}
  if(p.hold)return null;
  if(e.nav){ // on the way
    if(b.do=='escape'||b.do=='stash')e.nav.run=b.rush&&!watched(G,e,9);
    if(b.do=='steal'&&G.loot[b.id].state!='real'){e.nav=null;b.do='wait';b.t=rr(G,.3,1)}
    else{const i=follow(G,e,dt,b.pace||1);if(e.nav||b.do=='wait')return i}
  }else if(b.do=='mingle'&&b.after===undefined){}
  switch(b.do){ // arrived, or standing about
    case'mingle':if(b.after!=null){if(b.after)action(G,p.pid,{type:b.after});b.after=undefined;b.t=rr(G,2,6);return null}if(b.after===null)b.after=undefined;if(b.t>0)return null;break;
    case'leave':case'wait':if(b.t>0)return null;break;
    case'steal':{const l=G.loot[b.id];
      if(!b.cased){b.cased=1;b.t=rr(G,1.2,4.5);b.wait=0;action(G,p.pid,{type:'gaze'});return null}
      if(b.t>0)return null;
      if(watched(G,e,b.nerve>.8?3.5:6.5)){b.wait=(b.wait||0)+dt;if(b.wait>rr(G,3,9)){mingle(G,p,b)}return null}
      e.a=Math.atan2(l.z-e.z,l.x-e.x);const n=near(G,p);if(n&&n.type=='steal'){action(G,p.pid,{type:'act'});if(p.job)return null}
      break}
    case'stash':case'free':case'escape':case'paint':{
      if(b.do!='paint'&&watched(G,e,5)&&(b.wait=(b.wait||0)+dt)<7){if(!e.st)action(G,p.pid,{type:rnd(G)<.5?'pose':'sit'});return null}
      b.wait=0;const n=near(G,p);if(n&&n.type==b.do){action(G,p.pid,{type:'act'});b.do='wait';b.t=.3;return null}break}
  }
  // what next?
  b.pace=rr(G,.92,1);b.rush=rnd(G)<.25;b.cased=0;b.wait=0;
  const go=(what,c)=>{b.do=what;rest(e);goTo(G,e,c.x+rr(G,-.15,.15),c.z+rr(G,-.15,.15),false)};
  if(p.carry!==null){const bs=G.baskets.slice().sort((x,y)=>dist(x,e)-dist(y,e)),q=bs.find(x=>!guards(G).some(g=>dist(g.e,x)<4))||bs[0];if(rnd(G)<.12){mingle(G,p,b);return null}go('stash',q);return null}
  if(ropeDown(G)){if(guards(G).some(g=>dist(g.e,G.W.ex)<5)&&G.left>25&&rnd(G)<.8)mingle(G,p,b);else go('escape',G.W.ex);return null}
  if(G.players.some(q=>q.locked&&q.lockT>G.shut)&&!G.players.some(q=>q!=p&&q.b&&q.b.do=='free')&&rnd(G)<.6&&!guards(G).some(g=>dist(g.e,G.cup)<5)){go('free',G.cup);return null}
  if(p.wet>4||b.shy>0||rnd(G)<(G.left<100?.12:S.idle)){b.shy--;mingle(G,p,b);return null}
  const mine=G.loot.filter(l=>l.state=='real'&&l.near.length&&!G.players.some(q=>q!=p&&((q.b&&q.b.do=='steal'&&q.b.id==l.id)||(q.job&&q.job.id==l.id))));
  if(!mine.length){mingle(G,p,b);return null}
  mine.sort((a,c)=>dist(a,e)-dist(c,e)-(a.worth-c.worth)*3);const l=mine[Math.min(mine.length-1,Math.floor(rnd(G)*rnd(G)*4))];b.id=l.id;go('steal',l.near.filter(c=>l.k!='f'||dist(c,l.face)<.9).sort((a,c)=>dist(a,e)-dist(c,e))[0]||l.near[0]);return null}
const S={idle:.4, // how often a computer thief dawdles, then how sharp computer Sergeants are
  lean:.025,proof:1.2,run:.34,tote:.012,trail:.6,clue:.35,fade:.006,thr:1,spread:.3,doubt:.25,range:9.5};
function sergeantBot(G,p,dt){
  const b=p.b,e=p.e;if(!b.sus){b.sus={};b.saw={};b.done={};b.seenClue={};b.thr=S.thr+rr(G,-S.spread,S.spread);b.look={};b.t=rr(G,.5,2);b.do='wait';b.tick=0;b.basketT=0}
  b.t-=dt;b.tick-=dt;
  if(p.hold||p.stun>0)return null;
  if(b.tick<=0){b.tick=.2; // take a look around
    for(const q of G.ents){if(q.gone||q.sgt||!sees(G,e,q,S.range,1.05))continue;let s=b.sus[q.id]||0;
      if(q.st==ST.lean){s+=S.lean*rr(G,.3,1.5);const l=G.loot.find(l=>dist(l.face,q)<1.4); // remember who was fiddling with what
        if(l){(b.saw[l.id]=b.saw[l.id]||{})[q.id]=G.t;if(q.stT>3&&b.do!='check'&&!l.found&&rnd(G)<.12){b.do='check';b.id=l.id;b.hurry=false;b.after=q.id;toArt(G,p,l)}}}else if(q.speed>2.75)s+=S.run*.2;else s-=S.fade;
      if(q.tote&&!q.sgt)s+=S.tote*.2;
      p.clues.forEach(c=>{const k=q.id+c.k+c.t;if(!b.seenClue[k]){b.seenClue[k]=1;if(q[c.k]===c.v)s+=S.clue*rr(G,.4,1.2);else s-=.18}});
      if(b.trail&&G.t-b.trail.t<14&&!b.trail[q.id]){const tp=b.trail.l.trail,z=tp[tp.length-1];if(z&&dist(z,q)<2.6){b.trail[q.id]=1;s+=S.trail*rr(G,.4,1.1)}}
      for(const l of G.loot)if(l.found&&G.t-l.found<40&&b.saw[l.id]&&b.saw[l.id][q.id]>=l.at-9&&!b.done[l.id+'/'+l.at+'/'+q.id]){b.done[l.id+'/'+l.at+'/'+q.id]=1;s+=S.proof*rr(G,.5,1.3)} // that one was at the piece that turned out false
      b.sus[q.id]=Math.max(0,s);
      if(s>b.thr&&p.whistles>0&&!b.target){if(rnd(G)<S.doubt*.5){b.sus[q.id]=s*.5}else{b.target=q.id;b.react=rr(G,.4,1.3);b.chaseT=0}}}
    for(const l of G.loot){if(l.state=='real'||l.found||b.look[l.id]===l.at||!sees(G,e,l.face,6,1.05)||(l.k=='f'&&(e.x-l.face.x)*l.nx+(e.z-l.face.z)*l.nz<.2))continue;
      const pr=l.state=='empty'?1:Math.pow(1-l.fake.score,1.3)*.8+.02;b.look[l.id]=l.at;
      if(rnd(G)<pr){b.do='check';b.id=l.id;b.hurry=l.state=='empty';toArt(G,p,l);if(l.state=='empty')for(const g of guards(G))if(g!=p&&g.b&&!g.b.target){g.b.heard={x:l.x,z:l.z,t:G.t}}}}}
  if(b.target){const q=G.ents.find(o=>o.id==b.target);b.chaseT+=dt;
    if(!q||q.gone||b.chaseT>9||p.whistles<1){b.target=null;b.do='wait';b.t=.5;e.nav=null;return null}
    if(b.react>0){b.react-=dt;return null}
    if(e.st)rest(e);
    if(dist(q,e)<2.3&&clearTo(G.W,e,q)&&p.cool<=0){e.a=Math.atan2(q.z-e.z,q.x-e.x);if(action(G,p.pid,{type:'whistle',id:q.id})){b.sus[q.id]=0;b.target=null;b.thr=S.thr+rr(G,-S.spread,S.spread)+(3-p.whistles)*.2;b.do='wait';b.t=1.5}return null}
    if(!e.nav||(b.rep=(b.rep||0)-dt)<=0){b.rep=.6;goTo(G,e,q.x,q.z,dist(q,e)>4)}return follow(G,e,dt,1)}
  if(b.heard&&b.do!='check'){if(rnd(G)<.55&&!C.solid(G.W,Math.floor(b.heard.x),Math.floor(b.heard.z))){b.do='go';goTo(G,e,b.heard.x,b.heard.z,rnd(G)<.5)}b.heard=null}
  if(e.nav){const i=follow(G,e,dt,1);if(e.nav)return i}
  if(b.do=='check'){const l=G.loot[b.id];b.do='wait';b.t=rr(G,.3,1.2);e.a=Math.atan2(l.z-e.z,l.x-e.x);const n=near(G,p);if(n&&n.type=='inspect'){if(n.id!=l.id&&rnd(G)<.5)return null;action(G,p.pid,{type:'act'})}return null}
  if(b.do=='basket'){b.do='wait';b.t=.5;const n=near(G,p);if(n&&n.type=='search')action(G,p.pid,{type:'act'});return null}
  if(b.do=='go'){b.do='wait';b.t=rr(G,.6,1.8);return null}
  if(b.t>0){if(!e.st&&rnd(G)<dt*.6)b.gl=e.a+rr(G,-1.6,1.6);if(b.gl!==undefined)turn(e,b.gl,dt*3);return null}
  // choose a beat: usually the piece left alone the longest, now and then a basket or a stroll
  const x=rnd(G);b.gl=undefined;
  if(x<.13&&G.t-b.basketT>25){b.do='basket';const c=pickOne(G,G.baskets);goTo(G,e,c.x,c.z,false);return null}
  if(x<.3){const c=pickOne(G,G.floor);b.do='go';goTo(G,e,c.x,c.z,false);return null}
  const last=l=>p.checks[l.id]?p.checks[l.id].t:-60,todo=G.loot.filter(l=>!(p.checks[l.id]&&p.checks[l.id].bad)&&!guards(G).some(g=>g!=p&&g.b&&g.b.do=='check'&&g.b.id==l.id)).sort((a,c)=>(last(a)-last(c))+(dist(a,e)-dist(c,e))*2);
  if(!todo.length){const c=pickOne(G,G.floor);b.do='go';goTo(G,e,c.x,c.z,false);return null}
  const l=todo[Math.floor(rnd(G)*Math.min(3,todo.length))];b.do='check';b.id=l.id;b.hurry=false;toArt(G,p,l);return null}
function toArt(G,p,l){const c=l.near.slice().sort((a,b)=>dist(a,p.e)-dist(b,p.e)).find(c=>l.k!='f'||dist(c,l.face)<.9)||l.near[0];if(c)goTo(G,p.e,c.x,c.z,!!p.b.hurry)}
function busyBot(G,p,dt){const b=p.b,e=p.e;b.t=(b.t||0)-dt;if(e.nav)return follow(G,e,dt,1);
  if(p.cool<=0){const q=G.ents.find(q=>!q.gone&&((q.sgt&&q.st==ST.stun)||(!q.sgt&&q.st==ST.lean&&q.stT>2.5))&&q!=e&&sees(G,e,q,7,3.2));if(q&&rnd(G)<dt*2){e.a=Math.atan2(q.z-e.z,q.x-e.x);action(G,p.pid,{type:'photo'});b.t=1.5;return null}}
  if(b.after){action(G,p.pid,{type:b.after});b.after=null;b.t=rr(G,3,8);return null}if(b.t<=0)mingle(G,p,b);return null}
function setBot(G,pid,on){const p=who(G,pid);if(!p)return false;p.bot=!!on;p.b=on?{}:null;p.inp={mx:0,mz:0,a:p.e.a,sneak:false};p.e.nav=null;return true}

// ---------- one step ----------
function input(G,pid,i){const p=who(G,pid);if(!p||!i||typeof i!='object'||p.bot)return false;
  let mx=num(i.mx)?i.mx:0,mz=num(i.mz)?i.mz:0;const m=Math.hypot(mx,mz);if(m>1){mx/=m;mz/=m}
  p.inp={mx,mz,a:num(i.a)?i.a%TAU:p.inp.a,sneak:i.sneak===true};if(num(i.seq)&&i.seq>p.seq)p.seq=Math.floor(i.seq);return true}
function step(G,dt){dt=num(dt)?clamp(dt,0,.25):0;const n=Math.ceil(dt/.051);for(let k=0;k<n&&G.status=='play';k++)tick(G,dt/n)}
function tick(G,dt){
  const W=G.W;G.t+=dt;G.n++;G.left=Math.max(0,ROUND-G.t);
  for(const e of G.ents){e.stT+=dt;if(e.face&&e.st)turn(e,Math.atan2(e.face.z-e.z,e.face.x-e.x),dt*7)}
  for(const p of G.players){
    const e=p.e;p.cool=Math.max(0,p.cool-dt);if(p.out)continue;
    if(p.stun>0){p.stun-=dt;if(p.stun<=0)rest(e);move(W,e,{},dt);continue}
    if(p.locked)p.lockT+=dt;
    let i=p.bot?(p.role=='thief'?thiefBot:p.role=='sergeant'?sergeantBot:busyBot)(G,p,dt)||{mx:0,mz:0}:p.inp;
    if(G.status!='play')return;if(p.out)continue;
    const m=Math.hypot(i.mx,i.mz);
    if(e.st&&!p.locked){if(m>.3&&e.stT>.35)dropWork(p);else if(!p.job&&!p.hold&&((e.st==ST.photo&&e.stT>1)||(e.st==ST.whistle&&e.stT>.8)||(e.st==ST.laugh&&e.stT>2.2)||(e.st==ST.chat&&!p.bot&&(!e.face||dist(e.face,e)>2.6))))rest(e)}
    if(p.locked){e.vx=e.vz=0;e.speed=0}else move(W,e,e.st?{}:i,dt);
    if(p.job){p.job.t+=dt;if(p.job.t>30)dropWork(p)}
    if(p.hold){p.hold.t+=dt;if(p.hold.t>=holdFor(G,p.hold.type))endHold(G,p);if(G.status!='play')return}
    if(p.role=='thief'){
      if(!p.job)p.wet=Math.max(0,p.wet-dt);
      if(e.st==ST.gaze&&e.face)p.study[e.face.id]=Math.min(4,(p.study[e.face.id]||0)+dt);
      const hot=G.loot.some(l=>l.state!='real'&&G.t-l.at<15&&dist(l.face,e)<3.2),h=(e.speed>2.75?.6:0)+(p.carry!==null&&G.loot[p.carry].big?.3:0)+(hot?.35:0)+(p.job?.45:0);p.heat+=(Math.min(1,h)-p.heat)*Math.min(1,dt*3);
      if(p.carry!==null){const l=G.loot[p.carry],z=l.trail[l.trail.length-1];if(!p.job&&G.t-l.at<TRAIL&&(!z||dist(z,e)>1.1)&&l.trail.length<18)l.trail.push({x:r1(e.x),z:r1(e.z)})}}}
  for(const e of G.ents)if(e.n)visitor(G,e,dt);
  if(G.n%10==0){gossip(G);for(const p of G.players){seeArt(G,p);p.box=p.box.filter(m=>G.t-m._<.45);p.trails=p.trails.filter(t=>G.t-t.t<25);p.clues=p.clues.filter(c=>G.t-c.t<90)}}
  for(const b of G.baskets){const n=b.held.length;b.held=b.held.filter(h=>{if(G.t-h.t<G.bank)return true;G.banked=(G.banked||0)+G.loot[h.id].worth;return false})}
  if(!G.players.some(p=>p.role=='thief'&&(free(p)||p.pins>0)))return finishRound(G,'sergeants','locked');
  if(G.left<=0)finishRound(G,'sergeants','time')}
const over=G=>G.status!='play';
function results(G){return{winner:G.win||null,why:G.why||null,quota:G.quota,stashed:stashed(G),time:Math.round(G.t),level:G.level,
  players:G.players.map(p=>({pid:p.pid,name:p.name,role:p.role,bot:p.bot,won:p.role=='thief'?G.win=='thieves':p.role=='sergeant'?G.win=='sergeants':p.shots[0]&&p.shots[1],escaped:p.out,...p.st,art:Math.round(p.st.art*100)/100,photos:p.shots.filter(Boolean).length}))}}

// ---------- what each player is told ----------
// A picture as it hangs: a number is a genuine tilt, 'e' an empty frame, 'f7ccxcc:12' a dummy with neatness .7, picks and tilt.
// Masterly copies are sent as if they were genuine, so nobody's computer knows more than their eyes. Dummies in safes too.
const pic=l=>l.state=='real'?l.rest:l.state=='empty'?'e':l.k=='S'||l.fake.score>=.9?(l.k=='f'?clamp(l.fake.tilt,-9,9):l.rest):'f'+Math.round(l.fake.score*10)+l.fake.picks+':'+l.fake.tilt;
function seeArt(G,p){const e=ear(G,p);for(const l of G.loot)if(p.look[l.id]===undefined||(!p.locked&&dist(l.face,e)<12&&clearTo(G.W,e,l.face)))p.look[l.id]=p.look[l.id]===undefined?l.rest:pic(l)}
function secret(G,p){
  const e=p.e,h=p.hold,T=p.role=='thief',o={r:p.role,e:e.id,q:p.seq,x:Math.round(e.x*1000)/1000,z:Math.round(e.z*1000)/1000,vx:Math.round(e.vx*100)/100,vz:Math.round(e.vz*100)/100,a:Math.round(e.a*100)/100,
    l:G.loot.map(l=>T?pic(l):p.look[l.id]),ev:p.box.map(({_,...m})=>m)};
  const n=near(G,p);if(n)o.n=n.id===undefined?[n.type]:[n.type,n.id];if(h)o.h=[h.type,Math.round(h.t/holdFor(G,h.type)*100)];if(p.stun>0)o.su=r1(p.stun);if(p.cool>0)o.cd=r1(p.cool);
  if(T){o.s=G.loot.map(l=>l.state[0]).join('');o.quota=[stashed(G),G.quota];o.c=p.carry===null?-1:p.carry;o.heat=Math.round(p.heat*100);o.pins=p.pins;if(p.wet)o.wet=r1(p.wet);if(p.job)o.j=[p.job.id,p.job.step,Math.round(p.job.ease*100),r1(p.job.t)];if(p.locked)o.lk=r1(p.lockT);if(e.face&&e.st==ST.gaze)o.sd=Math.round((p.study[e.face.id]||0)*25);
    o.team=G.players.filter(q=>q!=p&&q.role=='thief').map(q=>[q.pid,q.e.id,q.locked?1:q.out?2:0]);if(ropeDown(G))o.rope=1}
  if(p.role=='sergeant'){o.w=p.whistles;o.ck=G.loot.map(l=>{const c=p.checks[l.id];return !c?'-':c.bad?'F':G.t-c.t<60?'k':'-'}).join('');o.cl=p.clues.map(c=>[c.k,c.v]);o.tr=p.trails.slice(-2).map(t=>G.loot[t.id].trail.flatMap(q=>[Math.round(q.x*10),Math.round(q.z*10)]))}
  if(p.role=='busybody')o.ph=p.shots.map(Number);
  return o}
function common(G){const o={v:1,n:G.n,lv:G.level,ph:over(G)?1:0,left:r1(G.left),nt:G.nT,
    e:G.ents.filter(e=>!e.gone).map(e=>{const p=e.pl===null?null:who(G,e.pl),big=p&&p.carry!==null&&G.loot[p.carry].big;return[e.id,Math.round(e.x*50),Math.round(e.z*50),((Math.round(e.a/TAU*64)%64)+64)%64,e.st,e.who,e.hue,(e.sgt?1:0)|(e.tote||big?2:0)|(e.on?4:0),Math.round(e.speed*10)]}).sort((a,b)=>a[0]-b[0]), // by random id, as the order itself would give a returning thief away
    r:G.players.map(p=>{const k=p.role=='sergeant'?1:p.locked?2:p.known?3:0;return k==1?[p.pid,p.name,k,p.e.id]:[p.pid,p.name,k]})};
  return o}
function snapshot(G){const s={};G.players.forEach((p,i)=>{s[i]=secret(G,p)});const o=common(G);o.sec=G.players.map((p,i)=>[p.pid,s[i]]);if(over(G))o.res=results(G);return o}
// Built from a list of allowed fields, so anything added to the snapshot later stays private until it is listed here.
function viewFor(G,pid){let s=G;if(G&&G.ents){const p=who(G,pid);if(!p)return null;const o=common(G);o.me=secret(G,p);if(over(G))o.res=results(G);return o}
  const m=s&&s.sec&&s.sec.find(q=>q[0]===pid);if(!m)return null;const o={};for(const k of ['v','n','lv','ph','left','nt','e','r'])o[k]=s[k];o.me=m[1];if(s.ph&&s.res)o.res=s.res;return o}

// ---------- on the client ----------
const LABEL={steal:'Take it',paint:'Hang a copy',stash:'Drop it in the basket',escape:'Climb the rope',free:'Let your friend out',pick:'Pick the lock',search:'Search the basket',inspect:'Inspect it',pose:'Pose'};
function picks(seed,a){const A=MH.art&&MH.art.copyShapes?MH.art.copyShapes(seed).answers:null;return(a||[]).slice(0,5).map((k,i)=>typeof k!='number'?'-':A?'cxyz'[(k-A[i]+8)%4]:'c').join('')}
function unpick(seed,s){const A=MH.art&&MH.art.copyShapes?MH.art.copyShapes(seed).answers:null;return[...s].map((c,i)=>c=='-'?null:((A?A[i]:0)+'cxyz'.indexOf(c))%4)}
// view = {W (level geometry and loot for MH.world), level, left, over, results, thieves,
//   ents:[{id,x,z,y,a,st (name of the pose),stage,who (id in MH.CAST),hue 0..3,sgt,tote,speed,name (Sergeants only)}],
//   roster:[{pid,name,kind:'?'|'sergeant'|'locked'|'thief',eid}], loot:[{id,k,...,look:'real'|'empty'|'fake',fake,tilt}],
//   baskets, cup, me:{role,eid,x,z,vx,vz,a,near:{type,id,label,x,z}|null,hold:{type,k 0..1}|null,job:{id,step,seed,k,ease,t}|null,...},
//   events:[{t,...}] new since the last apply}
function apply(view,s){
  view=view||{};if(!s||s.v!==1)return view;
  if(view.level!==s.lv||!view.W){view.level=s.lv;view.W=hall(s.lv);const p=places(s.lv);view.baskets=p.baskets.map(b=>({...b,y:C.floorY(view.W,b.x,b.z)}));view.cup={...p.cup,y:C.floorY(view.W,p.cup.x,p.cup.z)};view.map=new Map();view.en=0;view.loot=view.W.loot}
  const W=view.W,M=view.map,keep=new Set();if(s.n<view.n)view.en=0;view.n=s.n;view.left=s.left;view.over=!!s.ph;view.results=s.res||null;view.thieves=s.nt;W.t=ROUND-s.left;
  view.roster=s.r.map(q=>({pid:q[0],name:q[1],kind:['?','sergeant','locked','thief'][q[2]],eid:q[3]||0}));
  for(const q of s.e){let e=M.get(q[0]);if(!e)M.set(q[0],e={id:q[0]});keep.add(q[0]);e.x=q[1]/50;e.z=q[2]/50;e.a=q[3]/64*TAU;e.st=STN[q[4]];e.stage=q[4];e.who=WHO[q[5]];e.hue=q[6];e.sgt=!!(q[7]&1);e.tote=!!(q[7]&2);e.up=!!(q[7]&4);e.y=C.floorY(W,e.x,e.z)+(e.up?MH.PLINTH:0);e.speed=q[8]/10;const n=e.sgt&&view.roster.find(r=>r.eid==e.id);e.name=n?n.name:''}
  for(const k of M.keys())if(!keep.has(k))M.delete(k);view.ents=[...M.values()];
  const m=s.me;if(!m)return view;
  view.loot.forEach((l,i)=>{const v=m.l[i];if(l.raw===v)return;l.raw=v;l.got=v==='e';if(typeof v=='number'){l.look=l.state='real';l.fake=null;l.tilt=v/100}else if(v=='e'){l.look=l.state='empty';l.fake=null;l.tilt=0}
    else{const q=/^f(\d+?)([cxyz-]*):(-?\d+)$/.exec(v);l.look=l.state='fake';l.tilt=q?+q[3]/100:0;l.fake={score:q?+q[1]/10:.5,picks:q&&q[2]?unpick(l.seed,q[2]):[],tilt:l.tilt}}});
  const at=n=>{if(!n)return null;const [type,id]=n,o=type=='search'||type=='stash'?view.baskets[id]||view.baskets.slice().sort((a,b)=>dist(a,m)-dist(b,m))[0]:type=='free'||type=='pick'?view.cup:type=='escape'?W.ex:type=='pose'?W.plinths.slice().sort((a,b)=>dist(a,m)-dist(b,m))[0]:view.loot[id];return{type,id,label:LABEL[type],x:o.x,z:o.z,y:o.y}};
  const j=m.j;view.me={role:m.r,eid:m.e,seq:m.q,x:m.x,z:m.z,y:C.floorY(W,m.x,m.z),vx:m.vx,vz:m.vz,a:m.a,near:at(m.n),hold:m.h?{type:m.h[0],k:m.h[1]/100}:null,stun:m.su||0,cool:m.cd||0,
    job:j?{id:j[0],step:j[1],seed:view.loot[j[0]].seed,k:view.loot[j[0]].k,ease:j[2]/100,t:j[3]}:null,locked:m.lk||0,isLocked:m.lk!==undefined,
    stashed:m.quota?m.quota[0]:0,quota:m.quota?m.quota[1]:0,carry:m.c===undefined||m.c<0?null:m.c,heat:(m.heat||0)/100,pins:m.pins||0,wet:m.wet||0,study:(m.sd||0)/100,rope:!!m.rope,states:m.s||'',team:(m.team||[]).map(q=>({pid:q[0],eid:q[1],state:['free','locked','out'][q[2]]})),
    whistles:m.w||0,checks:m.ck||'',clues:(m.cl||[]).map(c=>({kind:c[0],value:c[0]=='who'?WHO[c[1]]:c[1]})),trails:(m.tr||[]).map(t=>{const o=[];for(let i=0;i<t.length;i+=2)o.push({x:t[i]/10,z:t[i+1]/10});return o}),photos:m.ph||[0,0]};
  view.events=m.ev.filter(q=>q.n>view.en);if(view.events.length)view.en=view.events[view.events.length-1].n;return view}
MH.party={create,step,over,results,setBot,input,action,near,viewFor,snapshot,apply,move,picks,places,STROLL,ROUND,WHO,HUES,BAL,VISITORS,STATES:STN,TUNE:S};
})();
