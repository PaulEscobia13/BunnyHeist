// BunnyHeist: the security cameras. A big picture and beside it a drawn plan of the museum; every camera is a number on it, always at the same
// place, so that the building can be learnt by heart. A click or tap on a number, or anywhere in a room, shows that camera. This file only draws the frame, the plan and the noise: main.js renders the picture into rect().
// open(host,{W,cam,desk,touch,alerts,power,battery,pick(i),close()}) update({cam,alerts,power,battery,me:{x,z}}) shut() rect() key(code) room(W,x,z)
// The plan is drawn once per size. Per frame: nothing, unless something has changed.
window.MH=window.MH||{};
(()=>{
const INK='#2b0a16',HALF=1,FAR=12,LOOK=12; // how wide and how far a camera sees (as in party.js), and how many seconds a phone lasts
const LV=[['#9dbbd3','#7d9fbb'],['#ffe9c4','#e8c795'],['#ffb9a4','#ee9680']],OUT=['#cfd6c2','#b3bda4'],FLOOR=['Basement','Ground','Upstairs'];
const el=(t,c,p,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;if(p)p.append(e);return e};
const pen=c=>c.getContext('2d',{willReadFrequently:true}); // in plain memory: phones wipe pictures that live on the graphics chip, and the plan is drawn only once
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),now=()=>performance.now();
const CSS=`.cc{position:absolute;inset:0;overflow:hidden;color:${INK};font:800 14px/1.2 Figtree,system-ui,sans-serif;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none}
.cc *{box-sizing:border-box;touch-action:none}.cc canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.cc .bk{position:absolute;border:5px solid ${INK};border-radius:34px;box-shadow:0 0 0 200vmax #ff7d6b}.cc .fi{position:absolute;inset:0;overflow:hidden;border-radius:28px}
.cc .ho{position:absolute;border:5px solid ${INK};border-radius:16px;box-shadow:0 0 0 200vmax #ffc94d}
.cc.desk .bk{border:0;border-radius:0;box-shadow:none}.cc.desk .fi{border-radius:0}.cc.desk .ho{box-shadow:0 0 0 200vmax #54232f}
.cc .ear{position:absolute;width:66px;height:104px;border:5px solid ${INK};border-bottom:0;border-radius:50% 50% 0 0/60% 60% 0 0;background:#ffb5a3;box-shadow:inset 0 0 0 11px #ffc94d}
.cc .tb{position:absolute;display:flex;align-items:center;gap:8px;height:34px;padding:0 10px;background:${INK};color:#fff6ea;border-radius:11px 11px 0 0;font-size:15px}
.cc .tb i{flex:none;width:12px;height:12px;border-radius:50%;background:#ff5a5a;animation:ccb 1s steps(2) infinite}.cc .tb b{flex:none;min-width:26px;padding:2px 6px;border-radius:9px;background:#ffc94d;color:${INK};text-align:center}
.cc .tb span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cc .tb em{flex:none;font-style:normal;font-size:12px;padding:2px 7px;border-radius:6px;background:#ff5a5a;color:${INK}}
.cc .ba{flex:none;width:34px;height:17px;border:2px solid #fff6ea;border-radius:5px;padding:2px}.cc .ba u{display:block;height:100%;background:#8fe3c0;transform-origin:0 0}.cc .ba.low u{background:#ff5a5a}
.cc .sc{position:absolute;overflow:hidden;border-radius:0 0 10px 10px;background:repeating-linear-gradient(#2b0a161f 0 2px,#2b0a1600 2px 5px)}
.cc .sc::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 46px #1a060d80}
.cc .sc canvas{image-rendering:pixelated;opacity:0}.cc .sc.no canvas{opacity:1}.cc .sc p{position:absolute;inset:0;margin:0;display:none;place-content:center;text-align:center;color:#fff6ea;font:400 30px/1.15 var(--fun,sans-serif);text-shadow:0 0 10px ${INK},0 3px 0 ${INK}}
.cc .sc p small{display:block;font:800 15px/1.4 Figtree,system-ui,sans-serif}.cc.off .sc p{display:grid;z-index:1}
.cc .pl{position:absolute;border:4px solid ${INK};border-radius:14px;overflow:hidden;background:#fff6ea}.cc .pl{pointer-events:auto}.cc .pl.can{cursor:pointer}body.phone:not(.touch) #gl{cursor:default!important}
.cc .pin{position:absolute;left:0;top:0;transition:none;width:40px;height:40px;padding:0;margin:0;min-width:0;min-height:0;border:0;border-radius:50%;background:none;box-shadow:none;color:${INK};pointer-events:auto;cursor:pointer;display:grid;place-items:center}
.cc .pin s{display:grid;place-items:center;width:28px;height:28px;border:3px solid ${INK};border-radius:50%;background:#fff6ea;text-decoration:none;font:800 14px/1 Figtree,system-ui,sans-serif}.cc .pin:hover s,.cc .pin.hot s{background:#ffd35c;box-shadow:0 0 0 3px #fff6ea}.cc .pin:focus-visible{outline:3px solid ${INK};outline-offset:-2px}
.cc .pin.on{z-index:2}.cc .pin.on s{width:36px;height:36px;background:#ff5a5a;font-size:17px;box-shadow:0 0 0 3px #fff6ea}.cc.off .pin s{background:#b9a9a4}
.cc .al{position:absolute;border:3px solid #d3203c;border-radius:50%;background:#ff3a4a40;pointer-events:none}.cc .al::after{content:"";position:absolute;inset:-3px;border:3px solid #d3203c;border-radius:50%;animation:cca 1.1s ease-out infinite}
.cc .me{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none}.cc .me::before{content:"";position:absolute;left:-7px;top:-7px;width:14px;height:14px;border:3px solid ${INK};border-radius:50%;background:#2fd0c4}
.cc .lg{position:absolute;display:flex;flex-wrap:wrap;gap:2px 12px;align-items:center;justify-content:center;font-size:13px;overflow:hidden}.cc .lg span{display:flex;align-items:center;gap:5px;white-space:nowrap}.cc .lg u{width:15px;height:15px;border:2px solid ${INK};border-radius:4px}.cc.desk .lg{color:#fff6ea}
.cc .kb{position:absolute;display:flex;gap:8px;pointer-events:none}.cc .kb button{pointer-events:auto;flex:1;display:flex;align-items:center;justify-content:center;gap:7px;height:100%;min-width:48px;min-height:0;margin:0;padding:0 6px;border:4px solid ${INK};border-radius:14px;background:#fff6ea;color:${INK};box-shadow:none;font:800 16px/1 Figtree,system-ui,sans-serif;white-space:nowrap;cursor:pointer}
.cc .kb .x{flex:2;background:#ff7d6b}.cc .kb button:active{transform:translateY(2px)}.cc .kb kbd{font:800 12px/1 Figtree,system-ui,sans-serif;padding:3px 6px;border:2px solid ${INK};border-radius:6px;background:#fff;box-shadow:none;color:${INK}}
.cc.thin .kb kbd{display:none}.cc.thin .kb{gap:5px}.cc.thin .kb button{min-width:44px;border-width:3px;font-size:14px;padding:0 3px}.cc svg{width:22px;height:22px;fill:none;stroke:${INK};stroke-width:4;stroke-linecap:round;stroke-linejoin:round}
@keyframes ccb{50%{opacity:.25}}@keyframes cca{from{transform:scale(.55);opacity:1}to{transform:scale(1.12);opacity:0}}`;
let S=null; // everything that belongs to the open screen
let noise=null; // four small pictures of snow, made once
function snow(){if(noise)return noise;noise=[0,1,2,3].map(()=>{const c=document.createElement('canvas');c.width=96;c.height=54;const g=pen(c),d=g.createImageData(96,54);for(let i=0;i<d.data.length;i+=4){const v=30+Math.random()*190*(Math.random()<.8?.6:1);d.data[i]=v;d.data[i+1]=v*.92;d.data[i+2]=v*1.02;d.data[i+3]=255}g.putImageData(d,0,0);return c});return noise}

// ---------- the plan ----------
const cell=(W,x,z)=>{const r=W.R[z];return r&&r[x]||'#'},wall=c=>c==='#'||c==='f';
const outside=(L,x,z)=>(L.roof||[]).some(r=>r[4]==='open'&&x>=r[0]&&x<=r[2]&&z>=r[1]&&z<=r[3]);
function view(W,c){const P=[[c.x,c.z]];for(let i=0;i<=40;i++){const a=c.a-HALF+i/40*2*HALF,dx=Math.cos(a)*.12,dz=Math.sin(a)*.12;let x=c.x,z=c.z,d=0;while(d<FAR&&!wall(cell(W,Math.floor(x+dx),Math.floor(z+dz)))){x+=dx;z+=dz;d+=.12}P.push([x,z])}return P}
// the numbers move apart until none covers another; a line leads back to the camera. The same size gives the same places, always
function spread(cams,k,w,h){const P=cams.map(c=>({x:c.x*k,y:c.z*k,X:c.x*k,Y:c.z*k})),D=Math.min(41,Math.sqrt(w*h/cams.length)*.8);
  for(let n=0;n<220;n++){if(n<200)for(const p of P){p.x+=(p.X-p.x)*.02;p.y+=(p.Y-p.y)*.02}
    for(let i=0;i<P.length;i++)for(let j=0;j<i;j++){const a=P[i],b=P[j];let dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);if(d>=D)continue;if(d<.01){dx=1;dy=i%2?1:-1;d=1.4}const q=(D-d)/2/d;a.x+=dx*q;a.y+=dy*q;b.x-=dx*q;b.y-=dy*q}
    for(const p of P){p.x=clamp(p.x,20,w-20);p.y=clamp(p.y,20,h-20)}}
  return P}
