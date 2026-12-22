// Dibs After Dark UI: menu, panels, HUD, touch pad, coaching and the 2D overlay (prompts, minimap, dial, alerts).
window.MH=window.MH||{};
(()=>{
const TAU=Math.PI*2,$=s=>document.querySelector(s),body=document.body;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),hyp=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const adiff=(a,b)=>{let d=(b-a)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d};
const fmt=t=>`${t/60|0}:${String(t%60|0).padStart(2,'0')}`;
const INK='#2b0a16',CREAM='#fbeee3',TEAL='#2fd0c4',GOLD='#ffcf6b',AMBER='#ffb84d',RED='#ff4d5e';
const calm=matchMedia('(prefers-reduced-motion: reduce)');
// Upgrades: key, name, what it does, first price (level 2 costs double)
const UP=[['claw','Soft socks','Your footsteps carry less far',300],['talon','Quick paws','Easier stealing games, wider safe notches',400],['bag','Silk satchel','Loot slows you down less',350],['pocket','Deep pocket','One more trinket on every job',250]];
const price=(save,k)=>{const u=UP.find(u=>u[0]==k),v=save?.up?.[k]||0;return u&&v<2?u[3]*(v+1):null};

// The bunnies come from actors.js; this list only stands in when it is missing
const CAST=[['dibs','Dibs','Calls dibs on everything shiny.','#33507f'],['pudge','Pudge','Came for the art, stayed for the cafe.','#d98a5b'],['noodle','Noodle','Mostly ears and legs.','#7fb069'],['patches','Patches','Held together by thread and nerve.','#c65f7c'],['crumb','Crumb','Small, quick and full of biscuit.','#d9a441'],['moth','Moth','Likes lamps. A bit too much.','#9a86c9']].map(([id,name,line,color])=>({id,name,line,color}));
const cast=()=>MH.CAST?.length?MH.CAST:CAST,who=()=>cast().find(c=>c.id==save.who)||cast()[0];
const tint=c=>{const s=typeof c=='number'?'#'+c.toString(16).padStart(6,'0'):String(c);return /^#[0-9a-f]{3,8}$/i.test(s)?s:TEAL};

const PIC={
 star:'<path class="f" d="M12 2.6l2.8 6 6.5.8-4.8 4.5 1.3 6.5L12 17.2l-5.8 3.2 1.3-6.5L2.7 9.4l6.5-.8z"/>',starO:'<path d="M12 4l2.4 5.1 5.5.7-4.1 3.8 1.1 5.5-4.9-2.7-4.9 2.7 1.1-5.5-4.1-3.8 5.5-.7z"/>',
 trinket:'<circle cx="12" cy="15" r="6"/><path class="f" d="M8.2 6l1.8-3h4l1.8 3L12 10.4z"/>',
 smoke:'<path d="M6 18.5h10.5a4 4 0 0 0 .6-7.9A5.4 5.4 0 0 0 6.8 9.7 4.5 4.5 0 0 0 6 18.5z"/><path d="M9.5 14.5c1.4-1.6 3.4-1.6 4.8 0"/>',
 ears:'<path d="M5 21.500c0-4.500 3-7 7-7s7 2.500 7 7"/><path d="M9.300 14.900C6.300 10 6.300 3 8.900 2.500s4.300 6 3.100 12"/><path d="M13.500 14.600c-.3-5 1.200-8.100 3.700-8.100 3.200 0 4.900 4.500 3.800 9-2.300-.6-2.900-3-3.900-4.700"/>',
 sneak:'<path d="M9 3h6v9l4.500 3.500a3 3 0 0 1-3.500 5L9 16.500z"/><path d="M9 7h6"/>',
 act:'<path class="f" d="M12 12c3.500 0 6 3 6 5.500S16 21 12 21s-6-1-6-3.500S8.500 12 12 12z"/><circle class="f" cx="5" cy="11" r="2"/><circle class="f" cx="9.300" cy="6.500" r="2.200"/><circle class="f" cx="14.700" cy="6.500" r="2.200"/><circle class="f" cx="19" cy="11" r="2"/>',
 pause:'<path stroke-width="3" d="M8.500 5.500v13M15.500 5.500v13"/>',
 on:'<path class="f" d="M3 9.500h4L12 5v14l-5-4.500H3z"/><path d="M15.500 9a4.500 4.500 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11"/>',off:'<path class="f" d="M3 9.500h4L12 5v14l-5-4.500H3z"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>',
 key:'<circle cx="7.500" cy="12" r="4"/><path d="M11.500 12H21v4M17 12v3"/>',
 eye0:'<path d="M3 10c4 5.500 14 5.500 18 0M6 14l-1.500 2.500M12 15.500V18.500M18 14l1.500 2.500"/>',eye1:'<path d="M2.500 13c4-5 15-5 19 0-4 4.500-15 4.500-19 0z"/><circle class="f" cx="12" cy="13" r="2.500"/>',eye2:'<path d="M2 13C6 5 18 5 22 13 18 20 6 20 2 13z"/><circle class="f" cx="12" cy="13" r="4"/>',
 look:'<circle cx="12" cy="12" r="3"/><path d="M6 8l-4 4 4 4M18 8l4 4-4 4"/>',move:'<path d="M12 3v18M3 12h18M9.500 5.500L12 3l2.500 2.500M9.500 18.500L12 21l2.500-2.500M5.500 9.500L3 12l2.500 2.500M18.500 9.500L21 12l-2.500 2.500"/>',
 whistle:'<path class="f" d="M3 9h9l8-3v5l-3.300 1A5.500 5.500 0 1 1 6 13.500V12H3z"/><path d="M13 3l1 2M9 2.500L9.500 5"/>',camera:'<path d="M4 8h3.500L9 5.500h6L16.500 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.500"/>',blend:'<circle class="f" cx="8" cy="8" r="3"/><circle class="f" cx="16.500" cy="9" r="2.500"/><path d="M2.500 19c0-3.500 2.500-5.500 5.500-5.500s5.500 2 5.500 5.500M15 14.200c3.500-.7 6.500 1.300 6.500 4.800"/>',run:'<circle class="f" cx="15" cy="4.500" r="2.200"/><path d="M6 10l4-2.500 4 1.500-2.500 5 3.500 2.500V21M11.500 14L9.500 17.500 5 18M14 9l2 3h3.500"/>',
 rope:'<path d="M12 2v14M9 6l6 2M9 10l6 2M7 17c0 5 10 5 10 0s-10-4-10 0z"/>'};
const ic=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${PIC[n]}</svg>`;
const stars=n=>`<span class="stars" role="img" aria-label="${n} of 3 stars">${[0,1,2].map(i=>i<n?ic('star'):`<span class="n">${ic('starO')}</span>`).join('')}</span>`;
const kbd=(...k)=>k.map(x=>`<kbd>${x}</kbd>`).join('');

let h={},ui,ov,g,save={cash:0,best:{},up:{}},mode='none',cur=null,touch=false,shownAt=0,refocus='',tab='cast';
const levels=()=>MH.LEVELS||[];
const NAME={E:'Act',F:'Trinket',Q:'Smoke',Shift:'Sneak'},K=k=>touch?NAME[k]:k;
const cap=k=>touch?`<kbd class="b">${NAME[k]}</kbd>`:`<kbd>${k}</kbd>`;
// Reword messages written for the keyboard when the player is on touch
const words=s=>!touch?String(s):String(s).replace(/\s*\(F( or click)?\)/g,'').replace(/\b(Hold|hold) Shift\b/g,(_,a)=>(a=='Hold'?'Tap':'tap')+' Sneak').replace(/\b(Hold|hold|Press|press|Tap|tap) (E or Space|E|Q|F|Shift)\b/g,(_,a,k)=>`${a} ${NAME[k[0]=='S'?'Shift':k[0]]}`);

// ---------- panels ----------
function setMode(m){mode=m;if(m!='play')placeCard(false);body.classList.toggle('playing',m=='play');if(m!='play')release()}
function show(cls,html){setMode('panel');ui.className=cls;ui.innerHTML=html;ui.hidden=false;shownAt=performance.now()}
function hide(){ui.hidden=true;ui.innerHTML='';ui.className=''}
const focusMain=()=>(ui.querySelector('.go')||ui.querySelector('button'))?.focus({preventScroll:true});
function dialog(title,html,quiet,same){const was=shownAt;show('over',`<div class="card" role="dialog" aria-modal="true" aria-labelledby="dt"><h2 id="dt">${title}</h2>${html}</div>`);ui.scrollTop=0;if(!quiet)focusMain();if(same)shownAt=was}
const controls=()=>`<dl class="ctl">${(touch?[['<kbd class="b">Stick</kbd>','Walk'],['<kbd class="b">Drag</kbd>','Look around, anywhere else on the screen'],[cap('E'),'Take, crack, switch or pose'],[cap('Shift'),'Walk without a sound'],[cap('F'),'Throw a lure where you look'],[cap('Q'),'One puff per job, shakes off a chase']]
 :[['<kbd>Mouse</kbd>','Look around, or left and right arrows'],[kbd('W','A','S','D'),'Walk'],[kbd('Shift'),'Hold to walk without a sound'],[kbd('E','Space'),'Take, crack, switch or pose'],[kbd('X'),'Back out of a stealing game'],[kbd('F','Click'),'Throw a lure where you look'],[kbd('Q'),'One smoke puff per job, shakes off a chase'],[kbd('P','R','M'),'Pause, restart, sound']]).map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;

function menu(s){
  if(s)save=s;cur=null;const first=ui.className!='menu',y=first?0:ui.scrollTop,LV=levels(),best=save.best||{},open=i=>!i||!!best[i-1];
  let nx=LV.findIndex((_,i)=>open(i)&&!best[i]);if(nx<0)nx=Math.max(0,LV.length-1);
  const T=[['cast','Bunnies'],['jobs','Jobs'],['shop','Upgrades'],['how','Controls']];
  const me=who(),pane={
   cast:()=>`<div class="cast" role="radiogroup" aria-label="Choose your bunny">${cast().map((c,i)=>`<button role="radio" data-c="${i}" aria-checked="${c==me}" tabindex="${c==me?0:-1}"><span class="face" style="background:${tint(c.color)}">${ic('ears')}</span><b>${esc(c.name)}</b></button>`).join('')}</div><p class="line" aria-live="polite"><b>${esc(me.name)}.</b> ${esc(me.line)}</p>`,
   jobs:()=>`<div class="list">${LV.map((l,i)=>`<button data-l="${i}" ${open(i)?'':'disabled'}><b>${esc(l.n)}</b><span class="r">${open(i)?stars(best[i]?.s||0):ic('key')}${best[i]?`<small>${fmt(best[i].t)}</small>`:''}</span><small>${open(i)?esc(l.d):'Finish the job before this one'}</small></button>`).join('')}</div>`,
   shop:()=>`<p>The fence is holding <b>${save.cash|0} coins</b> for you.</p><div class="list">${UP.map(([k,n,d])=>{const v=save.up?.[k]||0,c=price(save,k);return`<button data-u="${k}" ${c==null||save.cash<c?'disabled':''}><b>${n}</b><span class="r"><b>${c==null?'Done':c+' coins'}</b><small>Level ${v} of 2</small></span><small>${d}</small></button>`}).join('')}</div>`,
   how:()=>`<div class="sheet">${controls()}<p>The Sergeants spot you by lantern light and hear normal footsteps. Lose one and he shuffles back to his round. Earn a star for getting out, one for taking everything and one for never being seen.</p></div>`};
  show('menu',`<div class="m"><span class="ears">${ic('ears')}</span><h1>Dibs After Dark</h1><p class="lead">The museum is shut, the Sergeants are in their slippers, and ${esc(me.name)} has called dibs on everything shiny.</p>
<div class="row"><button class="go big" data-l="${nx}">Play ${esc(LV[nx]?.n||'')}</button>${MH.team?.ready()?'<button data-m="open">With friends</button>':''}${fullBtn()}</div>
<div class="tabs" role="tablist" aria-label="Menu">${T.map(([k,n])=>`<button role="tab" id="t-${k}" data-t="${k}" aria-controls="pane" aria-selected="${tab==k}" tabindex="${tab==k?0:-1}">${n}</button>`).join('')}</div>
<div id="pane" role="tabpanel" aria-labelledby="t-${tab}" style="display:grid;gap:10px">${pane[tab]()}</div></div>`);
  const f=refocus&&(ui.querySelector(refocus+':enabled')||ui.querySelector('[role=tab][aria-selected=true]'));refocus='';
  if(f)f.focus({preventScroll:true});else focusMain();ui.scrollTop=y}
// ---------- full screen ----------
const fsEl=()=>document.fullscreenElement||document.webkitFullscreenElement,installed=()=>navigator.standalone===true||!fsEl()&&matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches,isFull=()=>!!fsEl()||installed();
const fullLabel=()=>fsEl()?'Leave full screen':'Full screen',fullBtn=()=>touch&&!installed()?`<button data-a="full">${fullLabel()}</button>`:'';
function fullHelp(){const u=navigator.userAgent,inApp=/FBAN|FBAV|FB_IAB|Messenger|Instagram|TikTok|musical_ly|Line\//i.test(u),ios=/iP(hone|ad|od)/.test(u)||/Mac/.test(u)&&navigator.maxTouchPoints>1;
  const steps=inApp?[`Tap the three dots in the corner of this app’s browser.`,`Choose the option to open the page in ${ios?'Safari or Chrome':'Chrome'}.`,'Tap Full screen again there.']:ios?['Tap your browser’s Share button.','Choose Add to Home Screen.','Open Dibs from the new icon. No bars at all.']:['Open your browser’s menu.','Choose Add to Home screen, or Install app.','Open Dibs from the new icon.'];
  dialog('How to lose the bars',`<p>${inApp?'The browser inside this app cannot go full screen.':ios?'iPhone browsers do not let a page hide their bars, but a Home Screen icon does.':'This browser would not go full screen, but a Home screen icon will.'}</p><ol class="steps">${steps.map(s=>`<li>${s}</li>`).join('')}</ol>${ios&&!inApp?'<p>The icon keeps its own save, so your coins and stars start fresh there.</p>':''}<div class="row"><button class="go" data-a="back">Got it</button></div>`)}
function pause(W){dialog('Holding very still',`<p>${esc(levelName(W))}. ${prizeOf(W)?.got?'You have the prize. Get to the rope.':'You are here for '+esc(prizeOf(W)?.n||'the prize')+'.'}</p>
<div class="row"><button class="go" data-a="resume">Resume</button><button data-l="${W.i}">Restart job</button><button data-a="menu">Leave museum</button>${fullBtn()}</div>${controls()}`)}
const TIPS=['Check the map. The pale fans show what the Sergeants can see.','Throw a trinket. No Sergeant can resist shuffling over to inspect it.','Pose on an empty plinth. The Sergeants think all modern art looks like that.','Use smoke before they reach you. They will stop to cough and complain.','Sneak when they are close. Those old ears still hear footsteps.'];let tipN=0;
function lose(W){dialog(`${esc(who().name)} got nabbed`,`<p>The Sergeants put everything back and tutted the whole time.</p><p>${TIPS[tipN++%TIPS.length]}</p><div class="row"><button class="go" data-l="${W.i}">Try again</button><button data-a="menu">Leave museum</button></div>`)}
function win(W,r){const LV=levels(),i=W.i,L=LV[i]||{},nx=LV[i+1];
  dialog(nx?`${esc(who().name)} called it. No take-backs`:`${esc(who().name)} owns the place now`,`${stars(r.stars)}<dl class="sum"><dt>Pieces taken, ${r.taken} of ${r.total}</dt><dd>${r.cash}</dd><dt>${r.unseen?'Never seen':'You were seen'}</dt><dd>${r.unseen?150:0}</dd><dt>Time ${fmt(W.t)}, target ${fmt(L.par||0)}</dt><dd>${r.fast?100:0}</dd><dt class="t">Coins earned</dt><dd class="t">${r.sum}</dd></dl>
<div class="row">${nx?`<button class="go" data-l="${i+1}">Next: ${esc(nx.n)}</button>`:''}<button ${nx?'':'class="go"'} data-l="${i}">Replay</button><button data-a="menu">Jobs and upgrades</button></div>`)}
const levelName=W=>W.L?.n||levels()[W.i]?.n||'',prizeOf=W=>W.loot.find(l=>l.prize);

function click(e){const b=e.target.closest('button');if(!b||b.disabled)return;
  if(ui.className=='over'&&performance.now()-shownAt<350)return; // a key still held from play must not press the button
  const d=b.dataset;MH.audio?.unlock();if(d.m){refocus='';return MH.team?.click(d.m,b)}
  if(d.t){tab=d.t;refocus='#t-'+tab;menu();return}
  if(d.c!=null)return pick(+d.c);
  if(d.u){refocus=`[data-u=${d.u}]`;h.buy?.(d.u);if(refocus)menu();return}
  if(d.l!=null)h.start?.(+d.l);else if(d.a=='resume'){hide();if(cur)play(cur);h.resume?.()}else if(d.a=='menu')h.menu?.();else if(d.a=='full')h.full?.();else if(d.a=='back')MH.team?.back()||(cur?pause(cur):menu())}
function pick(i){const c=cast()[i];if(!c)return;refocus=`[data-c="${i}"]`;h.pick?.(c.id);if(refocus){save.who=c.id;menu()}} // main.js normally redraws the menu itself
function panelKeys(e){
  const rb=e.target.closest?.('[role=radio]');if(rb){const n={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.code],l=cast().length;if(n){e.preventDefault();return pick((+rb.dataset.c+n+l)%l)}}
  if((e.code=='Space'||e.code=='Enter')&&e.repeat)return e.preventDefault();
  if(e.target.role=='tab'||e.target.getAttribute?.('role')=='tab'){const t=['cast','jobs','shop','how'],i=t.indexOf(tab),n=e.code=='ArrowRight'?1:e.code=='ArrowLeft'?-1:0;if(n){e.preventDefault();tab=t[(i+n+4)%4];refocus='#t-'+tab;menu()}}
  if(e.code=='Tab'&&ui.className=='over'){const b=[...ui.querySelectorAll('button')],a=b.indexOf(document.activeElement);if(e.shiftKey?a<=0:a==b.length-1){e.preventDefault();b[e.shiftKey?b.length-1:0].focus()}}}

// ---------- play state and coaching ----------
let C={},done={},okT=0,step=-1,tipT=0,sayT=0,hint=null,hintT=0,seenHint={},unlockT=0,lastYaw=null,lastP=null,cardKey='',stateN=0;
const STEPS=['look','move','sneak','take','escape'];
function play(W){hide();setMode('play');document.activeElement?.blur?.();el.tT.hidden=el.tS.hidden=false;el.tT.classList.remove('dim');set(el.tN,ic('sneak')+'Sneak',1);
  if(cur===W)return; // resuming the same job
  const again=cur&&cur.i===W.i;cur=W;map=null;sayT=0;hintT=0;hint=null;okT=0;unlockT=0;lastYaw=lastP=null;cardKey='';
  $('#say').hidden=true;C={yaw:0,walk:0,sneak:0};if(!again&&W.i==0&&!save.best?.[0])done={};if(W.i==0){done.take=done.escape=false}
  coaching=W.i==0&&!save.best?.[0];tipT=W.i>0||!coaching?9:0;$('#tN').setAttribute('aria-pressed','false');set($('#obj b'),'')}
let coaching=false;
const tell={
 look:()=>[touch?ic('look'):'<kbd>Mouse</kbd>',touch?'Drag on the right side of the screen to look around.':viewLocked?'Move the mouse to look around.':'Drag with the mouse to look around, or press the left and right arrows.'],
 move:()=>[touch?ic('move'):kbd('W','A','S','D'),touch?'Push the stick to walk. You go where you look.':'Walk. You go where you look.'],
 sneak:()=>[cap('Shift'),(touch?'Tap Sneak, then walk.':'Hold Shift while you walk.')+' Wardens hear normal footsteps.'],
 take:W=>MHnear?.type=='loot'||W.p.taking>0?[cap('E'),MH.games?`${touch?'Tap':'Press'} ${K('E')} to take it. Each piece is a quick little game.`:`Keep holding ${K('E')} until it comes loose.`]:[ic('eye1'),'Follow the gold marker to the prize. Stay out of the lantern light.'],
 escape:()=>[ic('rope'),'You have it. Follow the teal marker to the rope and climb out.']};
let looked=false,lookToast=false,viewLocked=true,MHnear=null;
function coach(W,view,dt){
  if(lastYaw!=null)C.yaw+=Math.abs(adiff(lastYaw,view.yaw));lastYaw=view.yaw;
  if(lastP)C.walk+=Math.min(.5,hyp(lastP,W.p));lastP={x:W.p.x,z:W.p.z};
  if(W.p.sneak&&W.p.speed>.1)C.sneak+=dt;
  let key='',html='';
  if(hintT>0){hintT-=dt;key='h'+hint;html=hintHTML(hint)}
  else if(coaching){
    if(C.yaw>.9)done.look=true;if(C.walk>2.5&&done.look)done.move=true;if(C.sneak>.9)done.sneak=true;
    if(MHnear?.type=='loot')done.look=done.move=done.sneak=true;
    if(prizeOf(W)?.got)done.look=done.move=done.sneak=done.take=true;
    const n=STEPS.findIndex(s=>!done[s]);
    if(n!=step){if(n>step&&step>=0&&cardKey)okT=.7;step=n;if(n==1)C.walk=0}
    if(okT>0){okT-=dt;$('#coach').classList.add('ok');if(okT>0&&!W.crack&&!W.job)return}
    $('#coach').classList.remove('ok');
    if(n>=0){const [k,t]=tell[STEPS[n]](W);key='c'+n+touch+t;html=`<span class="k">${k}</span><div><p>${t}</p><div id="dots" aria-hidden="true">${STEPS.map((_,i)=>`<i class="${i<n?'d':i==n?'c':''}"></i>`).join('')}</div></div>`}
  }else if(tipT>0){tipT-=dt;const t=W.L?.tip||levels()[W.i]?.tip;if(t){key='t'+touch;html=`<p>${esc(words(t))}</p>`}}
  if(W.crack||W.job)key=html=''; // the dial needs the room
  if(key!=cardKey){cardKey=key;const c=$('#coach');c.classList.remove('ok');c.innerHTML=html;c.hidden=!html}}
const hintHTML=n=>n=='noticed'?`<span class="k">${ic('eye1')}</span><p>A warden is noticing you. Back out of the light before the eye fills.</p>`:cur?.smokeN?`<span class="k">${cap('Q')}</span><p>Run! Get out of sight, or use smoke.</p>`:`<span class="k">${ic('eye2')}</span><p>Run! Put walls between you and get out of sight.</p>`;
// ---------- the card a stealing game is played on ----------
let card=null;
function placeCard(on){
  if(!on){if(card){card=null;body.classList.remove('job')}return}
  const low=(vh<500&&vw>vh),wide=vw>900&&!low,k=low?Math.min((vh-20)/276,(vw*.5)/320,1):touch||!wide?Math.min((vw-20)/320,vh*.44/276,1.35):clamp(Math.min(vw*.3/320,vh*.46/276),1,1.5);
  const w=320*k,ht=276*k,x=low?vw-sa.r-w:wide?Math.min(vw-sa.r-w-24,vw/2+Math.max(150,vw*.12)):(vw-w)/2,y=low?(vh-ht)/2:wide?Math.min(vh-ht-90,Math.max(sa.t+mapR*2+70,(vh-ht)/2)):vh-sa.b-ht;
  if(!card){body.classList.add('job');set(el.lv,touch?'Back out':'<kbd>X</kbd>Back out',1)}
  if(!card||card.x!=x||card.y!=y||card.w!=w){card={x,y,w,h:ht};el.lv.style.left=(low?x-el.lv.offsetWidth-10:x)+'px';el.lv.style.top=(low?y+ht-48:y-54)+'px';document.documentElement.style.setProperty('--job',(vh-y)+'px');document.documentElement.style.setProperty('--jobw',(vw-x)+'px')}}
const giveHint=n=>{if(!seenHint[n]){seenHint[n]=1;hint=n;hintT=5}};
function say(t){t=words(t);if(!t||mode!='play'&&!cur)return;const L=cur?.L||levels()[cur?.i];if(L&&t==words(L.tip||''))return; // the job tip has its own card
  lookToast=false;const s=$('#say');s.textContent=t;s.hidden=false;sayT=1.8+t.length*.05}

// ---------- DOM HUD ----------
const memo=new WeakMap(),set=(el,v,html)=>{if(memo.get(el)!==v){memo.set(el,v);if(html)el.innerHTML=v;else el.textContent=v}};
let el={};
function hudDom(W){
  const pz=prizeOf(W),got=W.loot.filter(l=>l.got);
  set(el.ob,pz?.got?'Climb the rope to escape':'Steal '+(pz?.n||'the prize'));
  set(el.os,`${fmt(W.t)}, ${got.length} of ${W.loot.length} pieces${vw<440?'':`, ${W.cash} coins`}`);
  const chase=W.gs.some(o=>o.st=='chase'),near=chase||W.gs.some(o=>o.sus>.06||o.st=='look')||W.cams.some(c=>c.sus>.06);stateN=chase?2:near?1:0;
  if(chase)giveHint('chase');else if(W.gs.some(o=>o.sus>.15))giveHint('noticed');
  if(el.st.dataset.s!=stateN)el.st.dataset.s=stateN;set(el.st,ic('eye'+stateN)+(chase?'Chased':near?'Noticed':W.p.pose?'Hidden as a statue':'Hidden'),1);
  el.vig.classList.toggle('on',chase);
  const cnt=(n,i,k,name)=>`${ic(i)}<span aria-label="${n} ${name}">${n}</span><kbd>${k}</kbd>`;
  if(!touch){set(el.tc,cnt(W.throwN,'trinket','F','trinkets'),1);el.tc.className=W.throwN?'':'none';set(el.sc,cnt(W.smokeN,'smoke','Q','smoke puffs'),1);el.sc.className=W.smokeN?'':'none'}
  else{set(el.tT,`${ic('trinket')}Trinket<i>${W.throwN}</i>`,1);set(el.tS,`${ic('smoke')}Smoke<i>${W.smokeN}</i>`,1);el.tA.classList.toggle('hot',!!(MHnear||W.crack||W.p.pose))}
  if(el.kc.hidden==!!W.key)el.kc.hidden=!W.key;
  const m=!!MH.audio?.muted;set(el.bM,ic(m?'off':'on'),1);if(el.bM.getAttribute('aria-pressed')!=String(!m))el.bM.setAttribute('aria-pressed',!m)}

// ---------- touch pad ----------
let stickId=null,lookId=null,acting=false,sneaking=false,bx=0,by=0,lx=0,ly=0;
function release(){if(stickId!=null){stickId=null;h.stick?.(0,0)}lookId=null;if(acting){acting=false;h.act?.(false)}if(sneaking){sneaking=false;h.sneak?.(false);$('#tN').setAttribute('aria-pressed','false')}
  const b=$('#base');b.style.transform='';$('#nub').style.transform=''}
function pad(){
  const zone=$('#zone'),base=$('#base'),nub=$('#nub'),look=$('#look'),R=42,capt=(e)=>{try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}};
  const mv=e=>{let x=(e.clientX-bx)/R,y=(e.clientY-by)/R;const m=Math.max(1,Math.hypot(x,y));x/=m;y/=m;nub.style.transform=`translate(${x*R}px,${y*R}px)`;h.stick?.(x,y)};
  zone.onpointerdown=e=>{if(stickId!=null)return;stickId=e.pointerId;capt(e);base.style.transform='';const r=base.getBoundingClientRect(),z=zone.getBoundingClientRect();
    bx=clamp(e.clientX,z.left+66,z.right-56);by=clamp(e.clientY,z.top+60,z.bottom-66);base.style.transform=`translate(${bx-r.left-r.width/2}px,${by-r.top-r.height/2}px)`;mv(e)};
  zone.onpointermove=e=>{if(e.pointerId==stickId)mv(e)};
  zone.onpointerup=zone.onpointercancel=zone.onlostpointercapture=e=>{if(e.pointerId!=stickId)return;stickId=null;base.style.transform=nub.style.transform='';h.stick?.(0,0)};
  look.onpointerdown=e=>{MH.audio?.unlock();if(lookId!=null)return;lookId=e.pointerId;lx=e.clientX;ly=e.clientY;capt(e)};
  look.onpointermove=e=>{if(e.pointerId!=lookId)return;h.look?.(e.clientX-lx,e.clientY-ly);lx=e.clientX;ly=e.clientY};
  look.onpointerup=look.onpointercancel=look.onlostpointercapture=e=>{if(e.pointerId==lookId)lookId=null};
  const A=el.tA,up=()=>{if(acting){acting=false;h.act?.(false)}};
  A.onpointerdown=e=>{capt(e);if(!acting){acting=true;h.act?.(true)}};A.onpointerup=A.onpointercancel=A.onlostpointercapture=up;
  const tap=(b,f)=>{b.onpointerdown=e=>{e.preventDefault();f()};b.onclick=e=>{if(!e.detail)f()}}; // detail 0: pressed by keyboard or a screen reader
  tap(el.tT,()=>h.toss?.());tap(el.tS,()=>h.smoke?.());tap(el.tN,()=>{sneaking=!sneaking;el.tN.setAttribute('aria-pressed',sneaking);h.sneak?.(sneaking)});
  A.onclick=e=>{if(!e.detail){h.act?.(true);setTimeout(()=>h.act?.(false),1100)}};
  for(const x of [look,$('#pad')])x.oncontextmenu=e=>e.preventDefault()}

// ---------- overlay drawing ----------
let map=null,vw=0,vh=0,sa={t:12,r:12,b:14,l:12},mapR=84,last=0,time=0;
const font=(n,w=600)=>{g.font=`${w} ${n}px Figtree,system-ui,sans-serif`};
const box=(x,y,w,ht,r,c)=>{g.fillStyle=c;g.beginPath();if(g.roundRect)g.roundRect(x,y,w,ht,r);else g.rect(x,y,w,ht);g.fill()};
const disc=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,TAU);g.fill()};
function size(w,ht){const d=Math.min(2,devicePixelRatio||1),W=Math.round(w*d),H=Math.round(ht*d);if(ov.width!=W||ov.height!=H||vw!=w||vh!=ht){ov.width=W;ov.height=H;vw=w;vh=ht;const s=getComputedStyle($('#hud'));sa={t:parseFloat(s.paddingTop)||12,r:parseFloat(s.paddingRight)||12,b:parseFloat(s.paddingBottom)||14,l:parseFloat(s.paddingLeft)||12};
    const m=Math.min(w,ht);mapR=ht<280?40:m<330?44:m<440?52:m<760?66:88;document.documentElement.style.setProperty('--map',mapR*2+'px')}g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,ht);g.lineCap=g.lineJoin='round'}

