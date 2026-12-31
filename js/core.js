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
 tip:'Pose on an empty plinth before a warden sees you, and you pass for a statue.',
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
if(MH.MAPS)L.push(...MH.MAPS); // the big maps from maps.js: 6 and 7
for(const q of L){ // turn the drawing instructions into the two grids
  const m=Array.from({length:q.h},()=>Array(q.w).fill('#')),y=Array.from({length:q.h},()=>Array(q.w).fill(0));
  const fill=(r,g,c)=>{for(let z=r[1];z<=r[3];z++)for(let x=r[0];x<=r[2];x++)if(g[z]&&x<q.w)g[z][x]=c};
  q.room.forEach(r=>fill(r,m,'.'));(q.rug||[]).forEach(r=>fill(r,m,','));(q.wall||[]).forEach(r=>fill(r,m,'#'));(q.glass||[]).forEach(r=>fill(r,m,'G'));(q.st||[]).forEach(r=>fill(r,m,r[4]));
  (q.lvl||[]).forEach(r=>fill(r,y,r[4]));
  q.put.split(',').forEach(s=>{const [c,x,z]=s.trim().split(' ');m[+z][+x]=c});
  q.m=m.map(r=>r.join(''));q.lv=y;q.y=y.map(r=>r.map(v=>v<0?'_':v).join('')); // q.y is only for reading by eye
}
MH.LEVELS=L;

// ---------- names and numbers ----------
const PN=['Three Moons, One Ladder','Orchard at Low Tide','Aunt in Vermilion','The Patient Volcano','Study of a Closed Door','Picnic Before Rain','Lighthouse, Asleep','Two Kettles Arguing','The Long Tuesday','Fog with Bicycle'];
const VN=['Salt-glaze urn','Fishbone vase','Blue thimble jar','Moth-wing pitcher'],SN=['The Polite Giant','Seated Wind','Knot, Reconsidered','A Very Small King','Dancer Without a Floor'];
const WALK=3.4,SNEAK=1.7,RAD=.28,PATROL=1.3,LOOK=2,CHASE=2.8,BPAT=1.1,BLOOK=2.6;
const VR=6,VA=.5,CR=5.5,CA=.36,GRAB=.62,PEER=2.2,JV=5.6,JG=18.5,HOP=.35,BEAM=4.2,BEAMON=2,FOOT=2.2,SMOKE=1.9;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),clamp=(v,a,b)=>v<a?a:v>b?b:v;
const adiff=(a,b)=>{let d=(b-a)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d};
const at=(W,x,z)=>{const r=W.R[z];return r&&r[x]||'#'};
const isWall=c=>c=='#'||c=='f';
const lv=(W,k)=>W.up[k]||0;
const rnd=W=>{W._r=(W._r*16807)%2147483647;return W._r/2147483647};
const ev=(W,type,o)=>W.events.push(Object.assign({type},o)),sfx=(W,name)=>W.events.push({type:'sfx',name});
function say(W,text,gap){if(gap){if(W.t<(W._sayT||0))return;W._sayT=W.t+gap}W.events.push({type:'say',text})}

// ---------- the building ----------
function solid(W,x,z){const c=at(W,x,z);return c=='#'||c=='f'||c=='v'||c=='s'||c=='S'||c=='C'||c=='w'||c=='o'||c=='G'||c=='V'||c=='T'||(c=='D'&&!W._open)}
function opaque(W,x,z){const c=at(W,x,z);return c=='#'||c=='f'||c=='C'||c=='V'||c=='T'||(c=='D'&&!W._open)}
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
    else if(isWall(c)||c=='V'||c=='T'||(c=='D'&&!W._open))return d;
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
  const in_=W.p&&W.p.stall,w=W.w,from=W._from,q=W._q,s=Math.floor(a.x)+Math.floor(a.z)*w,e=Math.floor(b.x)+Math.floor(b.z)*w;from.fill(-2);
  let n=0,m=0,best=s,bd=1e9;q[m++]=s;from[s]=-1;
  while(n<m){const c=q[n++],x=c%w,z=(c/w)|0,d=Math.hypot(x+.5-b.x,z+.5-b.z);if(c==e){best=c;break}if(d<bd-.01){bd=d;best=c}
    for(let i=0;i<4;i++){const dx=NB[i][0],dz=NB[i][1],k=c+dx+dz*w;if(from[k]==-2&&walkable(W,x,z,dx,dz,shut)&&!(in_&&inStall(in_,{x:x+dx+.5,z:z+dz+.5}))){from[k]=c;q[m++]=k}}}
  const p=[];if(b.cub&&best!=e)b={x:b.x,z:b.z};for(let c=best;c!=s&&c>=0;c=from[c])p.unshift({x:c%w+.5,z:((c/w)|0)+.5});
  // cut corners where the straight line is open
  const o=[];let cur={x:a.x,z:a.z};for(let i=0;i<p.length;){let j=i;while(j+1<p.length&&j-i<12&&openLine(W,cur,p[j+1],shut))j++;o.push(p[j]);cur=p[j];i=j+1}
  if(b.cub){const l=o.length>1?o[o.length-2]:a;if(o.length&&openLine(W,l,b,shut))o.pop();if(dist(o[o.length-1]||a,b)>.05)o.push({x:b.x,z:b.z})} // right in front of a cubicle door, not just on that tile
  return o}
function openLine(W,a,b,shut){const d=dist(a,b);if(d<.01)return true;const ux=(b.x-a.x)/d,uz=(b.z-a.z)/d,n=Math.ceil(d/.12);
  for(const s of [-.34,0,.34]){let px=-1,pz=-1;for(let i=0;i<=n;i++){const x=a.x+(b.x-a.x)*i/n-uz*s,z=a.z+(b.z-a.z)*i/n+ux*s,tx=Math.floor(x),tz=Math.floor(z);
    if(tx==px&&tz==pz)continue;if(solid(W,tx,tz)||(shut&&at(W,tx,tz)=='D'))return false;
    if(px>=0){const dx=tx-px,dz=tz-pz;if(dx&&dz){if(!walkable(W,px,pz,dx,0,shut)||!walkable(W,px+dx,pz,0,dz,shut)||!walkable(W,px,pz,0,dz,shut)||!walkable(W,px,pz+dz,dx,0,shut))return false}else if(!walkable(W,px,pz,dx,dz,shut))return false}
    px=tx;pz=tz}}
  return true}

// ---------- making a level ----------
// time: 'day' (wardens see further, footsteps are drowned out a little) or 'night'
function create(i,up,time){
  const q=L[i],R=q.m.map(r=>[...r]),H=q.lv.map(r=>[...r]),w=q.w,h=q.h;
  const day=time=='day',W={i,L:q,time:day?'day':'night',w,h,t:0,status:'play',R,H,S:R.map(r=>r.map(()=>null)),p:null,gs:[],cams:[],las:[],loot:[],plinths:[],sw:null,power:true,key:false,keyAt:null,doors:[],
    start:null,ex:null,clouds:[],rings:[],thrown:[],crack:null,job:null,throwN:3,smokeN:1,cd:{toss:0,smoke:0,jump:0},cdMax:{toss:6,smoke:14,jump:0},seen:0,cash:0,events:[],
    up:Object.assign({claw:0,talon:0,bag:0,pocket:0},up),_open:false,_hide:null,_callT:0,chutes:[],chuting:null,clang:null,van:null,truck:null,eat:[],stalls:[],cctv:[],cap:99,vanN:0,photo:null,photoQ:0,sketch:null,sketches:{},drawT:0,jail:null,desk:null,arrest:null,jailed:0,escaped:false,calmT:0,elec:null,low:null,high:null,alerts:[],steals:[],busts:[],phoner:-1,_pr:4321+i,_r:1234+i*77,_from:new Int32Array(w*h),_q:new Int32Array(w*h),_eb:new Uint8Array(w*h*4),_seg:[]};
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
      const ms=!!q.master&&q.master.some(m=>m[0]==x&&m[1]==z),own=q.pics&&q.pics[x+' '+z];
      const seed=own!==undefined?own:c!='f'?i*10+id:pr?0:1+(i*10+id)%17; // seed 0 is the level 1 prize
      if(c=='f'&&!pr&&MH.art&&MH.art.title)n=MH.art.title(seed);
      W.loot.push(Object.assign(o,{id,k:c,seed,n,master:ms,van:false,v:pr?(c=='S'?400+i*60:q.main?600:300):ms?240:c=='f'?120:c=='v'?80:100,prize:pr,got:false,state:'real',fake:null,known:[]}))}
    if(c=='P'){W.start={x:o.x,z:o.z,y:o.y,a:q.a||0};r[x]='.'}
    if(c=='o')W.plinths.push(o);if(c=='w')W.sw=o;if(c=='X')W.ex=o;if(c=='k')W.keyAt=o;
    if(c=='D')W.doors.push({x:o.x,z:o.z,y:o.y,open:false,axis:isWall(at(W,x,z-1))||isWall(at(W,x,z+1))?'z':'x'});
  }));
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){W._seg.push([]);NB.forEach(([dx,dz],k)=>{if(edgeBlocked(W,x,z,dx,dz)){W._eb[(z*w+x)*4+k]=1;const X=x+(dx>0?1:0),Z=z+(dz>0?1:0);W._seg[z*w+x].push(dx?[X,z,X,z+1]:[x,Z,x+1,Z])}})}
  const s=W.start;W.p={x:s.x,z:s.z,y:s.y,a:s.a,speed:0,sneak:false,pose:false,carry:0,held:null,key:false,snatch:false,dance:0,emote:'',emoT:0,over:false,taking:0,vx:0,vz:0,lift:0,foot:0,poseT:0,on:null,cover:false,air:0,vy:0,bag:[],stall:null};
  const mk=(kind,r)=>{const [x,z]=r.r[0],n=r.r[1]||r.r[0];W.gs.push({id:W.gs.length,kind,x:x+.5,z:z+.5,y:floorY(W,x+.5,z+.5),a:Math.atan2(n[1]-z,n[0]-x),speed:0,st:'patrol',sus:0,ease:r.ease?1:0,range:kind=='owl'?(r.ease?4.6:VR)*(day?1.2:1):0,half:kind=='owl'?VA:0,
    r:r.r,v:r.v||(kind=='owl'?PATROL:BPAT),ri:0,path:[],wait:.6,look:0,lost:0,base:0,rep:0,run:0,grab:0,alert:0,goal:null,
    search:false,hunt:0,spots:null,seen:99,mem:null,wary:0,daze:0,peer:0,peeked:false,help:null,cut:null,call:0,phone:false,cam:-1,camT:9,shots:0,caught:0,knock:0,guess:false,face:null,sway:1.1,t0:0,key:kind=='owl'?1:0,fix:null,act:null,work:0,insp:null});const g=W.gs[W.gs.length-1];g.r0=g.range};
  (q.g||[]).forEach(r=>mk('owl',r));(q.b||[]).forEach(r=>mk('beetle',r));
  W.cams=(q.c||[]).map(([x,z,a])=>({x:x+.5-Math.cos(a)*.35,z:z+.5-Math.sin(a)*.35,y:H[z][x]*STEP,a,a0:a,sus:0,cool:0,range:CR,half:CA}));
  W.las=(q.l||[]).map(([x1,z1,x2,z2,ph])=>({x1,z1,x2,z2,y:floorY(W,(x1+x2)/2,(z1+z2)/2),on:true,steady:ph<0,ph,cool:0}));
  const mid=([x,z,a])=>({x:x+.5,z:z+.5,y:floorY(W,x+.5,z+.5),a:a||0});
  if(q.van){W.van=mid(q.van);W.cap=3+lv(W,'bag')}if(q.truck)W.truck=mid(q.truck);W.eat=(q.eat||[]).map(mid);
  W.chutes=(q.chute||[]).map(c=>({x:c.x+.5,z:c.z+.5,dx:c.dx,dz:c.dz,n:c.n,y:floorY(W,c.x+.5,c.z+.5)}));
  W.stalls=(q.wc||[]).map(c=>({x:c.x+.5,z:c.z+.5,y:floorY(W,c.x+.5,c.z+.5),dx:c.dx,dz:c.dz,w:c.w||1,d:c.d||1,shut:false}));
  if(q.jail){const c=q.jail;W.jail={x:c.x+.5,z:c.z+.5,y:floorY(W,c.x+.5,c.z+.5),w:c.w,d:c.d,dx:c.dx,dz:c.dz,open:false}}if(q.desk)W.desk=mid([q.desk.x,q.desk.z,q.desk.a]);
  if(q.power){const c=q.power;W.elec={...mid([c.x,c.z,c.a]),on:true,t:0,cool:0}}
  if(q.low){ // what a jump can clear: the tiles in q.low [x,z,height], and every step between two floors but those in q.high [x0,z0,x1,z1]
    W.low=new Uint8Array(w*h);W.high=new Uint8Array(w*h);for(const [x,z] of q.low)W.low[z*w+x]=1;for(const [a,b,c,d] of q.high||[])for(let z=b;z<=d;z++)for(let x=a;x<=c;x++)W.high[z*w+x]=1}
  W.cctv=(q.cctv||[]).map(c=>({x:c.x+.5,z:c.z+.5,y:floorY(W,c.x+.5,c.z+.5),a:c.a,n:c.n,live:false}));
  if(W.cctv.length){const o=W.gs.filter(g=>g.kind=='owl'&&!g.ease)[0];if(o)W.phoner=o.id}
  W._hide=hides(W);beams(W);return W}

