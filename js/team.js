// BunnyHeist: online play on screen. The rules live in party.js, the connection in net.js; this file holds the
// screens (join, room, results), the bunnies and props of a live match, and what the player is told while it runs.
// main.js owns the camera and the mini-games and calls: init(host), tick(), act(), first(), second(), pause(), hud().
window.MH=window.MH||{};
(()=>{
if(!MH.net||!MH.party||!MH.ui||!MH.actors)return;
const N=MH.net,P=MH.party,U=MH.ui,C=MH.core,K=U.kit,TAU=Math.PI*2,ic=K.ic,esc=K.esc;
const HUE=[['teal','#1fb5a9'],['coral','#e2705c'],['yellow','#ffd36b'],['blue','#5f86c9']];
const ROLE={thief:'Thief',sergeant:'Sergeant'};
const LOT='Roles are random: Thief or Sergeant. Thieves get a random disguise, so nobody can guess who is who.';
const hyp=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),fmt=t=>`${t/60|0}:${String(Math.ceil(t)%60).padStart(2,'0')}`,clock=t=>fmt(Math.max(0,Math.ceil(t)));
const cast=()=>MH.CAST||[],bunny=id=>cast().find(c=>c.id===id)||cast()[0]||{name:'Bunny',color:'#8d5460'};
const load=k=>{try{return localStorage.getItem(k)||''}catch{return''}},keep=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};

let H=null,screen=null,name=load('dibs-name'),code='',err='',busy=false,res=null,myRole=null,startsAt=0,note='',drawn='';
const link=/[?&]room=([a-z]{4})\b/i.exec(location.search);if(link)code=link[1].toUpperCase();

// ---------- screens ----------
const me=()=>N.room&&N.room.players.find(p=>p.pid===N.me);
function open(){screen='enter';err='';draw()}
function close(){screen=null;err='';busy=false}
const face=(who,small)=>`<span class="face${small?' sm':''}" style="background:${esc(bunny(who).color)}">${K.face?K.face(who):ic('ears')}</span>`;
function draw(){
  if(!screen)return;const html=screen==='enter'?enterHTML():screen==='room'?roomHTML():resultHTML();if(!html)return;
  const title=screen==='enter'?'Play with friends':screen==='room'?(N.room.pub?'Public room':'Your room'):resTitle(),key=screen+title+html;if(key===drawn&&document.querySelector('#ui .team'))return;
  const a=document.activeElement,f=a&&a.closest&&a.closest('#ui .team')&&(a.id?'#'+a.id:a.dataset.m?`[data-m="${a.dataset.m}"]${a.dataset.v?`[data-v="${a.dataset.v}"]`:''}`:''),ui=document.getElementById('ui'),same=drawn.startsWith(screen)&&!!ui.querySelector('.team'),y=same?ui.scrollTop:0;
  drawn=key;K.dialog(title,`<div class="team">${html}</div>`,!!f,same);tick1();const e=f&&ui.querySelector(f);if(e){e.focus({preventScroll:true});if(e.setSelectionRange)e.setSelectionRange(99,99)}ui.scrollTop=y;
  for(const i of ui.querySelectorAll('.team input'))i.oninput=()=>{if(i.id==='tmName'){name=i.value;keep('dibs-name',name)}else{const v=i.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);if(v!==i.value)i.value=v;code=v}}}
const enterHTML=()=>`<p>Some visitors are thieves. Can the Sergeant spot them? 2 to 8 players, and the computer fills empty places.</p>
<label for="tmName">Your name</label><input id="tmName" maxlength="16" autocomplete="nickname" placeholder="Bunny" value="${esc(name)}">
${err?`<p class="err" role="alert">${esc(err)}</p>`:''}
<div class="join"><div><label for="tmCode">Room code</label><input id="tmCode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD" value="${esc(code)}"></div><button data-m="join" class="${code?'go':''}" ${busy?'disabled':''}>Join</button></div>
<div class="row"><button data-m="create" class="${code?'':'go'}" ${busy?'disabled':''}>Make a room</button><button data-m="quick" ${busy?'disabled':''}>Play with anyone</button><button data-m="close">Back</button></div>`;
function roomHTML(){const r=N.room,m=me();if(!r||!m)return'';const others=r.players.length>1;
  return`${err?`<p class="err" role="alert">${esc(err)}</p>`:''}<div class="code"><b aria-label="Room code ${r.code.split('').join(' ')}">${esc(r.code)}</b><button data-m="share">${note||'Share link'}</button></div>
<ul class="who">${r.players.map(p=>`<li class="${p.ready?'on':''}">${face(p.who,1)}<b>${esc(p.name)}${p.pid===N.me?' (you)':''}</b><small>${!p.on?'Away':p.playing?'Playing':p.ready?'Ready':'Getting ready'}</small></li>`).join('')}</ul>
<div class="pick"><span id="tmB">Your bunny</span><div role="group" aria-labelledby="tmB">${cast().map(c=>`<button data-m="who" data-v="${c.id}" aria-pressed="${c.id===m.who}" aria-label="${esc(c.name)}">${face(c.id,1)}</button>`).join('')}</div></div>

<p>${LOT}</p>
<p aria-live="polite">${r.state==='play'?'A round is running. You join the next one.':startsAt?`Doors open in <b id="tmLeft"></b>`:m.ready?'Waiting for everyone to be ready.':others?'The round starts when everyone is ready.':'Share the code, or start now with computer players.'}</p>
<div class="row"><button data-m="ready" class="go">${m.ready?'Not ready yet':'I am ready'}</button><button data-m="leave">Leave room</button>${K.fullBtn()}</div>`}
function tick1(){const e=screen==='room'&&document.getElementById('tmLeft');if(e){const s=String(Math.max(0,Math.ceil((startsAt-performance.now())/1000)));if(e.textContent!==s)e.textContent=s}} // only the number changes, so a tap is never lost

