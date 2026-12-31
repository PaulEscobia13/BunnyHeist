// BunnyHeist: online play on screen. The rules live in party.js, the connection in net.js; this file holds the
// screens (join, room, results), the bunnies and props of a live match, and what the player is told while it runs.
// main.js owns the camera and the mini-games and calls: init(host), tick(), act(), first(), second(), pause(), hud().
window.MH=window.MH||{};
(()=>{
if(!MH.net||!MH.party||!MH.ui||!MH.actors)return;
const N=MH.net,P=MH.party,U=MH.ui,C=MH.core,K=U.kit,TAU=Math.PI*2,ic=K.ic,esc=K.esc;
const HUE=[['teal','#1fb5a9'],['coral','#e2705c'],['yellow','#ffd36b'],['blue','#5f86c9']];
const ROLE={thief:'Thief',sergeant:'Sergeant'};
const hyp=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),fmt=t=>`${t/60|0}:${String(Math.ceil(t)%60).padStart(2,'0')}`,clock=t=>fmt(Math.max(0,Math.ceil(t)));
const cast=()=>MH.CAST||[],bunny=id=>cast().find(c=>c.id===id)||cast()[0]||{name:'Bunny',color:'#8d5460'};
const load=k=>{try{return localStorage.getItem(k)||''}catch{return''}},keep=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};

let level=0,when='night'; // the round played alone as the Sergeant (net.js runs it on this device)
const solo=()=>!!N.local,store=(k,v)=>keep('dibs-'+k,v);
let H=null,screen=null,name=load('dibs-name'),code='',err='',busy=false,res=null,myRole=null,startsAt=0,note='',drawn='';
const link=/[?&]room=([a-z]{4})\b/i.exec(location.search);if(link)code=link[1].toUpperCase();

// ---------- screens ----------
const me=()=>N.room&&N.room.players.find(p=>p.pid===N.me);
function open(){screen='enter';err='';bad=null;draw();if(link&&code&&!clean(name))document.getElementById('tmName')?.focus({preventScroll:true})} // from a friend's link only the name is missing
function close(){screen=null;err='';bad=null;busy=false;editing=false}
// What is missing on the page: {of:'name'|'code',t}. Shown under its box, in red with a shake, until you type.
const NONAME='Put your name first',NOCODE='The code has 4 letters';let bad=null;
const clean=s=>Array.from(String(s||'').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}<>&"`]/gu,'').replace(/\s+/g,' ').trim()).slice(0,16).join('').trim(); // as the server does it
const shake=e=>{e.classList.remove('shk');void e.offsetWidth;e.classList.add('shk')};
function missing(of,t){bad={of,t};err='';drawn='enter?';draw();const e=document.getElementById(of==='name'?'tmName':'tmCode');if(e){e.focus({preventScroll:true});e.scrollIntoView?.({block:'nearest'});shake(e)}MH.audio.play('miss')}
function typed(e){if(!bad||(bad.of==='name')!==(e.id==='tmName'))return;bad=null;drawn='enter?';e.classList.remove('bad','shk');e.removeAttribute('aria-invalid');e.removeAttribute('aria-describedby');document.getElementById('tmBad')?.remove()}
const wrong=of=>bad&&bad.of===of?`<p class="no" id="tmBad" role="alert">${bad.t}</p>`:'',badBox=of=>bad&&bad.of===of?' class="bad" aria-invalid="true" aria-describedby="tmBad"':'';
function draw(){
  if(!screen)return;if(screen==='room')return drawRoom();const html=screen==='enter'?enterHTML():resultHTML();if(!html)return;
  const alone=screen==='results'&&solo(),title=screen==='enter'?'Play with friends':alone?(tally.won?'The museum is safe!':'The thieves got away!'):resTitle(),key=screen+title+html;if(key===drawn&&document.querySelector('#ui .team'))return;
  const a=document.activeElement,f=a&&a.closest&&a.closest('#ui .team')&&(a.id?'#'+a.id:a.dataset.m?`[data-m="${a.dataset.m}"]${a.dataset.v?`[data-v="${a.dataset.v}"]`:''}`:''),ui=document.getElementById('ui'),same=drawn.startsWith(screen)&&!!ui.querySelector('.team'),y=same?ui.scrollTop:0;
  drawn=key;K.dialog(title,`<div class="team">${html}</div>`,!!f,same,alone?tally.won?'won':'lost':'');tick1();const e=f&&ui.querySelector(f);if(e){e.focus({preventScroll:true});if(e.setSelectionRange)e.setSelectionRange(99,99)}ui.scrollTop=y;
  for(const i of ui.querySelectorAll('.team input')){i.onkeydown=e=>{if(e.key!=='Enter'||e.isComposing||e.repeat)return;e.preventDefault();if(i.id==='tmCode'||code)go('join');else if(!clean(name))missing('name',NONAME);else ui.querySelector('[data-m=create]').focus()}; // a second Enter makes the room
  i.oninput=()=>{typed(i);if(i.id==='tmName'){name=i.value;keep('dibs-name',name)}else{const v=i.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);if(v!==i.value)i.value=v;code=v}}}}
const enterHTML=()=>`<p>Thieves hide among the museum visitors. Can the Sergeant spot them? For 2 to 8 players.</p>
<label for="tmName">Your name</label><input id="tmName" maxlength="16" autocomplete="nickname" placeholder="Type your name" value="${esc(name)}"${badBox('name')}>${wrong('name')}
${err?`<p class="err" role="alert">${esc(err)}</p>`:''}
<div class="join"><div><label for="tmCode">Room code</label><input id="tmCode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD" value="${esc(code)}"${badBox('code')}></div><button data-m="join" class="${code?'go':''}" ${busy?'disabled':''}>Join</button></div>${wrong('code')}
<div class="row"><button data-m="create" class="${code?'':'go'}" ${busy?'disabled':''}>Make a room</button><button data-m="quick" ${busy?'disabled':''}>Play with anyone</button><button data-m="close">Back</button></div>`;
// The room is built once and then only touched where something changed: no blink, no lost tap, focus and scroll stay.
let errT=0,errWas='',wish={},rm=null; // wish: what you just tapped, shown at once until the server says the same (or has had time enough)
const mineNow=m=>{const t=performance.now();for(const k of ['name','ready','want'])if(wish[k]&&(wish[k].v===(k==='want'?m[k]||null:m[k])||t-wish[k].t>4000))delete wish[k];return{name:wish.name?wish.name.v:m.name,ready:wish.ready?wish.ready.v:m.ready,want:(wish.want?wish.want.v:m.want)||null}};
const put=(e,t)=>{if(e.textContent!==t)e.textContent=t},flag=(e,k,v)=>{v=String(v);if(e.getAttribute(k)!==v)e.setAttribute(k,v)},veil=(e,v)=>{if(e.hidden!==v)e.hidden=v};
const split=n=>{const s=n>5?2:1,t=n-s;return`${n} players: ${s} ${s===1?'guard':'guards'}, ${t} ${t===1?'thief':'thieves'}.`};
const JOB={thief:['ears','Thief'],sergeant:['guard','Guard']};
// The host may remove somebody from a room of friends. Two taps: the first turns the whole row into the question, for a moment.
const CROWN=`<span class="crown" role="img" aria-label="Host">${ic('crown')}</span>`;
let sure={pid:null,t:0};const KX=pid=>`<button class="kx" data-m="kick" data-v="${esc(pid)}"></button>`;
const mayKick=(r,p)=>!r.pub&&r.host===N.me&&p.pid!==N.me&&r.players.indexOf(p)>r.players.findIndex(q=>q.pid===N.me);
function kickRow(li,r,p){const b=li.querySelector('.kx'),may=mayKick(r,p),on=may&&sure.pid===p.pid;if(b){veil(b,!may);if(may){const t=on?`Remove ${p.name}?`:'';if(b._t!==t){b._t=t;b.innerHTML=on?`<span>${esc(t)}</span>`:ic('cross')}flag(b,'aria-label',on?t+' Tap again':`Remove ${p.name}`)}}
  for(const [c,v] of [['may',may],['arm',on]])if(li.classList.contains(c)!==v)li.classList.toggle(c,v);
  const paw=li.querySelector('.paw'),h=!r.pub&&r.host===p.pid,c=paw.querySelector('.crown');if(h&&!c)paw.insertAdjacentHTML('beforeend',CROWN);else if(!h&&c)c.remove()}
function unsure(){sure.pid=null;recount()}const recount=()=>{if(screen==='room')draw();else pausedWho()};
function kick(pid){const r=N.room,p=r&&r.players.find(q=>q.pid===pid),t=performance.now();if(!p||!mayKick(r,p))return;
  if(sure.pid!==pid){clearTimeout(sure.off);sure={pid,t,off:setTimeout(unsure,3500)};MH.audio.play('click');return recount()}
  if(t-sure.t<450)return;clearTimeout(sure.off);sure.pid=null;MH.audio.play('door');N.kick(pid);recount()} // a nervous double tap is one tap
// The same list on the pause screen of a live round.
const WHOBOX='<h3>In this room</h3><ul class="who kk" id="tmWho" aria-label="Players"></ul>';
function pausedWho(){const u=document.getElementById('tmWho'),r=N.room;if(!u||!r)return;const rows=new Map([...u.children].map(li=>[li.dataset.p,li]));
  for(const [k,li] of rows)if(!r.players.some(p=>p.pid===k))li.remove();
  r.players.forEach((p,i)=>{let li=rows.get(p.pid);const no=Math.max(0,(parseInt(p.pid.slice(1))||1)-1);if(!li){li=document.createElement('li');li.dataset.p=p.pid;li.innerHTML=`<i class="paw" style="background:${PAW[no%PAW.length]}">${ic('act')}</i><b></b>${KX(p.pid)}<small></small>`}
    if(u.children[i]!==li)u.insertBefore(li,u.children[i]||null);put(li.children[1],p.name);put(li.lastChild,(p.pid===N.me?'You':!p.on?'Away':p.playing?'Playing':'Next round')+(r.host===p.pid?', host':''));kickRow(li,r,p)})}
