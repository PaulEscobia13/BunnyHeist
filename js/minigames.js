// BunnyHeist: twelve little stealing games, each drawn on one compact card. Pure 2D canvas, no DOM, runs headless (ctx may be null).
// MH.games.start(id,{seed,ease,onNoise,onDone,touch,calm,shapes,palette}) -> run. Call run.frame(ctx,rect,dt,input) every frame, run.cancel() to walk away.
// run.result is null until the game is decided, then the score (or -1); a short flourish follows and onDone(score,extra) fires once at its end.
// copycat's and sketch's extra is {picks:[5 colours or null], tilt (radians, + is clockwise)}; snap's is {photo: its score}; cut passes on the sketch's picks and tilt. opts.photo (0..1) blurs the sketch's reference.
// 'snap', 'sketch' and 'cut' are started by id only, with the painting's seed; cut then hangs the drawing just made for that seed (or one from opts.picks).
// input.num (1 to 4, pressed this frame) is optional and picks a pot directly.
window.MH=window.MH||{};
(()=>{
const TAU=Math.PI*2,INK='#2b0a16',CREAM='#fbeee3',CORAL='#e2705c',TEAL='#2fd0c4',GLASS='#2fa7a0',BRASS='#d9a441',WOOD='#d9a066',RED='#ff4d5e',PLUM='#2b0a26',PINK='#f4a9a0';
const CARD={w:320,h:276},INTRO=.35,OUTRO=.65; // every game is over within 8 seconds (the sketch 9), intro and flourish included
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
  const b=s.b,tilt=s.out==='fail'?.5*Math.sign(b||1):-b*.13,up=smooth(cl(s.lift,0,1))*22+(s.res>0?s.ot*14:0),sick=cl(Math.abs(b)*1.3-.25,0,1),lx=cl(b*1.4,-1,1);
  g.fillStyle=CORAL;g.fillRect(10,40,300,200);for(let x=24;x<310;x+=28){g.fillStyle='#e87d68';g.fillRect(x,40,12,200)}
  rr(g,104,73,112,112,3);fill(g,'#ee9583');dot(g,160,68,5,INK);dot(g,160,66,4,BRASS); // the clean patch it leaves behind
  at(g,160,126-up,tilt,()=>{
   seg(g,-32,-54,0,-66,INK,2);seg(g,32,-54,0,-66,INK,2);
   rr(g,-60,-58,120,116,6);fill(g,INK);rr(g,-57,-55,114,110,5);fill(g,BRASS);rr(g,-47,-45,94,90,2);fill(g,'#285e63');
   // His Grace the Duke of Turnip
   for(const[x,y,a,q]of[[-10,-34,5,-.5],[4,-36,5,.1],[16,-32,5,.7]])oval(g,x,y,a,14,q,'#7fb069');
   g.fillStyle='#17324a';g.beginPath();g.moveTo(-40,45);g.quadraticCurveTo(0,14,40,45);g.fill();
   dot(g,0,2,28,sick>.5?'#b9cf8a':'#f6e3dc');g.beginPath();g.arc(0,2,28,Math.PI*1.06,Math.PI*1.94);g.quadraticCurveTo(0,-2,-27,-3);fill(g,sick>.5?'#93a765':'#b4557c');
   eye(g,-10,2,6.5,lx,0);eye(g,11,2,6.5,lx,0);g.beginPath();g.arc(11,2,9.5,0,TAU);line(g,BRASS,2.4);seg(g,20,5,24,20,BRASS,1.6);
   g.beginPath();if(sick>.5){for(let i=0;i<=12;i++)g.lineTo(-10+i*1.8,19+Math.sin(i*1.5)*2)}else{g.moveTo(-13,15);g.quadraticCurveTo(-5,10,0,14);g.quadraticCurveTo(6,10,14,15)}line(g,INK,3)});
  const c=Math.cos(tilt)*66,d=Math.sin(tilt)*66;paw(g,160-c,140-up-d,.15);paw(g,160+c,140-up+d,-.15);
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
  const X0=48,X1=246,N=30,show=s.cut>=0;
  const stroke=(t,a,b,c,w)=>{g.beginPath();for(let k=0;k<=N;k++){const u=mix(a,b,k/N);g.lineTo(mix(X0,X1,u),this.y(s,t,u))}line(g,c,w)};
  g.lineCap='butt';const K=s.path[0].length-1;
  for(let k=0;k<K;k++)for(let q=0;q<s.n;q++){const t=k%2?s.n-1-q:q,a=k/K,b=(k+1)/K;stroke(t,a+(k?.012:0),b,'#3d1530',12);stroke(t,a,Math.min(1,b+.004),'#e9cfa8',5)}
  g.lineCap='round';if(show)stroke(s.want,0,1,s.cut==s.good?TEAL:RED,5.5);else stroke(s.want,0,.1+.3*s.ease,RED,7);
  for(let t=0;t<s.n;t++){const y=this.slotY(s,t),m=t==s.want,sh=m&&show&&s.cut!=s.good&&!s.calm?Math.sin(s.now*60)*4:0; // little bells, one of them marked
   at(g,32+sh,y,0,()=>{g.beginPath();g.moveTo(-14,8);g.quadraticCurveTo(-9,4,-9,-3);g.arc(0,-3,9,Math.PI,0);g.quadraticCurveTo(9,4,14,8);g.closePath();fill(g,m?RED:'#8d5f73');dot(g,0,11,3.6,m?CREAM:'#8d5f73');if(m)star(g,0,-1,6,CREAM)})}
  for(let k=0;k<s.n;k++){const y=this.slotY(s,k),cut=k==s.cut,on=k==s.sel&&!show;
   if(cut)at(g,X1,y,0,()=>{g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-4,14,12,14,6,26);line(g,'#e9cfa8',5)});else seg(g,X1,y,276,y,'#e9cfa8',5);
   dot(g,288,y,on?14:10,on?TEAL:'#8d5f73');dot(g,288,y,4.5,PLUM);
   if(k==s.sel){const o=show?0:.42+(s.calm?0:Math.sin(s.now*7)*.08);at(g,254,y,0,()=>{for(const q of[-1,1])at(g,0,0,q*o,()=>{rr(g,-26,-3+q,28,6,3);fill(g,'#dfe9ea');seg(g,2,0,12,0,INK,5);g.beginPath();g.arc(18,q*2,6.5,0,TAU);line(g,CORAL,4)});dot(g,0,0,3,INK)})}}
  for(let i=0;i<3;i++)dot(g,146+i*14,231,4.5,i<s.round||show&&i==s.round?TEAL:'#8d5f73')}};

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
  const T=s.tilt,cx=160,cy=104,L=88,ax=cx-Math.cos(T)*L,ay=cy+Math.sin(T)*L,bx=cx+Math.cos(T)*L,by=cy-Math.sin(T)*L,won=s.res>0,bad=s.out==='fail';
  rr(g,130,202,60,12,5);fill(g,INK);seg(g,cx,cy,cx,204,INK,11);seg(g,cx,cy,cx,204,BRASS,7);
  g.beginPath();g.arc(cx,cy,30,-Math.PI*.72,-Math.PI*.28);line(g,INK,3);seg(g,cx,cy-24,cx,cy-36,GLASS,5); // aim the needle at the green notch
  at(g,cx,cy,-T,()=>{seg(g,0,0,0,-28,RED,4);rr(g,-L-4,-5,L*2+8,10,5);fill(g,INK);rr(g,-L-2,-3,L*2+4,6,3);fill(g,BRASS)});dot(g,cx,cy,8,INK);dot(g,cx,cy,5,CREAM);
  const pan=(x,y)=>{seg(g,x,y,x-34,y+62,INK,2);seg(g,x,y,x+34,y+62,INK,2);g.beginPath();g.ellipse(x,y+62,40,11,0,0,Math.PI);g.closePath();fill(g,INK);g.beginPath();g.ellipse(x,y+62,37,8,0,0,Math.PI);g.closePath();fill(g,BRASS)};
  pan(ax,ay);pan(bx,by);
  const f=cl(s.sand,0,1.45),sx=ax,sy=ay+62,wd=9+f*9,ht=22+f*18; // the sock, fattening up
  at(g,sx,sy,0,()=>{g.beginPath();g.moveTo(-wd,-ht);g.lineTo(wd,-ht);g.quadraticCurveTo(wd+5*f,-12,wd+10,-7);g.quadraticCurveTo(wd+12,0,wd+2,0);g.lineTo(-wd,0);g.quadraticCurveTo(-wd-6*f,-ht/2,-wd,-ht);line(g,INK,5);fill(g,CORAL);
   for(let i=1;i<3;i++)seg(g,-wd+1,-ht*i/3,wd-1,-ht*i/3,CREAM,4);rr(g,-wd-3,-ht-6,wd*2+6,9,4);fill(g,CREAM);const o=s.sand>.8?1:.4+f*.5;eye(g,-5,-ht*.62,5.5*o+1,.5,s.flow>.05?-1:0);eye(g,7,-ht*.62,5.5*o+1,-.5,s.flow>.05?-1:0);if(won){seg(g,0,-ht-4,2,-ht-22,'#7fb069',3);star(g,2,-ht-25,9,BRASS)}});
  const vx=bad?bx+s.ot*40:bx,vy=won?by+62-smooth(cl(s.ot*2.6,0,1))*74:bad?by+62+s.ot*30:by+62,wob=(s.calm?0:cl(s.tv*.25,-.14,.14))+(bad?s.ot*2.4:0);
  at(g,vx,vy,wob,()=>{const p=()=>{g.beginPath();g.moveTo(-12,0);g.bezierCurveTo(-34,-18,-24,-42,-9,-46);g.lineTo(-13,-56);g.lineTo(13,-56);g.lineTo(9,-46);g.bezierCurveTo(24,-42,34,-18,12,0);g.closePath()};p();line(g,INK,5);fill(g,GLASS);g.save();p();g.clip();g.fillStyle=CREAM;g.fillRect(-40,-32,80,5);g.fillRect(-40,-16,80,5);for(let i=-3;i<4;i++)dot(g,i*11,-22,3,BRASS);g.restore()});
  if(!bad){const r=s.idle/s.whip;paw(g,won?vx+24:mix(300,bx+32,cl(r*1.3,0,1)),won?vy-20:by+36,-1.1,.9);if(r>.05&&!won){g.beginPath();g.arc(bx,by+32,40,-Math.PI/2,-Math.PI/2+TAU*cl(r,0,1));line(g,TEAL,5)}}
  const pour=s.flow>.03;if(pour){seg(g,ax+4,66,ax,sy-ht,'#c98f4e',2+s.flow*11);if(!s.calm)for(let i=0;i<4;i++)dot(g,ax+Math.sin(s.now*31+i*2)*(4+i*2),70+((s.now*260+i*29)%Math.max(10,sy-ht-70)),1.6,'#c98f4e')}
  at(g,ax+22,58,pour?-.95:-.2,()=>{rr(g,-19,-15,38,30,7);fill(g,INK);rr(g,-17,-13,34,26,6);fill(g,'#8b5a86');rr(g,-21,-10,8,20,3);fill(g,CREAM);text(g,'sand',4,1,12,CREAM)})}};

