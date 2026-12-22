// Magpie Hour 3D: game logic and levels. No rendering here, and no THREE.
window.MH=window.MH||{};
(function(){
'use strict';
MH.WALL=4.6;      // wall height
MH.PLINTH=.45;    // how high a posing plinth lifts the magpie
const STEP=1.2,TAU=Math.PI*2,NB=[[1,0],[-1,0],[0,1],[0,-1]],DIR={'>':['r',1,0],'<':['l',-1,0],'^':['u',0,-1],n:['d',0,1]};

// ---------- levels ----------
// room: carved floor [x0,z0,x1,z1]. lvl: raised floor [x0,z0,x1,z1,level]. wall, rug: rectangles.
// st: stairs [x0,z0,x1,z1,char]; a run of stair tiles shares one rise. put: single map chars, 'char x z'.
// g: wardens {r:waypoints, v:patrol speed, ease:1 for a dozy one}. b: beetles. c: eyes [tile x,tile z,centre heading].
// l: beams [x1,z1,x2,z2,phase] in world units; a phase below 0 is a steady beam on the switch.
const L=[
{n:'The Cloakroom Wing',d:'One slow warden and a wall of easy pickings.',par:130,prize:'Harbour, Lamps Out',pz:[17,0],
 tip:'Stay out of the lantern light and help yourself to the art.',
 w:22,h:16,a:-Math.PI/2,
 room:[[1,1,20,14]],wall:[[7,1,7,2],[7,5,7,9],[7,12,7,14]],
 lvl:[[11,1,20,4,1]],st:[[15,5,16,6,'^']],
 rug:[[3,3,4,12],[11,10,18,11]],
 put:'P 3 13,f 0 8,v 1 2,f 3 0,s 12 2,f 17 0,v 19 7,f 21 11,o 8 13,o 19 13,C 10 7,C 13 7,C 18 7,X 18 11',
 g:[{r:[[10,9],[17,9],[17,13],[10,13]],v:1,ease:1}]},
{n:'Porcelain Hall',d:'Two wardens, a tall terrace and a stubborn safe.',par:180,prize:'The Tidewater Pearl',
 tip:'Climb on an empty plinth and hold a pose: wardens take you for a statue.',
 w:24,h:18,a:-Math.PI/2,
 room:[[1,1,22,16]],wall:[[7,1,7,2],[7,5,7,11],[7,14,7,16],[16,1,16,7],[16,10,16,13]],
 lvl:[[14,6,15,11,1],[16,8,16,9,1],[17,1,22,10,1]],st:[[12,8,13,9,'>'],[20,11,21,12,'^']],
 rug:[[3,3,4,13],[10,3,11,14]],
 put:'P 3 15,f 0 7,v 1 1,f 11 0,s 9 9,v 14 2,S 19 1,f 23 5,v 17 16,o 6 9,o 14 14,o 9 5,o 18 5,o 21 8,o 22 14,C 9 7,C 9 12,C 13 4,X 11 15',
 g:[{r:[[9,3],[12,3],[12,13],[8,13]],v:1.05},{r:[[18,3],[21,3],[20,9],[14,9]],v:1}]},
{n:'The Beam Court',d:'A sunken court ringed with light beams.',par:240,prize:'A Clockmaker’s Heart',
 tip:'Blinking beams can be timed, but the steady ones only obey a switch.',
 w:28,h:18,a:-Math.PI/2,
 room:[[1,1,26,16]],
 wall:[[6,1,6,2],[6,5,6,7],[6,10,6,12],[6,15,6,16],[20,1,20,1],[20,4,20,7],[20,10,20,13],[20,16,20,16],[21,6,22,6],[25,6,26,6],[21,11,26,11]],
 lvl:[[0,0,27,17,1],[10,5,16,12,0]],st:[[10,8,11,9,'<'],[15,8,16,9,'>']],
 rug:[[2,3,3,14],[12,7,14,10]],
 put:'P 2 15,f 0 9,v 5 1,f 13 0,s 13 5,f 24 0,S 25 9,s 22 10,f 13 17,w 25 15,o 8 8,o 18 6,o 18 11,o 22 5,o 4 7,C 10 3,C 16 3,C 10 14,C 16 14,X 13 11',
 g:[{r:[[8,2],[18,2],[18,15],[8,15]]},{r:[[24,3],[18,3],[18,10]],v:1.1}],
 c:[[21,16,-.8]],
 l:[[6.5,8,6.5,10,0],[20.5,2,20.5,4,1.2],[20.5,14,20.5,16,2.6],[23,6.5,25,6.5,.6],[20.5,8,20.5,10,-1]]},
{n:'Restorers’ Vault',d:'The vault is locked and the key has company.',par:230,prize:'The Unfinished Queen',
 tip:'Throw a trinket and a warden will go to see what made the noise.',
 w:28,h:20,a:-Math.PI/2,
 room:[[1,1,26,18]],
 wall:[[7,1,7,3],[7,6,7,13],[7,16,7,18],[19,1,19,2],[19,5,19,11],[19,14,19,18],[20,9,26,9]],
 lvl:[[0,0,27,6,1],[20,1,26,8,1]],st:[[3,7,4,8,'^'],[12,7,13,8,'^']],
 rug:[[3,10,4,15],[10,11,16,12]],
 put:'P 3 17,v 1 11,f 0 3,f 10 0,f 16 0,s 15 9,D 19 3,D 19 4,S 23 1,v 26 7,k 17 17,f 27 13,v 8 8,o 5 2,o 9 9,o 17 5,o 14 15,o 21 11,o 21 7,o 25 17,C 10 14,C 16 14,C 10 5,C 14 5,X 23 14',
 g:[{r:[[17,3],[3,3]]},{r:[[13,17],[17,15]],v:1.1},{r:[[24,13],[12,12]]}]},
{n:'The Listening Gallery',d:'Brass beetles cannot see you, but they hear every step.',par:210,prize:'Bell of the Drowned Town',
 tip:'Beetles are blind, so creep past them or keep to the soft rugs.',
 w:30,h:20,a:-Math.PI/2,
 room:[[1,1,28,18]],
 wall:[[1,5,3,5],[6,5,13,5],[16,5,23,5],[26,5,28,5],[10,1,10,1],[10,4,10,4],[19,1,19,1],[19,4,19,4],[1,14,3,14],[6,14,13,14],[16,14,22,14],[25,14,28,14],[10,15,10,18],[19,15,19,15],[19,18,19,18]],
 lvl:[[0,0,29,5,1]],st:[[4,6,5,7,'^'],[14,6,15,7,'^'],[24,6,25,7,'^']],
 rug:[[2,10,27,11],[4,12,5,16],[23,12,24,13]],
 put:'P 4 17,v 1 16,f 0 7,f 4 0,s 8 2,f 14 0,v 21 1,f 25 0,s 14 17,S 27 17,o 7 12,o 12 2,o 18 12,o 22 3,o 27 3,o 17 16,o 21 16,C 8 9,C 12 9,C 17 9,C 21 9,X 27 8',
 g:[{r:[[3,3],[26,3]]},{r:[[23,17],[23,11],[13,11]],v:1.2}],
 b:[{r:[[7,8],[22,8],[22,13],[7,13]]},{r:[[12,16],[16,18]]}],
 c:[[1,13,-.7]]},
{n:'The Comet Room',d:'Everything they have, around one last safe.',par:230,prize:'The Comet Egg',
 tip:'Three ways lead into the vault: a key, a switch or good timing.',
 w:32,h:22,a:-Math.PI/2,
 room:[[1,1,30,20]],
 wall:[[6,1,6,2],[6,5,6,15],[6,18,6,20],[11,6,14,6],[17,6,20,6],[20,7,20,13],[11,14,14,14],[17,14,20,14],[11,7,11,8],[11,11,11,13],[24,1,24,2],[24,5,24,15],[24,18,24,20]],
 lvl:[[11,6,20,14,1],[25,1,30,12,1],[25,1,30,5,2]],
 st:[[9,9,10,10,'>'],[15,15,16,16,'^'],[15,4,16,5,'n'],[27,13,28,14,'^'],[27,6,28,7,'^']],
 rug:[[3,3,4,16],[9,18,22,19],[13,9,18,11]],
 put:'P 3 19,f 0 12,v 1 1,s 5 8,f 10 0,S 18 8,D 11 9,D 11 10,k 29 4,f 31 9,v 22 12,w 30 19,s 9 12,v 13 8,o 4 9,o 8 7,o 13 12,o 22 7,o 26 10,o 12 17,o 19 17,o 26 17,o 13 2,C 9 3,C 21 3,C 9 16,C 22 16,X 22 19',
 g:[{r:[[8,2],[22,2],[22,5],[8,5]]},{r:[[8,18],[22,18]]},{r:[[26,11],[29,11],[28,3],[26,3]],v:1.2}],
 b:[{r:[[22,8],[22,14]]}],
 c:[[25,20,-.8]],
 l:[[15,6.5,17,6.5,0],[15,14.5,17,14.5,-1],[24.5,16,24.5,18,1.4]]}
];
for(const q of L){ // turn the drawing instructions into the two grids
  const m=Array.from({length:q.h},()=>Array(q.w).fill('#')),y=Array.from({length:q.h},()=>Array(q.w).fill(0));
  const fill=(r,g,c)=>{for(let z=r[1];z<=r[3];z++)for(let x=r[0];x<=r[2];x++)if(g[z]&&x<q.w)g[z][x]=c};
  q.room.forEach(r=>fill(r,m,'.'));(q.rug||[]).forEach(r=>fill(r,m,','));(q.wall||[]).forEach(r=>fill(r,m,'#'));(q.st||[]).forEach(r=>fill(r,m,r[4]));
  (q.lvl||[]).forEach(r=>fill(r,y,r[4]));
  q.put.split(',').forEach(s=>{const [c,x,z]=s.trim().split(' ');m[+z][+x]=c});
  q.m=m.map(r=>r.join(''));q.y=y.map(r=>r.join(''));
}
MH.LEVELS=L;

// ---------- names and numbers ----------
const PN=['Three Moons, One Ladder','Orchard at Low Tide','Aunt in Vermilion','The Patient Volcano','Study of a Closed Door','Picnic Before Rain','Lighthouse, Asleep','Two Kettles Arguing','The Long Tuesday','Fog with Bicycle'];
const VN=['Salt-glaze urn','Fishbone vase','Blue thimble jar','Moth-wing pitcher'],SN=['The Polite Giant','Seated Wind','Knot, Reconsidered','A Very Small King','Dancer Without a Floor'];
const WALK=3.4,SNEAK=1.7,RAD=.28,PATROL=1.3,LOOK=2,CHASE=2.8,BPAT=1.1,BLOOK=2.6;
const VR=6,VA=.5,CR=5.5,CA=.36,GRAB=.62,BEAM=4.2,BEAMON=2,FOOT=2.2,SMOKE=1.9;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),clamp=(v,a,b)=>v<a?a:v>b?b:v;
const adiff=(a,b)=>{let d=(b-a)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d};
const at=(W,x,z)=>{const r=W.R[z];return r&&r[x]||'#'};
const isWall=c=>c=='#'||c=='f';
const lv=(W,k)=>W.up[k]||0;
const rnd=W=>{W._r=(W._r*16807)%2147483647;return W._r/2147483647};
const ev=(W,type,o)=>W.events.push(Object.assign({type},o)),sfx=(W,name)=>W.events.push({type:'sfx',name});
function say(W,text,gap){if(gap){if(W.t<(W._sayT||0))return;W._sayT=W.t+gap}W.events.push({type:'say',text})}

// ---------- the building ----------
function solid(W,x,z){const c=at(W,x,z);return c=='#'||c=='f'||c=='v'||c=='s'||c=='S'||c=='C'||c=='w'||c=='o'||(c=='D'&&!W._open)}
function opaque(W,x,z){const c=at(W,x,z);return c=='#'||c=='f'||c=='C'||(c=='D'&&!W._open)}
function yIn(W,tx,tz,u,v){ // floor height inside a tile, u and v from 0 to 1
  const s=W.S[tz]&&W.S[tz][tx];if(!s)return W.H[tz]&&W.H[tz][tx]!==undefined?W.H[tz][tx]*STEP:0;
  const k=s.dir=='r'?u:s.dir=='l'?1-u:s.dir=='d'?v:1-v;return s.y0+(s.y1-s.y0)*k}
function floorY(W,x,z){const tx=Math.floor(x),tz=Math.floor(z);return yIn(W,tx,tz,x-tx,z-tz)}
function edgeBlocked(W,tx,tz,dx,dz){
  if(isWall(at(W,tx,tz))||isWall(at(W,tx+dx,tz+dz)))return false;
  for(let i=0;i<2;i++){const u=dx?(dx>0?1:0):i,v=dz?(dz>0?1:0):i;
    if(Math.abs(yIn(W,tx,tz,u,v)-yIn(W,tx+dx,tz+dz,dx?1-u:u,dz?1-v:v))>.05)return true}
  return false}
// March a ray through the tiles. Light stops at walls, columns and at any change of floor (unless flat is false).
function cast(W,x,z,a,max,flat){
  const cx=Math.cos(a),cz=Math.sin(a),y=floorY(W,x,z);let tx=Math.floor(x),tz=Math.floor(z);
  const sx=cx>0?1:-1,sz=cz>0?1:-1,ix=Math.abs(cx)<1e-9?1e9:Math.abs(1/cx),iz=Math.abs(cz)<1e-9?1e9:Math.abs(1/cz);
  let nx=(cx>0?tx+1-x:x-tx)*ix,nz=(cz>0?tz+1-z:z-tz)*iz;
  for(;;){
    const d=Math.min(nx,nz);if(d>=max)return max;
    if(nx<nz){tx+=sx;nx+=ix}else{tz+=sz;nz+=iz}
    const c=at(W,tx,tz);
    if(c=='C'){const ox=tx+.5-x,oz=tz+.5-z,b=ox*cx+oz*cz,q=ox*ox+oz*oz-b*b;if(q<.1764&&b>0){const h=b-Math.sqrt(.1764-q);return Math.min(max,Math.max(0,h))}}
    else if(isWall(c)||(c=='D'&&!W._open))return d;
    if(flat!==false){const e=d+.02;if(Math.abs(yIn(W,tx,tz,clamp(x+cx*e-tx,0,1),clamp(z+cz*e-tz,0,1))-y)>.7)return d}
  }}
const ray=(W,x,z,a,max)=>cast(W,x,z,a,max);
function clear(W,a,b,flat){const d=dist(a,b);if(d<.02)return true;
  if(flat!==false&&Math.abs(floorY(W,a.x,a.z)-floorY(W,b.x,b.z))>.7)return false;
  return cast(W,a.x,a.z,Math.atan2(b.z-a.z,b.x-a.x),d,flat)>=d-.03}
const los=(W,a,b)=>clear(W,a,b);

// ---------- finding a way ----------
const walkable=(W,x,z,dx,dz,shut)=>{const nx=x+dx,nz=z+dz;return !solid(W,nx,nz)&&!(shut&&at(W,nx,nz)=='D')&&!W._eb[(z*W.w+x)*4+(dx==1?0:dx==-1?1:dz==1?2:3)]};
function route(W,a,b,shut){ // to b, or to the reachable tile nearest b
  const w=W.w,from=W._from,q=W._q,s=Math.floor(a.x)+Math.floor(a.z)*w,e=Math.floor(b.x)+Math.floor(b.z)*w;from.fill(-2);
  let n=0,m=0,best=s,bd=1e9;q[m++]=s;from[s]=-1;
  while(n<m){const c=q[n++],x=c%w,z=(c/w)|0,d=Math.hypot(x+.5-b.x,z+.5-b.z);if(c==e){best=c;break}if(d<bd-.01){bd=d;best=c}
    for(let i=0;i<4;i++){const dx=NB[i][0],dz=NB[i][1],k=c+dx+dz*w;if(from[k]==-2&&walkable(W,x,z,dx,dz,shut)){from[k]=c;q[m++]=k}}}
  const p=[];for(let c=best;c!=s&&c>=0;c=from[c])p.unshift({x:c%w+.5,z:((c/w)|0)+.5});
  // cut corners where the straight line is open
  const o=[];let cur={x:a.x,z:a.z};for(let i=0;i<p.length;){let j=i;while(j+1<p.length&&j-i<12&&openLine(W,cur,p[j+1],shut))j++;o.push(p[j]);cur=p[j];i=j+1}
  return o}
function openLine(W,a,b,shut){const d=dist(a,b);if(d<.01)return true;const ux=(b.x-a.x)/d,uz=(b.z-a.z)/d,n=Math.ceil(d/.12);
  for(const s of [-.34,0,.34]){let px=-1,pz=-1;for(let i=0;i<=n;i++){const x=a.x+(b.x-a.x)*i/n-uz*s,z=a.z+(b.z-a.z)*i/n+ux*s,tx=Math.floor(x),tz=Math.floor(z);
    if(tx==px&&tz==pz)continue;if(solid(W,tx,tz)||(shut&&at(W,tx,tz)=='D'))return false;
    if(px>=0){const dx=tx-px,dz=tz-pz;if(dx&&dz){if(!walkable(W,px,pz,dx,0,shut)||!walkable(W,px+dx,pz,0,dz,shut)||!walkable(W,px,pz,0,dz,shut)||!walkable(W,px,pz+dz,dx,0,shut))return false}else if(!walkable(W,px,pz,dx,dz,shut))return false}
    px=tx;pz=tz}}
  return true}

// ---------- making a level ----------
function create(i,up){
  const q=L[i],R=q.m.map(r=>[...r]),H=q.y.map(r=>[...r].map(Number)),w=q.w,h=q.h;
  const W={i,L:q,w,h,t:0,status:'play',R,H,S:R.map(r=>r.map(()=>null)),p:null,gs:[],cams:[],las:[],loot:[],plinths:[],sw:null,power:true,key:false,keyAt:null,doors:[],
    start:null,ex:null,clouds:[],rings:[],thrown:[],crack:null,job:null,throwN:3,smokeN:1,seen:0,cash:0,events:[],
    up:Object.assign({claw:0,talon:0,bag:0,pocket:0},up),_open:false,_r:1234+i*77,_from:new Int32Array(w*h),_q:new Int32Array(w*h),_eb:new Uint8Array(w*h*4),_seg:[]};
  W.throwN+=lv(W,'pocket');
  R.forEach((r,z)=>r.forEach((c,x)=>{const d=DIR[c];if(!d)return;const [n,dx,dz]=d;let k=0,m=1;
    while(at(W,x-dx*(k+1),z-dz*(k+1))==c)k++;while(at(W,x+dx*m,z+dz*m)==c)m++;m+=k;
    const lo=H[z-dz*(k+1)][x-dx*(k+1)]*STEP,hi=H[z+dz*(m-k)][x+dx*(m-k)]*STEP;W.S[z][x]={dir:n,y0:lo+(hi-lo)*k/m,y1:lo+(hi-lo)*(k+1)/m}}));
  let pn=i*3,vn=i,sn=i*2;
  R.forEach((r,z)=>r.forEach((c,x)=>{
    const o={x:x+.5,z:z+.5,y:H[z][x]*STEP},open=(a,b)=>!solid(W,a,b);
    const face=()=>{for(const [dx,dz] of [[0,1],[1,0],[-1,0],[0,-1]])if(open(x+dx,z+dz)&&!edgeBlocked(W,x,z,dx,dz)){const back=isWall(at(W,x-dx,z-dz));if(c=='f'||back){o.nx=dx;o.nz=dz;if(c=='f')o.y=H[z+dz][x+dx]*STEP;return}}o.nx=0;o.nz=1};
    if('fvsS'.includes(c)){face();const id=W.loot.length,pr=q.pz?q.pz[0]==x&&q.pz[1]==z:c=='S';
      let n=pr?q.prize:c=='f'?PN[pn++%PN.length]:c=='v'?VN[vn++%VN.length]:SN[sn++%SN.length];
      const seed=c!='f'?i*10+id:pr?0:1+(i*10+id)%17; // seed 0 is the level 1 prize
      if(c=='f'&&!pr&&MH.art&&MH.art.title)n=MH.art.title(seed);
      W.loot.push(Object.assign(o,{id,k:c,seed,n,v:pr?(c=='S'?400+i*60:300):c=='f'?120:c=='v'?80:100,prize:pr,got:false,state:'real',fake:null,known:[]}))}
    if(c=='P'){W.start={x:o.x,z:o.z,y:o.y,a:q.a||0};r[x]='.'}
    if(c=='o')W.plinths.push(o);if(c=='w')W.sw=o;if(c=='X')W.ex=o;if(c=='k')W.keyAt=o;
    if(c=='D')W.doors.push({x:o.x,z:o.z,y:o.y,open:false,axis:isWall(at(W,x,z-1))||isWall(at(W,x,z+1))?'z':'x'});
  }));
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){W._seg.push([]);NB.forEach(([dx,dz],k)=>{if(edgeBlocked(W,x,z,dx,dz)){W._eb[(z*w+x)*4+k]=1;const X=x+(dx>0?1:0),Z=z+(dz>0?1:0);W._seg[z*w+x].push(dx?[X,z,X,z+1]:[x,Z,x+1,Z])}})}
  const s=W.start;W.p={x:s.x,z:s.z,y:s.y,a:s.a,speed:0,sneak:false,pose:false,carry:0,taking:0,vx:0,vz:0,lift:0,foot:0,poseT:0,on:null};
  const mk=(kind,r)=>{const [x,z]=r.r[0],n=r.r[1]||r.r[0];W.gs.push({id:W.gs.length,kind,x:x+.5,z:z+.5,y:floorY(W,x+.5,z+.5),a:Math.atan2(n[1]-z,n[0]-x),speed:0,st:'patrol',sus:0,ease:r.ease?1:0,range:kind=='owl'?(r.ease?4.6:VR):0,half:kind=='owl'?VA:0,
    r:r.r,v:r.v||(kind=='owl'?PATROL:BPAT),ri:0,path:[],wait:.6,look:0,lost:0,base:0,rep:0,run:0,grab:0,alert:0,goal:null})};
  (q.g||[]).forEach(r=>mk('owl',r));(q.b||[]).forEach(r=>mk('beetle',r));
  W.cams=(q.c||[]).map(([x,z,a])=>({x:x+.5-Math.cos(a)*.35,z:z+.5-Math.sin(a)*.35,y:H[z][x]*STEP,a,a0:a,sus:0,cool:0,range:CR,half:CA}));
  W.las=(q.l||[]).map(([x1,z1,x2,z2,ph])=>({x1,z1,x2,z2,y:floorY(W,(x1+x2)/2,(z1+z2)/2),on:true,steady:ph<0,ph,cool:0}));
  beams(W);return W}