const PAW=['#ff7d6b','#2fd0c4','#ffc94d','#7fa8f0','#c78bea','#8fd36b','#ff9fc4','#e79a55'],SEATS=8;
function buildRoom(){editing=false;
  const ui=K.stage(`<div class="rm" role="region" aria-labelledby="dt"><header><h2 id="dt"></h2><div class="code"><small>Room code</small><b></b></div><div class="hb"><button data-m="share"></button><button class="snd" data-a="mute" aria-label="Sound"></button></div></header>
<div class="mid"><p class="err" role="alert" hidden></p><ul class="who" aria-label="Players"></ul></div>
<footer><div class="roles"><div class="dn mode" role="group" aria-label="Roles"><button data-m="random">Random roles</button><button data-m="choose">Choose roles</button></div><div class="mine" role="group" aria-label="Your role" hidden><span>I want to be</span>${Object.entries(JOB).map(([k,[i,t]])=>`<button data-m="want" data-v="${k}">${ic(i)}<span>${t}</span></button>`).join('')}</div></div><p class="now" aria-live="polite"><span></span><b id="tmLeft"></b></p><div class="row"><button data-m="ready" class="go"></button><button data-m="share" class="go" hidden></button><button data-m="leave">Leave room</button>${K.fullBtn()}</div><p class="lot"></p></footer></div>`),q=s=>ui.querySelector(s);
  rm={ui,box:q('.rm'),title:q('h2'),code:q('.code b'),share:q('header button'),call:q('.go[data-m=share]'),err:q('.err'),who:q('.who'),now:q('.now span'),left:q('#tmLeft'),ready:q('[data-m=ready]'),lot:q('.lot'),mode:q('.mode'),mine:q('.mine'),rows:new Map(),free:[]};
  if(MH.audio&&MH.audio.onmute)MH.audio.onmute(); // paints the sound button
  for(let i=0;i<SEATS;i++){const li=document.createElement('li');li.className='free';li.innerHTML=`<i class="paw">${ic('act')}</i><b>Free</b>`;rm.free.push(li);rm.who.append(li)}}
// Your own name: tap it and it turns into a box, right there. Messages about the others never touch the box.
let editing=false;
function rename(){const li=rm&&rm.rows.get(N.me),m=me();if(!li||!m||editing)return;editing=true;
  const b=li.children[1],i=document.createElement('input');i.id='tmMine';i.maxLength=16;i.autocomplete='nickname';i.spellcheck=false;i.setAttribute('aria-label','Your name');i.value=mineNow(m).name;b.hidden=true;b.after(i);li.classList.add('ed');i.focus({preventScroll:true});i.select();
  const say=li.lastChild,off=focus=>{if(!editing)return;editing=false;i.onblur=null;i.remove();b.hidden=false;li.classList.remove('ed','bad');draw();if(focus)b.focus({preventScroll:true})};
  const save=focus=>{if(!editing)return;const v=clean(i.value);if(!v){li.classList.add('bad');i.setAttribute('aria-invalid','true');put(say,NONAME);shake(i);if(focus)i.focus();MH.audio.play('miss');return}
    name=v;keep('dibs-name',v);const p=me();if(p&&v!==mineNow(p).name){wish.name={v,t:performance.now()};N.set({name:v});MH.audio.play('pop')}off(focus)};
  i.oninput=()=>{if(li.classList.contains('bad')){li.classList.remove('bad');i.removeAttribute('aria-invalid');draw()}};
  i.onkeydown=e=>{e.stopPropagation();if(e.isComposing)return;if(e.key==='Enter'){e.preventDefault();save(true)}else if(e.key==='Escape'){e.preventDefault();off(true)}};
  i.onblur=()=>{if(i.isConnected&&document.hasFocus())save(false)}}
function drawRoom(){const r=N.room,m=me();if(!r||!m)return;if(err!==errWas){errWas=err;errT=performance.now()}const fresh=!rm||!rm.box.isConnected;if(fresh)buildRoom();drawn='room';
  const my=mineNow(m),n=r.players.length,lonely=(r.need===undefined?n<2:r.need>0)&&r.state!=='play';put(rm.title,r.pub?'Public room':'Your room');put(rm.code,r.code);flag(rm.code,'aria-label',r.code.split('').join(' '));put(rm.share,note||'Share link');put(rm.call,note||'Share the link');
  veil(rm.err,!err);put(rm.err,err);
  const seen=new Set(r.players.map(p=>p.pid));for(const [k,li] of rm.rows)if(!seen.has(k)){li.remove();rm.rows.delete(k)} // first out, then in: so nobody else ever moves
  r.players.forEach((p,i)=>{let li=rm.rows.get(p.pid);const own=p.pid===N.me,ready=own?my.ready:p.ready,no=Math.max(0,(parseInt(p.pid.slice(1))||1)-1);
    if(!li){li=document.createElement('li');li.innerHTML=`<i class="paw" style="background:${PAW[no%PAW.length]}">${ic('act')}</i>${own?`<button class="nm" data-m="rename"><span></span>${ic('pencil')}</button>`:'<b></b>'+KX(p.pid)}<small></small>`;if(own)li.classList.add('own');rm.rows.set(p.pid,li)}
    if(rm.who.children[i]!==li)rm.who.insertBefore(li,rm.who.children[i]||null);
    const want=r.pick?own?my.want:p.want||null:null,face=want?JOB[want][0]:'act';if(li.dataset.i!==face){li.dataset.i=face;li.firstChild.innerHTML=ic(face)}
    if(li.classList.contains('on')!==!!ready)li.classList.toggle('on',!!ready);
    if(own){const b=li.children[1];put(b.firstChild,my.name);flag(b,'aria-label',`Your name is ${my.name}. Change it`)}else put(li.children[1],p.name);
    kickRow(li,r,p);
    if(!li.classList.contains('bad'))put(li.lastChild,(!own&&!r.pub&&r.host===p.pid&&!r.pick&&p.on&&!p.playing&&(ready?'Host, ready':'Host'))||(!own&&!p.on?'Away':!own&&p.playing?'Playing':r.pick?want?JOB[want][1]+(ready?', ready':''):ready?'Ready, any role':'Any role':own?ready?'You: ready':'You: not ready':ready?'Ready':'Getting ready'))});
  drawRoles(r,my,lonely);
  rm.free.forEach((li,i)=>veil(li,i>=Math.max(0,(r.max||SEATS)-n)));
  const count=startsAt&&!lonely&&r.state!=='play';put(rm.now,r.state==='play'?'A round is running. You join the next one.':lonely?r.pub?'Waiting for one more bunny to join.':'You need one more bunny. Share the code!':r.lack&&r.pick?r.lack==='thief'?'Somebody has to be a thief.':'Somebody has to be the guard.':count?'Doors open in ':my.ready?'Waiting for everyone to be ready.':'Starts when everyone is ready.');if(!count)put(rm.left,'');
  put(rm.ready,my.ready?'Not ready yet':'I am ready');const had=document.activeElement===rm.ready||document.activeElement===rm.call;veil(rm.ready,lonely);veil(rm.call,!lonely);veil(rm.share,lonely);if(fresh||had)(lonely?rm.call:rm.ready).focus({preventScroll:true}); // alone, the thing to do is to share
  put(rm.lot,r.pick?'No wish? Then you get what is left. Disguises are random.':(lonely?'':split(n)+' ')+'You get a random disguise and role.');tick1()}
// Random roles or chosen ones: whoever has been in the room longest switches, everybody picks for themselves
function drawRoles(r,my){const boss=r.host===N.me&&!r.pub&&r.state==='lobby';veil(rm.mode,!boss||r.pick===undefined);veil(rm.mine,!r.pick);if(rm.box.classList.contains('pick')!==!!r.pick)rm.box.classList.toggle('pick',!!r.pick);
  for(const b of rm.mode.children)flag(b,'aria-pressed',(b.dataset.m==='choose')===!!r.pick);
  const taken=r.players.filter(p=>p.pid!==N.me&&p.want==='sergeant').length>=(r.guards||1);
  for(const b of rm.mine.querySelectorAll('button')){const k=b.dataset.v,full=k==='sergeant'&&taken&&my.want!==k;flag(b,'aria-pressed',my.want===k);if(b.disabled!==full)b.disabled=full;put(b.lastChild,full?'Guard taken':JOB[k][1])}}
function tick1(){const e=screen==='room'&&startsAt&&rm&&rm.now.textContent.startsWith('Doors')&&document.getElementById('tmLeft');if(e){const s=String(Math.max(0,Math.ceil((startsAt-performance.now())/1000)));if(e.textContent!==s)e.textContent=s}} // only the number changes, so a tap is never lost

const resTitle=()=>!res?'The round is over':res.winner==='thieves'?'The thieves got away':'The Sergeants kept the art';
// A round alone: stars and coins, as in a heist
let tally=null;
function count(r){const m=r.players.find(p=>p.pid===N.me)||{},th=r.players.filter(p=>p.role==='thief'),won=r.winner==='sergeants',c=m.right|0,f=m.found|0,clean=!m.wrong&&c+f>0,few=c>0&&r.stashed*2<r.quota;
  const rows=[[`Thieves caught: ${c}`,Math.min(c,th.length*2)*100],[`Fakes found: ${f}`,Math.min(f,8)*25],[m.wrong?`Visitors blamed: ${m.wrong}`:'Never blamed a visitor',won&&clean?100:0],[won?'The museum is safe':'The thieves got away',won?150:0]],sum=rows.reduce((n,q)=>n+q[1],0);
  return{won,stars:won?1+(clean?1:0)+(few?1:0):0,rows,sum,thieves:th,me:m,few,clean}}