// ---------- senses ----------
const dark=W=>!!W.elec&&!W.elec.on;
function beams(W){for(const l of W.las)l.on=!dark(W)&&(l.steady?W.power:(W.t+l.ph)%BEAM<BEAMON)}
const smoked=(W,o)=>W.clouds.some(c=>dist(c,o)<SMOKE);
function sees(W,o,p,flat){const d=dist(o,p);if(d>o.range)return false;
  if(Math.abs(adiff(o.a,Math.atan2(p.z-o.z,p.x-o.x)))>o.half&&d>.6)return false;
  return clear(W,o,p,flat)&&!smoked(W,p)&&!smoked(W,o)}
// How far the thief's own feet carry: rugs, soft claws and the bustle of the day all help.
const hush=(W,rug)=>(at(W,Math.floor(W.p.x),Math.floor(W.p.z))==','?rug:1)*(1-.18*lv(W,'claw'))*(W.time=='day'?.75:1);
function noise(W,x,z,r,loud){const y=floorY(W,x,z);W.rings.push({x,z,y,r,t:0,loud:!!loud});if(W.calmT>0)return;
  for(const o of W.gs){let d=Math.hypot(o.x-x,o.z-z);if(!clear(W,o,{x,z},false))d*=1.8;if(Math.abs(o.y-y)>.7)d+=1;
    if(d>=r*(o.kind=='beetle'?1.7:1))continue;
    if(o.st!='chase')investigate(W,o,{x,z},2.6);
    else if(o.lost>.25){o.goal={x,z};o.rep=0;o.lost=Math.min(o.lost,1)}}} // a chaser who has lost sight follows his ears
// A mistake in a game gives you away a little: a circle with you somewhere in it, and the nearest free warden looks at some spot in there.
function alertAt(W){
  const p=W.p,o=W.alerts[W.alerts.length-1];if(W.calmT>0)return;if(o&&W.t-o.last<4){o.last=W.t;o.t=0;if(W.t-o.told>4){o.told=W.t;ev(W,'alert',{x:o.x,z:o.z,r:o.r,mine:1})}return}
  const r=5+rnd(W)*2,a=rnd(W)*TAU,d=rnd(W)*.6*r,c={x:p.x+Math.cos(a)*d,z:p.z+Math.sin(a)*d,r,t:0,last:W.t,told:W.t};W.alerts.push(c);ev(W,'alert',{x:c.x,z:c.z,r,mine:1});sfx(W,'alert');
  const g=W.gs.filter(g=>g.kind=='owl'&&g.st=='patrol'&&!g.fix&&g.daze<=0&&dist(g,c)<18).sort((a,b)=>dist(a,c)-dist(b,c))[0];if(!g)return;
  for(let k=0;k<14;k++){const a=rnd(W)*TAU,d=Math.sqrt(rnd(W))*r,q={x:c.x+Math.cos(a)*d,z:c.z+Math.sin(a)*d};if(!solid(W,Math.floor(q.x),Math.floor(q.z))&&Math.abs(floorY(W,q.x,q.z)-floorY(W,p.x,p.z))<.7&&!(W.jail&&inStall(W.jail,q))){investigate(W,g,q,2.6);return}}}
function investigate(W,o,pt,look){o.insp=null;if(o.st=='patrol'){sfx(W,'hoo');o.alert=0;o.spots=null;o.peeked=false}
  o.st='look';o.help=null;o.phone=false;o.path=route(W,o,stand(W,pt,o));o.look=look;o.base=null;o.face=null;o.sway=1.1}
function alarm(W,why){const p=W.p;sfx(W,'spot');W.seen++;say(W,why);ev(W,'spotted',{x:p.x,z:p.z});
  W.gs.filter(o=>o.kind=='owl'&&o.st!='chase').sort((a,b)=>dist(a,p)-dist(b,p)).slice(0,2).forEach(o=>{o.wary=Math.max(o.wary,8);investigate(W,o,p,3)})}

// ---------- wardens and beetles ----------
// A warden patrols, goes to look at what he half saw or heard, chases, and after losing you hunts (o.search) around the
// last place he saw you. o.mem is that place and your direction, o.seen the seconds since, o.spots what he will check,
// o.wary the seconds he stays sharper afterwards, o.help the id of the chaser he is helping, o.daze smoke in his eyes.
const turn=(o,a,m)=>{const d=adiff(o.a,a);o.a+=clamp(d,-m,m)};
const facing=(o,q)=>Math.atan2(q.z-o.z,q.x-o.x),same=(a,b)=>Math.floor(a.x)==Math.floor(b.x)&&Math.floor(a.z)==Math.floor(b.z);
function walk(W,o,sp,dt){let s=sp*dt,n=o.path[0];if(!n)return true;
  for(const g of W.gs)if(g.id<o.id&&dist(g,o)<.7){s*=.4;break} // let the other one go first
  const a=Math.atan2(n.z-o.z,n.x-o.x),off=Math.abs(adiff(o.a,a));if(dist(o,n)>.05)turn(o,a,dt*(o.st=='chase'?9:o.search||o.help!==null?7:5));
  if(off>1.1&&o.st!='chase')s*=.15; // swing round before setting off
  while(n&&s>0){const d=dist(o,n);if(d<=s){o.x=n.x;o.z=n.z;s-=d;o.path.shift();n=o.path[0]}else{o.x+=(n.x-o.x)/d*s;o.z+=(n.z-o.z)/d*s;s=0}}
  return !o.path.length}
const wp=(o,i)=>({x:o.r[i][0]+.5,z:o.r[i][1]+.5});
function beside(W,q,from){ // the free tile next to a plinth or column (q is its centre) that is nearest to `from`
  const x=Math.floor(q.x),z=Math.floor(q.z);let b=null,bd=1e9;
  for(const [dx,dz] of NB){if(solid(W,x+dx,z+dz)||edgeBlocked(W,x,z,dx,dz))continue;const c={x:x+dx+.5,z:z+dz+.5},d=dist(c,from);if(d<bd){bd=d;b=c}}
  return b}
// A cubicle is a rectangle round s.x,s.z: s.w wide across the door, s.d deep; (s.dx,s.dz) points out of the door.
const inStall=(s,q)=>Math.abs((q.x-s.x)*s.dx+(q.z-s.z)*s.dz)<=s.d/2&&Math.abs((q.x-s.x)*s.dz-(q.z-s.z)*s.dx)<=s.w/2;
const stallAt=(W,q)=>W.stalls.find(s=>inStall(s,q)),frontOf=s=>({x:s.x+s.dx*(s.d/2+.5),z:s.z+s.dz*(s.d/2+.5),cub:s});
const onLow=(W,q)=>!!W.low&&!!W.low[Math.floor(q.z)*W.w+Math.floor(q.x)];
function stand(W,q,from){ // where a warden stands to get at someone on a plinth, on a low fence or behind a stall door
  if(at(W,Math.floor(q.x),Math.floor(q.z))=='o'||onLow(W,q))return beside(W,{x:Math.floor(q.x)+.5,z:Math.floor(q.z)+.5},from)||q;
  const s=stallAt(W,q);return s&&s.shut?frontOf(s):q}
function ahead(W,p,ux,uz,len){ // how far someone at p gets going that way
  let x=p.x,z=p.z;for(let l=0;l<len;l+=.2){const nx=x+ux*.2,nz=z+uz*.2,ox=Math.floor(x),oz=Math.floor(z),dx=Math.floor(nx)-ox,dz=Math.floor(nz)-oz;
    if((dx||dz)&&(solid(W,ox+dx,oz+dz)||(dx&&!walkable(W,ox,oz,dx,0))||(dz&&!walkable(W,ox,oz,0,dz))))break;x=nx;z=nz}
  return{x,z}}
function hides(W){ // places worth a look: plinths, columns and doorways
  const r=[],open=(x,z)=>!solid(W,x,z)||at(W,x,z)=='D',wall=(x,z)=>isWall(at(W,x,z));
  for(let z=1;z<W.h-1;z++)for(let x=1;x<W.w-1;x++){const c=at(W,x,z);const m={x:x+.5,z:z+.5};if(stallAt(W,m)||(W.jail&&inStall(W.jail,m)))continue;
    if(c=='o'||c=='C')r.push({k:c,x:x+.5,z:z+.5});else if(open(x,z))for(const [ax,az] of [[1,0],[0,1]]){ // ax,az: the way through
      if(open(x+ax,z+az)&&open(x-ax,z-az)&&wall(x-az,z-ax)&&!wall(x-az+ax,z-ax+az)&&!wall(x-az-ax,z-ax-az)&&(wall(x+az,z+ax)||(open(x+az,z+ax)&&wall(x+2*az,z+2*ax)))){r.push({k:'d',x:x+.5,z:z+.5});break}}}
  for(const s of W.stalls)r.push({k:'w',x:s.x,z:s.z,s});
  return r}