G.screws={T:7,ctl:'spin',lines:['Smooth as butter','Hardly a squeak','Very squeaky indeed','EEEEEEEEK'],
 init(s){s.i=0;s.tw=0;s.heat=0;s.stuck=0;s.sq=0;s.net=0;s.top=0;s.ang=0;s.key=0;s.stub=[0,0,0,0].map(()=>.94+s.rnd()*.12);s.pa=null;s.pend=0},
 turn(s,f){if(s.stuck>0)return;s.tw+=f;s.heat+=f*1.9*s.stub[s.i]*(1-.3*s.ease);
  if(s.heat>1){s.sq++;s.heat=.5;s.tw=Math.max(0,s.tw-.15);s.stuck=.28;s.slip(2.2,160+(s.rnd()-.5)*90,90,'squeak');if(s.sq>7)return s.fail()}
  if(s.tw>=1){s.tw=0;s.i++;s.net=s.top=0;s.heat*=.5;s.yay(160,140);if(s.i>3)s.end(1-.1*s.sq-.12*cl((s.t-5.9)/1.1,0,1))}},
 step(s,dt,i){
  s.heat*=Math.exp(-1.5*dt);s.stuck-=dt;s.mood=1-s.heat;
  if(s.pend>0){const d=Math.min(s.pend,dt*2.6);s.pend-=d;s.ang+=d*5.6;this.turn(s,d);if(s.out)return} // a key press is one short twist
  const d=i.ax>.4?1:i.ax<-.4?2:i.ay>.4?3:i.ay<-.4?4:0;if(d&&d!=s.key){s.key=d;s.pend=Math.min(.3,s.pend+.2)}
  if(i.down){const x=i.p.x-160,y=i.p.y-140;if(x*x+y*y>150){const a=Math.atan2(y,x);if(s.pa!==null){const da=cl(adiff(s.pa,a),-1.2,1.2);s.net+=da;s.ang+=da;const m=Math.abs(s.net);if(m>s.top){const f=(m-s.top)/(TAU*1.2);s.top=m;this.turn(s,f)}}s.pa=a}}else s.pa=null},
 late(s){const f=(s.i+s.tw)/4;f<.2?s.fail():s.end((f-.1*s.sq)*(.6+.4*f))},
 screw(g,x,y,r,a,h,face){dot(g,x,y,r+3,INK);dot(g,x,y,r,h>.75?'#f08a78':'#d9dfe0');g.beginPath();g.arc(x,y,r*.88,Math.PI*1.1,Math.PI*1.6);line(g,'#ffffffaa',r*.08);
  at(g,x,y,a,()=>{rr(g,-r*.72,r*.16,r*1.44,r*.2,r*.08);fill(g,INK);
   if(face){for(const q of[-1,1]){const ex=q*r*.33,ey=-r*.26,er=r*(.17+.08*h);if(face>1){g.beginPath();for(let k=0;k<16;k++)g.lineTo(ex+Math.cos(k*.8)*k*er*.07,ey+Math.sin(k*.8)*k*er*.07);line(g,INK,2)}else{dot(g,ex,ey,er+1.5,INK);eye(g,ex,ey,er,0,h);if(h>.45)seg(g,ex-q*r*.18,ey-r*.32,ex+q*r*.2,ey-r*.42,INK,3)}}
    if(h>.6){g.fillStyle=CREAM;for(let k=0;k<6;k++)g.fillRect(-r*.6+k*r*.21,r*.19,r*.16,r*.14)}}})},
 draw(s,g){
  g.fillStyle='#8f4f45';g.fillRect(10,40,300,200);rr(g,20,48,280,184,14);fill(g,INK);rr(g,23,51,274,178,12);fill(g,BRASS);rr(g,33,61,254,158,8);line(g,'#b98327',3);
  [[50,78],[262,78],[262,202],[50,202]].forEach(([x,y],k)=>{if(k<s.i){dot(g,x,y,13,'#8a5d18');dot(g,x+1,y+1,9,INK);g.beginPath();g.moveTo(x-5,y);g.lineTo(x-1,y+5);g.lineTo(x+7,y-6);line(g,TEAL,4)}else{if(k==s.i)dot(g,x,y,20,TEAL);this.screw(g,x,y,14,.5+k,0,0)}});
  const h=cl(s.heat,0,1),jig=s.calm?0:s.stuck>0?Math.sin(s.now*70)*3:0;
  g.beginPath();g.arc(160,140,72,0,TAU);line(g,'#7a4d12',11);g.beginPath();g.arc(160,140,72,-Math.PI/2,-Math.PI/2+TAU*(s.i>3?1:s.tw));line(g,TEAL,7);
  this.screw(g,160+jig,140-(s.i>3?0:s.tw*5),50+s.tw*3,s.ang,h,s.res>0?2:1);
  const pa=s.ang+.9;if(s.res===null)paw(g,160+Math.cos(pa)*72,140+Math.sin(pa)*72,(pa%TAU)-Math.PI/2,.8);
  at(g,300,140,0,()=>{rr(g,-16,-56,14,112,6);fill(g,INK);const q=h*106;rr(g,-13.5,53-q,9,Math.max(2,q),4);fill(g,h>.78?RED:h>.5?BRASS:TEAL);seg(g,-20,53-83,-1,53-83,CREAM,2)})}};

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
  rr(g,128,192,64,24,4);fill(g,CREAM); // a very pleased pear
  g.beginPath();g.moveTo(160,92);g.bezierCurveTo(178,92,176,122,188,140);g.bezierCurveTo(206,176,186,194,160,194);g.bezierCurveTo(134,194,114,176,132,140);g.bezierCurveTo(144,122,142,92,160,92);fill(g,BRASS);seg(g,160,93,166,80,'#7a4d12',5);
  const p=this.pt(s,s.c),lx=cl((p[0]-160)/60,-1,1),ly=cl((p[1]-142)/60,-1,1);eye(g,150,136,7,lx,ly);eye(g,170,136,7,lx,ly);g.beginPath();g.arc(160,150,8,.2,Math.PI-.2);line(g,INK,3);
  g.beginPath();g.moveTo(160,172);g.lineTo(144,164);g.lineTo(144,180);g.lineTo(176,164);g.lineTo(176,180);g.closePath();fill(g,CORAL);
  g.fillStyle='#8fe3dc3a';g.fillRect(10,40,300,200);g.fillStyle='#ffffff22';g.beginPath();g.moveTo(40,40);g.lineTo(84,40);g.lineTo(10,170);g.lineTo(10,96);g.fill();g.beginPath();g.moveTo(280,240);g.lineTo(298,240);g.lineTo(310,218);g.lineTo(310,188);g.fill();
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
  g.fillStyle='#33204d';g.fillRect(10,40,300,200);dot(g,58,80,20,'#f7e7c0');dot(g,67,74,17,'#33204d');for(const[x,y]of[[100,60],[30,126],[286,60],[180,62]])star(g,x,y,5,'#8d76ad');
  let nx=null,pv=0;for(const b of s.beats){if(b.t+.05>=s.t&&b.q===null){nx=b;break}pv=b.t}
  const from=nx?Math.max(pv+.1,nx.t-.85):0,u=nx?cl((s.t-from)/(nx.t-from),0,1):0,awake=s.out==='fail',br=s.calm?0:u*4,sq=s.pat*5;
  // the vase it sleeps on
  g.save();g.beginPath();g.moveTo(60,240);g.bezierCurveTo(48,214,70,196,108,194);g.lineTo(172,194);g.bezierCurveTo(210,196,232,214,220,240);g.closePath();line(g,INK,5);fill(g,GLASS);g.clip();g.fillStyle=CREAM;g.fillRect(40,214,200,7);g.restore();rr(g,92,186,96,12,5);fill(g,INK);rr(g,95,188,90,8,4);fill(g,CREAM);
  for(const[c,w]of[[INK,9],[CORAL,5]]){g.beginPath();g.moveTo(80,176);g.bezierCurveTo(50,190,50,150,34,160);line(g,c,w)}dot(g,32,162,10,INK);dot(g,32,162,7.5,BRASS);seg(g,28,164,36,164,INK,2); // tail with a bell on
  oval(g,126,157+sq,58+sq,34+br-sq,0,INK);oval(g,126,157+sq,55+sq,31+br-sq,0,CORAL);oval(g,116,168+sq,30,14,0,'#f0907c');
  dot(g,166,150+sq,30,INK);dot(g,166,150+sq,27.5,CORAL);const hy=150+sq,bob=s.calm?0:u*8;
  g.beginPath();g.moveTo(140,hy-18);g.quadraticCurveTo(140,hy-34,112,hy-50+bob);g.quadraticCurveTo(150,hy-66,186,hy-20);g.closePath();line(g,INK,5);fill(g,'#8b5a86');dot(g,112,hy-49+bob,8,CREAM);seg(g,140,hy-17,188,hy-19,CREAM,8); // nightcap
  const o=awake?1:s.open;for(const[ex,r]of[[158,7],[178,7]]){if(o>.15){dot(g,ex,hy-2,r*(.6+o*.6)+1.5,INK);eye(g,ex,hy-2,r*(.6+o*.6),1,0)}else{g.beginPath();g.arc(ex,hy-4,r,.3,Math.PI-.3);line(g,INK,3)}}
  if(awake){oval(g,172,hy+14,9,8,0,INK);for(let k=0;k<5;k++){const a=-1.2+k*.5,q=s.calm?20:s.ot*30;seg(g,180+Math.cos(a)*30,hy+Math.sin(a)*30,180+Math.cos(a)*(40+q),hy+Math.sin(a)*(40+q),RED,4)}}else{g.beginPath();g.arc(172,hy+11,5+u*2,0,TAU);fill(g,INK);
   const X=240,Y=116,R=36;dot(g,200,hy-4,3.5,'#bfeee9');dot(g,208,hy-13,5,'#bfeee9'); // snore bubble and the size it wants to be
   g.beginPath();g.arc(X,Y,R,0,TAU);line(g,s.pop>.1?TEAL:CREAM,s.pop>.1?6:4);const r=nx?R*(.12+.88*Math.pow(u,1.25)):0;if(r){g.globalAlpha=.75;dot(g,X,Y,r,u>.88?TEAL:'#bfeee9');g.globalAlpha=1;dot(g,X-r*.35,Y-r*.35,r*.16,'#fff')}
   text(g,'z',282,86-(s.calm?0:u*8),20,'#c9b5e6');text(g,'z',296,70-(s.calm?0:u*5),15,'#c9b5e6')}
  paw(g,112,mix(76,112,s.pat),Math.PI+.15,.95);
  s.beats.forEach((b,k)=>{const x=208+k*14;dot(g,x,226,5.5,INK);dot(g,x,226,4,b.q===null?'#8d76ad':b.q>.6?TEAL:b.q>0?BRASS:RED)})}};