function aloneHTML(){const t=tally,a=(MH.fun&&MH.fun.awards?MH.fun.awards(res):[]).find(q=>q.pid===N.me);
  const why={escape:`They drove off with ${res.stashed} points of loot. Next time, whistle sooner.`,caught:'Every thief is in prison. Good job, Sergeant!',locked:`Every thief is in ${jailMap()?'jail':'the broom cupboard'}. Good job, Sergeant!`,time:res.stashed>=res.quota?'Closing time! They had enough loot, but nobody drove the van away.':`Closing time. Only ${res.stashed} of ${res.quota} points of loot got out.`}[res.why]||'',tip=!t.won?'':!t.me.right?'Whistle at a thief to get more stars.':!t.clean?'Blame no visitor to get one more star.':!t.few?'Lose less than half of the loot to get one more star.':'';
  return`<div class="tally"><div>${K.stars(t.stars)}<p class="quip">${why}</p>${a?`<p class="rank">${esc(a.title)}</p>`:''}</div><div><dl class="sum">${t.rows.map(([n,c])=>`<dt>${n}</dt><dd>${c}</dd>`).join('')}<dt class="t">Coins</dt><dd class="t">${t.sum}</dd></dl>${tip?`<p>${tip}</p>`:''}</div></div>
<ul class="who" aria-label="The thieves">${t.thieves.map(p=>`<li class="${p.caught?'on':''}">${ic(p.caught?'key':'run')}<b>${esc(p.name)}</b><small>${p.caught?`Caught ${p.caught===1?'once':p.caught+' times'}`:'Never caught'}, took ${p.stole}</small></li>`).join('')}</ul>
<div class="row"><button data-m="again" class="go">Play again</button><button data-m="home">Menu</button></div>`}
const jailMap=()=>{const L=MH.LEVELS[res&&res.level!==undefined?res.level:level];return!!(L&&L.jail)};
function resultHTML(){if(res&&solo())return aloneHTML();if(!res)return`<p>You were away when it finished.</p><div class="row"><button data-m="room" class="go">Back to the room</button><button data-m="leave">Leave room</button></div>`;
  const mine=res.players.find(p=>p.pid===N.me),why={escape:`They threw ${res.stashed} points of loot in the van and drove off. They needed ${res.quota}.`,caught:'Every thief ended up in prison.',locked:`Every thief ended up in ${jailMap()?'jail':'the broom cupboard'}.`,time:`Closing time. ${res.stashed} of ${res.quota} points of loot made it to the van.`,left:mine&&mine.won?'The other side went home, so you win.':res.winner==='thieves'?'No Sergeant is left, so the museum is theirs.':'All the thieves went home.'}[res.why]||'';
  const looks=new Map(((res.reveal&&res.reveal.looks)||[]).map(l=>[l.pid,(l.looks||[]).slice(-1)[0]])),was=p=>{const l=p.role==='thief'&&looks.get(p.pid),w=l&&(typeof l.who==='number'?P.WHO[l.who]:l.who);return l?`<span class="was">${K.face(w)}was ${esc(bunny(w).name)}</span>`:''};
  const fun=new Map((MH.fun&&MH.fun.awards?MH.fun.awards(res):[]).map(a=>[a.pid,a])),did=p=>p.left?'<small>Went home early</small>':fun.has(p.pid)?`<span class="aw">${esc(fun.get(p.pid).title)}</span><small>${esc(fun.get(p.pid).why)}</small>`:'<small>'+(p.role==='thief'?`${p.stole} taken, ${p.caught?`${jailMap()?'in jail':'caught'} ${p.caught===1?'once':p.caught+' times'}`:'never caught'}`:`${p.right} caught, ${p.found} ${p.found===1?'copy':'copies'} found`)+'</small>';
  return`<p>${mine?`<b>${mine.won?'You won':'You lost'} as ${ROLE[mine.role]}.</b> `:''}${why}</p><ul class="who res">${res.players.slice().sort((a,b)=>(a.role<b.role?1:-1)).map(p=>`<li class="${p.won?'on':''}"><i class="r ${p.role}">${ROLE[p.role]}</i><b>${esc(p.name)}${p.pid===N.me?' (you)':''}</b>${was(p)}${did(p)}</li>`).join('')}</ul>
<div class="row"><button data-m="room" class="go">Back to the room</button><button data-m="leave">Leave room</button></div>`}
async function go(kind){if(busy)return;const n=clean(name);if(!n)return missing('name',NONAME);if(kind==='join'&&code.length!==4)return missing('code',NOCODE);
  busy=true;err='';bad=null;draw();
  try{await(kind==='join'?N.join(code,n):N[kind](n))}finally{busy=false;if(screen==='enter')draw()}}
function share(){const url=location.origin+location.pathname+'?room='+N.code,done=()=>{note='Copied';draw();setTimeout(()=>{note='';if(screen==='room')draw()},1800)};
  if(navigator.share&&K.touch)navigator.share({title:'BunnyHeist',text:'Join my room: '+N.code,url}).catch(()=>{});
  else if(navigator.clipboard)navigator.clipboard.writeText(url).then(done,()=>{err='Copying was blocked. Tell your friends the code instead.';draw()});else{err='Tell your friends the code: '+N.code;draw()}}
function click(m,b){err=m==='share'?err:'';
  if(m==='open')open();else if(m==='close'){close();H.menu()}else if(m==='create'||m==='quick'||m==='join')go(m);
  else if(m==='kick')kick(b&&b.dataset.v);
  else if(m==='share')share();else if(m==='rename')rename();
  else if(m==='ready'){const p=me();if(p){H.fill();const v=!mineNow(p).ready;wish.ready={v,t:performance.now()};N.ready(v);draw()}}
  else if(m==='room'){H.menu();screen='room';drawn='';draw()}
  else if(m==='random'||m==='choose')N.set({pick:m==='choose'});
  else if(m==='want'){const p=me(),k=b&&b.dataset.v;if(p&&JOB[k]){const v=mineNow(p).want===k?null:k;wish.want={v,t:performance.now()};N.set({role:v});MH.audio.play('pop');draw()}}
  else if(m==='leave'){close();N.leave();H.menu()}
  else if(m==='resume')H.resume();else if(m==='again')H.start(level);else if(m==='home'){close();N.leave();H.menu()}}
function start(i,time){close();level=i;when=time;if(!N.solo({level:i,time,who:H.who(),name:name.trim()||'Bunny',role:'sergeant'}))return H.menu();N.pause(false)}
function back(){if(H.live()){pause();return true}if(!screen)return false;drawn='';draw();return true}
function pause(){if(solo()){N.pause(true);return K.dialog('Everybody freeze!',`<p>You are the <b>Sergeant</b>. ${view?`${view.thieves} ${view.thieves===1?'thief hides':'thieves hide'} among the visitors, and there are ${clock(view.left)} left.`:''} Nothing moves until you come back.</p><div class="row"><button class="go" data-m="resume">Keep going</button><button data-m="again">Start again</button><button data-m="home">Menu</button>${K.fullBtn()}</div><div class="sheet">${controls('sergeant')}</div>`)}
  K.dialog('The museum carries on',`<p>This is a live round, so nobody waits. You are ${view&&view.me?'a <b>'+ROLE[view.me.role]+'</b>':'playing'}.</p><div class="row"><button class="go" data-m="resume">Back to the round</button><button data-m="leave">Leave the round</button>${K.fullBtn()}</div>${N.room&&!N.room.pub?WHOBOX:''}${controls()}`);pausedWho()}
function controls(r){r=r||(view&&view.me?view.me.role:'thief');const t=K.touch,k=s=>`<kbd class="${t?'b':''}">${s}</kbd>`,A=t?'Act':'E',one=r==='sergeant'?['Whistle at the marked bunny, then shut the cuffs','Whistle']:['Do what visitors do','Blend'];
  const L=[[t?k('Stick'):k('W')+k('A')+k('S')+k('D'),'Stroll, like a visitor'],[k(t?'Run':'Shift'),'Run. Visitors never do'],[k(t?'Jump':'Space'),r==='sergeant'?'Jump. Hold it to keep hopping':'Jump. Visitors never do that either'],[k(A),r==='sergeant'?'Inspect art, knock, throw a cuffed thief in jail':'Steal, photo, sketch, swap, throw in the van or a chute, snatch a key, open the jail'],[k(t?one[1]:'F'),one[0]]];if(r==='sergeant')L.push([k(t?'Cameras':'C'),'Watch any room on your phone']);if(r!=='sergeant')L.push([k(t?'Grab':'Q'),'Take a visitor to a cubicle and swap clothes. Once a round']);L.push([k(t?'Emotes':'B'),'Dance, wave, laugh and more']);if(!t&&r!=='sergeant')L.push([k('X'),'Back out of a stealing game']);if(!t)L.push(solo()||!view?[k('P')+k('R')+k('M'),'Pause, restart, sound']:[k('P')+k('M'),'Pause, sound']);
  return`<dl class="ctl">${L.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`}

// ---------- a live round ----------
let view=null,W=null,rig=null,sent=null,mark=null,tip='',tipT=0,tipKey='',introT=0,lastSay=0;
const ent=()=>view.ents.find(e=>e.id===view.me.eid),pname=pid=>pid===N.me?'You':((view.roster.find(r=>r.pid===pid)||{}).name||'Someone');
function begin(v){ // the first view of a round is here: build the place
  wigOff();view=v;W=v.W;sent=null;mark=null;clangs=[];tied=null;tip=tipKey='';tipT=0;introT=7;lastSay=0;learnt();myRole=v.me.role;screen=null;drawn='';res=null;W.job=null;W.marks={dots:[],people:[],rim:[]};W.rings.length=0;W.clouds.length=0;
  shut=false;H.enter(W,v.me.a);place();K.show();hint(true)}
function place(){const m=view.me,e=ent(),p=W.p;p.x=m.x;p.z=m.z;p.a=m.a;p.y=e?e.y:C.floorY(W,m.x,m.z);p.speed=e?e.speed:0;p.held=m.held==='jailed'?'cell':m.held||null;p.dance=e&&e.st==='dance'?1:0;
  if(spying()){const f=friend();p.held=f?null:'cell';const q=f||view.jail||e||m;p.x=q.x;p.z=q.z;p.y=q.y;p.speed=f?f.speed:0;if(f){p.a=f.a;p.air=f.air||0;p.vy=0}}
  else if(m.held){const g=m.held==='carried'&&view.ents.find(q=>q.carry===m.eid)||e;if(g){p.x=g.x;p.z=g.z;p.y=g.y;p.a=g.a;p.speed=m.held==='carried'?g.speed:0}}
  else if(m.isLocked){const[sx,sz]=wall();p.x=view.cup.x-sx*.5;p.z=view.cup.z-sz*.5;if(!shut)H.face(Math.atan2(sz,sx)||0)}shut=m.isLocked;p.sneak=false;p.pose=false;p.air=m.air||0;p.vy=m.vy||0;p.bag=m.bag;p.stall=m.stall===null?null:view.stalls[m.stall]||null;W.photo=m.photo;W.sketch=m.sketch;W.rope=m.role==='thief'&&m.rope}
let shut=false; // locked in: watch the cupboard from outside
const shouts=new Map(); // who shouts what
const wall=()=>[[1,0],[-1,0],[0,1],[0,-1]].find(([x,z])=>C.solid(W,Math.floor(view.cup.x)+x,Math.floor(view.cup.z)+z))||[1,0];
const friend=()=>spying()&&view.me.watch!==null&&view.me.watch!==undefined&&view.ents.find(e=>e.id===view.me.watch)||null;
// ---------- over the shoulder: wiggle.js draws the paws and the bar ----------
let wigKey='',wigEnd=0,slipped=false;const calm=matchMedia('(prefers-reduced-motion: reduce)');
function wigOff(){document.body.classList.remove('cell','spy','race');if(wigKey)MH.wiggle?.shut();wigKey='';wigEnd=0;slipped=false}
function wiggling(){const G=MH.wiggle,m=view.me,role=race(m.job)?'':m.held==='carried'?'thief':num(m.load)?'guard':'',now=performance.now();if(!G)return;
  if(role){const key=role+(role==='thief'?'':m.load)+K.touch;if(key!==wigKey){wigOff();wigKey=key;const g=view.ents.find(q=>role==='thief'?q.carry===m.eid:q.id===m.load);
      G.open(document.getElementById('wig'),{touch:K.touch,calm:calm.matches,role,name:g&&g.name||'',send:d=>N.action({type:'wiggle',d})})}
    G.update({wig:(role==='thief'?m.wig:m.loadWig)||0,free:false})}
  else if(wigKey){if(!wigEnd){if(!slipped)return wigOff();wigEnd=now+700;G.update({wig:1,free:true})}if(now>=wigEnd)wigOff()}} // free: the full bar stays for a moment
