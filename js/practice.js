// BunnyHeist: try every mini-game from the menu. Nothing is won or lost: no guard, no coins, as many goes as you like.
// MH.practice={open(),close(),get on()}. main.js lends the card, the keys and the fingers of a real round (init(host)) and calls key(code,repeat), tick(dt,card,game).
window.MH=window.MH||{};
(()=>{
const K=()=>MH.ui.kit,esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),KEEP='bunnyheist-practice';
// what to do, in one or two short lines: [with fingers, with keys]. Names and pictures come from the games themselves
const HOW={
 jailbreak:['Hold to reach for the keys, let go to stop. Then three bolts: tap when the line is in the green.','Hold E to reach for the keys, let go to stop. Then three bolts: press E when the line is in the green.'],
 wiggle:['Tap left, right, left, right. Fill the bar before you reach the jail.','Press A, D, A, D, fast. Fill the bar before you reach the jail.'],
 slip:['Tap when the line is in the green. Three times, and be exact.','Press E when the line is in the green. Three times, and be exact.'],
 cuffs:['Tap when the line is in the green. Twice.','Press E when the line is in the green. Twice.'],
 snap:['Tap when the painting is inside the corners.','Press E when the painting is inside the corners.'],
 sketch:['Draw the photo with your finger.','Draw the photo with the mouse.'],
 cut:['Go round the edge with your finger. Not too fast.','Hold E to cut round the edge. Let go when it gets too fast.'],
 level:['Touch left or right of the middle to keep the bubble in the middle.','Press the left and right arrows to keep the bubble in the middle.'],
 threads:['Follow the red bell’s thread. Tap its loose end.','Follow the red bell’s thread. Arrows choose, E snips.'],
 copycat:['Remember the colours. Tap a pot to paint, then Done.','Remember the colours. Click a pot to paint, then Done.'],
 swap:['Hold to pour sand. Let go when the scale is level.','Hold E to pour sand. Let go when the scale is level.'],
 lullaby:['Tap each time the bubble fills the ring.','Press E each time the bubble fills the ring.'],
 screws:['Draw circles to unscrew. Slower when it gets hot.','Draw circles with the mouse to unscrew. Slower when it gets hot.'],
 glass:['Go round with your finger. Stay beside the snail.','Hold E to cut. Let go to wait for the snail.'],
 teeth:['Slide each tooth until the key fits the lock. Then turn it.','Arrows move the teeth. When the key fits, press E.'],
 clay:['Hold to squeeze. Let go at the dashed line.','Hold E to squeeze. Let go at the dashed line.'],
 dial:['Turn the wheel until the ear stands up. Wait there.','Turn with the left and right arrows until the ear stands up. Wait there.'],
 wires:['Tap a wire to snip it, but only between two sparks.','Arrows choose a wire. E snips it, but only between two sparks.'],
 fuses:['Look at the fuse in the paw. Tap the hole with the same shape.','Look at the fuse in the paw. Arrows choose the hole, E puts it in.']};
// in the order of a bad day: jail first
const GROUPS=[['If you get caught',['cuffs','slip','jailbreak','wiggle']],['Big paintings: photo, sketch, swap',['snap','sketch','cut']],['Small paintings',['level','threads','copycat']],['Vases, jewels and the safe',['swap','lullaby','screws','glass','teeth','clay','dial']],['Lights',['wires','fuses']]];
const WIG={id:'wiggle',name:'Wiggle free',hint:'Left, right, left, right'},TAG={jailbreak:'Really hard',fuses:'Guard',cuffs:'Guard'};
const kinds=()=>[...(MH.games?.KINDS||[]),...(MH.wiggle&&MH.core?.squirm?[WIG]:[])],of=id=>kinds().find(k=>k.id===id);
const groups=()=>{const all=kinds().map(k=>k.id),G=GROUPS.map(([t,l])=>[t,l.filter(i=>all.includes(i))]),rest=all.filter(i=>!GROUPS.some(g=>g[1].includes(i)));if(rest.length)G.push(['More',rest]);return G.filter(g=>g[1].length)}; // a new game is never forgotten
const order=()=>groups().flatMap(g=>g[1]);

const CSS=`#prac{position:fixed;inset:0;z-index:7;color:var(--ink);pointer-events:none}#prac button{pointer-events:auto}
#prac .pl{position:absolute;inset:0;overflow:auto;overscroll-behavior:contain;pointer-events:auto;background:var(--sun);padding:var(--st) var(--sr) calc(var(--sb) + 8px) var(--sl);touch-action:pan-y}#prac .pl *{touch-action:pan-y}
#prac .in{max-width:1080px;margin:0 auto;display:grid;gap:14px}#prac .hd{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:4px 14px}#prac .hd p{grid-column:1/-1;font-size:16px}
#prac .hd h2{font-size:clamp(24px,6.4vw,38px)}#prac .bk{display:flex;align-items:center;gap:6px;padding:4px 14px 4px 8px}#prac h3{font-size:21px;margin-bottom:8px}
#prac ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:12px}#prac .jl ul{grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
#prac li{display:grid}#prac li button{position:relative;display:grid;align-content:start;gap:2px;padding:0 0 10px;overflow:hidden;text-align:left;border-width:4px;border-radius:20px;box-shadow:0 5px 0 var(--ink)}
#prac li canvas{position:static;width:100%;height:auto;aspect-ratio:3/2;display:block;background:var(--ink);border-bottom:4px solid var(--ink);pointer-events:none}#prac li b{font:400 19px/1.1 var(--fun);margin:6px 11px 0}#prac li small{font-size:14px;font-weight:600;line-height:1.25;margin:0 11px;color:var(--soft)}
#prac li em{position:absolute;left:8px;top:8px;font:800 13px/1 Figtree,sans-serif;background:var(--coral);border:2.5px solid var(--ink);border-radius:9px;padding:4px 7px}#prac li .stars{position:absolute;right:6px;top:6px;background:var(--cream);border:2.5px solid var(--ink);border-radius:10px;padding:1px 4px}#prac li .stars .ic{width:16px;height:16px}
#prac .say{position:absolute;pointer-events:auto;background:var(--cream);border:4px solid var(--ink);border-radius:20px;box-shadow:0 5px 0 var(--ink);padding:9px 14px 11px;display:grid;gap:4px 10px;grid-template-columns:1fr auto;align-items:center}#prac .say b{font:400 22px/1.1 var(--fun)}#prac .say p{grid-column:1/-1;font-size:16px;line-height:1.3}
#prac .say .bk{min-height:40px;font-size:15px}#prac .say.sm{padding:3px 5px 3px 12px;border-width:3px;border-radius:15px}#prac .say.sm b{font-size:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#prac .say.sm p{display:none}#prac .say.sm .bk{min-height:36px;box-shadow:none;border-width:2.5px}#prac .say.nr{grid-template-columns:1fr}#prac .say.nr b{display:none}#prac .say.nr .bk{padding:4px;justify-content:center}#prac .say.nr .bk span{display:none}#prac .say.nr{padding:2px}
#prac .re{position:absolute;inset:0;display:grid;place-items:center;overflow:auto;padding:12px;background:#2b0a1699;pointer-events:auto}#prac .re .card{width:min(430px,100%);text-align:center}#prac .re .stars{justify-content:center}#prac .re .row{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}#prac .re .row button{flex:1 1 auto}#prac .re p{font-size:17px}
#prac .clk{position:absolute;left:50%;top:max(96px,20vh);translate:-50% 0;width:min(320px,80vw);height:22px;border:4px solid var(--ink);border-radius:13px;background:var(--cream);overflow:hidden}#prac .clk i{display:block;height:100%;background:var(--coral);transform-origin:0 0}
@media(max-width:480px){#prac ul{grid-template-columns:1fr 1fr;gap:10px}#prac .jl ul{grid-template-columns:1fr 1fr}#prac li b{font-size:17px}#prac li small{font-size:13px}#prac .hd{gap:4px 8px}#prac .hd .bk span{display:none}#prac .hd .bk{padding:4px 9px}}
@media(max-height:499px) and (orientation:landscape){#prac .re .card{width:min(560px,100%);gap:8px;padding-bottom:14px}#prac .re .card .stars .ic{width:38px;height:38px}#prac .re .card .stars>:nth-child(2){translate:0 -4px}}`;

let H=null,root=null,id='',seed=1,noises=0,wig=null,best={},at='',top=0;
try{const b=JSON.parse(localStorage.getItem(KEEP));if(b&&typeof b==='object')for(const k in b)if(HOW[k])best[k]=clamp(b[k]|0,0,3)}catch{}
const go=(s,f)=>{const e=document.createElement('div');e.className=s;e.innerHTML=f;return e};
const back=(t,a)=>`<button class="bk" data-k="${a}" aria-label="${t}">${K().ic('prev')}<span>${t}</span></button>`;
const to=a=>{at=a;document.body.dataset.ui=a==='list'?'over':'practice'}; // the list has the sound button in its head, elsewhere it is in the corner (ui.js)
const wipe=()=>{wigEnd();for(const e of [...root.children])e.remove()};
const newSeed=()=>1+Math.floor(Math.random()*99990);

// ---------- the list ----------
// Every picture is the real game, a moment after it started; so it can never show something old.
const shots=new Map();
function shoot(k,cv){
  const g=cv.getContext('2d',{willReadFrequently:true}),keep=shots.get(k);if(keep){g.drawImage(keep,0,0);return} // willReadFrequently: a phone that resets its graphics must not empty them
  if(k==='wiggle')return hug(g,cv.width,cv.height);
  const c=document.createElement('canvas'),q=c.getContext('2d',{willReadFrequently:true}),w=cv.width/300,big=k==='sketch';c.width=big?760:Math.round(320*w);c.height=big?520:Math.round(276*w);
  MH.audio.quietly(()=>{let r=null;try{r=MH.games.start(k,{...opts(k,7),calm:true,touch:H.touch,onNoise(){},onDone(){}});if(!r)return;const n={level:7,jailbreak:26,glass:20,threads:8,copycat:14}[k]||10;
    for(let i=0;i<n;i++){q.clearRect(0,0,c.width,c.height);r.frame(q,{x:0,y:0,w:c.width,h:c.height},i<4?.1:.09,{ax:0,ay:0,path:[]})}
    if(big)g.drawImage(c,0,0,c.width,c.width*2/3,0,0,cv.width,cv.height);else g.drawImage(c,10*w,40*w,300*w,200*w,0,0,cv.width,cv.height)}catch(e){console.error(e)}finally{if(r)r.cancel()}});
  const s=document.createElement('canvas');s.width=cv.width;s.height=cv.height;s.getContext('2d',{willReadFrequently:true}).drawImage(cv,0,0);shots.set(k,s)}
function hug(g,w,h){ // two paws and a bar, for the one that is no card game
  const k=w/300;g.save();g.scale(k,k);g.fillStyle='#ff7d6b';g.fillRect(0,0,300,200);g.lineWidth=6;g.strokeStyle='#2b0a16';const ball=(x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=c;g.fill();g.stroke()};
  for(const [x,c] of [[72,'#ffc94d'],[228,'#fff6ea']]){ball(x,128,46,c);g.fillStyle='#2b0a16';g.beginPath();g.ellipse(x,140,19,15,0,0,7);for(const [a,b] of [[-23,-2],[-9,-19],[9,-19],[23,-2]]){g.moveTo(x+a+8,126+b);g.ellipse(x+a,126+b,7.500,9.500,a*.016,0,7)}g.fill()}
  g.beginPath();g.roundRect?g.roundRect(40,26,220,34,17):g.rect(40,26,220,34);g.fillStyle='#fff6ea';g.fill();g.save();g.clip();g.fillStyle='#2fd0c4';g.fillRect(40,26,140,34);g.restore();g.stroke();g.restore()}
function list(){
  to('list');H.stop();wipe();const e=go('pl',`<div class="in"><div class="hd">${back('Menu','menu')}<h2>Try the mini-games</h2>${K().SND||''}<p>Just for practice. No guards, no coins, nothing to lose.</p></div>${groups().map(([t,l],n)=>`<section class="${n?'':'jl'}"><h3>${t}</h3><ul>${l.map(i=>{const k=of(i);return`<li><button data-g="${i}"><canvas width="${n?336:480}" height="${n?224:320}" aria-hidden="true"></canvas>${TAG[i]?`<em>${TAG[i]}</em>`:''}${best[i]?K().stars(best[i]):''}<b>${esc(k.name)}</b><small>${esc(k.hint)}</small></button></li>`}).join('')}</ul></section>`).join('')}</div>`);
  root.append(e);K().paintSound?.();e.scrollTop=top;const q=[...e.querySelectorAll('li button')],next=()=>{const b=q.shift();if(!b||!e.isConnected)return;shoot(b.dataset.g,b.querySelector('canvas'));setTimeout(next,0)};next(); // one after another, so that the list is there at once
  (e.querySelector(`[data-g="${id}"]`)||e.querySelector('li button')).focus({preventScroll:true})}

// ---------- playing ----------
const opts=(k,s)=>({seed:k==='sketch'||k==='snap'||k==='cut'?100+s%6:s,ease:k==='jailbreak'?0:.2}); // as in a first round; the big paintings have the numbers 100 to 105
function play(k,again){
  const e=root.querySelector('.pl');if(e)top=e.scrollTop;to('play');id=k;noises=0;seed=k==='cut'&&!again?seed:newSeed();wipe();
  const i=H.touch?0:1;root.append(go('say',`<b>${esc(of(k).name)}</b>${back('Stop','list')}<p>${esc((HOW[k]||[of(k).hint,of(k).hint])[i])}</p>`));document.activeElement?.blur?.();
  if(k==='wiggle')return wiggle();
  H.play({game:k,...opts(k,seed),noise(){noises++},done:s=>{if(at==='play')result(s)}})}
// on the shoulder of a guard: the bar follows the same rules as in a round (core.js), and he needs twelve seconds to the jail
function wiggle(){
  const C=MH.core,o={wig:0,wigD:0,wigAt:-9,wigT:[],wigK:C.heavy(6,0)},host=go('wh','');host.style.cssText='position:absolute;inset:0';root.prepend(host);root.append(go('clk','<i></i>'));wig={o,t:0,T:12,end:0};
  MH.wiggle.open(host,{touch:H.touch,calm:H.calm,role:'thief',send:d=>{if(wig&&!wig.end)C.squirm(o,wig.t,d)}})}
function wigEnd(){if(wig){wig=null;MH.wiggle?.shut()}}
function wigTick(dt){
  const w=wig,o=w.o;if(w.end){if((w.end-=dt)<=0){const s=w.score;wigEnd();result(s)}return}
  w.t+=dt;if(o.wig<1)MH.core.unsquirm(o,dt); /* a full bar stays full: checked below */const b=root.querySelector('.clk i');if(b)b.style.transform=`scaleX(${Math.max(0,1-w.t/w.T)})`;
  if(o.wig>=1){w.end=1.1;w.score=w.t<7.5?1:.6;MH.wiggle.update({wig:1,free:true})}else{MH.wiggle.update({wig:o.wig});if(w.t>=w.T){w.end=.01;w.score=-1;MH.audio?.play('clang')}}}
function tick(dt,card,game){ // every frame; the words stand beside the card, never on it
  if(at!=='play'||!root)return;if(wig)wigTick(Math.min(.1,dt));const e=root.querySelector('.say');if(!e||at!=='play')return;
  const vw=innerWidth,vh=innerHeight,low=vh<500&&vw>vh,big=!!game?.big,s=e.style;let c='say',x=12,y=12,w=Math.min(420,vw-24),up=0;
  if(card&&big){if(low){c='say sm nr';w=48;x=card.x-w-6;y=card.y+4;if(x<2)x=2}else{c='say sm';w=Math.min(card.w,420);x=card.x;y=card.y-54}}
  else if(card&&low){w=Math.min(340,card.x-x-14);y=12}
  else if(card){w=Math.max(Math.min(card.w,vw-24),Math.min(320,vw-24));x=clamp(card.x+(card.w-w)/2,12,vw-w-12);up=vh-card.y+12}
  else if(wig){x=(vw-w)/2;if(low){w=Math.min(520,vw-24);x=(vw-w)/2;y=8}}
  const k=[c,x|0,y|0,w|0,up|0].join();if(e._k===k)return;e._k=k;e.className=c;s.left=x+'px';s.width=w+'px';s.top=up?'auto':y+'px';s.bottom=up?up+'px':'auto'}

// ---------- how it went ----------
const LOST={jailbreak:'In a round you get three tries. Then only a friend can help.',wiggle:'Clonk! In a round you would be in jail now.',fuses:'Still dark in here.'};
const WON={jailbreak:'You would be out of jail now!',wiggle:'You would be free now. Run!',slip:'Paws out! Now run!',cuffs:'Off to jail with the thief.',fuses:'The lights are back.'};
function result(s){
  to('result');H.stop();wipe();const n=s<0?0:s>=.8?3:s>=.45?2:1,l=order(),nx=l[(l.indexOf(id)+1)%l.length];if(n>(best[id]||0)){best[id]=n;try{localStorage.setItem(KEEP,JSON.stringify(best))}catch{}}
  const more=s<0?LOST[id]||'In a round the guard would have heard that.':WON[id]||(noises?`The guard would have heard ${noises===1?'one mistake':noises+' mistakes'}.`:'Not a sound. Nobody would have noticed.');
  root.append(go('re',`<div class="card ${n?'won':'lost'}" role="dialog" aria-modal="true" aria-labelledby="pt"><h2 id="pt">${n===3?'Perfect!':n===2?'Well done!':n?'Just made it!':'Not this time'}</h2>${n?K().stars(n):''}<p><b>${esc(of(id).name)}.</b> ${more}</p><div class="row"><button class="go" data-k="again">Again</button><button data-g="${nx}">Next: ${esc(of(nx).name)}</button><button data-k="list">All games</button></div></div>`));
  shown=performance.now();K().paintSound?.();MH.audio?.play(n?'stamp':'miss');root.querySelector('.go').focus({preventScroll:true})}
let shown=0;

function click(e){const b=e.target.closest('button');if(!b)return;const d=b.dataset;MH.audio?.unlock();
  if(d.a==='mute'){MH.audio?.setMuted(!MH.audio.muted);return}
  if(at==='result'&&performance.now()-shown<350)return; // the last tap of the game must not press a button
  if(d.g){MH.audio?.play('pop');return play(d.g)}
  if(d.k==='again')return play(id,true);if(d.k==='list')return list();if(d.k==='menu')close()}
function key(c,rep){ // true: used
  if(c==='Escape'||c==='KeyX'){if(!rep)at==='list'?close():list();return true}
  if(wig&&MH.wiggle?.on)return rep||!!MH.wiggle.key(c);
  if(at==='result'&&rep&&(c==='Space'||c==='Enter'))return true; // still held from the game
  return false}
function open(){
  if(root||!H||!MH.games||!H.open())return false;if(!document.getElementById('prac-css')){const s=document.createElement('style');s.id='prac-css';s.textContent=CSS;document.head.append(s)}
  root=document.createElement('main');root.id='prac';root.setAttribute('aria-label','Try the mini-games');root.addEventListener('click',click);document.body.append(root);top=0;id='';list();return true}
function close(){if(!root)return;wipe();root.remove();root=null;at='';H.close()}
MH.practice={init(h){H=h},open,close,key,tick,get on(){return!!root}};
})();