// ---------- senses ----------
function beams(W){for(const l of W.las)l.on=l.steady?W.power:(W.t+l.ph)%BEAM<BEAMON}
const smoked=(W,o)=>W.clouds.some(c=>dist(c,o)<SMOKE);
function sees(W,o,p,flat){const d=dist(o,p);if(d>o.range)return false;
  if(Math.abs(adiff(o.a,Math.atan2(p.z-o.z,p.x-o.x)))>o.half&&d>.6)return false;
  return clear(W,o,p,flat)&&!smoked(W,p)&&!smoked(W,o)}
function noise(W,x,z,r,loud){const y=floorY(W,x,z);W.rings.push({x,z,y,r,t:0,loud:!!loud});
  for(const o of W.gs){if(o.st=='chase')continue;let d=Math.hypot(o.x-x,o.z-z);if(!clear(W,o,{x,z},false))d*=1.8;if(Math.abs(o.y-y)>.7)d+=1;
    if(d<r*(o.kind=='beetle'?1.7:1))investigate(W,o,{x,z},2.6)}}
function investigate(W,o,pt,look){if(o.st=='patrol'){sfx(W,'hoo');o.alert=0}o.st='look';o.path=route(W,o,pt);o.look=look;o.base=null}
function alarm(W,why){const p=W.p;sfx(W,'spot');W.seen++;say(W,why);ev(W,'spotted',{x:p.x,z:p.z});
  W.gs.filter(o=>o.kind=='owl'&&o.st!='chase').sort((a,b)=>dist(a,p)-dist(b,p)).slice(0,2).forEach(o=>investigate(W,o,p,3))}