const jailed=q=>q.state==='locked'||q.state==='prison',canWatch=()=>view.me.friends===undefined?view.me.team.some(q=>q.state==='free'):view.me.friends>0;
const spying=()=>!!view&&(view.me.spec===undefined?!!view.me.prison:!!view.me.spec);
const LOOKS={idle:null,sit:'sit'};
function makeRig(){ // every bunny in the building, plus baskets, cupboard and paint prints
  const T=THREE,group=new T.Group(),figs=new Map(),junk=[],own=o=>{junk.push(o);return o},f=(x,z)=>C.floorY(W,x,z);
  const std=(c,o)=>own(new T.MeshStandardMaterial(Object.assign({color:MH.col(c),roughness:.8},o))),add=(g,m,p,x,y,z)=>{const q=new T.Mesh(own(g),m);q.position.set(x,y,z);q.castShadow=q.receiveShadow=true;p.add(q);return q};
  const cane=std('#c98f52'),dark=std('#8a5a2c'),linen=std('#fff0d8'),ring=own(new T.MeshBasicMaterial({color:MH.col('#2fd0c4'),transparent:true,opacity:.6,depthWrite:false})),halos=[];
  for(const b of view.baskets){const g=new T.Group();g.position.set(b.x,b.y,b.z);group.add(g);
    add(new T.CylinderGeometry(.38,.29,.46,20,1),cane,g,0,.23,0);for(const y of [.08,.24,.45]){const r=add(new T.TorusGeometry(.30+y*.2,.026,8,28),dark,g,0,y,0);r.rotation.x=Math.PI/2}
    for(let i=0;i<5;i++){const s=add(new T.SphereGeometry(.17,12,8),linen,g,Math.cos(i*1.26)*.16,.47,Math.sin(i*1.26)*.16);s.scale.set(1,.55,1)}
    const h=new T.Mesh(own(new T.RingGeometry(.5,.62,36)),ring);h.rotation.x=-Math.PI/2;h.position.y=.03;g.add(h);halos.push(h)}
  let cup=null;if(!view.jail){cup=new T.Group();const c=view.cup,side=wall();cup.position.set(c.x+side[0]*.22,c.y,c.z+side[1]*.22);cup.rotation.y=Math.atan2(-side[0],-side[1]);group.add(cup);
  const wood=std('#8f3a35'),trim=std('#d9a441',{metalness:.3,roughness:.45});add(new T.BoxGeometry(1,2.1,.46),wood,cup,0,1.05,0);add(new T.BoxGeometry(1.1,.1,.54),trim,cup,0,2.14,0);add(new T.BoxGeometry(1.1,.1,.54),trim,cup,0,.05,0);add(new T.BoxGeometry(.03,1.9,.02),trim,cup,0,1.05,.24);
  for(const x of [-.09,.09])add(new T.SphereGeometry(.035,10,8),trim,cup,x,1.05,.26);
  const cv=document.createElement('canvas');cv.width=256;cv.height=64;const q=cv.getContext('2d',{willReadFrequently:true});q.fillStyle='#fbeee3';q.fillRect(0,0,256,64);q.fillStyle='#2b0a16';q.font='800 40px Figtree,system-ui,sans-serif';q.textAlign='center';q.textBaseline='middle';q.fillText('BROOMS',128,34);const tx=own(new T.CanvasTexture(cv));tx.encoding=T.sRGBEncoding;add(new T.PlaneGeometry(.56,.14),own(new T.MeshStandardMaterial({map:tx,roughness:.8})),cup,0,1.72,.236)}
  const pawG=own(new T.CircleGeometry(.1,12)),pawM=own(new T.MeshBasicMaterial({color:MH.col('#2fd0c4'),transparent:true,opacity:.75,depthWrite:false})),paws=Array.from({length:40},()=>{const m=new T.Mesh(pawG,pawM);m.rotation.x=-Math.PI/2;m.visible=false;group.add(m);return m});
  return{group,sync(_,dt,t){if(!view)return; // between two rounds
      const on=new Set();
      for(const e of view.ents){const key=e.id+'/'+e.who+'/'+e.hue+'/'+e.sgt;on.add(key);let o=figs.get(key);
        if(!o){const h=HUE[e.hue]||HUE[0];o={q:{},f:MH.actors.figure(e.sgt?'sergeant':'bunny',e.who,e.sgt?{floor:f,W}:{floor:f,outfit:{seed:e.who+e.hue,neck:'scarf',scarf:h[1],bag:'none'}})};figs.set(key,o);group.add(o.f.group)}
        const a=o.q;a.x=e.x;a.z=e.z;a.y=e.y;a.a=e.a;a.speed=e.speed;a.act=e.st in LOOKS?LOOKS[e.st]:e.st;a.pose=e.st==='pose';a.own=e.id===view.me.eid;if(a.act==='stall'){const s=a.own&&view.stalls[view.me.stall]||view.stalls.find(s=>hyp(s,e)<1.2);if(s)a.a=Math.atan2(s.dz,s.dx)} // on the seat, facing the door
        a.phone=e.st==='phone';a.air=e.air;a.food=e.food;a.carry=e.sgt?e.carry:e.tote;
        const g=e.st==='carried'&&view.ents.find(q=>q.carry===e.id);if(g){a.x=g.x;a.z=g.z;a.y=g.y;a.a=g.a}
        a.k=e.k||0;a.wig=e.wig||0;a.cuffs=!!e.cuffs;if(e.sgt){a.key=e.key;a.torch=!!(view.power&&!view.power.on)}
        o.f.sync(a,dt,t)}
      for(const [k,o] of figs)if(!on.has(k)){group.remove(o.f.group);o.f.dispose();figs.delete(k)}
      const thief=view.me.role==='thief',lk=view.roster.some(r=>r.kind==='locked');for(const h of halos)h.visible=thief;ring.opacity=view.me.carry!==null?.55+.3*Math.sin(t*4):.3;
      if(cup)cup.rotation.z=lk&&Math.sin(t*1.7)>.55?Math.sin(t*38)*.012:0;
      let n=0;for(const tr of view.me.trails)for(const p of tr){const m=paws[n++];if(!m)break;m.visible=true;m.position.set(p.x+(n%2?.07:-.07),f(p.x,p.z)+.025,p.z)}for(;n<paws.length;n++)paws[n].visible=false},
    dispose(){for(const o of figs.values())o.f.dispose();figs.clear();for(const j of junk)j.dispose()}}}

const race=j=>!!j&&(j.step==='cuff'||j.step==='slip'); // the arrest: both play at once, nobody can give up
function tick(input,yaw,dt){ // main.js calls this every frame of a round, before it draws
  if(!view)return;const v=N.view();if(!v)return;view=v;const m=v.me,run=input.sneak,k=run?1:P.STROLL;
  const still=m.phone!==null||spying();W.alerts=view.alerts||[];W.elec=view.power||null;N.send({mx:still?0:input.mx*k,mz:still?0:input.mz*k,a:yaw,sneak:false});place();wiggling();
  for(let i=W.rings.length;i--;)if((W.rings[i].t+=dt*1.3)>1)W.rings.splice(i,1);for(let i=W.clouds.length;i--;)if((W.clouds[i].t-=dt)<=0)W.clouds.splice(i,1);
  if(!m.job)sent=null; // stealing games: the server says when one starts, main.js runs it
  const key=m.job?m.job.id+m.job.step+(m.job.step==='jail'||race(m.job)?m.job.seed:'')+(m.job.id===null?'!':''):null;
  if(!key||key===sent){if(W.job)W.job=null}
  else if(!W.job||W.job.key!==key){const j=m.job;W.job={key,id:j.id,step:j.step,seed:j.seed,ease:j.ease,at:performance.now()-j.t*1000,photo:photoQ,...mine(j),game:{jail:'jailbreak',mould:'clay',wires:'wires',fuses:'fuses',copy:'copycat',photo:'snap',sketch:'sketch',cut:'cut',cuff:'cuffs',slip:'slip'}[j.step]||(j.k==='S'?'dial':MH.games.pick(view.loot[j.id]))}}
  mark=m.role==='sergeant'&&m.whistles>0&&m.stall===null&&m.phone===null&&!num(m.load)&&!m.prison?target(yaw):null}
const QUICK={mould:4,wires:3,fuses:3,jail:P.JAIL?P.JAIL.least:8,grab:2,copy:3,take:2.5,photo:1.5,sketch:2,cut:2.5,cuff:1.8,slip:2.5};
// the drawing for a swap: the one just made here, or after a reload the one the server kept
function mine(j){const k=view.me.sketch,d=drew.seed===j.seed?drew:{picks:[],tilt:0};return{picks:d.picks,tilt:d.tilt,draw:j.step==='cut'?k&&k.draw||d.draw:undefined}}
let wasIn=false;const lastBox=()=>document.getElementById('last');
let photoQ=1,drew={picks:[],tilt:0}; // how good the last photo was, and the last sketch, for the games that follow
function finishJob(w,score,extra){const j=w.job;if(!j)return;w.job=null;sent=j.key;const a={type:'job',step:j.step,score};
  if(j.step==='photo'&&score>=0)photoQ=score;
  if((j.step==='copy'||j.step==='sketch')&&extra){a.picks=P.picks(j.seed,extra.picks);a.tilt=extra.tilt||0;if(j.step==='sketch'){if(extra.draw)a.draw=extra.draw;drew={seed:j.seed,picks:extra.picks,tilt:a.tilt,draw:extra.draw}}}
  if(j.step==='jail'&&score<0){K.pop('bad','Nope!','That was loud');joke('jailfail')}
  if(j.step==='cut'&&extra)a.tilt=extra.tilt||0;
  const wait=score<0?0:Math.max(0,QUICK[j.step]*1000+250-(performance.now()-j.at));setTimeout(()=>N.action(a),wait)}