G.teeth={T:7,ctl:'grid',lines:['Fits like it was stolen','Turns with a grumble','Mostly brute force','That is a butter knife'],
 init(s){const r=s.rnd;s.want=[];s.have=[];for(let i=0;i<5;i++){let w,h;do w=r()*5|0;while(i>1&&w==s.want[i-1]&&w==s.want[i-2]);do h=r()*5|0;while(h==w||Math.abs(h-w)>3);s.want.push(w);s.have.push(h)}if(s.ease>.65)s.have[4]=s.want[4];s.vis=s.have.slice();s.sel=0;s.ok=0;s.peek=0;s.jig=0;s.grab=-1},
 X:i=>58+i*43,
 step(s,dt,i){
  s.peek-=dt;for(let k=0;k<5;k++)s.vis[k]+=(s.have[k]-s.vis[k])*(1-Math.exp(-dt*26));
  if(i.dirx)s.sel=cl(s.sel+i.dirx,0,4);if(i.diry)s.have[s.sel]=cl(s.have[s.sel]-i.diry,0,4);
  let jiggle=i.act;if(i.tap){if(i.p.x>252&&i.p.y>150)jiggle=true;else if(i.p.y>38&&i.p.y<242)s.grab=s.sel=cl(Math.round((i.p.x-58)/43),0,4)}
  if(!i.down)s.grab=-1;else if(s.grab>=0)s.have[s.grab]=cl(Math.round((200-i.p.y-9)/12),0,4);
  const n=s.have.filter((h,k)=>h==s.want[k]).length;s.mood=.5+n*.1;
  if(n==5){s.ok+=dt;if(s.ok>.16||jiggle)s.end(1-.42*cl((s.t-3.9-s.ease)/3,0,1)-.07*s.jig);return}s.ok=0;
  if(jiggle&&s.peek<=0){s.jig++;s.peek=.6;s.slip(2.2,150,150,'clunk')}}, // a wrong try is noisy, but shows which teeth are off
 late(s){const m=s.have.filter((h,k)=>h==s.want[k]).length;m<2?s.fail():s.end(.13*m-.04*s.jig)},
 draw(s,g){
  g.fillStyle='#234e57';g.fillRect(10,40,300,200);for(let i=0;i<6;i++)seg(g,10,60+i*34,310,60+i*34,'#2a5a64',3);
  const won=s.res>0,all=won&&s.have.every((h,k)=>h==s.want[k]),up=all?smooth(cl(s.ot*4,0,1))*66:0,sh=s.calm?0:s.peek>.3?Math.sin(s.now*60)*3:0;
  g.save();g.beginPath();g.moveTo(24,56);g.quadraticCurveTo(26,46,44,47);g.lineTo(256,46);g.quadraticCurveTo(262,58,272,56);g.quadraticCurveTo(270,68,282,72);g.quadraticCurveTo(274,82,280,92);g.lineTo(280,134);for(let i=4;i>=0;i--){const x=this.X(i),d=9+s.want[i]*12;g.lineTo(x+14,134);g.lineTo(x+14,134-d);g.lineTo(x-14,134-d);g.lineTo(x-14,134)}g.lineTo(24,134);g.closePath();
  line(g,INK,6);fill(g,'#d8434f');g.clip();g.fillStyle='#ea6a70';g.fillRect(24,46,260,7);g.restore(); // sealing wax, one bite taken
  at(g,sh,-up,0,()=>{
   for(let i=0;i<5;i++){const x=this.X(i),h=9+s.vis[i]*12,on=i==s.sel&&!won,right=s.have[i]==s.want[i],tell=s.peek>0||s.ease>=.5,c=won||tell&&right?TEAL:s.peek>0?RED:BRASS;
    if(on){rr(g,x-19,138,38,98,8);fill(g,'#ffffff1f');line(g,TEAL,2.5)}
    rr(g,x-14,200-h,28,h+8,3);fill(g,INK);rr(g,x-11.5,202.5-h,23,h+6,2);fill(g,c);if(on)for(const q of[-1,1]){g.beginPath();const y=q<0?193-h:223;g.moveTo(x-6,y);g.lineTo(x+6,y);g.lineTo(x,y+q*7);g.closePath();fill(g,TEAL)}}
   rr(g,30,199,236,18,7);fill(g,INK);rr(g,32,201,234,14,6);fill(g,BRASS);
   dot(g,280,208,25,INK);dot(g,280,208,22,BRASS);eye(g,272,204,6,-1,-.6);eye(g,287,204,6,-1,-.6);g.beginPath();s.peek>0?g.arc(280,221,5,Math.PI,0):g.arc(280,213,6,.2,Math.PI-.2);line(g,INK,3)})}};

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
  g.fillStyle='#3a5560';g.fillRect(10,40,300,200);rr(g,18,48,284,184,12);line(g,'#2a404a',5);for(const[x,y]of[[30,60],[290,60],[30,220],[290,220]])dot(g,x,y,4.5,'#6d8994');
  for(let i=0;i<3;i++){dot(g,80+i*24,64,8,INK);dot(g,80+i*24,64,5.5,i<s.i?TEAL:'#6d8994')}
  const X=104,Y=146,hot=s.ear>.93;dot(g,X,Y+3,67,INK);dot(g,X,Y,64,hot?TEAL:BRASS);dot(g,X,Y,56,PLUM);
  at(g,X,Y,s.a,()=>{for(let i=0;i<24;i++){const a=i*TAU/24,r=i%6?46:41;seg(g,Math.cos(a)*r,Math.sin(a)*r,Math.cos(a)*52,Math.sin(a)*52,i%6?'#b98f88':CREAM,i%6?2:4)}dot(g,0,0,31,INK);dot(g,0,0,28,CORAL);
   eye(g,-9,-6,6.5,s.ear>.8?0:1,0);eye(g,9,-6,6.5,s.ear>.8?0:1,0);g.beginPath();s.out==='fail'?g.arc(0,16,7,Math.PI,0):g.arc(0,5,8,.2,Math.PI-.2);line(g,INK,3)});
  if(s.dw>0&&s.res===null){g.beginPath();g.arc(X,Y,60,-Math.PI/2,-Math.PI/2+TAU*cl(s.dw/.28,0,1));line(g,CREAM,6)}
  // your own ear, listening
  const e=cl(s.ear,0,1),sway=s.calm?0:hot?Math.sin(s.now*45)*.03:Math.sin(s.now*3)*.03;
  const ear=(x,r,k)=>at(g,x,206,r,()=>{oval(g,0,-46*k,16,52*k,0,INK);oval(g,0,-46*k,13.5,49*k,0,CREAM);oval(g,0,-44*k,7,37*k,0,hot?TEAL:PINK)});ear(262,.45+.5*(1-e)+(s.lean||0)*.3,.55);ear(232,(s.lean||0)+sway,1);
  oval(g,250,234,50,42,0,INK);oval(g,250,234,47,39,0,CREAM);for(const x of[234,264]){g.beginPath();g.arc(x,218,6,.2,Math.PI-.2);line(g,INK,3)}oval(g,249,229,5,3.5,0,PINK);
  if(hot&&s.res===null)for(const q of[-1,1]){g.beginPath();g.arc(232,150,30,q<0?Math.PI*.8:-.6,q<0?Math.PI*1.2:.6);line(g,TEAL,4)}}};

// copycat: remember five colours, splat them back on, then stop the picture swinging. Its canvas is the dummy that stays on the wall.
const STUB=seed=>{const r=rng(hash('copy'+seed)),J=v=>v+(r()-.5)*.08,pots=['#2fa7a0','#e2705c','#f3c44f','#5b3a78'];for(let i=3;i;i--){const j=r()*(i+1)|0;[pots[i],pots[j]]=[pots[j],pots[i]]}
 const blob=(x,y,a,b,n)=>Array.from({length:n},(_,i)=>[x+Math.cos(i*TAU/n)*a,y+Math.sin(i*TAU/n)*b]),h=J(.58),x=J(.68);
 return{shapes:[[[0,0],[1,0],[1,h],[0,h]],[[0,h],[1,h],[1,1],[0,1]],blob(J(.27),J(.25),.13,.17,18),[[x-.24,h+.1],[x,.18],[x+.24,h+.1]],blob(J(.32),J(.78),.2,.13,18)],colors:[0,1,2,3,2].map((k,i)=>pots[i==4?r()*2|0?2:3:k]),pots}};
function copyOf(opt){let o=null;const p=opt.palette;try{o=opt.shapes&&!Array.isArray(opt.shapes)?opt.shapes:opt.shapes?{shapes:opt.shapes,colors:opt.colors||p&&p.colors,pots:opt.pots||p&&(p.pots||p),bg:p&&p.bg}:MH.art&&MH.art.copyShapes&&MH.art.copyShapes(opt.seed??0)}catch(e){}
 const ok=o&&[[o.shapes,5],[o.colors,5],[o.pots,4]].every(([a,n])=>Array.isArray(a)&&a.length>=n)&&o.colors.slice(0,5).every(c=>o.pots.slice(0,4).includes(c));return ok?o:STUB(opt.seed??0)}