// ---------- wardens and beetles ----------
const turn=(o,a,m)=>{const d=adiff(o.a,a);o.a+=clamp(d,-m,m)};
function walk(W,o,sp,dt){let s=sp*dt,n=o.path[0];if(!n)return true;
  for(const g of W.gs)if(g.id<o.id&&dist(g,o)<.7){s*=.4;break} // let the other one go first
  const a=Math.atan2(n.z-o.z,n.x-o.x),off=Math.abs(adiff(o.a,a));if(dist(o,n)>.05)turn(o,a,dt*(o.st=='chase'?9:5));
  if(off>1.1&&o.st!='chase')s*=.15; // swing round before setting off
  while(n&&s>0){const d=dist(o,n);if(d<=s){o.x=n.x;o.z=n.z;s-=d;o.path.shift();n=o.path[0]}else{o.x+=(n.x-o.x)/d*s;o.z+=(n.z-o.z)/d*s;s=0}}
  return !o.path.length}
const wp=(o,i)=>({x:o.r[i][0]+.5,z:o.r[i][1]+.5});
function guard(W,o,dt){
  const p=W.p,x0=o.x,z0=o.z,owl=o.kind=='owl';o.speed=0;
  if(smoked(W,o)&&o.st!='patrol'){o.grab=0;return}
  const ch=o.st=='chase',d=dist(o,p),level=Math.abs(o.y-floorY(W,p.x,p.z))<.7;
  const vis=owl&&(!p.pose||ch)&&sees(W,o,p,ch?false:true);
  if(vis){
    o.sus=Math.min(1,o.sus+dt/(.5+1.3*Math.min(1,d/o.range))*(p.sneak?.7:1)*(o.ease?.6:1));
    if(!ch&&o.sus>.4&&(o.st=='patrol'||!o.goal||dist(o.goal,p)>1)){investigate(W,o,p,2.6);o.goal={x:p.x,z:p.z}}
  }else if(!ch)o.sus=Math.max(0,o.sus-dt*.45);
  if(o.st=='look')o.alert+=dt;
  if(!ch&&vis&&o.sus>=1&&o.alert>.55){o.st='chase';o.lost=0;o.rep=0;o.run=0;W.seen++;sfx(W,'spot');ev(W,'spotted',{x:o.x,z:o.z});say(W,'Spotted! Run, get out of sight, then strike a pose.')}
  if(o.st=='chase'){
    if(vis){o.lost=0;o.goal={x:p.x,z:p.z}}else o.lost+=dt;
    o.rep-=dt;o.run+=dt;const pace=CHASE*(o.ease?.82:1)*(1-clamp((o.run-2)*.1,0,.32)); // owls get out of breath
    if(vis&&d<2&&openLine(W,o,p)){turn(o,Math.atan2(p.z-o.z,p.x-o.x),dt*9);const s=Math.min(pace*dt,Math.max(0,d-.3));o.x+=(p.x-o.x)/(d||1)*s;o.z+=(p.z-o.z)/(d||1)*s;o.path=[];o.rep=0}
    else{if(o.rep<=0&&o.goal){o.path=route(W,o,o.goal);o.rep=.25}walk(W,o,pace,dt)}
    if(o.lost>1.5){o.st='look';o.look=3;o.sus=.3;o.base=null;o.alert=0;o.goal=null}
  }else if(o.st=='look'){
    if(vis&&o.sus>.4&&d<2.5){turn(o,Math.atan2(p.z-o.z,p.x-o.x),dt*5);o.look=2.6;o.base=null} // stop and stare
    else if(walk(W,o,owl?LOOK:BLOOK,dt)){if(o.base===null)o.base=o.a;o.look-=dt;turn(o,o.base+Math.sin((2.6-o.look)*2.4)*1.1,dt*4);
      if(o.look<=0){o.st='patrol';o.goal=null;o.path=route(W,o,wp(o,o.ri),true)}}
  }else if(walk(W,o,o.v,dt)&&o.r.length>1){
    o.wait-=dt;const n=wp(o,(o.ri+1)%o.r.length);if(o.wait<.5)turn(o,Math.atan2(n.z-o.z,n.x-o.x),dt*3);
    if(o.wait<=0){o.ri=(o.ri+1)%o.r.length;o.wait=1;o.path=route(W,o,wp(o,o.ri),true)}}
  o.y=floorY(W,o.x,o.z);o.speed=dt>0?Math.hypot(o.x-x0,o.z-z0)/dt:0;
  // Being touched is not the end at once: there is a moment to wriggle free.
  if(d<GRAB&&level&&(!p.pose||o.st=='chase')&&clear(W,o,p)){
    if(owl&&o.st!='chase'){o.sus=Math.min(1,o.sus+dt/.4);if(o.st=='patrol')investigate(W,o,p,2.6);turn(o,Math.atan2(p.z-o.z,p.x-o.x),dt*6)}
    else{o.grab+=dt;if(o.grab>.28){W.status='caught';W.job=null;sfx(W,'lose');ev(W,'caught')}}
  }else o.grab=Math.max(0,o.grab-dt)}

