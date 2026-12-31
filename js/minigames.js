// BunnyHeist: eighteen little games, each drawn on one compact card. Pure 2D canvas, no DOM, runs headless (ctx may be null).
// MH.games.start(id,{seed,ease,onNoise,onDone,touch,calm,shapes,palette}) -> run. Call run.frame(ctx,rect,dt,input) every frame, run.cancel() to walk away.
// run.result is null until the game is decided, then the score (or -1); a short flourish follows and onDone(score,extra) fires once at its end.
// copycat's extra is {picks:[5 colours or null], tilt (radians, + is clockwise)}; sketch's is {draw (MH.art.drawing), picks, tilt}; snap's is {photo: its score}; cut passes on the sketch's draw, picks and tilt. opts.photo (0..1) blurs the sketch's reference.
// 'snap', 'sketch', 'cut' and 'jailbreak' are started by id only; jailbreak takes opts.level (0..1, harder), and any score above 0 is out. The others take the painting's seed; cut then hangs opts.draw, or the drawing just made for that seed (or one from opts.picks).
// copycat and sketch have no time limit: they end with Done only. cancel() keeps what is on the paper, and the same seed goes on from there.
// The piece on the card is the piece in the museum: opts.kind ('f','v','s','S'), opts.seed and opts.prize (the crown) say which. Without a kind each game takes the kind it is made for.
// 'clay' (opts.kind 'v' or 's', opts.prize), 'wires' and the guard's 'fuses' are started by id too. onNoise(r) comes once for every mistake, the last one included; never in jailbreak, fuses, cuffs and slip.
// 'cuffs' (guard) and 'slip' (thief) are the race of an arrest: about 3 to 5 s, over by themselves after 10 (cuffs then .05, slip -1).
// input.num (1 to 9, pressed this frame) is optional and picks a pot directly. input.done (Enter) is Done.
// run.big (sketch): rect may have any shape and size, and input.path lists every pointer sample [x,y,down] since the last frame; input.undo and input.brush (-1, 1) are its keys.
window.MH=window.MH||{};
(()=>{
const TAU=Math.PI*2,INK='#2b0a16',CREAM='#fbeee3',CORAL='#e2705c',TEAL='#2fd0c4',GLASS='#2fa7a0',BRASS='#d9a441',WOOD='#d9a066',RED='#ff4d5e',PLUM='#2b0a26',PINK='#f4a9a0';
const CARD={w:320,h:276},INTRO=.35,OUTRO=.65; // every game with a time limit is over within 8 seconds (the jailbreak 22.7), intro and flourish included
const cl=(v,a,b)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,adiff=(a,b)=>{let d=(b-a)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d};
const num=v=>Number.isFinite(v)?v:0,smooth=t=>t*t*(3-2*t);
const hash=v=>{let h=2166136261;for(const c of String(v))h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>13;h=Math.imul(h,0x5bd1e995);return(h^h>>>15)>>>0};
const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

// ---------- drawing helpers ----------
const rr=(g,x,y,w,h,r)=>{r=Math.min(r,w/2,h/2);g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()};
const fill=(g,c)=>{g.fillStyle=c;g.fill()},line=(g,c,w)=>{g.strokeStyle=c;g.lineWidth=w;g.stroke()};
const dot=(g,x,y,r,c)=>{g.beginPath();g.arc(x,y,Math.max(0,r),0,TAU);fill(g,c)};
const oval=(g,x,y,a,b,r,c)=>{g.beginPath();g.ellipse(x,y,Math.max(0,a),Math.max(0,b),r,0,TAU);fill(g,c)};
const seg=(g,x1,y1,x2,y2,c,w)=>{g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);line(g,c,w)};
const text=(g,t,x,y,size,c,al)=>{g.font=`800 ${size}px Figtree,system-ui,sans-serif`;g.textAlign=al||'center';g.textBaseline='middle';g.fillStyle=c;g.fillText(t,x,y)};
const at=(g,x,y,r,f)=>{g.save();g.translate(x,y);if(r)g.rotate(r);f();g.restore()};
const eye=(g,x,y,r,lx,ly)=>{dot(g,x,y,r,'#fff');dot(g,x+num(lx)*r*.4,y+num(ly)*r*.4,r*.5,INK)};
function paw(g,x,y,rot,k){at(g,x,y,rot,()=>{g.scale(k||1,k||1);rr(g,-12,4,24,40,10);fill(g,'#17324a');rr(g,-14,2,28,9,4);fill(g,TEAL); // cuff first, then the mitten
  dot(g,0,-5,15,INK);dot(g,0,-5,13,CREAM);for(let i=-1;i<2;i++){dot(g,i*8,-15+Math.abs(i)*3,6.4,INK);dot(g,i*8,-15+Math.abs(i)*3,5,CREAM)}oval(g,0,-3,5.5,4.5,0,PINK)})}
const star=(g,x,y,r,c)=>{g.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,q=i%2?r*.38:r;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.closePath();fill(g,c)};
const cap=(g,t,x,y)=>{rr(g,x-13,y-10,26,24,6);fill(g,'#b98f88');rr(g,x-13,y-13,26,24,6);fill(g,CREAM);text(g,t,x,y-.5,15,INK)};
const finger=(g,x,y)=>{rr(g,x-4,y-11,8,20,4);fill(g,CREAM);rr(g,x-7,y,17,13,6);fill(g,CREAM);g.beginPath();g.arc(x,y-11,8,Math.PI*1.1,Math.PI*1.9);line(g,TEAL,2.5)};

// ---------- the thing that is being stolen: the picture or relic with this seed, exactly as it hangs or stands in the museum ----------
const FOR={level:'f',threads:'f',swap:'v',lullaby:'v',clay:'v',dial:'S'}; // the kind a game is made for, if the caller does not say
const ratio=s=>s.asp||(s.asp=num(MH.art&&MH.art.aspect?MH.art.aspect(s.opt.seed??0):1.2)||1.2),within=(s,w,h)=>{const a=ratio(s);return w/h>a?[h*a,h]:[w,w/a]};
const sharp=(s,g)=>{if(s.px)return s.px;const m=g.getTransform?g.getTransform():{a:1,b:0};return s.px=cl(Math.hypot(m.a,m.b)*1.1,1,3)};
function canvasOf(s,g,W,H){const A=MH.art,k=sharp(s,g);if(A&&A.paint)g.drawImage(A.paint(s.opt.seed??0,Math.round(W*k),Math.round(H*k)),-W/2,-H/2,W,H);else{g.fillStyle='#285e63';g.fillRect(-W/2,-H/2,W,H)}}
function picFrame(s,g,W,H,m){m=m||7;rr(g,-W/2-m-2.5,-H/2-m-2.5,W+m*2+5,H+m*2+5,6);fill(g,INK);rr(g,-W/2-m,-H/2-m,W+m*2,H+m*2,5);fill(g,BRASS);rr(g,-W/2-1.5,-H/2-1.5,W+3,H+3,2);fill(g,'#8a5d18');canvasOf(s,g,W,H)}
function relicOf(s){if(s.rel===undefined){const A=MH.art;s.rel=A&&A.relic?A.relic(s.kind,s.opt.seed??0,!!s.opt.prize):null}return s.rel}
// it stands with its foot at x,y and fits into w by h; tells its real size
function thing(s,g,x,y,w,h){
 if(s.kind=='f'){const[W,H]=within(s,w-14,h-14);at(g,x,y-H/2-7,0,()=>picFrame(s,g,W,H,5));return[W+14,H+14]}
 const c=relicOf(s);if(c&&c.height){const k=Math.min(w/c.width,h/c.height);g.drawImage(c,x-c.width*k/2,y-c.height*k,c.width*k,c.height*k);return[c.width*k,c.height*k]}
 const r=s.piece?s.piece.r:[.7,1,.9,.5,.6],W=Math.min(w,h*.75)/2;g.beginPath();g.moveTo(x-r[0]*W,y);r.forEach((q,i)=>g.lineTo(x-q*W,y-h*(.1+i*.2)));for(let i=4;i>=0;i--)g.lineTo(x+r[i]*W,y-h*(.1+i*.2));g.lineTo(x+r[0]*W,y);g.closePath();line(g,INK,5);fill(g,GLASS);return[W*2,h]} // no page to paint on: its outline

// ---------- the games ----------
// Each: {T seconds, ctl, init(s), step(s,dt,i), late(s) when time is up, draw(s,g)}. i={ax,ay,dirx,diry (key steps with repeat),act,hold,tap,down,p,moved,num}
const G={};

G.level={T:5.2,ctl:'lr',lines:['Never felt a thing','Only a little seasick','Bit green round the gills','CLONK'],
 init(s){s.b=0;s.v=0;s.lift=0;s.q=0;s.clonks=0;s.ph=[0,0,0].map(()=>s.rnd()*TAU);s.dir=s.rnd()<.5?-1:1},
 step(s,dt,i){
  const push=i.down?cl((i.p.x-160)/65,-1,1):i.ax,amp=(1.3+2.1*s.lift)*(1-.5*s.ease),t=s.t;
  const gust=(Math.sin(t*2.3+s.ph[0])*.6+Math.sin(t*4.1+s.ph[1])*.55+Math.sin(t*.9+s.ph[2])*.4+s.dir*.45)*amp;
  s.v+=(push*5.6+gust+s.b*1.7)*dt;s.v*=Math.exp(-1.9*dt);s.b+=s.v*dt;
  if(Math.abs(s.b)>=1){const d=Math.sign(s.b);s.b=d*.82;s.v=-d*.7;s.clonks++;s.slip(2.6,160+d*78,120,'clonk');if(s.clonks>3)return s.fail()}
  const a=Math.abs(s.b);s.lift+=dt/3.4*(a<.45?1:.5);s.q+=dt*(1-cl((a-.13-.1*s.ease)/.5,0,1));s.mood=1-a;
  if(s.lift>=1)s.end(s.q/s.t-.08*s.clonks)},
 late(s){s.lift<.45||s.q/s.t<.12?s.fail():s.end((s.q/s.t-.08*s.clonks)*s.lift)},
 draw(s,g){
  const b=s.b,tilt=s.out==='fail'?.5*Math.sign(b||1):-b*.13,up=smooth(cl(s.lift,0,1))*20+(s.res>0?s.ot*14:0),[W,H]=within(s,152,96),M=W/2+9;
  g.fillStyle=CORAL;g.fillRect(10,40,300,200);for(let x=24;x<310;x+=28){g.fillStyle='#e87d68';g.fillRect(x,40,12,200)}
  rr(g,160-W/2-7,132-H/2-7,W+14,H+14,3);fill(g,'#ee9583');dot(g,160,132-H/2-20,5,INK);dot(g,160,132-H/2-22,4,BRASS); // the clean patch it leaves behind
  at(g,160,132-up,tilt,()=>{seg(g,-W*.3,-H/2-8,0,-H/2-21,INK,2);seg(g,W*.3,-H/2-8,0,-H/2-21,INK,2);picFrame(s,g,W,H)});
  const c=Math.cos(tilt)*M,d=Math.sin(tilt)*M;paw(g,160-c,146-up-d,.15);paw(g,160+c,146-up+d,-.15);
  at(g,160,214,tilt*.5,()=>{ // the spirit level
   rr(g,-118,-17,236,34,10);fill(g,INK);rr(g,-115,-15,230,30,9);fill(g,BRASS);rr(g,-96,-10,192,20,10);fill(g,INK);rr(g,-94,-8.5,188,17,8.5);fill(g,'#c8e86b');
   g.fillStyle='#9fd64a';g.fillRect(-23,-8.5,46,17);
   const x=b*72,sq=cl(s.v*2,-5,5);oval(g,x,0,16+Math.abs(sq),7,0,'#f7ffe0');oval(g,x-5,-2.5,4,1.8,0,'#fff');
   for(const q of[-23,23])seg(g,q,-9,q,9,INK,3)})}};

G.threads={T:5,ctl:'udtap',lines:['Snip, snip, silence','Mostly the right ones','That one was load bearing','Ding a ling a ling'],
 init(s){s.round=0;s.pts=0;s.right=0;s.n=3;this.deal(s)},
 deal(s){const n=s.n,segs=s.round&&s.ease<.6?3:2,r=s.rnd;s.sel=1;s.rt=0;s.cut=-1;s.wait=0;
  const ord=[0,1,2];s.path=ord.map(i=>[i]); // path[thread]=its slot at each knot
  for(let k=0;k<segs;k++){const prev=ord.join();do{for(let i=n-1;i;i--){const j=r()*(i+1)|0;[ord[i],ord[j]]=[ord[j],ord[i]]}}while(ord.join()==prev);s.path.forEach((p,i)=>p.push(ord[i]))}
  s.want=r()*n|0;s.good=s.path[s.want][segs]},
 slotY:(s,i)=>78+i*60,
 y(s,t,u){const p=s.path[t],k=p.length-1,f=cl(u*k,0,k-1e-6),i=f|0;return mix(this.slotY(s,p[i]),this.slotY(s,p[i+1]),smooth(cl((f-i)*1.25-.125,0,1)))},
 step(s,dt,i){
  if(s.wait>0){s.t-=dt;s.wait-=dt;if(s.wait<=0){s.round++;this.deal(s)}return}
  s.rt+=dt;if(i.diry)s.sel=cl(s.sel+i.diry,0,s.n-1);
  let go=i.act;if(i.p&&(i.moved||i.tap)&&i.p.x>150&&i.p.y>38&&i.p.y<242){s.sel=cl(Math.round((i.p.y-78)/60),0,2);if(i.tap)go=true}
  if(!go)return;
  s.cut=s.sel;const ok=s.sel==s.good;
  if(ok){s.right++;s.pts+=1-.4*cl((s.rt-.8-.4*s.ease)/1,0,1);s.yay(250,this.slotY(s,s.sel))}else{s.pts-=.1;s.slip(3,60,this.slotY(s,s.want),'ding')}
  if(s.round<2)s.wait=.28;else s.right?s.end(s.pts/3):s.fail()},
 late(s){s.right?s.end(s.pts/3):s.fail()},
 draw(s,g){
  g.fillStyle='#3d1530';g.fillRect(10,40,300,200);for(let y=52;y<240;y+=24)seg(g,10,y,310,y,'#4b1c3b',2);
  const[W,H]=within(s,186,146),free=s.res>0?smooth(cl(s.calm?1:s.ot*3,0,1)):0;at(g,148,138,0,()=>{picFrame(s,g,W,H);g.globalAlpha=.34*(1-free);g.fillStyle='#2b0a26';g.fillRect(-W/2,-H/2,W,H);g.globalAlpha=1}); // tied up in alarm threads
  if(free>=1)return;g.globalAlpha=1-free;
  const X0=48,X1=246,N=30,show=s.cut>=0;
  const stroke=(t,a,b,c,w)=>{g.beginPath();for(let k=0;k<=N;k++){const u=mix(a,b,k/N);g.lineTo(mix(X0,X1,u),this.y(s,t,u))}line(g,c,w)};
  g.lineCap='butt';const K=s.path[0].length-1;
  for(let k=0;k<K;k++)for(let q=0;q<s.n;q++){const t=k%2?s.n-1-q:q,a=k/K,b=(k+1)/K;stroke(t,a+(k?.012:0),b,INK,11);stroke(t,a,Math.min(1,b+.004),'#f3dcb4',5)}
  g.lineCap='round';if(show)stroke(s.want,0,1,s.cut==s.good?TEAL:RED,5.5);else{stroke(s.want,0,.1+.3*s.ease,INK,11);stroke(s.want,0,.1+.3*s.ease,RED,7)}
  for(let t=0;t<s.n;t++){const y=this.slotY(s,t),m=t==s.want,sh=m&&show&&s.cut!=s.good&&!s.calm?Math.sin(s.now*60)*4:0; // little bells, one of them marked
   at(g,32+sh,y,0,()=>{g.beginPath();g.moveTo(-14,8);g.quadraticCurveTo(-9,4,-9,-3);g.arc(0,-3,9,Math.PI,0);g.quadraticCurveTo(9,4,14,8);g.closePath();fill(g,m?RED:'#8d5f73');dot(g,0,11,3.6,m?CREAM:'#8d5f73');if(m)star(g,0,-1,6,CREAM)})}
  for(let k=0;k<s.n;k++){const y=this.slotY(s,k),cut=k==s.cut,on=k==s.sel&&!show;
   if(cut)at(g,X1,y,0,()=>{g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-4,14,12,14,6,26);line(g,'#e9cfa8',5)});else seg(g,X1,y,276,y,'#e9cfa8',5);
   dot(g,288,y,on?14:10,on?TEAL:'#8d5f73');dot(g,288,y,4.5,PLUM);
   if(k==s.sel){const o=show?0:.42+(s.calm?0:Math.sin(s.now*7)*.08);at(g,254,y,0,()=>{for(const q of[-1,1])at(g,0,0,q*o,()=>{rr(g,-26,-3+q,28,6,3);fill(g,'#dfe9ea');seg(g,2,0,12,0,INK,5);g.beginPath();g.arc(18,q*2,6.5,0,TAU);line(g,CORAL,4)});dot(g,0,0,3,INK)})}}
  for(let i=0;i<3;i++)dot(g,134+i*14,231,4.5,i<s.round||show&&i==s.round?TEAL:'#8d5f73');g.globalAlpha=1}};