// "Hold [E] to take" bubble. parts: strings and {k:key}
function bubble(x,y,parts,sub,prog=0,tail=true){
  font(16);const ws=parts.map(p=>p.k?(font(15,800),Math.max(28,g.measureText(p.k).width+16)):(font(16),g.measureText(p).width));let w=ws.reduce((a,b)=>a+b+7,-7)+28,sw=0;
  if(sub){font(14);sw=g.measureText(sub).width+28}w=Math.max(w,sw);const ht=sub?64:44,k=Math.min(1,(vw-20)/w);
  const low=touch&&!(vh<500&&vw>vh)?190:touch?20:80;x=clamp(x,w*k/2+10,vw-w*k/2-10);y=clamp(y,sa.t+70+ht,vh-sa.b-low);
  g.save();g.translate(x,y);g.scale(k,k);box(-w/2,-ht-9,w,ht,12,'#2b0a16f2');if(tail){g.fillStyle='#2b0a16f2';g.beginPath();g.moveTo(-9,-10);g.lineTo(9,-10);g.lineTo(0,2);g.fill()}
  if(prog>0){g.save();g.beginPath();if(g.roundRect)g.roundRect(-w/2,-ht-9,w,ht,12);else g.rect(-w/2,-ht-9,w,ht);g.clip();g.fillStyle='#17908a';g.fillRect(-w/2,-ht-9,w*Math.min(1,prog),ht);g.restore()}
  let cx=-ws.reduce((a,b)=>a+b+7,-7)/2,cy=-ht-9+22;g.textBaseline='middle';g.textAlign='center';
  parts.forEach((p,i)=>{const W=ws[i];if(p.k){box(cx,cy-14,W,28,touch?14:7,touch?TEAL:CREAM);font(15,800);g.fillStyle=INK;g.fillText(p.k,cx+W/2,cy+1)}else{font(16);g.fillStyle=CREAM;g.fillText(p,cx+W/2,cy+1)}cx+=W+7});
  if(sub){font(14);g.fillStyle='#ffdf9e';g.fillText(sub,0,cy+25)}g.restore()}