// Which camera belongs to which spot? Rooms end at walls, at stairs and edges, and at doorways: a gap of at most three tiles with a thin wall beside it.
// A room shows its own camera (the one that sees the spot, then the nearest); a room without one shows the camera that sees most of it, or the nearest on foot.
let plan=null;
function rooms(W,V){if(plan&&plan.W===W)return plan;const w=W.w,h=W.h,n=W.cctv.length,at=(x,z)=>z*w+x,ok=(x,z)=>x>=0&&z>=0&&x<w&&z<h&&!wall(cell(W,x,z)),door=new Uint8Array(w*h),room=new Int16Array(w*h).fill(-1),cam=new Int8Array(w*h).fill(-1),R=[],N=[[1,0],[-1,0],[0,1],[0,-1]];
  for(let z=1;z<h-1;z++)for(let x=1;x<w-1;x++)for(const [a,b] of [[1,0],[0,1]]){if(ok(x,z)||!ok(x+a,z+b))continue;let n=1;while(n<5&&ok(x+a*n,z+b*n))n++;if(n>4)continue; // x,z and X,Z: the two posts
    const X=x+a*n,Z=z+b*n;if(ok(x+b,z+a)&&ok(x-b,z-a)||ok(X+b,Z+a)&&ok(X-b,Z-a))for(let i=1;i<n;i++)door[at(x+a*i,z+b*i)]=1}
  const Y=new Float32Array(w*h);for(let z=0;z<h;z++)for(let x=0;x<w;x++)if(ok(x,z)){Y[at(x,z)]=MH.core.floorY(W,x+.5,z+.5);if(W.S[z]&&W.S[z][x]&&!door[at(x,z)])door[at(x,z)]=2}
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){if(!ok(x,z)||room[at(x,z)]>=0||door[at(x,z)])continue;const id=R.length,q=[[x,z]];room[at(x,z)]=id;for(const [a,b] of q)for(const [i,j] of N)if(ok(a+i,b+j)&&room[at(a+i,b+j)]<0&&!door[at(a+i,b+j)]&&Math.abs(Y[at(a,b)]-Y[at(a+i,b+j)])<.4){room[at(a+i,b+j)]=id;q.push([a+i,b+j])}R.push(q)}
  const grow=[];room.forEach((r,i)=>{if(r>=0)grow.push(i)});for(const i of grow)for(const [a,b] of N){const x=i%w+a,z=(i/w|0)+b,j=at(x,z);if(ok(x,z)&&room[j]<0){room[j]=room[i];grow.push(j)}} // a doorway belongs to one of its rooms
  const inside=(P,x,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++)if(P[i][1]>y!==P[j][1]>y&&x<(P[j][0]-P[i][0])*(y-P[i][1])/(P[j][1]-P[i][1])+P[i][0])c=!c;return c};
  const sees=V.map(P=>{const s=new Uint8Array(w*h);for(let z=0;z<h;z++)for(let x=0;x<w;x++)if(ok(x,z)&&inside(P,x+.5,z+.5))s[at(x,z)]=1;return s});
  const home=W.cctv.map(c=>{const x=Math.floor(c.x),z=Math.floor(c.z);return ok(x,z)?room[at(x,z)]:-1}),walk=W.cctv.map(c=>{const d=new Int16Array(w*h).fill(999),x=Math.floor(c.x),z=Math.floor(c.z);if(!ok(x,z))return d;const q=[at(x,z)];d[q[0]]=0;for(const i of q)for(const [a,b] of N){const X=i%w+a,Z=(i/w|0)+b,j=at(X,Z);if(ok(X,Z)&&d[j]>d[i]+1){d[j]=d[i]+1;q.push(j)}}return d});
  const OWN=R.map((q,id)=>home.flatMap((r,i)=>r===id?[i]:[]));
  for(let more=true;more;){more=false;const F=OWN.map(o=>o.length>0);OWN.forEach((o,id)=>{if(F[id])return;const B={};room.forEach((r,i)=>{if(r===id&&door[i]!==1)for(const [a,b] of N){const j=i+b*w+a,q=room[j];if(q!==id&&F[q]&&door[j]!==1)B[q]=(B[q]||0)+1}}); // a terrace is part of the hall it looks into
    const t=Object.keys(B).sort((a,b)=>B[b]-B[a])[0];if(B[t]>3){o.push(...OWN[t]);more=true}})}
  R.forEach((q,id)=>{const own=OWN[id];let most=-1,m=0;if(!own.length)for(let i=0;i<n;i++){let c=0;for(const [x,z] of q)c+=sees[i][at(x,z)];if(c>m){m=c;most=i}}
    for(let c=0;c<w*h;c++)if(room[c]===id){let b=most;if(b<0){let s=1e9;for(const i of own.length?own:walk.keys()){const d=walk[i][c]+(own.length&&!sees[i][c]?500:0);if(d<s){s=d;b=i}}}cam[c]=b}});
  return plan={W,room,cam,door}}