const CX=160,CY=113,CW=146,CH=132;
function shapeAt(sh){ // tolerant of points, flat numbers, {pts} or an SVG path string, all in 0..1 space
 if(sh&&!Array.isArray(sh)&&typeof sh=='object')sh=sh.pts||sh.points||sh.path||sh.d||[];
 if(typeof sh=='string'){const p=new Path2D(),m=new DOMMatrix([CW,0,0,CH,-CW/2,-CH/2]);p.addPath(new Path2D(sh),m);return{p,x:0,y:0}}
 let a=sh;if(typeof a[0]=='number'){a=[];for(let i=0;i+1<sh.length;i+=2)a.push([sh[i],sh[i+1]])}a=a.map(q=>[((q.x??q[0])-.5)*CW,((q.y??q[1])-.5)*CH]);
 const xs=a.map(q=>q[0]),ys=a.map(q=>q[1]),x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2;return{a,x,y,r:Math.hypot(Math.max(...xs)-x,Math.max(...ys)-y)}}
G.copycat={T:7,ctl:'pots',lines:['Better than the original','They will never know','Bold. Very bold.','Still a blank canvas'],PAINT:4.2,SHOW:1.15,
 init(s){const o=copyOf(s.opt);s.bg=o.bg||'#f4ead9';s.src=o.shapes.slice(0,5);s.colors=o.colors.slice(0,5);s.pots=o.pots.slice(0,4);s.sh=null;s.picks=[null,null,null,null,null];s.at=[9,9,9,9,9];s.n=0;s.sel=0;s.ph='look';s.pt2=0;s.lt=0;s.fast=0;s.th=0;s.hits=0;s.potk=[0,0,0,0];s.A=.4*(1-.35*s.ease);s.w=4.3-.8*s.ease;s.hint='Remember these colours';s.drip=Array.from({length:15},()=>[s.rnd(),s.rnd(),s.rnd()]);s.extra={picks:s.picks,tilt:0}},
 hang(s){s.ph='swing';s.pt2=0;s.hint='Stop it when it hangs straight'},
 step(s,dt,i){
  s.pt2+=dt;for(let k=0;k<5;k++)if(s.at[k]<9)s.at[k]+=dt;for(let k=0;k<4;k++)s.potk[k]=Math.max(0,s.potk[k]-dt*5);
  if(s.ph=='look'){if(s.pt2>=this.SHOW+.3*s.ease){s.ph='paint';s.pt2=0;s.lt=0;s.hint='Paint the glowing bit'}return}
  if(s.ph=='paint'){
   s.lt+=dt;if(i.dirx)s.sel=(s.sel+i.dirx+4)%4;let go=i.act;if(i.num>=1&&i.num<=4){s.sel=(i.num|0)-1;go=true}
   if(i.p&&(i.moved||i.tap)&&i.p.y>184&&i.p.y<244){const k=cl((i.p.x-12)/74|0,0,3);if(i.moved||i.tap)s.sel=k;if(i.tap)go=true}
   if(go&&s.lt>.09){const k=s.n,c=s.pots[s.sel],p=s.sh||(s.sh=s.src.map(shapeAt0));s.picks[k]=c;s.at[k]=0;s.potk[s.sel]=1;if(c==s.colors[k])s.fast+=1-cl((s.lt-.5-.25*s.ease)/.65,0,1);s.lt=0;const x=CX+p[k].x,y=CY+p[k].y;
    if(c==s.colors[k]){s.hits++;s.mood=1;s.yay(x,y)}else{s.mood=.1;s.slip(1.6,x,y,'blorp')}
    if(++s.n>4)return this.hang(s)}
   else s.mood=Math.min(1,s.mood+dt*.6);
   if(s.pt2>this.PAINT+.3*(1-s.ease))s.n?this.hang(s):s.fail();return}
  s.th=s.A*Math.cos(s.w*s.pt2)*Math.exp(-.18*s.pt2);
  if((i.act||i.tap||i.num)&&s.pt2>.3||s.pt2>1.3)this.late(s)},
 late(s){if(!s.n)return s.fail();if(s.ph!='swing')s.th=s.A*.6;s.extra.tilt=s.th;const st=1-cl((Math.abs(s.th)-.035-.03*s.ease)/.3,0,1);s.end(.6*s.hits/5+.2*s.fast/5+.2*st*s.hits/5)},
 draw(s,g){
  const P=s.shp||(s.shp=s.src.map(shapeAt)),look=s.ph=='look',sw=s.ph=='swing';
  g.fillStyle=CORAL;g.fillRect(10,40,300,200);for(let x=24;x<310;x+=28){g.fillStyle='#e87d68';g.fillRect(x,40,12,200)}
  const proud=s.res>0&&Math.abs(s.th)<.1&&!s.calm?Math.exp(-s.ot*5)*Math.sin(s.ot*30):0; // hangs straight: a proud little wobble
  dot(g,CX,46,5,INK);dot(g,CX,45,3.6,BRASS);
  at(g,CX,46,s.th+proud*.07,()=>{g.translate(0,CY-46+(sw?6:0));g.scale(1+proud*.06,1-proud*.06);
   if(sw){seg(g,-50,-CH/2-6,0,-73,INK,2.5);seg(g,50,-CH/2-6,0,-73,INK,2.5)}
   rr(g,-CW/2-9,-CH/2-7,CW+18,CH+14,6);fill(g,INK);rr(g,-CW/2-7,-CH/2-5,CW+14,CH+10,5);fill(g,BRASS);g.fillStyle=look?s.bg:'#f4ead9';g.fillRect(-CW/2,-CH/2,CW,CH);
   const path=k=>{const p=P[k];if(p.p)return p.p;g.beginPath();for(const q of p.a)g.lineTo(q[0],q[1]);g.closePath();return null},fl=(k,c)=>{const p=path(k);g.fillStyle=c;p?g.fill(p):g.fill()},sk=(k,c,w)=>{const p=path(k);g.strokeStyle=c;g.lineWidth=w;p?g.stroke(p):g.stroke()};
   g.save();g.beginPath();g.rect(-CW/2,-CH/2,CW,CH);g.clip();
   const greys=['#cfc6bd','#bdb3aa','#ddd5cc','#aca29a','#c6bcb2'];
   for(let k=0;k<5;k++){fl(k,look?s.colors[k]:greys[k]);if(!look&&s.ease>=.5&&!s.picks[k]){g.globalAlpha=.22;fl(k,s.colors[k]);g.globalAlpha=1}
    const c=s.picks[k];if(c){const p=P[k],u=s.calm?1:cl(s.at[k]/.16,0,1),R=(p.r||110)*1.05*u;g.save();const q=path(k);q?g.clip(q):g.clip();dot(g,p.x,p.y,R,c);g.restore();if(u>=1){sk(k,c,3)}}
    sk(k,'#2b0a1666',1.6)}
   for(let k=0;k<5;k++){const c=s.picks[k];if(!c)continue;const p=P[k],t=s.calm?1:cl(s.at[k]/.14,0,1),bad=c!=s.colors[k]; // stray blobs, and drips when it is wrong
    for(let j=0;j<5;j++){const d=s.drip[(k*3+j)%15],a=j*1.26+d[0]*2,R=(12+d[1]*26)*t+6;dot(g,p.x+Math.cos(a)*R,p.y+Math.sin(a)*R*.8,2+d[2]*4,c)}
    if(bad)for(let j=0;j<4;j++){const d=s.drip[k*3%15+j>14?j:k*3+j],x=p.x-24+j*15+d[0]*8,l=(16+d[1]*34)*(s.calm?1:1-Math.exp(-s.at[k]*2.6)),y=p.y+4;seg(g,x,y,x,y+l,INK,8);seg(g,x,y,x,y+l,c,5.5);dot(g,x,y+l,4.6,c)}}
   if(s.ph=='paint'&&s.n<5){const w=s.calm?0:Math.sin(s.now*11)*1.2;sk(s.n,INK,8+w);sk(s.n,TEAL,4.5+w)}
   g.restore();
   if(s.ph=='paint'&&s.n<5){const p=P[s.n],y=cl(p.y,-46,46);dot(g,p.x,y,13,INK);dot(g,p.x,y,10.5,TEAL);text(g,'?',p.x,y+1,17,INK)}
  });
  if(sw){const on=Math.abs(s.th)<.06;seg(g,CX,196,CX,208,on?TEAL:CREAM,5);g.beginPath();g.arc(CX,46,158,Math.PI/2-.36,Math.PI/2+.36);line(g,'#2b0a1688',4);const a=Math.PI/2+s.th;dot(g,CX+Math.cos(a)*158,46+Math.sin(a)*158,8,INK);dot(g,CX+Math.cos(a)*158,46+Math.sin(a)*158,5.5,on?TEAL:BRASS)}
  else for(let k=0;k<4;k++){const x=49+k*74,on=k==s.sel&&!look,q=s.calm?0:s.potk[k],y=212-(on?3:0)+q*5; // four pots, lids off
   if(on){rr(g,x-35,y-27,70,56,12);fill(g,TEAL)}rr(g,x-31,y-21,62,47,9);fill(g,INK);rr(g,x-28,y-18,56,41,7);fill(g,look?'#8d7f76':s.pots[k]);oval(g,x,y-18,29,7,0,INK);oval(g,x,y-18,26,5,0,look?'#a4968c':s.pots[k]);oval(g,x-8,y-19,9,1.8,0,'#ffffff66');
   if(!look){rr(g,x-10,y-6,20,20,6);fill(g,CREAM);text(g,k+1,x,y+4.5,15,INK)}else text(g,'?',x,y+4,18,CREAM)}
  if(s.ph=='paint'){const k=s.n?s.potk.indexOf(Math.max(...s.potk)):s.sel,m=Math.max(...s.potk),lp=s.n&&m>.05?P[s.n-1]:null,tx=lp?CX+lp.x+20:286,ty=lp?CY+lp.y+20:142; // brush in paw
   s.bx=s.bx===undefined?286:mix(s.bx,tx,s.calm?1:.45);s.by=s.by===undefined?142:mix(s.by,ty,s.calm?1:.45);at(g,s.bx,s.by,-.75,()=>{rr(g,-3.5,-26,7,30,3);fill(g,WOOD);rr(g,-7,-42,14,18,6);fill(g,INK);rr(g,-5,-40,10,14,5);fill(g,s.pots[s.sel]);paw(g,0,8,0,.72)})}}};