// ---------- the magpie ----------
const ROUND={C:.42,v:.4,s:.4,o:.46,w:.38};
function push(W,p){ // slide out of whatever we overlap, deepest first
  for(let n=0;n<4;n++){let bd=1e-5,bx=0,bz=0;const tx=Math.floor(p.x),tz=Math.floor(p.z);
    const test=(cx,cz,r)=>{const dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz),o=r-d;if(o>bd&&d>1e-6){bd=o;bx=dx/d*o;bz=dz/d*o}};
    for(let z=tz-1;z<=tz+1;z++)for(let x=tx-1;x<=tx+1;x++){
      if(solid(W,x,z)){const c=at(W,x,z);
        if(ROUND[c]){if(!(c=='o'&&p.on&&p.on.x==x+.5&&p.on.z==z+.5))test(x+.5,z+.5,ROUND[c]+RAD)}
        else if(x==tx&&z==tz){const e=[p.x-x,x+1-p.x,p.z-z,z+1-p.z],m=Math.min(...e),k=e.indexOf(m);bd=9;bx=k==0?-m-RAD:k==1?m+RAD:0;bz=k==2?-m-RAD:k==3?m+RAD:0}
        else test(clamp(p.x,x,x+1),clamp(p.z,z,z+1),RAD)}
      const sg=x>=0&&z>=0&&x<W.w&&z<W.h&&W._seg[z*W.w+x];
      if(sg)for(const s of sg)test(clamp(p.x,s[0],s[2]),clamp(p.z,s[1],s[3]),RAD)}
    if(bd<=1e-5)break;p.x+=bx;p.z+=bz}}