const resTitle=()=>!res?'The round is over':res.winner==='thieves'?'The thieves got away':'The Sergeants kept the art';
function resultHTML(){if(!res)return`<p>You were away when it finished.</p><div class="row"><button data-m="room" class="go">Back to the room</button><button data-m="leave">Leave room</button></div>`;
  const mine=res.players.find(p=>p.pid===N.me),why={escape:`They threw ${res.stashed} points of loot in the van and drove off. They needed ${res.quota}.`,locked:'Every thief ended up in the broom cupboard.',time:`Closing time. ${res.stashed} of ${res.quota} points of loot made it to the van.`}[res.why]||'';
  const fun=new Map((MH.fun&&MH.fun.awards?MH.fun.awards(res):[]).map(a=>[a.pid,a])),did=p=>fun.has(p.pid)?`<span class="aw">${esc(fun.get(p.pid).title)}</span><small>${esc(fun.get(p.pid).why)}</small>`:'<small>'+(p.role==='thief'?`${p.stole} taken, ${p.caught?`caught ${p.caught===1?'once':p.caught+' times'}`:'never caught'}`:`${p.right} caught, ${p.found} ${p.found===1?'copy':'copies'} found`)+'</small>';
  return`<p>${mine?`<b>${mine.won?'You won':'You lost'} as ${ROLE[mine.role]}.</b> `:''}${why}</p><ul class="who res">${res.players.slice().sort((a,b)=>(a.role<b.role?1:-1)).map(p=>`<li class="${p.won?'on':''}"><i class="r ${p.role}">${ROLE[p.role]}</i><b>${esc(p.name)}${p.pid===N.me?' (you)':''}</b>${did(p)}</li>`).join('')}</ul>
<div class="row"><button data-m="room" class="go">Back to the room</button><button data-m="leave">Leave room</button></div>`}
async function go(kind){if(busy)return;if(kind==='join'&&code.length!==4){err='A room code has four letters.';return draw()}
  busy=true;err='';draw();const n=name.trim()||'Bunny',w=H.who();
  try{await(kind==='join'?N.join(code,n,w):N[kind](n,w))}finally{busy=false;if(screen==='enter')draw()}}
function share(){const url=location.origin+location.pathname+'?room='+N.code,done=()=>{note='Copied';draw();setTimeout(()=>{note='';if(screen==='room')draw()},1800)};
  if(navigator.share&&K.touch)navigator.share({title:'BunnyHeist',text:'Join my room: '+N.code,url}).catch(()=>{});
  else if(navigator.clipboard)navigator.clipboard.writeText(url).then(done,()=>{err='Copying was blocked. Tell your friends the code instead.';draw()});else{err='Tell your friends the code: '+N.code;draw()}}
function click(m,b){const v=b.dataset.v;err=m==='share'?err:'';
  if(m==='open')open();else if(m==='close'){close();H.menu()}else if(m==='create'||m==='quick'||m==='join')go(m);
  else if(m==='share')share();else if(m==='who'){H.pick(v);N.set({who:v})}
  else if(m==='ready'){const p=me();if(p){H.fill();N.ready(!p.ready)}}
  else if(m==='room'){H.menu();screen='room';drawn='';draw()}
  else if(m==='leave'){close();N.leave();H.menu()}
  else if(m==='resume')H.resume()}