// An eyelid that opens as a warden grows sure of you
function eye(x,y,s,lvl,hot){const c=hot?RED:AMBER,o=.25+.75*lvl;g.save();g.translate(x,y);
  disc(0,0,s*1.5,'#2b0a16e6');g.strokeStyle='#8d5460';g.lineWidth=s*.24;g.beginPath();g.arc(0,0,s*1.5,0,TAU);g.stroke();g.strokeStyle=c;g.beginPath();g.arc(0,0,s*1.5,-Math.PI/2,-Math.PI/2+TAU*Math.min(1,hot?1:lvl));g.stroke();
  g.fillStyle=c;g.beginPath();g.moveTo(-s,0);g.quadraticCurveTo(0,-s*1.35*o,s,0);g.quadraticCurveTo(0,s*1.35*o,-s,0);g.fill();disc(0,0,s*.34*Math.min(1,o+.25),INK);g.restore()}
// where a world direction leaves the screen, seen from the camera's heading
// (kept clear of the HUD: extra is how far inside the outer ring to stay)
function edge(rel,extra){const low=(vh<500&&vw>vh),ix=(touch&&low?192:52)+extra,top=(touch&&!low?160:46)+extra,bot=(touch&&!low?276:low?84:96)+extra,dx=Math.sin(rel),dy=-Math.cos(rel),cx=vw/2,cy=(top+vh-bot)/2,k=Math.min((cx-ix)/Math.max(1e-4,Math.abs(dx)),(vh-bot-top)/2/Math.max(1e-4,Math.abs(dy)));return{x:cx+dx*k,y:cy+dy*k,a:Math.atan2(dy,dx)}}
let blocks=[],blockT=0;
function measure(dt){if((blockT-=dt)>0)return;blockT=.4;const m=mapR*2;blocks=[{l:vw-sa.r-m,r:vw,t:0,b:sa.t+m+(touch&&(vh<500&&vw>vh)?0:52)}];for(const n of ['#obj','#state','#kc','#sys']){const r=$(n).getBoundingClientRect();if(r.width)blocks.push({l:r.left,r:r.right,t:r.top,b:r.bottom})}}
const PX=46,PY=44,under=q=>blocks.find(b=>q.x>b.l-PX&&q.x<b.r+PX&&q.y>b.t-PY&&q.y<b.b+PY);
function clearOf(q){for(let i=0;i<3;i++){const b=under(q);if(!b)break;const c=[[b.l-PX-q.x,0],[b.r+PX-q.x,0],[0,b.b+PY-q.y]].filter(([x])=>q.x+x>40&&q.x+x<vw-40).sort((m,n)=>Math.hypot(...m)-Math.hypot(...n))[0];if(!c)break;q={...q,x:q.x+c[0],y:q.y+c[1]}}return q}
const onScreen=(q,m)=>q&&!q.behind&&q.x>m&&q.x<vw-m&&q.y>m&&q.y<vh-m;