const shapeAt0=sh=>{const S=typeof sh=='string'||sh&&!Array.isArray(sh)&&typeof(sh.path||sh.d)=='string';return S?{x:0,y:0}:shapeAt(sh)}; // positions only, safe without a browser

// ---------- the photo, the sketch and the swap: started by id, never chosen by pick() ----------
const DRIP=s=>s.src.map(shapeAt);
const ghosts=(g,b,dx,dy,f)=>{for(let i=0;i<6;i++){const a=i*2.4;g.save();g.globalAlpha=i?.3:.55;g.translate(Math.cos(a)*b*8+dx*(i-2.5)/2.5,Math.sin(a)*b*8+dy*(i-2.5)/2.5);f();g.restore()}}; // out of focus without canvas filters: a few see-through copies
function picture(g,P,cols,bg,b,dx,dy){ // the painting itself, CW by CH around 0,0
 g.save();g.beginPath();g.rect(-CW/2,-CH/2,CW,CH);g.clip();g.fillStyle=bg;g.fillRect(-CW/2,-CH/2,CW,CH);
 P.forEach((p,k)=>{const f=()=>{let q=p.p;if(!q){g.beginPath();for(const a of p.a)g.lineTo(a[0],a[1]);g.closePath()}g.fillStyle=cols[k];q?g.fill(q):g.fill();if(!b){g.strokeStyle='#2b0a1655';g.lineWidth=1.5;q?g.stroke(q):g.stroke()}};b?ghosts(g,b,dx,dy,f):f()});g.restore()}
function framed(g,P,cols,bg,b,dx,dy){b=b>.04?b:0;dx=dx||0;dy=dy||0;const box=(m,r,c)=>{rr(g,-CW/2-m-2,-CH/2-m,CW+m*2+4,CH+m*2,r);fill(g,c)};
 if(b)ghosts(g,b,dx,dy,()=>box(8,6,BRASS));else{box(9,6,INK);box(7,5,BRASS);box(2,2,'#8a5d18')}picture(g,P,cols,bg,b,dx,dy)}
// Things that rarely change (key says when) are painted once into a spare canvas. Without a page they are simply drawn again.
function still(s,g,id,key,x,y,w,h,f){if(typeof document=='undefined'||!g.getTransform)return f(g);const m=g.getTransform(),k=Math.min(3,Math.max(.5,Math.hypot(m.a,m.b)));const all=s.still||(s.still={});let c=all[id];if(!c||c.key!==key||c.k<k*.7||c.k>k*1.5){c=c||(all[id]=document.createElement('canvas'));c.key=key;c.k=k;c.width=Math.ceil(w*k);c.height=Math.ceil(h*k);const q=c.getContext('2d');q.scale(k,k);q.translate(-x,-y);q.lineJoin=q.lineCap='round';f(q)}g.drawImage(c,x,y,w,h)}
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
    g.save();g.scale(.82,.82);framed(g,P,s.colors,s.bg,q.blur,q.blur?q.vx*.05:0,q.blur?q.vy*.05:0);g.restore();rr(g,-20,76,40,14,3);fill(g,CREAM);seg(g,-13,81,13,81,INK,1.5);seg(g,-13,85,6,85,INK,1.5)});
   for(const[x,c]of[[66,'#8d5f73'],[262,'#5b6f8c']]){const X=x+q.x*1.35;for(const k of[-1,1])at(g,X+k*9,246+q.y*1.2,k*.16,()=>{oval(g,0,-22,6.5,22,0,c)});dot(g,X,250+q.y*1.2,20,c)}}; // other visitors' ears
  scene();
  if(s.shot){g.strokeStyle=CREAM;g.lineWidth=18;g.strokeRect(14,44,292,192);
   if(s.out==='fail')this.thumb(s,g)
   const f=1-s.ot*4;if(f>0){g.globalAlpha=f*(s.calm?.35:.9);g.fillStyle='#fff';g.fillRect(10,40,300,200);g.globalAlpha=1}return}
  if(s.out==='fail')return this.thumb(s,g)
  const c=on?TEAL:CREAM,w=78,h=70;for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,1]])for(const[k,wd]of[[INK,10],[c,6]]){g.beginPath();g.moveTo(160+a*w,138+b*(h-24));g.lineTo(160+a*w,138+b*h);g.lineTo(160+a*(w-24),138+b*h);line(g,k,wd)}
  dot(g,160,138,3,c);rr(g,18,48,34,16,4);fill(g,INK);rr(g,20.5,50.5,29*.3,11,2);fill(g,RED);rr(g,52,53,3,6,1);fill(g,INK); // the battery is nearly flat, of course
  const p=s.aim?16:19;dot(g,286,138,24,INK);dot(g,286,138,21,CREAM);dot(g,286,138,p,on?TEAL:RED)}};

// sketch: the outlines on the paper come from the photo, the pencil line and the crayon patches are the player's own
const HIT=.55,PX=109,PY=137,PK=1.25,PW=CW*PK/2,PH=CH*PK/2;let LAST=null; // LAST: the newest drawing, so that 'cut' can hang the very same one
const onSeg=(x,y,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=cl(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1),0,1),X=a[0]+dx*t,Y=a[1]+dy*t;return[X,Y,Math.hypot(x-X,y-Y)]};
const thin=(a,tol)=>{let m=0,k=0;for(let i=1;i<a.length-1;i++){const d=onSeg(a[i][0],a[i][1],a[0],a[a.length-1])[2];if(d>m){m=d;k=i}}return m>tol?thin(a.slice(0,k+1),tol).slice(0,-1).concat(thin(a.slice(k),tol)):[a[0],a[a.length-1]]};
function outline(sh){ // even steps round a slightly simplified shape, starting at its top
 let a=shapeAt(sh).a.map(q=>[cl(q[0]*PK,7-PW,PW-7),cl(q[1]*PK,7-PH,PH-7)]);a=thin(a.concat([a[0]]),3);let o=[];
 for(let i=0;i+1<a.length;i++){const[p,q]=[a[i],a[i+1]],n=Math.max(1,Math.round(Math.hypot(q[0]-p[0],q[1]-p[1])/5));for(let k=0;k<n;k++)o.push([mix(p[0],q[0],k/n),mix(p[1],q[1],k/n)])}
 o=o.map((q,i)=>{const a=o[(i+o.length-1)%o.length],b=o[(i+1)%o.length];return[(a[0]+2*q[0]+b[0])/4,(a[1]+2*q[1]+b[1])/4]}); // corners a paw can follow
 let t=0;o.forEach((q,i)=>{if(q[1]<o[t][1]-.5)t=i});return o.slice(t).concat(o.slice(0,t))}
function drawing(g,D,now){ // D={fills:[{k,pts,c,t}],lines}
 g.save();g.beginPath();g.rect(-PW,-PH,PW*2,PH*2);g.clip();g.fillStyle='#fbf4e6';g.fillRect(-PW,-PH,PW*2,PH*2);
 for(const f of D.fills){const path=()=>{g.beginPath();for(const q of f.pts)g.lineTo(q[0],q[1]);g.closePath()},u=now===undefined?1:cl((now-f.t)/.25,0,1);g.save();path();g.clip();if(f.c){g.globalAlpha=.86*u;g.fillStyle=f.c;g.fillRect(-PW,-PH,PW*2,PH*2);g.globalAlpha=.3*u;g.beginPath();for(let x=-PW-PH*2;x<PW;x+=9){g.moveTo(x,PH);g.lineTo(x+PH*2+(x*7%5),-PH)}line(g,'#fff7e6',2.2)}g.restore()}
 for(const l of D.lines){if(l.length<2)continue;g.beginPath();g.moveTo(l[0][0],l[0][1]);for(let i=1;i<l.length-1;i++)g.quadraticCurveTo(l[i][0],l[i][1],(l[i][0]+l[i+1][0])/2,(l[i][1]+l[i+1][1])/2);const e=l[l.length-1];g.lineTo(e[0],e[1]);line(g,INK,3.4)}
 g.restore()}