function back(){if(H.live()){pause();return true}if(!screen)return false;drawn='';draw();return true}
function pause(){K.dialog('The museum carries on',`<p>This is a live round, so nobody waits. You are ${view&&view.me?'a <b>'+ROLE[view.me.role]+'</b>':'playing'}.</p><div class="row"><button class="go" data-m="resume">Back to the round</button><button data-m="leave">Leave the round</button>${K.fullBtn()}</div>${controls()}`)}
function controls(){const r=view&&view.me?view.me.role:'thief',t=K.touch,k=s=>`<kbd class="${t?'b':''}">${s}</kbd>`,A=t?'Act':'E',one=r==='sergeant'?['Whistle at the marked bunny','Whistle']:['Do what visitors do','Blend'];
  const L=[[t?k('Stick'):k('W')+k('A')+k('S')+k('D'),'Stroll, like a visitor'],[k(t?'Run':'Shift'),'Run. Visitors never do'],[k(t?'Jump':'Space'),'Jump. Visitors never do that either'],[k(A),r==='sergeant'?'Inspect art or knock on a cubicle':'Steal, photo, sketch, swap, throw, free'],[k(t?one[1]:'F'),one[0]]];if(r==='sergeant')L.push([k(t?'Cameras':'C'),'Watch any room on your phone']);if(!t)L.push([k('X'),'Back out of a stealing game']);
  return`<dl class="ctl">${L.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`}

// ---------- a live round ----------
let view=null,W=null,rig=null,sent=null,mark=null,tip='',tipT=0,tipKey='',introT=0,lostMsg='',lastSay=0,wasWet=0;
const ent=()=>view.ents.find(e=>e.id===view.me.eid),pname=pid=>pid===N.me?'You':((view.roster.find(r=>r.pid===pid)||{}).name||'Someone');
function begin(v){ // the first view of a round is here: build the place
  view=v;W=v.W;sent=null;mark=null;tip=tipKey='';tipT=0;introT=7;lastSay=0;myRole=v.me.role;screen=null;drawn='';res=null;W.job=null;W.marks={dots:[],people:[],rim:[]};W.rings.length=0;W.clouds.length=0;
  shut=false;H.enter(W,v.me.a);place();K.show();hint(true)}