function magpie(W,dt,inp){
  const p=W.p;let mx=inp.mx||0,mz=inp.mz||0,m=Math.hypot(mx,mz);if(m>1){mx/=m;mz/=m;m=1}if(m<.12)m=0;
  p.sneak=!!inp.sneak;p.carry=W.loot.reduce((n,l)=>n+(l.got?1:0),0);
  if(p.pose){p.poseT+=dt;const o=p.on,k=Math.min(1,dt*14);p.x+=(o.x-p.x)*k;p.z+=(o.z-p.z)*k;p.vx=p.vz=0;if(m>.35&&p.poseT>.3)p.pose=false}
  if(!p.pose){
    if(m>.35){W.crack=null;W.job=null}
    const top=(p.sneak?SNEAK:WALK)*(1-p.carry*[.018,.011,.005][lv(W,'bag')]),go=m&&!W.crack&&!W.job,tx=go?mx*top:0,tz=go?mz*top:0,k=1-Math.exp(-dt*(go?16:20));
    p.vx+=(tx-p.vx)*k;p.vz+=(tz-p.vz)*k;if(!go&&Math.hypot(p.vx,p.vz)<.05)p.vx=p.vz=0;
    const x0=p.x,z0=p.z;p.x+=p.vx*dt;p.z+=p.vz*dt;push(W,p);
    if(dt>0){const rx=(p.x-x0)/dt,rz=(p.z-z0)/dt,r=Math.hypot(rx,rz),v=Math.hypot(p.vx,p.vz);p.speed=Math.min(r,top);if(r<v){p.vx=rx;p.vz=rz}}
    if(go)turn(p,Math.atan2(mz,mx),dt*14);
    if(W.crack||W.job){const l=W.loot[(W.crack||W.job).id];turn(p,Math.atan2(l.z-p.z,l.x-p.x),dt*12)}
    p.foot+=dt*(p.speed/WALK);if(p.speed>.3&&p.foot>.33){p.foot=0;
      if(!p.sneak){sfx(W,'step');noise(W,p.x,p.z,FOOT*(at(W,Math.floor(p.x),Math.floor(p.z))==','?.42:1)*(1-.18*lv(W,'claw'))*Math.min(1,.3+.7*p.speed/WALK))}}
  }else p.speed=0;
  if(p.on&&!p.pose&&dist(p,p.on)>ROUND.o+RAD)p.on=null;
  const up=p.on&&dist(p,p.on)<ROUND.o?MH.PLINTH:0;p.lift+=(up-p.lift)*Math.min(1,dt*14);if(Math.abs(p.lift)<.002)p.lift=0;
  p.y=floorY(W,p.x,p.z)+p.lift}