function wardens(W,view){const p=W.p,ps=view.project(p.x,p.y+.8,p.z);
  const each=(o,top,on)=>{const hot=o.st=='chase';if(!(hot||o.sus>.06||o.st=='look'||on))return;const lvl=hot?1:Math.max(o.sus||0,o.st=='look'?.3:0),q=view.project(o.x,o.y+top,o.z);
    if(onScreen(q,34)&&!under(q))return eye(q.x,q.y,hot?13:11,lvl,hot);
    const e=clearOf(edge(Math.atan2(o.z-p.z,o.x-p.x)-view.yaw,0)),b=hot&&!calm.matches?1+.12*Math.sin(time*9):1,s=(hot?16:13)*b;
    g.save();g.translate(e.x,e.y);g.rotate(e.a);g.fillStyle=hot?RED:AMBER;g.beginPath();g.moveTo(s*2.8,0);g.lineTo(s*1.1,-s*1.5);g.lineTo(s*1.1,s*1.5);g.closePath();g.lineWidth=4;g.strokeStyle=INK;g.stroke();g.fill();g.restore();eye(e.x,e.y,s,lvl,hot)};
  for(const o of W.gs)each(o,o.kind=='beetle'?1:1.85);for(const c of W.cams)each(c,.6)}

function pin(W,view){const pz=prizeOf(W);if(!pz||W.crack||W.job)return;const out=pz.got,o=out?W.ex:pz,p=W.p,d=hyp(o,p);if(d<(out?1.2:2.4))return;
  const col=out?TEAL:GOLD,q=view.project(o.x+(out?0:(o.nx||0)*.5),o.y+(out?1.6:pz.k=='f'?2.7:2.1),o.z+(out?0:(o.nz||0)*.5)),bob=calm.matches?0:Math.sin(time*3)*3,m=touch?70:62;let x,y,a=null;
  if(onScreen(q,m)){const c=clearOf(q);x=c.x;y=c.y;if(c==q)y+=bob;else a=Math.atan2(q.y-y,q.x-x)}else{const e=clearOf(edge(Math.atan2(o.z-p.z,o.x-p.x)-view.yaw,(vh<500&&vw>vh)?26:44));x=e.x;y=e.y;a=e.a}
  g.save();g.translate(x,y);if(a!=null){g.save();g.rotate(a);g.fillStyle=col;g.beginPath();g.moveTo(31,0);g.lineTo(17,-11);g.lineTo(17,11);g.fill();g.restore()}
  g.lineWidth=4;g.strokeStyle=INK;g.fillStyle=col;g.beginPath();g.moveTo(0,-13);g.lineTo(12,0);g.lineTo(0,13);g.lineTo(-12,0);g.closePath();g.stroke();g.fill();
  if(out){g.strokeStyle=INK;g.lineWidth=2.5;g.beginPath();g.moveTo(-4,1);g.lineTo(0,-4);g.lineTo(4,1);g.moveTo(0,-4);g.lineTo(0,6);g.stroke()}else disc(0,0,3.5,INK);
  font(14,800);g.textAlign='center';g.textBaseline='middle';const t=(out?'Rope ':'Prize ')+Math.round(d)+' m',ty=a!=null&&Math.sin(a)>.5?-28:29,w=g.measureText(t).width+14;box(-w/2,ty-11,w,22,7,'#2b0a16e0');g.fillStyle=col;g.fillText(t,0,ty+1);g.restore()}