function pick(W,o,m,n,far){ // choose n of them near m, sooner the ones you were heading for
  const v=Math.hypot(m.vx||0,m.vz||0),ux=v>.5?m.vx/v:0,uz=v>.5?m.vz/v:0,c=[];
  for(const h of W._hide){if(h.s&&h.s.shut&&!o.search)continue;const d=dist(h,m);if(d>(h.k=='o'?Math.min(far,4.5):far)||W.gs.some(g=>g!=o&&g.spots&&g.spots.includes(h)))continue;
    c.push([d-2*((h.x-m.x)*ux+(h.z-m.z)*uz)/(d||1)+rnd(W)*1.5+(h.k=='C'?.8:0),h])}
  const r=c.sort((a,b)=>a[0]-b[0]).slice(0,n).map(q=>q[1]);let at=o; // then the shortest round
  for(let i=0;i<r.length;i++){let k=i;for(let j=i+1;j<r.length;j++)if(dist(r[j],at)<dist(r[k],at))k=j;const t=r[i];r[i]=r[k];r[k]=t;at=r[i]}
  return r}
function hunt(W,o,m){ // lost you: look round on the spot, then check the hiding places
  o.st='look';o.search=true;o.phone=false;o.help=null;o.goal=null;o.path=[];o.base=null;o.face=null;o.sway=1.3;o.look=.9;o.alert=0;o.peer=0;o.spots=null;
  o.sus=o.ease?.35:.45;o.hunt=o.ease?5:8+rnd(W)*3;o.spots=pick(W,o,m,o.ease?2:5,o.ease?5:7.5)}
function nextSpot(W,o){ // false when there is nothing left to check
  while(o.spots&&o.spots.length&&!(o.search&&o.hunt<=0)){const h=o.spots.shift(),far=h.k=='C'?{x:2*h.x-o.x,z:2*h.z-o.z}:o,q=h.k=='d'?h:h.k=='w'?frontOf(h.s):beside(W,h,far);if(!q)continue;
    const path=route(W,o,q),end=path.length?path[path.length-1]:o;if(!same(end,q))continue;
    o.path=path;o.base=null;o.face=h.k=='d'?null:h;o.sway=h.k=='o'||h.k=='w'?.3:1.1;o.knock=0;o.look=h.k=='w'&&h.s.shut?4:h.k=='o'&&o.search&&!o.ease?1.4+rnd(W)*1.7:1.1;return true}
  return false}
function calm(W,o){
  if(o.search&&!W.gs.some(g=>g!=o&&(g.search||g.st=='chase')))say(W,'They gave up the hunt, but they are still wary.');
  o.wary=Math.max(o.wary,o.search?14:o.sus>.3?8:0)*(o.ease?.5:1);o.st='patrol';o.search=false;o.help=null;o.spots=null;o.goal=null;o.face=null;o.sus=Math.min(o.sus,.35);o.path=o.fix?[]:route(W,o,wp(o,o.ri),true)}
function callHelp(W,o){ // bring the nearest free warden to the way out you are running for, not to the back of the queue
  const p=W.p,q=o.goal||p;let h=W.gs.find(g=>g.help===o.id&&g.st=='look');
  if(!h){if(W.t<W._callT)return;const owls=W.gs.filter(g=>g.kind=='owl');if(owls.filter(g=>g.st=='chase'||g.help!==null).length>=(owls.length>4?3:2))return;
    h=owls.filter(g=>g!=o&&g.st!='chase'&&!g.search&&g.daze<=0&&dist(g,o)<16).sort((a,b)=>dist(a,q)-dist(b,q))[0];if(!h)return;
    if(h.st=='patrol'){h.alert=0;sfx(W,'hoo')}h.st='look';h.phone=false;h.sus=Math.max(h.sus,.15);h.spots=null;h.peeked=true;h.cut=null;h.help=o.id;W._callT=W.t+7;say(W,'He called for help. Another warden is coming to cut you off.',6)}
  const v=Math.hypot(p.vx,p.vz),l=dist(q,o)||1,ux=v>1&&o.lost<.3?p.vx/v:(q.x-o.x)/l,uz=v>1&&o.lost<.3?p.vz/v:(q.z-o.z)/l;let b=null,bs=7;
  for(const d of W._hide){if(d.k!='d')continue;const r=dist(d,q);if(r<1.5||r>10)continue;const s=r-3*((d.x-q.x)*ux+(d.z-q.z)*uz)/r+.3*dist(d,h);if(s<bs){bs=s;b=d}}
  if(!b)b=ahead(W,q,ux,uz,4);
  if(!h.cut||dist(h.cut,b)>1.6){h.cut=b;h.path=route(W,h,b);h.look=2.4;h.base=null;h.face=q;h.sway=.9}}
// One warden has every ceiling camera on his phone. Now and then he stops and flicks through a few. The red light
// (live) is on for a second before he really looks. Someone seen running, jumping or stealing gets a visitor.
const SHOWS=8,camSees=(W,c,p)=>dist(c,p)<SHOWS&&Math.abs(adiff(c.a,facing(c,p)))<.9&&clear(W,p,c,false);
// The power: cut it and lamps, cameras and beams are off, wardens see less far, and one of them walks to the switch box to mend it.
function setPower(W,on){const e=W.elec;e.on=on;e.t=on?0:60;e.cool=on?60:0;e.sent=false;for(const o of W.gs){o.range=o.r0*(on?1:.7);if(on&&o.fix){o.fix=o.act=null;if(o.st=='patrol')o.path=route(W,o,wp(o,o.ri),true)}}
  if(!on)for(const o of W.gs)if(o.phone){o.phone=false;o.cam=-1;o.camT=15}beams(W);sfx(W,'power');ev(W,'power',{on});say(W,on?'The lights are back on.':'Lights out! A warden will go and fix it.')}
function mend(W,o,dt){ // false when he cannot get there
  const e=W.elec;if(!e||e.on){o.fix=o.act=null;return false}
  if(dist(o,e)>.3){if(o.fix=='work'){o.fix='go';o.act=null;o.path=[]}if(!o.path.length){o.path=route(W,o,e);const l=o.path[o.path.length-1];if(!l||!same(l,e)){o.fix=null;return false}}walk(W,o,LOOK,dt);return true}
  if(o.fix!='work'){o.fix='work';o.act='fuse';o.work=0;o.path=[]}turn(o,e.a,dt*6);if((o.work+=dt)>4&&e.t<35)setPower(W,true);return true}
function inspect(W,o){ // he stands before a copy, a clone or an empty place: tape round it, and the neighbours are shut for a while
  const l=W.loot[o.insp];o.insp=null;if(!l||l.tape||l.state=='real')return;const back=!!l.back;if(back)putBack(W,l);l.found=l.tape=true;
  for(const n of W.loot)if(n!=l&&!n.got&&!n.prize&&dist(n,l)<2.5)n.shut=45;
  ev(W,'found',{id:l.id,back});ev(W,'taped',{id:l.id});sfx(W,'tape');say(W,back?'A warden found your copy. The real one is back, behind tape.':'A warden found it. There is tape all round it now.')}
function phone(W,o,dt,vis){
  const p=W.p,off=()=>{o.phone=false;o.cam=-1;o.camT=15+pr()*9};const pr=()=>{W._pr=W._pr*16807%2147483647;return W._pr/2147483647};
  if(!o.phone){if((o.camT-=dt)>0||vis||o.wary>0)return false;o.phone=true;o.shots=3;o.camT=0;o.cam=-1}
  if(vis){off();return false}
  if((o.camT-=dt)<=0){if(!o.shots--){off();return false}let n=Math.floor(pr()*W.cctv.length);if(n==o.cam)n=(n+1)%W.cctv.length;o.cam=n;o.camT=3;o.caught=0;ev(W,'cam',{i:n,guard:o.id})}
  const c=W.cctv[o.cam],busy=W.crack||(W.job&&W.job.step!='photo'&&W.job.step!='sketch')||p.taking>0||p.air>0||p.speed>2.1;
  if(o.camT<2&&busy&&!W.arrest&&!(W.calmT>0)&&!p.stall&&!p.pose&&!smoked(W,p)&&camSees(W,c,p)){o.caught+=dt;if(o.caught>.5){
    const h=W.gs.filter(g=>g!=o&&g.kind=='owl'&&g.st=='patrol').sort((a,b)=>dist(a,p)-dist(b,p))[0]||o;off();sfx(W,'radio');ev(W,'radio',{x:p.x,z:p.z,cam:W.cctv.indexOf(c),guard:h.id});
    say(W,'Caught on camera: '+c.n+'. A warden is on his way there.');investigate(W,h,p,3);h.wary=Math.max(h.wary,8);h.goal={x:p.x,z:p.z};return h!=o}}
  return true}