G.swap={T:7,ctl:'hold',lines:['A perfect sock','Vase? What vase?','That is clearly a sock','Too much sock'],
 init(s){s.sand=0;s.flow=0;s.ht=0;s.idle=0;s.tilt=-.3;s.tv=0;s.k=.85+s.rnd()*.4;s.whip=.85+.3*s.ease},
 step(s,dt,i){
  const on=i.hold||i.down;s.ht=on?s.ht+dt:0;const want=on?(.24+.42*Math.min(1,s.ht/1.1))*s.k*(1-.25*s.ease):0;s.flow+=(want-s.flow)*(1-Math.exp(-dt/(on?.04:.13)));
  s.sand+=s.flow*dt;s.idle=on||s.flow>.03||s.sand<.12?0:s.idle+dt;const e=s.sand-1;
  s.tv+=((cl(e*.75,-.3,.34)-s.tilt)*60-s.tv*7)*dt;s.tilt+=s.tv*dt;s.mood=1-cl(e*3,0,1);
  if(e>.42+.2*s.ease)return s.fail(72,190);
  if(s.idle>s.whip)this.late(s)},
 late(s){const e=s.sand-1,a=Math.abs(e)*(e>0?1.2:1)*(1-.35*s.ease);if(a>.55)return s.fail(230,170);s.end(1-cl((a-.03)*2.3,0,1))},
 draw(s,g){
  g.fillStyle='#f3ddc9';g.fillRect(10,40,300,200);g.fillStyle='#ecd0b8';for(let x=10;x<310;x+=40)g.fillRect(x,40,20,168);g.fillStyle=WOOD;g.fillRect(10,208,300,32);g.fillStyle='#b9804b';g.fillRect(10,208,300,4);
  const p=MH.art&&MH.art.vaseColors?MH.art.vaseColors(s.opt.seed??0):[CORAL,CREAM,TEAL,BRASS],DR=80,T=s.tilt,cx=160,cy=86,L=88,ax=cx-Math.cos(T)*L,ay=cy+Math.sin(T)*L,bx=cx+Math.cos(T)*L,by=cy-Math.sin(T)*L,won=s.res>0,bad=s.out==='fail';
  rr(g,130,202,60,12,5);fill(g,INK);seg(g,cx,cy,cx,204,INK,11);seg(g,cx,cy,cx,204,BRASS,7);
  g.beginPath();g.arc(cx,cy,30,-Math.PI*.72,-Math.PI*.28);line(g,INK,3);seg(g,cx,cy-22,cx,cy-36,INK,8);seg(g,cx,cy-23,cx,cy-35,TEAL,5); // aim the needle at the green notch
  at(g,cx,cy,-T,()=>{seg(g,0,0,0,-28,RED,4);rr(g,-L-4,-5,L*2+8,10,5);fill(g,INK);rr(g,-L-2,-3,L*2+4,6,3);fill(g,BRASS)});dot(g,cx,cy,8,INK);dot(g,cx,cy,5,CREAM);
  const pan=(x,y)=>{seg(g,x,y,x-38,y+DR,INK,2);seg(g,x,y,x+38,y+DR,INK,2);g.beginPath();g.ellipse(x,y+DR,43,11,0,0,Math.PI);g.closePath();fill(g,INK);g.beginPath();g.ellipse(x,y+DR,40,8,0,0,Math.PI);g.closePath();fill(g,BRASS)};
  pan(ax,ay);pan(bx,by);
  const f=cl(s.sand,0,1.45),sx=ax,sy=ay+DR,wd=9+f*9,ht=22+f*18; // the sock, fattening up
  at(g,sx,sy,0,()=>{g.beginPath();g.moveTo(-wd,-ht);g.lineTo(wd,-ht);g.quadraticCurveTo(wd+5*f,-12,wd+10,-7);g.quadraticCurveTo(wd+12,0,wd+2,0);g.lineTo(-wd,0);g.quadraticCurveTo(-wd-6*f,-ht/2,-wd,-ht);line(g,INK,5);fill(g,p[0]);
   for(let i=1;i<3;i++)seg(g,-wd+1,-ht*i/3,wd-1,-ht*i/3,p[1],4);rr(g,-wd-3,-ht-6,wd*2+6,9,4);fill(g,p[2]);const o=s.sand>.8?1:.4+f*.5;eye(g,-5,-ht*.62,5.5*o+1,.5,s.flow>.05?-1:0);eye(g,7,-ht*.62,5.5*o+1,-.5,s.flow>.05?-1:0);if(won){seg(g,0,-ht-4,2,-ht-22,'#7fb069',3);star(g,2,-ht-25,9,BRASS)}});
  const vx=bad?bx+s.ot*40:bx,vy=won?by+DR-smooth(cl(s.ot*2.6,0,1))*60:bad?by+DR+s.ot*30:by+DR+2,wob=(s.calm?0:cl(s.tv*.25,-.14,.14))+(bad?s.ot*2.4:0); // the sock is for the vase: same colours, and soon the same weight
  at(g,vx,vy,wob,()=>thing(s,g,0,0,62,72));
  if(!bad){const r=s.idle/s.whip;paw(g,won?vx+30:mix(302,bx+34,cl(r*1.3,0,1)),won?vy-24:by+48,-1.1,.9);if(r>.05&&!won){g.beginPath();g.arc(bx,by+46,42,-Math.PI/2,-Math.PI/2+TAU*cl(r,0,1));line(g,TEAL,5)}}
  const pour=s.flow>.03;if(pour){seg(g,ax+4,60,ax,sy-ht,'#c98f4e',2+s.flow*11);if(!s.calm)for(let i=0;i<4;i++)dot(g,ax+Math.sin(s.now*31+i*2)*(4+i*2),64+((s.now*260+i*29)%Math.max(10,sy-ht-64)),1.6,'#c98f4e')}
  at(g,ax+22,60,pour?-.95:-.2,()=>{rr(g,-19,-15,38,30,7);fill(g,INK);rr(g,-17,-13,34,26,6);fill(g,'#8b5a86');rr(g,-21,-10,8,20,3);fill(g,CREAM);text(g,'sand',4,1,12,CREAM)})}};

G.screws={T:7,ctl:'spin',lines:['Smooth as butter','Hardly a squeak','Very squeaky indeed','EEEEEEEEK'],
 init(s){s.i=0;s.tw=0;s.heat=0;s.stuck=0;s.sq=0;s.net=0;s.top=0;s.ang=0;s.key=0;s.stub=[0,0,0,0].map(()=>.94+s.rnd()*.12);s.pa=null;s.pend=0},
 turn(s,f){if(s.stuck>0)return;s.tw+=f;s.heat+=f*1.9*s.stub[s.i]*(1-.3*s.ease);
  if(s.heat>1){s.sq++;s.heat=.5;s.tw=Math.max(0,s.tw-.15);s.stuck=.28;s.slip(2.2,112+(s.rnd()-.5)*50,90,'squeak');if(s.sq>7)return s.fail()}
  if(s.tw>=1){s.tw=0;s.i++;s.net=s.top=0;s.heat*=.5;s.yay(112,138);if(s.i>3)s.end(1-.1*s.sq-.12*cl((s.t-5.9)/1.1,0,1))}},
 step(s,dt,i){
  s.heat*=Math.exp(-1.5*dt);s.stuck-=dt;s.mood=1-s.heat;
  if(s.pend>0){const d=Math.min(s.pend,dt*2.6);s.pend-=d;s.ang+=d*5.6;this.turn(s,d);if(s.out)return} // a key press is one short twist
  const d=i.ax>.4?1:i.ax<-.4?2:i.ay>.4?3:i.ay<-.4?4:0;if(d&&d!=s.key){s.key=d;s.pend=Math.min(.3,s.pend+.2)}
  if(i.down){const x=i.p.x-112,y=i.p.y-138;if(x*x+y*y>150){const a=Math.atan2(y,x);if(s.pa!==null){const da=cl(adiff(s.pa,a),-1.2,1.2);s.net+=da;s.ang+=da;const m=Math.abs(s.net);if(m>s.top){const f=(m-s.top)/(TAU*1.2);s.top=m;this.turn(s,f)}}s.pa=a}}else s.pa=null},
 late(s){const f=(s.i+s.tw)/4;f<.2?s.fail():s.end((f-.1*s.sq)*(.6+.4*f))},
 screw(g,x,y,r,a,h,face){dot(g,x,y,r+3,INK);dot(g,x,y,r,h>.75?'#f08a78':'#d9dfe0');g.beginPath();g.arc(x,y,r*.88,Math.PI*1.1,Math.PI*1.6);line(g,'#ffffffaa',r*.08);
  at(g,x,y,a,()=>{rr(g,-r*.72,r*.16,r*1.44,r*.2,r*.08);fill(g,INK);
   if(face){for(const q of[-1,1]){const ex=q*r*.33,ey=-r*.26,er=r*(.17+.08*h);if(face>1){g.beginPath();for(let k=0;k<16;k++)g.lineTo(ex+Math.cos(k*.8)*k*er*.07,ey+Math.sin(k*.8)*k*er*.07);line(g,INK,2)}else{dot(g,ex,ey,er+1.5,INK);eye(g,ex,ey,er,0,h);if(h>.45)seg(g,ex-q*r*.18,ey-r*.32,ex+q*r*.2,ey-r*.42,INK,3)}}
    if(h>.6){g.fillStyle=CREAM;for(let k=0;k<6;k++)g.fillRect(-r*.6+k*r*.21,r*.19,r*.16,r*.14)}}})},
 draw(s,g){
  const h=cl(s.heat,0,1),jig=s.calm?0:s.stuck>0?Math.sin(s.now*70)*3:0,X=112,Y=138,won=s.res>0,sx=k=>208+k*27,cur=Math.min(3,s.i);
  g.fillStyle='#8f4f45';g.fillRect(10,40,300,200);g.fillStyle='#9d5a4f';for(let x=10;x<310;x+=40)g.fillRect(x,40,20,200);
  g.beginPath();g.moveTo(sx(cur),213);g.lineTo(X+30,Y-52);g.lineTo(X+30,Y+60);g.closePath();fill(g,'#ffffff1c'); // the big screw is this small one, seen up close
  rr(g,190,196,118,34,7);fill(g,INK);rr(g,193,199,112,28,5);fill(g,BRASS);rr(g,193,199,112,5,3);fill(g,'#f0c56a');
  for(let k=0;k<4;k++){const x=sx(k);if(k<s.i){dot(g,x,214,8,INK);g.beginPath();g.moveTo(x-6,214);g.lineTo(x-1,219);g.lineTo(x+7,208);line(g,TEAL,4)}else{if(k==s.i)dot(g,x,214,14.5,TEAL);this.screw(g,x,214,8,.5+k,0,0)}}
  thing(s,g,249,200-s.i*2.5-(won?smooth(cl(s.ot*3,0,1))*22:0)+(jig?jig*.4:0),108,134); // it is bolted down, and comes loose bit by bit
  g.beginPath();g.arc(X,Y,62,0,TAU);line(g,INK,14);g.beginPath();g.arc(X,Y,62,0,TAU);line(g,'#6d3a34',9);g.beginPath();g.arc(X,Y,62,-Math.PI/2,-Math.PI/2+TAU*(s.i>3?1:s.tw));line(g,TEAL,8);
  this.screw(g,X+jig,Y-(s.i>3?0:s.tw*4),43+s.tw*3,s.ang,h,won?2:1);
  const pa=s.ang+.9;if(s.res===null)paw(g,X+Math.cos(pa)*62,Y+Math.sin(pa)*62,(pa%TAU)-Math.PI/2,.75);
  at(g,24,138,0,()=>{rr(g,-9,-58,18,116,6);fill(g,INK);const q=h*106;rr(g,-6,53-q,12,Math.max(2,q),4);fill(g,h>.78?RED:h>.5?BRASS:TEAL);seg(g,-11,53-83,11,53-83,CREAM,2)})}};

G.glass={T:7,ctl:'round',lines:['Clean as a whistle','A tidy sort of circle','More of a potato shape','Crack!'],
 init(s){const r=s.rnd;s.f=[r()*TAU,r()*TAU];s.c=0;s.v=0;s.sn=0;s.q=0;s.cr=[];s.bad=0;s.stops=[1.5+r()*1,3.7+r()*1.1].map(a=>({a,t:.38}));s.w=TAU/5.1;s.sv=0},
 r(s,a){return 70+5*Math.sin(3*a+s.f[0])+3*Math.sin(5*a+s.f[1])},
 pt(s,a,k){const r=this.r(s,a)+(k||0);return[160+Math.cos(a-Math.PI/2)*r,142+Math.sin(a-Math.PI/2)*r]},
 step(s,dt,i){
  let w=s.t<.3?0:s.w;for(const q of s.stops)if(q.t>0&&s.sn>=q.a){q.t-=dt;w=0}s.sv+=(w-s.sv)*(1-Math.exp(-dt*9));s.sn=Math.min(TAU+.1,s.sn+s.sv*dt);
  if(i.down){const d=adiff(s.c-Math.PI/2,Math.atan2(i.p.y-142,i.p.x-160));s.v+=((d>0&&d<2.3?Math.min(3,d*14):0)-s.v)*(1-Math.exp(-dt*22))}
  else{const on=i.hold||Math.abs(i.ax)+Math.abs(i.ay)>.4;s.v+=((on?1.95:0)-s.v)*(1-Math.exp(-dt*(on?5:7)))}
  s.c=Math.min(TAU,s.c+s.v*dt);const d=s.c-s.sn,a=Math.abs(d),k=1+.6*s.ease;s.q+=dt*(1-cl((a-.13*k)/(.5*k),0,1));s.mood=1-a*1.3;s.bad-=dt;
  if(a>.58*k&&s.bad<=0){s.bad=.75;const p=this.pt(s,s.c);s.cr.push({x:p[0],y:p[1],a:s.rnd()*TAU});s.slip(d>0?2.8:2,p[0],p[1],d>0?'crack':'skreee');if(s.cr.length>6)return s.fail()}
  if(s.c>=TAU)s.end(s.q/s.t-.05*s.cr.length)},
 late(s){s.c<1.7?s.fail():s.end((s.q/s.t-.05*s.cr.length)*(s.c/TAU))},
 draw(s,g){
  g.fillStyle='#6d2438';g.fillRect(10,40,300,200);oval(g,160,214,70,12,0,'#4a1428');
  rr(g,118,194,84,20,4);fill(g,INK);rr(g,121,196.5,78,15,3);fill(g,CREAM);
  const p=this.pt(s,s.c);thing(s,g,160,198-(s.res>0?smooth(cl(s.ot*3,0,1))*8:0),104,114); // the real one, behind the glass
  g.fillStyle='#8fe3dc26';g.fillRect(10,40,300,200);g.fillStyle='#ffffff22';g.beginPath();g.moveTo(40,40);g.lineTo(84,40);g.lineTo(10,170);g.lineTo(10,96);g.fill();g.beginPath();g.moveTo(280,240);g.lineTo(298,240);g.lineTo(310,218);g.lineTo(310,188);g.fill();
  const ring=(a,b,c,w)=>{g.beginPath();for(let k=0;k<=60;k++){const q=this.pt(s,mix(a,b,k/60));g.lineTo(q[0],q[1])}line(g,c,w)};
  g.setLineDash([3,9]);ring(s.c,TAU,CREAM,4);g.setLineDash([]);if(s.c>.02){ring(0,s.c,INK,7);ring(0,s.c,'#e9fffc',4)}
  if(s.res>0){g.globalAlpha=.5;at(g,0,-s.ot*14,0,()=>ring(0,TAU,'#e9fffc',9));g.globalAlpha=1}
  for(const c of s.cr)for(let k=0;k<3;k++){const a=c.a+k*2.1;g.beginPath();g.moveTo(c.x,c.y);g.lineTo(c.x+Math.cos(a)*12,c.y+Math.sin(a)*12);g.lineTo(c.x+Math.cos(a+.5)*24,c.y+Math.sin(a+.5)*24);line(g,'#fff',2)}
  if(s.out==='fail')for(let k=0;k<9;k++){const a=k*.7;g.beginPath();g.moveTo(160,142);g.lineTo(160+Math.cos(a)*80,142+Math.sin(a)*60);g.lineTo(160+Math.cos(a+.2)*220,142+Math.sin(a+.2)*190);line(g,'#fff',2.5)}
  const n=this.pt(s,s.sn,17),st=s.sv<.3&&s.t>.4,b=s.calm?0:Math.sin(s.now*9)*1.5; // the snail sets the pace
  at(g,n[0],n[1],s.sn,()=>{g.beginPath();g.moveTo(-15,7);g.quadraticCurveTo(8,9,17+b,5);g.quadraticCurveTo(21+b,-5,15+b,-7);g.quadraticCurveTo(10,1,-15,7);line(g,INK,4);fill(g,'#ffd9a0');for(const q of[0,5]){seg(g,14+b+q,-5,15+b+q*1.4,-14,'#ffd9a0',2.4);dot(g,15+b+q*1.4,-14,2.6,INK)}dot(g,-2,-4,12,INK);dot(g,-2,-4,10,CORAL);g.beginPath();for(let k=0;k<14;k++)g.lineTo(-2+Math.cos(k*.7)*k*.58,-4+Math.sin(k*.7)*k*.58);line(g,CREAM,2.4)});
  if(st&&s.res===null){const q=this.pt(s,s.sn,-22);dot(g,q[0],q[1],10,INK);text(g,'?',q[0],q[1]+1,16,CREAM)}
  const off=Math.abs(s.c-s.sn);if(s.res===null){const q=this.pt(s,s.c,-13);paw(g,q[0],q[1],s.c,.72)}
  star(g,p[0],p[1],off<.2?9+(s.calm?0:Math.sin(s.now*20)*2):5,off<.2?TEAL:off>.45?RED:BRASS)}};

G.lullaby={T:7,ctl:'tap',lines:['Out like a light','One eye, briefly','Grumpy but horizontal','Wide awake and furious'],
 init(s){let t=1.05;s.beats=[];for(let i=0;i<7;i++){s.beats.push({t,q:null});t+=.8+s.rnd()*.14-(i==3?.1:0)}s.stir=0;s.stray=0;s.open=0;s.pat=0;s.pop=0;s.k=1+.5*s.ease},
 step(s,dt,i){
  s.open=Math.max(0,s.open-dt*1.6);s.pat=Math.max(0,s.pat-dt*5);s.pop=Math.max(0,s.pop-dt*3);const win=.27;
  if(i.act||i.tap){s.pat=1;let b=null;for(const q of s.beats)if(q.q===null&&Math.abs(q.t-s.t)<=win&&(!b||Math.abs(q.t-s.t)<Math.abs(b.t-s.t)))b=q;
   if(b){const e=Math.abs(b.t-s.t);b.q=1-.75*cl((e-.07*s.k)/(.17*s.k),0,1);s.pop=1;if(b.q>.6)s.yay(236,112);else s.open=.5}else{s.stray++;s.wake()}}
  for(const q of s.beats)if(q.q===null&&s.t>q.t+win){q.q=0;s.wake()}
  if(s.out)return;s.mood=1-s.open;
  if(s.beats[6].q!==null)this.late(s)},
 late(s){s.end(s.beats.reduce((a,b)=>a+(b.q||0),0)/7-.05*s.stray)},
 draw(s,g){
  g.fillStyle='#33204d';g.fillRect(10,40,300,200);for(const[x,y]of[[34,58],[92,54],[286,60],[196,52]])star(g,x,y,5,'#8d76ad');
  let nx=null,pv=0;for(const b of s.beats){if(b.t+.05>=s.t&&b.q===null){nx=b;break}pv=b.t}
  const from=nx?Math.max(pv+.1,nx.t-.85):0,u=nx?cl((s.t-from)/(nx.t-from),0,1):0,awake=s.out==='fail',br=s.calm?0:u*4,sq=s.pat*5;
  rr(g,14,192,204,54,8);fill(g,INK);rr(g,17,195,198,50,6);fill(g,CREAM);g.fillStyle='#e2705c';g.fillRect(17,205,198,5); // it sleeps beside the piece it guards
  oval(g,126,157+sq,58+sq,34+br-sq,0,INK);oval(g,126,157+sq,55+sq,31+br-sq,0,CORAL);oval(g,116,168+sq,30,14,0,'#f0907c');
  dot(g,166,150+sq,30,INK);dot(g,166,150+sq,27.5,CORAL);const hy=150+sq,bob=s.calm?0:u*8;
  g.beginPath();g.moveTo(140,hy-18);g.quadraticCurveTo(140,hy-34,112,hy-50+bob);g.quadraticCurveTo(150,hy-66,186,hy-20);g.closePath();line(g,INK,5);fill(g,'#8b5a86');dot(g,112,hy-49+bob,8,CREAM);seg(g,140,hy-17,188,hy-19,CREAM,8); // nightcap
  const o=awake?1:s.open;for(const[ex,r]of[[158,7],[178,7]]){if(o>.15){dot(g,ex,hy-2,r*(.6+o*.6)+1.5,INK);eye(g,ex,hy-2,r*(.6+o*.6),1,0)}else{g.beginPath();g.arc(ex,hy-4,r,.3,Math.PI-.3);line(g,INK,3)}}
  thing(s,g,60,197,82,116);
  for(const[c,w]of[[INK,9],[CORAL,5]]){g.beginPath();g.moveTo(140,186+sq*.3);g.bezierCurveTo(120,204,70,206,34,190);line(g,c,w)} // its tail lies round the foot
  at(g,164,hy+31,s.calm||!awake?0:Math.sin(s.now*50)*.3,()=>{g.beginPath();g.moveTo(-14,9);g.quadraticCurveTo(-9,5,-9,-2);g.arc(0,-2,9,Math.PI,0);g.quadraticCurveTo(9,5,14,9);g.closePath();line(g,INK,5);fill(g,awake?RED:BRASS);dot(g,0,11,4,INK)}); // the alarm bell on its collar
  if(awake){oval(g,172,hy+14,9,8,0,INK);for(let k=0;k<5;k++){const a=-1.2+k*.5,q=s.calm?20:s.ot*30;seg(g,180+Math.cos(a)*30,hy+Math.sin(a)*30,180+Math.cos(a)*(40+q),hy+Math.sin(a)*(40+q),RED,4)}}else{g.beginPath();g.arc(172,hy+11,5+u*2,0,TAU);fill(g,INK);
   const X=240,Y=116,R=36;dot(g,200,hy-4,3.5,'#bfeee9');dot(g,208,hy-13,5,'#bfeee9'); // snore bubble and the size it wants to be
   g.beginPath();g.arc(X,Y,R,0,TAU);line(g,s.pop>.1?TEAL:CREAM,s.pop>.1?6:4);const r=nx?R*(.12+.88*Math.pow(u,1.25)):0;if(r){g.globalAlpha=.75;dot(g,X,Y,r,u>.88?TEAL:'#bfeee9');g.globalAlpha=1;dot(g,X-r*.35,Y-r*.35,r*.16,'#fff')}
   text(g,'z',282,86-(s.calm?0:u*8),20,'#c9b5e6');text(g,'z',296,70-(s.calm?0:u*5),15,'#c9b5e6')}
  paw(g,112,mix(76,112,s.pat),Math.PI+.15,.95);
  s.beats.forEach((b,k)=>{const x=208+k*14;dot(g,x,226,5.5,INK);dot(g,x,226,4,b.q===null?'#8d76ad':b.q>.6?TEAL:b.q>0?BRASS:RED)})}};