function prompts(W,view){const p=W.p,n=view.near,at=(o,up)=>{const q=view.project(o.x,(o.y??p.y)+up,o.z);return q&&!q.behind?q:{x:vw/2,y:vh*.45}};
  if(W.crack||W.job)return;
  if(p.pose){const q=at(p,1.9);return bubble(q.x,q.y,['Posing. Walk to step down'])}
  if(n){const press=t=>['Press',{k:K('E')},t].map((s,i)=>touch&&!i?'Tap':s);let q;
    if(n.type=='loot'){let l=null,b=1e9;for(const x of W.loot)if(!x.got){const d=hyp(x,n);if(d<b){b=d;l=x}}q=at(n,l?.k=='f'?2.5:2);return bubble(q.x,q.y,MH.games?press('to take'):['Hold',{k:K('E')},'to take'],l?`${l.n}, ${l.v} coins`:n.label,p.taking||0)}
    if(n.type=='safe'){q=at(n,1.7);return bubble(q.x,q.y,press('to crack the safe'))}
    if(n.type=='paint'){q=at(n,2.5);return bubble(q.x,q.y,press('to hang a copy'),'The empty frame gives you away')}
    if(n.type=='switch'){q=at(n,1.9);return bubble(q.x,q.y,press('to cut the power'))}
    if(n.type=='pose'){q=at(n,1.7);return bubble(q.x,q.y,press('to pose as a statue'))}
    q=at(n,1.8);return bubble(q.x,q.y,press(n.label||'to use'))}
  if(!W.key)for(const d of W.doors)if(!d.open&&hyp(d,p)<2){const q=at(d,2);return bubble(q.x,q.y,['Locked. Find the brass key'])}
  if(hyp(W.ex,p)<1.6&&!prizeOf(W)?.got){const q=at(W.ex,2);return bubble(q.x,q.y,['Take the prize first'])}}