function cancelJob(w){if(race(w.job))return;if(w.job&&w.job.step==='jail')return finishJob(w,-1);if(w.job){sent=w.job.key;w.job=null;N.action({type:'cancel'})}}
const jobNoise=(w,r)=>{N.action({type:'noise',r})};

// ---------- buttons ----------
const num=v=>typeof v==='number';
const can=(a,b)=>C.clear(W,a,b,false),faceOf=l=>l.k==='f'?{x:l.x+l.nx*.55,z:l.z+l.nz*.55}:l;
function target(yaw){let b=null,s=9;const m=view.me;for(const e of view.ents){if(e.sgt)continue;const d=hyp(e,m);if(d>2.7)continue;const q=d+1.6*Math.abs(C.adiff(yaw,Math.atan2(e.z-m.z,e.x-m.x)));if(q<s&&can(m,e)){s=q;b=e}}return b}
function blend(){const m=view.me,e=ent();if(!e)return null;if(['gaze','sit','pose','chat'].includes(e.st))return['stop','Stop'];
  if(view.loot.some(l=>hyp(faceOf(l),m)<3.2&&can(m,faceOf(l))))return['gaze','Admire'];
  if(view.ents.some(q=>q!==e&&!q.sgt&&q.speed<.3&&hyp(q,m)<2.1))return['chat','Chat'];return['sit','Sit']}
function doBlend(){const b=blend();if(b&&!view.me.isLocked)N.action({type:b[0]})}
function dance(){if(view&&!view.me.isLocked&&!view.me.job)N.action({type:'dance'})}
function emote(k){if(!view||W.job)return false;const m=view.me;if(m.held==='carried'||m.isLocked&&!m.held||m.stall!==null||m.phone!==null||num(m.load)||m.hold||m.stun||spying())return tell('Not now. Your paws are busy.'),false;N.action({type:'emote',k});return true}
function watch(d){if(spying())N.action({type:'watch',dir:d<0?-1:1})}
// In the cell you may watch a friend whenever you like, and come back to break out.
const tryable=m=>m.held==='jailed'&&!m.prison&&!(m.tries<1);
function spec(on){if(!view||view.me.held!=='jailed'||W.job)return;if(on&&!canWatch())return tell('Nobody is out there to watch.');N.action({type:'spec',on:!!on})}
function goBack(){spec(false);if(tryable(view.me)&&!(view.me.next>0))N.action({type:'act'})} // straight to the lock
function act(){if(!view)return;const m=view.me;if(spying())return tryable(m)?goBack():watch(1);if(m.held==='jailed'&&m.prison)return canWatch()?spec(true):tell('Shout! Only a friend with a key can let you out now.');N.action({type:'act'})}
function first(){if(!view)return;const m=view.me;if(spying())return watch(1);if(m.held&&!W.job)return N.action({type:'shout'});if(m.isLocked)return;if(num(m.load))return tell('Your paws are full of bunny. Find the jail!');if(m.role==='thief')return doBlend();
  if(m.stall!==null)return tell('Not in here. Everybody would know.');if(m.whistles<1)return tell('No whistles left. Find a copy to earn one back.');if(m.cool>0)return;if(!mark)return tell('Get closer to a visitor first.');N.action({type:'whistle',id:mark.id})}
function second(){if(!view||W.job)return;const m=view.me;if(m.held==='jailed')return spec(!spying());if(m.role!=='thief'||m.isLocked||m.hold)return;
  if(num(m.host))return N.action({type:'grab'});if(!m.swaps)return;if(m.stall!==null)return tell('Bring a visitor in here with you.');if(!num(m.grab))return tell('Get closer to a visitor first.');N.action({type:'grab'})}
// the Sergeant's phone: any room, from anywhere, but he stands still and sees nothing round himself
const cams=()=>W&&W.cctv||[];
function phone(){const i=view&&view.me.phone;const c=i===null||i===undefined?null:cams()[i];return c?{i,x:c.x,z:c.z,y:c.y,a:c.a,desk:!!view.me.desk,alerts:view.alerts||[],power:!view.power||view.power.on!==false,battery:view.me.desk?null:battery()}:null}
let lastCam=0,camAt=0,clangs=[],tied=null,keyAt=0; // tied: the new clothes of a thief, from the visitor who lost them
// Fur and scarf belong together only when both clues came from that visitor, and as long as the clues last.
function known(m){const c=m.clues,w=tied&&nameOf(tied.who),i=c.findIndex((q,i)=>q.kind==='who'&&bunny(q.value).name===w&&c[i+1]&&c[i+1].kind==='hue'&&c[i+1].value===tied.hue);m.look=i>=0?tied:null;
  if(m.look&&(tied.done=tied.done||view.ents.some(q=>/^(carried|thrown|jailed)$/.test(q.st)&&nameOf(q.who)===w&&q.hue===tied.hue))){m.clues=c.filter((q,k)=>k!==i&&k!==i+1);m.look=null}} // caught: nobody to look for
const battery=()=>Math.max(0,1-(performance.now()-camAt)/1000/12);const LOWBAT=()=>W.desk?'Low battery! There is a chair in the Security room.':'Low battery! It charges in your pocket.';
function togglePhone(){if(!view||view.me.role!=='sergeant'||W.job||!cams().length)return;const on=phone();if(on)lastCam=on.i;if(on&&on.desk)return N.action({type:'act'}); // get up
  if(!on&&view.me.cd&&view.me.cd.phone>0)return tell(LOWBAT());if(!on)camAt=performance.now();N.action(on?{type:'phone'}:{type:'phone',cam:lastCam%cams().length})}
function nextCam(d){const p=phone();if(!p)return;const n=cams().length;lastCam=d>=100?(d-100)%n:(p.i+d+n)%n; // 100 and more: that camera exactly
  N.action({type:'phone',cam:lastCam})}
function jump(){if(view&&!view.me.isLocked&&!W.job)N.action({type:'jump'})}