function near(W){
  const p=W.p;if(p.pose||W.crack||W.job||W.status!='play')return null;let b=null,bs=9;const y=floorY(W,p.x,p.z);
  const seek=(o,type,label,range,fx,fz)=>{if(Math.abs(o.y-y)>.7)return;const d=Math.hypot(fx-p.x,fz-p.z);if(d>range)return;
    const s=d-.35*Math.cos(adiff(p.a,Math.atan2(o.z-p.z,o.x-p.x)))+(type=='pose'?.35:0);if(s<bs){bs=s;b={type,x:o.x,z:o.z,y:o.y,label};if(o.id!==undefined)b.id=o.id}};
  for(const l of W.loot)if(l.got){ // an empty frame can still be filled
    if(l.state=='empty'&&MH.games){const fx=l.x+l.nx*.5,fz=l.z+l.nz*.5;if((p.x-fx)*l.nx+(p.z-fz)*l.nz>0)seek(l,'paint','Hang a copy',1.15,fx,fz)}}
  else{
    if(l.k=='f'){const fx=l.x+l.nx*.5,fz=l.z+l.nz*.5;if((p.x-fx)*l.nx+(p.z-fz)*l.nz>0)seek(l,'loot','Take',1.15,fx,fz)}
    else if(l.k=='S')seek(l,'safe','Crack the safe',1.4,l.x,l.z);else seek(l,'loot','Take',1.3,l.x,l.z)}
  if(W.sw&&W.power)seek(W.sw,'switch','Cut the power',1.3,W.sw.x,W.sw.z);
  for(const o of W.plinths)seek(o,'pose','Pose',1.15,o.x,o.z);
  return b}