function guard(W,o,dt){
  const p=W.p,x0=o.x,z0=o.z,owl=o.kind=='owl';o.speed=0;o.seen+=dt;o.wary=Math.max(0,o.wary-dt);
  if(o.daze>0){o.daze-=dt;o.grab=0;if(o.slip&&o.daze<=0){o.slip=false;o.goal={x:p.x,z:p.z};o.mem={x:p.x,z:p.z,vx:p.vx,vz:p.vz};o.lost=o.rep=0}o.a+=Math.sin(W.t*5)*dt*.8;return}
  const fog=o.st!='patrol'&&smoked(W,o)?.35:1; // groping about in the smoke
  const ch=o.st=='chase',d=dist(o,p),level=Math.abs(o.y-floorY(W,p.x,p.z))<.7,shut=p.stall,fooled=(p.pose||!!shut)&&p.cover,off=!!W.arrest||W.calmT>0; // off: nobody is after a thief in jail, or for a moment after he got out
  const vis=owl&&!off&&!fooled&&sees(W,o,p,ch?false:true);let arm=GRAB;
  const mind=()=>{o.mem={x:p.x,z:p.z,vx:p.vx,vz:p.vz}};
  if(vis){o.seen=0;mind();
    o.sus=Math.min(1,o.sus+dt/(.5+1.3*Math.min(1,d/o.range))*(p.sneak&&!p.pose?.7:1)*(o.phone?.4:1)*(o.ease?.6:1)*(o.wary&&!o.search?1.25:1));
    if(!ch&&o.sus>(o.wary?.3:.4)&&(o.st=='patrol'||!o.goal||dist(o.goal,p)>1)){investigate(W,o,p,2.6);o.goal={x:p.x,z:p.z}}
  }else if(owl&&!off&&!ch&&!p.pose&&p.speed>1.9&&!p.air&&level&&d<1.9*hush(W,.7)&&clear(W,o,p)&&!smoked(W,o)&&!smoked(W,p)){
    o.sus=Math.max(o.sus,Math.min(.8,o.sus+dt*(o.ease?.6:1.2)));if(o.st=='patrol')investigate(W,o,p,2.6);turn(o,facing(o,p),dt*6) // somebody is running right behind him
  }else if(!ch&&!o.search)o.sus=Math.max(0,o.sus-dt*(o.st=='look'?.04:o.seen<1.5?0:.14)*(o.ease?1.8:1));
  if(o.st!='patrol'&&o.fix=='work'){o.fix='go';o.act=null}
  if(o.st=='look')o.alert+=dt;if(o.insp!==null&&o.st=='look'&&!o.path.length)inspect(W,o);
  if(o.search){o.hunt-=dt; // a hunter beside a statue looks twice
    if(fooled&&p.pose&&!o.ease&&d<2&&level&&Math.abs(adiff(o.a,facing(o,p)))<1&&clear(W,o,p)&&!smoked(W,o)&&!smoked(W,p)){
      if(o.peer<.9&&o.peer+dt>=.9)say(W,'He is staring right at you. Hold still, or get ready to run.');
      o.peer+=dt*(o.face&&dist(o.face,p)<.8?1:.5);o.sus=Math.max(o.sus,.4+.6*Math.min(1,o.peer/PEER));
      if(o.peer>=PEER){p.cover=false;o.sus=1;o.grab=-.35;say(W,'He saw you blink. Jump down and run!')}
    }else o.peer=Math.max(0,o.peer-dt*.5)}
  if(!ch&&vis&&o.sus>=1&&o.alert>.55){o.st='chase';o.search=o.phone=false;o.spots=null;o.help=null;o.lost=0;o.rep=0;o.guess=false;o.call=W.gs.filter(g=>g.kind=='owl').length<4?4:1.2;W.seen++;sfx(W,'spot');ev(W,'spotted',{x:o.x,z:o.z});
    say(W,shut?'He knows you are in there. Get out and run!':p.pose?'He knows you are no statue. Jump down and run!':'Spotted! Run, get out of sight, and keep going.')}
  if(o.st!='chase')o.run=Math.max(0,o.run-dt*.4);
  if(o.st=='chase'){
    if(vis){o.lost=0;o.guess=false;o.goal={x:p.x,z:p.z}}
    else{o.lost+=dt;if(o.lost<.25&&!fooled){mind();o.goal={x:p.x,z:p.z}} // he saw which way you turned
      else if(!o.guess){o.guess=true;const m=o.mem||p,v=Math.hypot(m.vx||0,m.vz||0);o.goal=v>.5?ahead(W,m,m.vx/v,m.vz/v,2.4):{x:m.x,z:m.z};o.rep=0}}
    if((o.call-=dt)<=0){o.call=1;callHelp(W,o)}
    o.rep-=dt;o.run+=dt;const pace=CHASE*fog*(o.ease?.82:1)*(1-clamp((o.run-1.5)*.1,0,.4)); // owls get out of breath
    if(vis&&!p.pose&&!shut&&d<2&&!onLow(W,p)&&openLine(W,o,p)){turn(o,facing(o,p),dt*9);const s=Math.min(pace*dt,Math.max(0,d-.3));o.x+=(p.x-o.x)/(d||1)*s;o.z+=(p.z-o.z)/(d||1)*s;o.path=[];o.rep=0}
    else if(o.goal){let g=o.goal;
      const by=stand(W,g,o);if(by!=g)g=by; // you are up on a plinth or behind a door: go and stand next to it
      else if(vis&&d>2.2&&W.gs.some(c=>c!=o&&c.st=='chase'&&dist(c,o)<3&&dist(c,p)<d)){const v=Math.hypot(p.vx,p.vz);if(v>1)g=ahead(W,p,p.vx/v,p.vz/v,2.6)} // the second one heads you off
      if(o.rep<=0){o.path=route(W,o,g);if(!o.path.length&&same(o,g)&&dist(o,g)>.05)o.path=[{x:g.x,z:g.z}];o.rep=.25}
      if(walk(W,o,pace,dt)){if(vis){turn(o,facing(o,p),dt*9);arm=.95}else if(o.lost>.4)o.lost=9}}
    if(o.lost>.6&&W.gs.some(c=>c!=o&&(c.st=='chase'||c.search)&&dist(c,o)<2.5&&dist(c,o.goal)<dist(o,o.goal)))o.lost=9; // no point in two of them looking in one place
    if(o.lost>4.5){say(W,'They lost sight of you and are searching. Get well away.',5);hunt(W,o,Object.assign({},o.mem||o,{x:o.x,z:o.z}))}
  }else if(o.st=='look'){
    if(o.help!==null){const c=W.gs.find(g=>g.id===o.help);if(!c||c.st!='chase')o.help=null}
    const door=shut&&fooled&&o.face&&o.search&&o.face.s===shut&&!o.path.length;
    if(door&&(o.knock+=dt)-dt<=0){ev(W,'knock',{x:shut.x,z:shut.z,guard:o.id});sfx(W,'knock');say(W,W.job?'Knock, knock! Stop drawing and sit very still.':'Knock, knock! Sit very still.')}
    if(door&&o.knock>2.4){if(W.job&&!o.ease){W.job=null;p.cover=false;p.stall=null;shut.shut=false;o.sus=1;o.grab=-.9;sfx(W,'door');say(W,'He heard the pencil and opened the door. Run!')}
      else{o.look=0;o.knock=-99;say(W,'He thinks it is taken. That was close.')}}
    if(vis&&o.sus>.4&&d<2.5){turn(o,facing(o,p),dt*5);o.look=2.6;o.base=null;o.face=p.pose?{x:p.x,z:p.z}:null} // stop and stare
    else if(walk(W,o,(owl?o.help!==null?2.2:o.search?2.2:LOOK:BLOOK)*fog,dt)){if(o.base===null){o.base=o.face?facing(o,o.face):o.a;o.t0=o.look}
      o.look-=dt;turn(o,o.base+Math.sin((o.t0-o.look)*2.4)*(o.sway||1.1),dt*4);
      if(o.look<=0&&!nextSpot(W,o)){
        if(owl&&!o.search&&!o.peeked&&o.sus>.45&&o.mem){o.peeked=true;o.spots=pick(W,o,o.mem,o.ease?1:2,5)} // he is sure he saw something
        if(!nextSpot(W,o)){if(o.search&&o.hunt>1.5){o.look=Math.min(2.5,o.hunt);o.base=null;o.face=null;o.sway=1.4;o.hunt=0}else calm(W,o)}}}
  }else if(o.fix&&mend(W,o,dt)){
  }else if(W.phoner==o.id&&!dark(W)&&phone(W,o,dt,vis)){
  }else if(walk(W,o,o.v*(o.wary?1.1:1),dt)&&o.r.length>1){
    o.wait-=dt;const n=wp(o,(o.ri+1)%o.r.length);if(o.wait<.5)turn(o,facing(o,n),dt*3);else if(o.wary)o.a+=Math.cos((o.wait-.5)*4.2)*dt*1.4;
    if(o.wait<=0){o.ri=(o.ri+1)%o.r.length;o.wait=o.wary?2:1;o.path=route(W,o,wp(o,o.ri),true)}}
  o.y=floorY(W,o.x,o.z);o.speed=dt>0?Math.hypot(o.x-x0,o.z-z0)/dt:0;
  // Being touched is not the end at once: there is a moment to wriggle free. A warden's arm reaches the top of a plinth.
  if(p.pose)arm=1.15;else if(shut)arm=shut.d/2+.65;
  if(!off&&d<arm&&level&&(owl?!fooled:!p.pose&&!shut&&p.air<.35)&&clear(W,o,p)){
    if(owl&&o.st!='chase'){o.sus=Math.min(1,o.sus+dt/.4);if(o.st=='patrol')investigate(W,o,p,2.6);turn(o,facing(o,p),dt*6)}
    else{o.grab+=dt*(fog<1?.5:1);if(o.grab>.28)nab(W,o)}
  }else if(!owl&&p.air>=.35&&d<arm&&level){ // hopping on the spot does not shake a beetle off, only getting away does
  }else o.grab=o.grab<0?Math.min(0,o.grab+dt):Math.max(0,o.grab-dt)}

// ---------- the jail ----------
// The first catch on a map with a cell is not the end. The warden carries you there (W.arrest.phase 'carry'), throws you in ('throw')
// and you have three tries at the break-out game ('cell'). p.held says the same for the figures: 'carried', 'thrown' or 'cell'.
// Out again, nobody notices you for W.calmT seconds. Three failures or a second catch: the job is lost.
const HAUL=2.7,TOSS=.7,CALM=7,RETRY=6;
// Wiggling on the shoulder, the same online (party.js) and alone: hit left and right in turn. o.wig goes from 0 to 1 and leaks away again.
// gain: what a hit adds. leak: what a second takes. rate: hits counted a second. slow: how fast the guard still is while it goes on, up to
// 'last' seconds after a hit. safe: seconds without a whistle afterwards. far: how much longer it takes in each museum, as the walks to the jail differ,
// alone: and on your own, where they are longer still. harder: the same after each escape. o.wigK is all of that together.
const WIG={gain:.0225,leak:.05,rate:9,slow:.8,last:.4,safe:2,harder:1.4,stun:1.5,far:{6:.8,7:1.35},alone:1.25},heavy=(level,n)=>(WIG.far[level]||1)*Math.pow(WIG.harder,n);
function squirm(o,t,d){
  d=d===1?1:d===-1?-1:0;const T=o.wigT;if(!d||d==o.wigD)return false;o.wigD=d;if(T.length>=WIG.rate&&t-T[0]<.999)return false; // too fast: the rhythm stays, the hit does not count
  T.push(t);if(T.length>WIG.rate)T.shift();o.wigAt=t;o.wig=Math.min(1,o.wig+WIG.gain/o.wigK);if(o.wig>.9999)o.wig=1;return true}
const unsquirm=(o,dt)=>{o.wig=Math.max(0,o.wig-WIG.leak*dt/o.wigK)};
// Hit left (-1) or right (1) while a warden carries you. At 1 you are free: he is dizzy for a moment, then he comes after you again.
function wiggle(W,d){
  const a=W.arrest;if(!a||a.phase!='carry'||W.status!='play'||!squirm(a,W.t,d))return false;if(a.wig<1)return true;
  const p=W.p,g=W.gs.find(g=>g.id==a.guard);W.arrest=null;W.jailed--;W.wigN=(W.wigN||0)+1;W.calmT=WIG.safe;p.held=null;p.foot=0;push(W,p);p.y=floorY(W,p.x,p.z);
  g.carry=g.toss=false;rest(W,g);Object.assign(g,{st:'chase',sus:1,daze:WIG.stun,slip:true,path:[],goal:{x:p.x,z:p.z},call:1.2});
  ev(W,'wriggle',{guard:g.id});say(W,'You wriggled free! Run, he will be after you in a second.');return true}
const jailFront=W=>{const j=W.jail;for(let k=j.d/2+.5;;k++){const x=j.x+j.dx*k,z=j.z+j.dz*k;if(k>j.d/2+3||!solid(W,Math.floor(x),Math.floor(z)))return{x,z}}}; // the free floor in front of the bars
const jailOpen=W=>W.jail&&!W.jailed&&!!MH.games&&!!MH.games.has&&MH.games.has('jailbreak');
function lost(W){W.status='caught';W.job=null;sfx(W,'lose');ev(W,'caught',{prison:W.jailed>0})} // from the second time on it is prison
function rest(W,o){o.st='patrol';o.search=o.phone=o.guess=o.peeked=false;o.cam=-1;o.camT=Math.max(o.camT,9);o.help=o.spots=o.goal=o.face=o.mem=null;o.sus=o.wary=o.grab=o.peer=o.daze=o.run=o.lost=o.hunt=0;o.seen=99;o.insp=o.act=null;if(o.fix)o.fix='go';o.path=o.fix?[]:route(W,o,wp(o,o.ri),true)}
function putBack(W,l){ // the real piece is in its place again
  l.got=l.found=l.back=l.left=l.tape=false;l.state='real';l.fake=null;l.bonus=l.dial=0;l.known=[]}