// ---------- news ----------
let jokes=Date.now()%997;const joke=k=>{const s=MH.fun&&MH.fun.line&&MH.fun.line(k,jokes++);if(s)tell(s)};
const sfx=n=>MH.audio.play(n),tell=t=>{U.say(t);lastSay=performance.now()};
const nameOf=w=>bunny(typeof w==='number'?P.WHO[w]:w).name,lookText=(w,h)=>`${nameOf(w)} with a ${scarf(h)} scarf`;
const scarf=v=>(HUE[v]||HUE[0])[0],clueText=c=>c.kind==='hue'||c.k==='hue'?`a ${scarf(c.value??c.v)} scarf`:`the same fur as ${bunny(typeof(c.value??c.v)==='number'?P.WHO[c.value??c.v]:c.value).name}`;
function news(e){if(!view||!H.live())return;const mine=e.pid===N.me||e.by===N.me,thief=view.me.role==='thief',l=e.id!==undefined&&view.loot[e.id];
  if(e.x!==undefined&&e.r)W.rings.push({x:e.x,z:e.z,y:C.floorY(W,e.x,e.z),r:Math.min(e.r,7),t:0,loud:1});
  switch(e.t){
    case'got':sfx('take');if(mine)K.pop('good','Yoink!',l.n);else tell(`${pname(e.pid)} took ${l.n}.`);break;
    case'hung':sfx('clink');tell(e.s>=.9?'A perfect copy. Nobody will notice.':e.s>=.6?'A fair copy. It will pass at a glance.':'That copy is awful. Get well away from it.');break;
    case'whistle':sfx('spot');if(e.ok){W.clouds.push({x:e.x,y:C.floorY(W,e.x,e.z),z:e.z,t:1.6});if(mine)K.pop('good','Got one!');if(e.e!==view.me.eid)tell(mine?view.jail?'Got one! Quick, shut the cuffs!':'Off to the broom cupboard.':`${pname(e.by)} caught a thief.`)}else tell(mine?'That was just a visitor. You lost a whistle.':`${pname(e.by)} whistled at an innocent visitor.`);break;
    case'clang':{sfx('clang');const c=chutes()[e.id]||e,n=c.n?` in the ${c.n}`:'';if(!thief){clangs=clangs.filter(q=>q.id!==e.id);clangs.push({id:e.id,x:c.x,z:c.z,y:c.y??C.floorY(W,c.x,c.z),t:performance.now()});tell(`Clang! Somebody is at the chute${n}.`)}break}
    case'grabbed':sfx('puff');if(mine||e.pid===undefined){K.pop('good','Gotcha!','Now find a free cubicle')}break;
    case'swapped':sfx('stamp');K.pop('good','New clothes!',`You are now ${lookText(e.who,e.hue)}`);tell(`You are now ${lookText(e.who,e.hue)}. Nobody knows you.`);break;
    case'gotaway':sfx('hoo');if(thief)tell('The visitor got away, and everybody heard it!');break;
    case'tied':tied={who:e.who,hue:e.hue};sfx('hoo');K.pop('bad','Help!','A visitor, wrapped in toilet paper');tell(`The thief stole these clothes and is now ${lookText(e.who,e.hue)}. Find that bunny!`);break;
    case'busted':if(e.pid===N.me){K.pop('bad','Busted!',view.jail?'Over the shoulder you go':'Off to the broom cupboard');sfx('lose');H.shake()}break;
    case'stash':sfx('van');if(mine)K.pop('good','Thunk!',`${e.sum} of ${view.me.quota} points`);else tell(`${mine?'In the van':pname(e.pid)+(e.chute===undefined?' fed the van':' threw loot down a chute')}! ${e.sum} of ${view.me.quota} points.`);break;
    case'van':K.pop('stamp','Enough loot!',chutes().length?'To the van, or down a chute':'Everybody to the van');sfx('win');tell(chutes().length?'That is enough loot. Drive off in the van, or slide down a chute!':'That is enough loot. Get in the van and drive off!');break;
    case'photo':sfx('photo');K.pop('good','Click!','Now find a cubicle');break;
    case'sketch':sfx('stamp');if(e.s<.5)joke('badsketch');else joke('sketched');break;
    case'knocked':sfx('door');if(e.who==='sergeant'){joke('colleague');break}tell(e.host?'Aha! A thief with a hostage!':e.art?'Aha! Drawing in the toilet!':e.e===undefined?'Nobody in here.':'Oops. Just a visitor. Awkward.');break;
    case'walkedin':sfx('miss');H.shake();if(e.host)tell('A guard opened the door! Run!');else if(e.art)tell('They saw your sketch! Run!');else joke('knock');break;
    case'queue':sfx('door');tell('Others are waiting. Out you go!');break;
    case'occupied':sfx('door');joke('occupied');break;
    case'left':if(!mine)tell(`${pname(e.pid)} went home.`);break;
    case'rope':if(e.down){sfx('win');tell('That is enough loot. One of you must climb the rope.')}else tell('Somebody is on the rope!');break;
    case'jailed':{const v=pname(e.pid);sfx('clang');if(e.pid===N.me){H.shake();K.pop('','Clonk!',MH.fun.line('jailed',jokes++))}else if(e.by!==N.me||performance.now()-keyAt>1500)tell(`${pname(e.by)} threw ${v} in jail.${thief&&!view.me.held&&view.jail?view.me.key?' You have a key. Open the door!':' Snatch a guard\'s key to open the door.':''}`);break}
    case'cuffed':sfx('clang');if(e.pid===N.me){H.shake();K.pop('bad','Cuffed!','Off to jail')}else if(e.by===N.me){K.pop('good','Click!','Cuffed');tell(view.jail?'Now carry them to jail and throw them in.':'Off to the broom cupboard.')}else tell(`${pname(e.by)} cuffed ${pname(e.pid)}.`);break;
    case'slipped':sfx('pop');if(e.pid===N.me)K.pop('good','Slipped out!','Run!');else if(e.by===N.me){H.shake();K.pop('bad','They slipped out!','Be faster with the cuffs')}else tell(`${pname(e.pid)} slipped out of the cuffs!`);break;
    case'wriggle':if(!mine||!MH.wiggle)sfx('pop');if(mine)slipped=true;if(e.pid===N.me)K.pop('good','Wriggle!','You are free. Run!');else tell(e.by===N.me?'They wriggled free! Next time, walk faster.':`${pname(e.pid)} wriggled free.`);break;
    case'alerted':U.heard(1);break;
    case'alert':alarm=1.3;sfx('alert');break;
    case'taped':sfx('tape');if(thief)tell('A guard put caution tape on some art.');break;
    case'power':sfx(e.on?'poweron':'poweroff');K.pop(e.on?'':thief?'good':'bad',e.on?'Ding!':'Zap!',e.on?'The lights are back':'Lights out');if(!e.on)tell(thief?'Dark! The cameras are blind.':'Somebody cut the power. Fix it!');break;
    case'snatched':sfx('jingle');K.pop('good','Swipe!',view.me.team.some(jailed)?'Now open the jail!':'You have the jail key');break;
    case'needkey':sfx('miss');tell('You need the key. Snatch it from a guard, from behind.');break;
    case'gotkey':sfx('jingle');keyAt=performance.now();tell(num(view.me.load)?'They had your key! Now it is yours again.':W.desk&&hyp(W.desk,view.me)<2?'A new key. Hold on to this one.':view.jail&&hyp(view.cup,view.me)<3?'Jail locked. You have your key again.':'You have your key again.');break;
    case'prison':sfx(e.pid===N.me?'prison':'clang');if(e.pid===N.me)K.pop('bad','No tries left!','Only a friend with a key can let you out');else tell(thief?`${pname(e.pid)} has no tries left. Get a guard\'s key and open the jail!`:`${pname(e.pid)} has no tries left. Watch your key!`);break;
    case'last':sfx('spot');tell(thief?'All of you are in jail. Break out now, or it is over!':'All thieves are in jail. Guard the door!');break;
    case'shout':sfx('hoo');shouts.set(e.e,{t:performance.now(),s:MH.fun.line('shout',e.k)});break;
    case'freed':sfx('door');if(!view.jail){tell(thief?'Out of the cupboard, in new clothes.':'A thief got out of the cupboard, in new clothes.');break}
      if(thief&&!view.me.isLocked&&wasIn){K.pop('good','Free!',MH.fun.line('jailout',jokes++));tell('You have new clothes. Nobody knows you.');break}
      tell(e.how==='friend'?'Somebody opened the jail with a key. Everybody is out, in new clothes.':e.how==='rust'?'The rusty jail door fell open. A thief is out!':`${thief?'A friend':'A thief'} broke out of jail, in new clothes!`);break;
    case'back':if(thief)tell('Some loot went back on show.');break;
    case'late':sfx('miss');tell('A friend already swapped that one.');break;
    case'clean':sfx('click');tell('This one is genuine.');break;
    case'old':tell('Already reported.');break;
    case'found':sfx('hoo');tell(`${mine?'A copy!':pname(e.by)+' found a copy.'} Swapped ${['moments ago','within the last minute','a while ago'][e.age]}.${e.back?' The real one is back.':''}${e.clue?` The thief wore ${clueText({k:e.clue,v:e.v})}.`.replace('wore the same','has the same'):''}`);break;
    case'searched':sfx(e.n?'take':'step');tell(e.n?`Found ${e.n} stolen ${e.n===1?'piece':'pieces'} under the laundry.`:'Nothing but laundry.');break;
    case'raid':sfx('miss');tell(`The Sergeants emptied a basket. ${e.sum} of ${view.me.quota} points left.`);break;

    case'gasp':sfx('hoo');if(!thief)tell('Somebody gasped. Is a frame empty?');break;
    case'squeak':sfx('miss')}}

// ---------- on-screen labels ----------
const VERB={steal:'to take it',paint:'to hang a copy',photo:'to take a photo',sketch:'to sketch it',cut:'to swap it',stall:'to shut the door',van:'to throw it in',eat:'to buy a snack',knock:'to knock',stash:'to drop it in the basket',escape:'to climb the rope',throw:'to throw them in',jail:'to break out',snatch:'to snatch the key',key:'to take a new key',free:'to open the door',pick:'to pick the lock',search:'to search the basket',inspect:'to inspect it',pose:'to pose',chute:'to throw it down the chute',slide:'to slide out',swap:'to swap clothes',desk:'to watch the cameras'};
const DOING={snatch:'Snatching',chute:'Throwing it down',slide:'Sliding out',grab:'Grabbing',swap:'Swapping clothes',key:'Looking for a new key',van:'Throwing it in',drive:'Starting the van',knock:'Knocking',stash:'Hiding it',escape:'Climbing',throw:'Throwing them in',drop:'Putting them down',free:'Opening the door',pick:'Picking the lock',search:'Searching',inspect:'Inspecting'};
const INTRO={thief:n=>['Thief',`You look like ${bunny((ent()||{}).who).name}. Act like a visitor, steal art and throw it in the van${chutes().length?' or down a chute':' outside'}. Get ${n.quota} points, then get out.`],sergeant:()=>solo()?['Sergeant',`${view.thieves} of these visitors ${view.thieves===1?'is a thief':'are thieves'}. Find fake art, see who runs or jumps, then whistle, cuff them and carry them to jail. Catch ${view.thieves===1?'the thief':'them all'} before closing time.`]:['Sergeant','Thieves look like visitors. Find fake art, watch the cameras, then whistle, cuff the thief and carry them to jail.']};
// The first time alone as the Sergeant: four small lessons, one after the other, each gone when you have done it
const LESSON=[
 {of:'walk',k:()=>K.touch?ic('move'):'<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>',t:()=>K.touch?'Left thumb walks, right thumb looks around.':'Walk. Move the mouse to look around.'},
 {of:'check',k:()=>K.touch?'<kbd class="b">Act</kbd>':'<kbd>E</kbd>',t:()=>`Follow the arrow to some art. ${K.touch?'Tap Act':'Press E'} to see if it is real.`},
 {of:'phone',k:()=>K.touch?'<kbd class="b">Cams</kbd>':'<kbd>C</kbd>',t:()=>'Look into any room with your phone.'},
 {of:'whistle',k:()=>K.touch?'<kbd class="b">Whistle</kbd>':'<kbd>F</kbd>',t:()=>'Somebody runs, jumps or paints? Get close and whistle!'}];
const chutes=()=>W&&W.chutes||[];
let lesson=9,walked=0,lessonT=0,okay=0,lastAt=null;
function learnt(){lesson=solo()&&load('dibs-guard')!=='1'?0:9;walked=lessonT=okay=0;lastAt=null}
const taught=of=>{const l=LESSON[lesson];if(l&&l.of===of&&!okay&&introT<=0)okay=.8};
function teach(dt){const m=view.me;if(introT>0||lesson>3)return;if(lastAt)walked+=Math.min(.5,hyp(lastAt,m));lastAt={x:m.x,z:m.z};lessonT+=dt;
  if(walked>4)taught('walk');if(m.hold&&m.hold.type==='inspect')taught('check');if(m.phone!==null)taught('phone');if(lessonT>12&&lesson===3)taught('whistle');
  if(okay&&(okay-=dt)<=0){okay=lessonT=0;if(++lesson>3)store('guard','1')}}
function hint(now){ // one line of help that follows what is going on
  const m=view.me,r=m.role;let key='',html='',t=7;const line=(i,s)=>`<span class="k">${ic(i)}</span><p>${s}</p>`;
  if(spying()){K.coach('','');return}
  if(introT>0){const[a,b]=INTRO[r](m);key='intro';html=`<div><p><b class="role">You are ${solo()?'the':'a'} ${a}</b></p><p>${b}</p></div>`;t=1e9}
  else if(m.held==='pinned'||race(m.job)){key='race'}
  else if(m.held==='carried'){key='held'+!!MH.wiggle;html=MH.wiggle?'':line('eye2',`A Sergeant carries you to jail. ${K.touch?'Tap Shout':'Press F'} to make a scene.`);t=1e9}
  else if(m.held){const n=m.tries;key='cell'+n+m.prison;html=line('key',m.prison?`No tries left. A friend with a key can let you out. ${canWatch()?'Shout, or watch them.':'Shout!'}`:`${n===1?'This is your last try.':n>1?`You have ${n} tries to break out.`:'You are in jail.'} A friend with a key can let you out.`);t=1e9}
  else if(m.isLocked){key='lock'+m.pins;html=line('key',m.pins?`Locked in the broom cupboard. You have ${m.pins>1?m.pins+' hairpins':'a hairpin'}, so pick the lock.`:'Locked in the broom cupboard. A teammate can let you out.');t=1e9}
  else if(r==='thief'){
    if(num(m.host)){key='host'+(m.stall!==null);html=line('swap',m.stall!==null?'The door is shut. Now swap clothes!':'Take your visitor to a free cubicle and swap clothes. Be quick, before they get away.')}
    else if(m.stall!==null){key='stall';html=line('door','Door shut. Nobody can see you, but a Sergeant can knock.')}
    else if(view.jail&&m.team.some(jailed)){key='mate'+!!m.key;html=line(m.key?'friend':'key',m.key?'You have the key. Open the jail, and everybody gets out.':'A friend is in jail. Sneak up behind a guard and snatch the key.')}
    else if(m.wet>0){key='wet';html=line('act','Wet paint on your paws. Mingle until it dries.')}
    else{key='find';html=line('eye1','Pick a piece no Sergeant can see. Admiring it first makes it easier.')}}
  else if(r==='sergeant'){
    if(lesson<4&&m.phone===null){const l=LESSON[lesson];key='learn'+lesson+(okay?'ok':'');t=1e9;html=`<span class="k">${okay?ic('tick'):l.k()}</span><div><p>${l.t()}</p><div id="dots" aria-hidden="true">${LESSON.map((_,i)=>`<i class="${i<lesson||i===lesson&&okay?'d':i===lesson?'c':''}"></i>`).join('')}</div></div>`}
    else if(m.phone!==null){key='phone'}
    else if(num(m.load)){key='load';html=line('key','Follow the arrow to the jail. Too slow, and they wriggle free.')}
    else if(m.stall!==null){key=m.queue!==null?'queue':'stall';html=m.queue!==null?line('clock',`All cubicles are full. You have ${Math.ceil(m.queue)} seconds.`):line('door','Hide here and wait. Thieves only see a shut door.')}
    else if(m.cd&&m.cd.phone>0&&W.desk){key='charge';html=line('phone','The phone is charging. The Security room has big screens and a chair.')}
    else if(m.trails.length){key='trail';html=line('act','Fresh paint prints! Follow them.')}
    else{key='patrol';html=line('eye1','Look for wonky art. Your phone can show you any room.')}}

  if(key==='queue')tipT=t;if(key!==tipKey){tipKey=key;tipT=t}
  K.coach(tipT>0&&!W.job?html:'',key+K.touch)}