function place(){const m=view.me,e=ent(),p=W.p;p.x=m.x;p.z=m.z;p.a=m.a;p.y=e?e.y:C.floorY(W,m.x,m.z);p.speed=e?e.speed:0;if(m.isLocked){const[sx,sz]=wall();p.x=view.cup.x-sx*.5;p.z=view.cup.z-sz*.5;if(!shut)H.face(Math.atan2(sz,sx)||0)}shut=m.isLocked;p.sneak=false;p.pose=false;p.air=m.air||0;p.vy=m.vy||0;p.bag=m.bag;p.stall=m.stall===null?null:view.stalls[m.stall]||null;W.photo=m.photo;W.sketch=m.sketch;W.rope=m.role==='thief'&&m.rope}
let shut=false; // locked in: watch the cupboard from outside
const wall=()=>[[1,0],[-1,0],[0,1],[0,-1]].find(([x,z])=>C.solid(W,Math.floor(view.cup.x)+x,Math.floor(view.cup.z)+z))||[1,0];
const LOOKS={idle:null,sit:'sit'};
function makeRig(){ // every bunny in the building, plus baskets, cupboard and paint prints
  const T=THREE,group=new T.Group(),figs=new Map(),junk=[],own=o=>{junk.push(o);return o},f=(x,z)=>C.floorY(W,x,z);
  const std=(c,o)=>own(new T.MeshStandardMaterial(Object.assign({color:MH.col(c),roughness:.8},o))),add=(g,m,p,x,y,z)=>{const q=new T.Mesh(own(g),m);q.position.set(x,y,z);q.castShadow=q.receiveShadow=true;p.add(q);return q};
  const cane=std('#c98f52'),dark=std('#8a5a2c'),linen=std('#fff0d8'),ring=own(new T.MeshBasicMaterial({color:MH.col('#2fd0c4'),transparent:true,opacity:.6,depthWrite:false})),halos=[];
  for(const b of view.baskets){const g=new T.Group();g.position.set(b.x,b.y,b.z);group.add(g);
    add(new T.CylinderGeometry(.38,.29,.46,20,1),cane,g,0,.23,0);for(const y of [.08,.24,.45]){const r=add(new T.TorusGeometry(.30+y*.2,.026,8,28),dark,g,0,y,0);r.rotation.x=Math.PI/2}
    for(let i=0;i<5;i++){const s=add(new T.SphereGeometry(.17,12,8),linen,g,Math.cos(i*1.26)*.16,.47,Math.sin(i*1.26)*.16);s.scale.set(1,.55,1)}
    const h=new T.Mesh(own(new T.RingGeometry(.5,.62,36)),ring);h.rotation.x=-Math.PI/2;h.position.y=.03;g.add(h);halos.push(h)}
  const c=view.cup,cup=new T.Group(),side=wall();cup.position.set(c.x+side[0]*.22,c.y,c.z+side[1]*.22);cup.rotation.y=Math.atan2(-side[0],-side[1]);group.add(cup);
  const wood=std('#8f3a35'),trim=std('#d9a441',{metalness:.3,roughness:.45});add(new T.BoxGeometry(1,2.1,.46),wood,cup,0,1.05,0);add(new T.BoxGeometry(1.1,.1,.54),trim,cup,0,2.14,0);add(new T.BoxGeometry(1.1,.1,.54),trim,cup,0,.05,0);add(new T.BoxGeometry(.03,1.9,.02),trim,cup,0,1.05,.24);
  for(const x of [-.09,.09])add(new T.SphereGeometry(.035,10,8),trim,cup,x,1.05,.26);
  const cv=document.createElement('canvas');cv.width=256;cv.height=64;const q=cv.getContext('2d');q.fillStyle='#fbeee3';q.fillRect(0,0,256,64);q.fillStyle='#2b0a16';q.font='800 40px Figtree,system-ui,sans-serif';q.textAlign='center';q.textBaseline='middle';q.fillText('BROOMS',128,34);const tx=own(new T.CanvasTexture(cv));tx.encoding=T.sRGBEncoding;add(new T.PlaneGeometry(.56,.14),own(new T.MeshStandardMaterial({map:tx,roughness:.8})),cup,0,1.72,.236);
  const pawG=own(new T.CircleGeometry(.1,12)),pawM=own(new T.MeshBasicMaterial({color:MH.col('#2fd0c4'),transparent:true,opacity:.75,depthWrite:false})),paws=Array.from({length:40},()=>{const m=new T.Mesh(pawG,pawM);m.rotation.x=-Math.PI/2;m.visible=false;group.add(m);return m});
  return{group,sync(_,dt,t){
      const on=new Set();
      for(const e of view.ents){const key=e.id+'/'+e.who+'/'+e.hue+'/'+e.sgt;on.add(key);let o=figs.get(key);
        if(!o){const h=HUE[e.hue]||HUE[0];o={q:{},f:MH.actors.figure(e.sgt?'sergeant':'bunny',e.who,e.sgt?{floor:f}:{floor:f,outfit:{seed:e.who+e.hue,neck:'scarf',scarf:h[1],bag:'none'}})};figs.set(key,o);group.add(o.f.group)}
        const a=o.q;a.x=e.x;a.z=e.z;a.y=e.y;a.a=e.a;a.speed=e.speed;a.act=e.st in LOOKS?LOOKS[e.st]:e.st;a.pose=e.st==='pose';a.own=e.id===view.me.eid;a.air=e.air;a.food=e.food;a.carry=e.tote;o.f.sync(a,dt,t)}
      for(const [k,o] of figs)if(!on.has(k)){group.remove(o.f.group);o.f.dispose();figs.delete(k)}
      const thief=view.me.role==='thief',lk=view.roster.some(r=>r.kind==='locked');for(const h of halos)h.visible=thief;ring.opacity=view.me.carry!==null?.55+.3*Math.sin(t*4):.3;
      cup.rotation.z=lk&&Math.sin(t*1.7)>.55?Math.sin(t*38)*.012:0;
      let n=0;for(const tr of view.me.trails)for(const p of tr){const m=paws[n++];if(!m)break;m.visible=true;m.position.set(p.x+(n%2?.07:-.07),f(p.x,p.z)+.025,p.z)}for(;n<paws.length;n++)paws[n].visible=false},
    dispose(){for(const o of figs.values())o.f.dispose();figs.clear();for(const j of junk)j.dispose()}}}

function tick(input,yaw,dt){ // main.js calls this every frame of a round, before it draws
  if(!view)return;const v=N.view();if(!v)return;view=v;const m=v.me,run=input.sneak,k=run?1:P.STROLL;
  const still=m.phone!==null;N.send({mx:still?0:input.mx*k,mz:still?0:input.mz*k,a:yaw,sneak:false});place();
  for(let i=W.rings.length;i--;)if((W.rings[i].t+=dt*1.3)>1)W.rings.splice(i,1);for(let i=W.clouds.length;i--;)if((W.clouds[i].t-=dt)<=0)W.clouds.splice(i,1);
  if(!m.job)sent=null; // stealing games: the server says when one starts, main.js runs it
  const key=m.job?m.job.id+m.job.step:null;
  if(!key||key===sent){if(W.job)W.job=null}
  else if(!W.job||W.job.key!==key){const j=m.job;W.job={key,id:j.id,step:j.step,seed:j.seed,ease:j.ease,at:performance.now()-j.t*1000,photo:photoQ,picks:drew.picks,tilt:drew.tilt,game:{copy:'copycat',photo:'snap',sketch:'sketch',cut:'cut'}[j.step]||(j.k==='S'?'dial':MH.games.pick(view.loot[j.id]))}}
  mark=m.role==='sergeant'&&m.whistles>0?target(yaw):null}