function nab(W,o){
  W.busts.push({t:W.t,x:W.p.x,z:W.p.z,guard:o.id});if(!jailOpen(W))return lost(W);endJob(W);const p=W.p,ids=W.p.bag,f=jailFront(W);
  W.jailed++;W.seen=Math.max(1,W.seen);W.job=W.crack=null;if(p.stall){p.stall.shut=false;p.stall=null}
  p.pose=p.cover=false;p.on=null;p.bag=[];p.carry=p.air=p.vy=p.lift=p.vx=p.vz=p.speed=p.taking=0;p.dance=0;p.emote='';W.chuting=null;p.snatch=p.over=false;
  // Nobody has noticed the copies yet: they stay, and the real piece returns when a warden inspects one. The prize goes straight back, or the job could not be finished.
  for(const id of ids){const l=W.loot[id];if(l.prize||l.state=='real')putBack(W,l);else l.back=true}
  for(const g of W.gs)rest(W,g);if(p.key){p.key=false;const g=W.gs.find(g=>g.kind=='owl'&&!g.key);if(g)g.key=1}
  const owl=o.kind=='owl',g=owl?o:W.gs.filter(g=>g.kind=='owl').sort((a,b)=>dist(a,p)-dist(b,p))[0];
  const a=W.arrest={phase:'carry',t:0,k:0,guard:g?g.id:-1,tries:3,wait:0,seed:1+W._r%99991,all:0,far:0,from:null,wig:0,wigD:0,wigAt:-9,wigT:[],wigK:heavy(W.i,W.wigN||0)*WIG.alone};p.held='carried';sfx(W,'spot');ev(W,'nabbed',{guard:o.id,ids});
  if(g){g.carry=true;g.path=route(W,g,f);let q=g;for(const n of g.path){a.far+=dist(q,n);q=n}if(!owl||dist(q,f)>.1)a.far=99} // a beetle holds on to you until a warden is there
  say(W,ids.length?'Got you! Off to jail, and your bag stays with them.':'Got you! Off to jail.');if(!g)cell(W)}
function cell(W){ // the door shuts behind you
  const a=W.arrest,p=W.p,j=W.jail,g=W.gs.find(g=>g.id==a.guard);a.phase='cell';a.t=0;a.k=1;a.wait=1;p.held='cell';p.x=j.x;p.z=j.z;p.y=floorY(W,p.x,p.z);p.a=Math.atan2(j.dz,j.dx);j.open=false;
  if(g){if(dist(g,jailFront(W))>.1){const f=jailFront(W);g.x=f.x;g.z=f.z;g.y=floorY(W,g.x,g.z)}g.carry=g.toss=false;g.a=Math.atan2(-j.dz,-j.dx);rest(W,g);if(g.kind=='owl'&&!g.key){g.key=1;ev(W,'gotkey',{guard:g.id})}} // whoever locks you up has a key again: there is one on the cell door
  sfx(W,'door');ev(W,'jailed');say(W,'You are in jail. You have three tries to break out.')}
function haul(W,dt){
  const a=W.arrest,p=W.p,j=W.jail,g=W.gs.find(g=>g.id==a.guard);a.t+=dt;a.all+=dt;p.speed=p.vx=p.vz=0;p.sneak=false;
  if(a.phase=='cell'){if(!W.job)a.wait=Math.max(0,a.wait-dt);return}
  if(a.phase=='carry'){
    const long=a.far>HAUL*4,f=jailFront(W),busy=W.t-a.wigAt<WIG.last;unsquirm(a,dt);
    if(long&&a.t>(a.far==99?.9:2)&&(a.far==99||W.t-a.wigAt>1)){ // whoever wiggles gets the whole way to do it // a long way: show how he sets off and how he arrives
      let q=[{x:g.x,z:g.z},...g.path];if(a.far==99){const from=route(W,f,wp(g,0));q=[f,...from].reverse()}q[q.length-1]=f;let l=4,i=q.length-1;
      for(;i>0;i--){const d=dist(q[i],q[i-1]);if(d>=l)break;l-=d}
      if(i>0){const d=dist(q[i],q[i-1]);g.x=q[i].x+(q[i-1].x-q[i].x)*l/d;g.z=q[i].z+(q[i-1].z-q[i].z)*l/d;g.path=q.slice(i)}else{g.x=q[0].x;g.z=q[0].z;g.path=q.slice(1)}
      if(g.path.length)g.a=facing(g,g.path[0]);a.far=0;a.up=1;ev(W,'cut')}
    const v=a.far==99?0:HAUL*(busy?WIG.slow:1);let s=v*dt;g.speed=v;
    while(g.path.length&&s>0){const n=g.path[0],d=dist(g,n);if(d>1e-4)turn(g,facing(g,n),dt*9);if(d<=s){g.x=n.x;g.z=n.z;s-=d;g.path.shift()}else{g.x+=(n.x-g.x)/d*s;g.z+=(n.z-g.z)/d*s;s=0}}
    g.y=floorY(W,g.x,g.z);if(a.far!=99){const d=dist(p,g),k=a.up||d<9*dt?1:9*dt/d;if(k==1){a.up=1;p.x=g.x;p.z=g.z;p.y=g.y}else{p.x+=(g.x-p.x)*k;p.z+=(g.z-p.z)*k;p.y+=(g.y-p.y)*k}p.a=g.a} // lifted onto his shoulder first, then always exactly where he is
    if(!g.path.length&&a.far!=99){a.phase='throw';a.t=0;a.from={x:p.x,z:p.z};p.held='thrown';g.toss=true;g.speed=0;j.open=true;sfx(W,'door')}
  }else{const k=a.k=Math.min(1,a.t/TOSS);turn(g,Math.atan2(-j.dz,-j.dx),dt*12);p.x=a.from.x+(j.x-a.from.x)*k;p.z=a.from.z+(j.z-a.from.z)*k;p.y=floorY(W,p.x,p.z);if(k>=1)cell(W)}}
const hurry=W=>{if(W.arrest.phase!='cell'&&W.arrest.all>.6)cell(W)}; // seen it before
function tryJail(W,score){
  const a=W.arrest,p=W.p,j=W.jail;if(!a)return;
  if(score<0){jobNoise(W,5.5);W.job=null;a.tries--;sfx(W,'miss');ev(W,'jailfail',{left:a.tries});if(!a.tries)return lost(W);a.wait=RETRY;say(W,a.tries>1?'That did not work, and it was loud. Two tries left.':'So close! One last try.');return}
  const f=jailFront(W);W.job=W.arrest=null;W.escaped=true;W.calmT=CALM;p.held=null;p.x=f.x;p.z=f.z;p.y=floorY(W,p.x,p.z);p.a=Math.atan2(j.dz,j.dx);p.foot=0;j.open=true;for(const g of W.gs)rest(W,g);
  sfx(W,'door');ev(W,'jailout');say(W,'You are out! Nobody has noticed yet. Hop away!')}

// ---------- the thief ----------
const ROUND={C:.42,v:.4,s:.4,o:.46,w:.38};
// Low things and floor edges can be jumped: over a low tile you fly on (p.over) until you land, and if that is still on top of it you slide on the way you were going.
function overLow(W,p){ // true while low tiles do not stop p
  const tx=Math.floor(p.x),tz=Math.floor(p.z),is=(x,z)=>x>=0&&z>=0&&x<W.w&&z<W.h&&W.low[z*W.w+x];let on=false;
  for(let z=tz-1;z<=tz+1&&!on;z++)for(let x=tx-1;x<=tx+1;x++)if(is(x,z)&&Math.hypot(p.x-clamp(p.x,x,x+1),p.z-clamp(p.z,z,z+1))<RAD){on=true;break}
  if(!on){p.over=false;return false}if(p.air>HOP)p.over=true;if(!p.over)return false;if(p.air>0)return true;
  if(!is(tx,tz)){p.over=false;return false}
  const free=(dx,dz)=>{for(let k=.05;k<1.6;k+=.05){const x=Math.floor(p.x+dx*k),z=Math.floor(p.z+dz*k);if(!solid(W,x,z))return k;if(!is(x,z))return 9}return 9},v=Math.hypot(p.vx||0,p.vz||0);
  let ux=v>.3?p.vx/v:0,uz=v>.3?p.vz/v:0;if(v<=.3||free(ux,uz)==9){let b=9;for(const [dx,dz] of NB){const k=free(dx,dz);if(k<b){b=k;ux=dx;uz=dz}}if(b==9){p.over=false;return false}}
  p.x+=ux*.1;p.z+=uz*.1;return true}
function clears(W,p,x,z,s){ // is p, in the air, above the edge s of tile x,z?
  if(!(p.air>HOP)||W.high[z*W.w+x])return false;const cx=clamp(p.x,s[0],s[2]),cz=clamp(p.z,s[1],s[3]),v=s[0]==s[2],ox=v?(s[0]>x?x+1:x-1):x,oz=v?z:(s[1]>z?z+1:z-1);
  if(ox<0||oz<0||ox>=W.w||oz>=W.h||W.high[oz*W.w+ox])return false;const f=(a,b)=>yIn(W,a,b,clamp(cx-a,0,1),clamp(cz-b,0,1));return floorY(W,p.x,p.z)+p.air>=Math.max(f(x,z),f(ox,oz))}
function drop(W,p,x0,z0){if(W.low&&p.air>0)p.air=Math.max(0,p.air+floorY(W,x0,z0)-floorY(W,p.x,p.z))} // in the air your height does not follow the floor. Call it after push with the place before the step
function push(W,p){ // slide out of whatever we overlap, deepest first
  const fly=!!W.low&&overLow(W,p);
  for(let n=0;n<4;n++){let bd=1e-5,bx=0,bz=0;const tx=Math.floor(p.x),tz=Math.floor(p.z);
    const test=(cx,cz,r)=>{const dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz),o=r-d;if(o>bd&&d>1e-6){bd=o;bx=dx/d*o;bz=dz/d*o}};
    for(let z=tz-1;z<=tz+1;z++)for(let x=tx-1;x<=tx+1;x++){
      if(solid(W,x,z)&&!(fly&&W.low[z*W.w+x])){const c=at(W,x,z);
        if(ROUND[c]){if(!(c=='o'&&p.on&&p.on.x==x+.5&&p.on.z==z+.5))test(x+.5,z+.5,ROUND[c]+RAD)}
        else if(x==tx&&z==tz){const e=[p.x-x,x+1-p.x,p.z-z,z+1-p.z],m=Math.min(...e),k=e.indexOf(m);bd=9;bx=k==0?-m-RAD:k==1?m+RAD:0;bz=k==2?-m-RAD:k==3?m+RAD:0}
        else test(clamp(p.x,x,x+1),clamp(p.z,z,z+1),RAD)}
      const sg=x>=0&&z>=0&&x<W.w&&z<W.h&&W._seg[z*W.w+x];
      if(sg)for(const s of sg)if(!W.low||!clears(W,p,x,z,s))test(clamp(p.x,s[0],s[2]),clamp(p.z,s[1],s[3]),RAD)}
    if(bd<=1e-5)break;p.x+=bx;p.z+=bz}}