G.teeth={T:7,ctl:'grid',lines:['Fits like it was stolen','Turns with a grumble','Mostly brute force','That is a butter knife'],
 init(s){const r=s.rnd;s.want=[];s.have=[];for(let i=0;i<5;i++){let w,h;do w=r()*5|0;while(i>1&&w==s.want[i-1]&&w==s.want[i-2]);do h=r()*5|0;while(h==w||Math.abs(h-w)>3);s.want.push(w);s.have.push(h)}if(s.ease>.65)s.have[4]=s.want[4];s.vis=s.have.slice();s.sel=0;s.ok=0;s.peek=0;s.jig=0;s.grab=-1},
 X:i=>50+i*38,
 step(s,dt,i){
  s.peek-=dt;for(let k=0;k<5;k++)s.vis[k]+=(s.have[k]-s.vis[k])*(1-Math.exp(-dt*26));
  if(i.dirx)s.sel=cl(s.sel+i.dirx,0,4);if(i.diry)s.have[s.sel]=cl(s.have[s.sel]-i.diry,0,4);
  let jiggle=i.act;if(i.tap){if(i.p.x>224&&i.p.y>172)jiggle=true;else if(i.p.x<224&&i.p.y>38&&i.p.y<242)s.grab=s.sel=cl(Math.round((i.p.x-50)/38),0,4)}
  if(!i.down)s.grab=-1;else if(s.grab>=0)s.have[s.grab]=cl(Math.round((200-i.p.y-9)/12),0,4);
  const n=s.have.filter((h,k)=>h==s.want[k]).length;s.mood=.5+n*.1;
  if(n==5){s.ok+=dt;if(s.ok>.16||jiggle)s.end(1-.42*cl((s.t-3.9-s.ease)/3,0,1)-.07*s.jig);return}s.ok=0;
  if(jiggle&&s.peek<=0){s.jig++;s.peek=.6;s.slip(2.2,150,150,'clunk')}}, // a wrong try is noisy, but shows which teeth are off
 late(s){const m=s.have.filter((h,k)=>h==s.want[k]).length;m<2?s.fail():s.end(.13*m-.04*s.jig)},
 draw(s,g){
  g.fillStyle='#234e57';g.fillRect(10,40,300,200);for(let i=0;i<6;i++)seg(g,10,60+i*34,310,60+i*34,'#2a5a64',3);
  const won=s.res>0,all=won&&s.have.every((h,k)=>h==s.want[k]),up=all?smooth(cl(s.ot*4,0,1))*66:0,sh=s.calm?0:s.peek>.3?Math.sin(s.now*60)*3:0,op=won?smooth(cl(s.ot*2.4-.3,0,1)):0;
  const box=()=>{rr(g,218,44,92,136,6);fill(g,INK);rr(g,222,48,84,128,4);fill(g,'#7a2c46');rr(g,222,160,84,16,3);fill(g,CREAM);thing(s,g,264,s.kind=='f'?136:164,s.kind=='f'?82:76,108); // the case and what is in it
  at(g,222,48,0,()=>{const w=84*(1-op*.86);g.fillStyle='#8fe3dc2a';g.fillRect(0,0,w,128);g.fillStyle='#ffffff30';g.beginPath();g.moveTo(w*.2,0);g.lineTo(w*.5,0);g.lineTo(0,80);g.lineTo(0,38);g.fill();rr(g,1,1,w-2,126,3);line(g,'#bfeee9',3)})}; // its door swings open
  if(!won)box();
  g.beginPath();g.moveTo(26,50);g.lineTo(218,50);g.lineTo(218,134);for(let i=4;i>=0;i--){const x=this.X(i),d=9+s.want[i]*12;g.lineTo(x+14,134);g.lineTo(x+14,134-d);g.lineTo(x-14,134-d);g.lineTo(x-14,134)}g.lineTo(26,134);g.closePath();line(g,INK,6);fill(g,'#9db4be');g.save();g.clip();g.fillStyle='#c3d5db';g.fillRect(26,50,200,6);g.restore();for(const[x,y]of[[35,62],[208,62]]){dot(g,x,y,4.5,'#5f7883');seg(g,x-2.5,y,x+2.5,y,INK,1.6)} // the lock, cut open
  at(g,sh,-up,0,()=>{
   for(let i=0;i<5;i++){const x=this.X(i),h=9+s.vis[i]*12,on=i==s.sel&&!won,right=s.have[i]==s.want[i],tell=s.peek>0||s.ease>=.5,c=won||tell&&right?TEAL:s.peek>0?RED:BRASS;
    if(on){rr(g,x-17,138,34,98,8);fill(g,'#ffffff1f');line(g,TEAL,2.5)}
    rr(g,x-13,200-h,26,h+8,3);fill(g,INK);rr(g,x-10.5,202.5-h,21,h+6,2);fill(g,c);if(on)for(const q of[-1,1]){g.beginPath();const y=q<0?193-h:223;g.moveTo(x-6,y);g.lineTo(x+6,y);g.lineTo(x,y+q*7);g.closePath();fill(g,TEAL)}}
   rr(g,26,199,216,18,7);fill(g,INK);rr(g,28,201,214,14,6);fill(g,BRASS);
   dot(g,258,210,25,INK);dot(g,258,210,22,BRASS);dot(g,258,210,11,INK);dot(g,258,210,8.5,s.peek>0?RED:'#234e57')});if(won)box()}};

G.dial={T:7,ctl:'lrspin',lines:['The safe never noticed','Click, click, close enough','You could hear that upstairs','It has gone and sulked'],
 init(s){s.a=s.rnd()*TAU;s.v=0;s.i=0;s.pts=0;s.rough=0;s.pa=null;s.ear=0;this.next(s)},
 next(s){const sg=s.rnd()<.5?-1:1;s.goal=s.a+sg*(1+s.rnd()*1.3);s.nt=0;s.dw=0},
 step(s,dt,i){
  const w=.17*(1+.7*s.ease);s.nt+=dt;
  if(i.down){const x=i.p.x-104,y=i.p.y-146;if(x*x+y*y>120){const a=Math.atan2(y,x);if(s.pa!==null)s.a+=cl(adiff(s.pa,a),-.6,.6);s.pa=a}s.v=0}
  else{s.pa=null;const k=Math.abs(i.ax)>.2?i.ax:0;s.ht=k?(s.ht||0)+dt:0;const slow=Math.abs(adiff(s.a,s.goal))<.38?.5:1;s.v+=(k*(.8+2.1*cl(s.ht/.55,0,1))*slow-s.v)*(1-Math.exp(-dt*18));s.a+=s.v*dt} // short presses are fine, long ones fast, and it drags near the spot
 
  const g=adiff(s.a,s.goal),d=Math.abs(g),near=1-Math.pow(d/Math.PI,.7);s.ear+=((d<w?1:near*.92)-s.ear)*(1-Math.exp(-dt*22));s.lean=(s.lean||0)+(cl(g*.75,-.95,.95)*(d<w?.25:1)-(s.lean||0))*(1-Math.exp(-dt*22));s.mood=.6+near*.4; // the ear leans the way to turn
  s.dw=d<w?s.dw+dt:Math.max(0,s.dw-dt*2);
  if(s.dw>.28||i.act&&d<w*1.25){s.i++;s.pts+=1-.75*cl((s.nt-1.5-.5*s.ease)/1.5,0,1);s.yay(104,146);if(s.i>2)s.end(s.pts/3-.05*s.rough);else this.next(s)}
  else if(i.act){s.rough++;s.slip(2.2,104,146,'clunk')}},
 late(s){s.i?s.end(s.pts/3-.05*s.rough):s.fail()},
 draw(s,g){
  const won=s.res>0,op=won?smooth(cl((s.calm?1:s.ot)*2.6,0,1)):0; // the safe with its three lamps and brass dial, and the jewel behind a little window
  g.fillStyle='#4d8b96';g.fillRect(10,40,300,200);rr(g,18,48,284,184,12);fill(g,'#69a9b1');line(g,'#356a74',5);for(const[x,y]of[[30,60],[30,220]])dot(g,x,y,4.5,'#d9a441');
  for(let i=0;i<3;i++){dot(g,80+i*24,64,8,INK);dot(g,80+i*24,64,5.5,i<s.i?TEAL:'#7a4a54')}
  dot(g,270,86,30,INK);dot(g,270,86,27,BRASS);dot(g,270,86,22,'#3a1230');if(!won)thing(s,g,270,105-(s.calm?0:Math.sin(s.now*3)*1.2),30,38);g.beginPath();g.arc(270,86,17,3.5,4.6);line(g,'#ffffff66',4);
  const X=104,Y=146,hot=s.ear>.93;dot(g,X,Y+3,67,INK);dot(g,X,Y,64,hot?TEAL:BRASS);dot(g,X,Y,56,'#fff3dc');
  at(g,X,Y,s.a,()=>{for(let i=0;i<24;i++){const a=i*TAU/24,r=i%6?46:41;seg(g,Math.cos(a)*r,Math.sin(a)*r,Math.cos(a)*52,Math.sin(a)*52,i%6?'#b98f88':INK,i%6?2:4)}dot(g,0,0,31,INK);dot(g,0,0,28,'#8d2f5c');rr(g,-8,-27,16,54,6);fill(g,INK);rr(g,-5.5,-24.5,11,49,4);fill(g,'#c25a8b');dot(g,0,-17,4.5,RED)});
  if(s.res===null&&Math.abs(s.lean||0)>.12){const q=Math.sign(s.lean),a=-Math.PI/2+q*.55;g.globalAlpha=cl(Math.abs(s.lean)*2,.35,1);g.beginPath();q>0?g.arc(X,Y,74,-Math.PI/2-.35,a):g.arc(X,Y,74,a,-Math.PI/2+.35);line(g,INK,9);line(g,'#fff',5);at(g,X+Math.cos(a)*74,Y+Math.sin(a)*74,a+q*Math.PI/2,()=>{g.beginPath();g.moveTo(13,0);g.lineTo(-3,-9);g.lineTo(-3,9);g.closePath();line(g,INK,4);fill(g,'#fff')});g.globalAlpha=1} // the same way as the ear leans
  if(s.dw>0&&s.res===null){g.beginPath();g.arc(X,Y,60,-Math.PI/2,-Math.PI/2+TAU*cl(s.dw/.28,0,1));line(g,CREAM,6)}
  // your own ear, listening
  const e=cl(s.ear,0,1),sway=s.calm?0:hot?Math.sin(s.now*45)*.03:Math.sin(s.now*3)*.03;
  if(s.res===null&&!hot)at(g,232,206,0,()=>{g.beginPath();g.ellipse(0,-46,17,52,0,0,TAU);g.setLineDash([5,7]);line(g,'#fff',3);g.setLineDash([])}); // where the ear wants to be
  const ear=(x,r,k)=>at(g,x,206,r,()=>{oval(g,0,-46*k,16,52*k,0,INK);oval(g,0,-46*k,13.5,49*k,0,CREAM);oval(g,0,-44*k,7,37*k,0,hot?TEAL:PINK)});ear(262,.45+.5*(1-e)+(s.lean||0)*.3,.55);ear(232,(s.lean||0)+sway,1);
  oval(g,250,234,50,42,0,INK);oval(g,250,234,47,39,0,CREAM);for(const x of[234,264]){g.beginPath();g.arc(x,218,6,.2,Math.PI-.2);line(g,INK,3)}oval(g,249,229,5,3.5,0,PINK);
  if(hot&&s.res===null)for(const q of[-1,1]){g.beginPath();g.arc(232,150,30,q<0?Math.PI*.8:-.6,q<0?Math.PI*1.2:.6);line(g,CREAM,4)}
  if(op>0){g.globalAlpha=op;rr(g,40,56,130,176,10);fill(g,INK);rr(g,44,60,122,168,8);fill(g,'#3a1230');rr(g,52,198,106,22,8);fill(g,CORAL);thing(s,g,105,206-op*8,84,112);g.globalAlpha=1}}}; // open: there it is


// copycat: remember five colours, paint them back on, press Done, then stop the picture swinging. The card shows MH.art.fake itself, so the wall gets the very same picture.
const STUB=seed=>{const r=rng(hash('copy'+seed)),J=v=>v+(r()-.5)*.08,pots=['#2fa7a0','#e2705c','#f3c44f','#5b3a78'];for(let i=3;i;i--){const j=r()*(i+1)|0;[pots[i],pots[j]]=[pots[j],pots[i]]}
 const blob=(x,y,a,b,n)=>Array.from({length:n},(_,i)=>[x+Math.cos(i*TAU/n)*a,y+Math.sin(i*TAU/n)*b]),h=J(.58),x=J(.68);
 return{shapes:[[[0,0],[1,0],[1,h],[0,h]],[[0,h],[1,h],[1,1],[0,1]],blob(J(.27),J(.25),.13,.17,18),[[x-.24,h+.1],[x,.18],[x+.24,h+.1]],blob(J(.32),J(.78),.2,.13,18)],colors:[0,1,2,3,2].map((k,i)=>pots[i==4?r()*2|0?2:3:k]),pots}};
function copyOf(opt){let o=null;const p=opt.palette;try{o=opt.shapes&&!Array.isArray(opt.shapes)?opt.shapes:opt.shapes?{shapes:opt.shapes,colors:opt.colors||p&&p.colors,pots:opt.pots||p&&(p.pots||p),bg:p&&p.bg}:MH.art&&MH.art.copyShapes&&MH.art.copyShapes(opt.seed??0)}catch(e){}
 const ok=o&&[[o.shapes,5],[o.colors,5],[o.pots,4]].every(([a,n])=>Array.isArray(a)&&a.length>=n)&&o.colors.slice(0,5).every(c=>o.pots.slice(0,4).includes(c));return ok?o:STUB(opt.seed??0)}
const CX=160,CY=109,CW=146,CH=132;
const onSeg=(x,y,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=cl(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1),0,1),X=a[0]+dx*t,Y=a[1]+dy*t;return[X,Y,Math.hypot(x-X,y-Y)]};
function shapeAt(sh){ // tolerant of points, flat numbers, {pts} or an SVG path string, all in 0..1 space
 if(sh&&!Array.isArray(sh)&&typeof sh=='object')sh=sh.pts||sh.points||sh.path||sh.d||[];
 if(typeof sh=='string'){const p=new Path2D(),m=new DOMMatrix([CW,0,0,CH,-CW/2,-CH/2]);p.addPath(new Path2D(sh),m);return{p,x:0,y:0}}
 let a=sh;if(typeof a[0]=='number'){a=[];for(let i=0;i+1<sh.length;i+=2)a.push([sh[i],sh[i+1]])}a=a.map(q=>[((q.x??q[0])-.5)*CW,((q.y??q[1])-.5)*CH]);
 const xs=a.map(q=>q[0]),ys=a.map(q=>q[1]),x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2;return{a,x,y,r:Math.hypot(Math.max(...xs)-x,Math.max(...ys)-y)}}