let alarm=0;
function spy(m){const b=document.getElementById('spy'),on=spying();if(b.hidden===on){b.hidden=!on;document.body.classList.toggle('spy',on)}if(!on)return;const q=m.team.find(o=>o.eid===m.watch),n=m.friends===undefined?2:m.friends;put(b.querySelector('b'),q?`Watching ${pname(q.pid)}`:friend()?'Watching a friend':'Nobody to watch');put(b.querySelector('span'),q&&!friend()?'Hiding right now. Shhh!':m.prison?'A friend with a key can let you out':`${m.tries===1?'1 try':m.tries+' tries'} left, or a friend with a key`);for(const x of b.querySelectorAll('[data-w]'))x.hidden=n<2;const X=document.getElementById('spyX'),t=(tryable(m)?'Break out':'Back to jail')+(K.touch?'':` <kbd>${tryable(m)?'E':'Q'}</kbd>`);if(X._t!==t)X.innerHTML=X._t=t}
function hud(w,v,dt){
  if(!view||w!==W)return;const m=view.me,el=K.el,r=m.role,T=K.touch,e=ent();introT-=dt;tipT-=dt;if(W.job||m.held||num(m.load))introT=0;teach(dt);
  alarm-=dt;spy(m);{const c=m.held==='jailed';if(document.body.classList.contains('cell')!==c)document.body.classList.toggle('cell',c);const f=race(W.job);if(document.body.classList.contains('race')!==f)document.body.classList.toggle('race',f)}K.belt(r!=='sergeant'&&!!m.key,'Stolen jail key');
  if(r==='sergeant')known(m);K.card(!!v.game,v.game&&v.game.big);hint();
  const thieves=view.roster.filter(q=>q.kind==='locked'||q.kind==='prison').length;
  const goal=MH.fun&&MH.fun.teamGoal?MH.fun.teamGoal(view):null;
  const sub=`${clock(view.left)} left${r==='thief'&&m.wet>0?`, paint dries in ${Math.ceil(m.wet)}`:r==='sergeant'?`, ${m.whistles} ${m.whistles===1?'whistle':'whistles'}, ${thieves} of ${view.thieves} caught`:''}`;
  K.need(m.stashed,r==='thief'&&view.van?m.quota:0,r==='thief'?(m.bag||[]).reduce((n,id)=>{const l=view.loot[id]||{};return n+(l.master||l.k==='S'?3:l.k==='f'?2:1)},0):0);
  if(goal)K.goal(goal,m,v.yaw,sub);else K.set(el.os,sub);

  let s=0,t='';if(r==='thief'){s=m.isLocked?2:m.heat>.55?2:m.heat>.25?1:0;t=race(m.job)||m.held==='carried'?'Caught!':m.held?'In jail':m.isLocked?'Locked up':['Blending in','Looking shifty','Very suspicious'][s]}
  else if(r==='sergeant'){const c=m.clues[m.clues.length-1];t=m.stun?'So embarrassed':m.look&&!num(m.load)?`Now: ${lookText(m.look.who,m.look.hue)}`:m.stun?'So embarrassed':num(m.load)?'Got one!':c?`Clue: ${clueText(c)}`:'On patrol';s=c?1:0}else t='Just a visitor';
  if(el.st.dataset.s!=s)el.st.dataset.s=s;K.set(el.st,ic(r==='sergeant'?'eye1':'eye'+s)+t,1);K.level(r==='thief'?s:0);el.vig.classList.toggle('on',alarm>0);
  wasIn=!!m.held;const b=r!=='sergeant'?blend():null,one=m.held?['eye2','Shout',null]:r==='sergeant'?['whistle','Whistle',m.whistles]:['blend',b?b[1]:'Blend',null],two=m.held==='jailed'?canWatch()&&!spying()?['watch','Watch friends']:null:r!=='thief'||m.isLocked?null:num(m.host)?['cross','Let go',false,m.hostLeft]:m.swaps>0&&m.stall===null?['hostage','Grab',!num(m.grab)]:null;
  if(T){K.set(el.tT,`${ic(one[0])}${one[1]}${one[2]===null?'':`<i>${one[2]}</i>`}`,1);el.tS.hidden=!two;if(two)K.set(el.tS,ic(two[0])+two[1]+(two[3]?`<i>${two[3]}</i>`:''),1);el.tS.classList.toggle('dim',!!(two&&two[2]));K.set(el.tN,ic('run')+'Run',1);K.set(el.tJ,ic('jump')+'Jump',1);el.tT.classList.toggle('dim',r!=='thief'&&(m.cool>0||m.stall!==null||num(m.load)||r==='sergeant'&&!mark));el.tA.classList.toggle('hot',!!m.near)}
  else{K.set(el.tc,`${ic(one[0])}<span>${one[2]===null?one[1]:one[2]}</span><kbd>F</kbd>`,1);el.tc.className=one[2]===0?'none':'';el.sc.className='';el.sc.hidden=!!m.held;el.tc.hidden=!!(m.held&&W.job);el.sc.hidden=!!m.held&&!two;el.sc.classList.toggle('none',!!(two&&two[2]));K.set(el.sc,two?`${ic(two[0])}<span>${two[1]}${two[3]?' '+two[3]:''}</span><kbd>Q</kbd>`:`${ic('run')}<span>Run</span><kbd>Shift</kbd>`,1)}
  const L=lastBox(),n=num(view.last)?Math.ceil(num(view.left)?Math.min(view.last,view.left):view.last):0;if(L.hidden===!!n)L.hidden=!n;if(n){const t=`<small>${r==='sergeant'?'Jailbreak ends in':'Break out!'}</small>${n}`;if(L._t!==t)L.innerHTML=L._t=t}
  {const run=!T&&!!two&&!m.held;if(el.kc.hidden===run)el.kc.hidden=!run;if(run)K.set(el.kc,`${ic('run')}<span>Run</span><kbd>Shift</kbd>`,1)}K.mute();K.measure(dt);
  // the map: what this role may know
  const M=W.marks;M.dots.length=M.people.length=M.rim.length=0;view.loot.forEach((l,i)=>{const c=m.checks[i],q=m.states[i];M.dots.push({x:l.x,z:l.z,c:l.tape||l.shut>0?'#6e5a3a':r==='sergeant'?(c==='F'?'#ff4d5e':c==='k'?'#2fd0c4':'#fbeee3'):r==='thief'&&(q!=='r'||l.back)?'#8d5460':'#fbeee3'})});
  for(const q of view.ents)if(q!==e&&q.sgt)M.people.push({x:q.x,z:q.z,c:'#ffb84d'});for(const q of m.team){const o=view.ents.find(o=>o.id===q.eid);if(o)M.people.push({x:o.x,z:o.z,c:'#2fd0c4'})}
  if(r==='thief'){for(const q of view.baskets)M.rim.push({x:q.x,z:q.z,c:'#2fd0c4',hide:m.carry===null});if(goal&&goal.at)M.rim.push({x:goal.at.x,z:goal.at.z,c:'#ffd36b'});M.rim.push({x:W.ex.x,z:W.ex.z,c:m.rope?'#2fd0c4':'#8fb5ae'});if(m.team.some(jailed)&&!view.jail)M.rim.push({x:view.cup.x,z:view.cup.z,c:'#ffb84d'})}
  if(view.jail){const hot=num(m.load)||r==='thief'&&!m.held&&!!m.key&&m.team.some(jailed);M.rim.push({x:view.cup.x,z:view.cup.z,c:hot?'#ffb84d':'#d9c8bd',sign:2,hide:!hot})}
  const P0=view.power;if(P0){const hot=r==='sergeant'&&!P0.on;M.rim.push({x:P0.x,z:P0.z,c:hot?'#ff4d5e':'#ffe27a',sign:3,hide:!hot})}
  for(const a of view.alerts||[])M.rim.push({x:a.x,z:a.z,c:'#ff4d5e',rope:1});
  clangs=clangs.filter(c=>performance.now()-c.t<3000);for(const c of clangs)M.rim.push({x:c.x,z:c.z,c:'#ff7d6b',rope:1});
  if(r==='sergeant'&&W.desk)M.rim.push({x:W.desk.x,z:W.desk.z,c:'#7fd0f5',sign:1});
  if(r==='sergeant')for(const q of view.baskets)M.rim.push({x:q.x,z:q.z,c:'#c98f52',hide:1});
  // pointers in the world
  if(!W.job){
    const near=a=>a.slice().sort((a,b)=>hyp(a,m)-hyp(b,m))[0];
    if(r==='thief'&&!m.isLocked){const o=(m.rope||m.bag.length)&&view.van&&(MH.fun&&MH.fun.exit&&MH.fun.exit(view)||W.ex),g=o?[o,o.chute?'Chute':'Van','#2fd0c4',1.6]:!view.jail&&m.team.some(jailed)?[view.cup,'Friend','#ffb84d',2.4]:null;if(g&&hyp(g[0],m)>1.4)K.pin(W,v,g[0],g[1],g[2],g[3]);
      if(view.jail&&!spying()&&m.team.some(jailed)){const k=m.key?null:MH.fun&&MH.fun.keeper&&MH.fun.keeper(view),o=m.key?view.cup:k;if(o&&hyp(o,m)>1.4)K.pin(W,v,o,k?'Snatch the key':'Open the jail','#ffb84d',2.4)}} // first the key, then the door
    if(num(m.load)&&hyp(view.cup,m)>1.4)K.pin(W,v,view.cup,'Jail','#ffb84d',2.4);
    if(m.phone!==null||spying()){K.minimap(W,v);return}
    for(const c of clangs)if(hyp(c,m)>1.4)K.pin(W,v,c,'Clang!','#ff7d6b',1.9);
    if(r==='thief'&&num(m.grab)&&!num(m.host)&&m.stall===null){const q=view.ents.find(o=>o.id===m.grab);if(q)K.tag(v.project(q.x,q.y+1.5,q.z),T?'Grab':'Q: grab','#fbeee3',1)}
    if(r==='sergeant'&&P0&&!P0.on&&!num(m.load)&&hyp(P0,m)>1.6)K.pin(W,v,P0,'Power','#ffe27a',1.9);
    if(r==='sergeant'&&W.desk&&m.cd&&m.cd.phone>0&&hyp(W.desk,m)>1.8&&hyp(W.desk,m)<14)K.pin(W,v,{x:W.desk.x,z:W.desk.z,y:W.desk.y},'Security','#7fd0f5',2.2);
    for(const q of view.ents){const team=m.team.find(o=>o.eid===q.id),n=team?pname(team.pid):q.sgt&&q!==e?q.name:'';if(!n||hyp(q,m)>13||!can(m,q))continue;K.tag(v.project(q.x,q.y+(q.sgt?1.95:1.5),q.z),n,team?'#2fd0c4':'#ffb84d')}
    if(mark&&m.cool<=0)K.tag(v.project(mark.x,mark.y+1.5,mark.z),T?'Whistle':'F: whistle','#fbeee3',1);
    const at=(o,up)=>{const q=v.project(o.x,(o.y??W.p.y)+up,o.z);return q&&!q.behind?q:{x:v.w/2,y:v.h*.45}};
    for(const e2 of view.ents)if(r==='thief'&&e2.sgt&&e2.key===0&&m.key&&hyp(e2,m)<6)K.tag(v.project(e2.x,e2.y+2.2,e2.z),'No key, no clue','#ffd36b');
    for(const[id,s]of shouts){const q=view.ents.find(o=>o.id===id);if(performance.now()-s.t>2400||!q)shouts.delete(id);else K.tag(v.project(q.x,q.y+(q.st==='carried'?2.05:1.25),q.z),s.s,'#ffd36b',1)}
    if(m.held){const y=v.game?0:at(W.p,m.held==='carried'?2.3:n?1.1:1.75);if(m.held==='jailed'&&!m.near){if(m.next>0)K.bubble(y.x,y.y,[`Next try in ${Math.ceil(m.next)}`])}else if(m.near)K.bubble(y.x,y.y,[T?'Tap':'Press',{k:T?'Act':'E'},VERB.jail],m.tries===1?'Last try. A friend can still help':m.tries?`${m.tries} tries left`:'It is really hard');K.minimap(W,v);return}
    if(m.hold){const q=at(m,1.9);K.bubble(q.x,q.y,[DOING[m.hold.type]||'Working'],'',m.hold.k)}
    else if(!m.near&&!m.hold&&r==='thief'&&!m.isLocked&&view.jail&&m.team.some(jailed)&&hyp(view.cup,m)<1.5){const q=at(view.cup,1.5);K.bubble(q.x,q.y,['The lock is too new'],'It opens in a moment')} // the door stays shut for a while after somebody went in
    else if(m.near&&!(m.near.type==='inspect'&&m.checks[m.near.id]==='F')){const n=m.near.type==='nokey'?{...view.cup,type:'nokey'}:m.near,own=(n.type==='stall'||n.type==='swap')&&m.stall!==null&&view.stalls[m.stall],q=own?at({x:own.x+own.dx*1.1,z:own.z+own.dz*1.1,y:own.y},.35):n.type==='pick'?{x:v.w/2,y:v.h*.5}:at(n,n.type==='pose'?1.7:n.type==='steal'||n.type==='inspect'||n.type==='paint'?2.4:1.5),l=n.id!==undefined&&['steal','paint','photo','cut'].includes(n.type)&&view.loot[n.id];if(n.type==='nokey')K.bubble(q.x,q.y,['You need the key'],'Snatch it from a guard');else K.bubble(q.x,q.y,[T?'Tap':'Press',{k:T?'Act':'E'},n.label==='Drive off'?'to drive off':n.label==='Open the door'?'to open the door':n.type==='power'?r==='thief'?'to cut the power':'to fix the power':VERB[n.type]||''],l?`${l.n}, ${l.master||l.k==='S'?3:l.k==='f'?2:1} ${!l.master&&(l.k==='v'||l.k==='s')?'point':'points'}`:'')}}
  K.minimap(W,v)}