function magpie(W,dt,inp){
  const p=W.p;let mx=inp.mx||0,mz=inp.mz||0,m=Math.hypot(mx,mz);if(m>1){mx/=m;mz/=m;m=1}if(m<.12)m=0;
  p.sneak=!!inp.sneak;p.carry=W.van?p.bag.length:W.loot.reduce((n,l)=>n+(l.got?1:0),0);
  if(p.stall){p.poseT+=dt;const o=p.stall,l=dist(o,p),k=l<.002?1:Math.min(1,dt*9,dt*WALK/l);p.x+=(o.x-p.x)*k;p.z+=(o.z-p.z)*k;p.vx=p.vz=p.speed=0;turn(p,Math.atan2(o.dz,o.dx),dt*12);if(m>.35&&p.poseT>.3&&!W.job)leave(W)}
  if(p.pose){p.poseT+=dt;const o=p.on,k=Math.min(1,dt*14);p.x+=(o.x-p.x)*k;p.z+=(o.z-p.z)*k;p.vx=p.vz=0;if(m>.35&&p.poseT>.3)p.pose=p.cover=false}
  if(!p.pose&&!p.stall){
    if(m>.35){W.crack=null;endJob(W)}
    const top=(p.sneak?SNEAK:WALK)*(1-p.carry*(W.van?2:1)*[.018,.011,.005][lv(W,'bag')]),go=m&&!W.crack&&!W.job,tx=go?mx*top:0,tz=go?mz*top:0,k=1-Math.exp(-dt*(go?16:20));
    p.vx+=(tx-p.vx)*k;p.vz+=(tz-p.vz)*k;if(!go&&Math.hypot(p.vx,p.vz)<.05)p.vx=p.vz=0;
    const x0=p.x,z0=p.z;p.x+=p.vx*dt;p.z+=p.vz*dt;push(W,p);drop(W,p,x0,z0);
    if(dt>0){const rx=(p.x-x0)/dt,rz=(p.z-z0)/dt,r=Math.hypot(rx,rz),v=Math.hypot(p.vx,p.vz);p.speed=Math.min(r,top);if(r<v){p.vx=rx;p.vz=rz}}
    if(go)turn(p,Math.atan2(mz,mx),dt*14);
    if(W.crack||W.job){const j=W.crack||W.job,l=j.id=='power'?{x:p.x+Math.cos(W.elec.a),z:p.z+Math.sin(W.elec.a)}:W.loot[j.id];turn(p,Math.atan2(l.z-p.z,l.x-p.x),dt*12)}
    if(!p.air)p.foot+=dt*(p.speed/WALK);if(!p.air&&p.speed>.3&&p.foot>.33){p.foot=0;
      if(!p.sneak){sfx(W,'step');noise(W,p.x,p.z,FOOT*hush(W,.42)*Math.min(1,.3+.7*p.speed/WALK))}}
  }else p.speed=0;
  if(p.vy||p.air){p.air+=p.vy*dt-JG*dt*dt/2;p.vy-=JG*dt;if(p.air<=0){p.air=p.vy=p.foot=0;sfx(W,'land');
    noise(W,p.x,p.z,(p.sneak||p.pose?1.6:2.5+.5*p.speed/WALK)*hush(W,.6))}}
  if(p.on&&!p.pose&&dist(p,p.on)>ROUND.o+RAD)p.on=null;
  const up=p.on&&dist(p,p.on)<ROUND.o?MH.PLINTH:0;p.lift+=(up-p.lift)*Math.min(1,dt*14);if(Math.abs(p.lift)<.002)p.lift=0;
  p.y=floorY(W,p.x,p.z)+p.lift}
// Seconds until an ability is ready again: W.cd. Pressing too soon costs nothing.
// A jump never waits (W.cd.jump stays 0): it only needs feet on the ground, so it works again in the step after landing.
const ready=(W,k)=>{if(W.cd[k]>0){ev(W,'notyet',{name:k});return false}W.cd[k]=W.cdMax[k];return true};
function jump(W){const p=W.p;if(W.arrest&&W.status=='play'){hurry(W);return false}if(W.status!='play'||p.pose||p.stall||W.crack||W.job||p.air||p.vy)return false;p.vy=JV;p.taking=0;sfx(W,'jump');return true}
// The six emotes and how many seconds each lasts by itself; a dance goes on until you move. W.p.emote is the name or ''. They work in the cell too.
const EMO={dance:1e9,wave:4,laugh:4,clap:4,cry:4,faint:5};
function emote(W,k){const p=W.p;if(W.status!='play'||typeof k!='string'||!Object.keys(EMO).includes(k)||p.pose||p.stall||(p.held&&p.held!='cell')||p.air||p.vy||W.crack||W.job||W.chuting)return false;
  p.emote=k;p.emoT=0;p.dance=k=='dance'?1e-3:0;p.taking=0;if(k=='dance'){sfx(W,'dance');ev(W,'dance')}ev(W,'emote',{name:k});return true}
const dance=W=>!W.p.dance&&!W.p.held&&emote(W,'dance');
function emoting(W,dt,inp){const p=W.p;if(!p.emote)return;p.emoT+=dt;if(p.dance)p.dance+=dt;
  if(p.emoT>EMO[p.emote]||Math.hypot(inp.mx||0,inp.mz||0)>.35||p.air||p.vy||p.pose||p.stall||W.job||W.crack||W.chuting||(p.held&&p.held!='cell')){p.emote='';p.dance=0}}
// A pose fools the wardens only if none of them saw it begin, is chasing, or had you in sight a moment ago.
function strike(W,door){const p=W.p;let who=0;
  for(const o of W.gs){if(o.kind!='owl'||W.calmT>0)continue;const now=sees(W,o,p,o.st!='chase');if(!now&&o.st!='chase'&&!(o.seen<1.5&&o.sus>.12))continue;
    who=Math.max(who,now?2:1);if(now){o.sus=Math.max(o.sus,.45);if(o.st=='patrol')investigate(W,o,p.on||p,2.6);o.goal={x:p.x,z:p.z}}}
  if(!(W.calmT>0)&&W.cams.some(c=>!c.cool&&sees(W,c,p)))who=2;
  p.cover=!who;if(who&&door)say(W,'They saw you go in. That door will not help.');else if(who)say(W,who==2?'They saw you climb up. That statue fools nobody.':'They were right behind you. They will not fall for a statue.')}
function leave(W){const p=W.p,s=p.stall;if(!s)return;s.shut=false;p.stall=null;p.cover=false;p.on=null;sfx(W,'door')}
function near(W){
  const p=W.p;if(p.pose||W.crack||W.job||W.status!='play')return null;if(W.arrest)return W.arrest.phase=='cell'&&W.arrest.wait<=0?{type:'jail',x:p.x,z:p.z,y:p.y,label:'Break out'}:null;let b=null,bs=9;const y=floorY(W,p.x,p.z),full=W.van&&p.bag.length>=W.cap;
  if(p.stall){const s=p.stall,l=W.photo!==null&&W.loot[W.photo];return l?{type:'sketch',id:l.id,x:s.x,z:s.z,y:s.y,label:'Sketch it'}:{type:'stall',id:W.stalls.indexOf(s),x:s.x,z:s.z,y:s.y,label:'Open the door'}}
  if(W.van&&dist(W.ex,p)<1.6&&Math.abs(W.ex.y-y)<.7){const o={type:'van',x:W.ex.x,z:W.ex.z,y:W.ex.y};if(p.bag.length)return Object.assign(o,{label:'Throw it in'});if(W.loot.some(l=>l.prize&&l.van))return Object.assign(o,{label:'Drive off'})}
  if(!p.air&&(p.bag.length||W.loot.some(l=>l.prize&&l.van)))for(let i=0;i<W.chutes.length;i++){const c=W.chutes[i];if(dist(c,p)<1.2&&Math.abs(c.y-y)<.7&&clear(W,p,c))return{type:p.bag.length?'chute':'slide',id:i,x:c.x,z:c.z,y:c.y,label:p.bag.length?'Throw it down':'Slide out'}}
  for(let i=0;i<W.stalls.length;i++){const s=W.stalls[i];if(!s.shut&&!p.air&&inStall(s,p)&&!W.gs.some(g=>inStall(s,g)))return{type:'stall',id:i,x:s.x,z:s.z,y:s.y,label:'Shut the door'}}
  if(W.L.main&&!p.key&&!p.air)for(const g of W.gs)if(g.key&&g.kind=='owl'&&g.st!='chase'&&dist(g,p)<1.2&&Math.abs(g.y-y)<.7&&Math.abs(adiff(g.a,facing(g,p)))>Math.PI/3&&clear(W,p,g))return{type:'snatch',id:g.id,x:g.x,z:g.z,y:g.y,label:'Snatch the key'};
  const seek=(o,type,label,range,fx,fz)=>{if(Math.abs(o.y-y)>.7)return;const d=Math.hypot(fx-p.x,fz-p.z);if(d>range)return;
    const s=d-.35*Math.cos(adiff(p.a,Math.atan2(o.z-p.z,o.x-p.x)))+(type=='pose'?.35:0);if(s<bs){bs=s;b={type,x:o.x,z:o.z,y:o.y,label};if(o.id!==undefined)b.id=o.id}};
  for(const l of W.loot)if(l.got){ // an empty frame can still be filled
    if(l.state=='empty'&&l.k=='f'&&!l.back&&!l.tape&&MH.games){const fx=l.x+l.nx*.5,fz=l.z+l.nz*.5;if((p.x-fx)*l.nx+(p.z-fz)*l.nz>0)seek(l,'paint','Hang a copy',1.15,fx,fz)}}
  else if(l.tape||l.shut>0)continue;
  else if(needsPhoto(l)){const fx=l.x+l.nx*.5,fz=l.z+l.nz*.5,ready=sketchOf(W,l.id);if((ready||W.photo!==l.id)&&(p.x-fx)*l.nx+(p.z-fz)*l.nz>0)seek(l,ready?'cut':'photo',!ready?'Take a photo':full?'Your bag is full':'Swap it',1.15,fx,fz)}
  else{
    const Take=full?'Your bag is full':'Take';
    if(l.k=='f'){const fx=l.x+l.nx*.5,fz=l.z+l.nz*.5;if((p.x-fx)*l.nx+(p.z-fz)*l.nz>0)seek(l,'loot',Take,1.15,fx,fz)}
    else if(l.k=='S')seek(l,'safe',full?Take:p.key?'Open with the key':'Crack the safe',1.4,l.x,l.z);else seek(l,'loot',Take,1.3,l.x,l.z)}
  if(W.sw&&W.power)seek(W.sw,'switch','Cut the power',1.3,W.sw.x,W.sw.z);
  if(W.elec&&W.elec.on&&W.elec.cool<=0&&has('wires'))seek(W.elec,'power','Cut the lights',1,W.elec.x,W.elec.z);
  for(const o of W.plinths)seek(o,'pose','Pose',1.15,o.x,o.z);
  return b}