G.sketch={T:7.6,ctl:'grid',outro:.95,lines:['Frankly, an improvement','It has a certain something','Bold use of wobble','A very white painting'],
 init(s){load(s);s.b=Number.isFinite(s.opt.photo)?1-cl(s.opt.photo,0,1):0;
  const all=s.src.map((q,k)=>{const o=outline(q),xs=o.map(a=>a[0]);return{k,o,len:o.length*5,wide:Math.max(...xs)-Math.min(...xs)>PW*1.8}});
  const c=[];let L=0;for(const q of all.filter(q=>q.len>60).sort((a,b)=>a.wide-b.wide||b.len-a.len))if(!c.length||c.length<4&&L<650&&L+q.len<=1000){c.push(q);L+=q.len}if(!c.length)c.push(all[0]); // two to four outlines, enough for about five seconds of drawing
  s.tr=c.sort((a,b)=>a.k-b.k).map(q=>({k:q.k,o:q.o,q:q.o.map(()=>0),ink:q.o.map(()=>null),got:0,done:false}));s.total=s.tr.reduce((a,q)=>a+q.o.length*5,0);
  s.lines=[];s.fills=[];s.pen=null;s.ink=0;s.stray=0;s.cur=0;s.j=0;s.lock=false;s.way=0;s.ph=s.rnd()*TAU;s.sg=s.rnd()<.5?-1:1;s.pace=cl(s.total/4.3,100,215);s.w=1-.15*s.b;s.keys=false;const a=s.tr[0].o[0];s.x=a[0];s.y=a[1];s.extra={picks:[null,null,null,null,null],tilt:0}},
 lift(s){s.pen=null},
 to(s,x,y){x=cl(x,-PW+2,PW-2);y=cl(y,-PH+2,PH-2);if(!s.pen){s.pen=[x,y];s.lines.push([[x,y]])}const a=s.pen,b=[x,y],L=Math.hypot(x-a[0],y-a[1]);s.x=x;s.y=y;if(L<1.2&&s.ink)return;
  s.pen=b;s.lines[s.lines.length-1].push(b);s.ink+=L;let best=99;
  for(const t of s.tr)for(let j=0;j<t.o.length;j++){const n=onSeg(t.o[j][0],t.o[j][1],a,b),d=n[2];if(d<best)best=d;if(t.done)continue;const q=1-cl((d-(4.5+3*s.ease)*s.w)/((16+4*s.ease)*s.w),0,1);if(q>t.q[j]){if(t.q[j]<=HIT&&q>HIT)t.got++;t.q[j]=q;t.ink[j]=[n[0],n[1]]}}
  s.mood+=((best<9?1:best<18?.6:.15)-s.mood)*.2;if(best>17)s.stray+=L;
  s.tr.forEach((t,i)=>{if(!t.done&&t.got>=t.o.length*(.94-.06*s.ease)){t.done=true;this.colour(s,t,s.colors[t.k]);s.yay(PX+s.x,PY+s.y);if(s.keys)this.lift(s)}});
  while(s.cur<s.tr.length&&s.tr[s.cur].done){s.cur++;s.j=0;s.lock=false;if(s.keys&&s.cur<s.tr.length)this.hop(s)}
  if(s.cur>=s.tr.length)this.late(s)},
 colour(s,t,c){const pts=t.done?t.ink.map((q,j)=>q||t.o[j]):t.ink.filter(Boolean);if(pts.length>2){s.fills.push({k:t.k,pts,c,t:s.now});s.fills.sort((a,b)=>a.k-b.k)}},
 hop(s){const t=s.tr[s.cur],n=t.o.length;let j=0;while(j<n-1&&t.q[j]>HIT)j++;this.lift(s);s.j=j;s.lock=true;s.way=0;s.x=t.o[j][0];s.y=t.o[j][1]}, // to the first bit still missing
 step(s,dt,i){
  if(i.down){s.keys=false;if(i.tap)this.lift(s);const x=i.p.x-PX,y=i.p.y-PY;if(s.pen||Math.abs(x)<PW+12&&Math.abs(y)<PH+12)this.to(s,x,y);return}
  if(!s.keys)this.lift(s);if(i.act&&s.cur<s.tr.length){s.keys=true;return this.hop(s)}
  let dx=i.ax,dy=i.ay,L=Math.hypot(dx,dy);if(L<.35)return;dx/=L;dy/=L;if(!s.keys){s.keys=true;this.hop(s)}
  // keys: push roughly the way the line runs and the pencil follows it; miss a corner and it wanders off
  const o=s.tr[s.cur].o,n=o.length,W=j=>{const q=o[(j+n)%n],k=s.b*5*Math.sin(j/n*TAU*Math.max(1,Math.round(n/18))+s.ph);return[q[0]+k,q[1]+k*.6]};let bj=s.j,bd=1e9;
  for(let k=s.lock?s.way>0?0:-5:0;k<(s.lock?s.way<0?1:6:n);k++){const j=((s.lock?s.j+k:k)+n)%n,q=W(j),d=Math.hypot(q[0]-s.x,q[1]-s.y);if(d<bd){bd=d;bj=j}}
  s.j=bj;s.lock=bd<24;const v=s.pace*dt*Math.min(1,L);
  if(bd<24){const a=W(bj-1),b=W(bj+1),l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,tx=(b[0]-a[0])/l,ty=(b[1]-a[1])/l,d=tx*dx+ty*dy;
   const f=W(bj+4),fx=f[0]-s.x,fy=f[1]-s.y,ah=(fx*dx+fy*dy)/(Math.hypot(fx,fy)||1); // ahead wins over back, or a sharp tip would be a trap
   if(Math.abs(d)>.3||ah>.3){const g=s.way=ah>.3?1:Math.sign(d),q=W(bj+g),ex=q[0]-s.x,ey=q[1]-s.y,el=Math.hypot(ex,ey)||1,k=Math.min(1,v/el);return this.to(s,s.x+ex*k+(el<v?tx*g*(v-el):0),s.y+ey*k+(el<v?ty*g*(v-el):0))}
   s.way=0;return this.to(s,s.x+dx*v*.35,s.y+dy*v*.35)}
  this.to(s,s.x+dx*v,s.y+dy*v)},
 late(s){if(s.ink<25)return s.fail();let sum=0;for(const t of s.tr){const c=t.q.filter(q=>q>HIT),m=c.reduce((a,q)=>a+q,0)/(c.length||1),f=c.length/t.q.length;t.v=t.done?m*(.85+.15*f):m*f*(.6+.4*f);sum+=t.v;if(!t.done)this.colour(s,t,s.extra.picks[t.k]=f<.2?null:f>.6?s.colors[t.k]:s.pots[(s.pots.indexOf(s.colors[t.k])+1)%4]);else s.extra.picks[t.k]=s.colors[t.k]}
  const v=cl(sum/s.tr.length-.65*cl(s.stray/s.total-.06,0,1)-.35*cl(s.ink/s.total-1.35,0,1),.05,1);
  s.src.forEach((q,k)=>{if(s.tr.some(t=>t.k==k))return;const c=v>.4?s.colors[k]:v>.2?s.pots[(s.pots.indexOf(s.colors[k])+2)%4]:null,w=(1-v)*9+1.5;s.extra.picks[k]=c;if(c)s.fills.push({k,c,t:s.now,pts:shapeAt(q).a.map((a,i,A)=>[a[0]*PK+Math.sin(i/A.length*TAU*2+s.ph)*w,a[1]*PK+Math.cos(i/A.length*TAU*3+s.ph)*w])})});s.fills.sort((a,b)=>a.k-b.k);
  s.extra.tilt=+(s.sg*(1-v)*.32).toFixed(3);LAST={seed:s.opt.seed??0,picks:s.extra.picks,tilt:s.extra.tilt,fills:s.fills,lines:s.lines};s.end(v)},
 draw(s,g){
  const P=s.shp||(s.shp=DRIP(s)),n=s.now,k=s.calm?0:1;
  still(s,g,'room',0,10,40,300,200,g=>{
  g.fillStyle='#bfe3dc';g.fillRect(10,40,300,200);for(let y=40;y<240;y+=25)seg(g,10,y,310,y,'#a5d3cb',2);for(let x=10;x<210;x+=25)seg(g,x,40,x,240,'#a5d3cb',2); // tiles, and the door with a gap under it
  g.fillStyle='#4a2436';g.fillRect(210,218,100,22);
  g.fillStyle=INK;g.fillRect(207,40,3,200);g.fillStyle=WOOD;g.fillRect(210,40,100,177);g.fillStyle='#b9804b';g.fillRect(210,213,100,5);seg(g,243,140,243,212,'#c98f56',2);seg(g,277,140,277,212,'#c98f56',2);
  // the photo, taped to the door
  at(g,260,90,.04,()=>{rr(g,-46,-42,92,86,9);fill(g,INK);g.save();rr(g,-41,-37,82,74,4);g.clip();g.fillStyle=CORAL;g.fillRect(-42,-38,84,76);g.scale(.5,.5);framed(g,P,s.colors,s.bg,s.b*1.3);g.restore();g.globalAlpha=.8;for(const q of[-1,1])at(g,q*36,-40,q*.7,()=>{g.fillStyle='#f7e7a8';g.fillRect(-13,-5,26,10)});g.globalAlpha=1});});
  g.save();g.beginPath();g.rect(210,218,100,22);g.clip();const bx=k?(n*34)%190+190:236;for(const q of[0,24]){const l=k?Math.max(0,Math.sin(n*5+q))*4:0;rr(g,bx+q,216-l,13,18,2);fill(g,'#17324a');rr(g,bx+q,227-l,20,9,4);fill(g,INK)}g.restore();
  // a toilet roll, who is an art critic
  at(g,260,176,0,()=>{rr(g,-34,-4,68,8,4);fill(g,INK);rr(g,18,0,12,34,2);fill(g,INK);rr(g,20,0,8,32,1);fill(g,'#fff');rr(g,-27,-20,56,40,10);fill(g,INK);rr(g,-24.5,-17.5,51,35,8);fill(g,'#fff');const lx=cl((s.x-60)/90-.5,-1,1),ly=cl(s.y/90,-1,1);for(const q of[-1,1]){dot(g,q*10,-4,7,INK);eye(g,q*10,-4,5.6,s.out?-1:lx,s.out?0:ly)}const m=s.res!==null?s.res*2-1:s.mood*2-1.1;g.beginPath();g.moveTo(-7,8-m*2);g.quadraticCurveTo(0,8+m*5,7,8-m*2);line(g,INK,2.6)});
  // the paper
  at(g,PX,PY,-.0,()=>{rr(g,-PW-5,-PH-4,PW*2+10,PH*2+10,5);fill(g,'#2b0a1644');rr(g,-PW-3,-PH-3,PW*2+6,PH*2+6,3);fill(g,INK);drawing(g,s,n);
   if(s.res!==null)return;still(s,g,'lines',s.cur+s.tr.map(t=>+t.done).join(''),-PW,-PH,PW*2,PH*2,g=>s.tr.forEach((t,i)=>{if(t.done)return;const on=i==s.cur,c=on?'#0f8f86':'#8d7f8a',pth=()=>{g.beginPath();for(const q of t.o)g.lineTo(q[0],q[1]);g.closePath()};g.setLineDash(on?[1,8]:[1,9]);
    if(s.b>.1){g.setLineDash([]);g.globalAlpha=on?.2:.11;for(let j=1;j<5;j++){pth();line(g,c,3+j*s.b*6)}g.globalAlpha=1}else{pth();line(g,c,on?5:3.2)}g.setLineDash([])}));
   const t=s.tr[s.cur];if(t&&!t.got){const a=t.o[0],r=k?Math.abs(Math.sin(n*5))*3:1;dot(g,a[0],a[1],9+r,INK);dot(g,a[0],a[1],6.5+r,TEAL)} // start here
   at(g,s.x,s.y,.62,()=>{g.beginPath();g.moveTo(0,0);g.lineTo(-5,-13);g.lineTo(5,-13);g.closePath();fill(g,WOOD);g.beginPath();g.moveTo(0,0);g.lineTo(-2,-5);g.lineTo(2,-5);g.closePath();fill(g,INK);rr(g,-6,-46,12,34,2);fill(g,INK);rr(g,-4,-45,8,32,1);fill(g,BRASS);rr(g,-5,-52,10,9,3);fill(g,PINK)});
   if(!s.touch)paw(g,s.x+22,s.y-26,Math.PI*.36+Math.PI,.62)})}};