const DRAFTS=new Map(),keep=(id,v)=>{DRAFTS.delete(id);if(v){if(DRAFTS.size>23)DRAFTS.delete(DRAFTS.keys().next().value);DRAFTS.set(id,v)}}; // unfinished work by game and seed
const button=(g,x,y,w,h,label,on,size)=>{rr(g,x,y+3,w,h,11);fill(g,'#0c5a55');rr(g,x,y+(on?3:0),w,h,11);fill(g,TEAL);text(g,label,x+w/2,y+h/2+1+(on?3:0),size||18,INK)};
const inPoly=(a,x,y)=>{let o=false;for(let i=0,j=a.length-1;i<a.length;j=i++){const[p,q]=a[i],[u,v]=a[j];if(q>y!==v>y&&x<(u-p)*(y-q)/(v-q)+p)o=!o}return o};
G.copycat={T:Infinity,ctl:'pots',lines:['Better than the original','They will never know','Bold. Very bold.','Still a blank canvas'],
 init(s){const o=copyOf(s.opt),A=MH.art&&MH.art.drawing,id='copycat'+(s.opt.seed??0),old=DRAFTS.get(id);s.id2=id;s.colors=o.colors.slice(0,5);s.pots=o.pots.slice(0,4);const a=A?MH.art.aspect(s.opt.seed??0):CW/CH;s.H=Math.min(116,204/a);s.W=s.H*a;
  s.sh=(A?A.shapes(s.opt.seed??0):o.shapes.slice(0,5).map(q=>Array.isArray(q)&&Array.isArray(q[0])?q:[[0,0],[1,0],[1,1]])).map(q=>q.map(p=>[(p[0]-.5)*s.W,(p[1]-.5)*s.H]));
  s.mid=s.sh.map((a,k)=>{let b=null,d=-1;for(let i=1;i<12;i++)for(let j=1;j<12;j++){const x=(i/12-.5)*s.W,y=(j/12-.5)*s.H;if(this.top(s,x,y)!=k)continue;let m=1e9;for(let l=0;l<a.length;l++)m=Math.min(m,onSeg(x,y,a[l],a[(l+1)%a.length])[2]);if(m>d){d=m;b=[x,y]}}return b||[a.reduce((n,p)=>n+p[0],0)/a.length,a.reduce((n,p)=>n+p[1],0)/a.length]}); // where to dab: well inside what can be seen of it
  s.picks=old||[null,null,null,null,null];s.at=9;s.was=null;s.sel=0;s.ph='look';s.pt2=0;s.lt=0;s.th=0;s.potk=[0,0,0,0];s.A=.4*(1-.35*s.ease);s.w=4.3-.8*s.ease;s.n=this.next(s,-1);s.hint='Remember the colours, then tap';s.extra={picks:s.picks,tilt:0}},
 top(s,x,y){for(let k=4;k>=0;k--)if(inPoly(s.sh[k],x,y))return k;return -1},
 next(s,k){for(let i=1;i<6;i++){const j=(k+i+5)%5;if(!s.picks[j])return j}return 5}, // the next bit without paint, 5 = none left
 leave(s){keep(s.id2,s.picks.some(Boolean)&&s.res===null?s.picks:null)},
 say(s){s.hint=s.n>4?'Happy? Press Done':'Which colour was the glowing bit?'},
 step(s,dt,i){
  s.pt2+=dt;s.at+=dt;for(let k=0;k<4;k++)s.potk[k]=Math.max(0,s.potk[k]-dt*5);
  if(s.ph=='look'){if(s.pt2>.35&&(i.act||i.tap||i.num||i.done||i.dirx||i.diry)){s.ph='paint';s.pt2=s.lt=0;this.say(s)}return}
  if(s.ph=='paint'){
   s.lt+=dt;if(i.dirx)s.sel=(s.sel+i.dirx+4)%4;if(i.diry){s.n=s.n>4?(i.diry>0?0:4):(s.n+i.diry+5)%5;this.say(s)}let go=i.act,done=i.done;if(i.num>=1&&i.num<=4){s.sel=(i.num|0)-1;go=true}
   if(i.p&&(i.moved||i.tap)){const{x,y}=i.p;if(y>176&&y<228){s.sel=cl((x-12)/74|0,0,3);if(i.tap)go=true}else if(i.tap&&y>=228&&x>62&&x<310)done=true;
    else if(i.tap&&Math.abs(x-CX)<s.W/2&&Math.abs(y-CY)<s.H/2){const k=this.top(s,x-CX,y-CY);if(k>=0){s.n=k;this.say(s)}}}
   if(done){if(!s.picks.some(Boolean)){s.hint='Paint something first';return}s.ph='swing';s.pt2=0;s.hint='Tap when it hangs straight';if(s.picks.some((c,k)=>c!=s.colors[k]))s.slip(1.6,CX,CY,'blorp');return}
   if(go&&s.lt>.09&&s.n<5){const k=s.n;s.was=s.picks.slice();s.picks[k]=s.pots[s.sel];s.dab=k;s.at=0;s.potk[s.sel]=1;s.lt=0;s.yay(CX+s.mid[k][0],CY+s.mid[k][1]);s.n=this.next(s,k);this.say(s)}return}
  s.th=s.A*Math.cos(s.w*s.pt2)*(.6+.4*Math.exp(-.3*s.pt2)); // it goes on swinging until somebody stops it
  if((i.act||i.tap||i.num||i.done)&&s.pt2>.3)this.late(s)},
 late(s){s.extra.tilt=s.th;const h=s.picks.filter((c,k)=>c==s.colors[k]).length/5,st=1-cl((Math.abs(s.th)-.035-.03*s.ease)/.3,0,1);keep(s.id2,null);s.end(.8*h+.2*st*h)},
 pic(s,g,picks){const F=MH.art&&MH.art.fake;if(!F){g.fillStyle='#f4ead9';g.fillRect(-s.W/2,-s.H/2,s.W,s.H);s.sh.forEach((a,k)=>{g.beginPath();for(const q of a)g.lineTo(q[0],q[1]);g.closePath();fill(g,picks[k]||'#cfc6bd')});return}
  const m=g.getTransform?g.getTransform():{a:1,b:0},k=s.px||(s.px=cl(Math.hypot(m.a,m.b)*1.1,1,3));g.drawImage(F(s.opt.seed??0,1,picks,s.W*k,s.H*k),-s.W/2,-s.H/2,s.W,s.H)},
 draw(s,g){
  const look=s.ph=='look',sw=s.ph=='swing',{W,H}=s;
  g.fillStyle=CORAL;g.fillRect(10,40,300,200);for(let x=24;x<310;x+=28){g.fillStyle='#e87d68';g.fillRect(x,40,12,200)}
  const proud=s.res>0&&Math.abs(s.th)<.1&&!s.calm?Math.exp(-s.ot*5)*Math.sin(s.ot*30):0; // hangs straight: a proud little wobble
  dot(g,CX,46,5,INK);dot(g,CX,45,3.6,BRASS);
  at(g,CX,46,s.th+proud*.07,()=>{g.translate(0,CY-46+(sw?6:0));g.scale(1+proud*.06,1-proud*.06);
   if(sw){seg(g,-W*.34,-H/2-6,0,-69,INK,2.5);seg(g,W*.34,-H/2-6,0,-69,INK,2.5)}
   rr(g,-W/2-9,-H/2-7,W+18,H+14,6);fill(g,INK);rr(g,-W/2-7,-H/2-5,W+14,H+10,5);fill(g,BRASS);
   const u=s.calm?1:cl(s.at/.18,0,1),path=k=>{g.beginPath();for(const q of s.sh[k])g.lineTo(q[0],q[1]);g.closePath()};
   if(look)this.pic(s,g,s.colors);else if(u<1&&s.was){this.pic(s,g,s.was);g.save();g.beginPath();g.arc(s.mid[s.dab][0],s.mid[s.dab][1],Math.hypot(W,H)*u,0,TAU);g.clip();this.pic(s,g,s.picks);g.restore()}else this.pic(s,g,s.picks);
   if(s.ph!='paint')return;g.save();g.beginPath();g.rect(-W/2,-H/2,W,H);g.clip();
   if(s.ease>=.5)for(let k=0;k<5;k++)if(!s.picks[k]){g.globalAlpha=.22;path(k);fill(g,s.colors[k]);g.globalAlpha=1}
   if(s.n<5){const w=s.calm?0:Math.sin(s.now*7);path(s.n);line(g,INK,7.5+w);path(s.n);line(g,TEAL,4.5+w)}
   g.restore();if(s.n<5){const[x,y]=s.mid[s.n];dot(g,x,y,11,INK);dot(g,x,y,8.8,TEAL);text(g,s.picks[s.n]?'✓':'?',x,y+1,14,INK)}
  });
  if(sw){const on=Math.abs(s.th)<.06;seg(g,CX,196,CX,208,on?TEAL:CREAM,5);g.beginPath();g.arc(CX,46,158,Math.PI/2-.36,Math.PI/2+.36);line(g,'#2b0a1688',4);const a=Math.PI/2+s.th;dot(g,CX+Math.cos(a)*158,46+Math.sin(a)*158,8,INK);dot(g,CX+Math.cos(a)*158,46+Math.sin(a)*158,5.5,on?TEAL:BRASS);return}
  for(let k=0;k<4;k++){const x=49+k*74,on=k==s.sel&&!look,q=s.calm?0:s.potk[k],y=204-(on?3:0)+q*5; // four pots, lids off
   if(on){rr(g,x-35,y-25,70,54,12);fill(g,TEAL)}rr(g,x-31,y-19,62,45,9);fill(g,INK);rr(g,x-28,y-16,56,39,7);fill(g,look?'#8d7f76':s.pots[k]);oval(g,x,y-16,29,7,0,INK);oval(g,x,y-16,26,5,0,look?'#a4968c':s.pots[k]);oval(g,x-8,y-17,9,1.8,0,'#ffffff66');
   if(look)text(g,'?',x,y+5,18,CREAM);else if(!s.touch){rr(g,x-10,y-4,20,20,6);fill(g,CREAM);text(g,k+1,x,y+6.5,15,INK)}}},
 foot(s,g){if(s.ph=='paint')button(g,66,234,240,33,s.touch?'Done':'Done (Enter)',false,18);else if(s.ph=='look')text(g,'Look as long as you like',182,256,16,CREAM)}};

// ---------- the photo, the sketch and the swap: started by id, never chosen by pick() ----------
const DRIP=s=>s.src.map(shapeAt);
const ghosts=(g,b,dx,dy,f)=>{for(let i=0;i<6;i++){const a=i*2.4;g.save();g.globalAlpha=i?.3:.55;g.translate(Math.cos(a)*b*8+dx*(i-2.5)/2.5,Math.sin(a)*b*8+dy*(i-2.5)/2.5);f();g.restore()}}; // out of focus without canvas filters: a few see-through copies
function picture(g,P,cols,bg,b,dx,dy,s){ // the painting itself, CW by CH around 0,0
 g.save();const w=s.PW,h=s.PH;g.beginPath();g.rect(-w/2,-h/2,w,h);g.clip();g.fillStyle=bg;g.fillRect(-w/2,-h/2,w,h);
 if(MH.art&&MH.art.paint){const k=sharp(s,g),c=MH.art.paint(s.opt.seed??0,Math.round(s.PW*k),Math.round(s.PH*k)),f=()=>g.drawImage(c,-s.PW/2,-s.PH/2,s.PW,s.PH);f();if(b)ghosts(g,b,dx,dy,f);g.restore();return}
 P.forEach((p,k)=>{const f=()=>{let q=p.p;if(!q){g.beginPath();for(const a of p.a)g.lineTo(a[0],a[1]);g.closePath()}g.fillStyle=cols[k];q?g.fill(q):g.fill();if(!b){g.strokeStyle='#2b0a1655';g.lineWidth=1.5;q?g.stroke(q):g.stroke()}};b?ghosts(g,b,dx,dy,f):f()});g.restore()}
function framed(g,P,cols,bg,b,dx,dy,s){b=b>.04?b:0;dx=dx||0;dy=dy||0;[s.PW,s.PH]=within(s,168,CH);const box=(m,r,c)=>{rr(g,-s.PW/2-m-2,-s.PH/2-m,s.PW+m*2+4,s.PH+m*2,r);fill(g,c)};
 if(b)ghosts(g,b,dx,dy,()=>box(8,6,BRASS));else{box(9,6,INK);box(7,5,BRASS);box(2,2,'#8a5d18')}picture(g,P,cols,bg,b,dx,dy,s)}
// Things that rarely change (key says when) are painted once into a spare canvas. Without a page they are simply drawn again.
function still(s,g,id,key,x,y,w,h,f){if(typeof document=='undefined'||!g.getTransform)return f(g);const m=g.getTransform(),k=Math.min(3,Math.max(.5,Math.hypot(m.a,m.b)));const all=s.still||(s.still={});let c=all[id];if(!c||c.key!==key||c.k<k*.7||c.k>k*1.5){c=c||(all[id]=document.createElement('canvas'));c.key=key;c.k=k;c.width=Math.ceil(w*k);c.height=Math.ceil(h*k);const q=c.getContext('2d',{willReadFrequently:true});q.scale(k,k);q.translate(-x,-y);q.lineJoin=q.lineCap='round';f(q)}g.drawImage(c,x,y,w,h)}
const load=s=>{let o=copyOf(s.opt);if(o.shapes.slice(0,5).some(q=>typeof q=='string'||!Array.isArray(q)&&typeof(q.path||q.d)=='string'))o=STUB(s.opt.seed??0);s.bg=o.bg||'#f4ead9';s.src=o.shapes.slice(0,5);s.colors=o.colors.slice(0,5);s.pots=o.pots.slice(0,4)};

G.snap={thumb(s,g){at(g,310-(s.calm?1:smooth(cl(s.ot*5,0,1)))*105,122,-.35,()=>{oval(g,30,0,130,64,0,INK);oval(g,30,0,127,61,0,'#f0b3a6');for(let i=0;i<4;i++){g.beginPath();g.ellipse(-24,0,62-i*15,44-i*11,0,.5,TAU-.5);line(g,'#d98f84',4)}})},
 T:2.7,ctl:'tap',outro:.8,lines:['One for the album','Good enough to copy','Very artistic. Very blurry.','A lovely photo of your thumb'],
 init(s){load(s);const r=s.rnd,e=1-.35*s.ease;s.P=.8+.2*s.ease;s.t1=.45+r()*.14;s.sx=(r()<.5?-1:1)*114*e;s.sy=(r()<.5?-1:1)*64*e;s.ph=r()*TAU;s.ux=s.uy=0;s.aim=null;s.shot=null;s.vx=s.vy=0;const q=this.pose(s);s.x=q.x;s.y=q.y;s.r=q.r},
 pose(s){const a=Math.PI*(s.t-s.t1)/s.P,q=Math.sin(a),f=Math.sign(q)*Math.abs(q)**2.2;return{x:s.sx*f+Math.sin(s.t*13+s.ph)*1.6+s.ux,y:s.sy*f*Math.cos(a*.5+.4)+Math.sin(s.t*11)*1.6+s.uy,r:f*.13}}, // sweeps past, hovers, sweeps past again
 step(s,dt,i){
  if(i.down){if(i.tap)s.aim={x:s.x,y:s.y,r:s.r,vx:s.vx,vy:s.vy,t:0,px:i.p.x,py:i.p.y,lx:i.p.x,ly:i.p.y,far:0};const a=s.aim;if(a){a.t+=dt;s.ux=cl(s.ux+i.p.x-a.lx,-110,110);s.uy=cl(s.uy+i.p.y-a.ly,-80,80);a.lx=i.p.x;a.ly=i.p.y;a.far=Math.max(a.far,Math.hypot(a.lx-a.px,a.ly-a.py))}}
  s.ux=cl(s.ux+i.ax*95*dt,-110,110);s.uy=cl(s.uy+i.ay*95*dt,-80,80);
  const q=this.pose(s),k=1-Math.exp(-dt*30);s.vx+=((q.x-s.x)/dt-s.vx)*k;s.vy+=((q.y-s.y)/dt-s.vy)*k;s.x=q.x;s.y=q.y;s.r=q.r;s.mood=1-Math.hypot(s.x,s.y)/90;
  if(i.act)this.shoot(s,s);else if(s.aim&&!i.down)this.shoot(s,s.aim.t<.22&&s.aim.far<7?s.aim:s)}, // a tap counts from the touch, a drag from letting go
 shoot(s,q){const e=Math.hypot(q.x,q.y),blur=cl((Math.hypot(q.vx,q.vy)-70)/(260+120*s.ease),0,1),crop=cl((e-5-7*s.ease)/38,0,1);s.shot={x:q.x,y:q.y,r:q.r,vx:q.vx,vy:q.vy,blur};
  if(e>62+10*s.ease)return s.fail();const v=.68*(1-crop)+.32*(1-blur)*(1-.6*crop);s.extra={photo:cl(v,.05,1)};s.end(v)},
 late(s){s.aim?this.shoot(s,s):s.fail()},
 draw(s,g){
  const q=s.shot||s,P=s.shp||(s.shp=DRIP(s)),e=Math.hypot(s.x,s.y),on=!s.shot&&e<13+6*s.ease,scene=()=>{
   at(g,160+q.x,138+q.y,q.r,()=>{g.fillStyle=CORAL;g.fillRect(-330,-250,660,500);g.fillStyle='#e87d68';for(let x=-322;x<330;x+=28)g.fillRect(x,-250,12,500);g.fillStyle='#8f4f45';g.fillRect(-330,112,660,150);g.fillStyle=CREAM;g.fillRect(-330,108,660,7);
    for(const x of[-205,205]){rr(g,x-44,-50,88,96,5);fill(g,INK);rr(g,x-41,-47,82,90,4);fill(g,BRASS);rr(g,x-32,-38,64,72,2);fill(g,x<0?TEAL:'#8b5a86');eye(g,x-9,-8,7,-x/200,0);eye(g,x+9,-8,7,-x/200,0)}
    g.save();g.scale(.82,.82);framed(g,P,s.colors,s.bg,q.blur,q.blur?q.vx*.05:0,q.blur?q.vy*.05:0,s);g.restore();rr(g,-20,76,40,14,3);fill(g,CREAM);seg(g,-13,81,13,81,INK,1.5);seg(g,-13,85,6,85,INK,1.5)});
   for(const[x,c]of[[66,'#8d5f73'],[262,'#5b6f8c']]){const X=x+q.x*1.35;for(const k of[-1,1])at(g,X+k*9,246+q.y*1.2,k*.16,()=>{oval(g,0,-22,6.5,22,0,c)});dot(g,X,250+q.y*1.2,20,c)}}; // other visitors' ears
  scene();
  if(s.shot){g.strokeStyle=CREAM;g.lineWidth=18;g.strokeRect(14,44,292,192);
   if(s.out==='fail')this.thumb(s,g)
   const f=1-s.ot*4;if(f>0){g.globalAlpha=f*(s.calm?.35:.9);g.fillStyle='#fff';g.fillRect(10,40,300,200);g.globalAlpha=1}return}
  if(s.out==='fail')return this.thumb(s,g)
  const c=on?TEAL:CREAM,w=78,h=70;for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,1]])for(const[k,wd]of[[INK,10],[c,6]]){g.beginPath();g.moveTo(160+a*w,138+b*(h-24));g.lineTo(160+a*w,138+b*h);g.lineTo(160+a*(w-24),138+b*h);line(g,k,wd)}
  dot(g,160,138,3,c);rr(g,18,48,34,16,4);fill(g,INK);rr(g,20.5,50.5,29*.3,11,2);fill(g,RED);rr(g,52,53,3,6,1);fill(g,INK); // the battery is nearly flat, of course
  const p=s.aim?16:19;dot(g,286,138,24,INK);dot(g,286,138,21,CREAM);dot(g,286,138,p,on?TEAL:RED)}};

// sketch: a real drawing board without any clock. What is on the paper is a list of strokes; MH.art.drawing turns it into the string that the wall draws again, stroke for stroke.
// The board itself is drawn by the same code from the same whole numbers, so what you see is what will hang.
let LAST=null; // LAST: the newest finished drawing {seed,draw,picks,tilt}, for a 'cut' that was not given one
const thin=(a,tol)=>{let m=0,k=0;for(let i=1;i<a.length-1;i++){const d=onSeg(a[i][0],a[i][1],a[0],a[a.length-1])[2];if(d>m){m=d;k=i}}return m>tol?thin(a.slice(0,k+1),tol).slice(0,-1).concat(thin(a.slice(k),tol)):[a[0],a[a.length-1]]};
function lay(r,a){ // three ways to share the card; the one with the biggest paper wins. a = shape of the paper
 const q=8,x0=r.x+10,y0=r.y+10,W=r.w-20,H=r.h-20,fit=(w,h)=>w/h>a?[h*a,h]:[w,w/a],all=[];
 const row=(L,y,h,list)=>{const fx=list.reduce((n,b)=>n+(b[1]||0),0)+q*(list.length-1),fl=list.reduce((n,b)=>n+(b[2]||0),0);let x=x0;for(const[id,w,f]of list){const z=(w||0)+(f?Math.max(0,W-fx)*f/fl:0);L[id]={x,y,w:z,h};x+=z+q}};
 const pots=w=>[0,1,2,3,4].map(k=>['pot'+k,w,1]),pens=w=>[0,1,2].map(k=>['pen'+k,w]);
 const foot=(L,y)=>W>=700?row(L,y,56,[...pots(52),...pens(52),['undo',84],['done',120,4]]):(row(L,y,50,pots(0)),row(L,y+50+q,50,[...pens(44),['undo',64],['done',0,1]])),fh=W>=700?56:100+q;
 {const L={},lw=cl(W*.17,88,190),rw=cl(W*.16,96,150),ph=Math.min(lw/a,H-3*(44+q)),b=Math.min(54,(H-ph-3*q)/3);L.photo={x:x0+(lw-ph*a)/2,y:y0,w:ph*a,h:ph};for(let k=0;k<3;k++)L['pen'+k]={x:x0,y:y0+H-(3-k)*b-(2-k)*q,w:lw,h:b}; // photo and brushes left, pots and buttons right
  const c=(rw-q)/2,d=cl(H-3*(58+q),48,78),h=Math.min(58,(H-d-3*q)/3);['pot0','pot1','pot2','pot3','pot4','undo'].forEach((id,k)=>L[id]={x:x0+W-rw+(k%2)*(c+q),y:y0+(k>>1)*(h+q),w:c,h});L.done={x:x0+W-rw,y:y0+H-d,w:rw,h:d};const[w,z]=fit(W-lw-rw-28,H);L.paper={x:x0+lw+14+(W-lw-rw-28-w)/2,y:y0+(H-z)/2,w,h:z};if(h>=40&&w>80)all.push(L)}
 {const L={};let t=Math.min(cl(H*.2,60,120),W*.6/a);const[w,z]=fit(W,H-fh-t-2*q-4);t=Math.max(t,Math.min(W*.6/a,H-fh-2*q-4-z)); // room to spare goes to the photo
  L.photo={x:x0,y:y0,w:t*a,h:t};const y=y0+t+q+2+(H-fh-t-2*q-4-z)/2;L.paper={x:x0+(W-w)/2,y,w,h:z};foot(L,y0+H-fh);if(W-t*a>90)L.critic={x:x0+t*a+(W-t*a)/2,y:y0+t*.55,k:Math.min(1.3,t/60)};all.push(L)} // photo on top
 {const L={},c=cl(W*.34,84,230),h=H-fh-q-4,[w,z]=fit(W-c-12,h),ph=Math.min(c/a,h),s=(W-w-ph*a-12)/2;L.paper={x:x0+s,y:y0+(h-z)/2,w,h:z};L.photo={x:x0+s+w+12,y:L.paper.y,w:ph*a,h:ph};foot(L,y0+H-fh);if(z-ph>64)L.critic={x:L.photo.x+ph*a/2,y:L.photo.y+ph+42,k:Math.min(1.1,ph*a/76)};all.push(L)} // photo beside it
 return all.reduce((m,L)=>L.paper.w*L.paper.h>m.paper.w*m.paper.h?L:m)}