// ---------- the van ----------
// On the big maps nothing counts until it lies in the van: p.bag holds loot ids, W.cap is how many fit.
// Finished drawings wait in W.sketches by loot id until they hang on the wall, so drawing another painting loses none.
// W.sketch is the one to use next: the newest that is not hung yet.
const sketchOf=(W,id)=>W.sketch&&W.sketch.id==id?W.sketch:W.sketches[id]||null;
const needsPhoto=l=>l.master&&!!MH.games;
function full(W){if(!W.van||W.p.bag.length<W.cap)return false;say(W,'Your bag is full. Throw it all in the van first.',2);return true}
function stow(W,ids,more){let sum=0;for(const id of ids){const l=W.loot[id];l.van=true;W.vanN++;sum+=l.v+(l.bonus||0)}W.cash+=sum;W.p.carry=W.p.bag.length;sfx(W,'thud');ev(W,'van',{ids,sum,...more});return sum}
// The garbage chute: a second way out, one piece at a time, and loud. The nearest free warden comes to look, wherever he is.
const CHUTE={chute:1.4,slide:2.4};
function clang(W,id){const c=W.chutes[id];W.clang={id,t:1.6};sfx(W,'clang');ev(W,'clang',{id,x:c.x,z:c.z});noise(W,c.x,c.z,7,true);if(W.calmT>0)return;
  const g=W.gs.filter(g=>g.kind=='owl'&&g.st=='patrol'&&!g.fix&&g.daze<=0).sort((a,b)=>dist(a,c)-dist(b,c))[0];if(g&&!W.gs.some(g=>g.kind=='owl'&&g.st!='patrol'&&dist(g,c)<9))investigate(W,g,c,2.6)}
function chuting(W,dt,inp){const p=W.p,h=W.chuting,c=W.chutes[h.id];
  if(p.held||p.pose||p.stall||p.air||p.vy||Math.hypot(inp.mx||0,inp.mz||0)>.35||dist(c,p)>1.4){W.chuting=null;p.taking=0;return}
  turn(p,Math.atan2(-c.dz,-c.dx),dt*12);h.t+=dt;p.taking=Math.min(1,h.t/CHUTE[h.type]);if(p.taking<1)return;W.chuting=null;p.taking=0;
  if(h.type=='slide'){W.status='won';sfx(W,'win');ev(W,'won');return}
  if(!p.bag.length)return;const id=p.bag.shift(),sum=stow(W,[id],{chute:h.id});clang(W,h.id);say(W,W.loot[id].prize?'The prize is outside. Slide out too, or go back for more.':`Down the chute: ${sum} coins.${p.bag.length?' One at a time!':''}`)}
function vanAct(W){const p=W.p;
  if(p.bag.length){const ids=p.bag;p.bag=[];const sum=stow(W,ids);noise(W,p.x,p.z,3,false);const pr=ids.some(id=>W.loot[id].prize);say(W,pr?'The prize is in the van. Drive off, or go back for more.':`In the van: ${sum} coins.`);return}
  if(W.loot.some(l=>l.prize&&l.van)){W.status='won';sfx(W,'win');ev(W,'won')}}
function got(W,l){const q=W.p;W.steals.push({id:l.id,k:l.k,t:W.t,x:q.x,z:q.z,a:q.a,clay:null});l.got=true;W.p.taking=0;sfx(W,'take');ev(W,'got',{id:l.id});
  if(W.van){W.p.bag.push(l.id);W.p.carry=W.p.bag.length;say(W,l.prize?`${l.n}! That’s the prize. Now get it to the van.`:`${l.n}. Bag: ${W.p.bag.length} of ${W.cap}`);return}
  W.cash+=l.v;W.p.carry++;say(W,l.prize?`${l.n}! That’s the prize. Now find the rope.`:`${l.n}, ${l.v} coins`)}
// ---------- stealing mini-games ----------
// With MH.games loaded, act() beside a piece sets W.job={id,game,step,seed,ease}. main.js plays that game and reports
// finishJob(W,score,extra), where a score below 0 is a botched attempt, or cancelJob(W). A painting takes two games:
// step 'grab' empties the frame, then W.job becomes a new object with step 'copy', which hangs the dummy.
// Leaving early keeps the painting and leaves the frame empty. Without MH.games, holding to take works as before.
const gameFor=l=>{const g=MH.games;if(!g||!g.pick||!l||l.k=='S')return null;const k=g.pick(l);return k===undefined?null:k};
const rank=W=>W.L.main?3:W.i; // the big maps are open from the start, so their games are of middling difficulty
const ease=W=>clamp(.55-rank(W)*.08+lv(W,'talon')*.2,0,1);
const has=g=>!!MH.games&&!!MH.games.has&&MH.games.has(g);
// A relic leaves an empty stand and a lump of clay in your paws (step 'mould'). Walk away or spoil it and a carrot on a note stays there (l.left).
function endJob(W){const j=W.job;W.job=null;if(j&&j.step=='mould'){const l=W.loot[j.id];l.left=true;ev(W,'left',{id:l.id});say(W,'You leave a carrot and a note. Classy.')}}
const copyJob=(W,l)=>W.job={id:l.id,game:'copycat',step:'copy',seed:l.seed,ease:ease(W)};
function cancelJob(W){if(W.job&&W.job.step=='jail')return tryJail(W,-1);endJob(W)} // no peeking: giving up in the cell costs a try
// The mini-games call this once for every mistake, also for the one that ends them. Photos are silent, a pencil only shows on their map.
function jobNoise(W,r){const k=W.job&&W.job.step;if(!k||k=='photo'||!(r>0))return;if(k!='jail')alertAt(W);if(k!='sketch')noise(W,W.p.x,W.p.z,Math.min(7,+r),r>2)}
function finishJob(W,score,extra){
  const j=W.job;if(!j||W.status!='play'||typeof score!='number'||score!==score)return;if(j.step=='jail')return tryJail(W,score);
  if(j.step=='wires'){W.job=null;if(score<0){sfx(W,'miss');say(W,'Bzzt! Wrong wire, and it was loud.')}else if(W.elec.on)setPower(W,false);return}
  if(j.step=='mould'){if(score<0){sfx(W,'miss');endJob(W);return}const l=W.loot[j.id];W.job=null;score=Math.min(1,score);l.state='fake';l.fake={score,picks:[],tilt:0,draw:null,clay:true};l.bonus=Math.round(l.v*.25*score/5)*5;const s=W.steals.filter(s=>s.id==l.id).pop();if(s)s.clay=score;
    sfx(W,'click');say(W,score>=.7?'Even its mother would be fooled.':score>=.4?'Squint, and it is perfect.':'It looks like a sad potato. Hurry away.');return}
  const l=W.loot[j.id];
  if(score<0){W.job=null;sfx(W,'miss');say(W,j.step=='photo'?'All thumb. Try the photo again.':j.step=='sketch'?'The paper tore. Try again.':j.step=='cut'?'RIP! That was loud. The painting is still up.':j.step=='copy'?'The copy is ruined, and the frame is still empty.':'It slipped, and everyone heard it.');return}
  score=Math.min(1,score);const x=extra||{},art=x=>({picks:Array.isArray(x.picks)?x.picks.slice(0,5):[],tilt:clamp(+x.tilt||0,-.6,.6),draw:typeof x.draw=='string'&&/^[A-Za-z0-9_-]{1,3000}$/.test(x.draw)?x.draw:null});
  if(j.step=='photo'){W.job=null;if(l.got)return;W.photo=l.id;W.photoQ=score;sfx(W,'click');ev(W,'photo',{id:l.id,score});say(W,'Got the photo. Now find a bathroom, shut the door and draw it.');return}
  if(j.step=='sketch'){W.job=null;if(l.got)return;if(W.photo===l.id)W.photo=null;W.sketch=W.sketches[l.id]=Object.assign({id:l.id,score},art(x));sfx(W,'click');ev(W,'sketch',{id:l.id,score});say(W,score>=.7?'That could fool its own mother. Go and swap it.':score>=.4?'Not bad. From far away. Go and swap it.':'Is that a potato? Oh well. Go and swap it.');return}
  if(j.step=='cut'){const s=sketchOf(W,l.id);if(l.got||!s||full(W)){W.job=null;return}W.job=null;const b=Math.round(l.v*.25*s.score/5)*5;
    delete W.sketches[l.id];if(W.sketch===s)W.sketch=Object.values(W.sketches).pop()||null;
    l.state='fake';l.fake={score:s.score,picks:s.picks,tilt:s.tilt,draw:s.draw};l.bonus=b;got(W,l);return}
  W.job=null;
  if(j.step=='grab'){if(l.got)return;l.state='empty';got(W,l);copyJob(W,l);return}
  if(j.step=='take'&&!l.got&&W.L.main&&has('clay')){if(full(W))return;l.state='empty';got(W,l);W.job={id:l.id,game:'clay',step:'mould',seed:l.seed,kind:l.k,prize:!!l.prize,ease:ease(W)};return}
  if(j.step=='copy'){if(l.state!='empty')return}else if(l.got)return;
  const b=Math.round(l.v*.25*score/5)*5;l.state='fake';l.fake=Object.assign({score},art(x));l.bonus=b;if(!W.van||l.van)W.cash+=b;
  if(j.step=='copy'){sfx(W,'click');say(W,score>=.7?'Nobody will spot that copy.':score>=.4?'It will do from a distance.':'It is a terrible copy. Hurry away.')}else got(W,l)}
// Wardens notice a frame or dummy when it is in their light, once each: they come and look, and never chase because of it.
function notice(W,o){
  if(o.react&&(o.react.t-=.1)<=0)o.react=null;if(o.st!='patrol')return;
  for(const l of W.loot){if(l.state=='real'||l.found||l.tape||l.known.includes(o.id))continue;
    const q={x:l.x+l.nx*.56,z:l.z+l.nz*.56},d=dist(o,q);if(d>Math.min(o.range,5)||Math.abs(adiff(o.a,Math.atan2(l.z-o.z,l.x-o.x)))>.6||(l.k=='f'&&(o.x-q.x)*l.nx+(o.z-q.z)*l.nz<.2)||!clear(W,o,q))continue;
    const bad=l.state=='empty'?'empty':l.fake.score<.4?'poor':l.fake.score>=.7?'nod':'';
    if(bad=='empty'&&W.job&&W.job.id==l.id&&(W.job.step=='copy'||W.job.step=='mould'))continue; // busy hands hide the gap
    l.known.push(o.id);if(!bad)continue;o.react={kind:bad,id:l.id,t:2.4};ev(W,'react',{kind:bad,guard:o.id,id:l.id});
    if(bad=='nod')continue;
    if(bad=='empty'){l.found=true;say(W,l.left?'A warden is reading your note.':l.k=='f'?'A warden has seen an empty frame.':'A warden has seen an empty stand.')}
    o.sus=Math.max(o.sus,.3);investigate(W,o,q,bad=='empty'?3.4:2.4);o.insp=l.id;return}}