G.cut={T:3.2,ctl:'round',outro:.85,lines:['Not a thread out of place','Nobody looks at the edges','Slightly nibbled','RRRRIP'],
 init(s){load(s);s.c=0;s.v=0;s.q=0;s.qt=0;s.hot=0;s.tears=[];s.V=1/2.05;s.u=0;const o=s.opt,L=LAST&&LAST.seed===(o.seed??0)?LAST:{};s.extra={picks:Array.isArray(o.picks)&&o.picks.length?o.picks:L.picks||s.colors.slice(),tilt:cl(Number.isFinite(o.tilt)?o.tilt:L.tilt||0,-.5,.5)}},
 X:134,Y:138,W:CW*.98/2,H:CH*.98/2,
 pt(c){const{W,H}=this,L=4*(W+H);let d=cl(c,0,1)*L;for(const[x,y,a,b,l]of[[-W,-H,1,0,2*W],[W,-H,0,1,2*H],[W,H,-1,0,2*W],[-W,H,0,-1,2*H]]){if(d<=l)return[this.X+x+a*d,this.Y+y+b*d];d-=l}return[this.X-W,this.Y-H]},
 where(p){const{W,H}=this,L=4*(W+H),x=(p.x-this.X)/W,y=(p.y-this.Y)/H,m=Math.max(Math.abs(x),Math.abs(y))||1,a=x/m,b=y/m;return(Math.abs(y)>=Math.abs(x)?y<0?(a+1)*W:2*W+2*H+(1-a)*W:x>0?2*W+(b+1)*H:4*W+2*H+(1-b)*H)/L},
 step(s,dt,i){
  if(i.down){const x=i.p.x-this.X,y=i.p.y-this.Y;let d=x*x+y*y<300?0:(this.where(i.p)-s.c+1)%1;if(d>.4)d=0;s.v+=(Math.min(3*s.V,d*11)-s.v)*(1-Math.exp(-dt*18))}
  else{const on=i.hold||Math.abs(i.ax)+Math.abs(i.ay)>.4;s.v+=((on?2.6*s.V:0)-s.v)*(1-Math.exp(-dt*(on?1.7:2.6)))} // it runs away if you only ever push
  s.c=Math.min(1,s.c+s.v*dt);const u=s.u=s.v/s.V,e=s.ease,hi=1.35+.2*e;
  if(s.c>.03||s.t>.7){s.qt+=dt;s.q+=dt*(1-cl(u>1?(u-hi)/.45:(.66-.14*e-u)/.35,0,1))}s.mood=1-cl((u-1.1)*1.4,0,1);
  s.hot=u>1.62+.25*e?s.hot+dt:0;if(s.hot>.07){s.hot=0;s.v*=.45;const p=this.pt(s.c);s.tears.push([p[0],p[1],s.rnd()]);s.slip(2.6,p[0],p[1],'rrrip');if(s.tears.length>4)return s.fail()}
  if(s.c>=1)s.end(s.q/(s.qt||1)-.17*s.tears.length)},
 late(s){s.c<.45?s.fail():s.end((s.q/(s.qt||1)-.17*s.tears.length)*s.c*.85)},
 swap(s){if(LAST&&LAST.seed===(s.opt.seed??0))return LAST;const P=s.src.map(shapeAt),c=s.extra.picks,f=P.map((p,k)=>({k,c:typeof c[k]=='number'?s.pots[c[k]]:c[k]||null,pts:p.a.map((a,i,A)=>[a[0]*PK+Math.sin(i/A.length*TAU*3+k)*4,a[1]*PK+Math.cos(i/A.length*TAU*2+k)*4])}));return{fills:f,lines:f.map(q=>q.pts.concat([q.pts[0]]))}},
 draw(s,g){
  const P=s.shp||(s.shp=DRIP(s)),D=s.D||(s.D=this.swap(s)),{X,Y,W,H}=this,won=s.res>0,ot=s.calm&&won?1:s.ot,off=won?smooth(cl(ot/.3,0,1)):0,pop=won?cl((ot-.26)/.26,0,1):0;
  still(s,g,'room',0,10,40,300,200,g=>{
  g.fillStyle=CORAL;g.fillRect(10,40,300,200);for(let x=24;x<310;x+=28){g.fillStyle='#e87d68';g.fillRect(x,40,12,200)}
  at(g,X,Y,0,()=>{rr(g,-W-17,-H-16,W*2+34,H*2+32,7);fill(g,INK);rr(g,-W-14,-H-13,W*2+28,H*2+26,6);fill(g,BRASS);rr(g,-W-7,-H-7,W*2+14,H*2+14,3);line(g,'#b98327',2.5);g.fillStyle='#4a2f22';g.fillRect(-W-2,-H-2,W*2+4,H*2+4);for(let q=-1;q<2;q++)seg(g,q*40,-H,q*40,H,'#5c3c2b',3);})});
  at(g,X,Y,0,()=>{
   if(off<1){g.save();const sag=s.c*.025*(s.out==='fail'?3:1);if(won){g.beginPath();g.rect(-W-30,-H-30,(W*2+30)*(1-off)+30,H*2+60);g.clip()}g.rotate(sag);g.scale(.97,.97);picture(g,P,s.colors,s.bg);g.restore();
    if(won){const x=-W+W*2*(1-off);rr(g,x-9,-H-5,18+off*8,H*2+10,8);fill(g,INK);rr(g,x-6.5,-H-3,13+off*8,H*2+6,6);fill(g,CREAM);seg(g,x-1,-H+2,x-1,H-2,'#d8c3ae',2)}} // rolls itself up
   if(pop>0){const z=s.calm?1:pop<1?pop*(1+.9*(1-pop)):1;g.save();g.rotate(s.extra.tilt*.4);g.scale(z*W/PW,z*H/PH);drawing(g,D);g.restore()}});
  if(won)return;
  const ring=(a,b,c,w)=>{g.beginPath();const p=this.pt(a);g.moveTo(p[0],p[1]);for(const q of[.0,this.W/(this.W+this.H)/2,.5,.5+this.W/(this.W+this.H)/2])if(q>a&&q<b){const p=this.pt(q);g.lineTo(p[0],p[1])}const e=this.pt(b);g.lineTo(e[0],e[1]);line(g,c,w)};
  g.setLineDash([2,9]);ring(s.c,1,CREAM,4);g.setLineDash([]);if(s.c>.005){ring(0,s.c,INK,6);ring(0,s.c,'#e9fffc',2.4)}
  for(const[x,y,r]of s.tears){g.beginPath();for(let k=0;k<6;k++)g.lineTo(mix(x,X,k*.075)+(k%2?6:-6),mix(y,Y,k*.075)+(k%2?-6:6)*(r<.5?-1:1));line(g,INK,6);line(g,CREAM,2.6)}
  const p=this.pt(s.c),fast=s.u>1.35+.2*s.ease,slow=s.u<.66-.14*s.ease,c=fast?RED:slow?BRASS:TEAL;
  if(!s.c&&s.out===null){const r=s.calm?1:Math.abs(Math.sin(s.now*5))*3;dot(g,p[0],p[1],10+r,INK);dot(g,p[0],p[1],7+r,TEAL)} // start here, go right
  const jt=fast&&!s.calm?Math.sin(s.now*70)*2:0;at(g,p[0]+jt,p[1],-.55,()=>{g.beginPath();g.moveTo(0,0);g.lineTo(-5,14);g.lineTo(5,18);g.closePath();line(g,INK,3);fill(g,'#e6eeee');rr(g,-7,14,14,30,4);fill(g,INK);rr(g,-5,16,10,26,3);fill(g,TEAL);paw(g,1,36,0,.72)});star(g,p[0],p[1],slow?5:8,c);
  // how fast: too slow at the bottom, too fast at the top
  at(g,276,138,0,()=>{rr(g,-13,-70,26,140,9);fill(g,INK);const y=u=>62-cl(u/2.1,0,1)*124,a=y(1.35+.2*s.ease),b=y(.66-.14*s.ease);g.fillStyle=RED;rr(g,-9,-66,18,a+66,5);fill(g,RED);rr(g,-9,b,18,66-b,5);fill(g,BRASS);g.fillStyle=TEAL;g.fillRect(-9,a,18,b-a);const n=y(s.u)+jt;rr(g,-21,n-6,42,12,5);fill(g,INK);rr(g,-18.5,n-3.5,37,7,3);fill(g,CREAM)})}};

// ---------- the card and the shared rules ----------
const KINDS=[['level','Off the hook','Keep the bubble in the middle'],['threads','Tripwire tangle','Snip the end of the red thread'],['swap','Sock swap','Hold to pour. Stop when level'],['screws','Four stubborn screws','Round and round, not too fast'],['glass','Snail’s pace','Cut beside the snail'],['lullaby','Alarm imp','Pat when the bubble fills'],['teeth','Wax and teeth','Match the key to the wax'],['dial','Listen in','Turn until the ear stands up'],['copycat','Copycat','Remember these colours'],['snap','Say carrots','Snap it inside the corners'],['sketch','Cubicle artist','Trace the dotted lines'],['cut','Clean cut','Slide round, not too fast']].map(([id,name,hint])=>({id,name,hint}));
const BY={f:['level','threads'],v:['swap','lullaby'],s:['screws','glass','teeth'],S:['dial'],D:['teeth']};
function pick(l){const k=l&&BY[l.k]?l.k:'f',o=l&&l.locked&&k!='S'?BY.D:BY[k];return o[hash(k+':'+(l&&(l.seed??l.id)||0))%o.length]}