// the floor tile meant by a spot in museum tiles, -1 for none. A click on a wall counts for the floor beside it
function spot(W,V,x,z){const Q=rooms(W,V),X=Math.floor(x),Z=Math.floor(z);let b=-1,s=4;for(let j=Z-2;j<=Z+2;j++)for(let i=X-2;i<=X+2;i++){if(i<0||j<0||i>=W.w||j>=W.h)continue;const c=j*W.w+i,d=i===X&&j===Z?0:Math.hypot(i+.5-x,j+.5-z);if(Q.cam[c]>=0&&d<s){s=d;b=c}}return b}
function hover(c){if(!S||S.hc===c)return;S.hc=c;const Q=rooms(S.W,S.V),i=c<0?-1:Q.cam[c],r=c<0?-1:Q.room[c],k=i+' '+r;S.pl.classList.toggle('can',i>=0);if(k===S.hk)return;S.hk=k;S.btn.forEach((b,j)=>b.classList.toggle('hot',j===i));
  const g=pen(S.hov),d=S.hov.width/(S.pl.clientWidth||1),q=S.k;g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,S.hov.width,S.hov.height);if(i<0)return;g.fillStyle='#2fd0c4';g.globalAlpha=.5;g.beginPath();for(let j=0;j<Q.cam.length;j++)if(Q.cam[j]===i&&Q.room[j]===r)g.rect(j%S.W.w*q,(j/S.W.w|0)*q,q,q);g.fill();g.globalAlpha=1}