const QUICK={grab:2,copy:3,take:2.5,photo:1.5,sketch:5,cut:2.5};
let photoQ=1,drew={picks:[],tilt:0}; // how good the last photo was, and the last sketch, for the games that follow
function finishJob(w,score,extra){const j=w.job;if(!j)return;w.job=null;sent=j.key;const a={type:'job',step:j.step,score};
  if(j.step==='photo'&&score>=0)photoQ=score;
  if((j.step==='copy'||j.step==='sketch')&&extra){a.picks=P.picks(j.seed,extra.picks);a.tilt=extra.tilt||0;if(j.step==='sketch')drew={picks:extra.picks,tilt:a.tilt}}
  if(j.step==='cut'&&extra)a.tilt=extra.tilt||0
  const wait=score<0?0:Math.max(0,QUICK[j.step]*1000+250-(performance.now()-j.at));setTimeout(()=>N.action(a),wait)}
function cancelJob(w){if(w.job){sent=w.job.key;w.job=null;N.action({type:'cancel'})}}
const jobNoise=(w,r)=>{N.action({type:'noise',r})};

// ---------- buttons ----------
const can=(a,b)=>C.clear(W,a,b,false),faceOf=l=>l.k==='f'?{x:l.x+l.nx*.55,z:l.z+l.nz*.55}:l;
function target(yaw){let b=null,s=9;const m=view.me;for(const e of view.ents){if(e.sgt)continue;const d=hyp(e,m);if(d>2.7)continue;const q=d+1.6*Math.abs(C.adiff(yaw,Math.atan2(e.z-m.z,e.x-m.x)));if(q<s&&can(m,e)){s=q;b=e}}return b}
function blend(){const m=view.me,e=ent();if(!e)return null;if(['gaze','sit','pose','chat'].includes(e.st))return['stop','Stop'];
  if(view.loot.some(l=>hyp(faceOf(l),m)<3.2&&can(m,faceOf(l))))return['gaze','Admire'];
  if(view.ents.some(q=>q!==e&&!q.sgt&&q.speed<.3&&hyp(q,m)<2.1))return['chat','Chat'];return['sit','Sit']}
function doBlend(){const b=blend();if(b&&!view.me.isLocked)N.action({type:b[0]})}
function act(){if(view)N.action({type:'act'})}
function first(){if(!view||view.me.isLocked)return;const m=view.me;if(m.role==='thief')return doBlend();
  if(m.whistles<1)return tell('No whistles left. Find a copy to earn one back.');if(m.cool>0)return;if(!mark)return tell('Get closer to a visitor first.');N.action({type:'whistle',id:mark.id})}
function second(){}
// the Sergeant's phone: any room, from anywhere, but he stands still and sees nothing round himself
const cams=()=>W&&W.cctv||[];
function phone(){const i=view&&view.me.phone;const c=i===null||i===undefined?null:cams()[i];return c?{i,x:c.x,z:c.z,y:c.y,a:c.a,list:cams().map(q=>q.n)}:null}
let lastCam=0;
function togglePhone(){if(!view||view.me.role!=='sergeant'||W.job||!cams().length)return;const on=phone();N.action(on?{type:'phone'}:{type:'phone',cam:lastCam%cams().length})}
function nextCam(d){const p=phone();if(!p)return;lastCam=(lastCam+d+cams().length)%cams().length;N.action({type:'phone',cam:lastCam})}
function jump(){if(view&&!view.me.isLocked&&!W.job)N.action({type:'jump'})}