const has=(b,x,y,m)=>!!b&&x>=b.x-m&&x<=b.x+b.w+m&&y>=b.y-m&&y<=b.y+b.h+m;
G.sketch={T:Infinity,big:true,outro:1.3,lines:['Frankly, an improvement','It has a certain something','Bold use of wobble','A very white painting'],
 init(s){const A=s.A=MH.art.drawing,seed=s.seed=s.opt.seed??0;load(s);s.b=Number.isFinite(s.opt.photo)?1-cl(s.opt.photo,0,1):0;s.a=MH.art.aspect(seed);[s.X,s.Y]=A.paper(seed);s.cols=A.inks(seed);s.sh=A.shapes(seed);
  s.list=DRAFTS.get('sketch'+seed)||A.decode(s.opt.draw);s.enc=A.encode(s.list);s.full=false;s.gen=0;s.live=null;s.c=Math.max(0,s.pots.indexOf(s.colors.find(c=>parseInt(c.slice(5),16)<190)));s.pen=2;s.grab='';s.arm=s.armH=false;s.kx=s.X/2;s.ky=s.Y/2;s.kt=0;s.keys=false;s.zoom=false;this.tell(s,s.list.length?'Welcome back. Carry on':'Copy the photo. Take your time')},
 tell(s,t){s.note=t;s.nt=3.5},
 R:s=>s.A.BRUSH[s.pen]/2,
 // the raw line of the finger becomes a few whole numbers: fewer points, the same line
 fit(s,l){const t=thin(l.raw,[.3,.42,.6][l.b]),pts=[];for(const[x,y]of t){const p=[cl(Math.round(x/s.X*511),0,511),cl(Math.round(y/s.Y*511),0,511)],q=pts[pts.length-1];if(!q||q[0]!=p[0]||q[1]!=p[1])pts.push(p)}return{c:l.c,b:l.b,pts,j:l.j}},
 room(s,st){return s.enc.length+s.A.encode([st]).length<=s.A.MAX},
 stuffed(s){s.full=true;this.tell(s,'The paper is full. Press Done, or Undo')},
 add(s,x,y){x=cl(x,0,s.X);y=cl(y,0,s.Y);let l=s.live;if(!l){if(s.full)return this.stuffed(s);s.live={c:s.c,b:s.pen,raw:[[x,y]],j:0};s.nt=0;return}
  const p=l.raw[l.raw.length-1];if(Math.hypot(x-p[0],y-p[1])<.45)return;l.raw.push([x,y]);
  if(l.raw.length%10==0&&!this.room(s,this.fit(s,l)))return this.lift(s);
  if(l.raw.length>=240){this.lift(s);if(!s.full)s.live={c:l.c,b:l.b,raw:[[x,y]],j:1}}}, // very long lines are kept in pieces, Undo takes them back together
 lift(s){const l=s.live;s.live=null;if(!l)return;const st=this.fit(s,l);while(st.pts.length>1&&!this.room(s,st)){st.pts.pop();this.stuffed(s)}
  if(this.room(s,st)){s.list.push(st);s.enc+=s.A.encode([st])}else this.stuffed(s);this.leave(s)},
 undo(s){let j=1;if(s.live){j=s.live.j;s.live=null}while(j&&s.list.length)j=s.list.pop().j;s.enc=s.A.encode(s.list);s.full=false;s.gen++;s.nt=0;s.sfx('click');this.leave(s)},
 leave(s){if(s.live&&s.res===null)return this.lift(s);keep('sketch'+s.seed,s.res===null&&s.list.length?s.list:null)},
 done(s){this.lift(s);if(!s.list.length)return this.tell(s,'Still white. Draw something first');const J=s.A.judge(s.seed,s.enc),v=cl(J.score,.05,1);s.extra={draw:s.enc,picks:J.picks,tilt:+((s.rnd()<.5?-1:1)*(1-v)*.12).toFixed(3)};LAST={seed:s.seed,...s.extra};s.end(v);keep('sketch'+s.seed,null)},
 press(s,id){const k=+id[3];if(id=='undo')this.undo(s);else if(id=='pot'+k){s.c=k;s.sfx('click')}else if(id=='pen'+k){s.pen=k;s.sfx('click')}},
 point(s,x,y,down){const L=s.L,P=L.paper;
  if(!s.arm){if(!down)s.arm=true;return} // the finger that opened the board must let go first
  const X=(x-P.x)/P.w*s.X,Y=(y-P.y)/P.h*s.Y,R=this.R(s),inn=(a,b)=>a>-R&&b>-R&&a<s.X+R&&b<s.Y+R;
  if(!down){const was=s.grab;s.grab='';s.zoom=false;if(was=='pen')this.lift(s);if(was=='done'&&has(L.done,x,y,12))this.done(s);return}
  if(!s.grab){s.keys=false;s.grab='pen';if(!has(P,x,y,0))for(const id in L)if(id!='paper'&&id!='critic'&&has(L[id],x,y,4)){s.grab=id;break}if(s.grab!='pen'){s.zoom=s.grab=='photo';this.press(s,s.grab);return}this.lift(s);s.ox=X;s.oy=Y}
  if(s.grab!='pen')return;
  const edge=(a,b,c,d)=>{for(let i=0;i<12;i++){const m=(a+c)/2,n=(b+d)/2;if(inn(m,n)){a=m;b=n}else{c=m;d=n}}return[a,b]}; // from inside (a,b) towards outside (c,d)
  if(inn(X,Y)){if(!inn(s.ox,s.oy))this.add(s,...edge(X,Y,s.ox,s.oy));this.add(s,X,Y)}else if(s.live){this.add(s,...edge(s.ox,s.oy,X,Y));this.lift(s)}s.ox=X;s.oy=Y},
 input(s,dt,i){
  s.nt-=dt;const seen=Number.isFinite(i.px)&&Number.isFinite(i.py),path=Array.isArray(i.path)?i.path:seen?[[i.px,i.py,i.pdown?1:0]]:[];
  for(const p of path){if(s.res!==null)return;if(p&&Number.isFinite(p[0])&&Number.isFinite(p[1]))this.point(s,p[0],p[1],p[2])}
  if(!i.pdown&&!path.length){s.arm=true;if(s.grab=='pen')this.lift(s);s.grab='';s.zoom=false} // also a release that got lost
  if(s.res!==null)return;if(!i.hold)s.armH=true;s.at=seen&&!s.keys&&(s.grab=='pen'||!s.grab&&!s.touch)?[i.px,i.py]:null;
  const n=num(i.num)|0;if(n>0&&n<6){this.lift(s);this.press(s,'pot'+(n-1))}if(i.brush){this.lift(s);s.pen=cl(s.pen+Math.sign(num(+i.brush)),0,2);s.sfx('click')}if(i.undo&&!s.grab)this.undo(s);
  const ax=cl(num(i.ax),-1,1),ay=cl(num(i.ay),-1,1),L=Math.hypot(ax,ay),hold=(i.hold||i.act)&&s.armH; // keys: the arrows walk the brush, quicker the longer they are held
  if(!s.grab){if((L>.3||hold)&&!s.keys){s.keys=true;if(!hold)this.tell(s,'Hold Space to draw')}
   if(s.keys){s.kt=L>.3?s.kt+dt:0;if(hold&&!s.live)this.add(s,s.kx,s.ky);if(L>.3){const v=(16+58*cl(s.kt/.45,0,1))*dt/Math.max(1,L);s.kx=cl(s.kx+ax*v,0,s.X);s.ky=cl(s.ky+ay*v,0,s.Y);if(hold)this.add(s,s.kx,s.ky)}if(!hold)this.lift(s)}}
  if(i.done)this.done(s)},
 // the strokes that are finished wait in a spare canvas; only a new one is added to it
 sheet(s,g,w,h){const m=g.getTransform?g.getTransform():{a:1,b:0},k=cl(Math.hypot(m.a,m.b),1,3),W=Math.max(1,Math.round(w*k)),H=Math.max(1,Math.round(h*k)),c=s.cv||(s.cv=document.createElement('canvas')),q=c.getContext('2d');
  if(c.width!=W||c.height!=H||s.cg!==s.gen){c.width=W;c.height=H;s.cg=s.gen;s.cn=0;q.fillStyle=s.A.PAPER;q.fillRect(0,0,W,H)}
  if(s.cn<s.list.length){q.setTransform(W/s.X,0,0,H/s.Y,0,0);s.A.strokes(q,s.list.slice(s.cn),s.cols,s.X,s.Y);q.setTransform(1,0,0,1,0,0);s.cn=s.list.length}return c},
 look(s,g,x,y,w,h){const m=g.getTransform?g.getTransform():{a:1,b:0},k=cl(Math.hypot(m.a,m.b),1,3),C=MH.art.fake(s.seed,1,s.colors,w*k,h*k);g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.drawImage(C,x,y,w,h);if(s.b>.1)for(let i=0;i<6;i++){g.globalAlpha=.3;g.drawImage(C,x+Math.cos(i*2.4)*s.b*w*.05,y+Math.sin(i*2.4)*s.b*w*.05,w,h)}g.restore()}, // a shaky photo stays shaky
 board(s,g,r){const L=s.L,P=L.paper,over=s.res!==null,calm=s.calm;
  g.save();g.globalAlpha=1;g.globalCompositeOperation='source-over';g.shadowBlur=0;g.setLineDash([]);g.lineJoin=g.lineCap='round';
  rr(g,r.x,r.y,r.w,r.h,18);fill(g,INK);rr(g,r.x+3,r.y+3,r.w-6,r.h-6,15);fill(g,'#bfe3dc');g.save();g.clip();g.beginPath();for(let x=r.x+30;x<r.x+r.w;x+=30){g.moveTo(x,r.y);g.lineTo(x,r.y+r.h)}for(let y=r.y+30;y<r.y+r.h;y+=30){g.moveTo(r.x,y);g.lineTo(r.x+r.w,y)}line(g,'#aedad2',2);g.restore(); // cubicle tiles
  // the photo, taped to the tiles
  const F=L.photo;rr(g,F.x-4,F.y-4,F.w+8,F.h+8,4);fill(g,INK);rr(g,F.x-2.5,F.y-2.5,F.w+5,F.h+5,3);fill(g,'#fff');this.look(s,g,F.x,F.y,F.w,F.h);
  g.globalAlpha=.85;for(const q of[0,1])at(g,F.x+q*F.w,F.y,q?.7:-.7,()=>{g.fillStyle='#f7e7a8';g.fillRect(-11,-4,22,8)});g.globalAlpha=1;
  // a toilet roll, who is an art critic
  const c=L.critic;if(c)at(g,c.x,c.y,0,()=>{g.scale(c.k,c.k);rr(g,18,0,12,28,2);fill(g,INK);rr(g,20,0,8,26,1);fill(g,'#fff');rr(g,-27,-20,56,40,10);fill(g,INK);rr(g,-24.5,-17.5,51,35,8);fill(g,'#fff');const e=s.live?s.live.raw[s.live.raw.length-1]:[s.kx,s.ky],lx=cl((P.x+e[0]/s.X*P.w-c.x)/120,-1,1),ly=cl((P.y+e[1]/s.Y*P.h-c.y)/120,-1,1);for(const q of[-1,1]){dot(g,q*10,-4,7,INK);eye(g,q*10,-4,5.6,over?0:lx,over?0:ly)}const m=over?s.res*2-1:.35;g.beginPath();g.moveTo(-7,8-m*2);g.quadraticCurveTo(0,8+m*5,7,8-m*2);line(g,INK,2.6)});
  // the paper
  rr(g,P.x-3,P.y+1,P.w+8,P.h+7,4);fill(g,'#2b0a1644');rr(g,P.x-3,P.y-3,P.w+6,P.h+6,3);fill(g,INK);g.drawImage(this.sheet(s,g,P.w,P.h),P.x,P.y,P.w,P.h);
  g.save();g.beginPath();g.rect(P.x,P.y,P.w,P.h);g.clip();
  if(s.live){g.save();g.translate(P.x,P.y);g.scale(P.w/s.X,P.h/s.Y);s.A.strokes(g,[{c:s.live.c,b:s.live.b,pts:s.live.raw.map(p=>[p[0]/s.X*511,p[1]/s.Y*511])}],s.cols,s.X,s.Y);g.restore()}
  if(!over){const all=()=>{g.beginPath();for(const a of s.sh){a.forEach((q,i)=>i?g.lineTo(P.x+q[0]*P.w,P.y+q[1]*P.h):g.moveTo(P.x+q[0]*P.w,P.y+q[1]*P.h));g.closePath()}};all();line(g,'#ffffff38',3.4);all();line(g,'#2b0a1638',1.3)} // very faint, and it never hangs on the wall
  g.restore();
  if(!over){
   for(let k=0;k<5;k++){const b=L['pot'+k];if(k==s.c){rr(g,b.x-4,b.y-4,b.w+8,b.h+8,13);fill(g,INK);rr(g,b.x-2,b.y-2,b.w+4,b.h+4,12);fill(g,TEAL)}rr(g,b.x+2,b.y+2,b.w-4,b.h-4,9);fill(g,INK);rr(g,b.x+4,b.y+4,b.w-8,b.h-8,7);fill(g,s.cols[k]);rr(g,b.x+8,b.y+7,b.w-16,4,2);fill(g,'#ffffff4d');
    if(k==4)text(g,'Ink',b.x+b.w/2,b.y+b.h/2+3,14,CREAM);else if(!s.touch){rr(g,b.x+b.w/2-8,b.y+b.h/2-5,16,17,5);fill(g,CREAM);text(g,k+1,b.x+b.w/2,b.y+b.h/2+4,13,INK)}}
   for(let k=0;k<3;k++){const b=L['pen'+k],on=k==s.pen,z=[3,7.5,14][k]*Math.min(1,b.h/44),x=b.x+b.w/2,y=b.y+b.h/2,wide=b.w>70?20:0;rr(g,b.x,b.y,b.w,b.h,10);fill(g,on?INK:'#2b0a1666');rr(g,b.x+2.5,b.y+2.5,b.w-5,b.h-5,8);fill(g,on?TEAL:CREAM);seg(g,x-wide,y,x+wide+.01,y,INK,z*2);seg(g,x-wide,y,x+wide+.01,y,s.cols[s.c],Math.max(1,z*2-2.4))}
   const u=L.undo;g.globalAlpha=s.list.length||s.live?1:.45;rr(g,u.x,u.y,u.w,u.h,10);fill(g,INK);at(g,u.x+u.w/2,u.y+u.h/2,0,()=>{const t=u.w>60?-6:0;g.beginPath();g.arc(1,2+t,8,-2.4,1.9);line(g,CREAM,3.2);g.beginPath();g.moveTo(-10,-3+t);g.lineTo(-8,-10+t);g.lineTo(-1,-5+t);g.closePath();fill(g,CREAM);if(t)text(g,'Undo',0,15,13,CREAM)});g.globalAlpha=1;
   const d=L.done;button(g,d.x,d.y,d.w,d.h-3,!s.touch&&d.w>150?'Done (Enter)':'Done',s.grab=='done',d.w>85?21:18);
   const p=s.keys?[P.x+s.kx/s.X*P.w,P.y+s.ky/s.Y*P.h]:s.at&&has(P,s.at[0],s.at[1],0)?s.at:null; // how wide the brush is
   if(p){const R=Math.max(2,this.R(s)/s.X*P.w);g.beginPath();g.arc(p[0],p[1],R,0,TAU);line(g,'#fff',3);g.beginPath();g.arc(p[0],p[1],R,0,TAU);line(g,INK,1.5);if(s.keys)paw(g,p[0]+20,p[1]+26,-.5,.7)}
   if(s.zoom){const w=Math.min(r.w-24,(r.h-24)*s.a),h=w/s.a,x=r.x+(r.w-w)/2,y=r.y+(r.h-h)/2;rr(g,x-5,y-5,w+10,h+10,5);fill(g,INK);this.look(s,g,x,y,w,h)} // hold the photo to see it big
   else if(s.nt>0){g.font='800 15px Figtree,system-ui,sans-serif';const t=g.measureText(s.note).width,w=Math.min(r.w-20,t+24),x=cl(P.x+P.w/2,r.x+w/2+8,r.x+r.w-w/2-8),f=Math.min(1,(w-16)/t);g.globalAlpha=cl(s.nt*3,0,1);rr(g,x-w/2,P.y+P.h-36,w,28,9);fill(g,INK);at(g,x,P.y+P.h-21.5,0,()=>{g.scale(f,f);text(g,s.note,0,0,15,CREAM)});g.globalAlpha=1}
  }else{const u=calm?1:smooth(cl(s.ot*6,0,1)),w=this.lines[s.res>=.8?0:s.res>=.45?1:2],D=L.done;g.font='800 19px Figtree,system-ui,sans-serif';const m=g.measureText(w).width+30;at(g,D.y>P.y+P.h?r.x+r.w/2:P.x+P.w/2,D.y>P.y+P.h?D.y+D.h/2-10:P.y+P.h-20,calm?0:-.03,()=>{g.scale(1.25-.25*u,1.25-.25*u);g.globalAlpha=u;rr(g,-m/2,-20,m,44,10);fill(g,INK);rr(g,-m/2,-22,m,44,10);fill(g,s.res>=.45?TEAL:BRASS);text(g,w,0,1,19,INK)});
   if(!calm)for(let i=0;i<12;i++){const a=i*TAU/12,q=cl(s.ot*1.6,0,1);g.globalAlpha=1-q*q;star(g,P.x+P.w/2+Math.cos(a)*P.w*(.3+.3*q),P.y+P.h/2+Math.sin(a)*P.h*(.3+.3*q),9,i%2?TEAL:BRASS)}g.globalAlpha=1}
  g.restore()}};

