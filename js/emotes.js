// BunnyHeist: the emotes. A small tray with six big pictures, opened by the Emotes button or the key B; one tap or a key from 1 to 6
// picks. It goes away by itself: after a pick, a tap beside it, or a few seconds. The rules (party.js online, core.js alone) decide
// whether the bunny may; main.js frees the mouse while MH.emotes.on.
window.MH=window.MH||{};
(()=>{
const LIST=[['dance','Dance'],['wave','Wave'],['laugh','Laugh'],['clap','Clap'],['cry','Cry'],['faint','Faint']],STAY=7000;
const $=s=>document.querySelector(s),say=t=>MH.ui&&MH.ui.say&&MH.ui.say(t);
let box=null,on=false,off=0;
function make(){
  if(box)return box;const ic=MH.ui.kit.ic;box=$('#emo');if(!box){box=document.createElement('div');box.id='emo';box.hidden=true;document.body.append(box)}
  box.setAttribute('role','group');box.setAttribute('aria-label','Emotes');box.innerHTML=LIST.map(([k,t],i)=>`<button data-k="${k}">${ic(k)}<span>${t}</span><kbd>${i+1}</kbd></button>`).join('');
  for(const b of box.children){b.onpointerdown=e=>{e.preventDefault();e.stopPropagation()};b.onclick=()=>pick(b.dataset.k)}
  return box}
function place(){ // next to its button, clear of the map, the stick and the buttons for the right thumb
  const b=$('#tD'),r=b&&b.offsetParent!==null&&b.getBoundingClientRect(),w=innerWidth,h=innerHeight,W=box.offsetWidth,H=box.offsetHeight;if(!r||!r.width){box.style.left=(w-W)/2+'px';box.style.top=h*.62+'px';return}
  const top=['#btns','#base'].map(s=>$(s)).filter(e=>e&&e.offsetParent!==null&&e.offsetWidth).reduce((n,e)=>Math.min(n,e.getBoundingClientRect().top),h);
  let x=r.right-W,y=r.bottom+8;if(y+H>top-6||y+H>h-8){x=r.left-W-8;y=Math.min(r.top,top-H-6)} // no room below: beside it
  box.style.left=Math.max(8,Math.min(w-W-8,x))+'px';box.style.top=Math.max(8,Math.min(h-H-8,y))+'px'}
function show(v){if(v===on)return;on=v;clearTimeout(off);const b=$('#tD');if(v){make();off=setTimeout(close,STAY)}if(box){box.hidden=!v;if(v)place()}if(b)b.setAttribute('aria-expanded',v)}
const open=()=>{if(MH.ui.mode==='play')show(true)},close=()=>show(false),toggle=()=>on?close():open();
function pick(k){
  close();const T=MH.team;let ok=false;
  if(T&&T.view){T.emote(k);return} // it says itself why not
  const W=MH.dbg&&MH.dbg.W;if(!W)return;
  ok=MH.core.emote?MH.core.emote(W,k):k==='dance'&&MH.core.dance&&MH.core.dance(W);if(!ok)say('Not now. Your paws are busy.')}
function key(c){ // true: that key was ours
  if(!on)return false;const m=/^(?:Digit|Numpad)([1-6])$/.exec(c);if(m){pick(LIST[m[1]-1][0]);return true}
  if(c==='KeyB'||c==='Escape'){close();return true}return false}
document.addEventListener('pointerdown',e=>{if(on&&!(e.target.closest&&e.target.closest('#emo,#tD,#pad')))close()},true); // you may keep walking with the tray open
addEventListener('resize',()=>{if(on)place()});
MH.emotes={toggle,open,close,key,LIST,get on(){return on}};
})();