function dial(W){const c=W.crack,lw=vh<500&&vw>vh,R=lw?clamp((vh-97)/2-24,38,62):touch?74:84,x=vw/2+(vw>900&&!lw?250:0),y=lw?R+34:vw>900?vh/2:vh*.42,hit=Math.abs(adiff(c.a,c.n))<c.w;
  disc(x,y+6,R+24,'#1c051088');disc(x,y,R+24,INK);disc(x,y,R+14,'#a8702c');disc(x,y,R+8,'#d9a441');disc(x,y,R,'#fbeee3');
  g.strokeStyle='#8a5a3c';g.lineWidth=2;g.beginPath();for(let i=0;i<48;i++){const a=i*TAU/48,k=i%4?7:13;g.moveTo(x+Math.cos(a)*(R-3),y+Math.sin(a)*(R-3));g.lineTo(x+Math.cos(a)*(R-k),y+Math.sin(a)*(R-k))}g.stroke();
  g.lineCap='butt';g.strokeStyle=hit?'#0fae78':'#138f87';g.lineWidth=hit?24:20;g.beginPath();g.arc(x,y,R-13,c.n-c.w,c.n+c.w);g.stroke();g.lineCap='round';
  g.save();g.translate(x,y);g.rotate(c.a);g.fillStyle='#c9203a';g.beginPath();g.moveTo(R-2,0);g.lineTo(R*.3,-8);g.lineTo(R*.3,8);g.fill();g.restore();
  disc(x,y,R*.42,INK);for(let i=0;i<3;i++){const px=x+(i-1)*R*.25;g.lineWidth=2;g.strokeStyle='#c98a86';disc(px,y,R*.09,i<c.i?TEAL:'#4a1226');g.beginPath();g.arc(px,y,R*.09,0,TAU);g.stroke()}
  bubble(x,lw?vh:y+R+84,touch?['Tap',{k:'Act'},lw?'on the green':'on the green notch']:['Press',{k:'E'},'on the green notch'],'',0,false)}