G.cut={T:3.2,ctl:'round',outro:.85,lines:['Not a thread out of place','Nobody looks at the edges','Slightly nibbled','RRRRIP'],
 init(s){load(s);s.c=0;s.v=0;s.q=0;s.qt=0;s.hot=0;s.tears=[];s.V=1/2.05;s.u=0;const o=s.opt,L=LAST&&LAST.seed===(o.seed??0)?LAST:{},A=MH.art&&MH.art.drawing,a=A?MH.art.aspect(o.seed??0):CW/CH;s.H=Math.min(76,97/a);s.W=s.H*a;this.size(s);s.extra={draw:A&&A.ok(o.draw)?o.draw:L.draw||null,picks:Array.isArray(o.picks)&&o.picks.length?o.picks:L.picks||s.colors.slice(),tilt:cl(Number.isFinite(o.tilt)?o.tilt:L.tilt||0,-.5,.5)}},
 X:134,Y:138,size(s){this.W=s.W;this.H=s.H}, // the frame has the shape of the painting
 pt(c){const{W,H}=this,L=4*(W+H);let d=cl(c,0,1)*L;for(const[x,y,a,b,l]of[[-W,-H,1,0,2*W],[W,-H,0,1,2*H],[W,H,-1,0,2*W],[-W,H,0,-1,2*H]]){if(d<=l)return[this.X+x+a*d,this.Y+y+b*d];d-=l}return[this.X-W,this.Y-H]},
 where(p){const{W,H}=this,L=4*(W+H),x=(p.x-this.X)/W,y=(p.y-this.Y)/H,m=Math.max(Math.abs(x),Math.abs(y))||1,a=x/m,b=y/m;return(Math.abs(y)>=Math.abs(x)?y<0?(a+1)*W:2*W+2*H+(1-a)*W:x>0?2*W+(b+1)*H:4*W+2*H+(1-b)*H)/L},
 step(s,dt,i){this.size(s);
  if(i.down){const x=i.p.x-this.X,y=i.p.y-this.Y;let d=x*x+y*y<300?0:(this.where(i.p)-s.c+1)%1;if(d>.4)d=0;s.v+=(Math.min(3*s.V,d*11)-s.v)*(1-Math.exp(-dt*18))}
  else{const on=i.hold||Math.abs(i.ax)+Math.abs(i.ay)>.4;s.v+=((on?2.6*s.V:0)-s.v)*(1-Math.exp(-dt*(on?1.7:2.6)))} // it runs away if you only ever push
  s.c=Math.min(1,s.c+s.v*dt);const u=s.u=s.v/s.V,e=s.ease,hi=1.35+.2*e;
  if(s.c>.03||s.t>.7){s.qt+=dt;s.q+=dt*(1-cl(u>1?(u-hi)/.45:(.66-.14*e-u)/.35,0,1))}s.mood=1-cl((u-1.1)*1.4,0,1);
  s.hot=u>1.62+.25*e?s.hot+dt:0;if(s.hot>.07){s.hot=0;s.v*=.45;const p=this.pt(s.c);s.tears.push([p[0],p[1],s.rnd()]);s.slip(2.6,p[0],p[1],'rrrip');if(s.tears.length>4)return s.fail()}
  if(s.c>=1)s.end(s.q/(s.qt||1)-.17*s.tears.length)},
 late(s){s.c<.45?s.fail():s.end((s.q/(s.qt||1)-.17*s.tears.length)*s.c*.85)},
 // both pictures: the real one, and exactly the player's drawing (or, without one, the copy that will hang)
 img(s,g,old){const A=MH.art,{W,H}=this,m=g.getTransform?g.getTransform():{a:1,b:0},k=s.px||(s.px=cl(Math.hypot(m.a,m.b),1,3)),w=W*2*k,h=H*2*k,e=s.opt.seed??0;if(!A||!A.fake){g.fillStyle=old?TEAL:'#fbf4e6';g.fillRect(-W,-H,W*2,H*2);return}g.drawImage(old?A.paint(e,w,h):A.fake(e,1,s.extra.picks,w,h,s.extra.draw),-W,-H,W*2,H*2)},
 draw(s,g){
  this.size(s);const{X,Y,W,H}=this,won=s.res>0,ot=s.calm&&won?1:s.ot,off=won?smooth(cl(ot/.3,0,1)):0,pop=won?cl((ot-.26)/.26,0,1):0;
  still(s,g,'room',0,10,40,300,200,g=>{
  g.fillStyle=CORAL;g.fillRect(10,40,300,200);for(let x=24;x<310;x+=28){g.fillStyle='#e87d68';g.fillRect(x,40,12,200)}
  at(g,X,Y,0,()=>{rr(g,-W-17,-H-16,W*2+34,H*2+32,7);fill(g,INK);rr(g,-W-14,-H-13,W*2+28,H*2+26,6);fill(g,BRASS);rr(g,-W-7,-H-7,W*2+14,H*2+14,3);line(g,'#b98327',2.5);g.fillStyle='#4a2f22';g.fillRect(-W-2,-H-2,W*2+4,H*2+4);for(let q=-1;q<2;q++)seg(g,q*40,-H,q*40,H,'#5c3c2b',3);})});
  at(g,X,Y,0,()=>{
   if(off<1){g.save();const sag=s.c*.025*(s.out==='fail'?3:1);if(won){g.beginPath();g.rect(-W-30,-H-30,(W*2+30)*(1-off)+30,H*2+60);g.clip()}g.rotate(sag);g.scale(.97,.97);this.img(s,g,true);g.restore();
    if(won){const x=-W+W*2*(1-off);rr(g,x-9,-H-5,18+off*8,H*2+10,8);fill(g,INK);rr(g,x-6.5,-H-3,13+off*8,H*2+6,6);fill(g,CREAM);seg(g,x-1,-H+2,x-1,H-2,'#d8c3ae',2)}} // rolls itself up
   if(pop>0){const z=s.calm?1:pop<1?pop*(1+.9*(1-pop)):1;g.save();g.rotate(s.extra.tilt*.4);g.scale(z,z);this.img(s,g,false);g.restore()}});
  if(won)return;
  const ring=(a,b,c,w)=>{g.beginPath();const p=this.pt(a);g.moveTo(p[0],p[1]);for(const q of[.0,this.W/(this.W+this.H)/2,.5,.5+this.W/(this.W+this.H)/2])if(q>a&&q<b){const p=this.pt(q);g.lineTo(p[0],p[1])}const e=this.pt(b);g.lineTo(e[0],e[1]);line(g,c,w)};
  g.setLineDash([2,9]);ring(s.c,1,CREAM,4);g.setLineDash([]);if(s.c>.005){ring(0,s.c,INK,6);ring(0,s.c,'#e9fffc',2.4)}
  for(const[x,y,r]of s.tears){g.beginPath();for(let k=0;k<6;k++)g.lineTo(mix(x,X,k*.075)+(k%2?6:-6),mix(y,Y,k*.075)+(k%2?-6:6)*(r<.5?-1:1));line(g,INK,6);line(g,CREAM,2.6)}
  const p=this.pt(s.c),fast=s.u>1.35+.2*s.ease,slow=s.u<.66-.14*s.ease,c=fast?RED:slow?BRASS:TEAL;
  if(!s.c&&s.out===null){const r=s.calm?1:Math.abs(Math.sin(s.now*5))*3;dot(g,p[0],p[1],10+r,INK);dot(g,p[0],p[1],7+r,TEAL);for(let q=0;q<3;q++){const x=p[0]+34+q*17;g.globalAlpha=s.calm?1:.35+.65*Math.max(0,Math.sin(s.now*7-q));for(const[c,w]of[[INK,9],[TEAL,4.5]]){g.beginPath();g.moveTo(x-4,p[1]-8);g.lineTo(x+4,p[1]);g.lineTo(x-4,p[1]+8);line(g,c,w)}g.globalAlpha=1}} // start here, go right
  const jt=fast&&!s.calm?Math.sin(s.now*70)*2:0;at(g,p[0]+jt,p[1],-.55,()=>{g.beginPath();g.moveTo(0,0);g.lineTo(-5,14);g.lineTo(5,18);g.closePath();line(g,INK,3);fill(g,'#e6eeee');rr(g,-7,14,14,30,4);fill(g,INK);rr(g,-5,16,10,26,3);fill(g,TEAL);paw(g,1,36,0,.72)});star(g,p[0],p[1],slow?5:8,c);
  // how fast: too slow at the bottom, too fast at the top
  at(g,276,138,0,()=>{rr(g,-13,-70,26,140,9);fill(g,INK);const y=u=>62-cl(u/2.1,0,1)*124,a=y(1.35+.2*s.ease),b=y(.66-.14*s.ease);g.fillStyle=RED;rr(g,-9,-66,18,a+66,5);fill(g,RED);rr(g,-9,b,18,66-b,5);fill(g,BRASS);g.fillStyle=TEAL;g.fillRect(-9,a,18,b-a);const n=y(s.u)+jt;rr(g,-21,n-6,42,12,5);fill(g,INK);rr(g,-18.5,n-3.5,37,7,3);fill(g,CREAM)})}};

// jailbreak: the way out of the jail, and meant to be really hard. One button for everything, so that a thumb, a mouse and a key are equally good at it.
// Part 1: hold to reach out with a bent spoon, let go to stop between the drip, the spider and the snore bubble, and let go right at the keys. Part 2: three bolts, one after another: a marker slides to and fro, press while it touches the green.
// Everything runs like clockwork from the seed: nothing speeds up, turns round or appears by surprise, and the window is the same number of milliseconds on every seed. opts.level (0..1) makes the windows smaller; opts.ease is ignored.
// s.rest: seconds until it is the player's turn: a calm look before each part (the second one shows how it is done), a breath between two bolts.
const LANE=148,SPOON=6,BAR=112,NEEDLE=1.5,SHOW=2.2,NEXT=.65; // BAR: half the way of the marker; NEEDLE: half its width
const slide=(w,t)=>{const q=w*t/(4*BAR)%1;return(q<.5?4*q-1:3-4*q)*BAR}; // where the marker is; it always starts at the left end
const track=(g,Y)=>{rr(g,160-BAR-12,Y-20,BAR*2+24,40,12);fill(g,INK);rr(g,160-BAR-8,Y-16,BAR*2+16,32,9);fill(g,'#8d5f73')};
// the green around z is exactly as wide as the rules allow: if the marker, d away from its middle, touches it, it counts
const marker=(g,Y,z,d,half,lit,red)=>{const x=z+d;g.fillStyle=INK;g.fillRect(z-half+NEEDLE-2.5,Y-16,(half-NEEDLE)*2+5,32);g.fillStyle=lit?'#b6ff5c':'#5fd35a';g.fillRect(z-half+NEEDLE,Y-16,(half-NEEDLE)*2,32);
 if(red){const a=x,b=z+Math.sign(d)*(half-NEEDLE),v=Math.sign(b-a);if(Math.abs(d)>half&&Math.abs(b-a)>9){seg(g,a+v*5,Y,b-v*3,Y,INK,7);seg(g,a+v*5,Y,b-v*3,Y,'#fff',3);g.beginPath();g.moveTo(b-v*8,Y-6);g.lineTo(b-v*2,Y);g.lineTo(b-v*8,Y+6);line(g,'#fff',3)}} // how far off
 const c=red?RED:'#fff';g.fillStyle=INK;g.fillRect(x-NEEDLE-1.2,Y-22,NEEDLE*2+2.4,44);g.fillStyle=c;g.fillRect(x-NEEDLE,Y-22,NEEDLE*2,44);for(const q of[-1,1]){g.beginPath();g.moveTo(x,Y+q*17);g.lineTo(x-8,Y+q*28);g.lineTo(x+8,Y+q*28);g.closePath();line(g,INK,4);fill(g,c)}};
G.jailbreak={T:20.5,ctl:'own',mute:true,outro:1.8,lines:['Free as a bunny','Out, and he snores on','Out, by a whisker','He is awake'],
 init(s){const r=s.rnd,l=s.level=cl(num(+s.opt.level),0,1);s.ph='fish';s.x=62;s.v=0;s.pt2=0;s.k=0;s.lt=0;s.why='';s.stop=[];s.rest=1.3;s.on=false;s.hint=s.touch?'Hold to reach, let go to stop':'Hold E (or mouse) to reach';
  s.P=[.85-.05*l,1.27-.08*l,1.58-.08*l];s.f=[r(),r(),r()]; // how long the drip, the spider and the snore take, and where they begin
  s.w=[185,225,265].map(v=>v*(1+.08*l));s.z=[0,1,2].map(()=>r()*100-50);s.h=[.033,.03,.028].map(v=>v*(1-.2*l)); // the bolts: how fast the marker slides, where the green is, seconds early or late that still fit
  s.bad=(k,t)=>{const u=((t/s.P[k]+s.f[k])%1+1)%1;if(!k){const q=u*s.P[0]-(s.P[0]-.6);return{x:104,y:58+(q>0?430*q*q:0),r:5,u}}return k==1?{x:150,y:110+40*Math.sin(u*TAU),r:9,u}:{x:208,y:102,r:10+38*(.5-.5*Math.cos(u*TAU)),u}};
  s.gap=(k,t)=>slide(s.w[k],t)-s.z[k]}, // how far the marker is from the middle of the green
 oops(s,x,y,word,why){s.why=why;s.fail(x,y);s.fx[s.fx.length-1].text=word},
 step(s,dt,i){
  const on=s.on=i.hold||i.down||i.act;
  if(s.ph=='fish'){if(s.rest>0){s.rest-=dt;if(!on)return;s.rest=0} // who knows it already need not wait
   s.v+=((on?76:0)-s.v)*(1-Math.exp(-dt*15));s.x+=s.v*dt;
   for(let k=0;k<3;k++){const o=s.bad(k,s.t);if(Math.hypot(s.x-o.x,LANE-o.y)<o.r+SPOON-1){s.hit=k;return this.oops(s,s.x,LANE-34,['plink!','eek!','pop!'][k],['The drip hit the spoon','You poked the spider','You burst his bubble'][k])}}
   if(s.x>268){s.hit=3;return this.oops(s,262,LANE-34,'boop!','Too far. That was his belly')}
   if(s.x>253&&!on&&s.v<14){s.ph='pull';s.pt2=0;s.hint='Got the keys. Quiet now';s.yay(262,LANE)}return}
  if(s.ph=='pull'){if((s.pt2+=dt)>.8){s.ph='lock';s.rest=SHOW;s.hint=s.touch?'Tap when the line is in the green':'Click or press E in the green'}return}
  if(s.rest>0){s.rest-=dt;return}
  s.lt+=dt;if(!(i.act||i.tap))return;
  // the press came somewhere between the last picture and this one, and a picture is a moment old when an eye sees it: that is not the player's fault, at any frame rate
  const k=s.k,T=s.lt=Math.max(0,s.lt-dt+s.fd/2-.012),d=s.gap(k,T),e=d/s.w[k];if(Math.abs(e)<=s.h[k]+s.fd*.12){s.stop[k]=cl(d,-s.h[k]*s.w[k],s.h[k]*s.w[k]);s.yay(160+s.z[k]+d,155);if(++s.k>2)return s.end(.5+.5*cl((s.T-s.t)/8,0,1));s.lt=0;s.rest=NEXT;return}
  const early=d*(s.gap(k,T+.001)-d)<0,near=Math.abs(e)<s.h[k]*2.4;s.off=d;this.oops(s,this.BX(k),97,'clank!',near?'So close! A hair too '+(early?'early':'late'):Math.abs(e)>.4?s.touch?'Tap only in the green':'Press only in the green':early?'Too early! Wait for the green':'Too late! Press sooner')},
 late(s){this.oops(s,285,80,'yawn!','Too slow. He woke by himself')},
 BX:k=>78+k*70,
 guard(s,g){const up=s.out==='fail',n=s.calm?0:s.now,b=.5-.5*Math.cos(s.bad(2,s.t).u*TAU),j=up&&!s.calm?Math.exp(-s.ot*5)*9:0;
  at(g,296,0-j,0,()=>{rr(g,-6,186,60,10,3);fill(g,INK);oval(g,8,150,37+b*2,46,0,INK);oval(g,8,150,34+b*2,43,0,'#3d5a80');g.beginPath();g.ellipse(8,150,34+b*2,43,0,.05,Math.PI-.05);line(g,'#2b4260',3);rr(g,-28,160,66,9,3);fill(g,INK);for(let q=0;q<3;q++)dot(g,-10,122+q*13,2.4,BRASS); // a very big blue coat
   for(const q of[-1,1])at(g,q*10+2,62,q*.22+(up?0:.35),()=>{oval(g,0,-14,7.5,20,0,INK);oval(g,0,-14,5.2,17,0,CREAM);oval(g,0,-12,2.4,11,0,PINK)});
   dot(g,0,86,25,INK);dot(g,0,86,22,CREAM);rr(g,-24,60,48,11,4);fill(g,INK);rr(g,-18,50,38,14,5);fill(g,'#3d5a80');rr(g,-26,67,30,6,3);fill(g,INK);star(g,0,57,5,BRASS);
   if(up)for(const q of[-1,1])eye(g,-7+q*8,84,7,-1,.4);else for(const q of[-1,1]){g.beginPath();g.arc(-7+q*8,84,5,.2,Math.PI-.2);line(g,INK,2.6)}
   oval(g,-9,93,4,3,0,CORAL);if(up)oval(g,-8,101,5,5,0,INK);else dot(g,-8,99,3+b*2,INK)});
  if(!up&&!s.calm)for(let q=0;q<2;q++){const u=(n*.4+q*.5)%1;g.globalAlpha=1-u;text(g,'z',262+u*22,52-u*10+q*4,12+u*8,CREAM);g.globalAlpha=1}},
 pill(g,x,y,w,h,t,lit,key){rr(g,x,y,w,h,10);fill(g,INK);rr(g,x+2.5,y+2.5,w-5,h-5,8);fill(g,lit?TEAL:'#5d4365');if(key){rr(g,x+7,y+h/2-9,19,18,5);fill(g,CREAM);text(g,'E',x+16.5,y+h/2+1,14,INK)}text(g,t,x+w/2+(key?11:0),y+h/2+1,16,lit?INK:CREAM)},
 danger(g,x,y,hot){g.beginPath();g.moveTo(x,y-12);g.lineTo(x+13,y+10);g.lineTo(x-13,y+10);g.closePath();line(g,INK,6);line(g,hot?RED:'#ffd166',2);fill(g,hot?RED:'#ffd166');text(g,'!',x,y+3,15,INK)},
 title(s,g,n,name){if(s.rest>.25&&!s.k){const t=n+' of 2  '+name;g.font='800 19px Figtree,system-ui,sans-serif';const w=g.measureText(t).width+28;rr(g,160-w/2,41,w,33,11);fill(g,INK);rr(g,160-w/2+2.5,43.5,w-5,28,9);fill(g,'#ffd166');text(g,t,160,58.5,19,INK)}else{rr(g,13,43,52,23,8);fill(g,INK);text(g,n+' of 2',39,55.5,14,'#ffd166')}}, // which part this is: big while you wait, then a small label
 draw(s,g){
  const lock=s.ph=='lock',won=s.res>0,bust=s.out==='fail',live=s.res===null;
  g.fillStyle='#4a3350';g.fillRect(10,40,300,200);for(let y=0;y<8;y++)for(let x=0;x<9;x++){rr(g,12+x*42-(y%2)*21,42+y*25,39,22,4);fill(g,(x*3+y*5)%4?'#543b5b':'#5d4365')}
  if(!lock){
   const pull=s.ph=='pull',wait=s.rest>0;g.fillStyle='#2f1c33';g.fillRect(10,196,300,44);seg(g,10,196,310,196,INK,3);
   g.setLineDash([1,8]);seg(g,62,LANE,250,LANE,'#fbeee388',2.5);g.setLineDash([]);
   rr(g,92,40,24,14,3);fill(g,INK);rr(g,95,40,18,11,2);fill(g,'#8d9aa5'); // the pipe
   if(!pull)for(let k=0;k<3;k++){const o=s.bad(k,s.t),R=o.r+SPOON-1,y=LANE-o.y,hot=Math.abs(y)<R&&(live||s.hit==k),w=[5,9,21][k];rr(g,o.x-w,LANE-7,w*2,14,4);fill(g,hot?RED:'#ff4d5e77')} // three places where the spoon must not stop, bright while something is there
   const D=s.bad(0,s.t),S=s.bad(1,s.t),B=s.bad(2,s.t),dr=cl(D.u*s.P[0]/.3,.2,1);if(D.y<200){g.beginPath();g.moveTo(D.x,D.y-10*dr);g.quadraticCurveTo(D.x+8*dr,D.y+2,D.x,D.y+6*dr);g.quadraticCurveTo(D.x-8*dr,D.y+2,D.x,D.y-10*dr);line(g,INK,3);fill(g,'#7fe3f0')}oval(g,104,198,13,3,0,'#7fe3f0');if(!pull)for(let k=0;k<3;k++){const o=s.bad(k,s.t);this.danger(g,o.x,176,Math.abs(LANE-o.y)<o.r+SPOON-1&&(live||s.hit==k))}
   seg(g,150,40,150,S.y,CREAM,1.6);for(const q of[-1,1])for(let j=0;j<3;j++){g.beginPath();g.moveTo(150,S.y);g.quadraticCurveTo(150+q*12,S.y-10+j*5,150+q*15,S.y-3+j*6);line(g,INK,2.4)}dot(g,150,S.y,10,INK);dot(g,150,S.y,7.6,'#8b5a86');for(const q of[-1,1])eye(g,150+q*3.6,S.y-1,3.4,cl((s.x-150)/30,-1,1),1);
   this.guard(s,g);
   if(bust){for(let q=0;q<8;q++){const a=q*TAU/8;seg(g,B.x+Math.cos(a)*36,B.y+Math.sin(a)*36,B.x+Math.cos(a)*46,B.y+Math.sin(a)*46,'#e9fffc',3)}} // awake: no more bubble
   else{g.beginPath();g.arc(B.x,B.y,B.r,0,TAU);g.globalAlpha=.35;fill(g,'#c9f4ff');g.globalAlpha=1;line(g,'#e9fffc',2.6);g.beginPath();g.arc(B.x,B.y,B.r*.7,-2.6,-1.9);line(g,'#fff',3);seg(g,B.x+B.r,B.y,284,94,'#e9fffc',2)}
   const u=pull?smooth(cl(s.pt2/.7,0,1)):0,x=mix(s.x,56,u),kx=pull?x+2:264,ky=LANE+(pull?4:6),here=s.x>253&&!pull; // the keys, the spoon and the paw behind the bars
   if(!pull&&!bust){dot(g,263,LANE+9,19,here?TEAL:'#2fd0c455');g.beginPath();g.arc(263,LANE+9,19,0,TAU);line(g,TEAL,3)} // this is where to go
   g.beginPath();g.arc(kx,ky,6,0,TAU);line(g,INK,5.5);g.beginPath();g.arc(kx,ky,6,0,TAU);line(g,BRASS,2.6);for(let q=0;q<3;q++)at(g,kx,ky+5,(q-1)*.45,()=>{seg(g,0,0,0,14,INK,5);seg(g,0,0,0,13,BRASS,2.8);seg(g,0,11,4,11,BRASS,2.6)});
   seg(g,30,LANE+6,x-9,LANE,INK,5);seg(g,30,LANE+6,x-9,LANE,'#d5dde0',2.6);oval(g,x,LANE,9,6.5,0,INK);oval(g,x,LANE,7,4.6,0,'#eef4f5');oval(g,x-1,LANE+.6,4,2.4,0,'#b7c4c8');
   paw(g,34,LANE+10,Math.PI/2,.72);for(const q of[18,40]){rr(g,q-5,40,10,200,3);fill(g,INK);rr(g,q-3,40,6,200,2);fill(g,'#97a3ad')}
   if(wait)for(let q=0;q<5;q++){const X=84+q*36,a=s.calm?1:.35+.65*Math.max(0,Math.sin(s.now*7-q));g.globalAlpha=a;for(const[c,w]of[[INK,9],[TEAL,4.5]]){g.beginPath();g.moveTo(X-5,LANE-9);g.lineTo(X+5,LANE);g.lineTo(X-5,LANE+9);line(g,c,w)}g.globalAlpha=1} // the way to go
   if(live&&!pull){this.pill(g,52,204,118,31,'HOLD: go',!wait&&s.on&&!here,!s.touch);this.pill(g,178,204,126,31,here?'LET GO!':'LET GO: stop',!wait&&(here||!s.on))}
   if(bust&&s.hit!==undefined){const o=s.hit<3?s.bad(s.hit,s.t):{x:276,y:LANE},r=22+(s.calm?0:Math.sin(s.now*12)*2),X=s.hit==2?s.x:(s.x+o.x)/2,Y=s.hit==2?LANE:(LANE+o.y)/2;for(const[c,w]of[[INK,9],[RED,5]]){g.beginPath();g.arc(X,Y,r,0,TAU);line(g,c,w)}} // here it went wrong
   return this.title(s,g,1,'Fish the keys')}
  // the lock: three bolts, and one bar for the bolt that is next
  const show=!s.k&&s.rest>0,done=won||s.k&&s.rest>NEXT-.3,k=done?s.k-1:s.k,Y=155,half=s.h[k]*s.w[k],z=160+s.z[k],p=show?1-s.rest/SHOW:0,glide=show?smooth(cl((p-.2)/.35,0,1))-smooth(cl((p-.88)/.12,0,1)):0; // show: the marker walks into the green by itself and is pressed
  let d=done?s.stop[k]:show?mix(-BAR-s.z[0],0,glide):s.gap(k,s.lt);if(bust&&s.off!==undefined)d=Math.sign(s.off)*Math.max(Math.abs(s.off),half+1.5); // a miss is seen as a miss
  const lit=done||live&&Math.abs(d)<=half;
  at(g,168,24,0,()=>{g.scale(.4,.4);this.guard(s,g)}); // he sleeps in the corner, for now
  for(let q=0;q<3;q++){const X=this.BX(q),open=q<s.k,cur=q==k&&live;at(g,0,5,0,()=>{const o=open?(q==s.k-1&&!s.calm&&live?smooth(cl((NEXT-s.rest)/.2,0,1)):1)*-13:0;if(cur){rr(g,X-34,72,68,40,10);fill(g,'#ffd166')}rr(g,X-31,75,62,34,8);fill(g,INK);rr(g,X-28.5,77.5,57,29,6);fill(g,'#7d6a86');
   rr(g,X+13,79,13,26,3);fill(g,INK);rr(g,X-14+o,85,36,14,4);fill(g,INK);rr(g,X-12+o,87,32,10,3);fill(g,open?TEAL:bust&&q==k?RED:'#d5dde0');dot(g,X+o*.5-4,92,12,INK);dot(g,X+o*.5-4,92,9.8,open?TEAL:cur?'#ffd166':bust&&q==k?RED:CREAM);text(g,open?'✓':q+1,X+o*.5-4,93,14,INK)})}
  track(g,Y);if(won)text(g,'OPEN!',160,Y+1,24,'#b6ff5c');else marker(g,Y,z,d,half,lit,bust);
  if(live){const T=s.touch?'TAP!':'PRESS!',teach=!k;teach?this.pill(g,102,199,116,35,T,lit):text(g,`Bolt ${k+1} of 3`,160,216,16,CREAM);
   if(show&&glide>.97)finger(g,214,222)}
  if(live||bust)this.title(s,g,2,'Open the lock')}};