function got(W,l){l.got=true;W.cash+=l.v;W.p.taking=0;W.p.carry++;sfx(W,'take');ev(W,'got',{id:l.id});say(W,l.prize?`${l.n}! That’s the prize. Now find the rope.`:`${l.n}, ${l.v} coins`)}
// ---------- stealing mini-games ----------
// With MH.games loaded, act() beside a piece sets W.job={id,game,step,seed,ease}. main.js plays that game and reports
// finishJob(W,score,extra), where a score below 0 is a botched attempt, or cancelJob(W). A painting takes two games:
// step 'grab' empties the frame, then W.job becomes a new object with step 'copy', which hangs the dummy.
// Leaving early keeps the painting and leaves the frame empty. Without MH.games, holding to take works as before.
const gameFor=l=>{const g=MH.games;if(!g||!g.pick||!l||l.k=='S')return null;const k=g.pick(l);return k===undefined?null:k};
const ease=W=>clamp(.55-W.i*.08+lv(W,'talon')*.2,0,1);
const copyJob=(W,l)=>W.job={id:l.id,game:'copycat',step:'copy',seed:l.seed,ease:ease(W)};
function cancelJob(W){W.job=null}
function jobNoise(W,r){if(W.job&&r>0)noise(W,W.p.x,W.p.z,Math.min(7,+r),r>2)}
function finishJob(W,score,extra){
  const j=W.job;if(!j||W.status!='play'||typeof score!='number'||score!==score)return;const l=W.loot[j.id];
  if(score<0){jobNoise(W,5.5);W.job=null;sfx(W,'miss');say(W,j.step=='copy'?'The copy is ruined, and the frame is still empty.':'It slipped, and everyone heard it.');return}
  score=Math.min(1,score);if(score<.4)jobNoise(W,3.4);W.job=null;
  if(j.step=='grab'){if(l.got)return;l.state='empty';got(W,l);copyJob(W,l);return}
  if(j.step=='copy'){if(l.state!='empty')return}else if(l.got)return;
  const x=extra||{},b=Math.round(l.v*.25*score/5)*5;l.state='fake';l.fake={score,picks:Array.isArray(x.picks)?x.picks.slice(0,5):[],tilt:clamp(+x.tilt||0,-.6,.6)};l.bonus=b;W.cash+=b;
  if(j.step=='copy'){sfx(W,'click');say(W,score>=.7?'Nobody will spot that copy.':score>=.4?'It will do from a distance.':'It is a terrible copy. Hurry away.')}else got(W,l)}
// Wardens notice a frame or dummy when it is in their light, once each: they come and look, and never chase because of it.
function notice(W,o){
  if(o.react&&(o.react.t-=.1)<=0)o.react=null;if(o.st!='patrol')return;
  for(const l of W.loot){if(l.state=='real'||l.found||l.known.includes(o.id))continue;
    const q={x:l.x+l.nx*.56,z:l.z+l.nz*.56},d=dist(o,q);if(d>Math.min(o.range,5)||Math.abs(adiff(o.a,Math.atan2(l.z-o.z,l.x-o.x)))>.6||(l.k=='f'&&(o.x-q.x)*l.nx+(o.z-q.z)*l.nz<.2)||!clear(W,o,q))continue;
    const bad=l.state=='empty'?'empty':l.fake.score<.4?'poor':l.fake.score>=.7?'nod':'';
    if(bad=='empty'&&W.job&&W.job.id==l.id&&W.job.step=='copy')continue; // busy hands hide the gap
    l.known.push(o.id);if(!bad)continue;o.react={kind:bad,id:l.id,t:2.4};ev(W,'react',{kind:bad,guard:o.id,id:l.id});
    if(bad=='nod')continue;
    if(bad=='empty'){l.found=true;say(W,'A warden has found an empty frame.')}
    o.sus=Math.max(o.sus,.3);investigate(W,o,q,bad=='empty'?3.4:2.4);return}}
function act(W){
  if(W.status!='play'||W.job)return;const p=W.p,c=W.crack;
  if(c){const l=W.loot[c.id];if(Math.abs(adiff(c.a,c.n))<c.w){c.i++;l.dial=c.i;sfx(W,'click');if(c.i>=3){W.crack=null;got(W,l)}else{c.sp*=-1.12;c.n=c.a+Math.sign(c.sp)*Math.PI*(.6+rnd(W)*.7)}}
    else{sfx(W,'miss');c.i=l.dial=Math.max(0,c.i-1);noise(W,p.x,p.z,3.2,true);say(W,'The dial slipped, and that was loud.',2)}return}
  if(p.pose){p.pose=false;return}
  const n=near(W);if(!n)return;
  if(n.type=='paint')copyJob(W,W.loot[n.id]);
  if(n.type=='loot'){const l=W.loot[n.id],game=gameFor(l);if(game!==null)W.job={id:l.id,game,step:l.k=='f'?'grab':'take',seed:l.seed,ease:ease(W)}}
  if(n.type=='safe')W.crack={id:n.id,a:0,n:2.4,w:.3+lv(W,'talon')*.09,i:W.loot[n.id].dial||0,sp:2.4+W.i*.1}; // finished notches are remembered
  if(n.type=='switch'){W.power=false;sfx(W,'click');sfx(W,'beam');say(W,'The steady beam is down.');beams(W)}
  if(n.type=='pose'){p.on=W.plinths.find(o=>o.x==n.x&&o.z==n.z);p.pose=true;p.poseT=0;sfx(W,'click')}}