const under=e=>{const r=S.base.getBoundingClientRect();return spot(S.W,S.V,(e.clientX-r.left)/S.k,(e.clientY-r.top)/S.k)};
function shape(g,P,k){g.beginPath();P.forEach(([x,z],i)=>i?g.lineTo(x*k,z*k):g.moveTo(x*k,z*k));g.closePath()}
function levels(W){const F=MH.core.floorY,s=new Set();for(let z=0;z<W.h;z++)for(let x=0;x<W.w;x++)if(!wall(cell(W,x,z))&&!(W.S[z]&&W.S[z][x]))s.add(Math.round(F(W,x+.5,z+.5)*10)/10);
  const ys=[...s].sort((a,b)=>a-b),at=W.van||W.ex||W.start,gy=at?F(W,at.x,at.z):0;let gi=0;ys.forEach((y,i)=>{if(Math.abs(y-gy)<Math.abs(ys[gi]-gy))gi=i});return{ys,gi}}
const hue=(lv,y)=>{let i=0;lv.ys.forEach((v,j)=>{if(Math.abs(v-y)<Math.abs(lv.ys[i]-y))i=j});return clamp(i-lv.gi+1,0,2)};
function paint(g,W,k,w,h){ // floors, stairs, walls, then the things one looks for
  const F=MH.core.floorY,lv=S.lv,L=W.L,o=Math.max(2,k*.3),floor=(x,z)=>!wall(cell(W,x,z));g.fillStyle='#fff6ea';g.fillRect(0,0,w,h);
  g.fillStyle=INK;for(let z=0;z<W.h;z++)for(let x=0;x<W.w;x++)if(floor(x,z))g.fillRect(x*k-o,z*k-o,k+2*o,k+2*o); // one dark shape a little larger than all floors: thick outlines
  for(let z=0;z<W.h;z++)for(let x=0;x<W.w;x++){if(!floor(x,z))continue;
    if(W.S[z]&&W.S[z][x]){const v=Math.abs(F(W,x+.5,z+.05)-F(W,x+.5,z+.95))>.01;for(let i=0;i<3;i++){g.fillStyle=i%2?'#fff6ea':'#8d5460';const p=i/3*k,q=k/3+.5;v?g.fillRect(x*k,z*k+p,k+.5,q):g.fillRect(x*k+p,z*k,q,k+.5)}continue}
    const i=hue(lv,F(W,x+.5,z+.5)),c=outside(L,x,z)&&i===1?OUT:LV[i],t=cell(W,x,z);g.fillStyle=c[0];g.fillRect(x*k,z*k,k+.6,k+.6);
    if('Covs'.includes(t)){g.fillStyle=c[1];g.beginPath();g.arc((x+.5)*k,(z+.5)*k,k*.3,0,7);g.fill()}else if(t==='G'){g.fillStyle='#7fcfd6';g.fillRect((x+.1)*k,(z+.1)*k,k*.8,k*.8)}}
  if(W.van){const v=W.van;g.save();g.translate(v.x*k,v.z*k);g.rotate(v.a);g.lineWidth=2;g.strokeStyle=INK;g.fillStyle='#8a8f9c';g.fillRect(-1.9*k,-.95*k,3.8*k,1.9*k);g.strokeRect(-1.9*k,-.95*k,3.8*k,1.9*k);g.fillStyle='#bfe6f2';g.fillRect(.8*k,-.7*k,.7*k,1.4*k);g.restore()}
  if(W.jail){const j=W.jail,a=j.dz?j.w:j.d,b=j.dz?j.d:j.w;g.fillStyle='#8d5460';g.fillRect((j.x-a/2)*k,(j.z-b/2)*k,a*k,b*k);g.fillStyle='#fff6ea';for(let i=.4;i<a;i+=.7)g.fillRect((j.x-a/2+i)*k,(j.z-b/2)*k,Math.max(1.5,k*.18),b*k)}
  if(L.power){const x=(L.power.x+.5)*k,y=(L.power.z+.5)*k,q=Math.max(7,k*1.1);g.fillStyle='#ffd21f';g.strokeStyle=INK;g.lineWidth=3;g.lineJoin='round';g.beginPath();[[.25,-1],[-.6,.15],[-.05,.15],[-.3,1],[.6,-.25],[.05,-.25]].forEach(([a,b],i)=>i?g.lineTo(x+a*q,y+b*q):g.moveTo(x+a*q,y+b*q));g.closePath();g.stroke();g.fill()}
  for(const {x,y,q} of bins(L,k)){g.lineWidth=2;g.strokeStyle=INK;g.fillStyle='#3fb56e';g.beginPath();g.rect(x-q,y-q,2*q,2*q);g.fill();g.stroke(); // a garbage hatch: a small bin
    g.fillStyle='#fff6ea';g.beginPath();g.moveTo(x-q*.5,y-q*.2);g.lineTo(x+q*.5,y-q*.2);g.lineTo(x+q*.36,y+q*.7);g.lineTo(x-q*.36,y+q*.7);g.closePath();g.fill();g.fillRect(x-q*.62,y-q*.5,q*1.24,q*.2);g.fillRect(x-q*.2,y-q*.72,q*.4,q*.24)}}