// cuffs and slip: a race. The guard clicks two cuffs shut while the thief pulls both paws out of them in three goes; the first one done wins (the server says who).
// The same bar as the lock of the jail. ok: seconds early or late that still fit. A miss stops the marker for .6 s and costs nothing else. least: the server believes nobody who is quicker (intro and flourish count).
const arrest=(n,ok,v,least,o)=>({T:9.2,ctl:'own',mute:true,outro:.45,...o,
 init(s){s.k=0;s.lt=0;s.rest=0;s.miss=0;s.bad=0;s.off=0;s.pull=0;s.stop=[];s.h=Array(n).fill(ok);s.w=v;s.z=v.map(()=>s.rnd()*80-40);s.gap=(k,t)=>slide(s.w[k],t)-s.z[k]},
 step(s,dt,i){s.pull+=(s.k-s.pull)*(1-Math.exp(-dt*16));
  if(s.k==n){if(s.t>=least-.8)s.end(1-.15*s.bad);return}
  if(s.miss>0){s.miss-=dt;return}if(s.rest>0){s.rest-=dt;return}
  s.lt+=dt;if(!(i.act||i.tap))return;
  const k=s.k,T=Math.max(0,s.lt-dt+s.fd/2-.012),d=s.gap(k,T),r=ok*s.w[k]; // as in the jail: the press belongs to the picture that was seen
  if(Math.abs(d)<=r+s.fd*.12*s.w[k]){s.stop[k]=cl(d,-r,r);s.yay(160+s.z[k]+d,160);s.k++;s.lt=0;s.rest=.25}
  else{s.lt=T;s.off=d;s.miss=.6;s.bad++;s.slip(0,160,96,d*(s.gap(k,T+.001)-d)<0?'too early':'too late')}},
 late(s){if(n>2)return s.fail();s.k=n;s.end(.05)},
 draw(s,g){const guard=n<3,Y=160,P=98,won=s.res>0,done=s.k==n||s.rest>0,k=done?s.k-1:s.k,half=ok*s.w[k],miss=s.miss>0;
  g.fillStyle='#4d6f8a';g.fillRect(10,40,300,200);for(let y=0;y<5;y++)for(let x=0;x<8;x++)if((x+y)%2){g.fillStyle='#56799a';g.fillRect(10+x*40,40+y*40,40,40)} // the museum floor
  const out=guard?0:won?50:s.pull*10+(miss&&!s.calm?Math.sin(s.now*50)*2:0),steel=(q,shut)=>{const X=160+q*42,arc=(a,b)=>{for(const[c,w]of[[INK,10],[shut&&guard?TEAL:'#d5dde0',5.5]]){g.beginPath();g.ellipse(X+(shut?0:-q*2),P-(shut?0:9),8,24,0,a,b);line(g,c,w)}};return arc};
  g.beginPath();g.moveTo(118,P+24);g.quadraticCurveTo(160,P+38,202,P+24);line(g,INK,8);g.setLineDash([5,6]);line(g,'#d5dde0',4);g.setLineDash([]);
  for(const q of[-1,1]){const shut=!guard||s.k>(q<0?0:1),arc=steel(q,shut);if(shut)arc(Math.PI/2,Math.PI*1.5); // the far half, the paw, the near half
   at(g,q*out,0,0,()=>{g.fillStyle=INK;g.fillRect(q<0?-60:225,P-13,155,26);g.fillStyle='#17324a';g.fillRect(q<0?-60:225,P-10.5,155,21);paw(g,160+q*32,P,-q*Math.PI/2)});
   if(shut)arc(-Math.PI/2,Math.PI/2);else arc(-Math.PI*.95,Math.PI*.35)}
  for(let q=0;q<n;q++){const X=160+(q-(n-1)/2)*34,c=q<s.k?TEAL:q==s.k?'#ffd166':CREAM;dot(g,X,58,13,INK);dot(g,X,58,10.5,c);text(g,q<s.k?'✓':q+1,X,59,14,INK)}
  track(g,Y);if(!won){const z=160+s.z[k];let d=done?s.stop[k]:s.gap(k,s.lt);if(miss)d=Math.sign(d)*Math.max(Math.abs(d),half+1.5);marker(g,Y,z,d,half,done||s.res===null&&!miss&&Math.abs(d)<=half,miss)}
  if(won)text(g,guard?'CLICK!':'FREE!',160,Y+1,24,'#b6ff5c');
  if(s.res===null)G.jailbreak.pill(g,95,198,130,35,s.touch?'TAP!':'PRESS!',done||!miss&&Math.abs(s.gap(k,s.lt))<=half,!s.touch)}});
G.cuffs=arrest(2,.13,[130,140],1.95,{lines:['Snug as a bug','A bit fiddly','Shut at last','']});
G.slip=arrest(3,.13/3,[220,235,250],2.65,{lines:['Slippery as soap','Ow, but out','Out, minus some fur','Much too tight']});

// clay: a lump on the wheel becomes the relic's twin. Five rolls from the foot to the top: hold to squeeze, let go at the dashed line. A roll that is still too fat may be squeezed again.
G.clay={T:7,ctl:'hold',lines:['Its own mother is fooled','A bit wobbly, like all art','Abstract. Say it is abstract','That is still a lump'],
 init(s){const A=MH.art&&MH.art.cloneShape,k=s.opt.kind==='s'?'s':'v';s.kind=k;s.goal=(A?A(k,s.opt.seed??0,!!s.opt.prize).r:[0,0,0,0,0].map(()=>.3+s.rnd()*.7)).map(r=>17+cl(num(r),0,1)*33);s.r=s.goal.map((q,i)=>64-Math.abs(i-1.5)*2+s.rnd()*3);s.k=0;s.v=0;s.wait=0;s.sq=0;s.bad=[]},
 step(s,dt,i){
  if(s.wait>0){s.wait-=dt;s.v=0;s.sq*=Math.exp(-dt*12);return}const on=i.hold||i.down,k=s.k,g=s.goal[k];s.v+=((on?62-16*s.ease:0)-s.v)*(1-Math.exp(-dt*(on?14:30)));s.sq=s.v/62;s.r[k]-=s.v*dt;const e=s.r[k]-g;s.mood=1-cl(-e/8,0,1);
  if(e<-9-2*s.ease){s.r[k]=g-12;s.bad.push(k);this.next(s);return s.slip(2.2,160,this.Y(k),'splurt')}
  if(!on&&e<13&&s.v<12){if(Math.abs(e)<4)s.yay(160,this.Y(k));this.next(s)}},
 Y:k=>202-k*27,
 next(s){s.k++;s.v=0;s.wait=.14;if(s.k>4)s.end(this.score(s))},
 painted(s,g,X){const c=relicOf(s);if(!c||!c.height)return;const T=74,B=224,n=50,q=s.goal.map((v,k)=>s.r[k]/v),w=c.width*(B-T)/c.height;g.globalAlpha=(s.calm?1:smooth(cl(s.ot*5,0,1)))*(.4+.6*s.res);for(let i=0;i<n;i++){const u=1-(i+.5)/n,k=cl(u*5-.5,0,3.999),j=k|0,W=w*mix(q[j],q[j+1],k-j),y=mix(T,B,i/n);g.drawImage(c,0,c.height*i/n,c.width,c.height/n,X(y)-W/2,y,W,(B-T)/n+.6)}g.globalAlpha=1},
 score:s=>s.goal.reduce((a,g,k)=>a+1-cl((Math.abs(s.r[k]-g)-2.5-s.ease)/9,0,1),0)/5,
 late(s){s.k<2?s.fail():s.end(this.score(s)*.9)},
 draw(s,g){
  g.fillStyle='#3f6b6a';g.fillRect(10,40,300,200);g.fillStyle='#487776';for(let x=10;x<310;x+=50)g.fillRect(x,40,25,200);g.fillStyle='#7a4a3a';g.fillRect(10,222,300,18);
  rr(g,240,212,66,30,4);fill(g,INK);rr(g,243,215,60,26,3);fill(g,CREAM);thing(s,g,273,217,62,86); // the real one, to look at
  oval(g,160,222,86,13,0,INK);oval(g,160,220,82,10,0,'#d9a066');if(!s.calm)for(let q=0;q<4;q++){const a=s.now*7+q*TAU/4;oval(g,160+Math.cos(a)*62,220+Math.sin(a)*7,7,2,0,'#b9804b')}
  const won=s.res>0,bust=s.out==='fail',Y=this.Y,wob=s.calm?0:(1-this.score(s))*1.6+(bust?4:0),X=y=>160+Math.sin(s.now*14+y*.03)*wob;
  const half=R=>[[R(0)*.96,218],...[0,1,2,3,4].map(k=>[R(k),Y(k)]),[R(4)*.9,81]];
  const edge=(p,q,x,go)=>{for(let j=0;j<p.length;j++){const i=q>0?j:p.length-1-j,a=p[i];if(!j){go?g.lineTo(x(a[1])+q*a[0],a[1]):g.moveTo(x(a[1])+q*a[0],a[1]);continue}const b=p[q>0?i-1:i+1],m=(b[1]+a[1])/2;g.bezierCurveTo(x(b[1])+q*b[0],m,x(a[1])+q*a[0],m,x(a[1])+q*a[0],a[1])}};
  const lump=half(k=>s.r[k]+(bust?Math.min(14,s.ot*40)*(k<2?1:-1):0)),path=()=>{g.beginPath();edge(lump,1,X,false);edge(lump,-1,X,true);g.closePath()};
  path();line(g,INK,6);fill(g,'#c98a68');g.save();path();g.clip();for(let k=0;k<6;k++)seg(g,90,216-k*27,230,212-k*27,'#a96c4e',2);g.fillStyle='#ffffff26';g.fillRect(118,60,14,170);g.restore();
  if(won)this.painted(s,g,X); // painted like the real one, bulges and all
  if(!won){const aim=half(k=>s.goal[k]);for(const q of[1,-1]){g.beginPath();edge(aim,q,()=>160,false);line(g,'#2b0a16aa',5);g.setLineDash([4,6]);line(g,CREAM,2.6);g.setLineDash([])}} // what it should become
  const k=Math.min(4,s.k),y=Y(k),hot=Math.abs(s.r[k]-s.goal[k])<5;
  if(s.res===null)for(const q of[-1,1]){const x=160+q*s.goal[k];seg(g,x,y-12,x,y+12,INK,8);seg(g,x,y-12,x,y+12,hot?TEAL:'#fff',4.5);paw(g,X(y)+q*(s.r[k]+17),y,-q*Math.PI/2,.82)}
  // it has opinions about being squeezed
  if(won)return this.lamps(s,g);const f=Math.min(s.sq,1),ey=Y(4)-2,o=.75+f*.5;for(const q of[-1,1]){const x=X(ey)+q*8.5;dot(g,x,ey,7*o+1,INK);eye(g,x,ey,7*o,q*(bust?-1:0),f>.3?1:0)}
  oval(g,X(ey),ey+15,bust?6:3+f*3,2+f*5,0,INK);this.lamps(s,g)},
 lamps(s,g){for(let q=0;q<5;q++){const v=this.Y(q);dot(g,32,v,7.5,INK);dot(g,32,v,5.5,q<s.k?s.bad.includes(q)?RED:TEAL:q==s.k?'#fff':'#6d9493')}}};

// wires: the way to cut the power. The sparks fall down their wires like clockwork; snip a wire while no spark is between the scissors.
const SHORT=26,SNIP=142,GAP=116;
G.wires={T:7,ctl:'pick',lines:['Night night, museum','Dark, with a smell of toast','Dark. So are your ears','Fully charged bunny'],
 init(s){s.sel=0;s.off=[-1,-1,-1,-1];s.zap=0;s.zaps=0;s.P=[1.12,1.3,1.02,1.22].map(p=>(p+s.rnd()*.1)*(1+.08*s.ease));s.f=s.P.map(()=>s.rnd());s.sh=SHORT-7*s.ease},
 X:k=>49+k*74,
 y(s,k,t){return SNIP-GAP/2+(((t/s.P[k]+s.f[k])%1+1)%1)*GAP}, // the spark nearest to the scissors; the others follow at the same distance
 hot(s,k){return Math.abs(this.y(s,k,s.t)-SNIP)<s.sh},
 step(s,dt,i){s.zap=Math.max(0,s.zap-dt);s.mood=1-s.zap*1.5-s.zaps*.1;if(i.dirx)s.sel=(s.sel+i.dirx+4)%4;let go=i.act;if(i.num>=1&&i.num<=4){s.sel=(i.num|0)-1;go=true}if(i.p&&(i.moved||i.tap)&&i.p.y>38&&i.p.y<242){s.sel=cl(Math.round((i.p.x-49)/74),0,3);if(i.tap)go=true}
  if(!go||s.zap>.2)return;const k=s.sel;if(s.off[k]>=0)return;
  if(this.hot(s,k)){s.zap=.5;s.zaps++;s.slip(3,this.X(k),SNIP-20,'bzzap!');if(s.zaps>4)s.fail();return}
  s.off[k]=s.t;s.yay(this.X(k),SNIP);if(s.off.every(q=>q>=0))return s.end(1-.23*s.zaps-.35*cl((s.t-4-s.ease)/2.6,0,1));for(let q=1;q<4&&!i.tap;q++)if(s.off[(k+q)%4]<0){s.sel=(k+q)%4;break}},
 late(s){s.fail()},
 draw(s,g){
  const won=s.res>0,dk=won?smooth(cl((s.calm?1:s.ot)/.3,0,1)):0;g.fillStyle='#8aa3a4';g.fillRect(10,40,300,200);rr(g,16,46,288,188,10);line(g,'#6d8788',4);for(const[x,y]of[[26,56],[294,56],[26,224],[294,224]])dot(g,x,y,4,'#54696a');
  rr(g,16,SNIP-s.sh,288,s.sh*2,8);fill(g,'#75908f'); // no spark in here, please
  const C=[RED,'#ffd166',TEAL,'#8b5a86'];
  for(let k=0;k<4;k++){const x=this.X(k),cut=s.off[k]>=0,on=k==s.sel&&s.res===null&&!cut,w=(a,b)=>{seg(g,x,a,x,b,INK,15);seg(g,x,a,x,b,C[k],9);seg(g,x-2,a,x-2,b,'#ffffff55',2)};
   if(cut){for(const[y,q]of[[SNIP-18,1],[SNIP+20,-1]])for(let j=-1;j<2;j++)seg(g,x+j*2.5,y,x+j*6,y+q*8,INK,2.6);w(40,SNIP-24);w(SNIP+26,240);continue}
   w(40,240);if(on){rr(g,x-31,SNIP-s.sh,62,s.sh*2,10);line(g,INK,7);rr(g,x-31,SNIP-s.sh,62,s.sh*2,10);line(g,this.hot(s,k)?RED:'#fff',3.5)}
   if(s.out!=='done')for(const y of[-GAP,0,GAP].map(q=>this.y(s,k,s.t)+q)){if(y<20||y>262)continue;at(g,x,y,s.calm?0:(s.now*18|0)%2*.4,()=>{star(g,0,0,23,INK);star(g,0,0,19,'#fff27a');dot(g,0,0,9,INK);dot(g,0,0,7.5,'#fff27a')});for(const q of[-1,1])eye(g,x+q*3.6,y,3.4,0,1)}
   if(on)at(g,x+20,SNIP,0,()=>{for(const q of[-1,1])at(g,0,0,q*(.42+(s.calm?0:Math.sin(s.now*8)*.06)),()=>{rr(g,-27,-3.5+q,30,7,3);fill(g,INK);rr(g,-25,-2+q,27,4,2);fill(g,'#eef4f5');seg(g,2,0,10,0,INK,5);g.beginPath();g.arc(16,q*2,6,0,TAU);line(g,CORAL,4)})})}
  if(s.zap>0||s.out==='fail'){const j=s.calm?0:Math.sin(s.now*70)*3;at(g,cl(this.X(s.sel)+j,60,260),200,0,()=>{for(const q of[-1,1])at(g,q*9,-16,q*.5,()=>{oval(g,0,-12,8,19,0,INK);oval(g,0,-12,5,16,0,'#54464c')});dot(g,0,0,24,INK);dot(g,0,0,21,'#54464c');for(const q of[-1,1])eye(g,q*8,-3,7,0,0);oval(g,0,10,5,3.5,0,INK);seg(g,-14,-26,-19,-40,'#d7dfe0',2.5);seg(g,14,-26,19,-40,'#d7dfe0',2.5)})} // well done, in both senses
  if(dk>0){g.globalAlpha=dk*.88;g.fillStyle='#101a3a';g.fillRect(10,40,300,200);g.globalAlpha=1;if(dk>.6)for(const[x,y]of[[86,112],[214,120],[150,186],[250,196]])for(const q of[-1,1])eye(g,x+q*9,y,7,q*.3,0)}}};