const WALLS='#f',ch=(W,x,z)=>W.R[z]?.[x]??'#';
function bake(W){const s=16,c=document.createElement('canvas');c.width=W.w*s;c.height=W.h*s;const b=c.getContext('2d');b.scale(s,s);const FL=["#74384a","#97525f","#b8707a"];
  const lvl=(x,z)=>{const y=MH.core?.floorY?.(W,x+.5,z+.5)??0;return clamp(Math.round(y/1.2),0,2)};
  for(let z=0;z<W.h;z++)for(let x=0;x<W.w;x++){const k=ch(W,x,z);
    if(WALLS.includes(k)){let open=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++)if(!WALLS.includes(W.R[z+j]?.[x+i]??'#'))open=1;if(open){b.fillStyle='#f3dccb';b.fillRect(x,z,1.02,1.02)}continue}
    b.fillStyle=FL[lvl(x,z)];b.fillRect(x,z,1.02,1.02);
    if(k=='C'){b.fillStyle='#f3dccb';b.beginPath();b.arc(x+.5,z+.5,.36,0,TAU);b.fill()}
    if(k=='o'){b.strokeStyle='#f3dccb';b.lineWidth=.12;b.beginPath();b.arc(x+.5,z+.5,.28,0,TAU);b.stroke()}
    const st=W.S?.[z]?.[x];if(st){b.strokeStyle='#f3dccb99';b.lineWidth=.1;b.beginPath();for(let i=1;i<4;i++)if('lr'.includes(st.dir)){b.moveTo(x+i/4,z+.1);b.lineTo(x+i/4,z+.9)}else{b.moveTo(x+.1,z+i/4);b.lineTo(x+.9,z+i/4)}b.stroke()}
    b.strokeStyle='#2b0a16';b.lineWidth=.14;for(const [dx,dz] of [[1,0],[0,1]])if(MH.core?.edgeBlocked?.(W,x,z,dx,dz)){b.beginPath();if(dx){b.moveTo(x+1,z);b.lineTo(x+1,z+1)}else{b.moveTo(x,z+1);b.lineTo(x+1,z+1)}b.stroke()}}
  return c}
function sight(W,x,z,a,max){if(MH.core?.ray)return MH.core.ray(W,x,z,a,max);let d=.2;const cx=Math.cos(a),cz=Math.sin(a);while(d<max&&!'#fC'.includes(ch(W,Math.floor(x+cx*d),Math.floor(z+cz*d))))d+=.2;return Math.min(d,max)}
function minimap(W,view){const R=mapR,cx=vw-sa.r-R,cy=sa.t+R,p=W.p,span=R<60?7:8.5,s=R/span,rot=-view.yaw-Math.PI/2,pz=prizeOf(W);if(!map||map.W!==W)map={W,c:bake(W)};
  g.save();disc(cx,cy,R,'#2b0a16f0');g.save();g.beginPath();g.arc(cx,cy,R-2,0,TAU);g.clip();g.translate(cx,cy);g.rotate(rot);g.scale(s,s);g.translate(-p.x,-p.z);g.drawImage(map.c,0,0,W.w,W.h);
  const near=o=>hyp(o,p)<span+(o.range||0)+1;
  for(const d of W.doors)if(!d.open){g.strokeStyle='#d9a441';g.lineWidth=.35;g.beginPath();if(d.axis=='x'){g.moveTo(d.x-.5,d.z);g.lineTo(d.x+.5,d.z)}else{g.moveTo(d.x,d.z-.5);g.lineTo(d.x,d.z+.5)}g.stroke()}
  for(const l of W.las)if(l.on){g.strokeStyle=RED;g.lineWidth=.2;g.beginPath();g.moveTo(l.x1,l.z1);g.lineTo(l.x2,l.z2);g.stroke()}
  const fan=(o,c)=>{if(!o.range||!near(o))return;g.fillStyle=c;g.beginPath();g.moveTo(o.x,o.z);for(let i=0;i<=8;i++){const a=o.a+o.half*(i/4-1),d=sight(W,o.x,o.z,a,o.range);g.lineTo(o.x+Math.cos(a)*d,o.z+Math.sin(a)*d)}g.fill()};
  for(const o of W.gs)if(o.kind!='beetle')fan(o,o.st=='chase'?'#ff4d5eb0':o.st=='look'||o.sus>.06?'#ffb84db0':'#fff0b099');for(const c of W.cams)fan(c,c.sus>.06?'#ff4d5eb0':'#8fe6ff80');
  const dia=(o,r,c)=>{g.fillStyle=c;g.strokeStyle=INK;g.lineWidth=.12;g.beginPath();g.moveTo(o.x,o.z-r);g.lineTo(o.x+r,o.z);g.lineTo(o.x,o.z+r);g.lineTo(o.x-r,o.z);g.closePath();g.fill();g.stroke()};
  if(W.marks){for(const l of W.marks.dots)dia(l,.42,l.c);for(const o of W.marks.people){g.fillStyle=o.c;g.strokeStyle=INK;g.lineWidth=.14;g.beginPath();g.arc(o.x,o.z,.45,0,TAU);g.fill();g.stroke()}}
  else for(const l of W.loot)if(!l.got&&!l.prize)dia(l,.42,CREAM);
  if(W.keyAt&&!W.key){const k=W.keyAt;g.strokeStyle=GOLD;g.lineWidth=.2;g.beginPath();g.arc(k.x-.2,k.z,.25,0,TAU);g.moveTo(k.x+.05,k.z);g.lineTo(k.x+.6,k.z);g.lineTo(k.x+.6,k.z+.25);g.stroke()}
  if(W.sw&&W.power){g.fillStyle=RED;g.fillRect(W.sw.x-.3,W.sw.z-.3,.6,.6)}
  for(const o of W.gs){if(!near(o))continue;const c=o.st=='chase'?RED:o.st=='look'||o.sus>.06?AMBER:o.kind=='beetle'?'#d9a441':'#fff0b0';g.fillStyle=c;g.strokeStyle=INK;g.lineWidth=.14;g.beginPath();if(o.kind=='beetle')g.ellipse(o.x,o.z,.5,.32,o.a,0,TAU);else g.arc(o.x,o.z,.42,0,TAU);g.fill();g.stroke()}
  g.restore();
  // prize and rope stay on the rim when they are out of range
  const mark=(o,c,rope)=>{const dx=o.x-p.x,dz=o.z-p.z,a=Math.atan2(dz,dx)+rot,r=Math.min(R-9,Math.hypot(dx,dz)*s),x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;g.fillStyle=c;g.strokeStyle=INK;g.lineWidth=2;g.beginPath();if(rope)g.arc(x,y,6,0,TAU);else{g.moveTo(x,y-8);g.lineTo(x+7,y);g.lineTo(x,y+8);g.lineTo(x-7,y)}g.closePath();g.fill();g.stroke();if(rope)disc(x,y,2,INK)};
  if(W.marks){for(const o of W.marks.rim)if(!o.hide||hyp(o,p)<span-.6)mark(o,o.c,o.rope)}else{mark(W.ex,pz?.got?TEAL:'#8fb5ae',1);if(pz&&!pz.got)mark(pz,GOLD)}
  g.save();g.translate(cx,cy);g.rotate(p.a+rot);g.fillStyle=TEAL;g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(9,0);g.lineTo(-6,-6.5);g.lineTo(-3,0);g.lineTo(-6,6.5);g.closePath();g.fill();g.stroke();g.restore();
  g.lineWidth=4;g.strokeStyle=[CREAM,AMBER,RED][stateN];g.beginPath();g.arc(cx,cy,R-1,0,TAU);g.stroke();g.restore()}