function controls(g,s){ // which keys or gestures, shown until the controls are first used
 const c=G[s.id].ctl,a=Math.min(cl(1-s.used*5,0,1),cl((2.4-s.t)*4,0,1));if(a<=0||c=='pots'||s.res!==null)return;g.save();g.globalAlpha=a;const keys=s.touch?[]:{lr:['←','→'],udtap:['↑','↓','E'],hold:['E'],spin:['←','→'],round:['E'],tap:['E'],grid:['←','→','↑','↓'],lrspin:['←','→']}[c];
 const w=keys.length*30+(keys.length?22:0)+34,x0=160-w/2,y=0,k=s.calm?0:s.now;g.translate(160,{level:176,teeth:62,threads:222,sketch:222,cut:222}[s.id]||218);g.scale(.88,.88);g.translate(-160,0);rr(g,x0-8,y-20,w+16,40,12);fill(g,'#2b0a16e8');
 keys.forEach((t,i)=>{const on=!s.calm&&(c=='hold'||c=='round'?k%1.4<.9:(k*2.4|0)%keys.length==i);cap(g,t,x0+15+i*30,y+(on?3:0))});let x=x0+keys.length*30;if(keys.length){text(g,'or',x+9,y,14,CREAM);x+=22}
 const spin=c=='spin'||c=='round'||c=='lrspin',m=k*4;finger(g,x+16+(spin?Math.cos(m)*7:c=='lr'?Math.sin(m)*8:0),y+(spin||c=='grid'?Math.sin(m)*6:c=='tap'||c=='udtap'?Math.abs(Math.sin(m*.7))*4:0));g.restore()}

function shell(g,s,rect){
 const k=Math.min(rect.w/CARD.w,rect.h/CARD.h),grow=s.calm?1:s.ph0?.9+.1*smooth(cl(s.pt/INTRO*1.6,0,1)):1,sh=s.calm?0:s.shake*5;
 g.save();g.globalAlpha=1;g.globalCompositeOperation='source-over';g.shadowBlur=0;g.setLineDash([]);g.lineJoin='round';g.lineCap='round';
 g.translate(rect.x+rect.w/2,rect.y+rect.h/2);g.scale(k*grow,k*grow);g.translate(-160+Math.sin(s.now*71)*sh,-138+Math.cos(s.now*57)*sh*.5);
 rr(g,0,3,320,273,18);fill(g,'#16040b');rr(g,0,0,320,273,18);fill(g,INK);rr(g,2,2,316,269,16);line(g,s.flash>0?RED:s.res>0?TEAL:'#8d5460',2.5);
 const top=s.res!==null&&['snap','sketch','cut'].includes(s.id);if(!top)text(g,s.hint,160,21.5,18,CREAM); // these three have something worth looking at, so the verdict goes where the hint was
 g.save();rr(g,10,40,300,200,10);g.clip();G[s.id].draw(s,g);g.lineCap='round';controls(g,s);
 for(const f of s.fx){const u=f.t/f.d;g.globalAlpha=1-u*u;if(f.k=='star'){const r=s.calm?18:10+u*32;star(g,f.x+Math.cos(f.a)*r,f.y+Math.sin(f.a)*r,7*(1-u*.6),f.c)}
  else{const y=f.y-(s.calm?0:u*20);for(let i=0;i<5;i++){const a=i*TAU/5+.3,r=25+(s.calm?0:u*12);seg(g,f.x+Math.cos(a)*r*1.3,f.y+Math.sin(a)*r,f.x+Math.cos(a)*(r+9)*1.3,f.y+Math.sin(a)*(r+9),CREAM,3)}g.font='800 18px Figtree,system-ui,sans-serif';const w=g.measureText(f.text).width,x=cl(f.x,20+w/2,300-w/2);rr(g,x-w/2-7,y-13,w+14,26,8);fill(g,RED);text(g,f.text,x,y+1,18,INK)}}
 g.globalAlpha=1;
 if(top)g.restore();
 if(s.res!==null){const u=s.calm?1:smooth(cl(s.ot*6,0,1)),w=G[s.id].lines[s.res<0?3:s.res>=.8?0:s.res>=.45?1:2],c=s.res<0?RED:s.res>=.45?TEAL:BRASS;at(g,160,top?22:s.id=='copycat'||s.id=='level'?214:72,s.calm?0:-.03,()=>{g.scale(1.25-.25*u,1.25-.25*u);g.globalAlpha=u;g.font='800 18px Figtree,system-ui,sans-serif';const m=g.measureText(w).width+28;rr(g,-m/2,-18,m,40,10);fill(g,INK);rr(g,-m/2,-20,m,40,10);fill(g,c);text(g,w,0,0,18,INK)})}
 if(!top)g.restore();
 // a bunny eats the time that is left, one carrot long
 const left=cl(1-s.t/s.T,0,1),m=s.res>0?1:s.res<0?0:cl(s.mood,0,1),X=30,Y=256,len=left*216,low=left<.25,bite=s.calm||s.res!==null?0:Math.abs(Math.sin(s.now*8))*1.5;
 if(len>3){g.beginPath();g.moveTo(52,Y-3-len*.018);g.lineTo(52+len,Y-8.5);g.quadraticCurveTo(58+len,Y,52+len,Y+8.5);g.lineTo(52,Y+3+len*.018);g.closePath();fill(g,low?RED:'#f08a3c');for(let q=16;q<len;q+=26)seg(g,52+q,Y-3,54+q,Y+1,'#2b0a1655',2);for(let q=-1;q<2;q++)at(g,55+len,Y,q*.5,()=>oval(g,9,0,10,3.6,0,'#7fb069'))}
 for(const q of[-1,1])at(g,X+q*6,Y-8,q*(.2+(1-m)*.8),()=>{oval(g,0,-5,4.6,8,0,CREAM);oval(g,0,-4.5,2,5,0,PINK)});dot(g,X,Y,12.5,CREAM);
 for(const q of[-1,1])if(m<.4){dot(g,X+q*4.6,Y-2,3.8,INK);dot(g,X+q*4.6,Y-2,2.4,'#fff')}else dot(g,X+q*4.6,Y-2,2.2,INK);oval(g,X+1,Y+5+bite*.4,3.5,m<.4?3.6:1.5+bite,0,INK);oval(g,X+1,Y+1.4,2.4,1.6,0,CORAL);
 g.restore()}

function start(id,opt){
 const def=Object.prototype.hasOwnProperty.call(G,id)?G[id]:null;if(!def)return null;opt=opt||{};let dead=false,rep=[0,0],last=[0,0],pd=false,grab=false,armH=false,armP=false,mute=0,quiet=0,lp=null;
 const calm=opt.calm??!!(typeof matchMedia=='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const sfx=n=>{try{if(MH.audio&&MH.audio.play)MH.audio.play(n)}catch(e){}};
 const s={id,opt,hint:KINDS.find(k=>k.id==id).hint,t:0,T:def.T,now:0,pt:0,ph0:true,ot:0,res:null,out:null,rnd:rng(hash(id+':'+(opt.seed??0))),ease:cl(num(+opt.ease),0,1),calm,touch:!!opt.touch,mood:1,shake:0,flash:0,used:0,fx:[],
  // slips are noisy here; the noise for a poor or failed result is made by core.finishJob
  slip(r,x,y,t){s.shake=1;s.flash=.35;s.fx.push({k:'word',x,y:cl(y,75,215),text:t,t:0,d:.7});if(r>0&&quiet<=0){quiet=.3;opt.onNoise&&opt.onNoise(r);sfx('miss')}},
  yay(x,y){for(let i=0;i<6;i++)s.fx.push({k:'star',x,y,a:i*TAU/6+.4,c:i%2?TEAL:CREAM,t:0,d:.5});sfx('click')},
  end(v){if(s.res!==null)return;s.res=cl(num(v),.05,1);s.out='done';if(s.res>.45)s.yay(160,130);if(s.res<.35)s.slip(0,160,140,'oops')},
  fail(x,y){if(s.res!==null)return;s.res=-1;s.out='fail';s.slip(0,x||160,y||140,'uh oh')},
  wake(){s.open=1;s.stir++;s.stir>4?s.fail():s.slip(2,214,190,'hmf?')}};
 def.init(s);
 return{id,state:s,get result(){return s.res},get over(){return dead},
  cancel(){dead=true},
  frame(ctx,rect,dt,inp){
   if(dead)return;dt=cl(num(dt),0,.1);inp=inp||{};s.now+=dt;const k=rect?Math.min(rect.w/CARD.w,rect.h/CARD.h):0,has=k>0&&Number.isFinite(inp.px)&&Number.isFinite(inp.py);
   const p=has?{x:(inp.px-rect.x-rect.w/2)/k+160,y:(inp.py-rect.y-rect.h/2)/k+138}:null,inside=p&&p.x>-10&&p.x<330&&p.y>-10&&p.y<290,raw=!!inp.pdown&&!!p;
   if(!inp.hold)armH=true;if(!raw)armP=true; // whatever button opened the game must be let go first
   const tap=raw&&!pd&&armP&&inside,down=raw&&armP&&(tap||grab);grab=down;pd=raw;if(tap)mute=.12;else mute-=dt; // a click may also arrive as act: count it once
   const moved=!!p&&!!lp&&Math.abs(p.x-lp.x)+Math.abs(p.y-lp.y)>1;lp=p;
   const ax=cl(num(inp.ax),-1,1),ay=cl(num(inp.ay),-1,1),st=[ax,ay].map((v,i)=>{const d=v>.4?1:v<-.4?-1:0;let o=0;if(d!=last[i]){o=d;rep[i]=.26}else if(d&&(rep[i]-=dt)<=0){o=d;rep[i]+=.11}last[i]=d;return o});
   const act=!!inp.act&&mute<=0&&!down,i={ax,ay,dirx:st[0],diry:st[1],act,hold:!!inp.hold&&armH&&!down,tap,down,p,moved,num:num(inp.num)};
   s.shake=Math.max(0,s.shake-dt*4);s.flash-=dt;quiet-=dt;for(const f of s.fx)f.t+=dt;s.fx=s.fx.filter(f=>f.t<f.d);
   if(s.ph0){s.pt+=dt;if(s.pt>=INTRO)s.ph0=false}
   else if(s.res===null){
    if(s.used||act||i.hold||down||st[0]||st[1])s.used+=dt;
    const n=Math.max(1,Math.ceil(dt*60-.01)),h=dt/n;for(let j=0;j<n&&s.res===null;j++){s.t+=h;if(s.t>=s.T){s.t=s.T;def.late(s);break}def.step(s,h,i);i.act=i.tap=i.moved=false;i.dirx=i.diry=i.num=0}
   }else s.ot+=dt;
   if(ctx&&rect&&k>0)shell(ctx,s,rect);
   if(s.res!==null&&s.ot>=(def.outro||OUTRO)&&!dead){dead=true;opt.onDone&&opt.onDone(s.res,s.extra||{})}}}}
MH.games={KINDS,CARD,pick,start};
})();
