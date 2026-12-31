// BunnyHeist: the browser's side of online play. See HOSTING.md for the server.
// Load it after core.js and party.js. Each frame call MH.net.send({mx,mz,a,sneak}) (a is the camera heading) and draw what
// MH.net.view() returns: the view from party.js, with everyone smoothed and your own bunny (view.me and its entry in
// view.ents) answering at once. While a mini-game is open send no movement. MH.net.action({type:...}) returns an id.
// action({type:'wiggle',d:-1|1}), over a guard's shoulder, returns 0 if it was too fast (10 a second) and gives no ack.
// A jump, action({type:'jump'}), shows at once: add view.me.air (and the air of every entry in view.ents) to y when drawing.
// Events: available(bool) state(text) lobby(room) start({level,time,round,me,again}) view(view) event(one of view.events)
//   lobby's room.need is how many more people are needed before a round can start (nobody plays alone, and no computer helps out)
//   ack({id,ok,why,action}) end(results or null) lost() back() slow({since}) fine({away}) closed({code,text}: not after your own leave()) error({code,text})
//   closed also when the host removed you: kick(pid) does that, for the first one in a room of friends (room.host), to anybody who came in later
//   slow: no news from the server for 2.5 s, or no internet at all (since: performance.now() of the last news). fine: it is back, after
//   'away' seconds. In between net.slow is true. Neither comes in a solo round; closed() also ends it. Dead lines are redialled by themselves.
// solo({level,time,who,name,role:'sergeant'}) -> bool plays a round on this device, with no network: same events, same calls. net.local is
// true from then until leave() (or until you go online), pause(on) stops it, a hidden tab stops it too, and run(seconds) is for tests.
// state: off connecting online lobby play reconnecting. After a page reload, resume() goes back to the same seat.
window.MH=window.MH||{};
(function(){
'use strict';
// Unpacks the server's squeezed messages (raw DEFLATE, RFC 1951). Each one leans on the last 8 KB before it, so one unpacker serves
// one connection from its first message on. Written out here because not every phone's browser can do this without waiting.
const LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LX=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],DX=DB.map((_,i)=>i<2?0:(i>>1)-1);
const ORDER=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
function codes(len){const c=new Uint16Array(16),o=new Uint16Array(17),s=new Uint16Array(len.length);for(const l of len)c[l]++;c[0]=0;for(let i=1;i<16;i++)o[i+1]=o[i]+c[i];len.forEach((l,i)=>{if(l)s[o[l]++]=i});return{c,s}}
const span=(n,v)=>Array(n).fill(v),FL=codes([...span(144,8),...span(112,9),...span(24,7),...span(8,8)]),FD=codes(span(30,5));
function unpacker(){
  const text=new TextDecoder();let out=new Uint8Array(65536),n=0;
  return d=>{
    if(n>32768){out.copyWithin(0,n-8192,n);n=8192}
    const from=n;let p=0,hold=0,have=0;
    const bits=k=>{while(have<k){if(p>=d.length)throw Error('cut short');hold|=d[p++]<<have;have+=8}const v=hold&((1<<k)-1);hold>>>=k;have-=k;return v};
    const sym=h=>{let code=0,first=0,at=0;for(let l=1;l<16;l++){code|=bits(1);const c=h.c[l];if(code-c<first)return h.s[at+code-first];at+=c;first=first+c<<1;code<<=1}throw Error('bad code')};
    const room=k=>{if(n+k>out.length){if(n+k>4e6)throw Error('too big');const b=new Uint8Array(Math.max(out.length*2,n+k));b.set(out.subarray(0,n));out=b}};
    while(p<d.length){
      bits(1);const type=bits(2);
      if(type===0){hold=have=0;const l=d[p]|d[p+1]<<8;p+=4;if(!(p+l<=d.length))throw Error('cut short');room(l);out.set(d.subarray(p,p+l),n);n+=l;p+=l;continue}
      if(type===3)throw Error('bad block');
      let L=FL,D=FD;
      if(type===2){const nl=bits(5)+257,nd=bits(5)+1,nc=bits(4)+4,cl=span(19,0),a=[];for(let i=0;i<nc;i++)cl[ORDER[i]]=bits(3);const h=codes(cl);
        while(a.length<nl+nd){const s=sym(h);if(s<16)a.push(s);else{const v=s===16?a[a.length-1]:0;for(let r=s===16?3+bits(2):s===17?3+bits(3):11+bits(7);r--;)a.push(v)}}
        L=codes(a.slice(0,nl));D=codes(a.slice(nl,nl+nd))}
      for(;;){const s=sym(L);if(s<256){room(1);out[n++]=s;continue}if(s===256)break;const l=LB[s-257]+bits(LX[s-257]),t=sym(D),back=DB[t]+bits(DX[t]);if(!(back<=n))throw Error('bad distance');room(l);for(let i=0;i<l;i++,n++)out[n]=out[n-back]}
    }
    return text.decode(out.subarray(from,n));
  }}
const W=window,DT=1/30,TAU=Math.PI*2,KEY='dibs-seat',GIVEUP=30e3;
const now=()=>performance.now(),clamp=(v,a,b)=>v<a?a:v>b?b:v,isN=v=>typeof v==='number'&&isFinite(v);
const adiff=(a,b)=>{let d=(b-a)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d};
const r3=v=>Math.round(v*1000)/1000;

// ---------- where the server is ----------
function base(){let s=W.DIBS_SERVER,l=W.location;if(s)return String(s).replace(/^ws/i,'http').replace(/\/+(ws)?$/,'');return l&&/^https?:$/.test(l.protocol)?l.protocol+'//'+l.host:null}
let there=false,asked=null;
function probe(){ // is a game server answering? (a plain file host is not enough)
  const b=base();if(!b||typeof WebSocket==='undefined')return Promise.resolve(false);
  // Some networks lose half of all new connections, so no answer means ask again. Any answer at all settles it.
  const ask=n=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),3500+n*2000);
    return fetch(b+'/net',{cache:'no-store',signal:c.signal}).then(r=>r.ok?r.text().then(t=>{try{return JSON.parse(t)}catch{return null}}):r.status>=500?Promise.reject():null).then(j=>!!(j&&j.dibs)).finally(()=>clearTimeout(t))
      .catch(()=>n<7?new Promise(r=>{const w=()=>setTimeout(()=>net.local?w():r(),700+n*500);w()}).then(()=>ask(n+1)):false)};
  return asked=asked||ask(0).then(v=>{asked=null;if(v!==there){there=v;emit('available',v)}return v})}