function frame(W,view){const now=performance.now(),dt=clamp((now-last)/1000,0,.1);last=now;time+=dt;
  const t=view?.touch??touch;if(t!==touch){touch=!!t;body.classList.toggle('touch',touch);vw=0;if(mode=='panel'&&ui.className=='menu')menu()}
  size(view?.w||innerWidth,view?.h||innerHeight);if(mode!='play'||!W)return;
  if(view.team){if(sayT>0&&(sayT-=dt)<=0)$('#say').hidden=true;$('#talk').hidden=false;view.team.hud(W,view,dt);return}
  if(cur!==W)play(W);
  viewLocked=view.locked!==false;MHnear=view.near||null;hudDom(W);if(W.status&&W.status!='play'){placeCard(false);$('#talk').hidden=true;el.vig.classList.remove('on');return}$('#talk').hidden=false;
  coach(W,view,dt);if(sayT>0&&(sayT-=dt)<=0)$('#say').hidden=true;
  placeCard(!!view.game);body.classList.toggle('crack',!!W.crack);
  measure(dt);pin(W,view);prompts(W,view);wardens(W,view);minimap(W,view);if(W.crack)dial(W);
  if(C.yaw>.6&&!looked){looked=true;if(lookToast){lookToast=false;sayT=0;$('#say').hidden=true}}
  if(!looked&&!viewLocked&&!touch&&!coaching&&sayT<=0&&!lookToast&&unlockT<1&&(unlockT+=dt)>.8){say('Drag to look around, or use the arrow keys');sayT=8;unlockT=1;lookToast=true}}

function init(handlers){h=handlers||{};ui=$('#ui');ov=$('#ov');g=ov.getContext('2d');
  el={ob:$('#obj b'),os:$('#obj small'),st:$('#state'),vig:$('#vig'),tc:$('#tc'),sc:$('#sc'),kc:$('#kc'),bP:$('#bP'),bM:$('#bM'),tT:$('#tT'),tS:$('#tS'),tN:$('#tN'),tA:$('#tA'),lv:$('#leave')};
  el.lv.onpointerdown=e=>{e.preventDefault();h.leave?.()};el.lv.onclick=e=>{el.lv.blur();if(!e.detail)h.leave?.()};
  el.bP.innerHTML=ic('pause');el.kc.innerHTML=ic('key')+'<span>Key</span>';el.tT.innerHTML=ic('trinket')+'Trinket';el.tS.innerHTML=ic('smoke')+'Smoke';el.tN.innerHTML=ic('sneak')+'Sneak';el.tA.innerHTML=ic('act')+'Act';
  touch=matchMedia('(pointer:coarse)').matches;body.classList.toggle('touch',touch);
  addEventListener('pointerdown',e=>{if(e.pointerType=='touch')body.classList.add('touch');else if(e.pointerType=='mouse')body.classList.remove('touch')},true);
  for(const t of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(t,()=>{const b=ui.querySelector('[data-a=full]');if(b)b.textContent=fullLabel()});
  // some phone browsers draw their bars over the page: keep the controls inside the part that can be seen
  const vv=window.visualViewport,clip=()=>{const z=vv.scale>1.02,s=document.documentElement.style;s.setProperty('--cr',(z?0:Math.max(0,Math.round(innerWidth-vv.offsetLeft-vv.width)))+'px');s.setProperty('--cb',(z?0:Math.max(0,Math.round(innerHeight-vv.offsetTop-vv.height)))+'px');vw=0};
  if(vv){vv.addEventListener('resize',clip);vv.addEventListener('scroll',clip);clip()}addEventListener('orientationchange',()=>setTimeout(()=>{vw=0},300));
  ui.addEventListener('click',click);ui.addEventListener('keydown',panelKeys);
  el.bP.onclick=()=>{el.bP.blur();h.pause?.()};el.bM.onclick=()=>{el.bM.blur();MH.audio?.unlock();h.mute?.()};pad()}

// ---------- what team.js draws with ----------
function pointer(W,view,o,name,col,up){const p=W.p,q=view.project(o.x,(o.y||0)+up,o.z),m=touch?70:62;let x,y,a=null;
  if(onScreen(q,m)){const c=clearOf(q);x=c.x;y=c.y;if(c!=q)a=Math.atan2(q.y-y,q.x-x)}else{const e=clearOf(edge(Math.atan2(o.z-p.z,o.x-p.x)-view.yaw,(vh<500&&vw>vh)?26:44));x=e.x;y=e.y;a=e.a}
  g.save();g.translate(x,y);if(a!=null){g.save();g.rotate(a);g.fillStyle=col;g.beginPath();g.moveTo(31,0);g.lineTo(17,-11);g.lineTo(17,11);g.fill();g.restore()}
  g.lineWidth=4;g.strokeStyle=INK;g.fillStyle=col;g.beginPath();g.moveTo(0,-13);g.lineTo(12,0);g.lineTo(0,13);g.lineTo(-12,0);g.closePath();g.stroke();g.fill();disc(0,0,3.5,INK);
  font(14,800);g.textAlign='center';g.textBaseline='middle';const t=name+' '+Math.round(hyp(o,p))+' m',ty=a!=null&&Math.sin(a)>.5?-28:29,w=g.measureText(t).width+14;box(-w/2,ty-11,w,22,7,'#2b0a16e0');g.fillStyle=col;g.fillText(t,0,ty+1);g.restore()}
function tag(q,text,col,arrow){if(!onScreen(q,20)||under(q))return;font(14,800);g.textAlign='center';g.textBaseline='middle';const w=g.measureText(text).width+14;box(q.x-w/2,q.y-22,w,22,7,'#2b0a16e0');g.fillStyle=col;g.fillText(text,q.x,q.y-10.5);if(arrow){g.beginPath();g.moveTo(q.x-8,q.y+3);g.lineTo(q.x+8,q.y+3);g.lineTo(q.x,q.y+13);g.fill()}}
const kit={ic,esc,set,dialog,fullBtn,bubble,minimap,measure,pin:pointer,tag,card:placeCard,get el(){return el},get touch(){return touch},level:n=>{stateN=n},
  show(){cur=null;map=null;hide();setMode('play');document.activeElement?.blur?.();$('#say').hidden=true;sayT=0;cardKey='';$('#coach').innerHTML='';$('#coach').classList.remove('ok');$('#tN').setAttribute('aria-pressed','false');body.classList.remove('crack')},
  coach(html,key){key=html?'t'+key:'';if(key==cardKey)return;cardKey=key;const c=$('#coach');c.innerHTML=html;c.hidden=!html},
  mute(){const m=!!MH.audio?.muted;set(el.bM,ic(m?'off':'on'),1);if(el.bM.getAttribute('aria-pressed')!=String(!m))el.bM.setAttribute('aria-pressed',!m)}};

MH.ui={init,kit,menu,play,pause,win,lose,frame,say,hide,isFull,fullHelp,UP,price,card:()=>card,get ctx(){return g},get mode(){return mode}};
})();