// ---------- news ----------
let jokes=Date.now()%997;const joke=k=>{const s=MH.fun&&MH.fun.line&&MH.fun.line(k,jokes++);if(s)tell(s)};
const sfx=n=>MH.audio.play(n),tell=t=>{U.say(t);lastSay=performance.now()};
const scarf=v=>(HUE[v]||HUE[0])[0],clueText=c=>c.kind==='hue'||c.k==='hue'?`a ${scarf(c.value??c.v)} scarf`:`the same fur as ${bunny(typeof(c.value??c.v)==='number'?P.WHO[c.value??c.v]:c.value).name}`;
function news(e){if(!view||!H.live())return;const mine=e.pid===N.me||e.by===N.me,thief=view.me.role==='thief',l=e.id!==undefined&&view.loot[e.id];
  if(e.x!==undefined&&e.r)W.rings.push({x:e.x,z:e.z,y:C.floorY(W,e.x,e.z),r:Math.min(e.r,7),t:0,loud:1});
  switch(e.t){
    case'got':sfx('take');if(mine)K.pop('good','Yoink!',l.n);else tell(`${pname(e.pid)} took ${l.n}.`);break;
    case'hung':sfx('clink');tell(e.s>=.9?'A perfect copy. Nobody will notice.':e.s>=.6?'A fair copy. It will pass at a glance.':'That copy is awful. Get well away from it.');break;
    case'whistle':sfx('spot');if(e.ok){W.clouds.push({x:e.x,y:C.floorY(W,e.x,e.z),z:e.z,t:1.6});if(mine)K.pop('good','Got one!');tell(mine?'Off to the broom cupboard.':`${pname(e.by)} caught a thief.`)}else tell(mine?'That was just a visitor. You lost a whistle.':`${pname(e.by)} whistled at an innocent visitor.`);break;
    case'busted':if(mine){K.pop('bad','Busted!','Off to the broom cupboard');sfx('lose');H.shake()}break;
    case'stash':sfx('van');if(mine)K.pop('good','Thunk!',`${e.sum} of ${view.me.quota} points`);else tell(`${mine?'In the van':pname(e.pid)+' fed the van'}! ${e.sum} of ${view.me.quota} points.`);break;
    case'van':K.pop('stamp','Enough loot!','Everybody to the van');sfx('win');tell('That is enough loot. Get in the van and drive off!');break;
    case'photo':sfx('photo');K.pop('good','Click!','Now find a cubicle');break;
    case'sketch':sfx('stamp');if(e.s<.5)joke('badsketch');else joke('sketched');break;
    case'knocked':sfx('door');tell(e.art?'Aha! Drawing in the toilet!':e.e===undefined?'Nobody in here.':'Oops. Just a visitor. Awkward.');break;
    case'walkedin':sfx('miss');H.shake();if(e.art)tell('They saw your sketch! Run!');else joke('knock');break;
    case'rope':if(e.down){sfx('win');tell('That is enough loot. One of you must climb the rope.')}else tell('Somebody is on the rope!');break;
    case'freed':sfx('door');tell(thief?'Out of the cupboard, in new clothes.':'A thief got out of the cupboard, in new clothes.');break;
    case'back':if(thief)tell('Some loot went back on show.');break;
    case'clean':sfx('click');tell('This one is genuine.');break;
    case'old':tell('Already reported.');break;
    case'found':sfx('hoo');tell(`${mine?'A copy!':pname(e.by)+' found a copy.'} Swapped ${['moments ago','within the last minute','a while ago'][e.age]}.${e.clue?` The thief wore ${clueText({k:e.clue,v:e.v})}.`.replace('wore the same','has the same'):''}`);break;
    case'searched':sfx(e.n?'take':'step');tell(e.n?`Found ${e.n} stolen ${e.n===1?'piece':'pieces'} under the laundry.`:'Nothing but laundry.');break;
    case'raid':sfx('miss');tell(`The Sergeants emptied a basket. ${e.sum} of ${view.me.quota} points left.`);break;

    case'gasp':sfx('hoo');if(!thief)tell('Somebody gasped. Is a frame empty?');break;
    case'squeak':sfx('miss')}}

// ---------- on-screen labels ----------
const VERB={steal:'to take it',paint:'to hang a copy',photo:'to take a photo',sketch:'to sketch it',cut:'to swap it',stall:'to shut the door',van:'to throw it in',eat:'to buy a snack',knock:'to knock',stash:'to drop it in the basket',escape:'to climb the rope',free:'to let your friend out',pick:'to pick the lock',search:'to search the basket',inspect:'to inspect it',pose:'to pose'};
const DOING={van:'Throwing it in',drive:'Starting the van',knock:'Knocking',stash:'Hiding it',escape:'Climbing',free:'Opening the cupboard',pick:'Picking the lock',search:'Searching',inspect:'Inspecting'};
const INTRO={thief:n=>['Thief',`Tonight you look like ${bunny((ent()||{}).who).name}. Act like a visitor, steal art and throw it in the van outside. Get ${n.quota} points, then drive off.`],sergeant:()=>['Sergeant','Thieves look like visitors. Find fake art, watch the cameras, then whistle at the thief.']};
function hint(now){ // one line of help that follows what is going on
  const m=view.me,r=m.role;let key,html,t=7;const line=(i,s)=>`<span class="k">${ic(i)}</span><p>${s}</p>`;
  if(lostMsg){key='lost';html=line('eye1',lostMsg);t=1e9}
  else if(introT>0){const[a,b]=INTRO[r](m);key='intro';html=`<div><p><b class="role">You are a ${a}</b></p><p>${b}</p></div>`;t=1e9}
  else if(m.isLocked){key='lock'+m.pins;html=line('key',m.pins?'Locked in the broom cupboard. You have one hairpin, so pick the lock.':'Locked in the broom cupboard. A teammate can let you out.');t=1e9}
  else if(r==='thief'){
    if(m.stall!==null){key='stall';html=line('door','Door shut. Nobody can see you, but a Sergeant can knock.')}
    else if(m.wet>0){key='wet';html=line('act','Wet paint on your paws. Mingle until it dries.')}
    else{key='find';html=line('eye1','Pick a piece no Sergeant can see. Admiring it first makes it easier.')}}
  else if(r==='sergeant'){
    if(m.phone!==null){key='phone';html=line('phone','You see the room, but not what is behind you.')}
    else if(m.trails.length){key='trail';html=line('act','Fresh paint prints! Follow them.')}
    else{key='patrol';html=line('eye1','Look for wonky art. Your phone can show you any room.')}}

  if(key!==tipKey){tipKey=key;tipT=t}
  K.coach(tipT>0&&!W.job?html:'',key+K.touch)}