// fuses: the guard puts the light on again. The fuse in your paw fits one hole only.
const FORM=(g,k,r)=>{g.beginPath();if(!k)g.arc(0,0,r*.92,0,TAU);else if(k==1)g.rect(-r*.84,-r*.84,r*1.68,r*1.68);else if(k==2){g.moveTo(0,-r*1.08);g.lineTo(r*1.08,r*.82);g.lineTo(-r*1.08,r*.82)}else for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.56:r*1.18;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}if(k!=1)g.closePath()};
const mixed=(r,n)=>{const a=Array.from({length:n},(_,i)=>i);for(let i=n-1;i;i--){const j=r()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
G.fuses={T:7,ctl:'pick',mute:true,lines:['And there was light','Light, eventually','It hums. Do not ask','Still very dark'],
 init(s){s.box=mixed(s.rnd,4);s.todo=mixed(s.rnd,4);s.n=0;s.sel=0;s.in=[0,0,0,0];s.miss=0;s.bz=0;s.at=0},
 X:k=>49+k*74,
 step(s,dt,i){s.bz=Math.max(0,s.bz-dt);s.at+=dt;if(i.dirx)s.sel=(s.sel+i.dirx+4)%4;let go=i.act;if(i.num>=1&&i.num<=4){s.sel=(i.num|0)-1;go=true}if(i.p&&(i.moved||i.tap)&&i.p.y>38&&i.p.y<242){s.sel=cl(Math.round((i.p.x-49)/74),0,3);if(i.tap)go=true}
  if(!go||s.bz>.15||s.at<.12)return;const k=s.sel;if(s.in[k])return;
  if(s.box[k]!=s.todo[s.n]){s.bz=.4;s.miss++;s.mood=Math.max(.2,s.mood-.25);s.slip(2,this.X(k),104,'bonk');return}
  s.in[k]=1;s.n++;s.at=0;s.yay(this.X(k),104);if(s.n>3)s.end(1-.2*s.miss-.4*cl((s.t-3.3-s.ease)/3.2,0,1))},
 late(s){s.n>2?s.end(.1):s.fail()}, // three of four will do, badly
 fuse(g,k,r){g.lineJoin='round';FORM(g,k,r);line(g,INK,7);fill(g,[RED,TEAL,'#ffd166','#c9a0e6'][k]);for(const q of[-1,1])eye(g,q*r*.3,k==2?r*.2:-r*.05,r*.24,0,-1);g.beginPath();g.arc(0,k==2?r*.42:r*.2,r*.24,.2,Math.PI-.2);line(g,INK,2.6)},
 draw(s,g){
  g.fillStyle='#26304f';g.fillRect(10,40,300,200);g.globalAlpha=s.res>0?1:s.n*.09;g.fillStyle='#ffe6a8';g.fillRect(10,40,300,200);g.globalAlpha=1;
  rr(g,14,50,292,100,12);fill(g,INK);rr(g,17,53,286,94,10);fill(g,'#8aa3a4');
  for(let k=0;k<4;k++){const x=this.X(k);if(k==s.sel&&s.res===null){rr(g,x-34,59,68,82,10);line(g,INK,7);rr(g,x-34,59,68,82,10);line(g,'#fff',3.5)}
   at(g,x+(s.bz>0&&k==s.sel&&!s.calm?Math.sin(s.now*70)*3:0),100,0,()=>{if(s.in[k])this.fuse(g,s.box[k],21);else{g.lineJoin='round';FORM(g,s.box[k],25);line(g,'#54696a',6);fill(g,INK)}})}
  if(s.n<4){const u=s.calm?1:smooth(cl(s.at*6,0,1)),x=mix(160,this.X(s.sel),.35),y=mix(236,186,u);paw(g,x,y+34,0,1);at(g,x,y,s.calm?0:Math.sin(s.now*5)*.06,()=>this.fuse(g,s.todo[s.n],25))}
  else at(g,160,182,0,()=>{for(let q=0;q<8;q++){const a=q*TAU/8+(s.calm?0:s.now);seg(g,Math.cos(a)*30,Math.sin(a)*30,Math.cos(a)*37,Math.sin(a)*37,INK,4)}dot(g,0,0,25,INK);dot(g,0,0,22,'#ffd166');for(const q of[-1,1])eye(g,q*8,-3,6,0,0);g.beginPath();g.arc(0,5,8,.2,Math.PI-.2);line(g,INK,3)})}};

// ---------- the card and the shared rules ----------
const KINDS=[['level','Off the hook','Push the bubble to the middle'],['threads','Tripwire tangle','Follow the red thread, snip it'],['swap','Same weight','Hold to pour. Stop when level'],['screws','Four stubborn screws','Unscrew in circles. Not too fast'],['glass','Snail’s pace','Cut the glass. Follow the snail'],['lullaby','Sleeping alarm','Tap when the bubble is full'],['teeth','Key and lock','Slide the key’s teeth to fit'],['dial','Listen in','Turn until the ear stands up'],['copycat','Copycat','Remember the colours, then tap'],['snap','Say carrots','Tap when it fits the corners'],['sketch','Cubicle artist','Copy the photo'],['cut','Clean cut','Cut around it. Not too fast'],['jailbreak','Jailbreak','Hold to reach, release to stop'],['cuffs','Click, click','Click both cuffs shut'],['slip','Slippery paws','Slip your paws out'],['clay','Clay twin','Hold to squeeze to the line'],['wires','Lights out','Snip all four between sparks'],['fuses','Fuse box','Tap the hole that it fits']].map(([id,name,hint])=>({id,name,hint}));
const BY={f:['level','threads'],v:['swap','lullaby'],s:['screws','glass','teeth'],S:['dial'],D:['teeth']};
function pick(l){const k=l&&BY[l.k]?l.k:'f',o=l&&l.locked&&k!='S'?BY.D:BY[k];return o[hash(k+':'+(l&&(l.seed??l.id)||0))%o.length]}

function controls(g,s){ // which keys or gestures, shown until the controls are first used
 const c=G[s.id].ctl,a=Math.min(cl(1-s.used*5,0,1),cl((2.4-s.t)*4,0,1));if(a<=0||c=='pots'||c=='own'||s.res!==null)return;g.save();g.globalAlpha=a;const keys=s.touch?[]:{lr:['←','→'],udtap:['↑','↓','E'],hold:['E'],spin:['←','→'],round:['E'],tap:['E'],lrspin:['←','→'],pick:['←','→','E'],grid:['←','→','↑','↓']}[c]||[];
 const w=keys.length*30+(keys.length?22:0)+34,x0=160-w/2,y=0,k=s.calm?0:s.now;g.translate({screws:112,teeth:122,dial:104}[s.id]||160,{level:176,teeth:66,threads:222,cut:222,dial:224,screws:224}[s.id]||218);g.scale(.88,.88);g.translate(-160,0);rr(g,x0-8,y-20,w+16,40,12);fill(g,'#2b0a16e8');
 keys.forEach((t,i)=>{const on=!s.calm&&(c=='hold'||c=='round'?k%1.4<.9:(k*2.4|0)%keys.length==i);cap(g,t,x0+15+i*30,y+(on?3:0))});let x=x0+keys.length*30;if(keys.length){text(g,'or',x+9,y,14,CREAM);x+=22}
 const spin=c=='spin'||c=='round'||c=='lrspin',m=k*4;finger(g,x+16+(spin?Math.cos(m)*7:c=='lr'?Math.sin(m)*8:0),y+(spin?Math.sin(m)*6:c=='tap'||c=='udtap'?Math.abs(Math.sin(m*.7))*4:0));g.restore()}

function shell(g,s,rect){
 const k=Math.min(rect.w/CARD.w,rect.h/CARD.h),grow=s.calm?1:s.ph0?.9+.1*smooth(cl(s.pt/INTRO*1.6,0,1)):1,sh=s.calm?0:s.shake*5;
 g.save();g.globalAlpha=1;g.globalCompositeOperation='source-over';g.shadowBlur=0;g.setLineDash([]);g.lineJoin='round';g.lineCap='round';
 g.translate(rect.x+rect.w/2,rect.y+rect.h/2);g.scale(k*grow,k*grow);g.translate(-160+Math.sin(s.now*71)*sh,-138+Math.cos(s.now*57)*sh*.5);
 rr(g,0,3,320,273,18);fill(g,'#16040b');rr(g,0,0,320,273,18);fill(g,INK);rr(g,2,2,316,269,16);line(g,s.flash>0?RED:s.res>0?TEAL:'#8d5460',2.5);
 const top=s.res!==null&&['snap','cut'].includes(s.id);if(!top)text(g,s.hint,160,21.5,18,CREAM); // these two have something worth looking at, so the verdict goes where the hint was
 g.save();rr(g,10,40,300,200,10);g.clip();G[s.id].draw(s,g);g.lineCap='round';controls(g,s);
 for(const f of s.fx){const u=f.t/f.d;g.globalAlpha=1-u*u;if(f.k=='star'){const r=s.calm?18:10+u*32;star(g,f.x+Math.cos(f.a)*r,f.y+Math.sin(f.a)*r,7*(1-u*.6),f.c)}
  else{const y=f.y-(s.calm?0:u*20);for(let i=0;i<5;i++){const a=i*TAU/5+.3,r=25+(s.calm?0:u*12);seg(g,f.x+Math.cos(a)*r*1.3,f.y+Math.sin(a)*r,f.x+Math.cos(a)*(r+9)*1.3,f.y+Math.sin(a)*(r+9),CREAM,3)}g.font='800 18px Figtree,system-ui,sans-serif';const w=g.measureText(f.text).width,x=cl(f.x,20+w/2,300-w/2);rr(g,x-w/2-7,y-13,w+14,26,8);fill(g,RED);text(g,f.text,x,y+1,18,INK)}}
 g.globalAlpha=1;
 if(top)g.restore();
 if(s.res!==null){const u=s.calm?1:smooth(cl(s.ot*6,0,1)),w=s.why||G[s.id].lines[s.res<0?3:s.res>=.8?0:s.res>=.45?1:2],c=s.res<0?RED:s.res>=.45?TEAL:BRASS;at(g,160,top?22:['copycat','level','jailbreak','cuffs','slip'].includes(s.id)?214:s.id=='fuses'?222:s.id=='clay'?60:['teeth','threads','swap','glass','dial'].includes(s.id)?212:72,s.calm?0:-.03,()=>{g.scale(1.25-.25*u,1.25-.25*u);g.globalAlpha=u;g.font='800 18px Figtree,system-ui,sans-serif';const m=g.measureText(w).width+28;rr(g,-m/2,-18,m,40,10);fill(g,INK);rr(g,-m/2,-20,m,40,10);fill(g,c);text(g,w,0,0,18,INK)})}
 if(!top)g.restore();
 // a bunny eats the time that is left, one carrot long
 const free=s.T===Infinity,left=free?0:cl(1-s.t/s.T,0,1),m=s.res>0?1:s.res<0?0:cl(s.mood,0,1),X=30,Y=256,len=left*216,low=left<.25,bite=s.calm||s.res!==null?0:Math.abs(Math.sin(s.now*8))*1.5;
 if(len>3){g.beginPath();g.moveTo(52,Y-3-len*.018);g.lineTo(52+len,Y-8.5);g.quadraticCurveTo(58+len,Y,52+len,Y+8.5);g.lineTo(52,Y+3+len*.018);g.closePath();fill(g,low?RED:'#f08a3c');for(let q=16;q<len;q+=26)seg(g,52+q,Y-3,54+q,Y+1,'#2b0a1655',2);for(let q=-1;q<2;q++)at(g,55+len,Y,q*.5,()=>oval(g,9,0,10,3.6,0,'#7fb069'))}
 if(free&&s.res===null&&G[s.id].foot)G[s.id].foot(s,g); // no clock: the button lies where the carrot would be
 for(const q of[-1,1])at(g,X+q*6,Y-8,q*(.2+(1-m)*.8),()=>{oval(g,0,-5,4.6,8,0,CREAM);oval(g,0,-4.5,2,5,0,PINK)});dot(g,X,Y,12.5,CREAM);
 for(const q of[-1,1])if(m<.4){dot(g,X+q*4.6,Y-2,3.8,INK);dot(g,X+q*4.6,Y-2,2.4,'#fff')}else dot(g,X+q*4.6,Y-2,2.2,INK);oval(g,X+1,Y+5+bite*.4,3.5,m<.4?3.6:1.5+bite,0,INK);oval(g,X+1,Y+1.4,2.4,1.6,0,CORAL);
 g.restore()}

function start(id,opt){
 const def=Object.prototype.hasOwnProperty.call(G,id)?G[id]:null;if(!def||def.big&&!(MH.art&&MH.art.drawing))return null;opt=opt||{};let dead=false,rep=[0,0],last=[0,0],pd=false,grab=false,armH=false,armP=false,mute=0,quiet=0,lp=null;
 const calm=opt.calm??!!(typeof matchMedia=='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const sfx=n=>{try{if(MH.audio&&MH.audio.play)MH.audio.play(n)}catch(e){}};
 const s={id,opt,hint:KINDS.find(k=>k.id==id).hint,t:0,T:def.T,now:0,pt:0,ph0:true,ot:0,res:null,out:null,rnd:rng(hash(id+':'+(opt.seed??0))),ease:cl(num(+opt.ease),0,1),calm,sfx,touch:!!opt.touch,mood:1,shake:0,flash:0,used:0,beat:0,told:-1,missed:0,fx:[],
  // every mistake is heard once: tell() is silent for a second word about the same moment, and always in jail and for the guard
  tell(r){if(def.mute||s.told===s.beat)return;s.told=s.beat;s.missed++;opt.onNoise&&opt.onNoise(r)},
  slip(r,x,y,t){s.shake=1;s.flash=.35;s.fx.push({k:'word',x,y:cl(y,75,215),text:t,t:0,d:.7});if(r>0){s.tell(r);if(quiet<=0){quiet=.3;sfx('miss')}}},
  yay(x,y){for(let i=0;i<6;i++)s.fx.push({k:'star',x,y,a:i*TAU/6+.4,c:i%2?TEAL:CREAM,t:0,d:.5});sfx('click')},
  end(v){if(s.res!==null)return;s.res=cl(num(v),.05,1);s.out='done';if(s.res>.45)s.yay(160,130);if(s.res<.35){if(!s.missed)s.tell(3);s.slip(0,160,140,'oops')}},
  fail(x,y){if(s.res!==null)return;s.res=-1;s.out='fail';s.tell(4);s.slip(0,x||160,y||140,'uh oh')},
  wake(){s.open=1;s.stir++;s.stir>4?s.fail():s.slip(2,214,190,'hmf?')}};
 s.kind=['f','v','s','S'].includes(opt.kind)?opt.kind:FOR[id]||'s';s.piece=s.kind!='f'&&MH.art&&MH.art.piece?MH.art.piece(s.kind,opt.seed??0,!!opt.prize):null;
 def.init(s);
 return{id,state:s,big:!!def.big,get result(){return s.res},get over(){return dead},
  cancel(){if(!dead&&def.leave)def.leave(s);dead=true},
  frame(ctx,rect,dt,inp){
   if(dead)return;dt=cl(num(dt),0,.1);inp=inp||{};s.now+=dt;s.fd=dt;
   if(def.big){if(rect&&rect.w>120&&rect.h>120){s.L=lay(rect,s.a);s.beat++;if(s.res===null)def.input(s,dt,inp);else s.ot+=dt;if(ctx)def.board(s,ctx,rect)}
    if(s.res!==null&&s.ot>=def.outro&&!dead){dead=true;opt.onDone&&opt.onDone(s.res,s.extra)}return}
   const k=rect?Math.min(rect.w/CARD.w,rect.h/CARD.h):0,has=k>0&&Number.isFinite(inp.px)&&Number.isFinite(inp.py);
   const p=has?{x:(inp.px-rect.x-rect.w/2)/k+160,y:(inp.py-rect.y-rect.h/2)/k+138}:null,inside=p&&p.x>-10&&p.x<330&&p.y>-10&&p.y<290,raw=!!inp.pdown&&!!p;
   if(!inp.hold)armH=true;if(!raw)armP=true; // whatever button opened the game must be let go first
   const tap=raw&&!pd&&armP&&inside,down=raw&&armP&&(tap||grab);grab=down;pd=raw;if(tap)mute=.12;else mute-=dt; // a click may also arrive as act: count it once
   const moved=!!p&&!!lp&&Math.abs(p.x-lp.x)+Math.abs(p.y-lp.y)>1;lp=p;
   const ax=cl(num(inp.ax),-1,1),ay=cl(num(inp.ay),-1,1),st=[ax,ay].map((v,i)=>{const d=v>.4?1:v<-.4?-1:0;let o=0;if(d!=last[i]){o=d;rep[i]=.26}else if(d&&(rep[i]-=dt)<=0){o=d;rep[i]+=.11}last[i]=d;return o});
   const act=!!inp.act&&mute<=0&&!down,i={ax,ay,dirx:st[0],diry:st[1],act,hold:!!inp.hold&&armH&&!down,tap,down,p,moved,num:num(inp.num),done:!!inp.done};
   s.shake=Math.max(0,s.shake-dt*4);s.flash-=dt;quiet-=dt;for(const f of s.fx)f.t+=dt;s.fx=s.fx.filter(f=>f.t<f.d);
   if(s.ph0){s.pt+=dt;if(s.pt>=INTRO)s.ph0=false}
   else if(s.res===null){
    if(s.used||act||i.hold||down||st[0]||st[1])s.used+=dt;
    const n=Math.max(1,Math.ceil(dt*60-.01)),h=dt/n;for(let j=0;j<n&&s.res===null;j++){s.beat++;s.t+=h;if(s.t>=s.T){s.t=s.T;def.late(s);break}def.step(s,h,i);i.act=i.tap=i.moved=i.done=false;i.dirx=i.diry=i.num=0}
   }else s.ot+=dt;
   if(ctx&&rect&&k>0)shell(ctx,s,rect);
   if(s.res!==null&&s.ot>=(def.outro||OUTRO)&&!dead){dead=true;opt.onDone&&opt.onDone(s.res,s.extra||{})}}}}
MH.games={KINDS,CARD,pick,start,has:id=>Object.prototype.hasOwnProperty.call(G,id)};
})();
