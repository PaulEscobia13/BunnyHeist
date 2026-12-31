// BunnyHeist: online play, the team mode. Pure logic: no rendering, no network. Needs core.js first.
//
// In a real round every thief and every Sergeant is a person, and the computer plays the visitors only. Thieves or Sergeants played by
// the computer exist for MH.net.solo (solo:true) and for tests (fill, or bot:true).
// MH.party.create({level,time,seed,players:[{pid,name,who,bot}],fill,solo}) -> G    level is an index into MH.LEVELS: 6 or 7, the two
//     big museums (MAPS lists them), or 1..5 for tests; time is 'day' or 'night'. Left out, both are drawn from the seed
//   step(G,dt)  over(G)  results(G)  setBot(G,pid,on) (for tests)
//   away(G,pid,on)   somebody lost the connection (true) or is back (false): meanwhile the bunny potters about like a visitor
//   leave(G,pid)     somebody is gone for good: the loot in that bag goes back, the quota gets fairer, and a round with one side empty ends ('left')
//   input(G,pid,{mx,mz,a,sneak,seq})   speed follows the length of (mx,mz): send MH.party.STROLL (.6) to walk like a visitor and 1 to run
//   action(G,pid,{type,...}) -> true if it was allowed
//     jump (refused in the air, posing, locked up, stunned or busy), act (does whatever near() offers), stop, gaze, sit, pose, chat, photo, whistle {id: bunny, optional}, noise {r}, cancel,
//     eat (at the food truck), phone {cam: number or null} (Sergeants: watch a camera, standing still, 12 s at most; at the desk of the
//     security room, near() type 'desk', for as long as you like: null, act, jump or walking gets up),
//     emote {k:'dance'|'wave'|'laugh'|'clap'|'cry'|'faint'} (MH.party.EMOTES; also in the cell; walking ends it, or time, but for the dance), dance (the same as emote dance),
//     grab (thieves): the nearest visitor becomes a hostage, or with a hostage: let go. act inside a free cubicle then swaps clothes, once a round,
//     spec {on} and watch {dir:-1|1} (in the cell): watch a friend, the next one; breaking out needs spec off first,
//     shout (over a shoulder or behind bars), wiggle {d:-1|1} (over a shoulder: left and right in turn, see WIG in core.js), act with a thief on the shoulder: throw in at the cell door, elsewhere put down (1.5 s),
//     job {step,score,picks,tilt,draw}: the result of a mini-game. picks is a string, one letter a shape, see picks() below. draw is the
//     player's own drawing (step 'sketch'), 1 to 3000 characters A-Z a-z 0-9 _ -: it is what hangs on the wall after the swap
//   viewFor(G,pid,common(G),have) -> compact snapshot holding only what that player may know. This is what to send. The third
//     argument may be left out: it saves work when several views of the same moment are made.
//     have is a Set you keep for each connection: a drawing is long, so it is sent once and its number remembered there. Empty it when
//     somebody comes back. Without have every view holds all the drawings that player can see.
//   snapshot(G) -> everything, secrets included, for tests and replays. viewFor(snapshot,pid) works too.
//   apply(view,snap) -> view (pass {} the first time): easy to read state for rendering, see the bottom of this file
//   move(W,p,input,dt), leap(p), fall(p,dt): the movement step itself and jumping, for prediction on the client. p.air is the height
//   picks(seed,[five colours, pot numbers or null]) -> string: the pots used in copycat or sketch written as c (right colour), x y z (one, two, three pots further on) or - (never painted)
window.MH=window.MH||{};
(function(){
'use strict';
const C=MH.core,{WALK,SNEAK}=C.K,adiff=C.adiff,TAU=Math.PI*2;
const STROLL=.6,ROUND=300,LONG=420,LEAP=C.K.JV||5.1,GRAV=18.5,WAIT={jump:0,whistle:4,wrong:8,phone:10,look:12}; // seconds before you may do it again (jump again the moment you land); look is how long the phone stays out. And the big museums get a longer round. A jump takes .55 s and is .7 high
// The jail: seconds a guard can carry somebody, the least a try at breaking out takes, the wait before the next one,
// how many tries there are, the last chance when all are in, and how fast one walks with a bunny over the shoulder.
// The arrest: seconds each needs at least for the cuffs and for slipping out of them, when the guard has won anyway, and how far apart they are.
const CUFF={cuff:1.8,slip:2.5,most:10,far:.75};
const JAIL={carry:35,least:5,rest:6,tries:3,last:75,slow:.8,fly:.7};
// The lights: seconds until they come back by themselves, until they can be cut again, and how much of their sight guards keep.
const POWER={off:60,rest:60,sight:.7,least:2};
// Caution tape: pieces within this many metres of a find are shut too, for so many seconds. A mistake shows guards a circle for 10 s.
const TAPE={r:2.5,t:45,share:.85},ALERT=10;
const QUEUE=20,REACH=2.8,WHISTLES=3,TRAIL=20;
const WHO=['dibs','pudge','noodle','patches','crumb','moth','mumbles'],HUES=4,LOOKN=7*4;
const NAMES=['Bramble','Button','Clover','Pickle','Mabel','Thimble','Biscuit','Fern','Waffle','Juniper','Socks','Turnip'];
// A hostage: metres to grab one, seconds it takes, how fast you walk with one, how long it lasts, the wait after one got away, how long
// changing clothes takes, and how long the visitor sits in the cubicle in toilet paper if nobody knocks.
const HOST={reach:1.3,grab:.7,slow:.8,t:35,wait:6,swap:2.5,wrap:60};
// Emotes, in the order of the wheel, and how many seconds each lasts by itself. A dance goes on until you move.
const EMO={dance:1e9,wave:4,laugh:4,clap:4,cry:4,faint:5},EMOTES=Object.keys(EMO);
const ST={idle:0,gaze:1,lean:2,sit:3,pose:4,chat:5,laugh:6,stare:7,climb:8,inspect:9,whistle:10,stun:11,photo:12,phone:13,eat:14,throw:15,knock:16,stall:17,carried:18,jailed:19,thrown:20,dance:21,fuse:22,snatch:23,wave:24,clap:25,cry:26,faint:27,hostage:28,wrapped:29,pinned:30,cuffing:31},STN=Object.keys(ST),emoting=e=>EMO[STN[e.st]]!==undefined;
const CROWD={2:10,3:12,4:15,5:18,6:18,7:21,8:24}; // computer visitors, by number of players: enough cover for every thief
const CROWDS={2:14,3:16,4:19,5:22,6:23,7:25,8:27}; // and in the big museums
// How each table is balanced, by Sergeants then thieves: the quota, then in seconds how long paint takes to dry,
// how long loot must sit in a basket before it is safe, how long the jail stays shut to friends, and how long an inspection takes.
const BAL={1:{1:[6,36,35,15,2],2:[9,43,35,15,2],3:[11,57,45,28,1.6],4:[12,64,80,40,1.2]},2:{3:[9,42,35,15,2],4:[10,58,38,17,2],5:[12,51,38,17,2],6:[12,65,45,25,2]}};
// The same for the big museums, and how the quota differs from museum to museum and from day to night.
const BIG={1:{1:[5,38,35,20,2],2:[11,48,35,22,2],3:[17,64,40,28,1.8],4:[21,82,45,34,1.5]},2:{3:[14,50,38,20,2],4:[19,58,38,22,2],5:[22,70,40,24,2],6:[25,80,42,26,1.7]}};
// What thieves need on the main maps, measured with computer players: by guards, for 1 to 7 thieves against one guard, and 2 to 6 against two.
const QUOTA={6:{day:{1:[6,12,18,21,25,29,34],2:[10,15,20,21,25]},night:{1:[6,12,18,21,26,30,34],2:[9,14,18,23,25]}},7:{day:{1:[5,11,16,21,26,30,34],2:[9,14,19,23,25]},night:{1:[5,10,17,22,26,31,34],2:[9,14,19,23,26]}}};
// Which wing you get changes things a little too: seconds of drying, by number of players.
const TWEAK={6:{day:{2:-4,3:4,8:3},night:{2:-4,3:4,5:2,8:2}},7:{day:{5:-2,6:-7},night:{2:2,3:-3,4:6,6:2}}};
// Alone on this device (MH.net.solo): one person is the Sergeant and the computer plays the thieves. n is everybody but the visitors.
// A small round is a shorter one, by number of players: with two of you, five minutes are plenty.
const LEN={2:300,3:360};
const SOLO={6:{day:{n:4,len:360,crowd:19,bal:[16,64,40,28,1.8]},night:{n:4,len:360,crowd:19,bal:[17,64,40,28,1.8]}},7:{day:{n:4,len:360,crowd:19,bal:[15,64,40,28,1.8]},night:{n:4,len:360,crowd:19,bal:[16,70,40,28,1.8]}}};
const maxGuards=n=>n>3?2:1; // when a room chooses its roles
// The table for a team of any size: somebody may leave.
const table=(big,ns,nt)=>{const T=(big?BIG:BAL)[ns],k=Object.keys(T).map(Number),m=clamp(nt,Math.min(...k),Math.max(...k)),b=(T[m]||T[k[0]]).slice();b[0]*=1+(nt-m)*(nt>m?.12:1/m);return b};
// Extra places on each level (the big ones bring their own): two drop baskets, and the lock-up for levels without a jail.
const PLACE={1:{b:[[8,1],[22,16]],c:[15,15]},2:{b:[[1,1],[25,12]],c:[7,16]},3:{b:[[1,1],[26,18]],c:[8,18]},4:{b:[[1,1],[11,18]],c:[28,13]},5:{b:[[4,1],[25,19]],c:[7,20]}};
const spots=i=>Number.isInteger(i)&&i>0&&MH.LEVELS[i]?PLACE[i]||MH.LEVELS[i].party||null:null,MAPS=[6,7].filter(spots);if(!MAPS.length)MAPS.push(1,2,3,4,5);
const roundOf=i=>i>5?LONG:ROUND;
// Daylight: Sergeants see further, but a busier, brighter building swallows more of the noise.
const SIGHT={day:1.15,night:1},EARS={day:.8,night:1};

const clamp=(v,a,b)=>v<a?a:v>b?b:v,dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),num=v=>typeof v=='number'&&v===v&&Math.abs(v)<1e7;
const rnd=G=>{G.r=G.r+0x6D2B79F5|0;let t=Math.imul(G.r^G.r>>>15,1|G.r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const rr=(G,a,b)=>a+rnd(G)*(b-a),pickOne=(G,a)=>a[Math.floor(rnd(G)*a.length)];
const shuffle=(G,a)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd(G)*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
// A cubicle: c is its middle, (dx,dz) points out of the door, w wide and d deep. m makes it that much bigger all round.
const out=(c,o)=>(o.x-c.x)*c.dx+(o.z-c.z)*c.dz,side=(c,o)=>Math.abs((o.x-c.x)*c.dz-(o.z-c.z)*c.dx),inStall=(c,o,m)=>side(c,o)<c.w/2+(m||0)&&Math.abs(out(c,o))<c.d/2+(m||0);
const atDoor=(W,c,o)=>side(c,o)<c.w/2+.3&&out(c,o)>c.d/2&&out(c,o)<c.d/2+1.4&&same(W,c,o);
const levelOf=(W,o)=>C.floorY(W,o.x,o.z),same=(W,a,b)=>Math.abs(levelOf(W,a)-levelOf(W,b))<.7;
const clearTo=(W,a,b)=>C.clear(W,a,b,false);

// ---------- movement, shared with the client ----------
function move(W,p,i,dt){
  let mx=i.mx||0,mz=i.mz||0,m=Math.hypot(mx,mz);if(m>1){mx/=m;mz/=m;m=1}if(m<.12)m=0;
  const top=i.sneak?SNEAK:WALK,k=1-Math.exp(-dt*(m?16:20));
  p.vx+=((m?mx*top:0)-p.vx)*k;p.vz+=((m?mz*top:0)-p.vz)*k;if(!m&&Math.hypot(p.vx,p.vz)<.05)p.vx=p.vz=0;
  const x0=p.x,z0=p.z;p.x+=p.vx*dt;p.z+=p.vz*dt;C.push(W,p);if(C.drop)C.drop(W,p,x0,z0); // over a low barrier in the air, and down to a lower floor without a jerk
 
  if(dt>0){const rx=(p.x-x0)/dt,rz=(p.z-z0)/dt,r=Math.hypot(rx,rz),v=Math.hypot(p.vx,p.vz);p.speed=Math.min(r,top);if(r<v){p.vx=rx;p.vz=rz}}
  if(m)turn(p,Math.atan2(mz,mx),dt*14);
  if(W.stalls)for(const c of W.stalls)if(c.shut&&!(p.stall!==null&&p.stall!==undefined&&W.stalls[p.stall]===c)){const u=out(c,p),far=c.d/2+.28;if(side(c,p)<c.w/2&&u>-c.d/2&&u<far){p.x+=c.dx*(far-u);p.z+=c.dz*(far-u)}} // a shut door keeps everybody else out
  if(W.jail&&!p.held&&inStall(W.jail,p)){const c=W.jail,u=c.d/2+.28-out(c,p);p.x+=c.dx*u;p.z+=c.dz*u} // only prisoners are inside
  if(p.on&&Math.hypot(p.x-p.on.x,p.z-p.on.z)>.74)p.on=null;
  fall(p,dt)}
function leap(p){if(p.air>0||p.vy||p.st===ST.pose)return false;p.vy=LEAP;return true}
function fall(p,dt){if(!p.vy&&!(p.air>0))return;p.air=(p.air||0)+p.vy*dt-GRAV/2*dt*dt;p.vy-=GRAV*dt;if(p.air<=0){p.air=p.vy=0;p.land=true}}
const turn=(p,a,m)=>{p.a+=clamp(adiff(p.a,a),-m,m)};

// ---------- setting up ----------
function create(o){
  o=o||{};const G={r:(num(o.seed)?o.seed:Math.random()*2**31)|0,t:0,n:0,status:'play'};for(let i=0;i<4;i++)rnd(G);
  G.level=spots(o.level)?o.level:pickOne(G,MAPS);const big=G.level>5;
  G.time=o.time=='day'||o.time=='night'?o.time:big&&rnd(G)<.5?'day':'night';
  const W=G.W=hall(G.level,G.time);G.rq=99;
  const s=Math.floor(W.start.x)+Math.floor(W.start.z)*W.w,seen=new Set([s]),q=[s];
  for(const n of q){const x=n%W.w,z=(n/W.w)|0;for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const m=n+dx+dz*W.w;if(!seen.has(m)&&C.walkable(W,x,z,dx,dz)){seen.add(m);q.push(m)}}}
  G.floor=q.map(n=>({x:n%W.w+.5,z:((n/W.w)|0)+.5}));
  const pl=places(G.level,W);G.baskets=pl.baskets.map(b=>({...b,held:[]}));G.cup=pl.cup;
  // The big museums have a street: a van to throw the loot into instead of laundry baskets, a food truck, bathrooms and cameras.
  const L=W.L;G.van=L.van?{x:W.ex.x,z:W.ex.z,held:[],n:0}:null;G.bagMax=G.van?3:1;G.stalls=W.stalls.map(c=>({x:c.x,z:c.z,dx:c.dx,dz:c.dz,w:c.w,d:c.d,e:null,t:0}));G.cctv=W.cctv;
  G.eat=(L.eat||[]).map(([x,z])=>({x:x+.5,z:z+.5}));G.stalls.forEach(c=>{c.out={x:c.x+c.dx*(c.d/2+.5),z:c.z+c.dz*(c.d/2+.5)}});G.inside=c=>!G.stalls.some(q=>inStall(q,c,.2))&&!(G.van&&dist(c,G.van)<1.5)&&!(W.jail&&inStall(W.jail,c,.2));G.jail=W.jail;G.jailT=0;G.last=null;G.power=W.elec?{x:W.elec.x,z:W.elec.z,a:W.elec.a,on:true,t:0,cool:0}:null;
  G.loot=W.loot.map(l=>{const f=l.k=='f'?{x:l.x+l.nx*.55,z:l.z+l.nz*.55}:{x:l.x,z:l.z},e={id:l.id,k:l.k,x:l.x,z:l.z,nx:l.nx,nz:l.nz,seed:l.seed,name:l.n,face:f,master:!!l.master,worth:l.k=='S'||l.master?3:l.k=='f'?2:1,big:l.k!='f',state:'real',fake:null,at:0,by:null,trail:[],hot:0,found:0,tape:false,shutT:0,left:false,back:false,rest:Math.round(rr(G,-6,6))};
    e.near=G.floor.filter(c=>reach(W,e,c));e.far=G.floor.filter(c=>{const d=dist(c,f);return d>1.3&&d<3.2&&(l.k!='f'||(c.x-f.x)*l.nx+(c.z-f.z)*l.nz>.8)&&same(W,c,e.near[0]||c)&&clearTo(W,c,f)});return e});
  G.floor=G.floor.filter(G.inside);G.sits=G.floor.filter(c=>[[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>W.R[Math.floor(c.z)+b]?.[Math.floor(c.x)+a]=='#')&&!W.S[Math.floor(c.z)][Math.floor(c.x)]);
  // who is who
  const list=[],ids=new Set();for(const p of Array.isArray(o.players)?o.players.slice(0,8):[]){if(!p||p.pid===undefined||p.pid===null||ids.has(String(p.pid)))continue;ids.add(String(p.pid));list.push(p)}
  const alone=o.solo===true&&SOLO[G.level]?SOLO[G.level][G.time]:null,want=alone?alone.n:num(o.fill)?clamp(Math.floor(o.fill),2,8):o.solo===true?5:0,free=shuffle(G,NAMES.slice());
  for(let i=1;list.length<want;i++)if(!ids.has('bot'+i))list.push({pid:'bot'+i,name:free.pop(),bot:true,want:'any'});
  const n=list.length,ns=num(o.guards)&&n>1?clamp(Math.floor(o.guards),1,maxGuards(n)):n>5?2:1;
  const role=new Map(),left=()=>list.filter(p=>!role.has(p));
  // drawn at random, unless the room chooses its roles: then the server passes on who wants what, and how many Sergeants that makes
  const sg=[...left().filter(p=>p.want=='sergeant'),...shuffle(G,left().filter(p=>p.want!='sergeant'&&p.want!='thief')),...left().filter(p=>p.want=='thief')];
  for(const p of sg){if([...role.values()].filter(r=>r=='sergeant').length>=ns)break;if(!role.has(p))role.set(p,'sergeant')}
  G.len=G.left=alone?alone.len:big&&(ns==1&&n==8?400:LEN[n])||roundOf(G.level); // seven thieves against one Sergeant: the quota is at its top, so a little less time
  G.ents=[];G.used=new Set();G.nos=new Set();G.hung=new Map(); // the drawings that have been on a wall, by number
  G.players=list.map(p=>({pid:p.pid,name:String(p.name||'Bunny').slice(0,32),who:p.who,role:role.get(p)||'thief',bot:!!p.bot,inp:{mx:0,mz:0,a:0,sneak:false},seq:0,e:null,job:null,hold:null,bag:[],photo:null,sketch:null,away:false,left:false,w:null,desk:false,from:null,lastCam:0,load:null,loadT:0,carrier:null,next:0,arrests:0,tries:JAIL.tries,prison:false,watch:null,key:false,alert:null,slips:0,wig:0,wigD:0,wigAt:-9,wigT:[],wigN:0,wigK:1,wigR:0,wigC:0,safe:0,shoutT:-9,lockSeed:1,phone:null,phoneT:0,lookT:0,rang:0,coolMax:WAIT.whistle,vanN:0,whistles:WHISTLES,cool:0,stun:0,wrongT:-99,i:0,hopT:-9,tried:-9,sat:0,satT:-99,queue:0,eyes:false,mark:0,
    pins:0,locked:false,lockT:0,out:false,heat:0,wet:0,study:{},look:{},checks:{},trails:[],clues:[],box:[],en:0,b:p.bot?{}:null,st:{stole:0,stashed:0,art:0,caught:0,right:0,wrong:0,found:0,freed:0,lost:0,threw:0,broke:0,keys:0,cuts:0,swapped:0}}));
  G.players.forEach((p,i)=>{p.i=i;p.key=p.role=='sergeant';Object.assign(p,{swaps:p.role=='thief'&&G.stalls.length?1:0,host:null,hostT:0,grabT:0,needT:-9,emo:false,spec:false,cellView:false})});G.clangs=[];
  const th=G.players.filter(p=>p.role=='thief'),bal=alone?alone.bal:table(big,ns,th.length);
  const tw=big&&!alone&&TWEAK[G.level][G.time][n]||0;
  const qt=big&&!alone&&(QUOTA[G.level][G.time][ns]||[])[th.length-ns];if(qt)bal[0]=qt;
  G.quota=num(o.quota)?o.quota:Math.min(Math.round(bal[0])+(big?0:bal[0]<9?0:{1:n>5?-1:0,4:1,5:1}[G.level]||0),G.loot.reduce((n,l)=>n+l.worth,0)-1); // cramped and roomy buildings differ
  [G.dry,G.bank,G.shut,G.peer]=num(o.dry)?[o.dry,o.bank||35,o.shut||15,o.peer||2]:bal.slice(1);G.dry+=tw; // after a theft your paws are covered in paint, and the whole team shares one towel
  if(th.length==1)th[0].pins=G.jail?0:1; // nobody can let a lone thief out
  const looks=shuffle(G,Array.from({length:LOOKN},(_,i)=>[i%WHO.length,(i/WHO.length)|0]));let li=0;
  for(const p of G.players){const sgt=p.role=='sergeant';p.e=ent(G,sgt?[Math.max(0,WHO.indexOf(p.who)),0]:looks[li++%LOOKN],p);p.e.sgt=sgt;
    // one Sergeant starts at the door, a second one near the rope; thieves well away from them and from each other
    let c=W.start;if(sgt&&big&&G.players.some(q=>q.e&&q!=p&&q.e.sgt))c=G.floor.find(c=>dist(c,W.ex)>1.5&&dist(c,W.ex)<4)||c;
    for(let k=0,b=-1;!sgt&&k<12;k++){const f=pickOne(G,G.floor),d=Math.min(9,dist(f,W.start),...G.players.filter(q=>q.e&&q!=p).map(q=>dist(q.e,f)));if(d>b){b=d;c=f}}
    place(G,p.e,c,sgt&&c==W.start?.5:.2)}
  // visitors repeat the thieves' looks, so that nobody is the only bunny of a kind
  for(let i=0;i<(alone?alone.crowd:(big?CROWDS:CROWD)[n]);i++){const e=ent(G,i<li?looks[i]:looks[li++%LOOKN],null);e.tote=rnd(G)<.25;place(G,e,pickOne(G,G.floor),.2);e.n={do:'rest',t:rr(G,0,3),pace:rnd(G)<.5?1:rr(G,.84,1),next:null};G.ents.push(e)}
  for(const p of G.players)G.ents.push(p.e);shuffle(G,G.ents);zones(G);
  G.nS=ns;G.nT=th.length;for(const p of G.players)seeArt(G,p);G.solo=!!alone;rec(G,'start');return G}
// js/replay.js, if it is there, films every round for the show at the end. What it keeps (G.rec) stays here until the round is over.
function rec(G,what,dt){const R=MH.replay&&MH.replay.rec;if(!R||G.noRec)return null;try{return R[what](G,dt)}catch(e){G.noRec=true;if(typeof console!='undefined')console.error('replay',e);return null}}
function hall(i,time){const W=C.create(i,undefined,time);W.gs=[];W.cams=[];W.las=[];W.power=false;W._open=true;W.doors.forEach(d=>d.open=true);W.keyAt=null;
  const L=W.L,m=L.master||[];for(const l of W.loot)l.master=m.some(([x,z])=>Math.floor(l.x)==x&&Math.floor(l.z)==z);
  W.stalls=(L.wc||[]).map(c=>({x:c.x+.5,z:c.z+.5,dx:c.dx,dz:c.dz,w:c.w||1,d:c.d||1,y:C.floorY(W,c.x+.5,c.z+.5),shut:false}));
  W.jail=W.jail||null;W.elec=L.power?{...W.elec,x:L.power.x+.5,z:L.power.z+.5,a:L.power.a,y:C.floorY(W,L.power.x+.5,L.power.z+.5),on:true,t:0,cool:0}:null;
  W.desk=L.desk?{x:L.desk.x+.5,z:L.desk.z+.5,a:L.desk.a,y:C.floorY(W,L.desk.x+.5,L.desk.z+.5)}:null;
  W.cctv=(W.cctv&&W.cctv.length?W.cctv:(L.cctv||[]).map(c=>({x:c.x+.5,z:c.z+.5,a:c.a,n:c.n}))).map(c=>({...c,live:false}));return W}
// Rough regions of the floor, for patrols: when was a Sergeant last there?
const zoneOf=o=>Math.floor(o.x/8)+Math.floor(o.z/8)*9;
function zones(G){const m=new Map();for(const c of G.floor){const k=zoneOf(c);if(!m.has(k))m.set(k,[]);m.get(k).push(c)}G.zones=new Map();
  for(const [k,f] of m){if(f.length<6)continue;const m={x:f.reduce((n,c)=>n+c.x,0)/f.length,z:f.reduce((n,c)=>n+c.z,0)/f.length};G.zones.set(k,{t:-30,c:f.reduce((a,b)=>dist(a,m)<dist(b,m)?a:b)})}}
function places(i,W){const p=spots(i),at=([x,z])=>({x:x+.5,z:z+.5});return{baskets:MH.LEVELS[i].van?[]:p.b.map(at),cup:W&&W.jail?C.jailFront(W):at(p.c)}} // on the main maps: the floor in front of the bars
function newId(G){let i;do i=1+Math.floor(rnd(G)*250);while(G.used.has(i));G.used.add(i);if(G.used.size>200)G.used=new Set([i,...G.ents.map(e=>e.id)]);return i}
function ent(G,look,p){return{id:newId(G),who:look[0],hue:look[1],pl:p?p.pid:null,x:0,z:0,a:rr(G,0,TAU),vx:0,vz:0,speed:0,st:0,stT:0,on:null,face:null,sgt:false,tote:false,gone:false,nav:null,cry:0,air:0,vy:0,land:false,stall:null,food:0,held:0,host:null,cap:false,wrap:false}}
function place(G,e,c,j){e.x=c.x+rr(G,-j,j);e.z=c.z+rr(G,-j,j);e.vx=e.vz=e.air=e.vy=0;C.push(G.W,e)}
const reach=(W,l,c)=>{const f=l.face;if(l.k=='f'){if((c.x-f.x)*l.nx+(c.z-f.z)*l.nz<.02)return false}return dist(c,f)<(l.k=='f'?1.2:1.4)&&Math.abs(levelOf(W,c)-levelOf(W,{x:l.x+l.nx,z:l.z+l.nz}))<.7&&clearTo(W,c,l.k=='f'?f:{x:l.x+(c.x-l.x)*.45,z:l.z+(c.z-l.z)*.45})};
const who=(G,pid)=>G.players.find(p=>p.pid===pid);
const caged=p=>p.locked&&!p.carrier; // in the jail: friends can open it, always
const inside=p=>caged(p)&&!p.prison; // and with a chance of getting out alone
const dark=G=>!!G.power&&!G.power.on;
const isRelic=l=>l.k!='f'&&l.k!='S'; // stands on a plinth: gone is gone, and a clone of clay takes its place
const open=(G,l)=>l.state=='real'&&!l.tape&&!(l.shutT>G.t); // can be stolen right now
const free=p=>p.role=='thief'&&!p.locked&&!p.out;
const unseen=e=>e.gone||e.stall!==null; // not to be seen by anybody
const hidden=e=>unseen(e)||e.held>0||!!e.host||e.wrap; // or in plain sight, but out of the game for now: also a hostage, and one in toilet paper
const full=(G,p)=>p.bag.length>=G.bagMax;
const stores=G=>G.van?[G.van]:G.baskets;
const stashed=G=>stores(G).reduce((n,b)=>n+b.held.reduce((m,h)=>m+G.loot[h.id].worth,0),0)+(G.banked||0);
const ropeDown=G=>stashed(G)>=G.quota;
// The quota must stay within reach: never more than what is safe plus 85 % of what is in the bags or can still be taken.
function cap(G){const left=G.loot.reduce((n,l)=>n+(l.state=='real'&&!l.tape?l.worth:0),0),bags=G.players.reduce((n,p)=>n+p.bag.reduce((m,i)=>m+G.loot[i].worth,0),0),q=Math.max(1,stashed(G)+Math.floor((left+bags)*TAPE.share));
  if(q<G.quota){const was=ropeDown(G);G.quota=q;if(!was&&ropeDown(G))tellAll(G,G.van?'van':'rope',G.van?{go:1}:{down:1},p=>p.role=='thief')}}

// ---------- telling players things ----------
// Every event has a running number n, by which apply() knows what is new. A count of the event's own travels as num, and is n again in view.events.
function tell(G,p,t,o){const{n,...q}=o;p.box.push({n:++p.en,t,...q,...(n===undefined?{}:{num:n}),_:G.t});if(p.box.length>8)p.box.shift()}
function tellAll(G,t,o,f){for(const p of G.players)if(!f||f(p))tell(G,p,t,o)}
const r1=v=>Math.round(v*10)/10;
function sound(G,x,z,r,t){r*=EARS[G.time];tellAll(G,t||'squeak',{x:r1(x),z:r1(z),r:r1(r)},p=>dist(ear(G,p),{x,z})<r);
  for(const p of G.players)if(p.b&&p.role=='sergeant'&&dist(p.e,{x,z})<r)p.b.heard={x,z,t:G.t,rope:t=='rope'}}
function thud(G,p){const e=p.e,r=(e.speed>2.75?5:3.4)*EARS[G.time];tellAll(G,'thud',{x:r1(e.x),z:r1(e.z)},q=>q!=p&&!q.locked&&dist(q.e,e)<r);
  if(p.role=='thief')for(const q of guards(G))if(q.b&&!q.b.heard&&dist(q.e,e)<r)q.b.heard={x:e.x,z:e.z,t:G.t}}
const ear=(G,p)=>p.locked&&!G.jail?G.cup:p.e;

// ---------- what can this player do here? ----------
const waiting=G=>G.players.some(q=>caged(q)&&q.lockT>G.shut); // somebody in there, and the door has been shut for long enough
const atChute=(W,c,e)=>dist(c,e)<1.2&&same(W,c,e)&&clearTo(W,e,c);
// The visitor this thief could take as a hostage right now.
function prey(G,p){const e=p.e;if(p.role!='thief'||!p.swaps||p.host||p.locked||p.out||p.left||p.stun>0||p.job||p.hold||e.stall!==null||e.air>0||e.vy||G.t<p.grabT||G.status!='play')return null;let b=null,bd=HOST.reach;
  for(const o of G.ents)if(o.n&&!hidden(o)&&!o.on){const d=dist(o,e);if(d<bd&&same(G.W,o,e)&&clearTo(G.W,e,o)){b=o;bd=d}}return b}
const atBox=(G,e)=>dist(G.power,e)<1.3&&same(G.W,G.power,e);
// The guard whose key can be reached from behind: close, and not in front of the eyes.
const belt=(G,e,far)=>guards(G).find(g=>g.key&&g.e.stall===null&&dist(g.e,e)<(far||1.2)&&Math.abs(adiff(g.e.a,Math.atan2(e.z-g.e.z,e.x-g.e.x)))>TAU/6&&same(G.W,g.e,e));
function near(G,p){
  const W=G.W,e=p.e;if(G.status!='play'||p.out||p.stun>0||p.job||p.hold)return null;
  if(p.role=='thief'){
    if(G.jail&&p.locked)return p.prison||p.carrier||p.spec||p.lockT<1||G.t<p.next?null:{type:'jail',label:'Break out'};
    if(p.locked)return p.pins>0&&p.lockT>12?{type:'pick',label:'Pick the lock'}:null;
    if(e.stall!==null)return p.photo!==null&&!p.sketch?{type:'sketch',id:p.photo,label:'Sketch it'}:{type:'stall',id:e.stall,label:'Open the door'};
    if(e.air>0)return null;
    if(p.host){const i=G.stalls.findIndex(c=>!c.e&&inStall(c,e));return i>=0&&p.swaps?{type:'swap',id:i,label:'Swap clothes'}:null} // hands full
    if(!p.key&&!G.stalls.some(c=>inStall(c,e))){const g=belt(G,e);if(g)return{type:'snatch',id:g.e.id,label:'Snatch the key'}}
    if(G.power&&G.power.on&&!(G.power.cool>0)&&atBox(G,e))return{type:'power',label:'Cut the power'};
    if(G.van){const d=dist(G.van,e);
      if(p.bag.length&&d<2.2&&clearTo(W,e,G.van))return{type:'van',id:0,label:'Throw it in'};
      if(!p.bag.length&&ropeDown(G)&&d<1.3)return{type:'van',id:1,label:'Drive off'};
      const h=p.bag.length||ropeDown(G)?W.chutes.findIndex(c=>atChute(W,c,e)):-1;if(h>=0)return p.bag.length?{type:'chute',id:h,label:'Throw it down'}:{type:'slide',id:h,label:'Slide out'};
      const i=G.stalls.findIndex(c=>!c.e&&inStall(c,e));if(i>=0)return{type:'stall',id:i,label:'Shut the door'}}
    if(p.bag.length&&G.baskets.some(b=>dist(b,e)<1.3&&same(W,b,e)))return{type:'stash',label:'Drop it in the basket'};
    if(!G.van&&ropeDown(G)&&dist(W.ex,e)<1.1&&same(W,W.ex,e))return{type:'escape',label:'Climb the rope'};
    if(dist(G.cup,e)<1.5&&same(W,G.cup,e)&&waiting(G))return!G.jail||p.key?{type:'free',label:'Let your friend out'}:{type:'nokey',label:'You need the key'};
  }
  if(p.load)return dist(G.cup,e)<1.5&&same(W,G.cup,e)?{type:'throw',label:'Throw them in'}:null;
  if(p.role=='sergeant'){if(e.stall!==null)return{type:'stall',id:e.stall,label:'Open the door'};
    const i=G.van&&G.t>=p.queue?G.stalls.findIndex(c=>!c.e&&inStall(c,e)):-1;if(i>=0)return{type:'stall',id:i,label:'Shut the door'}; // a guard may need a cubicle too, or wait in one
    if(p.desk)return{type:'desk',label:'Get up'};if(dark(G)&&atBox(G,e))return{type:'power',label:'Fix the power'};
    if(!p.key&&W.desk&&dist(W.desk,e)<1.2&&same(W,W.desk,e)&&!(e.air>0))return{type:'key',label:'Take a new key'};if(W.desk&&dist(W.desk,e)<1.2&&same(W,W.desk,e)&&!(e.air>0)&&!G.players.some(q=>q.desk))return{type:'desk',label:'Watch the cameras'};
    const c=G.stalls.findIndex(c=>c.e&&atDoor(W,c,e));if(c>=0)return{type:'knock',id:c,label:'Knock'};
    const b=G.baskets.findIndex(b=>dist(b,e)<1.3&&same(W,b,e));if(b>=0)return{type:'search',id:b,label:'Search the basket'}}
  let best=null,bs=9;for(const l of G.loot){if(!reach(W,l,e))continue;const s=dist(e,l.face)-.35*Math.cos(adiff(e.a,Math.atan2(l.z-e.z,l.x-e.x)));if(s>=bs)continue;
    let n=null;if(p.role=='sergeant')n={type:'inspect',id:l.id,label:'Inspect it'};
    else if(l.tape||l.back||l.shutT>G.t)continue;
    else if(p.role=='thief'&&l.master){if(l.state=='real'){if(p.sketch){if(p.sketch.id==l.id&&!full(G,p))n={type:'cut',id:l.id,label:'Swap it'}}else if(p.photo!==l.id)n={type:'photo',id:l.id,label:'Take a photo'}}}
    else if(p.role=='thief'&&l.state=='real'&&!full(G,p)&&!p.wet)n={type:'steal',id:l.id,label:'Take it'};
    else if(p.role=='thief'&&l.state=='empty'&&l.k=='f')n={type:'paint',id:l.id,label:'Hang a copy'};
    if(n){bs=s;best=n}}
  if(best)return best;
  if(!e.st&&canEat(G,e))return{type:'eat',label:'Buy a snack'};
  if(!e.st)for(const o of W.plinths)if(dist(o,e)<1.15&&same(W,{x:o.x,z:o.z},e))return{type:'pose',label:'Pose'};
  return null}

// ---------- actions ----------
const canEat=(G,e)=>G.eat.some(c=>dist(c,e)<1.1);
function shutIn(G,e,i){const c=G.stalls[i];c.e=e;c.t=G.t;G.W.stalls[i].shut=true;e.stall=i;e.nav=null;tuck(c,e);begin(G,e,ST.stall);e.a=Math.atan2(c.dz,c.dx)}
// in from the door and the walls, but not to the very middle: nobody likes being tugged
function tuck(c,e){const u=out(c,e),v=(e.x-c.x)*c.dz-(e.z-c.z)*c.dx,a=Math.max(0,c.d/2-.4),b=Math.max(0,c.w/2-.4),U=clamp(u,-a,a),V=clamp(v,-b,b);e.x=c.x+c.dx*U+c.dz*V;e.z=c.z+c.dz*U-c.dx*V;e.vx=e.vz=0}
function openUp(G,e){if(e.stall===null)return;const c=G.stalls[e.stall];const i=e.stall,h=e.pl===null?null:(who(G,e.pl)||{}).host;c.e=null;G.W.stalls[i].shut=false;e.stall=null;rest(e);if(h&&h.stall===i){h.stall=null;begin(G,h,ST.hostage)}}
// A camera shows what is in front of it, when the light is on. Everyone can see the light.
const camSees=(G,i,q)=>{if(dark(G))return false;const c=G.cctv[i],d=dist(c,q);return d<12&&Math.abs(adiff(c.a,Math.atan2(q.z-c.z,q.x-c.x)))<1&&clearTo(G.W,q,c)};
const watching=G=>dark(G)?[]:[...new Set(G.players.filter(p=>p.phone!==null).map(p=>p.phone))].sort((a,b)=>a-b);
const holdFor=(G,p,t)=>t=='inspect'?G.peer:t=='free'&&p.key?.5:HOLD[t],HOLD={chute:1.4,slide:2.4,grab:HOST.grab,swap:HOST.swap,snatch:.5,key:3,throw:.6,drop:1.5,van:1.1,drive:2.4,knock:2,search:2,free:2.5,stash:.7,escape:2.2,pick:6},LOOKS={chute:ST.throw,slide:ST.climb,grab:ST.snatch,snatch:ST.snatch,key:ST.inspect,throw:ST.throw,drop:ST.lean,van:ST.throw,drive:ST.climb,knock:ST.knock,inspect:ST.inspect,search:ST.inspect,free:ST.lean,stash:ST.lean,escape:ST.climb,pick:ST.lean};
function rest(e){e.st=0;e.face=null;e.stT=0}
function begin(G,e,st,face){e.st=st;e.stT=0;e.face=face||null;e.vx=e.vz=0}
const POSE={photo:ST.photo};
const soloJob=(p,step,seed,st)=>{p.job={id:-1,step,t:0,ease:0,seed};if(st)begin(null,p.e,st,null)};
function startJob(G,p,l,step){const s=p.study[l.id]||0;p.job={id:l.id,step,t:0,ease:clamp(.2+s*.13,0,.75)};begin(G,p.e,POSE[step]||ST.lean,step=='sketch'?null:l)}
// The chair in the security room: the same cameras as the phone, for as long as you like. One guard at a time.
function sitDown(G,p){const e=p.e,d=G.W.desk;pocket(p);p.from={x:e.x,z:e.z};p.desk=true;p.phone=p.lastCam;p.phoneT=G.t;begin(G,e,ST.sit);e.x=d.x;e.z=d.z;e.a=d.a;e.speed=0;e.on=null}
const pocket=p=>{if(p.desk){p.desk=false;p.phone=null;p.e.x=p.from.x;p.e.z=p.from.z}else if(p.phone!==null){p.phone=null;p.rang=WAIT.phone}}; // the phone goes away, and stays there for a while
function dropWork(p){p.job=p.hold=null;pocket(p);rest(p.e);if(p.e.stall!==null)p.e.st=ST.stall;if(p.e.held&&!p.e.fly)p.e.st=p.e.held>1?ST.jailed:ST.carried}
// ---- the jail: a caught thief goes over the shoulder, to the cell and in; friends open it, and the lucky few break out ----
// Wiggling (C.squirm, the same rules as on your own): whoever wiggles hard enough on the way is free. It slows the guard down as well.
const squirming=(G,v)=>G.t-v.wigAt<C.WIG.last;
// First the thief is pinned to the floor, and both play a game at the same time: whoever is done first wins. Nobody can help either of them, or give up.
function pin(G,p,v){const W=G.W,e=v.e,g=p.e,a=dist(g,e)>.05?Math.atan2(g.z-e.z,g.x-e.x):g.a+Math.PI,o={x:g.x,z:g.z};if(e.on||Math.abs(levelOf(W,e)-levelOf(W,g))>.3){e.x=g.x;e.z=g.z}
  e.on=e.nav=e.face=null;e.vx=e.vz=e.air=e.vy=e.speed=0;C.push(W,e);e.held=1;v.pin=p.pin=true;p.load=v;v.carrier=p;p.loadT=0;v.wig=0;
  for(let k=0;k<8;k++){const b=a+(k%2?1:-1)*Math.ceil(k/2)*TAU/8,q={x:e.x+Math.cos(b)*CUFF.far,z:e.z+Math.sin(b)*CUFF.far};C.push(W,q);if(dist(q,e)>.4&&dist(q,e)<1&&Math.abs(levelOf(W,q)-levelOf(W,e))<.3&&clearTo(W,q,e)){o.x=q.x;o.z=q.z;break}}
  Object.assign(g,{x:o.x,z:o.z,vx:0,vz:0,speed:0,nav:null,air:0,vy:0});const seed=1+Math.floor(rnd(G)*1e6);soloJob(p,'cuff',seed,ST.cuffing);soloJob(v,'slip',seed+1,ST.pinned);g.a=Math.atan2(e.z-g.z,e.x-g.x);e.a=g.a+Math.PI/2;
  p.job.len=rr(G,2.2,4);v.job.len=rnd(G)<S.paws?CUFF.slip:99;if(v.bot&&v.job.len<9)p.job.len=Math.max(p.job.len,2.7)} // how long a computer takes
function cuffed(G,p){const v=p.load;v.pin=p.pin=false;p.job=v.job=null;rest(p.e);lift(G,p,v);tellAll(G,'cuffed',{pid:v.pid,by:p.pid});sound(G,p.e.x,p.e.z,4)}
function lift(G,p,v){const e=v.e;Object.assign(v,{wig:0,wigD:0,wigAt:-9,wigT:[],wigK:C.heavy(G.level,v.wigN),wigR:v.bot&&rnd(G)<S.wig?rr(G,4,7):0});p.load=v;p.loadT=0;v.carrier=p;e.held=1;e.st=ST.carried;e.stT=0;e.face=e.nav=e.on=null;e.vx=e.vz=e.air=e.vy=e.speed=0;e.x=p.e.x;e.z=p.e.z}
function unload(G,p){const v=p.load;p.load=null;v.carrier=null;v.lockT=v.wig=0;return v}
function wriggle(G,p,w){const v=unload(G,p),e=v.e,pinned=v.pin;v.locked=v.pin=p.pin=false;e.held=0;if(pinned)v.job=p.job=null;else{e.x=p.e.x;e.z=p.e.z}rest(e);v.b=v.bot?{}:null;p.stun=1.5;p.hold=null;p.e.st=ST.stun;p.e.stT=0;p.cool=p.coolMax=WAIT.whistle;tellAll(G,pinned?'slipped':'wriggle',{pid:v.pid,by:p.pid,...(w&&!pinned?{w:1}:{})});if(w){if(!pinned)v.wigN++;v.safe=G.t+C.WIG.safe;v.mark=1;if(p.b&&p.b.sus){p.b.sus[e.id]=3;p.b.hard[e.id]=G.t}}sound(G,e.x,e.z,5)}
// Whoever locks somebody up has a key again afterwards: there is one on the cell door. A stolen one stays with its thief.
// Friends need the key to open the cell. While somebody is inside there always is one, on a guard's belt or in a friend's pocket: see also leave() and the power box.
function throwIn(G,p){const v=unload(G,p),e=v.e,j=G.jail,i=G.players.filter(q=>q.e.held>1).length,a=(i%3-1)*.9,b=-(j.d/2-.55)+Math.floor(i/3)*.6;e.held=2;e.st=ST.thrown;e.stT=0;e.fly=[p.e.x,p.e.z,j.x+j.dx*b+j.dz*a,j.z+j.dz*b-j.dx*a];G.jailT=G.t+1;e.a=Math.atan2(j.dz,j.dx);v.next=G.t+2;v.spec=v.cellView=false;v.watch=null;if(!p.key){p.key=true;tell(G,p,'gotkey',{})}v.lockSeed=1+Math.floor(rnd(G)*1e6);p.st.threw++;v.arrests++;v.tries=JAIL.tries;tellAll(G,'jailed',{pid:v.pid,by:p.pid});if(v.arrests>1)imprison(G,v,p);sound(G,G.cup.x,G.cup.z,6,'bars')}
// The second arrest, or three failed tries: no way out alone. They wait for a friend to open the door, and watch the others meanwhile.
function imprison(G,v,p){v.prison=true;v.cellView=false;v.tries=0;v.photo=v.sketch=null;tellAll(G,'prison',{pid:v.pid,...(p?{by:p.pid}:{})})}
// Who can be watched from the cell: friends who are still about, also over a shoulder. p.spec: watching now, p.cellView: in prison, but would rather see the cell.
const friends=(G,p)=>G.players.filter(q=>q!=p&&q.role=='thief'&&!q.left&&!q.out&&!caged(q));
function specTick(G,p){if(!p.spec&&(!p.prison||p.cellView))return;const f=friends(G,p);if(!f.length){p.spec=false;p.watch=null}else{p.spec=true;if(!f.some(q=>q.pid===p.watch))watchNext(G,p,1)}}
// ---- the garbage chute, and hostages ----
function store(G,p,ids,more){const was=ropeDown(G);for(const id of ids){G.van.held.push({id,t:G.t,by:p.pid});G.van.n++;p.st.stashed+=G.loot[id].worth}
  tellAll(G,'stash',{pid:p.pid,sum:stashed(G),n:ids.length,...more},q=>q.role=='thief');if(!was&&ropeDown(G))tellAll(G,'van',{go:1},q=>q.role=='thief')}
// Everybody hears a hatch, wherever they are. A computer Sergeant may go and look, the nearest one sooner.
function clang(G,id){const c=G.W.chutes[id];if(G.t-(G.clangs[id]||-9)<1)return;G.clangs[id]=G.t;tellAll(G,'clang',{id,x:r1(c.x),z:r1(c.z)});
  guards(G).filter(g=>g.b).sort((a,b)=>dist(a.e,c)-dist(b.e,c)).forEach((g,i)=>{if(rnd(G)<S.clang*(i?.3:1))g.b.heard={x:c.x,z:c.z,t:G.t,rope:true}})}
// The visitor goes free: let go, or away with a squeal that guards hear.
function unhand(G,p,ran){const v=p.host,n=v.n,e=p.e;if(e.stall!==null&&v.stall===e.stall){p.hold=null;openUp(G,e)}p.host=v.host=null;e.cap=false;p.grabT=G.t+(ran?HOST.wait:1);Object.assign(n,{do:'rest',t:1.2,next:null,hush:0,keep:null});v.nav=null;
  if(!ran){begin(G,v,ST.stare,e);return}rest(v);const far=G.floor.filter(c=>dist(c,v)>6&&dist(c,v)<16);n.pace=1.3;n.pause=0;n.do='walk';n.next={do:'rest',t:2};const c=pickOne(G,far.length?far:G.floor);goTo(G,v,c.x,c.z,false);sound(G,v.x,v.z,9);tell(G,p,'gotaway',{e:v.id})}
// The hostage walks just in front, or closer where there is no room.
function lead(G,e,dt){const W=G.W,o=e.host.e,x=e.x,z=e.z;if(e.stall!==null)return;let c=o;
  for(const d of [.72,.5,.3]){const q={x:o.x+Math.cos(o.a)*d,z:o.z+Math.sin(o.a)*d};if(!C.solid(W,Math.floor(q.x),Math.floor(q.z))&&same(W,q,o)&&clearTo(W,o,q)&&!(W.jail&&inStall(W.jail,q,.1))&&!W.stalls.some(s=>s.shut&&inStall(s,q,.1))){c=q;break}}
  const k=1-Math.exp(-dt*14);e.x+=(c.x-e.x)*k;e.z+=(c.z-e.z)*k;C.push(W,e);e.a=o.a;e.speed=dt>0?Math.min(WALK,Math.hypot(e.x-x,e.z-z)/dt):0}
// Clothes changed: the thief steps out as the visitor, under a new number, and the visitor stays behind the shut door.
function dressUp(G,p,i){const c=G.stalls[i],e=p.e,v=p.host;if(!v||e.stall!==i||v.stall!==i||c.e!==e)return;p.host=v.host=null;e.cap=false;p.swaps=0;p.st.swapped=1;p.mark=p.heat=0;p.eyes=false;
  c.e=v;c.t=G.t;v.wrap=true;v.n.do='wrapped';v.n.t=HOST.wrap;v.n.next=v.n.keep=null;begin(G,v,ST.wrapped);tuck(c,v);
  e.stall=null;rest(e);e.x=c.out.x;e.z=c.out.z;e.a=Math.atan2(c.dz,c.dx);C.push(G.W,e);G.used.delete(e.id);e.id=newId(G);e.who=v.who;e.hue=v.hue;e.nav=null;tell(G,p,'swapped',{who:e.who,hue:e.hue})}
function unwrap(G,e){const c=G.stalls[e.stall];openUp(G,e);e.x=c.out.x;e.z=c.out.z;C.push(G.W,e);begin(G,e,ST.wrapped);e.a=Math.atan2(c.dz,c.dx);e.n.t=3.5} // out in the open, still in paper, for a moment
function watchNext(G,p,d){const f=friends(G,p);if(!f.length){p.watch=null;return false}const i=f.findIndex(q=>q.pid===p.watch);p.watch=f[i<0?0:(i+d+f.length)%f.length].pid;return true}
// A mistake at work: friends hear where, guards get a circle on the map with the thief somewhere inside. Staying at it only refreshes the same
// circle, so nobody can work out the middle from several.
const slip=(G,p)=>tell(G,p,'alerted',{n:++p.slips}); // and the thief hears about it, only that one
function noise(G,p,r){const e=p.e,k=p.alert;e.cry=1;if(p.role!='thief'||(p.job&&p.job.step=='jail')){sound(G,e.x,e.z,r);return}
  tellAll(G,'squeak',{x:r1(e.x),z:r1(e.z),r:r1(r*EARS[G.time])},q=>q.role=='thief'&&dist(ear(G,q),e)<r*EARS[G.time]);
  if(k&&G.t-k.t<60&&(G.t-k.t<4||dist(k.from,e)<3.5)&&dist(k,e)<k.r){if(G.t-k.told>4){k.told=G.t;slip(G,p);tellAll(G,'alert',{x:k.x,z:k.z,r:k.r},q=>q.role=='sergeant')}k.t=G.t}
  else{const R=r1(rr(G,5,7)),a=rr(G,0,TAU),d=Math.sqrt(rnd(G))*.6*R;p.alert={x:r1(e.x+Math.cos(a)*d),z:r1(e.z+Math.sin(a)*d),r:R,t:G.t,told:G.t,from:{x:e.x,z:e.z}};slip(G,p);tellAll(G,'alert',{x:p.alert.x,z:p.alert.z,r:R},q=>q.role=='sergeant')}
  const c=p.alert;for(const g of guards(G))if(g.b&&!(c.heard&&c.heard[g.pid]>G.t-12)&&rnd(G)<S.alert){(c.heard=c.heard||{})[g.pid]=G.t;const f=G.floor.filter(q=>dist(q,c)<c.r);if(f.length)g.b.heard={...pickOne(G,f),t:G.t}}}
function action(G,pid,a){
  const p=who(G,pid);if(!p||!a||typeof a!='object'||typeof a.type!='string'||G.status!='play'||p.out)return false;
  const e=p.e,W=G.W,t=a.type;
  if(t=='shout'){if(!e.held||G.t-p.shoutT<2.5)return false;p.shoutT=G.t;const k=Math.floor(rnd(G)*100);tellAll(G,'shout',{e:e.id,k},q=>dist(ear(G,q),e)<14);return true} // all a prisoner can do
  if(t=='wiggle'){if(e.held!=1||!p.carrier||p.pin||!C.squirm(p,G.t,a.d))return false;if(p.wig>=1)wriggle(G,p.carrier,true);return true}
  if(t=='watch'){if(!caged(p)||!(p.prison||p.spec)||!watchNext(G,p,a.dir<0?-1:1))return false;p.spec=true;p.cellView=false;return true}
  if(t=='spec'){if(e.held<2||!caged(p)||p.job||typeof a.on!='boolean'||(a.on&&!friends(G,p).length))return false;p.cellView=!a.on;p.spec=a.on;if(a.on)specTick(G,p);return true}
  if(p.stun>0)return false;
  if(t=='emote'||t=='dance'){const k=t=='dance'?t:a.k;if(!EMOTES.includes(k)||p.job||p.hold||p.load||p.host||e.air>0||e.vy||e.stall!==null||e.fly||(p.locked&&e.held<2))return false;pocket(p);p.emo=true;begin(G,e,ST[k]);return true}
  if(t=='grab'){if(p.host){unhand(G,p);return true}const v=prey(G,p);if(!v)return false;pocket(p);p.hold={type:'grab',t:0,id:v.id};begin(G,e,LOOKS.grab,v);v.n.keep=v.n.keep||{do:v.n.do};v.n.hush=HOST.grab+.4;begin(G,v,ST.stare,e);return true} // it freezes with fright
  if(t=='jump'){if(p.desk){dropWork(p);return true}if(p.locked||p.job||p.hold||e.stall!==null||e.st==ST.pose||!leap(e))return false;if(e.st)dropWork(p);p.hopT=G.t;return true}
  if(p.pin&&t!='job')return false;
  if(t=='cancel'||t=='stop'){if(!p.job&&!p.hold&&(!e.st||e.held))return false;if(p.job&&p.job.step=='jail')return breakOut(G,p,-1,true); // giving up counts as a try
    if(!p.job&&e.stall!==null)openUp(G,e);dropWork(p);return true}
  if(t=='noise'){if(!p.job||!num(a.r)||a.r<=0||G.t<(p.quiet||0))return false;p.quiet=G.t+.4;noise(G,p,clamp(a.r,1,6)*1.3);return true}
  if(t=='job')return finish(G,p,a);
  if(t=='act'){if(p.hold||p.job||e.air>0)return false;
    if(G.jail&&p.locked&&!near(G,p))return false; // over a shoulder, or resting between two tries
    if(p.load&&!near(G,p)){p.hold={type:'drop',t:0};begin(G,e,LOOKS.drop);return true} // put them down again: takes a moment, so it does not happen by mistake
    const n=near(G,p);if(!n){if(e.st){dropWork(p);return true}
      if(p.role=='thief'&&!(G.t-p.tried<1)&&G.stalls.some(c=>c.e&&atDoor(W,c,e))){p.tried=G.t;tell(G,p,'occupied',{});return true}return false}
    if(n.type=='steal'){const l=G.loot[n.id];startJob(G,p,l,l.k=='f'?'grab':'take');return true}
    if(n.type=='paint'){startJob(G,p,G.loot[n.id],'copy');return true}
    if(n.type=='photo'||n.type=='cut'||n.type=='sketch'){startJob(G,p,G.loot[n.id],n.type);return true}
    if(n.type=='jail'){e.st=ST.jailed;soloJob(p,'jail',p.lockSeed);return true}
    if(n.type=='swap'){const v=p.host;pocket(p);shutIn(G,e,n.id);v.stall=n.id;tuck(G.stalls[n.id],v);p.hold={type:'swap',t:0,id:n.id};return true}
    if(n.type=='nokey'){if(G.t-p.needT<1)return false;p.needT=G.t;tell(G,p,'needkey',{});return true}
    if(n.type=='power'){pocket(p);if(p.role=='sergeant')soloJob(p,'fuses',1+Math.floor(rnd(G)*1e6),ST.fuse);else if(p.key&&!G.players.some(caged)){p.key=false;cutPower(G,p)}else soloJob(p,'wires',1+Math.floor(rnd(G)*1e6),ST.fuse);e.a=G.power.a;return true}
    if(n.type=='stall'){if(e.stall!==null)openUp(G,e);else{pocket(p);if(G.t-p.satT>QUEUE)p.sat=0;shutIn(G,e,n.id)}return true}
    if(n.type=='desk'){if(p.desk)dropWork(p);else sitDown(G,p);return true}
    if(n.type=='pose'||n.type=='eat')return action(G,pid,{type:n.type});
    if(n.type=='van'&&n.id==1)n.type='drive';
    pocket(p);p.hold={type:n.type,t:0,id:n.id};begin(G,e,LOOKS[n.type],n.type=='van'||n.type=='drive'?{x:G.van.x,z:G.van.z}:n.type=='chute'||n.type=='slide'?{x:W.chutes[n.id].x-W.chutes[n.id].dx,z:W.chutes[n.id].z-W.chutes[n.id].dz}:n.type=='knock'?G.stalls[n.id]:n.type=='inspect'?G.loot[n.id]:n.type=='search'?G.baskets[n.id]:n.type=='free'?G.cup:null);
    if(n.type=='escape')sound(G,e.x,e.z,8,'rope');if(n.type=='drive')sound(G,e.x,e.z,13,'engine');if(n.type=='slide')clang(G,n.id);if(n.type=='knock')sound(G,e.x,e.z,6,'knock');return true}
  if(p.locked||p.job||p.hold||(e.stall!==null&&!(t=='phone'&&p.role=='sergeant')))return false; // behind a shut door a Sergeant can still look at the cameras
  if(p.load||p.host)return false; // hands full
  if(t=='whistle')return whistle(G,p,a.id);
  if(e.air>0)return false; // land first
  if(t=='phone'){if(p.role!='sergeant'||!G.cctv.length)return false;if(a.cam===null||a.cam===undefined){if(p.phone===null)return false;dropWork(p);return true}
    if(!Number.isInteger(a.cam)||!G.cctv[a.cam]||(p.phone===null&&p.rang>0))return false;if(p.phone===null)p.lookT=G.t;if(!p.desk&&e.st!=ST.phone)begin(G,e,ST.phone);p.phone=p.lastCam=a.cam;p.phoneT=G.t;return true}
  pocket(p);
  if(t=='eat'){if(!canEat(G,e))return false;begin(G,e,ST.eat);e.food=G.t+rr(G,50,90);return true}
  if(t=='gaze'){let l=null,bd=3.4;for(const q of G.loot){const d=dist(q.face,e);if(d<bd&&clearTo(W,e,q.face)&&same(W,e,{x:q.x+q.nx,z:q.z+q.nz})){bd=d;l=q}}if(!l)return false;begin(G,e,ST.gaze,l);e.look=l.id;return true}
  if(t=='sit'){begin(G,e,ST.sit);return true}
  if(t=='pose'){const o=W.plinths.find(o=>dist(o,e)<1.15&&same(W,o,e)&&!G.ents.some(q=>q!=e&&q.on==o));begin(G,e,ST.pose);if(o){e.on=o;e.x=o.x;e.z=o.z}return true}
  if(t=='chat'){let q=null,bd=2.2;for(const o of G.ents)if(o!=e&&!hidden(o)&&!o.sgt&&(o.n?o.speed<.3:o.st!=ST.lean)){const d=dist(o,e);if(d<bd){bd=d;q=o}}if(!q)return false;begin(G,e,ST.chat,q);if(q.n&&q.n.do!='chat'){q.n.do='chat';q.n.t=rr(G,4,8);begin(G,q,ST.chat,e)}return true}
  if(t=='photo'){if(p.cool>0||p.role=='sergeant')return false;p.cool=3;const a0=p.bot?e.a:p.inp.a;begin(G,e,ST.photo);e.a=a0;return true}
  return false}
function cutPower(G,p){Object.assign(G.power,{on:false,t:POWER.off,cool:0});p.st.cuts++;tellAll(G,'power',{on:0,how:'cut'})}
function lightsOn(G,how){Object.assign(G.power,{on:true,t:0,cool:POWER.rest});tellAll(G,'power',{on:1,how})}
function breakOut(G,p,score,quit){const j=p.job;if(!quit&&j.t<(score<0?.3:JAIL.least))return false; // nobody is that quick
  dropWork(p);p.next=G.t+JAIL.rest;if(score<0){sound(G,G.cup.x,G.cup.z,5);if(--p.tries<1)imprison(G,p);return true}p.st.broke++;letOut(G,p,'broke');return true}
const DRAW=/^[A-Za-z0-9_-]{1,3000}$/;
function drawNo(G){let n;do n=1+Math.floor(rnd(G)*9999);while(G.nos.has(n));G.nos.add(n);return n} // a random number, so that it does not tell how many there are
function finish(G,p,a){
  const j=p.job;if(!j||!num(a.score)||(a.step!==undefined&&a.step!==j.step))return false;if(j.step=='jail')return breakOut(G,p,a.score);
  if(p.pin){if(a.score<0){if(j.step!='slip'||j.t<CUFF.most-1)return false;cuffed(G,p.carrier);return true} // the thief's time ran out
    if(j.t<CUFF[j.step])return false;if(j.step=='cuff')cuffed(G,p);else wriggle(G,p.carrier,true);return true}
  if(j.step=='wires'||j.step=='fuses'){if(j.t<(a.score<0?.3:POWER.least))return false;if(a.score<0&&p.role=='thief')noise(G,p,6);dropWork(p);if(a.score>=0&&G.power.on==(j.step=='wires')&&!(j.step=='wires'&&G.power.cool>0))j.step=='wires'?cutPower(G,p):lightsOn(G,'fixed');return true}
  const l=G.loot[j.id],draw=a.score>=0&&j.step=='sketch'&&a.draw!==undefined&&a.draw!==null?a.draw:null;
  if(draw!==null&&!(typeof draw=='string'&&DRAW.test(draw)))return false; // never hang something else instead
  if(a.score<0){if(j.t<.3)return false;noise(G,p,{photo:2.5,sketch:4}[j.step]||7);dropWork(p);return true}
  if(j.t<{grab:2,copy:3,take:2.5,photo:1.5,sketch:2,cut:2.5,mould:2}[j.step])return false; // nobody is that quick
  const score=Math.min(1,a.score),how={score:Math.round(score*10)/10,picks:typeof a.picks=='string'&&/^[cxyz-]{1,5}$/.test(a.picks)?a.picks:'',tilt:num(a.tilt)?Math.round(clamp(a.tilt,-.6,.6)*100):0};
  // the masterpieces: a photo, then a sketch behind a shut stall door, then the swap
  if(j.step=='photo'){dropWork(p);if(l.state!='real')return false;p.photo=l.id;tell(G,p,'photo',{id:l.id});return true}
  if(j.step=='sketch'){dropWork(p);if(l.state!='real'){p.photo=null;return false}p.sketch={id:l.id,...how,n:draw?drawNo(G):0,draw:draw||''};p.photo=null;p.st.art=Math.max(p.st.art,score);tell(G,p,'sketch',{id:l.id,s:how.score});return true}
  if(score<.4)noise(G,p,5);
  if(j.step=='mould'){if(l.state!='empty'||l.back||l.left){dropWork(p);return false}}
  else if(j.step=='copy'){if(l.state!='empty'||l.back||l.tape){dropWork(p);return false}}else if(!open(G,l)||full(G,p)||(j.step=='cut'&&!(p.sketch&&p.sketch.id==l.id))){dropWork(p);return false}
  if(j.step!='copy'&&j.step!='mould'){p.bag.push(l.id);p.wet=G.dry;p.st.stole++;l.by=p.pid;l.at=G.t;l.trail=[];l.found=0;tellAll(G,'got',{id:l.id,pid:p.pid},q=>q.role=='thief');l.wore={who:p.e.who,hue:p.e.hue}}
  if(j.step=='grab'){l.state='empty';l.fake=null;startJob(G,p,l,'copy');return true}
  if(j.step=='take'&&isRelic(l)){l.state='empty';l.fake=null;l.left=false;startJob(G,p,l,'mould');return true} // the plinth is bare until the clay has the right shape
  l.state='fake';l.at=G.t;l.hot=G.t;l.painter=p.pid;l.fake=j.step=='cut'?{score:p.sketch.score,picks:p.sketch.picks,tilt:how.tilt||p.sketch.tilt,n:p.sketch.n}:how;if(l.fake.n)G.hung.set(l.fake.n,p.sketch.draw);
  if(l.master)for(const q of G.players){if(q!=p&&q.job&&q.job.step=='sketch'&&q.job.id===l.id){dropWork(q);tell(G,q,'late',{id:l.id})}if(q.photo===l.id)q.photo=null;if(q.sketch&&q.sketch.id===l.id)q.sketch=null} // nobody else needs their drawing of it now

  p.st.art=Math.max(p.st.art,score);dropWork(p);tell(G,p,'hung',{id:l.id,s:l.fake.score});return true}
function whistle(G,p,id){
  if(p.role!='sergeant'||p.whistles<1||p.cool>0||p.desk||p.job)return false;const e=p.e;
  const ok=q=>q&&!hidden(q)&&!q.sgt&&dist(q,e)<REACH&&clearTo(G.W,e,q);let q=null;
  if(id!==undefined&&id!==null){q=G.ents.find(o=>o.id===id);if(q&&q.host)q=q.host.e;if(!ok(q))return false} // whoever points at a hostage means the one behind
  else{let bs=9;for(const o of G.ents)if(ok(o)){const s=dist(o,e)+1.6*Math.abs(adiff(p.bot?e.a:p.inp.a,Math.atan2(o.z-e.z,o.x-e.x)));if(s<bs){bs=s;q=o}}if(!q)return false}
  if(q.pl!==null&&who(G,q.pl).safe>G.t)return false; // just wiggled free: a fair head start, and it costs no whistle
  p.cool=p.coolMax=WAIT.whistle;dropWork(p);begin(G,e,ST.whistle,q);const v=q.pl===null?null:who(G,q.pl),good=!!v&&v.role=='thief';
  tellAll(G,'whistle',{x:r1(q.x),z:r1(q.z),e:q.id,ok:good?1:0,by:p.pid});
  if(good){p.st.right++;v.st.caught++;for(const id of v.bag)putBack(G,v,id);v.bag=[];v.photo=v.sketch=null; // a caught thief gives up whatever is not safe yet
    for(const b of stores(G))b.held=b.held.filter(h=>{if(h.by!==v.pid)return true;if(G.van)G.van.n--;v.st.stashed-=G.loot[h.id].worth;putBack(G,v,h.id);return false});dropWork(v);if(v.host)unhand(G,v,true);if(v.key){v.key=false;const g=p.key?guards(G).find(g=>!g.key):p;if(g){g.key=true;tell(G,g,'gotkey',{})}}cap(G);v.locked=true;v.lockT=0;v.known=true;v.mark=0;if(G.jail)pin(G,p,v);else{v.e.gone=true;v.e.nav=null;v.e.x=G.cup.x;v.e.z=G.cup.z;v.e.vx=v.e.vz=v.e.air=v.e.vy=0}tellAll(G,'busted',{pid:v.pid,by:p.pid})}
  else{p.whistles--;p.st.wrong++;p.stun=2;p.cool=p.coolMax=WAIT.wrong;p.wrongT=G.t;e.st=ST.stun;e.stT=0;
    for(const o of G.ents)if(!o.sgt&&!hidden(o)&&dist(o,e)<7&&clearTo(G.W,o,e)){if(o.n){if(rnd(G)<.8){o.n.keep=o.n.keep||{do:o.n.do,t:o.n.t};o.n.hush=rr(G,1.6,2.8);begin(G,o,ST.laugh,e)}}else if(o.st!=ST.lean&&o.speed<.3&&!who(G,o.pl).job&&!who(G,o.pl).hold){who(G,o.pl).emo=false;begin(G,o,ST.laugh,e)}}}
  return true}
// The piece itself goes to the security room. On the wall stays what is there, and no guard is told, until one of them inspects it.
function putBack(G,v,id){const l=G.loot[id];v.st.lost++;l.trail=[];if(G.van){l.back=true;if(l.found)restore(G,l)}else{Object.assign(l,{state:'real',fake:null,found:0,by:null,hot:0});for(const p of G.players)delete p.checks[l.id]}tellAll(G,'back',{id:l.id},q=>q.role=='thief')}
function restore(G,l){Object.assign(l,{state:'real',fake:null,left:false,back:false,by:null,painter:null,trail:[],hot:0});for(const p of G.players)delete p.checks[l.id]}
function tape(G,l){if(l.tape)return;l.tape=true;for(const q of G.loot)if(q!=l&&!q.tape&&dist(q.face,l.face)<TAPE.r&&same(G.W,q.near[0]||q,l.near[0]||l)){q.shutT=G.t+TAPE.t;for(const p of G.players)if(p.job&&p.job.id===q.id&&q.state=='real'&&p.job.step!='photo'&&p.job.step!='sketch')dropWork(p)}
  for(const p of G.players){if(p.job&&p.job.id===l.id)dropWork(p);if(p.photo===l.id)p.photo=null;if(p.sketch&&p.sketch.id===l.id)p.sketch=null}tellAll(G,'taped',{id:l.id});cap(G)}
function endHold(G,p){
  const h=p.hold,e=p.e;p.hold=null;rest(e);
  if(h.type=='stash'){const b=G.baskets.find(b=>dist(b,e)<1.6);if(b&&p.bag.length){const was=ropeDown(G);for(const id of p.bag){b.held.push({id,t:G.t,by:p.pid});p.st.stashed+=G.loot[id].worth}p.bag=[];tellAll(G,'stash',{pid:p.pid,sum:stashed(G)},q=>q.role=='thief');if(!was&&ropeDown(G))tellAll(G,'rope',{down:1},q=>q.role=='thief')}}
  if(h.type=='van'&&p.bag.length){const ids=p.bag;p.bag=[];sound(G,e.x,e.z,4,'thud');store(G,p,ids)}
  if(h.type=='chute'&&p.bag.length){const id=p.bag.shift();store(G,p,[id],{chute:h.id});clang(G,h.id)} // one at a time, and it is loud
  if(h.type=='grab'){const v=G.ents.find(o=>o.id===h.id);if(v&&v.n&&!hidden(v)&&!v.on&&dist(v,e)<HOST.reach+.6){p.host=v;p.hostT=0;v.host=p;e.cap=true;v.nav=null;Object.assign(v.n,{do:'rest',t:1,next:null,hush:0,keep:null});begin(G,v,ST.hostage);tell(G,p,'grabbed',{e:v.id})}}
  if(h.type=='swap')dressUp(G,p,h.id);
  if((h.type=='drive'||h.type=='slide')&&ropeDown(G)){p.out=true;e.gone=true;finishRound(G,'thieves','escape')}
  if(h.type=='knock'){const c=G.stalls[h.id],q=c&&c.e;if(!q){tell(G,p,'knocked',{art:0});return}
    if(q.wrap){unwrap(G,q);p.clues.push({k:'who',v:q.who,t:G.t,sure:1},{k:'hue',v:q.hue,t:G.t,sure:1});p.clues=p.clues.slice(-4);tell(G,p,'tied',{e:q.id,who:q.who,hue:q.hue});return} // "Somebody took my clothes!": both the fur and the scarf that thief has now
    const v=q.pl===null?null:who(G,q.pl),art=!!(v&&v.job&&v.job.step=='sketch'),two=!!(v&&v.host);openUp(G,q);
    if(v&&v.role=='sergeant'){dropWork(v);tell(G,p,'knocked',{e:q.id,art:0,who:'sergeant'});tell(G,v,'walkedin',{art:0,who:'sergeant'});return} // a colleague. Awkward, but no harm done
    q.x=c.out.x;q.z=c.out.z;C.push(G.W,q);tell(G,p,'knocked',{e:q.id,art:art?1:0,...(two?{host:1}:{})});
    if(v){dropWork(v);tell(G,v,'walkedin',{art:art?1:0,...(two?{host:1}:{})});if(art||two){v.mark=1;if(p.cool<1.2)p.cool=p.coolMax=1.2}}
    else{q.n.do='rest';q.n.t=1.6;begin(G,q,ST.stare,e)}
    if(p.b&&p.b.sus){p.b.at[q.id]={x:q.x,z:q.z,t:G.t};if(art||two)suspects(p.b,q.id,2,1,G.t);else p.b.sus[q.id]=(p.b.sus[q.id]||0)*.6}}
  if(h.type=='escape'){if(ropeDown(G)){p.out=true;e.gone=true;finishRound(G,'thieves','escape')}}
  if(h.type=='snatch'){const g=belt(G,e,1.9);if(g&&g.e.id===h.id&&!p.key){g.key=false;p.key=true;p.st.keys++;tell(G,p,'snatched',{})}}
  if(h.type=='key'&&!p.key){p.key=true;tell(G,p,'gotkey',{})}
  if(h.type=='throw'&&p.load)throwIn(G,p);if(h.type=='drop'&&p.load)wriggle(G,p);
  if(h.type=='pick'){p.pins--;letOut(G,p)}
  // The key opens the door of the cell: everybody walks out, and it is used up. The broom cupboards of the old maps need none, and one comes out.
  if(h.type=='free'&&waiting(G)&&(!G.jail||p.key)){const l=G.players.filter(caged).sort((a,b)=>b.lockT-a.lockT);p.key=false;for(const q of G.jail?l:l.slice(0,1)){p.st.freed++;letOut(G,q,'friend')}}
  if(h.type=='search'){const b=G.baskets[h.id],n=b.held.length;for(const x of b.held){const l=G.loot[x.id],t=who(G,x.by);t.st.stashed-=l.worth;Object.assign(l,{state:'real',fake:null,found:0,by:null,trail:[],hot:0});for(const q of G.players)delete q.checks[l.id]}b.held=[];tell(G,p,'searched',{n});if(n)tellAll(G,'raid',{n,sum:stashed(G)},q=>q.role=='thief');if(p.b)p.b.basketT=G.t}
  if(h.type=='inspect'){const l=G.loot[h.id];
    if(l.state=='real'){p.checks[l.id]={t:G.t,bad:0};tell(G,p,'clean',{id:l.id});return}
    const age=G.t-l.at,first=!l.found,sg=q=>q.role=='sergeant';l.found=l.found||G.t;for(const q of G.players)if(sg(q))q.checks[l.id]={t:G.t,bad:1};
    if(!first){tell(G,p,'old',{id:l.id});return}p.st.found++;if(p.whistles==0)p.whistles=1; // good police work earns a whistle back
    const ev={id:l.id,age:age<20?0:age<60?1:2,by:p.pid,...(l.back?{back:1}:{})},t=who(G,l.painter&&l.state=='fake'?l.painter:l.by);
    if(age<60&&t){const k=rnd(G)<.5?'who':'hue';ev.clue=k;ev.v=l.wore?l.wore[k]:t.e[k];G.players.filter(sg).forEach(q=>{q.clues.push({k,v:ev.v,t:G.t});q.clues=q.clues.slice(-3)})}
    if(age<45)G.players.filter(sg).forEach(q=>{q.trails.push({id:l.id,t:G.t});if(q.b)q.b.trail={l,t:G.t}});
    tellAll(G,'found',ev,sg);if(l.back)restore(G,l);if(G.van)tape(G,l)}}
// A freed thief walks in again through the front door in new clothes, along with any visitors who had stepped out.
function letOut(G,p,how){dropWork(p);p.e.held=0;p.e.fly=null;G.jailT=G.t+1.5;const e=p.e,v=G.ents.filter(o=>o.n&&!hidden(o));const m=pickOne(G,v);G.used.delete(e.id);e.id=newId(G);e.who=m.who;e.hue=Math.floor(rnd(G)*HUES);p.locked=p.prison=p.spec=p.cellView=false;p.watch=null;p.lockT=0;e.gone=false;rest(e);place(G,e,G.W.start,.5);e.nav=null;p.b=p.bot?{}:null;
  for(const o of G.ents)if(o.n&&o.gone)o.n.t=Math.min(o.n.t,rnd(G)*.8);tellAll(G,'freed',{how:how||'pin'});}
function finishRound(G,win,why){if(G.status!='play')return;G.status='over';G.win=win;G.why=why;for(const p of G.players)p.job=p.hold=null}

// ---------- walking somewhere like a person ----------
// Finding the way is the dearest thing here, so only a few bunnies may do it in one step; the others think for a moment.
function goTo(G,e,x,z,run){if(C.solid(G.W,Math.floor(x),Math.floor(z))){let b=null,m=9;for(const c of G.floor){const d=Math.hypot(c.x-x,c.z-z);if(d<m){m=d;b=c}}if(b){x=b.x;z=b.z}} // somebody is hopping over a fence: go beside it
  e.nav={path:null,x,z,run:!!run,err:0,rt:0,sx:e.x,sz:e.z,st:0,bad:0}}
function follow(G,e,dt,pace){ // returns the stick position; clears e.nav on arrival
  const v=e.nav,o={mx:0,mz:0};if(!v)return o;
  if(!v.path){if(G.rq<=0)return o;G.rq--;v.path=C.route(G.W,e,v)}
  while(v.path.length&&dist(v.path[0],e)<(v.path.length>1?.34:.2))v.path.shift();
  let g=v.path[0];if(!g){if(Math.hypot(v.x-e.x,v.z-e.z)>.18&&Math.hypot(v.x-e.x,v.z-e.z)<1&&!v.last){v.path=[{x:v.x,z:v.z}];v.last=1;g=v.path[0]}else{e.nav=null;return o}}
  if((v.rt-=dt)<=0){v.rt=rr(G,.25,.7);v.err=rr(G,-.13,.13);v.side=0;for(const q of G.ents)if(q!=e&&!hidden(q)&&dist(q,e)<.95){const b=adiff(Math.atan2(g.z-e.z,g.x-e.x),Math.atan2(q.z-e.z,q.x-e.x));if(Math.abs(b)<.9)v.side=b>0?-.5:.5}}
  if((v.st+=dt)>1.3){if(Math.hypot(e.x-v.sx,e.z-v.sz)<.25){if(++v.bad>3){e.nav=null;return o}v.path=null;v.side=0;v.rt=.6;v.err=0;v.sx=e.x;v.sz=e.z;v.st=0;return o}v.sx=e.x;v.sz=e.z;v.st=0}
  const d=dist(g,e),a=Math.atan2(g.z-e.z,g.x-e.x)+(d>.8?v.err+(v.side||0):0),m=(v.run?1:STROLL*(pace||1))*(v.path.length<2?clamp(d/.35,.35,1):1);o.mx=Math.cos(a)*m;o.mz=Math.sin(a)*m;return o}

// ---------- visitors ----------
const taken=(G,c,e)=>G.ents.some(o=>o!=e&&!o.gone&&(dist(o,c)<.7||(o.nav&&Math.hypot(o.nav.x-c.x,o.nav.z-c.z)<.6)));
function spot(G,list,e){for(let i=0;i<8;i++){const c=pickOne(G,list);if(c&&!taken(G,c,e))return{x:c.x+rr(G,-.2,.2),z:c.z+rr(G,-.2,.2)}}return null}
function plan(G,e){const n=e.n,W=G.W,x=rnd(G);let c=null;n.next=null;if(n.pace>1)n.pace=1;rest(e);
  if(x<.5){const l=pickOne(G,G.loot.slice().sort((a,b)=>dist(a,e)-dist(b,e)).slice(0,6)),close=rnd(G)<.45;c=spot(G,close?l.near:l.far.length?l.far:l.near,e);if(c)n.next={do:'gaze',t:rr(G,4,12),l,lean:close&&rnd(G)<.7?rr(G,.5,3):0}}
  else if(x<.6){const q=G.ents.filter(o=>o!=e&&!hidden(o)&&!o.sgt&&o.speed<.3&&o.n&&(o.n.do=='gaze'||o.n.do=='rest'||o.n.do=='sit')&&dist(o,e)<14);const o=q.length&&pickOne(G,q);if(o){const a=rr(G,0,TAU);c={x:o.x+Math.cos(a)*.95,z:o.z+Math.sin(a)*.95};if(C.solid(W,Math.floor(c.x),Math.floor(c.z))||!same(W,c,o))c=null;else n.next={do:'chat',t:rr(G,5,12),q:o}}}
  else if(x<.69){c=spot(G,G.sits,e);n.next={do:'sit',t:rr(G,7,16)}}
  else if(x<.75&&W.plinths.length){const o=pickOne(G,W.plinths),s=G.floor.filter(f=>dist(f,o)<1.1&&same(W,f,o));c=s.length&&!G.ents.some(q=>q.on==o)?pickOne(G,s):null;n.next={do:'pose',t:rr(G,3,7),o}}
  else if(x<.79){c={x:W.start.x+rr(G,-.4,.4),z:W.start.z+rr(G,-.4,.4)};n.next={do:'away',t:rr(G,4,12)}}
  else if(x<.83&&G.baskets.length){const b=pickOne(G,G.baskets);c={x:b.x,z:b.z};n.next={do:'poke',t:rr(G,.8,1.6)}}
  else if(x<.87&&G.eat.length){c=spot(G,G.eat,e);n.next={do:'eat',t:rr(G,8,20)}}
  else if(x<.94&&G.stalls.length){const i=freeStall(G,e);if(i>=0){c=G.stalls[i];n.next={do:'stall',t:rnd(G)<S.sit?rr(G,15,S.draw[1]):rr(G,6,15),i}}}
  else if(x<.955){c=spot(G,G.floor.filter(f=>dist(f,e)<9),e);const k=rnd(G)<.4?'dance':pickOne(G,EMOTES.slice(1));n.next={do:'emote',k,t:k=='dance'?rr(G,4,9):rr(G,3,5)}}
  else if(x<.975){n.next={do:'photo',t:rr(G,1.2,3)};c=spot(G,pickOne(G,G.loot).far,e)}
  if(!c){c=stroll(G,e);n.next={do:'rest',t:rr(G,.6,4)}}
  n.do='walk';n.pause=0;goTo(G,e,c.x,c.z,false)}
function freeStall(G,e){let b=-1,bd=1e9;G.stalls.forEach((c,i)=>{const d=dist(c,e)+rnd(G)*6;if(!c.e&&!G.ents.some(o=>o!=e&&o.nav&&!o.gone&&Math.hypot(o.nav.x-c.x,o.nav.z-c.z)<.6)&&d<bd){b=i;bd=d}});return b}
const stroll=(G,e)=>{const a=pickOne(G,G.floor),b=pickOne(G,G.floor);return dist(a,e)<dist(b,e)?a:b}; // seldom right across the building
function visitor(G,e,dt){
  const n=e.n;e.cry=0;if(e.host)return lead(G,e,dt);if(e.wrap){if((n.t-=dt)<=0){if(e.stall!==null)unwrap(G,e);else{e.wrap=false;plan(G,e)}}return}n.t-=dt;let i={mx:0,mz:0};
  if(n.do=='away'){if(n.t<=0){G.used.delete(e.id);e.id=newId(G);e.who=Math.floor(rnd(G)*WHO.length);e.food=0;e.hue=Math.floor(rnd(G)*HUES);e.tote=rnd(G)<.3;e.gone=false;place(G,e,G.W.start,.5);plan(G,e)}return}
  if(n.hush>0){n.hush-=dt;if(n.hush<=0){e.st=0;e.face=null;if(n.do=='walk'){n.keep=null}else{const k=n.keep;n.keep=null;if(k){n.do='rest';n.t=rr(G,.3,1.5)}}}move(G.W,e,i,dt);return}
  if(n.do=='walk'){
    if(n.pause>0)n.pause-=dt;else if(rnd(G)<dt*.05)n.pause=rr(G,.3,1.4);else i=follow(G,e,dt,n.pace);
    if(!e.nav){const k=n.next||{do:'rest',t:1};n.do=k.do;n.t=k.t;
      if(k.do=='gaze'){begin(G,e,ST.gaze,k.l);n.leanAt=k.lean?k.t-k.lean:-1;n.leanFor=rr(G,3,9);if(k.lean)n.t=Math.max(n.t,k.lean+n.leanFor)}
      if(k.do=='chat'){const o=k.q;if(hidden(o)||dist(o,e)>1.9||!o.n||o.n.do=='walk'||o.n.do=='away'){n.do='rest';n.t=rr(G,.4,1.5)}else{begin(G,e,ST.chat,o);if(o.n.do!='chat'){o.n.do='chat';o.n.t=k.t+rr(G,-1,1);begin(G,o,ST.chat,e)}}}
      if(k.do=='sit')begin(G,e,ST.sit);if(k.do=='emote')begin(G,e,ST[k.k]);if(k.do=='photo')begin(G,e,ST.photo);if(k.do=='poke')begin(G,e,ST.lean);if(k.do=='eat'){begin(G,e,ST.eat);if(rnd(G)<.7)e.food=G.t+k.t+rr(G,30,80)}
      if(k.do=='stall'){if(G.stalls[k.i].e||!inStall(G.stalls[k.i],e)){n.do='rest';n.t=1}else shutIn(G,e,k.i)}
      if(k.do=='pose'){begin(G,e,ST.pose);if(dist(k.o,e)<1.4&&!G.ents.some(q=>q.on==k.o)){e.on=k.o;e.x=k.o.x;e.z=k.o.z}}
      if(k.do=='away'){e.gone=true;rest(e)}}}
  else{
    if(n.do=='gaze'){if(n.lean===undefined)n.lean=0;const el=e.stT;const L=n.next&&n.next.lean;if(L){const w=el>L&&el<L+n.leanFor;e.st=w?ST.lean:ST.gaze}}
    if(n.t<=0){if(e.stall!==null)openUp(G,e);if(n.do=='gaze'&&rnd(G)<.25&&n.next&&n.next.l){const l=n.next.l,c=spot(G,l.far.length?l.far:l.near,e);if(c){n.next={do:'gaze',t:rr(G,2,6),l,lean:0};n.do='walk';rest(e);goTo(G,e,c.x,c.z,false);return}}plan(G,e)}}
  move(G.W,e,i,dt)}
function gossip(G){
  for(const o of G.ents)if((o.st==ST.dance||(!o.n&&emoting(o)&&(who(G,o.pl)||{}).emo))&&!hidden(o))for(const e of G.ents)if(e.n&&!hidden(e)&&!e.on&&(e.n.do=='rest'||e.n.do=='gaze'||e.n.do=='sit')&&!(e.n.hush>0)&&dist(e,o)<4&&G.t>(e.n.danced||0)&&clearTo(G.W,e,o)){e.n.danced=G.t+14;if(rnd(G)<(o.st==ST.faint?.12:.3)){e.n.do='emote';e.n.next=null;e.n.t=o.st==ST.dance?rr(G,3,8):rr(G,2.5,4.5);begin(G,e,o.st)}} // it is catching, so an emote gives nobody away
  // heads turn at runners and at somebody with a hostage, and an empty frame draws gasps
  for(const o of G.ents)if(!o.sgt&&!hidden(o)&&!o.n&&(o.speed>2.75||o.air>0||o.cap))for(const e of G.ents)if(e.n&&!hidden(e)&&!(e.n.hush>0)&&e.n.do!='pose'&&dist(e,o)<4&&G.t>(e.n.calm||0)&&clearTo(G.W,e,o)){e.n.calm=G.t+7;e.n.hush=rr(G,.9,1.6);e.n.keep=e.n.keep||{do:e.n.do};begin(G,e,ST.stare,o)}
  for(const l of G.loot)if(l.state=='empty'&&G.t-l.at>9&&G.t>(l.gasp||0)&&!G.players.some(p=>p.job&&p.job.id==l.id)){const e=G.ents.find(e=>e.n&&!hidden(e)&&!(e.n.hush>0)&&e.n.do!='pose'&&dist(e,l.face)<4&&clearTo(G.W,e,l.face));if(e){l.gasp=G.t+10;e.n.hush=2.2;e.n.keep=e.n.keep||{do:e.n.do};begin(G,e,ST.stare,l);sound(G,e.x,e.z,9,'gasp')}}}

// ---------- computer players ----------
// They press the same buttons as people do, through action(), and only use what somebody standing there could see.
const sees=(G,e,q,r,h)=>{const d=dist(q,e);return d<r&&(d<1.5||Math.abs(adiff(e.a,Math.atan2(q.z-e.z,q.x-e.x)))<h)&&clearTo(G.W,e,q)};
const guards=G=>G.players.filter(p=>p.role=='sergeant'&&!p.left);
const onCam=(G,e)=>G.players.some(p=>p.phone!==null&&camSees(G,p.phone,e)); // a red light, looking this way
const about=G=>guards(G).filter(p=>p.e.stall===null); // the ones that anybody could see
const watched=(G,e,r)=>about(G).some(p=>dist(p.e,e)<r&&clearTo(G.W,p.e,e))||onCam(G,e);
function mingle(G,p,b){ // do as the visitors do
  const x=rnd(G),e=p.e;b.after=null;let c=null;
  if(x<.6){const l=pickOne(G,G.loot);c=spot(G,l.far.length?l.far:l.near,e);b.after='gaze'}else if(x<.67&&G.eat.length){c=spot(G,G.eat,e);b.after='eat'}else if(x<.75){c=spot(G,G.sits,e);b.after='sit'}else if(x<.85){c=pickOne(G,G.floor);b.after='chat'}else{c=pickOne(G,G.floor);b.after=rnd(G)<.5?'pose':rnd(G)<.3?'dance':null}
  if(!c)c=pickOne(G,G.floor);b.do='mingle';b.t=rr(G,3,7);goTo(G,e,c.x,c.z,false)}
function thiefBot(G,p,dt){
  const b=p.b,e=p.e;b.t=(b.t||0)-dt;if(b.skill===undefined){b.skill=rr(G,.45,.92);b.nerve=rr(G,.3,1);b.t=rr(G,2,7);b.do='wait';b.shy=Math.floor(rr(G,1,3.5))}
  if(p.locked&&!G.jail){if(!p.hold&&p.pins>0&&p.lockT>14)action(G,p.pid,{type:'act'});return null}
  if(p.prison)return null;
  if(p.pin){if(p.job.t>=p.job.len)action(G,p.pid,{type:'job',step:'slip',score:.7});return null}
  if(p.carrier){if(p.wigR&&(p.wigC+=dt*p.wigR)>=1){p.wigC-=1;action(G,p.pid,{type:'wiggle',d:p.wigD<0?1:-1})}return null}
  if(p.locked){ // trying to break out, about as well as people do
    if(p.job){if(!b.len)b.len=rr(G,10,18);if(p.job.t>=b.len){b.len=0;b.t=rr(G,.5,3);action(G,p.pid,{type:'job',step:'jail',score:rnd(G)<S.jail?1:-1})}}else if(b.t<=0)action(G,p.pid,{type:'act'});return null}
  if(p.job){ // playing the mini-game
    const j=p.job;if(!b.len||b.step!=j.step||b.jid!=j.id){b.step=j.step;b.jid=j.id;b.len=j.step=='photo'?rr(G,2,3.4):j.step=='sketch'?rr(G,S.draw[0],S.draw[1]):j.step=='cut'?rr(G,3.2,4.6):j.step=='grab'?rr(G,3.2,5):j.step=='copy'?rr(G,5,7.5):j.step=='mould'||j.step=='wires'?rr(G,5,8):rr(G,4,7.5);b.scare=rnd(G)<b.nerve*.75}
    if(!b.scare&&j.step!='copy'&&j.step!='sketch'&&j.step!='photo'&&j.step!='mould'&&watched(G,e,4.5)){b.len=0;action(G,p.pid,{type:'cancel'});mingle(G,p,b);return null}
    if(rnd(G)<dt*S.slip)action(G,p.pid,{type:'noise',r:2});
    if(j.t>=b.len){b.len=0;let s=clamp(b.skill+j.ease*.25+rr(G,-.3,.2),.05,1);if(rnd(G)<.07*(1.2-j.ease))s=-1;else if(j.step=='sketch')s=clamp(s+.12,0,1);
      let picks='';if(j.step=='copy'||j.step=='sketch')if(s>=.9)picks='ccccc';else for(let i=0;i<5;i++)picks+=rnd(G)<.35+Math.max(0,s)*.65?'c':pickOne(G,['x','y','z']);
      action(G,p.pid,{type:'job',step:j.step,score:s,picks,tilt:(1-Math.max(0,s))*rr(G,-.4,.4)});if(!p.job){b.do='leave';b.t=rr(G,.2,.9)}}
    return null}
  if(p.hold&&p.hold.type=='swap')return null;
  if(e.stall!==null){ // behind a shut door: draw, listen for a moment, go
    if(p.photo!==null&&!p.sketch){if(e.stT>.6)action(G,p.pid,{type:'act'});b.t=rr(G,.6,2.2);return null}
    if(b.do!='stall'&&b.do!='leave'){b.t=rr(G,3,8)}b.do='leave';if(b.t<=0){action(G,p.pid,{type:'act'});b.do='wait';b.t=.2}return null}
  if(p.hold){const g=p.hold.type=='snatch'&&guards(G).find(g=>g.e.id===p.hold.id);if(!g||dist(g.e,e)<.7)return null;const d=dist(g.e,e);return{mx:(g.e.x-e.x)/d*.75,mz:(g.e.z-e.z)/d*.75}} // stay behind him with a paw on the key
  const need=!!G.jail&&!p.key&&G.players.some(caged)&&!G.players.some(q=>q.role=='thief'&&q.key); // a friend is inside, and nobody has a key
  if(b.do=='key'){ // after the guard with the key: behind him, faster while he looks away
    const g=need&&p.mark<.5&&(b.keyT-=dt)>0?guards(G).find(g=>g.pid===b.id&&g.key&&g.e.stall===null):null;if(!g){b.do='wait';b.t=rr(G,.3,1);b.keyR=G.t+rr(G,8,20);e.nav=null}
    else{const o=g.e,d=dist(o,e),away=Math.abs(adiff(o.a,Math.atan2(e.z-o.z,e.x-o.x)))>TAU/5;if(!away&&d<3&&!p.hold){e.nav=null;b.keyT-=dt;return null} // he is looking: wait a moment
      if((b.rep=(b.rep||0)-dt)<=0||!e.nav){b.rep=.5;const c={x:o.x-Math.cos(o.a)*.8,z:o.z-Math.sin(o.a)*.8};if(d>.9)goTo(G,e,c.x,c.z,away&&d<9)}if(e.st&&!p.hold)rest(e);const i=follow(G,e,dt,1);if(!p.key&&!(belt(G,e)))return i}}
  if(p.host){ // to a cubicle with that one, or let go
    if(b.do=='dress'&&e.nav)return follow(G,e,dt,1);const n=near(G,p),i=n?-1:freeStall(G,e);if(n){action(G,p.pid,{type:'act'});b.do='wait';b.t=.4}else if(i<0||p.hostT>22){action(G,p.pid,{type:'grab'});mingle(G,p,b)}else{b.do='dress';goTo(G,e,G.stalls[i].x,G.stalls[i].z,false)}return null}
  if(!p.key&&(p.bag.length?b.do=='key':true)&&rnd(G)<dt*(need?4:S.snatch)&&belt(G,e)&&near(G,p)?.type=='snatch'){e.nav=null;b.do='wait';b.t=.7;if(e.st)rest(e);action(G,p.pid,{type:'act'});return null}
  // Somebody has seen us at it: walk off to somewhere quiet, and run only if a Sergeant is coming at a run.
  if(p.mark>.35&&!(b.ev>G.t)&&b.do!='escape'){const g=about(G).filter(g=>dist(g.e,e)<11&&clearTo(G.W,g.e,e));if(g.length){b.ev=G.t+rr(G,5,9);let c=null,bs=-99;
    for(let i=0;i<9;i++){const f=pickOne(G,G.floor),d=Math.min(...about(G).map(g=>dist(g.e,f))),v=Math.min(d,16)-dist(f,e)*.35-(g.some(o=>Math.abs(adiff(Math.atan2(o.e.z-e.z,o.e.x-e.x),Math.atan2(f.z-e.z,f.x-e.x)))<.9)?7:0);if(v>bs){bs=v;c=f}}
    b.do='mingle';b.after=rnd(G)<.5?'gaze':'sit';b.t=rr(G,4,9);b.shy=Math.max(b.shy,1);if(e.st)rest(e);goTo(G,e,c.x,c.z,false)}}
  if(e.nav&&b.ev>G.t)e.nav.run=about(G).some(g=>g.e.speed>2.75&&dist(g.e,e)<7);
  if(e.nav){ // on the way
    if(b.do=='escape'||b.do=='stash'||b.do=='van'||b.do=='chute')e.nav.run=b.rush&&!watched(G,e,9);
    if(b.do=='stall'&&G.stalls[b.id].e){e.nav=null;b.do='wait';b.t=rr(G,.5,2)}
    else if((b.do=='steal'||b.do=='photo'||b.do=='cut')&&!open(G,G.loot[b.id])){e.nav=null;b.do='wait';b.t=rr(G,.3,1)}
    else{const i=follow(G,e,dt,b.pace||1);if(e.nav||b.do=='wait')return i}
  }else if(b.do=='mingle'&&b.after===undefined){}
  const exit=()=>{let k=-1,bs=1e9;[G.van,...G.W.chutes].forEach((c,i)=>{const d=dist(c,e)+(about(G).some(g=>dist(g.e,c)<7)?14:0)+(i?S.chute+4*Math.max(0,p.bag.length-1):0);if(d<bs){bs=d;k=i-1}});return k}; // the van (-1) or a hatch: near, and nobody minding it
  switch(b.do){ // arrived, or standing about
    case'grab':if(prey(G,p)&&!watched(G,e,9)){action(G,p.pid,{type:'grab'});b.do='wait';b.t=.3;return null}break;
    case'snack':if(!e.st&&canEat(G,e))action(G,p.pid,{type:'eat'});b.wait=(b.wait||0)+dt;if(b.wait<3||(watched(G,e,7)&&b.wait<16))return null;break;
    case'mingle':if(b.after!=null){if(b.after)action(G,p.pid,{type:b.after});b.after=undefined;b.t=rr(G,2,6);return null}if(b.after===null)b.after=undefined;if(b.t>0)return null;break;
    case'leave':case'wait':if(b.t>0)return null;break;
    case'steal':case'photo':case'cut':{const l=G.loot[b.id];
      if(!b.cased){b.cased=1;b.t=rr(G,1.2,4.5);b.wait=0;action(G,p.pid,{type:'gaze'});return null}
      if(b.t>0)return null;
      if(watched(G,e,b.do=='photo'?2.2:b.nerve>.8?3.5:6.5)){b.wait=(b.wait||0)+dt;if(b.wait>rr(G,3,9)){mingle(G,p,b)}return null}
      e.a=Math.atan2(l.z-e.z,l.x-e.x);const n=near(G,p);if(n&&n.type==b.do){action(G,p.pid,{type:'act'});if(p.job)return null}
      break}
    case'power':case'stash':case'free':case'escape':case'paint':case'van':case'chute':case'stall':{
      if(b.do!='paint'&&b.do!='stall'&&watched(G,e,b.do=='van'?6.5:5)&&(b.wait=(b.wait||0)+dt)<9){ // look innocent until they have gone
        if((b.do=='van'||b.do=='chute')&&b.wait>2.5&&rnd(G)<dt*.5&&exit()!=(b.do=='van'?-1:b.id))break; // try the other way out
        if(b.do=='van'&&!b.snack){const c=spot(G,G.eat,e);b.snack=1;if(c){rest(e);b.do='snack';goTo(G,e,c.x,c.z,false);return null}}
        if(!e.st)action(G,p.pid,{type:canEat(G,e)?'eat':rnd(G)<.5?'pose':'sit'});return null}
      b.wait=0;const n=near(G,p);if(n&&(n.type==b.do||(b.do=='chute'&&n.type=='slide'))){action(G,p.pid,{type:'act'});b.more=b.do=='chute'&&p.bag.length>1&&rnd(G)<.7;b.do='wait';b.t=.3;return null}break}
  }
  // what next?
  b.pace=rr(G,.92,1);b.rush=rnd(G)<.25;b.cased=0;b.wait=0;
  const go=(what,c)=>{b.do=what;rest(e);goTo(G,e,c.x+rr(G,-.15,.15),c.z+rr(G,-.15,.15),false)};
  const go2=(what,c)=>{b.do=what;rest(e);goTo(G,e,c.x,c.z,false)},gen=G.van&&ropeDown(G);if(b.do!='snack')b.snack=0;
  // to the van with a full bag, or when what we carry would do, or time is short; and with nothing in the bag to drive it away
  if(G.van&&(p.bag.length||gen)){const w=p.bag.reduce((n,i)=>n+G.loot[i].worth,0);
    if(gen||w>=4||b.more||full(G,p)||stashed(G)+w>=G.quota||G.left<120||rnd(G)<S.haul){if(!b.more&&rnd(G)<.06){mingle(G,p,b);return null}const k=b.more&&p.bag.length?b.id:exit();b.more=false;if(k<0)go2('van',G.van);else{b.id=k;go2('chute',G.W.chutes[k])}return null}}
  if(!G.van&&p.bag.length){const bs=G.baskets.slice().sort((x,y)=>dist(x,e)-dist(y,e)),q=bs.find(x=>!about(G).some(g=>dist(g.e,x)<4))||bs[0];if(rnd(G)<.12){mingle(G,p,b);return null}go('stash',q);return null}
  if(!G.van&&ropeDown(G)){if(about(G).some(g=>dist(g.e,G.W.ex)<5)&&G.left>25&&rnd(G)<.8)mingle(G,p,b);else go('escape',G.W.ex);return null}
  if(need&&!(b.keyR>G.t)&&p.mark<.3&&!G.players.some(q=>q!=p&&q.b&&q.b.do=='key')&&rnd(G)<S.fetch){const g=guards(G).filter(g=>g.key&&!g.load&&g.e.stall===null).sort((a,c)=>dist(a.e,e)-dist(c.e,e))[0];if(g){b.do='key';b.id=g.pid;b.keyT=rr(G,14,28);b.rep=0;e.nav=null;return null}}
  if(waiting(G)&&(!G.jail||p.key)&&!G.players.some(q=>q!=p&&q.b&&q.b.do=='free')&&rnd(G)<(p.key?.9:.6)&&!about(G).some(g=>dist(g.e,G.cup)<5)){go('free',G.cup);return null}
  if(p.photo!==null&&!p.sketch&&p.mark<.3){const i=freeStall(G,e);if(i>=0&&rnd(G)<.8){b.id=i;go2('stall',G.stalls[i]);return null}}
  const at=(what,l)=>{b.id=l.id;b.do=what;go(what,l.near.filter(c=>l.k!='f'||dist(c,l.face)<.9).sort((a,c)=>dist(a,e)-dist(c,e))[0]||l.near[0]);return null};
  if(p.sketch){const l=G.loot[p.sketch.id];if(l.state!='real')p.sketch=null;else if(open(G,l)&&p.mark<.3&&rnd(G)<.75)return at('cut',l)}
  if(p.photo!==null&&G.loot[p.photo].state!='real')p.photo=null;
  if(G.power&&G.power.on&&!(G.power.cool>0)&&G.left>80&&!p.bag.length&&rnd(G)<S.cut&&!G.players.some(q=>q!=p&&q.b&&q.b.do=='power')){go2('power',G.power);return null}
  if(G.van&&p.photo===null&&!p.sketch&&p.mark<.3&&G.left>110&&rnd(G)<S.master){const t=q=>q!=p&&(q.photo!==null?q.photo:q.sketch?q.sketch.id:q.b&&q.b.do=='photo'?q.b.id:-1); // agree on who does which
    const m=G.loot.filter(l=>l.master&&open(G,l)&&l.near.length&&!G.players.some(q=>q.role=='thief'&&t(q)===l.id));if(m.length)return at('photo',m.sort((a,c)=>dist(a,e)-dist(c,e))[Math.floor(rnd(G)*Math.min(2,m.length))])}
  if(p.swaps&&G.t>40&&G.left>60&&p.photo===null&&!p.sketch&&rnd(G)<S.dress*(p.st.caught||p.st.stole>2?2:1)&&!watched(G,e,10)&&freeStall(G,e)>=0){const v=G.ents.filter(o=>o.n&&!hidden(o)&&!o.on&&o.n.do!='walk'&&dist(o,e)<9&&!about(G).some(g=>dist(g.e,o)<8)&&G.stalls.some(c=>!c.e&&dist(c,o)<14)).sort((a,c)=>dist(a,e)-dist(c,e))[0];if(v){b.id=v.id;go2('grab',v);return null}}
  if(p.wet>4||b.shy>0||p.mark>.25||rnd(G)<(G.left<100?.12:S.idle)){b.shy--;mingle(G,p,b);return null}
  const mine=G.loot.filter(l=>open(G,l)&&!l.master&&l.near.length&&!G.players.some(q=>q!=p&&((q.b&&q.b.do=='steal'&&q.b.id==l.id)||(q.job&&q.job.id==l.id))));
  if(!mine.length){mingle(G,p,b);return null}
  mine.sort((a,c)=>dist(a,e)-dist(c,e)-(a.worth-c.worth)*3);const l=mine[Math.min(mine.length-1,Math.floor(rnd(G)*rnd(G)*4))];return at('steal',l)}
const S={paws:1/6,fetch:.7,desk:.35,clang:.55,hatch:.4,chute:4,dress:.15,slip:.05,alert:.55,snatch:.5,cut:.05,van:.45,postT:50,postLen:18,haul:.3,master:.45,phone:.16,knock:.05,idle:.4, // how often a computer thief dawdles, then how sharp computer Sergeants are. draw: seconds a computer thief needs for a sketch, about
  // what people need; sit: how many visitors stay as long as that in a cubicle; ear: a door shut for longer than this may get a knock; wig: how often one wiggles on the shoulder; jail: how many tries at breaking out work: a beginner's 1 of 15, a practised thief's 1 of 5
  lean:.025,proof:1.2,jail:.12,wig:.5,draw:[18,45],sit:.4,ear:12,run:.34,hop:.5,act:.6,daub:.3,seen:1.3,tote:.012,trail:.6,clue:.35,fade:.006,thr:.8,spread:.25,range:9.5,tail:.5,post:.9};
// Who looked guilty is remembered (b.sus, by bunny) and b.hard says when something was really seen, such as running, jumping or a
// frame emptied before their eyes. Standing about innocently in front of a Sergeant does not wipe that out; time out of sight does, slowly.
const suspects=(b,id,by,hard,t)=>{b.sus[id]=(b.sus[id]||0)+by;if(hard)b.hard[id]=t};
function lookAround(G,p,b){
  const e=p.e,cam=p.phone,range=S.range*SIGHT[G.time]*(dark(G)?POWER.sight:1),zn=G.zones.get(zoneOf(e)),mate=guards(G).find(g=>g!=p&&g.b),thr=b.thr*(p.whistles<2?1.25:1);if(zn)zn.t=G.t;
  let top=null,ts=thr*S.tail;
  for(const q of G.ents){if(hidden(q)||q.sgt||!(cam!==null?camSees(G,cam,q):sees(G,e,q,range,1.05)))continue;const id=q.id,old=b.at[id],gap=old?G.t-old.t:0;
    if(gap>3&&b.sus[id]){b.sus[id]*=Math.exp((3-gap)/70); // was that really the same bunny?
      if(gap>6&&G.ents.some(o=>o!=q&&!hidden(o)&&!o.sgt&&o.who==q.who&&o.hue==q.hue&&dist(o,q)<7))b.sus[id]*=.6}
    b.at[id]={x:q.x,z:q.z,t:G.t};
    if(q.cap||q.st==ST.climb||q.st==ST.throw||q.st==ST.fuse||(q.st==ST.snatch&&(cam!==null||Math.abs(adiff(e.a,Math.atan2(q.z-e.z,q.x-e.x)))<1.6)))suspects(b,id,2,1,G.t);
    else if(G.van&&dist(q,G.van)<1.4&&!(q.speed>2.75))suspects(b,id,S.van*.2,1,G.t); // no visitor has any business behind the van
    else if(q.st==ST.lean){suspects(b,id,S.lean*rr(G,.3,1.5));const l=G.loot.find(l=>dist(l.face,q)<1.4); // remember who was fiddling with what
      if(l){(b.saw[l.id]=b.saw[l.id]||{})[id]=G.t;const was=b.art[l.id];b.last[id]=l.id;
        if(was&&was.s=='real'&&l.state!='real'&&G.t-was.t<6&&G.t-was.t0>.3&&was.q===id)suspects(b,id,S.seen*(l.state=='empty'?1:.6)*rr(G,.7,1.3),1,G.t); // it vanished as we watched
        else if(l.state=='empty'&&q.stT>1.5)suspects(b,id,S.daub*.2*rr(G,.3,1.6),q.stT>3,G.t);
        if(!was||was.s!=l.state||was.q!==id)b.art[l.id]={s:l.state,t:G.t,t0:G.t,q:id};else was.t=G.t;
        if(q.stT>3&&!b.target&&b.do!='check'&&b.do!='hunt'&&!l.found&&rnd(G)<.12){b.do='check';b.id=l.id;b.hurry=false;toArt(G,p,l)}}
      else{const k=G.baskets.findIndex(o=>dist(o,q)<1.4);if(k>=0&&!b.bask[k]&&G.t-b.basketT>12&&rnd(G)<.12)b.bask[k]=1}}
    else if(q.air>0){if(!(G.t-b.hop[id]<1.7)){b.hop[id]=G.t;suspects(b,id,S.hop*rr(G,.7,1.3),1,G.t)}}
    else if(q.speed>2.75){const l=b.last[id];suspects(b,id,S.run*.2*(l!==undefined&&G.t-(b.saw[l][id]||-9)<8?2:1),1,G.t);b.ran[id]=G.t} // bolting from a piece looks worse still
    else if(q.st&&G.t-b.ran[id]<2.5){b.ran[id]=-9;suspects(b,id,S.act,1,G.t)} // out of breath, and suddenly a statue? Nobody falls for that
    else if(!(G.t-b.hard[id]<30))suspects(b,id,-S.fade);
    if(q.tote)suspects(b,id,S.tote*.2);
    for(const c of p.clues){const k=id+c.k+c.t;if(!b.seenClue[k]){b.seenClue[k]=1;suspects(b,id,q[c.k]===c.v?S.clue*rr(G,.4,1.2)*(c.sure?1.4:1):c.sure?-.5:-.18)}}
    if(b.trail&&G.t-b.trail.t<14&&!b.trail[id]){const tp=b.trail.l.trail,z=tp[tp.length-1];if(z&&dist(z,q)<2.6){b.trail[id]=1;suspects(b,id,S.trail*rr(G,.4,1.1))}}
    for(const l of G.loot)if(l.found&&G.t-l.found<40&&b.saw[l.id]&&b.saw[l.id][id]>=l.at-9&&!b.done[l.id+'/'+l.at+'/'+id]){b.done[l.id+'/'+l.at+'/'+id]=1;suspects(b,id,S.proof*rr(G,.5,1.3),b.saw[l.id][id]<l.at+12,G.t)} // that one was at the piece that turned out false
    const sus=b.sus[id]=Math.max(0,b.sus[id]||0),mine=!mate||mate.b.target!=id;
    if(sus>thr&&cam===null&&p.whistles>0&&!b.target&&mine&&(G.t-b.hard[id]<60||sus>thr*1.6)){b.target=id;b.react=rr(G,.4,1.3);b.chaseT=b.lost=0;b.lx=q.x;b.lz=q.z}
    if(sus>ts&&mine&&!(b.calm[id]>G.t)&&!(mate&&mate.b.do=='tail'&&mate.b.tid==id)){ts=sus;top=q}}
  if(top&&cam===null&&!b.target&&(b.do=='wait'||b.do=='go'||b.do=='post'||b.do=='hunt'||(b.do=='check'&&!b.hurry&&ts>thr*.75))){b.do='tail';b.tid=top.id;b.tailT=0;b.tailMax=rr(G,9,17);b.rep=0}
  if(cam!==null&&top&&ts>thr*.8&&G.t-b.hard[top.id]<2&&!b.target){ // caught on camera: whoever is nearest runs over
    const g=mate&&!mate.b.target&&mate.phone===null&&dist(mate.e,top)<dist(e,top)?mate:p;b.do='wait';b.t=.2;dropWork(p);g.b.heard={x:top.x,z:top.z,t:G.t,rope:true};if(g!=p){g.b.sus[top.id]=Math.max(g.b.sus[top.id]||0,ts);g.b.hard[top.id]=G.t;g.b.at[top.id]={x:top.x,z:top.z,t:G.t}}return}
  if(cam!==null){for(const l of G.loot)if(l.state=='empty'&&!l.found&&b.look[l.id]!==l.at&&camSees(G,cam,l.face)){b.look[l.id]=l.at;dropWork(p);b.do='check';b.id=l.id;b.hurry=true;toArt(G,p,l);return}return}
  // somebody worth watching has shut a stall door behind them
  if(!b.target&&b.do!='knock')G.stalls.forEach((c,i)=>{if(!c.e||dist(c,e)>9||!clearTo(G.W,e,c.out)||b.do=='knock'||b.kn[i]===c.t)return;
    const who=G.ents.filter(o=>b.at[o.id]&&hidden(o)&&dist(b.at[o.id],c)<c.d/2+1.1&&G.t-b.at[o.id].t<40&&(b.sus[o.id]||0)>thr*.35).length;
    if(who||rnd(G)<(b.do=='hunt'||b.do=='hunt2'?S.knock*4:G.t-c.t>S.ear?S.knock:0)){b.kn[i]=c.t;b.do='knock';b.id=i;goTo(G,e,c.out.x,c.out.z,!!who)}});
  for(const l of G.loot){if(l.state=='real'||l.tape||l.found||b.look[l.id]===l.at||!sees(G,e,l.face,6,1.05)||(l.k=='f'&&(e.x-l.face.x)*l.nx+(e.z-l.face.z)*l.nz<.2))continue;
    const pr=l.state=='empty'?1:Math.pow(1-l.fake.score,1.3)*.8+.02;b.look[l.id]=l.at;
    if(rnd(G)<pr&&b.do!='tail'){b.do='check';b.id=l.id;b.hurry=l.state=='empty';toArt(G,p,l);if(l.state=='empty'&&mate&&!mate.b.target)mate.b.heard={x:l.x+l.nx,z:l.z+l.nz,t:G.t}}}}
function hunt(G,p,b,n){ // where did they go? Try the likeliest places near where they were last seen
  const near=G.floor.filter(c=>{const d=Math.hypot(c.x-b.lx,c.z-b.lz);return d>2&&d<8});b.do='hunt';b.left=n;const e=p.e;
  if(!near.length){b.do='wait';b.t=1;return}
  let c=null,bd=-9;for(let i=0;i<5;i++){const f=pickOne(G,near),d=Math.min(6,dist(f,e))-(clearTo(G.W,e,f)?3:0);if(d>bd){bd=d;c=f}}goTo(G,e,c.x,c.z,n>2)}
function sergeantBot(G,p,dt){
  const b=p.b,e=p.e;if(!b.sus)Object.assign(b,{sus:{},hard:{},at:{},saw:{},last:{},art:{},done:{},seenClue:{},hop:{},ran:{},calm:{},look:{},bask:{},kn:{},phoneT:G.t+rr(G,5,20),thr:S.thr+rr(G,-S.spread,S.spread),t:rr(G,.5,2),do:'wait',tick:rnd(G)*.2,basketT:0,postT:0,rep:0,lost:0});
  b.t-=dt;b.tick-=dt;b.rep-=dt;
  if(p.hold||p.stun>0)return null;
  if(e.stall!==null){dropWork(p);openUp(G,e);return null} // taking over from a person
  if(p.pin){if(p.job.t>=p.job.len)action(G,p.pid,{type:'job',step:'cuff',score:.8});return null}
  if(p.load){const n=near(G,p);if(n){e.nav=null;action(G,p.pid,{type:'act'});b.do='wait';b.t=.5;b.target=null;return null}if(e.st&&e.stT>.5)rest(e);if(!e.nav||b.do!='jail'){b.do='jail';goTo(G,e,G.cup.x,G.cup.z,true)}return follow(G,e,dt,1)}
  if(p.job){if(p.job.t>=(b.fix=b.fix||rr(G,5,8))){b.fix=0;action(G,p.pid,{type:'job',step:p.job.step,score:rnd(G)<.85?.8:-1})}return null}
  if(b.tick<=0){b.tick=.2;lookAround(G,p,b)}
  if(dark(G)&&!b.target&&b.do!='power'&&!guards(G).some(g=>g!=p&&g.b&&g.b.do=='power'&&dist(g.e,G.power)<=dist(e,G.power)+4)){if(p.phone!==null)dropWork(p);if(e.st)rest(e);b.do='power';goTo(G,e,G.power.x,G.power.z,true)}
  const ex=G.W.ex,mate=guards(G).find(g=>g!=p);
  if(b.target){const q=G.ents.find(o=>o.id==b.target),here=q&&!hidden(q)&&sees(G,e,q,S.range*SIGHT[G.time]*(dark(G)?POWER.sight:1),1.5);b.chaseT+=dt;
    if(here){b.lost=0;b.lx=q.x;b.lz=q.z}else b.lost+=dt;
    if(!q||q.gone||p.whistles<1||b.chaseT>25||(b.lost>1&&!e.nav)||b.lost>6){b.target=null;e.nav=null;b.do='wait';b.t=.5;if(q&&!q.gone&&b.lost>0&&p.whistles>0){b.sus[q.id]=Math.min(b.sus[q.id],b.thr*.9);hunt(G,p,b,3)}return null}
    if(b.react>0){b.react-=dt;if(here)turn(e,Math.atan2(q.z-e.z,q.x-e.x),dt*8);return null}
    if(e.st)rest(e);
    if(here&&dist(q,e)<2.3&&p.cool<=0){e.a=Math.atan2(q.z-e.z,q.x-e.x);if(action(G,p.pid,{type:'whistle',id:q.id})){b.sus[q.id]=0;b.hard[q.id]=-99;b.target=null;b.thr=S.thr+rr(G,-S.spread,S.spread)+(3-p.whistles)*.2;b.do='wait';b.t=1.5}return null}
    if(!e.nav||(here&&b.rep<=0)){b.rep=.6;goTo(G,e,b.lx,b.lz,Math.hypot(b.lx-e.x,b.lz-e.z)>2.5)}return follow(G,e,dt,1)}
  if(b.heard){const h=b.heard;b.heard=null;if(!C.solid(G.W,Math.floor(h.x),Math.floor(h.z))&&b.do!='power'&&(h.rope||(b.do!='check'&&b.do!='tail'&&rnd(G)<.55))){b.do='go';goTo(G,e,h.x,h.z,h.rope||rnd(G)<.5)}}
  if(b.do=='tail'){ // stay with a suspect, a few steps behind, until something happens or it gets dull
    const q=G.ents.find(o=>o.id==b.tid),a=b.at[b.tid],age=G.t-a.t;b.tailT+=dt;
    if(!q||q.gone||b.tailT>b.tailMax||(age>1&&!e.nav)||age>7){b.calm[b.tid]=G.t+rr(G,15,30);b.do='wait';b.t=.4;e.nav=null;
      if(q&&!q.gone){b.sus[b.tid]*=.75;const l=G.loot[b.last[b.tid]];if(l&&!l.found&&!(p.checks[l.id]&&p.checks[l.id].t>b.saw[l.id][b.tid])){b.do='check';b.id=l.id;b.hurry=false;toArt(G,p,l)}} // and what were they doing over there?
      return null}
    if(e.st)rest(e);const d=dist(a,e);if(age<.5&&d<3.4){e.nav=null;turn(e,Math.atan2(q.z-e.z,q.x-e.x),dt*5);return null}
    if(!e.nav||b.rep<=0){b.rep=.9;goTo(G,e,a.x,a.z,d>8)}return follow(G,e,dt,1)}
  if(e.nav){const i=follow(G,e,dt,1);if(e.nav)return i}
  if(b.do=='check'){const l=G.loot[b.id];b.do='wait';b.t=rr(G,.3,1.2);e.a=Math.atan2(l.z-e.z,l.x-e.x);const n=near(G,p);if(n&&n.type=='inspect'){if(n.id!=l.id&&rnd(G)<.5)return null;action(G,p.pid,{type:'act'})}return null}
  if(b.do=='desk'){b.do='wait';b.t=.4;const n=near(G,p);if(n&&n.type=='key')action(G,p.pid,{type:'act'});return null}
  if(b.do=='power'){b.do='wait';b.t=.4;const n=near(G,p);if(n&&n.type=='power')action(G,p.pid,{type:'act'});return null}
  if(b.do=='knock'){b.do='wait';b.t=.4;const n=near(G,p);if(n&&n.type=='knock')action(G,p.pid,{type:'act'});return null}
  if(b.do=='phone'){ // flick through a few cameras
    if(p.phone===null&&e.st==ST.phone)rest(e);if(b.t>0&&p.phone!==null)return null;
    if(b.left-->0){let c=0,bs=-1e9;G.cctv.forEach((q,i)=>{const z=G.zones.get(zoneOf(q)),v=Math.min(dist(q,e),25)+(z?Math.min(60,G.t-z.t)*.3:0)+rr(G,0,25)-(i==p.phone?50:0);if(v>bs){bs=v;c=i}});if(action(G,p.pid,{type:'phone',cam:c})){b.t=rr(G,2.4,4.5);return null}}
    dropWork(p);b.phoneT=G.t+rr(G,22,40);const c=stroll(G,e);b.do='go';goTo(G,e,c.x,c.z,false);return null}
  if(b.do=='basket'){b.do='wait';b.t=.5;const n=near(G,p);if(n&&n.type=='search'){b.bask[n.id]=0;action(G,p.pid,{type:'act'})}return null}
  if(b.do=='hunt'){b.do='hunt2';b.t=rr(G,.7,1.4);b.gl=undefined}
  if(b.do=='hunt2'&&b.t<=0){if(--b.left>0)hunt(G,p,b,b.left);else{b.do='wait';b.t=.3}return null}
  if(b.do=='go'){b.do='wait';b.t=rr(G,.6,1.8);return null}
  if(b.do=='post'){b.do='wait';b.t=G.van?S.postLen*rr(G,.6,1.2):rr(G,7,14);b.postT=G.t+b.t;b.phoneT=Math.max(b.phoneT,b.postT+12);const w=b.door||ex;b.gl=Math.atan2(w.z-e.z,w.x-e.x);b.watch=w;return null}
  if(b.t>0){if(!e.st&&rnd(G)<dt*.6)b.gl=b.watch?Math.atan2(b.watch.z-e.z,b.watch.x-e.x)+rr(G,-.9,.9):e.a+rr(G,-1.6,1.6);if(b.gl!==undefined)turn(e,b.gl,dt*3);return null}
  // Choose a beat. With enough gone, or little time left, somebody should mind the rope. Otherwise see to the piece and the corner
  // of the building left alone the longest, away from the other Sergeant, and now and then a laundry basket.
  const x=rnd(G);b.gl=undefined;b.do='wait';b.watch=null;
  if(!p.key&&G.W.desk&&rnd(G)<S.desk){b.do='desk';goTo(G,e,G.W.desk.x,G.W.desk.z,false);return null} // a new key
  if((G.van?G.t>S.postT||G.loot.some(l=>l.found):G.left<100||G.loot.filter(l=>l.found).length>=4)&&G.t-b.postT>(G.van?22:32)&&!(mate&&(dist(mate.e,ex)<6||(mate.b&&mate.b.do=='post')))&&rnd(G)<S.post){const last=G.W.chutes.map((c,i)=>[G.clangs[i]||0,c]).sort((a,b)=>b[0]-a[0])[0],door=last&&last[0]>0&&rnd(G)<S.hatch?last[1]:ex;b.door=door; // by the van, or by the hatch that clanged last
    const c=G.floor.filter(c=>dist(c,door)>1.8&&dist(c,door)<(G.van?7:4.5)&&clearTo(G.W,c,door));if(c.length){const f=pickOne(G,c);b.do='post';goTo(G,e,f.x,f.z,false);return null}}
  if(G.cctv.length&&G.t>b.phoneT&&rnd(G)<S.phone*2.5){b.do='phone';b.left=1+Math.floor(rnd(G)*3);b.t=0;return null}
  const k=G.baskets.findIndex((q,i)=>b.bask[i]);
  if((k>=0&&x<.6)||(G.baskets.length&&x<.13&&G.t-b.basketT>25)){b.do='basket';const c=k>=0?G.baskets[k]:pickOne(G,G.baskets.slice().sort((a,c)=>dist(a,e)-dist(c,e)).slice(0,2));if(k>=0)b.bask[k]=0;goTo(G,e,c.x,c.z,false);return null}
  const apart=c=>mate?Math.max(0,13-dist(mate.e,c))*5+(mate.e.nav?Math.max(0,8-Math.hypot(mate.e.nav.x-c.x,mate.e.nav.z-c.z))*5:0):0,stale=c=>{const z=G.zones.get(zoneOf(c));return z?Math.min(120,G.t-z.t):0};
  const last=l=>p.checks[l.id]?p.checks[l.id].t:-60,cost=c=>dist(c,e)*2.2+apart(c)-stale(c)*.5;
  if(x>.8){let c=null,bc=1e9;for(const z of G.zones.values()){const v=cost(z.c)-stale(z.c)*.5+rr(G,0,15);if(v<bc){bc=v;c=z.c}}b.do='go';goTo(G,e,c.x,c.z,false);return null}
  const todo=G.loot.filter(l=>!l.tape&&!(p.checks[l.id]&&p.checks[l.id].bad)&&!guards(G).some(g=>g!=p&&g.b&&g.b.do=='check'&&g.b.id==l.id)).map(l=>[last(l)+cost(l.face),l]).sort((a,c)=>a[0]-c[0]);
  if(!todo.length){const c=stroll(G,e);b.do='go';goTo(G,e,c.x,c.z,false);return null}
  const l=todo[Math.floor(rnd(G)*Math.min(3,todo.length))][1];b.do='check';b.id=l.id;b.hurry=false;toArt(G,p,l);return null}
function toArt(G,p,l){const c=l.near.slice().sort((a,b)=>dist(a,p.e)-dist(b,p.e)).find(c=>l.k!='f'||dist(c,l.face)<.9)||l.near[0];if(c)goTo(G,p.e,c.x,c.z,!!p.b.hurry)}

function away(G,pid,on){const p=who(G,pid);if(!p||p.left||p.bot)return false;if(p.away===!!on)return true;p.away=!!on;p.w=on?{t:rr(G,.5,2),pace:rr(G,.9,1),after:null}:null;p.inp={mx:0,mz:0,a:p.e.a,sneak:false};p.e.nav=null;
  if(on&&p.pin){if(p.load)wriggle(G,p,true);else cuffed(G,p.carrier);return true} // the arrest does not wait for a lost line
  if(on&&(p.phone!==null||p.job&&p.job.step!='sketch'&&p.job.step!='jail'))dropWork(p);return true}
function potter(G,p,dt){ // nobody at the controls: do as the visitors do, steal nothing, whistle at nobody. In a cubicle or in jail just wait
  const b=p.w,e=p.e;if(p.locked||p.load||p.host||p.job||p.hold||e.stall!==null)return null;b.t-=dt;
  if(e.nav){const i=follow(G,e,dt,b.pace);if(e.nav)return i;if(b.after)action(G,p.pid,{type:b.after});b.after=null;b.t=rr(G,4,10);return null}
  if(b.t<=0){if(e.st)rest(e);mingle(G,p,b)}return null}
function leave(G,pid){
  const p=who(G,pid);if(!p||p.left||G.status!='play')return false;const e=p.e,T=p.role=='thief',had=p.key,was=table(G.level>5,G.nS,G.nT);if(p.pin){if(p.load)wriggle(G,p,true);else cuffed(G,p.carrier)}dropWork(p);if(p.host)unhand(G,p);
  for(const id of p.bag)putBack(G,p,id);p.bag=[];p.photo=p.sketch=null;const locked=p.locked;if(p.load)wriggle(G,p);if(p.carrier){p.carrier.load=null;p.carrier=null}if(e.held){e.held=0;e.fly=null;e.gone=true}
  p.e={...e,gone:true,nav:null,stall:null};p.left=p.out=true;p.key=p.prison=p.spec=false;p.watch=null;p.away=p.locked=false;p.pins=0;
  if(T){e.pl=null;e.n={do:locked?'away':'walk',t:locked?rr(G,3,9):0,pace:1,pause:0,next:{do:'away',t:rr(G,5,12)}};if(e.stall!==null)openUp(G,e);rest(e);if(!locked)goTo(G,e,G.W.start.x,G.W.start.z,false)} // the bunny walks out by the front door like a visitor
  else{openUp(G,e);G.ents.splice(G.ents.indexOf(e),1)}
  // The key does not go home with anybody: friends in the cell would never get out.
  if(had){const g=guards(G).find(g=>!g.key);if(g){g.key=true;tell(G,g,'gotkey',{})}}
  tellAll(G,'left',{pid});if(T)G.nT--;else G.nS--;
  if(!G.nT||!G.nS){finishRound(G,G.nT?'thieves':'sergeants','left');return true}
  // What is still missing grows or shrinks with the team.
  const now=table(G.level>5,G.nS,G.nT),need=G.quota-stashed(G);if(need>0)G.quota=stashed(G)+Math.max(1,Math.min(Math.round(need*now[0]/was[0]),G.loot.reduce((n,l)=>n+(l.state=='real'&&!l.tape?l.worth:0),0)));cap(G);
  G.dry=Math.min(G.dry,now[1]);G.bank=now[2];G.shut=now[3];G.peer=now[4];if(T&&!G.jail&&G.nT==1)for(const q of G.players)if(q.role=='thief'&&!q.left)q.pins=Math.max(q.pins,1);
  if(!T)for(const q of guards(G))q.whistles++;return true}
function setBot(G,pid,on){const p=who(G,pid);if(!p)return false;p.bot=!!on;p.b=on?{}:null;pocket(p);p.inp={mx:0,mz:0,a:p.e.a,sneak:false};p.e.nav=null;return true}

// ---------- one step ----------
function input(G,pid,i){const p=who(G,pid);if(!p||!i||typeof i!='object'||p.bot||p.left)return false;if(p.away)away(G,pid,false);
  let mx=num(i.mx)?i.mx:0,mz=num(i.mz)?i.mz:0;const m=Math.hypot(mx,mz);if(m>1){mx/=m;mz/=m}
  p.inp={mx,mz,a:num(i.a)?i.a%TAU:p.inp.a,sneak:i.sneak===true};if(num(i.seq)&&i.seq>p.seq)p.seq=Math.floor(i.seq);return true}
function step(G,dt){dt=num(dt)?clamp(dt,0,.25):0;const n=Math.ceil(dt/.051);for(let k=0;k<n&&G.status=='play';k++){tick(G,dt/n);rec(G,'step',dt/n)}}
function tick(G,dt){
  const W=G.W;G.t+=dt;G.n++;G.left=Math.max(0,G.len-G.t);G.rq=3;
  if(G.power){const w=G.power;if(!w.on){w.t-=dt;if(w.t<=0)lightsOn(G,'self')}else if(w.cool>0)w.cool=Math.max(0,w.cool-dt)}
  for(const e of G.ents){e.stT+=dt;if(e.food&&e.food<G.t)e.food=0;if(e.face&&e.st)turn(e,Math.atan2(e.face.z-e.z,e.face.x-e.x),dt*7)}
  for(const p of G.players){
    const e=p.e;p.cool=Math.max(0,p.cool-dt);p.rang=Math.max(0,p.rang-dt);if(p.phone!==null&&!p.desk&&G.t-p.lookT>WAIT.look)dropWork(p);if(p.out)continue;
    if(p.stun>0){p.stun-=dt;if(p.stun<=0)rest(e);move(W,e,{},dt);continue}
    if(p.locked&&!p.carrier)p.lockT+=dt;if(p.wig)C.unsquirm(p,dt);
    let i=p.bot?(p.role=='thief'?thiefBot:sergeantBot)(G,p,dt)||{mx:0,mz:0}:p.away?potter(G,p,dt)||{mx:0,mz:0}:p.inp;if(p.load){const k=JAIL.slow*(squirming(G,p.load)?C.WIG.slow:1);i={...i,mx:i.mx*k,mz:i.mz*k}}else if(p.host)i={...i,mx:i.mx*HOST.slow,mz:i.mz*HOST.slow};
    if(p.host&&e.stall===null&&(p.hostT+=p.away?dt*7:dt)>HOST.t)unhand(G,p,true); // nobody can be held for ever, least of all by somebody who lost the line
    if(G.status!='play')return;if(p.out)continue;
    const m=Math.hypot(i.mx,i.mz);
    if(p.locked&&e.held>1&&!e.fly&&emoting(e)&&(e.stT>EMO[STN[e.st]]||(p.away&&e.stT>7)||(m>.3&&e.stT>.35))){e.st=ST.jailed;e.stT=0}
    if(e.st&&!p.locked&&!p.pin&&!(p.hold&&(p.hold.type=='snatch'||p.hold.type=='grab'))){if(m>.3&&e.stT>.35){if(p.job)dropWork(p);else{openUp(G,e);dropWork(p)}}else if(!p.job&&!p.hold&&((e.st==ST.photo&&e.stT>1)||(e.st==ST.dance&&(p.bot||p.away)&&e.stT>7)||(e.st==ST.eat&&(p.bot||p.away)&&e.stT>16)||(e.st==ST.phone&&p.phone===null)||(e.st==ST.whistle&&e.stT>.8)||(e.st==ST.laugh&&!p.emo&&e.stT>2.2)||(p.emo&&emoting(e)&&e.stT>EMO[STN[e.st]])||(e.st==ST.chat&&!p.bot&&(!e.face||dist(e.face,e)>2.6)))){rest(e);if(e.stall!==null)e.st=ST.stall}}
    // Thieves need a cubicle for the masterpieces: with none left, a guard has to give his up, and wait before taking another.
    if(p.role=='sergeant'&&e.stall!==null){p.satT=G.t;if(G.stalls.every(c=>c.e)&&(p.sat+=dt)>QUEUE){dropWork(p);openUp(G,e);p.queue=G.t+QUEUE;p.sat=0;tell(G,p,'queue',{})}}
    if(p.locked||p.desk||p.pin){e.vx=e.vz=0;e.speed=0}else move(W,e,e.st&&!(p.hold&&p.hold.type=='snatch')?{}:i,dt);if(e.land){e.land=false;thud(G,p)}
    if(p.load&&!p.pin){const o=p.load.e;o.x=e.x;o.z=e.z;o.a=e.a;o.speed=0;if((p.loadT+=p.away?dt*7:dt)>JAIL.carry)wriggle(G,p) // a guard who lost the line lets go within 5 seconds
     }
    if(e.fly){const f=e.fly,k=Math.min(1,e.stT/JAIL.fly);e.x=f[0]+(f[2]-f[0])*k;e.z=f[1]+(f[3]-f[1])*k;if(k==1){e.fly=null;e.st=ST.jailed;e.stT=0}}
    if(caged(p))specTick(G,p);
    if(p.job){p.job.t+=dt;if(p.pin){if(p.load&&p.job.t>=CUFF.most)cuffed(G,p)}else if(p.job.t>40&&p.job.step=='jail')breakOut(G,p,-1);else if(p.job.t>30&&p.job.step!='sketch'&&p.job.step!='copy')dropWork(p)} // drawing takes as long as it takes
    if(p.hold){p.hold.t+=dt;if(p.hold.t>=holdFor(G,p,p.hold.type))endHold(G,p);if(G.status!='play')return}
    if(p.role=='thief'){
      if(!p.job)p.wet=Math.max(0,p.wet-dt);
      if(e.st==ST.gaze&&e.face)p.study[e.face.id]=Math.min(4,(p.study[e.face.id]||0)+dt);
      const hot=G.loot.some(l=>l.state!='real'&&G.t-l.at<15&&dist(l.face,e)<3.2),h=e.stall!==null?0:(e.speed>2.75?.6:0)+(p.bag.some(i=>G.loot[i].big)?.3:0)+(hot?.35:0)+(p.host?.6:0)+(p.job||(p.hold&&p.hold.type!='free')?.45:0)+(G.t-p.hopT<.9?.6:0);
      // What a Sergeant has seen is not forgotten because you strike a pose: it only fades once nobody is looking.
      if((G.n+p.i)%6==0)p.eyes=!p.locked&&e.stall===null&&guards(G).some(g=>!(g.stun>0)&&(g.phone!==null?G.t-g.phoneT>1&&camSees(G,g.phone,e):g.e.stall===null&&sees(G,g.e,e,S.range*SIGHT[G.time]*(dark(G)?POWER.sight:1),1.05)));
      if(p.eyes&&h>.5)p.mark=Math.max(p.mark,Math.min(1,h));else p.mark=Math.max(0,p.mark-dt*(!p.eyes?.055:e.st==ST.pose||e.st==ST.sit?.004:.015));
      const to=Math.max(Math.min(1,h),p.mark);p.heat+=(to-p.heat)*Math.min(1,dt*(to>p.heat?3:1.5));
      if(p.bag.length){const l=G.loot[p.bag[p.bag.length-1]],z=l.trail[l.trail.length-1];if(!p.job&&G.t-l.at<TRAIL&&(!z||dist(z,e)>1.1)&&l.trail.length<18)l.trail.push({x:r1(e.x),z:r1(e.z)})}}}
  for(const e of G.ents)if(e.n)visitor(G,e,dt);
  for(const p of G.players)if((G.n+p.i)%10==0)seeArt(G,p);
  if(G.n%5==0)for(const l of G.loot)if(l.state=='empty'&&!l.left&&isRelic(l)&&!G.players.some(p=>p.job&&p.job.step=='mould'&&p.job.id===l.id))l.left=true; // no clone: a carrot on a note
  if(G.n%10==0){gossip(G);for(const p of G.players){p.box=p.box.filter(m=>G.t-m._<.45);p.trails=p.trails.filter(t=>G.t-t.t<25);p.clues=p.clues.filter(c=>G.t-c.t<90)}}
  for(const b of stores(G)){b.held=b.held.filter(h=>{if(G.t-h.t<G.bank)return true;G.banked=(G.banked||0)+G.loot[h.id].worth;return false})}
  if(G.jail){const T=G.players.filter(p=>p.role=='thief'&&!p.left); // everybody in prison: over. Everybody in jail: whoever does not get out in time stays
    if(T.every(p=>p.prison))return finishRound(G,'sergeants','caught');
    if(T.some(p=>!p.locked||p.carrier))G.last=null;else if(G.last===null){G.last=G.t+JAIL.last;tellAll(G,'last',{})}else if(G.t>=G.last)return finishRound(G,'sergeants','caught')}
  else if(!G.players.some(p=>p.role=='thief'&&(free(p)||p.pins>0)))return finishRound(G,'sergeants','locked');
  if(G.left<=0)finishRound(G,'sergeants','time')}
const over=G=>G.status!='play';
function results(G){const o=score(G);if(over(G)){if(G.reveal===undefined)G.reveal=rec(G,'finish')||null;if(G.reveal)o.reveal=G.reveal}return o}
function score(G){return{winner:G.win||null,why:G.why||null,quota:G.quota,stashed:stashed(G),time:Math.round(G.t),level:G.level,when:G.time,
  players:G.players.map(p=>({pid:p.pid,name:p.name,role:p.role,bot:p.bot,left:p.left,won:p.left?false:p.role=='thief'?G.win=='thieves':G.win=='sergeants',escaped:p.out&&!p.left,prison:p.prison,...p.st,art:Math.round(p.st.art*100)/100}))}}

// ---------- what each player is told ----------
// A picture as it hangs: a number is a genuine tilt, 'e' an empty frame, 'f7ccxcc:12' a dummy with neatness .7, picks and tilt.
// Masterly copies, with all five colours right, are sent as if they were genuine, so nobody's computer knows more than their eyes. Dummies in safes too.
// A player's own drawing is always sent as what it is, with its number at the end: 'f7ccxcc:12#345'.
const daub=l=>'f'+Math.round(l.fake.score*10)+l.fake.picks+':'+l.fake.tilt;
const pic=l=>l.state=='real'?l.rest:l.state=='empty'?(l.left?'n':'e'):l.fake.n?daub(l)+'#'+l.fake.n:l.fake.score>=.9&&(l.k!='f'||l.fake.picks=='ccccc')||l.k=='S'?(l.k=='f'?clamp(l.fake.tilt,-9,9):l.rest):daub(l);
function seeArt(G,p){const e=ear(G,p),cam=p.phone;if(G.van&&!p.locked&&p.e.stall===null&&dist(e,G.van)<7&&clearTo(G.W,e,G.van))p.vanN=G.van.n;
  for(const l of G.loot)if(p.look[l.id]===undefined||(cam!==null?camSees(G,cam,l.face):!p.locked&&e.stall===null&&dist(l.face,e)<(dark(G)&&p.role=='sergeant'?12*POWER.sight:12)&&clearTo(G.W,e,l.face)))p.look[l.id]=p.look[l.id]===undefined?l.rest:pic(l)}
// The drawings this player can see now and has not been sent yet. A Sergeant gets one with the first look at it, not a moment before.
function drawings(G,p,l,have){const o=[],add=(n,s)=>{if(have){if(have.has(n))return;have.add(n)}o.push([n,s])};
  if(p.sketch&&p.sketch.n)add(p.sketch.n,p.sketch.draw);if(G.hung.size)for(const v of l)if(typeof v=='string'){const i=v.indexOf('#'),n=i<0?0:+v.slice(i+1);if(G.hung.has(n)&&!o.some(q=>q[0]==n))add(n,G.hung.get(n))}
  return o}
function secret(G,p,have){
  const e=p.e,h=p.hold,T=p.role=='thief',o={r:p.role,e:e.id,q:p.seq,x:Math.round(e.x*1000)/1000,z:Math.round(e.z*1000)/1000,vx:Math.round(e.vx*100)/100,vz:Math.round(e.vz*100)/100,a:Math.round(e.a*100)/100,
    l:G.loot.map(l=>T?pic(l):p.look[l.id]),ev:p.box.map(({_,...m})=>m)};
  const dr=drawings(G,p,o.l,have);if(dr.length)o.dr=dr;
  if(p.job)o.j=[p.job.id,p.job.step,Math.round(p.job.ease*100),r1(p.job.t),...(p.job.seed?[p.job.seed]:[])];
  if(T){const bk=G.loot.filter(l=>l.back).map(l=>l.id);if(bk.length)o.bk=bk}
  else{const al=G.players.filter(q=>q.alert&&G.t-q.alert.t<ALERT).map(q=>[q.alert.x,q.alert.z,q.alert.r,r1(G.t-q.alert.t)]).sort((a,b)=>a[0]-b[0]);if(al.length)o.al=al}
  const n=near(G,p);if(n)o.n=n.id===undefined?[n.type]:[n.type,n.id];if(e.held){o.hd=p.pin?3:e.held;if(p.carrier)o.by=p.carrier.e.id;else if(p.next>G.t)o.nx=r1(p.next-G.t);if(p.prison)o.pr=1;else if(e.held>1)o.ti=p.tries;if(caged(p)){const q=p.spec&&who(G,p.watch),f=friends(G,p).length;if(q)o.wa=q.e.id;if(f)o.fr=f}}if(p.key)o.ky=1;if(p.load&&!p.pin)o.ld=[p.load.e.id,Math.ceil(JAIL.carry-p.loadT)];if(e.over)o.ov=1;if(e.air>0)o.air=[Math.round(e.air*1000),Math.round(e.vy*100)];if(h)o.h=[h.type,Math.round(h.t/holdFor(G,p,h.type)*100)];if(p.stun>0)o.su=r1(p.stun);if(p.cool>0){o.cd=r1(p.cool);if(p.coolMax!=WAIT.whistle)o.cm=p.coolMax}if(p.rang>0)o.pc=r1(p.rang);
  if(T){o.s=G.loot.map(l=>l.state[0]).join('');o.quota=[stashed(G),G.quota];o.c=p.bag.slice();if(p.photo!==null)o.ph=p.photo;if(p.sketch)o.sk=[p.sketch.id,Math.round(p.sketch.score*100),p.sketch.n,p.sketch.picks,p.sketch.tilt];if(e.stall!==null)o.sa=e.stall;o.heat=Math.round(p.heat*100);o.pins=p.pins;if(p.wet)o.wet=r1(p.wet);if(p.locked)o.lk=r1(p.lockT);if(e.face&&e.st==ST.gaze)o.sd=Math.round((p.study[e.face.id]||0)*25);
    o.team=G.players.filter(q=>q!=p&&q.role=='thief'&&!q.left).map(q=>[q.pid,q.e.id,q.prison?3:q.locked?1:q.out?2:0]);if(ropeDown(G))o.rope=1;if(p.swaps)o.sw=1;if(p.host)o.ho=[p.host.id,Math.ceil(HOST.t-p.hostT)];else{const v=prey(G,p);if(v)o.gr=v.id}}
  if(p.role=='thief'&&G.van)o.vn=G.van.n;
  if(p.role=='sergeant'){if(e.stall!==null){o.sa=e.stall;if(p.sat>0)o.qu=Math.ceil(QUEUE-p.sat)}if(p.phone!==null)o.cam=p.phone;if(p.desk)o.dk=1;if(G.van)o.vn=p.vanN;o.w=p.whistles;o.ck=G.loot.map(l=>{const c=p.checks[l.id];return !c?'-':c.bad?'F':G.t-c.t<60?'k':'-'}).join('');o.cl=p.clues.map(c=>[c.k,c.v]);o.tr=p.trails.slice(-2).map(t=>G.loot[t.id].trail.flatMap(q=>[Math.round(q.x*10),Math.round(q.z*10)]))}
  return o}
function tuple(G,e){const p=e.pl===null?null:who(G,e.pl),big=p&&p.bag.some(i=>G.loot[i].big);
  return[e.id,Math.round(e.x*50),Math.round(e.z*50),((Math.round(e.a/TAU*64)%64)+64)%64,e.st,e.who,e.hue,(e.sgt?1:0)|(e.tote||big?2:0)|(e.on?4:0)|(e.food?8:0)|(e.sgt&&p&&!p.key?16:0)|(e.held&&p&&!p.pin?32:0),Math.round(e.speed*10),...(e.air>0?[Math.max(1,Math.round(e.air*50))]:[])]}
function common(G){const w=watching(G),o={v:1,n:G.n,lv:G.level,dy:G.time=='day'?1:0,ph:over(G)?1:0,left:r1(G.left),nt:G.nT,
    e:G.ents.filter(e=>!unseen(e)).map(e=>tuple(G,e)).sort((a,b)=>a[0]-b[0]), // by random id, as the order itself would give a returning thief away
    r:G.players.map(p=>{const k=p.left?4:p.role=='sergeant'?1:p.prison?5:p.locked?2:p.known?3:0;return k==1||((k==2||k==5)&&G.jail)?[p.pid,p.name,k,p.e.id]:[p.pid,p.name,k]})};
  const tp=G.loot.filter(l=>l.tape).map(l=>l.id),sh=G.loot.filter(l=>!l.tape&&l.shutT>G.t).map(l=>[l.id,Math.ceil(l.shutT-G.t)]);if(tp.length)o.tp=tp;if(sh.length)o.sh=sh;if(G.power)o.pw=[G.power.on?1:0,Math.ceil(G.power.t),Math.ceil(G.power.cool)];
  if(w.length)o.wt=w;const cy=G.players.filter(p=>p.load&&!p.pin).map(p=>{const v=p.load,w=Math.round(v.wig*100);return[p.e.id,v.e.id,...(squirming(G,v)?[w,1]:w?[w]:[])]});if(cy.length)o.cy=cy;const tw=G.players.filter(p=>p.e.fly).map(p=>[p.e.id,Math.round(Math.min(1,p.e.stT/JAIL.fly)*100)]);if(tw.length)o.tw=tw;if(G.jail&&(G.jailT>G.t||G.players.some(p=>p.hold&&(p.hold.type=='throw'||p.hold.type=='free'))))o.jo=1;if(G.last!==null)o.la=Math.max(0,Math.ceil(G.last-G.t));if(G.stalls.length)o.sl=G.stalls.reduce((n,c,i)=>n|(c.e?1<<i:0),0);return o}
// Behind a shut door only you can still see yourself.
const withSelf=(G,p,o)=>{if(p.e.stall!==null)o.me.se=tuple(G,p.e);return o};
function snapshot(G){const s={};G.players.forEach((p,i)=>{s[i]=withSelf(G,p,{me:secret(G,p)}).me});const o=common(G);o.sec=G.players.map((p,i)=>[p.pid,s[i]]);if(over(G))o.res=score(G);return o}
// Built from a list of allowed fields, so anything added to the snapshot later stays private until it is listed here.
function viewFor(G,pid,c,have){let s=G;if(G&&G.ents){const p=who(G,pid);if(!p)return null;const o=c?{...c}:common(G);o.me=secret(G,p,have);if(over(G))o.res=score(G);return withSelf(G,p,o)}
  const m=s&&s.sec&&s.sec.find(q=>q[0]===pid);if(!m)return null;const o={};for(const k of ['v','n','lv','dy','ph','left','nt','e','r','tp','sh','pw','wt','cy','tw','jo','la','sl'])if(s[k]!==undefined)o[k]=s[k];o.me=m[1];if(s.ph&&s.res)o.res=s.res;return o}

// ---------- on the client ----------
const LABEL={nokey:'You need the key',chute:'Throw it down',slide:'Slide out',swap:'Swap clothes',snatch:'Snatch the key',key:'Take a new key',power:'Cut the power',throw:'Throw them in',jail:'Break out',desk:'Watch the cameras',steal:'Take it',paint:'Hang a copy',stash:'Drop it in the basket',escape:'Climb the rope',free:'Let your friend out',pick:'Pick the lock',search:'Search the basket',photo:'Take a photo',sketch:'Sketch it',cut:'Swap it',stall:'Shut the door',van:'Throw it in',eat:'Buy a snack',knock:'Knock',inspect:'Inspect it',pose:'Pose'};
function picks(seed,a){const Q=MH.art&&MH.art.copyShapes?MH.art.copyShapes(seed):null,A=Q&&Q.answers,low=c=>String(c).toLowerCase();
  if(Q)a=(a||[]).map(k=>{if(typeof k!='string')return k;const i=Q.pots.findIndex(c=>low(c)===low(k));return i<0?null:i}); // the games hand over colours
  return(a||[]).slice(0,5).map((k,i)=>typeof k!='number'?'-':A?'cxyz'[(k-A[i]+8)%4]:'c').join('')}
function unpick(seed,s){const A=MH.art&&MH.art.copyShapes?MH.art.copyShapes(seed).answers:null;return[...s].map((c,i)=>c=='-'?null:((A?A[i]:0)+'cxyz'.indexOf(c))%4)}
// view = {chutes:[{x,z,dx,dz,n,y}] the garbage hatches: (x,z) the floor in front, (dx,dz) from the wall into the room, n the room (the same list as W.chutes),
//   W (level geometry and loot for MH.world), level, time ('day' or 'night'), left, over, results, thieves,
//   ents:[{id,x,z,y,a,st (name of the pose),stage,who (id in MH.CAST),hue 0..3,sgt,tote,food (a snack in hand),cuffs (paws in handcuffs: carried, thrown and jailed),speed,air (height of a jump, not part of y),st 'hostage': a visitor led by a thief, 'wrapped': one in toilet paper, name (Sergeants, and thieves over a shoulder or behind bars), carry: id of the thief over this Sergeant's shoulder|null, wig: 0..1, how far that thief has wiggled free (on both of them)}],
//   roster:[{pid,name,kind:'?'|'sergeant'|'locked'|'prison'|'thief'|'left',eid (0 unless a Sergeant or locked)}], loot:[{id,k,...,look:'real'|'empty'|'fake',fake:{score,picks,tilt,draw (only a player's own drawing),clay (a clone)}|null,tilt,left (a note instead),tape,shut (seconds),back (thieves only)}],
//   alerts:[{x,z,r,t}] (guards only), power:{x,z,y,a,on,t,cool}|null,
//   baskets, cup (on the main maps the spot outside the cell door), jail:{x,z,y,w,d,dx,dz}|null, last: seconds of the last chance when all thieves are inside|null, van:{x,z,y,n pieces inside as far as you know}|null, stalls:[{x,z,dx,dz,w,d,shut}], cams:[{x,z,a,n,live}], watched:[camera numbers],
//   me:{bag:[loot ids],photo:loot id|null,sketch:{id,score,picks,tilt,draw}|null,stall:number|null,queue:seconds a Sergeant may still keep the last free cubicle|null,phone:camera|null,held:'carried'|'jailed'|null,by: id of the guard who carries you|null,next: seconds until you may try to break out again,
//   key: a key in the pocket (a guard: on the belt),prison: no tries left (only a friend can open the door),tries: left at breaking out|null,spec: watching a friend right now,watch: id of that friend|null,friends: how many could be watched (0: hide the button),
//   host: id of your hostage|null (not in ents while you both change clothes),hostLeft: seconds until that one gets away,grab: id of the visitor you could grab now|null,swaps: 1|0 changes of clothes left,slow: what to multiply the stick with (a load, a hostage), 1 when free,load: id of the thief on your shoulder|null,loadLeft: seconds until that one gets free anyway, wig: 0..1 how far you have wiggled free, loadWig: 0..1 the same for the thief on your shoulder, loadSlow: it is slowing you down right now,desk:true when sitting in the security room (phone holds the camera there too),cd:{jump,whistle,phone} seconds left, cdMax: the length of each,role,eid,x,z,vx,vz,a,near:{type,id,label,x,z}|null,hold:{type,k 0..1}|null,job:{id,step,seed,k,ease,t}|null,...},
//   events:[{t,...}] new since the last apply}. Among them: clang {id: the hatch,x,z} for everybody, grabbed {e}, gotaway {e}, swapped {who,hue} (numbers) for that thief,
//     tied {e,who,hue} for the guard who knocked and found the visitor; both also become clues. knocked and walkedin have host:1 when a thief and a hostage were behind the door. stash has chute: the hatch it went down.
//     The arrest (big maps): whistle and busted, then me.held is 'pinned' (states pinned and cuffing) and me.job {step:'cuff'} for the guard, {step:'slip'} for the thief, both with id null and a seed.
//     The first {type:'job',step,score>=0} wins (not before 1.8 and 2.5 s; after 10 s the guard has won): cuffed {pid,by} then over the shoulder, or slipped {pid,by} and free.
//     needkey {}: that thief stood at the cell without a key (near type 'nokey': act does nothing else). gotkey {}: a guard has a key again, from the desk or from locking somebody up
function sketchOf(view,k){const o={id:k[0],score:k[1]/100,picks:unpick(view.loot[k[0]].seed,k[3]||''),tilt:(k[4]||0)/100};if(view.draws.has(k[2]))o.draw=view.draws.get(k[2]);return o}
function apply(view,s){
  view=view||{};if(!s||s.v!==1)return view;
  const time=s.dy?'day':'night';if(view.level!==s.lv||view.time!==time||!view.W){view.level=s.lv;view.time=time;view.W=hall(s.lv,time);const p=places(s.lv,view.W);view.baskets=p.baskets.map(b=>({...b,y:C.floorY(view.W,b.x,b.z)}));view.cup={...p.cup,y:C.floorY(view.W,p.cup.x,p.cup.z)};view.map=new Map();view.en=0;view.loot=view.W.loot;
    const L=view.W.L;view.stalls=view.W.stalls;view.chutes=view.W.chutes;view.jail=view.W.jail;view.van=L.van?{x:view.W.ex.x,z:view.W.ex.z,y:C.floorY(view.W,view.W.ex.x,view.W.ex.z),n:0}:null;view.eat=(L.eat||[]).map(([x,z])=>({x:x+.5,z:z+.5}));view.cams=view.W.cctv}
  const W=view.W,M=view.map,keep=new Set();if(s.n<view.n||!view.draws){view.en=0;view.draws=new Map()}view.n=s.n;view.left=s.left;view.over=!!s.ph;view.results=s.res||null;view.thieves=s.nt;W.t=roundOf(s.lv)-s.left;
  view.roster=s.r.map(q=>({pid:q[0],name:q[1],kind:['?','sergeant','locked','thief','left','prison'][q[2]],eid:q[3]||0}));
  if(W.jail)W.jail.open=!!s.jo;view.last=s.la===undefined?null:s.la;view.watched=s.wt||[];view.cams.forEach((c,i)=>{c.live=view.watched.includes(i)});view.stalls.forEach((c,i)=>{c.shut=!!((s.sl||0)>>i&1)});
  for(const q of s.me&&s.me.se?[...s.e,s.me.se]:s.e){let e=M.get(q[0]);if(!e)M.set(q[0],e={id:q[0]});keep.add(q[0]);e.x=q[1]/50;e.z=q[2]/50;e.a=q[3]/64*TAU;e.st=STN[q[4]];e.stage=q[4];e.who=WHO[q[5]];e.hue=q[6];e.sgt=!!(q[7]&1);e.tote=!!(q[7]&2);e.up=!!(q[7]&4);e.key=e.sgt?(q[7]&16?0:1):undefined;e.food=!!(q[7]&8);e.cuffs=!!(q[7]&32);e.y=C.floorY(W,e.x,e.z)+(e.up?MH.PLINTH:0);e.speed=q[8]/10;e.air=(q[9]||0)/50;const n=view.roster.find(r=>r.eid==e.id),c=(s.cy||[]).find(c=>c[0]==e.id);e.carry=c?c[1]:null;e.wig=((c||(s.cy||[]).find(c=>c[1]==e.id)||[])[2]||0)/100;const w=(s.tw||[]).find(c=>c[0]==e.id);e.k=w?w[1]/100:0;e.name=n?n.name:''}
  for(const k of M.keys())if(!keep.has(k))M.delete(k);view.ents=[...M.values()];
  const m=s.me;if(!m)return view;for(const [n,d] of m.dr||[])view.draws.set(n,d);
  view.loot.forEach((l,i)=>{const v=m.l[i];if(l.raw===v)return;l.raw=v;l.got=v==='e'||v==='n';l.left=v==='n';if(typeof v=='number'){l.look=l.state='real';l.fake=null;l.tilt=v/100}else if(v=='e'||v=='n'){l.look=l.state='empty';l.fake=null;l.tilt=0}
    else{const q=/^f(\d+?)([cxyz-]*):(-?\d+)(?:#(\d+))?$/.exec(v);l.look=l.state='fake';l.tilt=q?+q[3]/100:0;l.fake={score:q?+q[1]/10:.5,picks:q&&q[2]?unpick(l.seed,q[2]):[],tilt:l.tilt,...(isRelic(l)?{clay:true}:{})};if(q&&q[4]&&view.draws.has(+q[4]))l.fake.draw=view.draws.get(+q[4])}});
  view.loot.forEach(l=>{l.tape=!!(s.tp&&s.tp.includes(l.id));const h=s.sh&&s.sh.find(q=>q[0]==l.id);l.shut=h?h[1]:0;l.back=!!(m.bk&&m.bk.includes(l.id))});
  view.alerts=(m.al||[]).map(q=>({x:q[0],z:q[1],r:q[2],t:q[3]}));if(W.elec&&s.pw)Object.assign(W.elec,{on:!!s.pw[0],t:s.pw[1],cool:s.pw[2]});view.power=W.elec;
  const at=n=>{if(!n)return null;const [type,id]=n,o=type=='search'||type=='stash'?view.baskets[id]||view.baskets.slice().sort((a,b)=>dist(a,m)-dist(b,m))[0]:type=='free'||type=='nokey'||type=='pick'?view.cup:type=='escape'?W.ex:type=='van'?view.van:type=='stall'||type=='knock'||type=='swap'?view.stalls[id]:type=='chute'||type=='slide'?view.chutes[id]:type=='sketch'?m:type=='throw'||type=='jail'?view.cup:type=='desk'||type=='key'?W.desk:type=='power'?W.elec:type=='snatch'?M.get(id)||m:type=='eat'?view.eat.slice().sort((a,b)=>dist(a,m)-dist(b,m))[0]:type=='pose'?W.plinths.slice().sort((a,b)=>dist(a,m)-dist(b,m))[0]:view.loot[id];return{type,id,label:type=='van'&&id==1?'Drive off':type=='stall'&&m.sa!==undefined?'Open the door':type=='desk'&&m.dk?'Get up':type=='power'&&m.r=='sergeant'?'Fix the power':LABEL[type],x:o.x,z:o.z,y:o.y}};
  if(view.van&&m.vn!==undefined)view.van.n=W.vanN=m.vn;
  const cy=i=>(s.cy||[]).find(c=>c[i]==m.e)||[];
  const j=m.j;view.me={role:m.r,eid:m.e,seq:m.q,x:m.x,z:m.z,y:C.floorY(W,m.x,m.z),vx:m.vx,vz:m.vz,a:m.a,air:m.air?m.air[0]/1000:0,vy:m.air?m.air[1]/100:0,over:!!m.ov,near:at(m.n),hold:m.h?{type:m.h[0],k:m.h[1]/100}:null,stun:m.su||0,cool:m.cd||0,cd:{jump:0,whistle:m.r=='sergeant'&&m.cd||0,phone:m.pc||0},cdMax:{jump:WAIT.jump,whistle:m.cm||WAIT.whistle,phone:WAIT.phone},
    held:[null,'carried','jailed','pinned'][m.hd||0],by:m.by===undefined?null:m.by,next:m.nx||0,key:!!m.ky,prison:!!m.pr,tries:m.ti===undefined?null:m.ti,watch:m.wa===undefined?null:m.wa,spec:m.wa!==undefined,friends:m.fr||0,host:m.ho?m.ho[0]:null,hostLeft:m.ho?m.ho[1]:0,grab:m.gr===undefined?null:m.gr,swaps:m.sw||0,slow:m.ld?JAIL.slow*(cy(0)[3]?C.WIG.slow:1):m.ho?HOST.slow:1,wig:(cy(1)[2]||0)/100,loadWig:(cy(0)[2]||0)/100,loadSlow:!!cy(0)[3],load:m.ld?m.ld[0]:null,loadLeft:m.ld?m.ld[1]:0,
    job:j&&j[0]<0?{id:null,step:j[1],seed:j[4],k:j[1],ease:0,t:j[3]}:j?{id:j[0],step:j[1],seed:view.loot[j[0]].seed,k:view.loot[j[0]].k,ease:j[2]/100,t:j[3]}:null,locked:m.lk||0,isLocked:m.lk!==undefined,
    stashed:m.quota?m.quota[0]:0,quota:m.quota?m.quota[1]:0,carry:m.c&&m.c.length?m.c[0]:null,bag:m.c||[],photo:m.ph===undefined?null:m.ph,sketch:m.sk?sketchOf(view,m.sk):null,stall:m.sa===undefined?null:m.sa,desk:!!m.dk,queue:m.qu===undefined?null:m.qu,phone:m.cam===undefined?null:m.cam,heat:(m.heat||0)/100,pins:m.pins||0,wet:m.wet||0,study:(m.sd||0)/100,rope:!!m.rope,states:m.s||'',team:(m.team||[]).map(q=>({pid:q[0],eid:q[1],state:['free','locked','out','prison'][q[2]]})),
    whistles:m.w||0,checks:m.ck||'',clues:(m.cl||[]).map(c=>({kind:c[0],value:c[0]=='who'?WHO[c[1]]:c[1]})),trails:(m.tr||[]).map(t=>{const o=[];for(let i=0;i<t.length;i+=2)o.push({x:t[i]/10,z:t[i+1]/10});return o})};
  view.events=m.ev.filter(q=>q.n>view.en);if(view.events.length)view.en=view.events[view.events.length-1].n;view.events=view.events.map(({num,...q})=>num===undefined?q:{...q,n:num});
  for(const q of view.events)if(q.t=='clang'&&q.id!==undefined)W.clang={id:q.id,t:1};return view}
MH.party={maxGuards,create,step,over,results,JAIL,HOST,CUFF,EMOTES,setBot,away,leave,LEN,input,action,near,hall,camSees,viewFor,common,snapshot,apply,move,leap,fall,picks,places,roundOf,inStall,SOLO,MAPS,STROLL,ROUND,WHO,HUES,BAL,BIG,TWEAK,CROWD,CROWDS,STATES:STN,TUNE:S};
})();