function toss(W,yaw){const p=W.p;if(W.status!='play'||!W.throwN||p.pose||W.crack||W.job)return;
  const a=yaw===undefined||yaw===null?p.a:yaw;let x=p.x,z=p.z;for(let d=0;d<5.2;d+=.1){const nx=p.x+Math.cos(a)*d,nz=p.z+Math.sin(a)*d;if(solid(W,Math.floor(nx),Math.floor(nz)))break;x=nx;z=nz}
  W.throwN--;W.thrown.push({x:p.x,z:p.z,y:p.y+.7,t:0,x0:p.x,z0:p.z,y0:p.y+.7,x1:x,z1:z,y1:floorY(W,x,z)+.08})}
function smoke(W){const p=W.p;if(W.status!='play'||!W.smokeN)return;W.smokeN--;W.clouds.push({x:p.x,z:p.z,y:floorY(W,p.x,p.z),t:4.5});sfx(W,'puff');
  for(const o of W.gs)if(o.st=='chase'&&dist(o,p)<6){o.st='look';o.path=[];o.look=3;o.sus=0;o.base=null;o.goal=null;o.alert=0}}

// ---------- one tick ----------
function tick(W,dt,inp){
  const p=W.p;W.t+=dt;beams(W);magpie(W,dt,inp);
  const n=inp.hold&&!p.pose&&!W.crack&&!W.job?near(W):null;
  if(n&&n.type=='loot'&&gameFor(W.loot[n.id])===null){if(p._tid!==n.id){p._tid=n.id;p.taking=0}p.taking+=dt/(.85-.2*lv(W,'talon'));if(p.taking>=1)got(W,W.loot[n.id])}else p.taking=Math.max(0,p.taking-dt*4);
  if(W.crack)W.crack.a+=W.crack.sp*dt;
  if(W.keyAt&&!W.key&&dist(W.keyAt,p)<.75&&Math.abs(W.keyAt.y-p.y)<.7){W.key=true;sfx(W,'key');say(W,'You have the key. Which door does it fit?')}
  if(!W._open)for(const d of W.doors)if(dist(d,p)<1.35&&Math.abs(d.y-p.y)<.7){if(W.key){W._open=true;W.doors.forEach(e=>e.open=true);sfx(W,'door');say(W,'The door is open.');break}else{say(W,'Locked. There is a key somewhere.',4);break}}
  W._nt=(W._nt||0)+dt;const look=W._nt>=.1;if(look)W._nt-=.1;
  for(const o of W.gs){if(look&&o.kind=='owl')notice(W,o);guard(W,o,dt);if(W.status!='play')return}
  for(const c of W.cams){c.a=c.a0+Math.sin(W.t*.7)*.75;c.cool=Math.max(0,c.cool-dt);
    if(!c.cool&&!p.pose&&sees(W,c,p)){c.sus+=dt/1.1;if(c.sus>=1){c.cool=5;c.sus=0;alarm(W,'The mechanical eye saw you. Wardens are coming.')}}else c.sus=Math.max(0,c.sus-dt)}
  for(const l of W.las){l.cool-=dt;if(!l.on||l.cool>0||Math.abs(l.y-p.y)>.9)continue;
    const vx=l.x2-l.x1,vz=l.z2-l.z1,k=clamp(((p.x-l.x1)*vx+(p.z-l.z1)*vz)/(vx*vx+vz*vz),0,1);
    if(Math.hypot(l.x1+vx*k-p.x,l.z1+vz*k-p.z)<.22){l.cool=2.5;sfx(W,'beam');alarm(W,'You broke a beam. Wardens are coming.')}}
  for(const q of W.thrown){q.t=Math.min(1,q.t+dt/.5);q.x=q.x0+(q.x1-q.x0)*q.t;q.z=q.z0+(q.z1-q.z0)*q.t;q.y=q.y0+(q.y1-q.y0)*q.t+Math.sin(q.t*Math.PI)*.9;if(q.t>=1){sfx(W,'clink');noise(W,q.x1,q.z1,6.5,true)}}
  if(W.thrown.length)W.thrown=W.thrown.filter(q=>q.t<1);
  for(const r of W.rings)r.t+=dt*1.8;if(W.rings.length)W.rings=W.rings.filter(r=>r.t<1);
  for(const c of W.clouds)c.t-=dt;if(W.clouds.length)W.clouds=W.clouds.filter(c=>c.t>0);
  if(dist(W.ex,p)<.85&&Math.abs(W.ex.y-p.y)<.7){if(W.loot.find(l=>l.prize).got){W.status='won';sfx(W,'win');ev(W,'won')}else say(W,'Not without the prize: '+W.L.prize+'.',5)}}
const NONE={mx:0,mz:0,sneak:false,hold:false};
function step(W,dt,inp){dt=clamp(dt||0,0,.1);const n=Math.max(1,Math.ceil(dt/.034));for(let i=0;i<n&&W.status=='play';i++)tick(W,dt/n,inp||NONE)}
function result(W){const taken=W.loot.filter(l=>l.got).length,total=W.loot.length,unseen=!W.seen,fast=W.t<W.L.par;
  return{stars:1+(taken==total?1:0)+(unseen?1:0),cash:W.cash,taken,total,unseen,fast,sum:W.cash+(unseen?150:0)+(fast?100:0)}}
MH.core={create,step,act,toss,smoke,near,floorY,solid,opaque,edgeBlocked,ray,los,result,finishJob,cancelJob,jobNoise,
  // extras for tests
  route,sees,walkable,adiff,clear,push, // clear(W,a,b,false) ignores floor levels, push(W,p) slides p out of walls
  K:{WALK,SNEAK,RAD,FOOT,BEAM,BEAMON,GRAB}};
})();