function act(W){
  if(W.status!='play'||W.job||W.chuting)return;const p=W.p,c=W.crack;
  if(c){const l=W.loot[c.id];if(Math.abs(adiff(c.a,c.n))<c.w){c.i++;l.dial=c.i;sfx(W,'click');if(c.i>=3){W.crack=null;got(W,l)}else{c.sp*=-1.12;c.n=c.a+Math.sign(c.sp)*Math.PI*(.6+rnd(W)*.7)}}
    else{sfx(W,'miss');c.i=l.dial=Math.max(0,c.i-1);noise(W,p.x,p.z,3.2,true);say(W,'The dial slipped, and that was loud.',2)}return}
  if(p.pose){p.pose=p.cover=false;return}
  if(W.arrest&&W.arrest.phase!='cell')return hurry(W);const n=near(W);if(!n)return;
  if(n.type=='jail'){W.job={id:'jail',game:'jailbreak',step:'jail',seed:W.arrest.seed,ease:0,level:0,tries:W.arrest.tries};return}
  if((n.type=='loot'||n.type=='safe'||n.type=='cut')&&full(W))return;
  if(n.type=='van')return vanAct(W);
  if(n.type=='chute'||n.type=='slide'){W.chuting={type:n.type,id:n.id,t:0};p.taking=0;if(n.type=='slide')clang(W,n.id);return}
  if(n.type=='stall'){if(p.stall)return leave(W);const s=W.stalls[n.id];p.stall=s;p.on=null;strike(W,true);s.shut=true;p.poseT=0;p.vx=p.vz=0;sfx(W,'door');ev(W,'stall',{i:n.id});return}
  if(n.type=='power'){W.job={id:'power',game:'wires',step:'wires',seed:1+W._r%99991,ease:ease(W)};return}
  if(n.type=='safe'&&p.key){p.key=false;sfx(W,'key');got(W,W.loot[n.id]);return}
  const job=(game,step,more)=>{const l=W.loot[n.id];W.job=Object.assign({id:l.id,game,step,seed:l.seed,ease:ease(W)},more)};
  if(n.type=='photo')return job('snap','photo');if(n.type=='sketch')return job('sketch','sketch',{photo:W.photoQ});if(n.type=='cut'){const s=sketchOf(W,n.id);return job('cut','cut',{picks:s.picks,tilt:s.tilt,draw:s.draw})}
  if(n.type=='paint')copyJob(W,W.loot[n.id]);
  if(n.type=='loot'){const l=W.loot[n.id],game=gameFor(l);if(game!==null)W.job={id:l.id,game,step:l.k=='f'?'grab':'take',seed:l.seed,ease:ease(W)}}
  if(n.type=='safe')W.crack={id:n.id,a:0,n:2.4,w:.3+lv(W,'talon')*.09,i:W.loot[n.id].dial||0,sp:2.4+rank(W)*.1}; // finished notches are remembered
  if(n.type=='switch'){W.power=false;sfx(W,'click');sfx(W,'beam');say(W,'The steady beam is down.');beams(W)}
  if(n.type=='pose'){p.on=W.plinths.find(o=>o.x==n.x&&o.z==n.z);strike(W);p.pose=true;p.poseT=0;sfx(W,'click')}}
function toss(W,yaw){const p=W.p;if(W.status!='play'||!W.throwN||W.arrest||p.pose||p.stall||W.crack||W.job||!ready(W,'toss'))return;
  const a=yaw===undefined||yaw===null?p.a:yaw;let x=p.x,z=p.z;for(let d=0;d<5.2;d+=.1){const nx=p.x+Math.cos(a)*d,nz=p.z+Math.sin(a)*d;if(solid(W,Math.floor(nx),Math.floor(nz)))break;x=nx;z=nz}
  W.throwN--;W.thrown.push({x:p.x,z:p.z,y:p.y+.7,t:0,x0:p.x,z0:p.z,y0:p.y+.7,x1:x,z1:z,y1:floorY(W,x,z)+.08})}
function smoke(W){const p=W.p;if(W.status!='play'||!W.smokeN||W.arrest||!ready(W,'smoke'))return;W.smokeN--;W.clouds.push({x:p.x,z:p.z,y:floorY(W,p.x,p.z),t:4.5});sfx(W,'puff');
  let n=0;for(const o of W.gs)if(o.st!='patrol'&&dist(o,p)<6){o.daze=o.st=='chase'?1.6:.8;o.grab=0;if(o.st=='chase'){n++;hunt(W,o,{x:p.x,z:p.z})}}
  if(n)say(W,'They cannot see through the smoke. Go, they will search here first.')}

// ---------- one tick ----------
function tick(W,dt,inp){
  const p=W.p;W.t+=dt;for(const k in W.cd)if(W.cd[k]>0)W.cd[k]=Math.max(0,W.cd[k]-dt);if(W.job&&W.job.step=='sketch')W.drawT+=dt;beams(W);if(W.calmT>0)W.calmT=Math.max(0,W.calmT-dt);if(W.jail&&W.jail.open&&!W.arrest&&W.calmT<CALM-1.5)W.jail.open=false;
  const was=W.arrest;if(was)haul(W,dt);else magpie(W,dt,inp);emoting(W,dt,inp);
  const n=inp.hold&&!was&&!p.pose&&!W.crack&&!W.job?near(W):null;
  p.snatch=!!n&&n.type=='snatch';
  if(p.snatch){const k='g'+n.id;if(p._tid!==k){p._tid=k;p.taking=0}p.taking+=dt/.5;if(p.taking>=1){p.taking=0;p.snatch=false;p.key=true;W.gs.find(g=>g.id==n.id).key=0;sfx(W,'key');ev(W,'snatch',{guard:n.id});say(W,'You have his key, and he has no idea. It opens one safe.')}}
  else if(W.chuting){chuting(W,dt,inp);if(W.status!='play')return}
  else if(n&&n.type=='loot'&&gameFor(W.loot[n.id])===null){if(p._tid!==n.id){p._tid=n.id;p.taking=0}p.taking+=dt/(.85-.2*lv(W,'talon'));if(p.taking>=1){if(full(W))p.taking=0;else got(W,W.loot[n.id])}}else p.taking=Math.max(0,p.taking-dt*4);
  if(W.crack)W.crack.a+=W.crack.sp*dt;
  if(W.keyAt&&!W.key&&!was&&dist(W.keyAt,p)<.75&&Math.abs(W.keyAt.y-p.y)<.7){W.key=true;sfx(W,'key');say(W,'You have the key. Which door does it fit?')}
  if(!W._open&&!was)for(const d of W.doors)if(dist(d,p)<1.35&&Math.abs(d.y-p.y)<.7){if(W.key){W._open=true;W.doors.forEach(e=>e.open=true);sfx(W,'door');say(W,'The door is open.');break}else{say(W,'Locked. There is a key somewhere.',4);break}}
  for(const l of W.loot)if(l.shut>0)l.shut=Math.max(0,l.shut-dt);
  if(W.alerts.length){for(const a of W.alerts)a.t+=dt;W.alerts=W.alerts.filter(a=>a.t<10)}
  if(W.elec){const e=W.elec;e.cool=Math.max(0,e.cool-dt);if(!e.on){e.t-=dt;if(e.t<=0)setPower(W,true);else if(e.t<52&&!e.sent){const g=W.gs.filter(o=>o.kind=='owl'&&o.st=='patrol').sort((a,b)=>dist(a,e)-dist(b,e))[0];if(g){g.fix='go';g.phone=false;g.path=[];e.sent=true}}}}
  W._nt=(W._nt||0)+dt;const look=W._nt>=.1;if(look)W._nt-=.1;
  for(const o of W.gs){if(o.carry)continue;if(look&&o.kind=='owl')notice(W,o);guard(W,o,dt);if(W.status!='play')return}
  for(const c of W.cams){c.a=c.a0+Math.sin(W.t*.7)*.75;c.cool=Math.max(0,c.cool-dt);
    if(!c.cool&&!dark(W)&&!W.arrest&&!(W.calmT>0)&&!((p.pose||p.stall)&&p.cover)&&sees(W,c,p)){c.sus+=dt/1.1;if(c.sus>=1){c.cool=5;c.sus=0;alarm(W,'The mechanical eye saw you. Wardens are coming.')}}else c.sus=Math.max(0,c.sus-dt)}
  for(const l of W.las){l.cool-=dt;if(!l.on||W.arrest||l.cool>0||p.air>.4||Math.abs(l.y-p.y)>.9)continue;
    const vx=l.x2-l.x1,vz=l.z2-l.z1,k=clamp(((p.x-l.x1)*vx+(p.z-l.z1)*vz)/(vx*vx+vz*vz),0,1);
    if(Math.hypot(l.x1+vx*k-p.x,l.z1+vz*k-p.z)<.22){l.cool=2.5;sfx(W,'beam');alarm(W,'You broke a beam. Wardens are coming.')}}
  for(const q of W.thrown){q.t=Math.min(1,q.t+dt/.5);q.x=q.x0+(q.x1-q.x0)*q.t;q.z=q.z0+(q.z1-q.z0)*q.t;q.y=q.y0+(q.y1-q.y0)*q.t+Math.sin(q.t*Math.PI)*.9;if(q.t>=1){sfx(W,'clink');noise(W,q.x1,q.z1,6.5,true)}}
  if(W.thrown.length)W.thrown=W.thrown.filter(q=>q.t<1);
  for(const r of W.rings)r.t+=dt*1.8;if(W.rings.length)W.rings=W.rings.filter(r=>r.t<1);
  for(const c of W.clouds)c.t-=dt;if(W.clouds.length)W.clouds=W.clouds.filter(c=>c.t>0);
  if(W.cctv.length){const o=W.gs.find(g=>g.id===W.phoner);for(let i=0;i<W.cctv.length;i++)W.cctv[i].live=!!(o&&o.phone&&o.cam==i)}
  if(!W.van&&dist(W.ex,p)<.85&&Math.abs(W.ex.y-p.y)<.7){if(W.loot.find(l=>l.prize).got){W.status='won';sfx(W,'win');ev(W,'won')}else say(W,'Not without the prize: '+W.L.prize+'.',5)}}
const NONE={mx:0,mz:0,sneak:false,hold:false};
function step(W,dt,inp){dt=clamp(dt||0,0,.1);const n=Math.max(1,Math.ceil(dt/.034));for(let i=0;i<n&&W.status=='play';i++)tick(W,dt/n,inp||NONE)}
function result(W){const taken=W.loot.filter(l=>W.van?l.van:l.got).length,total=W.loot.length,unseen=!W.seen,fast=W.t-W.drawT<W.L.par; // time at the drawing board does not count
  const jail=W.escaped?150:0; // breaking out is worth something
  return{stars:1+(taken==total?1:0)+(unseen?1:0),cash:W.cash,taken,total,unseen,fast,escaped:W.escaped,jail,sum:W.cash+(unseen?150:0)+(fast?100:0)+jail}}
MH.core={create,step,act,jump,toss,smoke,near,floorY,solid,opaque,edgeBlocked,ray,los,result,finishJob,cancelJob,jobNoise,dance,emote,EMOTES:Object.keys(EMO),drop,inStall,frontOf,jailFront,wiggle,squirm,unsquirm,heavy,WIG,
  // extras for tests
  route,sees,walkable,adiff,clear,push, // clear(W,a,b,false) ignores floor levels, push(W,p) slides p out of walls
  K:{WALK,SNEAK,RAD,FOOT,BEAM,BEAMON,GRAB,PEER,JV,JG}};
})();
