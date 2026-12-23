// BunnyHeist: wriggle out of a Sergeant's arms. Two paws, hit in turn; the one to hit next is lit, a bar fills, and then: pop.
// open(host,{touch,calm,role:'thief'|'guard',send(d),name}) update({wig,free}) key(code) -> true if used, shut(), on
// Only a change of side counts and is sent (d: -1 left, 1 right), so holding a key does nothing. The rules decide how full the bar is; this file only shows it.
// Per frame: nothing, unless the bar has moved.
window.MH=window.MH||{};
(()=>{
const INK='#2b0a16',GAP=112,el=(t,c,p,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;if(p)p.append(e);return e}; // GAP: ms between two sends, the rules count 9 a second
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),now=()=>performance.now(),sound=(n,x)=>MH.audio?.play?.(n,x);
const PAW='<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="13" cy="28" rx="6.5" ry="8.5" transform="rotate(-24 13 28)"/><ellipse cx="25" cy="15" rx="7" ry="9.5" transform="rotate(-7 25 15)"/><ellipse cx="40" cy="15" rx="7" ry="9.5" transform="rotate(7 40 15)"/><ellipse cx="52" cy="28" rx="6.5" ry="8.5" transform="rotate(24 52 28)"/><path d="M32.5 28c9 0 17 9.5 17 18 0 7-5 9.5-9 9.5-3.5 0-5-1.5-8-1.5s-4.5 1.5-8 1.5c-4 0-9-2.5-9-9.5 0-8.5 8-18 17-18z"/></svg>';
const BUN='<svg viewBox="0 0 48 56" aria-hidden="true"><path class="e a" d="M18 26C10 18 9 3 14 3s10 10 9 22z"/><path class="e b" d="M30 26c8-8 9-23 4-23s-10 10-9 22z"/><ellipse cx="24" cy="38" rx="17" ry="14.5"/><path class="m" d="M14 34l5 3-5 3M34 34l-5 3 5 3M20 45q2-3 4 0 2-3 4 0"/></svg>';
const CSS=`.wg{position:absolute;inset:0;overflow:hidden;pointer-events:none;color:${INK};font:800 14px/1.2 Figtree,system-ui,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;--p:92px;--w:0}
.wg *{box-sizing:border-box;touch-action:none}.wg svg{display:block;overflow:visible}
.wg .cd2{position:absolute;left:50%;bottom:calc(var(--sb,16px) + 92px);width:360px;height:104px;translate:-50% 0;padding:8px 18px 0;text-align:center;background:#fff6ea;border:3px solid ${INK};border-radius:22px;box-shadow:0 5px 0 ${INK};animation:wgi .3s cubic-bezier(.3,1.7,.5,1)}
.wg h3{margin:0;font:400 25px/1.1 var(--fun,"Bagel Fat One",sans-serif);white-space:nowrap}
.wg .br{position:relative;height:24px;margin-top:18px;border:3px solid ${INK};border-radius:13px;background:#ffe9c4}.wg .br i{position:absolute;inset:0;overflow:hidden;border-radius:10px}
.wg .br u{position:absolute;inset:0;transform:scaleX(var(--w));transform-origin:0 0;background:#2fd0c4;transition:transform .12s linear,background .2s}.wg.hot .br u{background:#ffc94d}
.wg .bn{position:absolute;left:0;top:50%;width:100%;height:0;transform:translateX(calc(var(--w)*100%));transition:transform .12s linear}
.wg .bn svg{position:absolute;left:-19px;top:-31px;width:38px;height:45px;transform-origin:50% 80%;transition:transform .09s}
.wg .bn path,.wg .bn ellipse{fill:#fff;stroke:${INK};stroke-width:3.5;stroke-linecap:round;stroke-linejoin:round}.wg .bn .m{fill:none;stroke-width:2.8}.wg .e{transition:transform .13s}.wg .a{transform-origin:20px 26px}.wg .b{transform-origin:28px 26px}
.wg.l .bn svg{transform:rotate(-20deg)}.wg.r .bn svg{transform:rotate(20deg)}.wg.l .e{transform:rotate(32deg)}.wg.r .e{transform:rotate(-32deg)}
.wg small{display:block;margin-top:5px;font:800 13px/1.2 Figtree,system-ui,sans-serif;color:#6e3b45;transition:opacity .3s}.wg.know small{opacity:0}
.wg .pw{position:absolute;bottom:calc(var(--sb,16px) + 92px);width:var(--p);height:var(--p);min-width:0;min-height:0;margin:0;padding:0;display:grid;place-items:center;border:4px solid ${INK};border-radius:50%;background:#d9c4b6;box-shadow:0 5px 0 ${INK};color:${INK};pointer-events:auto;cursor:pointer;transition:transform .07s,box-shadow .07s,background .07s;-webkit-tap-highlight-color:transparent}
.wg .pw::before{content:"";position:absolute;inset:-12px;border-radius:50%}.wg .pw svg{width:58%;height:58%;fill:${INK};opacity:.45;pointer-events:none}
.wg .pw.L{left:calc(50% - 196px - var(--p))}.wg .pw.R{right:calc(50% - 196px - var(--p))}.wg .pw.L svg{rotate:-14deg}.wg .pw.R svg{rotate:14deg}
.wg .pw.nx{background:#ffc94d;box-shadow:0 5px 0 ${INK},0 0 0 7px #fff6ea}.wg .pw.nx svg{opacity:1}.wg .pw.dn{transform:translateY(5px) scale(.94);box-shadow:0 0 0 ${INK};background:#2fd0c4}.wg .pw:focus-visible{outline:4px solid #fff;outline-offset:6px}
.wg .pw kbd{position:absolute;bottom:-12px;left:50%;translate:-50% 0;display:grid;place-items:center;min-width:32px;height:30px;padding:0 6px;border:3px solid ${INK};border-radius:9px;background:#fff;color:${INK};box-shadow:0 2px 0 ${INK};font:800 16px/1 Figtree,system-ui,sans-serif;pointer-events:none}
.wg.tc{--p:min(116px,29vw)}.wg.tc kbd{display:none}.wg.tc .pw{bottom:calc(var(--sb,16px) + 12px)}.wg.tc .pw.L{left:calc(var(--sl,12px) + 6px)}.wg.tc .pw.R{right:calc(var(--sr,12px) + 6px)}
.wg.tc .cd2{bottom:calc(var(--sb,16px) + 34px + var(--p));width:min(340px,100% - 24px)}
@media(max-height:499px){.wg.tc .cd2{bottom:calc(var(--sb,16px) + 92px);width:min(410px,100% - 290px);height:44px;padding:0 24px 0 14px;display:flex;align-items:center;gap:20px;border-radius:16px}.wg.tc h3{flex:none;font-size:18px}.wg.tc .cd2 .br{flex:1;height:20px;margin:0}.wg.tc small{display:none}}
.wg .gd{position:absolute;left:50%;top:calc(var(--st,12px) + 114px);max-width:calc(100% - 24px);translate:-50% 0;padding:5px 14px 9px;background:#fff6ea;border:3px solid ${INK};border-radius:16px;box-shadow:0 4px 0 ${INK};text-align:center;opacity:0;transition:opacity .2s}.wg.show .gd{opacity:1}
.wg .gd p{display:flex;gap:4px;justify-content:center;margin:0;font:800 15px/1.3 Figtree,system-ui,sans-serif;white-space:nowrap}.wg .gd p b{min-width:0;overflow:hidden;text-overflow:ellipsis}.wg .gd .br{height:15px;margin-top:13px;border-width:2.5px}.wg .gd .br u{background:#ff7d6b}.wg.hot .gd .br u{background:#ff3a4a}.wg .gd .bn svg{width:27px;height:32px;left:-13px;top:-22px}
@media(min-width:1100px){.wg .gd{top:var(--st,12px)}}
@media(max-width:700px) and (orientation:portrait){.wg.tc.free .cd2{bottom:calc(var(--sb,16px) + 266px);width:240px;height:92px}.wg .gd{top:calc(var(--st,12px) + 215px)}}
.wg.free .cd2,.wg.free .gd{background:#8fe3c0}.wg.free .pw,.wg.free small{visibility:hidden}.wg.free .bn svg{transform:translateY(-16px) scale(1.3)}.wg.free .e{transform:none}
.wg:not(.calm) .pw.nx{animation:wgp .5s ease-in-out infinite}.wg:not(.calm) .pw.dn{animation:none}.wg:not(.calm) .pw.no{animation:wgn .22s}
.wg:not(.calm).sh .cd2,.wg:not(.calm).show .gd{animation:wgs .16s linear infinite}.wg:not(.calm).free .cd2,.wg:not(.calm).free .gd{animation:wgf .45s cubic-bezier(.3,1.7,.5,1)}
.wg.calm *{animation:none!important}.wg.calm .bn svg,.wg.calm .e{transform:none!important}
@keyframes wgi{from{transform:translateY(30px) scale(.8);opacity:0}}@keyframes wgp{50%{transform:scale(1.07)}}@keyframes wgn{30%{transform:scale(1.16) rotate(-9deg)}70%{transform:scale(1.16) rotate(9deg)}}
@keyframes wgs{25%{transform:translate(calc(var(--w)*-3px),1px) rotate(calc(var(--w)*-1.5deg))}75%{transform:translate(calc(var(--w)*3px),0) rotate(calc(var(--w)*1.5deg))}}@keyframes wgf{0%{transform:scale(.8)}50%{transform:scale(1.12) rotate(-2deg)}}`;
let S=null; // everything that belongs to the open screen

function bar(p){const b=el('div','br',p);el('u','',el('i','',b));el('div','bn',b).innerHTML=BUN;b.setAttribute('role','progressbar');b.setAttribute('aria-label','How close to breaking free');b.setAttribute('aria-valuemin',0);b.setAttribute('aria-valuemax',100);return b}
function lean(d){S.root.classList.toggle('l',d<0);S.root.classList.toggle('r',d>0)}
function light(){for(const d of [-1,1])S.pw[d].classList.toggle('nx',S.next===d)}
function down(d){const b=S.pw[d];b.classList.add('dn');clearTimeout(b.t);b.t=setTimeout(()=>b.classList.remove('dn'),90)}
// never faster than the rules count: what comes too quickly waits, and a waiting left and right cancel each other out, so the sides stay in turn
function flush(){const s=S;if(!s||s.free||s.qT||!s.out.length)return;const w=s.at+GAP-now();if(w>0){s.qT=setTimeout(()=>{s.qT=0;if(S===s)flush()},w);return}s.at=now();s.o.send?.(s.out.shift());flush()}
function hit(d){ // a paw was hit. The same one again does not count: the other one jumps to say so
  if(!S||S.role!=='thief'||S.free)return;
  if(d===S.last){const t=now();if(t-S.no<260)return;S.no=t;const b=S.pw[-d];b.classList.remove('no');void b.offsetWidth;b.classList.add('no');clearTimeout(b.n);b.n=setTimeout(()=>b.classList.remove('no'),230);return}
  S.last=d;S.next=-d;S.n++;if(S.n===8)S.root.classList.add('know');down(d);light();lean(d);S.pw[-d].classList.remove('no');S.root.classList.add('sh');clearTimeout(S.sT);S.sT=setTimeout(()=>S&&S.root.classList.remove('sh'),350);
  sound('wiggle',S.wig);if(S.out.length>1)S.out.pop();else S.out.push(d);flush()}
const bodyTouch=()=>document.body.classList.contains('touch');
function mode(t){S.touch=t;S.root.classList.toggle('tc',t);if(S.hint)S.hint.textContent=t?'Tap left, right, left, right':'Press A, D, A, D, fast'} // the game may change between keys and fingers while this is open
function update(o){if(!S||!o)return;const bt=bodyTouch();if(bt!==S.bt){S.bt=bt;if(bt!==S.touch)mode(bt)}
  if(o.wig!==undefined&&!S.free){const w=clamp(+o.wig||0,0,1),q=Math.round(w*200);
    if(S.role==='guard'){const t=now();if(w>S.wig+.002){S.seen=t;if(t-S.gT>150){S.gT=t;S.side=-S.side;lean(S.side)}}const show=w>.015&&(w>.12||t-S.seen<900);if(show!==S.show){S.show=show;S.root.classList.toggle('show',show)}}
    S.wig=w;if(q!==S.q){S.q=q;S.root.style.setProperty('--w',q/200);S.br.setAttribute('aria-valuenow',q>>1);const hot=S.hot?w>.55:w>.7;if(hot!==S.hot){S.hot=hot;S.root.classList.toggle('hot',hot);if(S.h)S.h.textContent=hot?'Almost free!':'Wiggle! Break free!'}}}
  if(o.free&&!S.free){S.free=true;S.root.style.setProperty('--w',1);S.root.classList.remove('sh','l','r','hot');S.root.classList.add('free','show');if(S.h)S.h.textContent='Free! Run!';else S.p.textContent='They broke free!';sound('popfree')}}
function push(b,d){b.type='button';const stop=e=>{if(e.cancelable)e.preventDefault();e.stopPropagation()};
  b.addEventListener('pointerdown',e=>{stop(e);if(e.pointerType==='mouse'&&e.button>0)return;hit(d)}); // at once; every finger is its own pointer, so two thumbs work
  for(const n of ['touchstart','touchmove','touchend'])b.addEventListener(n,stop,{passive:false}); // no zoom by quick taps, no scrolling, no magnifier on an iPhone
  for(const n of ['contextmenu','dblclick','mousedown'])b.addEventListener(n,stop);
  b.addEventListener('click',e=>{stop(e);if(!e.detail)hit(d);b.blur()})} // detail 0: keyboard or a screen reader
function open(host,o={}){shut();if(!host)return false;if(!document.getElementById('wg-css'))el('style','',document.head,CSS).id='wg-css';
  const guard=o.role==='guard',calm=o.calm===undefined?!!window.matchMedia?.('(prefers-reduced-motion:reduce)').matches:!!o.calm;
  const s=S={o,role:guard?'guard':'thief',wig:0,q:-1,last:0,next:-1,n:0,no:-9999,out:[],at:-9999,qT:0,free:false,hot:false,show:false,seen:-9999,gT:0,side:1,pw:{}};
  const r=s.root=el('div','wg'+(calm?' calm':''),host);
  if(guard){const c=el('div','gd',r);s.p=el('p','',c);el('b','',s.p,o.name||'They');s.p.append((o.name?'is':'are')+' wiggling! Hurry to jail');s.br=bar(c)}
  else{const c=el('div','cd2',r);s.h=el('h3','',c,'Wiggle! Break free!');s.h.setAttribute('role','status');s.br=bar(c);s.hint=el('small','',c);
    for(const [d,c2,n,k] of [[-1,'L','Left paw','A'],[1,'R','Right paw','D']]){const b=s.pw[d]=el('button','pw '+c2,r);b.innerHTML=PAW;b.setAttribute('aria-label',n);el('kbd','',b,k);push(b,d)}light()}
  s.bt=bodyTouch();mode(!!o.touch);update({wig:o.wig||0});return true}
function shut(){if(!S)return;const s=S;S=null;clearTimeout(s.sT);clearTimeout(s.qT);for(const d of [-1,1])if(s.pw[d]){clearTimeout(s.pw[d].t);clearTimeout(s.pw[d].n)}s.root.remove()}
const SIDE={KeyA:-1,ArrowLeft:-1,KeyD:1,ArrowRight:1};
function key(c){if(!S||S.role!=='thief'||S.free||!Object.hasOwn(SIDE,c))return false;hit(SIDE[c]);return true}
MH.wiggle={open,update,key,shut,get on(){return !!S},get role(){return S?S.role:null}};
})();