// ---------- events ----------
const subs={};
function on(ev,fn){(subs[ev]=subs[ev]||[]).push(fn);return()=>{subs[ev]=subs[ev].filter(f=>f!==fn)}}
function emit(ev,x){for(const f of subs[ev]||[])try{f(x)}catch(e){setTimeout(()=>{throw e})}}
function setState(s){if(net.state!==s){net.state=s;emit('state',s)}}

// ---------- the connection ----------
const DIAL=[3500,4000,6000,8000,12000]; // how long each try may take
const QUIET=2500,DEAD=6000; // ms without news: tell the player, then hang up and dial again (the server answers a ping every second)
let heard=0,slowAt=0,looked=0;
let stopDial=null,ws=null,token=null,opening=null,wantOpen=false,lostAt=0,tries=0,retryT=0,pingT=0,actId=0,waiting=new Map();
const store=v=>{try{v?sessionStorage.setItem(KEY,v):sessionStorage.removeItem(KEY)}catch{}};
// This browser's own random number, so that a room knows somebody the host has removed. Nothing else is in it.
let dev='';const device=()=>{if(dev)return dev;const K='dibs-dev',ok=v=>/^[a-z0-9]{8,40}$/.test(v||'');try{const v=localStorage.getItem(K);if(ok(v))return dev=v}catch{}
  const b=new Uint8Array(12);try{crypto.getRandomValues(b)}catch{b.forEach((_,i)=>b[i]=Math.random()*256)}dev=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');try{localStorage.setItem(K,dev)}catch{}return dev};
const saved=()=>{try{return sessionStorage.getItem(KEY)}catch{return null}};
function raw(o){if(ws&&ws.readyState===1){ws.send(JSON.stringify(o));return true}return false}
function connect(){
  wantOpen=true;if(ws&&ws.readyState===1)return Promise.resolve(true);if(opening)return opening;
  const b=base();if(!b||typeof WebSocket==='undefined')return Promise.resolve(false);
  if(net.state==='off')setState('connecting');
  // A lost first packet can leave a connection hanging, so drop it and dial again, with more patience each time.
  // One at a time: browsers queue a second connection to the same place behind the first.
  return opening=new Promise(done=>{
    const url=b.replace(/^http/i,'ws')+'/ws?z=1';let n=0;
    const over=v=>{opening=null;stopDial=null;done(v)};
    const dial=()=>{
      let s,ok=false,t=0;const last=n===DIAL.length-1;
      const next=()=>{clearTimeout(t);s.onopen=s.onclose=null;try{s.close()}catch{}if(last){ws=s;over(false);lost(s,0);return}
        n++;t=setTimeout(dial,300);stopDial=()=>{clearTimeout(t);over(false)}};
      try{s=new WebSocket(url);s.binaryType='arraybuffer'}catch{over(false);setState('off');return}
      stopDial=()=>{clearTimeout(t);s.onopen=s.onclose=null;try{s.close()}catch{}over(false)};
      t=setTimeout(next,DIAL[n]);
      const open=unpacker();
      s.onopen=()=>{clearTimeout(t);ok=true;ws=s;tries=0;there=true;clearInterval(pingT);pingT=setInterval(()=>raw({t:'ping',c:Math.round(now())}),1000);heard=now();raw({t:'ping',c:Math.round(now())});
        if(token)raw({t:'resume',token});else setState('online');over(true)};
      s.onmessage=e=>{if(ws!==s)return;heard=now();let m;try{m=JSON.parse(typeof e.data==='string'?e.data:open(new Uint8Array(e.data)))}catch(x){if(typeof e.data!=='string')s.close();return}got(m)};
      s.onerror=()=>{};s.onclose=e=>{if(!ok)next();else lost(s,e.code,e.reason)};
    };dial()})}
function lost(s,code,why){
  if(ws!==s)return;ws=null;clearInterval(pingT);clearTimeout(retryT);
  const fin=code===4001||code===4002||code===1008||!wantOpen; // sent away on purpose: do not come back by ourselves
  if(token&&!fin){if(!lostAt){lostAt=now();emit('lost')}
    if(now()-lostAt<GIVEUP){setState('reconnecting');retryT=setTimeout(connect,Math.min(4000,400*Math.pow(1.7,tries++))*(.8+Math.random()*.4));return}}
  slowAt=0;const was=net.state;if(code!==4001)store(null);reset();setState('off');
  if(was!=='off'&&wantOpen)emit('closed',{code:code||0,text:code===4001?'You opened the game in another tab.':code===4002?'You were away for a while, so your place was given up.':'The connection was lost.'})}
// ---------- no internet ----------
const offline=()=>!!W.navigator&&W.navigator.onLine===false;
function watch(){
  const t=now(),nap=t-looked>1500;looked=t;if(net.local||!token||!wantOpen){slowAt=0;return}
  if(nap)heard=Math.max(heard,t-1000); // we were asleep ourselves: give the news a moment to come in
  const quiet=t-heard,bad=!ws||!!lostAt||quiet>QUIET||offline();
  if(bad&&!slowAt){slowAt=Math.min(heard||t,t);emit('slow',{since:slowAt})}
  else if(!bad&&slowAt){const away=(t-slowAt)/1000;slowAt=0;emit('fine',{away})}
  if(ws&&!lostAt&&quiet>DEAD)redial()}
// The browser may take minutes to notice a dead line, so we do not wait for it.
function redial(){const s=ws;if(!s)return;s.onopen=s.onmessage=s.onclose=null;lost(s,0);try{s.close()}catch{}}
function online(){ // the internet is back: do not wait for the next try
  if(net.local||!token||!wantOpen)return;
  if(ws){if(now()-heard>1000)redial();else return}
  clearTimeout(retryT);tries=0;if(stopDial)stopDial();connect()}
if(W.addEventListener){W.addEventListener('online',online);W.addEventListener('offline',watch)}
setInterval(watch,250);
function reset(){slowAt=0;token=null;lostAt=0;tries=0;net.code=null;net.me=null;net.room=null;stopRound()}
function hangUp(){wantOpen=false;if(stopDial)stopDial();clearTimeout(retryT);const s=ws;if(s){s.close(1000);lost(s,1000)}else{store(null);reset();setState('off')}}
async function enter(m){
  if(net.local)endSolo();
  if(net.code)return emit('error',{code:'inroom',text:'You are already in a room.'});
  if(!await connect())return net.local?0:emit('error',{code:'offline',text:'Could not reach the game server.'});raw({...m,dev:device()})}
function got(m){switch(m.t){
  case'joined':heard=now();token=m.token;store(token);net.code=m.code;net.me=m.pid;if(lostAt){lostAt=0;emit('back')}break;
  case'lobby':net.room=m;if(round&&m.state==='lobby'){stopRound();emit('end',null)} // it finished while we were cut off
    if(m.state==='lobby'||!round)setState('lobby');emit('lobby',m);break;
  case'start':startRound(m);break;
  case'v':if(round&&m.r===round.r)snap(m);break;
  case'ack':{const a=waiting.get(m.id);waiting.delete(m.id);if(a)emit('ack',{id:m.id,ok:!!m.ok,why:m.why,action:a});break}
  case'end':stopRound();setState('lobby');emit('end',m.results);break;
  case'left':if(m.why==='kicked'&&net.code){store(null);reset();setState('online');emit('closed',{code:0,text:'The host removed you from the room.'})}break; // the line stays, so another room is one tap away
  case'pong':{const r=now()-m.c;if(r>=0&&r<6e4)net.ping=Math.round(net.ping?net.ping*.7+r*.3:r);break}
  case'err':if(m.code==='gone'){store(null);reset();setState('online');emit('closed',{code:0,text:m.text})}else emit('error',{code:m.code,text:m.text});break}}

// ---------- a round ----------
let round=null,hits=[];
function startRound(m){
  const keep=m.again&&round&&round.r===m.r?round:null; // a dropped connection came back
  round=keep||{r:m.r,level:m.level,time:m.time,hop:0,hopId:0,oy:0,view:null,pend:[],hist:new Map(),seq:0,own:null,prev:null,ox:0,oz:0,inp:{mx:0,mz:0,a:0,sneak:false},acc:0,rate:1,last:now(),
    base:null,G:m.G||null,n:0,paused:false,late:[],clock:null,cl:now(),stats:{snaps:0,fix:0,jumps:0,worst:0}};
  if(m.G)round.have=new Set();round.seq=Math.max(round.seq,m.seq||0);round.last=now();actId=Math.max(actId,m.act||0);
  if(keep){for(const [id,a] of waiting)raw({t:'act',r:round.r,id,a})}
  else{actId=m.act||0;waiting.clear()}
  setState('play');if(!keep)emit('start',{level:m.level,time:m.time||'night',round:m.r,me:net.me,again:!!m.again})}
function stopRound(){round=null;waiting.clear()}
const P=()=>MH.party||{};
// The view is what party.js apply() makes: ents (every bunny on the floor), me (your own state) and W (the building).
const self=v=>v.ents.find(o=>o.id===v.me.eid);
function snap(m){
  const q=round,t=m.n*DT,at=now()/1000;q.stats.snaps++;
  try{q.view=P().apply(q.view||{},m.v)}catch(e){console.error(e);return}
  const v=q.view;if(!v||!v.ents||!v.me)return;
  // The server clock: the quickest arrivals tell us the offset, the slow ones how much to hold back.
  q.late.push([at,at-t]);while(q.late.length>2&&at-q.late[0][0]>3)q.late.shift();
  const s=q.late.map(e=>e[1]).sort((a,b)=>a-b);q.base=s[0];q.hold=clamp(s[Math.floor((s.length-1)*.95)]-s[0]+.105,.12,.35);
  for(const o of v.ents){if(o.id===v.me.eid)continue;let h=q.hist.get(o.id);if(!h)q.hist.set(o.id,h=[]);const l=h[h.length-1];
    if(l&&(t<=l.t||Math.hypot(o.x-l.x,o.z-l.z)>2.5||t-l.t>1))h.length=0; // teleported, or away for a while
    h.push({t,x:o.x,y:o.y,z:o.z,a:o.a,air:o.air||0,k:o.k||0});if(h.length>14)h.shift()}
  if(q.stats.snaps%60===0)for(const [k,h] of q.hist)if(t-h[h.length-1].t>2)q.hist.delete(k);
  // How full is our queue on the server? Tick a touch faster or slower to keep about two inputs there.
  q.rate=clamp(1+(2-m.q)*.02,.94,1.06);
  reconcile(q,v,m.a);emit('view',v);
  for(const e of v.events||[])emit('event',e)}
// Start from what the server says and play the inputs it has not used yet on top.
function reconcile(q,v,ack){
  const me=v.me,e=self(v),was=q.own;while(q.pend.length&&q.pend[0].seq<=ack)q.pend.shift();
  const o=q.own={x:me.x,z:me.z,a:me.a,vx:me.vx||0,vz:me.vz||0,speed:e?e.speed:0,air:me.air||0,vy:me.vy||0,over:!!me.over,st:e?e.stage:0,on:null,stall:me.stall===undefined?null:me.stall,slow:me.slow>0?me.slow:1,stuck:!!(me.isLocked||me.desk||me.stun||me.job||me.hold&&me.hold.type!=='snatch'),busy:!!(e&&e.stage)};
  if(e&&e.up){let d=1;for(const c of v.W.plinths){const k=Math.hypot(c.x-o.x,c.z-o.z);if(k<d){d=k;o.on=c}}}
  if(!was){q.prev={x:o.x,z:o.z,a:o.a,air:o.air};for(const p of q.pend)walk(q,o,p);return}
  for(const p of q.pend)walk(q,o,p);
  // Whatever is left over is hidden by sliding there, unless the game really moved us.
  const ex=o.x-was.x,ez=o.z-was.z,d=Math.hypot(ex,ez);
  if(d>1.2){q.stats.jumps++;q.ox=q.oz=q.oy=0;q.prev={x:o.x,z:o.z,a:o.a,air:o.air};return}
  if(d>.03)q.stats.fix++;q.stats.worst=Math.max(q.stats.worst,d);
  const ey=o.air-was.air;q.ox-=ex;q.oz-=ez;q.oy-=ey;q.prev.x+=ex;q.prev.z+=ez;q.prev.air+=ey;
  if(Math.abs(adiff(was.a,o.a))<.3)o.a=was.a+adiff(was.a,o.a)*.3}
function walk(q,o,i){ // the same rules as party.js: busy bunnies stay put until they walk away
  if(o.stuck){o.vx=o.vz=0;if(P().fall)P().fall(o,DT);return}
  if(i.jump&&P().leap(o))o.busy=false;
  if(o.busy&&Math.hypot(i.mx,i.mz)>.3)o.busy=false;
  P().move(q.view.W,o,o.busy?{}:o.slow<1?{...i,mx:i.mx*o.slow,mz:i.mz*o.slow}:i,DT)}
function tick(q){
  const i=q.inp,p={seq:++q.seq,mx:r3(i.mx),mz:r3(i.mz),a:r3(i.a),sneak:i.sneak,jump:false},o=q.own;
  // A jump travels with the movement, so that both sides take off on the same step. Pressed just before landing, it waits for the ground.
  if(q.hop){const can=o&&(ws||q.G)&&!o.stuck&&o.st!==4&&o.stall===null;if(can&&!(o.air>0||o.vy)){p.jump=true;q.hop=0;emit('ack',{id:q.hopId,ok:true,action:{type:'jump'}})}
    else if(!can||now()-q.hop>150){q.hop=0;emit('ack',{id:q.hopId,ok:false,action:{type:'jump'}})}}
  if(!q.G)raw({t:'in',r:q.r,s:p.seq,x:p.mx,z:p.mz,a:p.a,k:(p.sneak?1:0)|(p.jump?2:0)});
  if(!o||!(ws&&!slowAt||q.G))return; // no walking on alone when nobody hears us
  q.prev={x:o.x,z:o.z,a:o.a,air:o.air};walk(q,o,p);q.pend.push(p);if(q.pend.length>90)q.pend.shift();if(q.G)hostStep(q,p)}
const still=q=>!!q.G&&(q.paused||!!(W.document&&W.document.hidden));
function pump(){const q=round;if(!q)return;const t=now();if(still(q)){q.last=t;return}q.acc+=Math.min(.25,(t-q.last)/1000)*q.rate;q.last=t;turns(q)}
function turns(q){while(round===q&&q.acc>=DT){q.acc-=DT;tick(q)}}
setInterval(pump,16); // keeps going when frames are slow
// ---------- a round on this device: we are the server too ----------
let rounds=0;
function solo(o){
  o=o||{};if(net.code){emit('error',{code:'inroom',text:'You are already in a room.'});return false}
  if(!P().create||!P().viewFor)return false;
  if(ws||opening)hangUp();
  const G=P().create({level:o.level,time:o.time,seed:o.seed,solo:true,players:[{pid:'p1',name:String(o.name||'').trim().slice(0,16)||'Bunny',who:o.who,want:o.role||'sergeant'}]});
  net.local=true;net.me='p1';net.ping=0;stopRound();startRound({r:++rounds,level:G.level,time:G.time,G});if(round&&round.G===G)hostView(round);return true}
function endSolo(){net.local=false;net.me=null;stopRound();setState('off')}
function hostView(q){snap({n:q.n,a:q.seq,q:2,v:P().viewFor(q.G,net.me,undefined,q.have)})}
function hostStep(q,p){
  const G=q.G;if(p.jump)P().action(G,net.me,{type:'jump'});P().input(G,net.me,p);P().step(G,DT);q.n++;const end=P().over(G);
  if(end||q.n%2===0)hostView(q);
  if(end&&round===q){const res=P().results(G);stopRound();setState('lobby');emit('end',res)}}
// ---------- what to draw right now ----------
function view(){
  const q=round;if(!q||!q.view||!q.view.me)return null;pump();
  const t=now(),dt=still(q)?0:Math.min(.25,(t-q.cl)/1000);q.cl=t;
  const goal=t/1000-q.base-q.hold;
  if(q.G)q.clock=(q.n-2)*DT+q.acc; // nothing on the way, so nothing to wait for
  else if(q.clock===null||Math.abs(goal-q.clock)>.5)q.clock=goal;else{q.clock+=dt;q.clock+=clamp(goal-q.clock,-dt*.12,dt*.12)}
  const v=q.view,me=v.me,c=q.clock;
  for(const o of v.ents){if(o.id===me.eid)continue;const h=q.hist.get(o.id);if(!h||!h.length)continue;let i=h.length-1;while(i>0&&h[i].t>c)i--;
    let g=h[i],d=h[i+1],f=0;
    if(d)f=clamp((c-g.t)/(d.t-g.t),0,1);else if(i>0&&c>g.t){d=g;g=h[i-1];f=1+Math.min(.12,c-d.t)/(d.t-g.t)} // late news: carry on a little
    if(!d){o.x=g.x;o.z=g.z;o.y=g.y;o.a=g.a;o.air=g.air;o.k=g.k;continue}
    const k=Math.min(1,f);o.x=g.x+(d.x-g.x)*f;o.z=g.z+(d.z-g.z)*f;o.y=g.y+(d.y-g.y)*k;o.air=g.air+(d.air-g.air)*k;o.a=g.a+adiff(g.a,d.a)*k;o.k=d.k<g.k?d.k:g.k+(d.k-g.k)*k}
  if(q.own){const o=q.own,p=q.prev,f=clamp(q.acc/DT,0,1),k=Math.exp(-dt*12),e=self(v);q.ox*=k;q.oz*=k;q.oy*=k;
    me.x=p.x+(o.x-p.x)*f+q.ox;me.z=p.z+(o.z-p.z)*f+q.oz;me.a=p.a+adiff(p.a,o.a)*f;me.y=MH.core.floorY(v.W,me.x,me.z);{const y0=MH.core.floorY(v.W,p.x,p.z),y1=MH.core.floorY(v.W,o.x,o.z);me.air=o.air>0||p.air>0?Math.max(0,y0+p.air+(y1+o.air-y0-p.air)*f+q.oy-me.y):Math.max(0,q.oy)} // the height above the floor below: no jerk where the floor drops
    if(me.air<.004)me.air=0;if(me.cd){me.cd.whistle=Math.max(0,me.cd.whistle-dt);me.cd.phone=Math.max(0,me.cd.phone-dt)} // so that buttons refill evenly
    
    if(e){e.air=me.air;e.x=me.x;e.z=me.z;e.a=me.a;e.speed=o.speed;e.y=me.y+(o.on?MH.PLINTH:0);if(!o.busy&&!o.stuck&&e.stage&&o.speed>.3){e.stage=0;e.st='idle'}}}
  // Whoever is over a shoulder is exactly where that shoulder is.
  for(const g of v.ents)if(g.carry!==null&&g.carry!==undefined){const o=v.ents.find(o=>o.id===g.carry);if(o){o.x=g.x;o.z=g.z;o.y=g.y;o.a=g.a;o.air=g.air;if(o.id===me.eid){me.x=g.x;me.z=g.z;me.y=g.y;me.air=g.air}}}
  {const e=self(v);if(e&&e.st==='thrown')e.k=Math.min(1,e.k+dt/P().JAIL.fly)}
  return v}

// ---------- the public face ----------
const net=MH.net={state:'off',local:false,code:null,me:null,ping:0,room:null,
  available:()=>there,probe,connect,on,view,
  quick:(name,who)=>enter({t:'quick',name,who}),
  create:(name,who)=>enter({t:'create',name,who}),
  join:(code,name,who)=>enter({t:'join',code:String(code||''),name,who}),
  canResume:()=>!!saved(),
  solo,
  pause(on){if(round&&round.G){pump();round.paused=!!on}},
  run(s){const q=round;if(q&&q.G&&s>0){q.acc+=s;turns(q)}},
  resume(){if(net.local)endSolo();token=saved();if(!token)return Promise.resolve(false);if(ws&&ws.readyState===1){raw({t:'resume',token});return Promise.resolve(true)}return connect()},
  ready:b=>{raw({t:'ready',b:!!b})},
  set:o=>{raw(Object.assign({},o,{t:'set'}))}, // {name}, {role:'thief'|'sergeant'|null}, {pick:bool} (the first one in a room of friends only) in the lobby, or while you wait for a running round to end
  kick(pid){raw({t:'kick',pid:String(pid)})},
  leave(){if(net.local)return endSolo();raw({t:'leave'});hangUp()},
  send(i){const q=round;if(!q||!i)return;let mx=+i.mx||0,mz=+i.mz||0;const l=Math.hypot(mx,mz);if(l>1){mx/=l;mz/=l}q.inp={mx,mz,a:isN(i.a)?clamp(adiff(0,i.a),-4,4):0,sneak:!!i.sneak};pump()},
  action(a){if(!round||!a)return 0;
    if(a.type==='wiggle'){const q=round,t=now();if(hits.length>9&&t-hits[0]<1000)return 0;hits.push(t);if(hits.length>10)hits.shift(); // a little more than the 9 that count, no ack, and never sent again after a lost line
      const id=++actId;if(q.G)return !q.paused&&P().action(q.G,net.me,a)?id:0;return raw({t:'act',r:q.r,id,a})?id:0}if(a.type==='jump'&&P().leap&&!(round.view&&round.view.me&&round.view.me.desk)){round.hop=now();return round.hopId=++actId}
    const id=++actId,q=round;if(q.G){const ok=!q.paused&&P().action(q.G,net.me,a)!==false;setTimeout(()=>{if(round===q)emit('ack',{id,ok,action:a})});return id}
    waiting.set(id,a);raw({t:'act',r:round.r,id,a});return id},
  get slow(){return!!slowAt},
  debug:()=>round};
probe();
})();