function hud(w,v,dt){
  if(!view||w!==W)return;const m=view.me,el=K.el,r=m.role,T=K.touch,e=ent();introT-=dt;tipT-=dt;if(W.job)introT=0;
  K.card(!!v.game);hint();
  const thieves=view.roster.filter(q=>q.kind==='locked').length;
  const goal=MH.fun&&MH.fun.teamGoal?MH.fun.teamGoal(view):null;
  const sub=`${clock(view.left)} left${r==='thief'&&m.wet>0?`, paint dries in ${Math.ceil(m.wet)}`:r==='sergeant'?`, ${m.whistles} ${m.whistles===1?'whistle':'whistles'}, ${thieves} of ${view.thieves} caught`:`, loot ${m.stashed} of ${m.quota}`}`;
  if(goal)K.goal(goal,m,v.yaw,sub);else K.set(el.os,sub);

  let s=0,t='';if(r==='thief'){s=m.isLocked?2:m.heat>.55?2:m.heat>.25?1:0;t=m.isLocked?'Locked up':['Blending in','Looking shifty','Very suspicious'][s]}
  else if(r==='sergeant'){const c=m.clues[m.clues.length-1];t=m.stun?'So embarrassed':c?`Clue: ${clueText(c)}`:'On patrol';s=c?1:0}else t='Just a visitor';
  if(el.st.dataset.s!=s)el.st.dataset.s=s;K.set(el.st,ic(r==='sergeant'?'eye1':'eye'+s)+t,1);K.level(r==='thief'?s:0);el.vig.classList.toggle('on',false);
  const b=r!=='sergeant'?blend():null,one=r==='sergeant'?['whistle','Whistle',m.whistles]:['blend',b?b[1]:'Blend',null],two=null;
  if(T){K.set(el.tT,`${ic(one[0])}${one[1]}${one[2]===null?'':`<i>${one[2]}</i>`}`,1);el.tS.hidden=!two;if(two)K.set(el.tS,ic(two[0])+two[1],1);K.set(el.tN,ic('run')+'Run',1);K.set(el.tJ,ic('jump')+'Jump',1);el.tT.classList.toggle('dim',r!=='thief'&&(m.cool>0||r==='sergeant'&&!mark));el.tA.classList.toggle('hot',!!m.near)}
  else{K.set(el.tc,`${ic(one[0])}<span>${one[2]===null?one[1]:one[2]}</span><kbd>F</kbd>`,1);el.tc.className=one[2]===0?'none':'';el.sc.className='';K.set(el.sc,two?`${ic(two[0])}<span>${two[1]}</span><kbd>Q</kbd>`:`${ic('run')}<span>Run</span><kbd>Shift</kbd>`,1)}
  el.kc.hidden=true;K.mute();K.measure(dt);
  // the map: what this role may know
  const M=W.marks;M.dots.length=M.people.length=M.rim.length=0;view.loot.forEach((l,i)=>{const c=m.checks[i],q=m.states[i];M.dots.push({x:l.x,z:l.z,c:r==='sergeant'?(c==='F'?'#ff4d5e':c==='k'?'#2fd0c4':'#fbeee3'):r==='thief'&&q!=='r'?'#8d5460':'#fbeee3'})});
  for(const q of view.ents)if(q!==e&&q.sgt)M.people.push({x:q.x,z:q.z,c:'#ffb84d'});for(const q of m.team){const o=view.ents.find(o=>o.id===q.eid);if(o)M.people.push({x:o.x,z:o.z,c:'#2fd0c4'})}
  if(r==='thief'){for(const q of view.baskets)M.rim.push({x:q.x,z:q.z,c:'#2fd0c4',hide:m.carry===null});if(goal&&goal.at)M.rim.push({x:goal.at.x,z:goal.at.z,c:'#ffd36b'});M.rim.push({x:W.ex.x,z:W.ex.z,c:m.rope?'#2fd0c4':'#8fb5ae'});if(m.team.some(q=>q.state==='locked'))M.rim.push({x:view.cup.x,z:view.cup.z,c:'#ffb84d'})}
  else if(r==='sergeant')for(const q of view.baskets)M.rim.push({x:q.x,z:q.z,c:'#c98f52',hide:1});
  // pointers in the world
  if(!W.job){
    const near=a=>a.slice().sort((a,b)=>hyp(a,m)-hyp(b,m))[0];
    if(r==='thief'&&!m.isLocked){const g=(m.rope||m.bag.length)&&view.van?[W.ex,'Van','#2fd0c4',1.6]:m.team.some(q=>q.state==='locked')?[view.cup,'Friend','#ffb84d',2.4]:null;if(g&&hyp(g[0],m)>1.4)K.pin(W,v,g[0],g[1],g[2],g[3])}
    if(m.phone!==null){K.minimap(W,v);return}
    for(const q of view.ents){const team=m.team.find(o=>o.eid===q.id),n=team?pname(team.pid):q.sgt&&q!==e?q.name:'';if(!n||hyp(q,m)>13||!can(m,q))continue;K.tag(v.project(q.x,q.y+(q.sgt?1.95:1.5),q.z),n,team?'#2fd0c4':'#ffb84d')}
    if(mark&&m.cool<=0)K.tag(v.project(mark.x,mark.y+1.5,mark.z),T?'Whistle':'F: whistle','#fbeee3',1);
    const at=(o,up)=>{const q=v.project(o.x,(o.y??W.p.y)+up,o.z);return q&&!q.behind?q:{x:v.w/2,y:v.h*.45}};
    if(m.hold){const q=at(m,1.9);K.bubble(q.x,q.y,[DOING[m.hold.type]||'Working'],'',m.hold.k)}
    else if(m.near&&!(m.near.type==='inspect'&&m.checks[m.near.id]==='F')){const n=m.near,q=n.type==='pick'?{x:v.w/2,y:v.h*.5}:at(n,n.type==='pose'?1.7:n.type==='steal'||n.type==='inspect'||n.type==='paint'?2.4:1.5),l=n.id!==undefined&&['steal','paint','photo','cut'].includes(n.type)&&view.loot[n.id];K.bubble(q.x,q.y,[T?'Tap':'Press',{k:T?'Act':'E'},n.label==='Drive off'?'to drive off':n.label==='Open the door'?'to open the door':VERB[n.type]||''],l?`${l.n}, ${l.master||l.k==='S'?3:l.k==='f'?2:1} ${!l.master&&(l.k==='v'||l.k==='s')?'point':'points'}`:'')}}
  K.minimap(W,v)}