// where the bins go: at the wall, or as far into the room as it takes to come out from under a number
function bins(L,k){const q=clamp(k*.95,6.5,10);return(L.chute||[]).map(c=>{let x=(c.x+.5-c.dx*.5)*k+c.dx*q,y=(c.z+.5-c.dz*.5)*k+c.dz*q;for(let i=0;i<40&&S.pins.some(p=>Math.hypot(clamp(p.x,x-q,x+q)-p.x,clamp(p.y,y-q,y+q)-p.y)<16);i++){x+=c.dx;y+=c.dz}return{x,y,q}})}
function names(g,W,k,w,h,pins){ // room names where there is room for them, never over a number
  const f=clamp(Math.round(k*1.15),10,14),R=pins.map(p=>[p.x-17,p.y-17,p.x+17,p.y+17]);for(const {x,y,q} of bins(W.L,k))R.push([x-q-2,y-q-2,x+q+2,y+q+2]);g.font=`800 ${f}px Figtree,system-ui,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  const list=W.cctv.map((c,i)=>{const V=S.V[i].slice(1);let x=0,z=0;for(const [a,b] of V){const q=.55*Math.min(1,7/(Math.hypot(a-c.x,b-c.z)||1));x+=c.x+(a-c.x)*q;z+=c.z+(b-c.z)*q}return{t:c.n,x:x/V.length*k,y:z/V.length*k}});
  if(W.L.power)list.push({t:'Power',x:(W.L.power.x+.5)*k,y:(W.L.power.z+.5)*k-Math.max(7,k*1.1)-f});for(const [t,o] of [['Jail',W.jail],['Security',W.desk],['Van',W.van]])if(o)list.push({t,x:o.x*k,y:o.z*k});
  for(const q of list){const words=q.t.split(' '),forms=[[q.t]];if(words.length>1){let best=null;for(let i=1;i<words.length;i++){const a=[words.slice(0,i).join(' '),words.slice(i).join(' ')],m=Math.max(a[0].length,a[1].length);if(!best||m<best.m)best={a,m}}forms.unshift(best.a)}
    let hit=null;for(let r=0;r<=30&&!hit;r+=5)for(const L of forms){const lw=Math.max(...L.map(s=>g.measureText(s).width))/2+2,lh=L.length*f*.54+1;
      for(let a=0;a<(r?10:1)&&!hit;a++){const x=clamp(q.x+Math.cos(a*.628)*r*1.4,lw+3,w-lw-3),y=clamp(q.y+Math.sin(a*.628)*r,lh+3,h-lh-3),b=[x-lw,y-lh,x+lw,y+lh];if(!R.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]))hit={x,y,L,b}}if(hit)break}
    if(!hit)continue;R.push(hit.b);hit.L.forEach((s,i)=>{const y=hit.y+(i-(hit.L.length-1)/2)*f*1.06;g.lineWidth=3.5;g.strokeStyle='#fff6eae0';g.strokeText(s,hit.x,y);g.fillStyle=INK;g.fillText(s,hit.x,y)})}}

// ---------- where everything goes ----------
function inset(){const s=getComputedStyle(S.probe),n=k=>parseFloat(s[k])||0;return{t:n('paddingTop'),r:n('paddingRight'),b:n('paddingBottom'),l:n('paddingLeft')}}
const box=(e,x,y,w,h)=>{const s=e.style;s.left=x+'px';s.top=y+'px';s.width=w+'px';s.height=h+'px'};
function layout(){const W=S.W,vw=S.host.clientWidth||innerWidth,vh=S.host.clientHeight||innerHeight,i=inset(),desk=S.desk,side=vw>vh;S.vw=vw;S.vh=vh;
  let x=i.l,y=i.t,w=vw-i.l-i.r,h=vh-i.t-i.b;const big=!desk&&w>1000&&h>640;
  if(big){const q=Math.min(w-80,1060),r=Math.min(h-150,600);x+=(w-q)/2;y+=(h-r)/2+50;w=q;h=r} // a phone in front of you, ears and all
  S.ears.forEach((e,j)=>{e.hidden=!big;e.style.left=x+w/2+(j?26:-92)+'px';e.style.top=y-99+'px'});
  desk?box(S.bk,0,0,vw,vh):box(S.bk,x,y,w,h);const bx=desk?0:x,by=desk?0:y,b=desk?0:5;
  const m=desk?(h<500?8:20):(h<500||w<500?10:18),g=Math.max(8,m*.7),A=W.w/W.h,kh=h<290?40:h<360?44:50,lh=side&&h<290?0:h<500&&side?20:22;S.root.classList.toggle('thin',side&&h<290);x+=m;y+=m;w-=2*m;h-=2*m;let P,Q; // P plan, Q picture with its title
  if(side){const all=h-kh-lh-2*g,pw=Math.min(all*A,clamp(w*.44,200,desk?600:480)),ph=pw/A,cw=Math.max(pw,204);P={x:x+w-(cw+pw)/2,y:y+Math.max(0,(all-ph)/2),w:pw,h:ph};Q={x,y,w:w-cw-g-4,h};box(S.lg,x+w-cw,P.y+ph+g*.6,cw,lh);box(S.kb,x+w-cw,y+h-kh,cw,kh)}
  else{const room=h-kh-lh-2.6*g;let pw=w,ph=pw/A;if(ph>room*.56){ph=room*.56;pw=ph*A}const qh=Math.min(room-ph,w*1.05),q=(room-ph-qh)/2;Q={x,y:y+q,w,h:qh};P={x:x+(w-pw)/2,y:y+q+qh+g,w:pw,h:ph};box(S.lg,x,P.y+ph+g*.6,w,lh);box(S.kb,x,y+h-kh,w,kh)}
  box(S.ho,Q.x-bx-b,Q.y-by-b,Q.w,Q.h);S.r={x:Math.round(Q.x+5),y:Math.round(Q.y+39),w:Math.round(Q.w-10),h:Math.round(Q.h-44)};box(S.tb,Q.x+4,Q.y+4,Q.w-8,35);box(S.sc,S.r.x,S.r.y,S.r.w,S.r.h);
  box(S.pl,P.x,P.y,P.w,P.h);const iw=P.w-8,ih=P.h-8,k=S.k=Math.min(iw/W.w,ih/W.h),d=Math.min(2,window.devicePixelRatio||1);for(const c of [S.base,S.hov,S.top,S.txt]){c.width=Math.round(iw*d);c.height=Math.round(ih*d)}
  S.pins=spread(W.cctv,k,iw,ih);const G=pen(S.base);G.setTransform(d,0,0,d,0,0);paint(G,W,k,iw,ih);
  G.fillStyle='#ffc94d33';for(const V of S.V){shape(G,V,k);G.fill()}
  S.pins.forEach((p,j)=>{S.btn[j].style.transform=`translate(${p.x-20}px,${p.y-20}px)`;G.strokeStyle=INK;G.lineWidth=2.5;G.beginPath();G.moveTo(p.X,p.Y);G.lineTo(p.x,p.y);G.stroke();G.fillStyle='#ff5a5a';G.beginPath();G.arc(p.X,p.Y,Math.max(3,k*.35),0,7);G.fill();G.lineWidth=1.5;G.stroke()});
  const N=pen(S.txt);N.setTransform(d,0,0,d,0,0);names(N,W,k,iw,ih,S.pins);
  const r=document.documentElement.style;r.setProperty('--phl',S.r.x+10+'px');r.setProperty('--phr',vw-S.r.x-S.r.w+10+'px');r.setProperty('--phb',vh-S.r.y-S.r.h+10+'px');
  S.shown=-1;S.aKey='';S.mx=null;S.hc=-1;S.hk='';S.pl.classList.remove('can');for(const b of S.btn)b.classList.remove('hot')}

// ---------- what changes ----------
function mark(){ // another camera: its number, its name, its cone
  const i=S.shown=S.cam,c=S.W.cctv[i];if(!c)return;S.btn.forEach((b,j)=>{const on=j===i;if(b.classList.contains('on')!==on){b.classList.toggle('on',on);on?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current')}});
  S.num.textContent=i+1;S.name.textContent=c.n||'Camera '+(i+1);const g=pen(S.top),d=S.top.width/(S.pl.clientWidth||1);g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,S.top.width,S.top.height);
  shape(g,S.V[i],S.k);g.fillStyle='#ffc94d8c';g.fill();g.lineWidth=3;g.lineJoin='round';g.strokeStyle='#ff5a5a';g.stroke();const p=S.pins[i];g.beginPath();g.moveTo(p.X,p.Y);g.lineTo(p.x,p.y);g.stroke()}
function warn(A){ // red circles: a thief had trouble somewhere in there
  let s='';for(const a of A)s+=a.x.toFixed(1)+','+a.z.toFixed(1)+','+(a.r||6)+';';if(s===S.aKey)return;S.aKey=s;while(S.al.length<A.length){const e=el('div','al');S.pl.insertBefore(e,S.btn[0]);S.al.push(e)}
  S.al.forEach((e,i)=>{const a=A[i];e.hidden=!a;if(!a)return;const r=(a.r||6)*S.k;box(e,a.x*S.k-r,a.z*S.k-r,2*r,2*r)})}
function hiss(on){if(S.no!==on){S.no=on;S.sc.classList.toggle('no',on)}if(!on)return;const t=now();if(t<S.nT)return;S.nT=t+80;pen(S.sn).drawImage(snow()[S.nI=(S.nI+1)%4],0,0)}
function update(o){if(!S)return;if(o)for(const k of ['cam','alerts','power','battery','me'])if(o[k]!==undefined)S[k]=o[k];
  if(S.vw!==(S.host.clientWidth||innerWidth)||S.vh!==(S.host.clientHeight||innerHeight))layout();
  if(S.cam!==S.shown){if(S.shown>=0)S.zap=now()+230;mark()}
  const off=S.power===false||!!S.power&&S.power.on===false;if(off!==S.off){if(S.off&&!off)S.zap=now()+500;S.off=off;S.root.classList.toggle('off',off);S.live.textContent=off?'OFF':'LIVE'}hiss(off||now()<S.zap);
  warn(S.alerts||[]);
  if(!S.desk){const b=S.battery==null?1-(now()-S.t0)/1000/LOOK:S.battery,q=Math.round(clamp(b,0,1)*20);if(q!==S.bq){S.bq=q;S.bat.firstChild.style.transform=`scaleX(${q/20})`;S.bat.classList.toggle('low',q<6)}}
  const m=S.me;if(m&&(S.mx===null||Math.abs(m.x-S.mx)+Math.abs(m.z-S.mz)>.2)){S.mx=m.x;S.mz=m.z;S.dot.hidden=false;S.dot.style.transform=`translate(${m.x*S.k}px,${m.z*S.k}px)`}}

// ---------- open, shut, keys ----------
const push=(b,f)=>{b.type='button';b.onpointerdown=e=>{if(e.button>0)return;e.preventDefault();e.stopPropagation();f()};b.onclick=e=>{if(!e.detail)f();b.blur()}}; // at once, not when the finger leaves; detail 0: keyboard or a screen reader
const pick=i=>{if(S&&i!==S.cam&&S.W.cctv[i])S.o.pick?.(i)},step=d=>{const n=S.W.cctv.length;pick((S.cam+d+n)%n)};
function open(host,o){shut();if(!host||!o||!o.W||!(o.W.cctv||[]).length)return false;if(!document.getElementById('cc-css'))el('style','',document.head,CSS).id='cc-css';
  const W=o.W,s=S={host,o,W,desk:!!o.desk,cam:o.cam|0,alerts:o.alerts||[],power:o.power,battery:o.battery,me:o.me||null,shown:-1,aKey:'',al:[],btn:[],zap:now()+260,nT:0,nI:0,no:null,off:null,bq:-1,t0:now(),mx:null,dig:'',digT:0,V:W.cctv.map(c=>view(W,c)),lv:levels(W)};
  host.textContent='';const r=s.root=el('div','cc'+(s.desk?' desk':''),host);s.probe=el('div','',r);s.probe.style.cssText='position:absolute;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  s.bk=el('div','bk',r);s.ears=[el('div','ear',r),el('div','ear',r)];s.ho=el('div','ho',el('div','fi',s.bk));
  s.sc=el('div','sc',r);s.sn=el('canvas','',s.sc);s.sn.width=96;s.sn.height=54;const p=el('p','',s.sc);el('span','',p,'No power');el('small','',p,'Go and fix the fuses');
  s.tb=el('div','tb',r);el('i','',s.tb);s.num=el('b','',s.tb);s.name=el('span','',s.tb);s.name.setAttribute('role','status');s.live=el('em','',s.tb,'LIVE');if(!s.desk){s.bat=el('div','ba',s.tb);el('u','',s.bat);s.bat.setAttribute('aria-label','Battery')}
  s.pl=el('div','pl',r);s.pl.setAttribute('role','group');s.pl.setAttribute('aria-label','Plan of the museum. Pick a camera');s.base=el('canvas','',s.pl);s.hov=el('canvas','',s.pl);s.top=el('canvas','',s.pl);s.txt=el('canvas','',s.pl);s.dot=el('div','me',s.pl);s.dot.hidden=true;
  s.pl.onpointerdown=e=>{if(e.button>0||!S)return;e.preventDefault();e.stopPropagation();const c=under(e);if(c>=0)pick(rooms(W,s.V).cam[c])};
  s.pl.onpointermove=e=>{if(e.pointerType!=='touch'&&S)hover(e.target.closest('.pin')?-1:under(e))};s.pl.onpointerleave=()=>hover(-1);
  W.cctv.forEach((c,i)=>{const b=el('button','pin',s.pl);el('s','',b,i+1);b.setAttribute('aria-label',`Camera ${i+1}: ${c.n}`);b.title=c.n;push(b,()=>pick(i));s.btn.push(b)});
  s.lg=el('div','lg',r);const chip=(c,t)=>{const q=el('span','',s.lg);el('u','',q).style.background=c;q.append(t)},seen=new Set(s.lv.ys.map((y,i)=>clamp(i-s.lv.gi+1,0,2)));for(const i of [2,1,0])if(seen.has(i))chip(LV[i][0],FLOOR[i]);if((W.L.roof||[]).some(q=>q[4]==='open'))chip(OUT[0],'Outside');
  s.kb=el('div','kb',r);const key=(c,l,t,d,k,f)=>{const b=el('button',c,s.kb);b.setAttribute('aria-label',l);if(d)b.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;if(t)el('span','',b,t);if(!o.touch)el('kbd','',b,k);push(b,f)};
  key('','Previous camera','','M15 5l-7 7 7 7','A',()=>step(-1));key('x',s.desk?'Get up':'Put the phone away',s.desk?'Get up':'Put away','',s.desk?'E':'C',()=>S&&S.o.close?.());key('','Next camera','','M9 5l7 7-7 7','D',()=>step(1));
  layout();update();return true}
function shut(){if(!S)return;const s=S;S=null;s.root.remove()}
function key(c){if(!S)return false;const n=S.W.cctv.length;
  if(c==='KeyA'||c==='KeyD'){step(c==='KeyA'?-1:1);return true}
  const m=/^(?:Digit|Numpad)(\d)$/.exec(c);if(m){const t=now(),two=t-S.digT<900?S.dig+m[1]:'',v=+two>=10&&+two<=n?two:m[1];S.dig=v.length>1?'':m[1];S.digT=t;if(+v>0)pick(+v-1);return true} // 1 then 2, quickly: camera 12
  const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[c];if(!d)return false;
  const a=S.pins[S.cam];let b=-1,q=1e9;S.pins.forEach((p,i)=>{const f=(p.x-a.x)*d[0]+(p.y-a.y)*d[1],s=Math.abs((p.x-a.x)*d[1])+Math.abs((p.y-a.y)*d[0]);if(i!==S.cam&&f>4&&f>s*.5&&f+s*1.6<q){q=f+s*1.6;b=i}});if(b>=0)pick(b);return true}
MH.cctv={open,update,shut,key,room:(W,x,z)=>{const V=W.cctv.map(c=>view(W,c)),c=spot(W,V,x,z);return c<0?-1:rooms(W,V).cam[c]},rect:()=>S?S.r:null,get on(){return !!S},get cam(){return S?S.cam:-1}};
})();