// ---------- what the connection tells us ----------
N.on('available',()=>H&&H.menuShown()&&!screen&&(link&&code?open():U.menu()));
const here=new Map();let ending=false; // ending: the picture stands still, or the replay runs, and the results are not up yet
N.on('lobby',r=>{if(cutAt)mended();pausedWho();if(r.state==='play'&&H&&H.live())for(const p of r.players){const was=here.get(p.pid);if(p.pid!==N.me&&p.playing&&was!==undefined&&was!==p.on)tell(p.on?`${p.name} is back.`:`${p.name} lost the line.`)}here.clear();for(const p of r.players)here.set(p.pid,p.on);
  startsAt=r.startIn===null?0:performance.now()+r.startIn*1000;if(!H||H.live()||ending||screen==='results')return;if(screen!=='room'){screen='room';drawn='';if(!H.menuShown())H.menu()}if(r.state==='play'&&me()&&me().playing)return;draw()});
N.on('start',()=>{wigOff();ending=false;view=null;res=null;H.wait()});
N.on('view',v=>{if(cutAt)mended();if(!view&&v.me)begin(v)});
N.on('event',news);
N.on('ack',a=>{if(a.ok||!a.action||!view)return;const t=a.action.type;if(t==='gaze'||t==='chat')N.action({type:'sit'});else if(t==='whistle')tell('Not close enough.');else if(t==='job')sent=null});
N.on('end',r=>{wigOff();const was=H.live();res=r;view&&(W.job=null);if(solo()&&r){tally=count(r);H.reward(level,tally.stars,tally.sum,r.time)}ending=true;const show=()=>{if(N.state==='off'||res!==r)return;ending=false;screen='results';drawn='';H.over();draw()};if(!was)return show();const w=r&&r.players.find(p=>p.pid===N.me);sfx(w&&w.won?'win':'lose');H.freeze();setTimeout(()=>{if(N.state==='off'||res!==r)return;if(!(r&&r.reveal&&H.film(r,show)))show()},1100)}); // first the replay and who was who, then the results
// No internet: one big message over everything, for as long as nothing arrives. It goes away by itself.
let cutAt=0,cutT=0;const netBox=()=>document.getElementById('net');
function cut(since){if(solo()||!N.room||cutAt)return;clearTimeout(cutT);cutAt=performance.now()-Math.min(6e4,Math.max(0,since||0));const b=netBox();b.className='';b.innerHTML='<div><i class="spin" aria-hidden="true"></i><p role="alert"><b>No internet</b><span>Reconnecting...</span></p><small></small><button hidden>Leave</button></div>';b.hidden=false;
  b.querySelector('button').onclick=()=>{mended(true);close();N.leave();H.menu()};sfx('miss');cutTick()}
function cutTick(){if(!cutAt)return;const s=(performance.now()-cutAt)/1000,b=netBox();put(b.querySelector('small'),`${Math.floor(s)} ${Math.floor(s)===1?'second':'seconds'}. You get your place back.`);const g=b.querySelector('button');if(s>5&&g.hidden){g.hidden=false;H.hands()}} // the mouse is free now, so that Leave can be clicked
function mended(quiet){if(!cutAt)return;cutAt=0;const b=netBox();if(quiet){b.hidden=true;return}b.className='ok';b.innerHTML='<div><p role="status"><b>You are back!</b></p></div>';sfx('pop');H.grab();cutT=setTimeout(()=>{b.hidden=true},1600)}
setInterval(cutTick,250);window.addEventListener('offline',()=>cut(0));
N.on('slow',e=>{const s=e&&e.since;cut(s>1e11?Date.now()-s:s>0?performance.now()-s:2500)});N.on('fine',()=>mended());
N.on('lost',()=>cut(0));
N.on('back',()=>{err='';mended();if(!H.live()&&screen)draw()});
N.on('error',e=>{busy=false;err=e.text||'Something went wrong.';if(H.live())tell(err);else if(screen)draw()});
N.on('closed',e=>{if(/removed you/.test(e.text))code='';wigOff();mended(true);ending=false;view=null;close();H.menu();screen='enter';err=e.text;drawn='';draw()});
document.addEventListener('pointerdown',e=>{if(sure.pid&&!(e.target.closest&&e.target.closest('.kx'))){clearTimeout(sure.off);unsure()}},true); // a tap anywhere else means no
setInterval(()=>{tick1();if(screen==='room'&&(wish.name||wish.ready))draw()},250);
setInterval(()=>{if(screen==='room'&&err&&performance.now()-errT>6000){err='';draw()}},1100);

MH.team={dance,emote,spec,watch,get watching(){return spying()},click,back,open,pause,tick,hud,act,first,second,jump,phone,togglePhone,nextCam,finishJob,cancelJob,jobNoise,
  init(h){H=h;const X=document.getElementById('spyX');if(X)X.onclick=()=>{X.blur();if(view)tryable(view.me)?goBack():spec(false)};if(N.canResume())N.resume();else if(N.available())link&&code?open():U.menu()},
  ready:()=>N.available(),canSolo:()=>!!N.solo,solo:start,resume(){if(solo())N.pause(false)},controls,get level(){return level},actors:makeRig,get cut(){return cutAt>0},quit(){wigOff();ending=false;mended(true);if(solo())N.leave();view=null;W=null},
  mood:()=>!view?null:view.left<30||view.me.heat>.55?'alert':'calm',
  get view(){return view},get screen(){return screen}};
})();