// ---------- what the connection tells us ----------
N.on('available',()=>H&&H.menuShown()&&!screen&&(link&&code?open():U.menu()));
N.on('lobby',r=>{startsAt=r.startIn===null?0:performance.now()+r.startIn*1000;if(!H||H.live()||screen==='results')return;if(screen!=='room'){screen='room';drawn='';if(!H.menuShown())H.menu()}if(r.state==='play'&&me()&&me().playing)return;draw()});
N.on('start',()=>{view=null;res=null;H.wait()});
N.on('view',v=>{if(!view&&v.me)begin(v)});
N.on('event',news);
N.on('ack',a=>{if(a.ok||!a.action||!view)return;const t=a.action.type;if(t==='gaze'||t==='chat')N.action({type:'sit'});else if(t==='whistle')tell('Not close enough.');else if(t==='job')sent=null});
N.on('end',r=>{const was=H.live();res=r;view&&(W.job=null);const show=()=>{if(N.state==='off')return;screen='results';drawn='';H.over();draw()};if(!was)return show();const w=r&&r.players.find(p=>p.pid===N.me);sfx(w&&w.won?'win':'lose');H.freeze();setTimeout(show,1100)});
N.on('lost',()=>{lostMsg='Connection lost. Trying to get back in.';if(!H.live()){err='Connection lost. Trying again.';draw()}});
N.on('back',()=>{lostMsg='';err='';if(!H.live()&&screen)draw()});
N.on('error',e=>{busy=false;err=e.text||'Something went wrong.';if(H.live())tell(err);else if(screen)draw()});
N.on('closed',e=>{lostMsg='';view=null;close();H.menu();screen='enter';err=e.text;drawn='';draw()});
setInterval(tick1,250);

MH.team={click,back,open,pause,tick,hud,act,first,second,jump,phone,togglePhone,nextCam,finishJob,cancelJob,jobNoise,
  init(h){H=h;if(N.canResume())N.resume();else if(N.available())link&&code?open():U.menu()},
  ready:()=>N.available(),actors:makeRig,quit(){view=null;W=null},
  mood:()=>!view?null:view.left<30||view.me.heat>.55?'alert':'calm',
  get view(){return view},get screen(){return screen}};
})();
