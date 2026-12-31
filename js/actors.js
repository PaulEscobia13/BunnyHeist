window.MH=window.MH||{};
/* Characters, their motion and their vision light. Every character is one SkinnedMesh with rigid bones:
   parts are authored in bone space, colour and surface live in vertex attributes, so each costs one draw. */
(()=>{
const pow=Math.pow,T=THREE,PI=Math.PI,TAU=PI*2,{sin,cos,abs,min,max,exp,hypot,atan2,sqrt,floor}=Math;
const col=h=>new T.Color(h).convertSRGBToLinear();
const cl=(v,a=0,b=1)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, ss=(a,b,v)=>{v=cl((v-a)/(b-a));return v*v*(3-2*v)};
const damp=(a,b,k,dt)=>b+(a-b)*exp(-k*dt), wrap=a=>{a=(a+PI)%TAU;if(a<0)a+=TAU;return a-PI}, fr=v=>v-floor(v);
const floorAt=(W,x,z)=>{const c=MH.core;const y=c&&c.floorY?c.floorY(W,x,z):0;return y===y&&y!=null?y:0};
const rayAt=(W,x,z,a,r)=>{const c=MH.core;return c&&c.ray?c.ray(W,x,z,a,r):r};
/* spring value: v follows target with overshoot */
class Sp{constructor(k,c,x=0){this.k=k;this.c=c;this.x=x;this.v=0}
  to(t,dt,f=0){const n=Math.max(1,Math.ceil(dt*150)),h=dt/n;for(let i=0;i<n;i++){this.v+=((t-this.x)*this.k-this.v*this.c+f)*h;this.x+=this.v*h}return this.x}}

/* ---------- geometry ---------- */
const V=new T.Vector3();
function def(g,fn){ // move vertices, fix winding, smooth normals across seams
  const p=g.attributes.position,ix=g.index;
  if(fn)for(let i=0;i<p.count;i++){V.fromBufferAttribute(p,i);fn(V);p.setXYZ(i,V.x,V.y,V.z)}
  let vol=0;const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let i=0;i<ix.count;i+=3){a.fromBufferAttribute(p,ix.getX(i));b.fromBufferAttribute(p,ix.getX(i+1));c.fromBufferAttribute(p,ix.getX(i+2));vol+=a.dot(b.cross(c))}
  if(vol<0)for(let i=0;i<ix.count;i+=3){const t=ix.getX(i);ix.setX(i,ix.getX(i+1));ix.setX(i+1,t)}
  g.computeVertexNormals();
  const n=g.attributes.normal,m=new Map();
  for(let i=0;i<p.count;i++){const k=(p.getX(i)*1e4|0)+','+(p.getY(i)*1e4|0)+','+(p.getZ(i)*1e4|0);let e=m.get(k);if(!e)m.set(k,e=[0,0,0,[]]);e[0]+=n.getX(i);e[1]+=n.getY(i);e[2]+=n.getZ(i);e[3].push(i)}
  m.forEach(e=>{const l=hypot(e[0],e[1],e[2])||1;for(const i of e[3])n.setXYZ(i,e[0]/l,e[1]/l,e[2]/l)});
  return g}
/* LQ below one builds the same shapes with fewer segments, for figures far away */
const FULL=.74,LO=[.35,.05],XLO=[.20,.085]; // how fine the curves are, and the smallest part worth drawing
let LQ=1;const sg_=(n,m)=>max(m,Math.round(n*LQ));
const gS=(r,a,b,...o)=>new T.SphereGeometry(r,sg_(a,5),sg_(b,3),...o),gT=(r,t,a,b,...o)=>new T.TorusGeometry(r,t,sg_(a,3),sg_(b,8),...o),gC=(a,b,h,n)=>new T.CylinderGeometry(a,b,h,sg_(n,5)),gL=(p,n)=>new T.LatheGeometry(LQ<1&&p.length>24?p.filter((_,i)=>i%(LQ<.3?5:LQ<.6?3:2)==0||i==p.length-1):p,sg_(n,8));
const ball=(a=20,b=14)=>gS(1,a,b);
const cyl=(r1,r2,h,n=12)=>gC(r1,r2,h,n);
const ring=(r,t,n=24,arc=TAU)=>gT(r,t,8,n,arc);
const lathe=(pts,n=28)=>def(gL(new T.SplineCurve(pts.map(p=>new T.Vector2(...p))).getPoints(pts.length*5),n));
/* a paddle running along -y ('d') or -x ('b'), rounded and thin. w0 root width, w1 width near the tip */
const blade=(len,w0,w1,th,dir='d',bend=0)=>def(gS(1,8,10),v=>{
  const t=(1-v.y)/2,r=hypot(v.x,v.z)||1e-6,f=min(1,sqrt(max(0,1-(2*t-1)**2))*1.35),w=lerp(w0,w1,t)*f,u=v.x/r*w,h=v.z/r*th*f+bend*t*t;
  dir=='d'?v.set(u,-t*len,h):v.set(-t*len,h,u)});
const dome=(n=18)=>gS(1,n,8,0,TAU,0,PI/2);
/* a stuffed tube along y (len may be negative). prof(t) gives [half thickness in x, half width in z] */
const tube=(len,prof,a=18,b=24)=>def(gS(1,a,b),v=>{const t=(1-v.y)/2,r=hypot(v.x,v.z)||1e-6,q=2*t-1,f=min(1,sqrt(max(0,1-q*q))*1.8),w=prof(t);v.set(v.x/r*w[0]*f,t*len,v.z/r*w[1]*f)});
/* a cloth piece laid on a surface: square grid -1..1, or a disc when round is set */
const sheet=(fn,n=14,round)=>def(new T.PlaneGeometry(2,2,sg_(n,4),sg_(n,4)),v=>{let x=v.x,y=v.y;if(round){const a=x*sqrt(1-y*y/2),b=y*sqrt(1-x*x/2);x=a;y=b}v.set(...fn(x,y))});

/* surface presets: roughness, metalness, glow, sheen (below zero: never turns to marble) */
const M={brass:[.25,.35,.04,0],cloth:[.92,0,0,0],eye:[.07,0,.3,0],glow:[.5,0,1.5,0],felt:[.88,0,0,.15],shine:[.18,0,0,0],velvet:[.95,0,0,1],live:[.12,0,0,-1],spark:[.4,0,1.2,-1],thin:[.8,0,.35,.4]};

/* one stitch of thread between two points */
const UP=new T.Vector3(0,1,0);
const dash=(a,b,r)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),l=d.length(),e=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(UP,d.normalize()));A.add(B).multiplyScalar(.5);return[[A.x,A.y,A.z],[e.x,e.y,e.z],[r,l/2+r*.5,r]]};

const PROP=/^(hPh|hBu|hKn|hPd|hBg|ro\d|giF|giV|zed|whis|lens|fone|don|tor)$/;
/* One geometry holds several levels of detail as ranges of its index: r = [[start, count, count with props], ...], finest first.
   The coarsest one is always left selected, and that is what the shadow pass draws; the visible pass picks its own just before it draws. */
const rest=g=>{const r=g.userData.r,q=r[r.length-1];g.setDrawRange(q[0],q[1]);return g};
function tiered(me,B){const P=Object.keys(B).filter(n=>PROP.test(n)).map(n=>B[n]),u=me.userData;u.k=0;
  me.onBeforeRender=(r,s,c)=>{if(performance.now()-eyeAt>500){const e=c.matrixWorld.elements;EYE.x=e[12];EYE.y=e[13];EYE.z=e[14];FAR=false}if(u.hook)u.hook();const g=me.geometry,q=g.userData.r[min(u.k,g.userData.r.length-1)];let p=0;for(const b of P)if(b.scale.x>.01){p=1;break}g.setDrawRange(q[0],p?q[2]:q[1])};
  me.onAfterRender=()=>rest(me.geometry)}
/* where the picture is taken from. main.js says so before every sync with eye(x, y, z, far); far = a security camera high up, which wants fewer changes and more detail. Nobody said so for half a second: the camera of the last picture counts */
let FAR=false,eyeAt=-1e9;const eye=(x,y,z,far)=>{EYE.x=x;EYE.y=y;EYE.z=z;FAR=!!far;eyeAt=performance.now()};
const EYE={x:0,y:0,z:0},away=(x,y,z)=>hypot(EYE.x-x,EYE.y-y,EYE.z-z);
class Def{
  constructor(){this.b=[];this.ix={};this.parts=[]}
  bone(n,par,x=0,y=0,z=0){const o=par?this.b[this.ix[par]].o:[0,0,0];this.ix[n]=this.b.length;this.b.push({n,par,p:[x,y,z],o:[o[0]+x,o[1]+y,o[2]+z]});return this}
  /* o: {k:{c columns, r row height | R rows, n rows in a stripe pair or a pattern code, s strength (negative: felt), a axis}, c2 second colour, cf(v) colour by place, w(v) -> [bone,weight,bone,weight], thin} */
  add(n,g,c,m,p=[0,0,0],r=[0,0,0],s=1,o=null){if(this.lo){g.computeBoundingBox();const e=g.boundingBox.getSize(V),k=typeof s=='number'?[s,s,s]:s;if(max(e.x*k[0],e.y*k[1],e.z*k[2])<(/^(eye|pup)/.test(n)?this.lo*.27:this.lo))return this}
    this.parts.push({i:this.ix[n],g,c:col(c),m,p,r,s:typeof s=='number'?[s,s,s]:s,o});return this}
  sew(n,a,b,r,c,o){if(this.lo&&!/^eye/.test(n))return this;const d=dash(a,b,r);return this.add(n,gS(1,6,5),c,M.cloth,d[0],d[1],d[2],o)}
  build(parts,R){const pr=q=>PROP.test(this.b[q.i].n)?1:0;parts=[...parts.filter(q=>!pr(q)),...parts.filter(pr)];
    let nv=0,ni=0,nc=0;for(const q of parts){if(!pr(q))nc+=q.g.index.count;nv+=q.g.attributes.position.count;ni+=q.g.index.count}
    const F=n=>new Float32Array(nv*n),P=F(3),N=F(3),C=F(3),C2=F(3),K=F(4),A=F(4),SI=new Uint16Array(nv*4),SW=F(4),I=nv>65535?new Uint32Array(ni):new Uint16Array(ni);
    const m=new T.Matrix4(),nm=new T.Matrix3(),q4=new T.Quaternion(),e=new T.Euler();let o=0,k=0;
    for(const q of parts){m.compose(new T.Vector3(...q.p),q4.setFromEuler(e.set(...q.r)),new T.Vector3(...q.s));nm.getNormalMatrix(m);
      const p=q.g.attributes.position,n=q.g.attributes.normal,uv=q.g.attributes.uv,ix=q.g.index,off=this.b[q.i].o,op=q.o||{},kn=op.k,c2=op.c2?col(op.c2):q.c;
      for(let i=0;i<p.count;i++){const j=o+i;V.fromBufferAttribute(p,i);const c=op.cf?op.cf(V):q.c;
        if(kn){K[j*4]=uv.getX(i)*kn.c;K[j*4+1]=kn.R?uv.getY(i)*kn.R:(kn.a=='x'?V.x:V.y)/kn.r+40;K[j*4+2]=kn.s==null?1:kn.s;K[j*4+3]=kn.n||0}
        V.applyMatrix4(m);
        if(op.w){const w=op.w(V);SI[j*4]=this.ix[w[0]];SW[j*4]=w[1];SI[j*4+1]=this.ix[w[2]];SW[j*4+1]=w[3]}else{SI[j*4]=q.i;SW[j*4]=1}
        P[j*3]=V.x+off[0];P[j*3+1]=V.y+off[1];P[j*3+2]=V.z+off[2];V.fromBufferAttribute(n,i).applyMatrix3(nm).normalize().toArray(N,j*3);
        C[j*3]=c.r;C[j*3+1]=c.g;C[j*3+2]=c.b;C2[j*3]=c2.r;C2[j*3+1]=c2.g;C2[j*3+2]=c2.b;A.set(q.m,j*4)}
      for(let i=0;i<ix.count;i++)I[k++]=ix.getX(i)+o;o+=p.count}
    const g=new T.BufferGeometry(),at=(n,a,s)=>g.setAttribute(n,new T.BufferAttribute(a,s));
    at('position',P,3);at('normal',N,3);at('color',C,3);at('aCol2',C2,3);at('aKnit',K,4);at('aMat',A,4);at('skinIndex',SI,4);at('skinWeight',SW,4);g.setIndex(new T.BufferAttribute(I,1));
    g.boundingSphere=new T.Sphere(new T.Vector3(0,.7,0),(R||1.6)*.78);g.userData.r=[[0,nc,ni]];return g}
  bake(R){const no=this.lo,th=this.parts.filter(p=>!no&&p.o&&p.o.thin);this.geo=this.build(this.parts.filter(p=>no||!(p.o&&p.o.thin)),R);if(th.length)this.thin=this.build(th,R);this.parts=null;return this}
  make(mat,thin){const root=new T.Group(),B={},list=[];
    for(const d of this.b){const b=new T.Bone();b.position.set(...d.p);(d.par?B[d.par]:root).add(b);B[d.n]=b;list.push(b)}
    const me=new T.SkinnedMesh(rest(this.geo),mat);me.castShadow=true;root.add(me);tiered(me,B);
    const sk=new T.Skeleton(list,this.b.map(d=>new T.Matrix4().makeTranslation(-d.o[0],-d.o[1],-d.o[2])));me.bind(sk,new T.Matrix4());
    let m2=null;if(this.thin&&thin){m2=new T.SkinnedMesh(this.thin,thin);m2.renderOrder=4;root.add(m2);m2.bind(sk,new T.Matrix4())}
    return{root,b:B,mesh:me,thin:m2,free(){sk.dispose&&sk.dispose()}}}}
/* smooth weights along a row of bones spaced seg apart on y */
const along=(names,seg)=>v=>{const n=names.length,y=abs(v.y)/seg,j=cl(Math.round(y),1,n-1),f=ss(j-.5,j+.5,y);return[names[j-1],1-f,names[j],f]};

/* ---------- yarn, felt and print: red is two by two knit stitches, green felt fuzz, blue a small flower print ---------- */
/* Pictures made of plain numbers in our own memory, never of a canvas: a phone may keep a canvas on its graphics chip and wipe it when you switch apps, and an empty yarn picture made the bunnies black */
const picture=(S,d,mip)=>{const t=new T.DataTexture(d,S,S,T.RGBAFormat);t.magFilter=T.LinearFilter;t.minFilter=mip?T.LinearMipmapLinearFilter:T.LinearFilter;t.generateMipmaps=!!mip;t.needsUpdate=true;return t};
let _yarn;
function yarn(){if(_yarn)return _yarn;const S=128,d=new Uint8Array(S*S*4),by=v=>Math.round(255*cl(v));
  const rnd=n=>{const x=sin(n*127.1)*43758.5453;return x-floor(x)};
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const u=x/S*2,v=(1-y/S)*2,fu=fr(u),s=abs(fu*2-1),q=v-.62*s,row=floor(q),fv=fr(q); // V shaped stitches, arms high at the sides
      const side=1-abs(s-.5)*2,h=pow(max(0,side),.55)*pow(max(0,sin(PI*fv)),.42),ply=.5+.5*sin((fv*3.2+s*2.2)*TAU),lit=.50+.46*h+.07*ply*h+(rnd(floor(u)%2*7+(row&1)*3+1)-.5)*.05;
      const f=.5+.5*(rnd(x*1.7+y*57.3)-.5)+.25*(rnd(floor(x/3)*3.1+floor(y/3)*91.7)-.5);
      let b=0;for(const[cx,cy,r,a0]of[[.5,.5,.42,0],[1.5,1.5,.42,.6],[1.5,.45,.16,0],[.45,1.5,.16,0]]){const X=u-cx,Y=v-cy,l=hypot(X,Y),a=atan2(Y,X)+a0;if(l<r*(.62+.38*cos(a*5)))b=1;if(r>.3&&l<.1)b=.0}
      const i=((S-1-y)*S+x)*4;d[i]=by(lit);d[i+1]=by(f+.25);d[i+2]=255*b;d[i+3]=255} // lowest row first
  const t=picture(S,d,1);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return _yarn=t}

/* ---------- material: standard lighting + per-vertex surface, cloth, soft sky reflection, marble sweep ----------
   vKnit.w > 0 stripes; -1 flower print; -2 check; -3 corduroy ribs
   Graphics chips differ in what they make of pow or sqrt of something below zero, of 0/0 and so on: some say 0, some "not a number", and that is drawn BLACK. So: no pow of anything
   that can be negative, no sqrt without max, a normal that is nothing gets replaced, the yarn picture can darken but never blacken, and the last lines check the finished colour:
   whatever is not a number becomes the plain colour of the cloth */
const patch=(m,u)=>{m.onBeforeCompile=s=>{s.uniforms.uStone=u.uStone;s.uniforms.uBase=u.uBase;s.uniforms.uYarn={value:yarn()};
  s.vertexShader='attribute vec4 aMat,aKnit;attribute vec3 aCol2;varying vec4 vMat,vKnit;varying vec3 vWP,vCol2;\n'+s.vertexShader.replace('#include <skinning_vertex>','#include <skinning_vertex>\nvMat=aMat;vKnit=aKnit;vCol2=aCol2;vWP=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader='varying vec4 vMat,vKnit;varying vec3 vWP,vCol2;uniform float uStone,uBase;uniform sampler2D uYarn;\n'+s.fragmentShader
  .replace('#include <color_fragment>',`#include <color_fragment>
   float grain=1.;
   if(vKnit.z!=0.){vec4 yt=texture2D(uYarn,vKnit.xy*.5);grain=vKnit.z>0.?mix(1.,max(yt.r,.45)*1.24,vKnit.z):mix(1.,.62+.5*yt.g,-vKnit.z);
    if(vKnit.w>0.){float r2=(vKnit.y-.62*abs(fract(vKnit.x)*2.-1.))/vKnit.w,x=fract(r2),sd=x>.5?min(x-.5,1.-x):-min(x,.5-x);
     #if __VERSION__>=300
      float fw=max(fwidth(vKnit.y/vKnit.w)*1.2,.004);
     #else
      float fw=.03;
     #endif
     diffuseColor.rgb=mix(diffuseColor.rgb,vCol2,clamp(sd/fw+.5,0.,1.));}
    else if(vKnit.w<-2.5){float rb=.5+.5*cos(vKnit.x*6.2832);grain*=.60+.52*sqrt(max(rb,0.));diffuseColor.rgb=mix(vCol2,diffuseColor.rgb,.35+.65*rb);}
    else if(vKnit.w<-1.5){vec2 ck=step(.5,fract(vKnit.xy*.5));diffuseColor.rgb=mix(diffuseColor.rgb,vCol2,(ck.x+ck.y)*.5);}
    else if(vKnit.w<-.5)diffuseColor.rgb=mix(diffuseColor.rgb,vCol2,smoothstep(.35,.65,yt.b));}
   float wob=sin(vWP.x*17.+sin(vWP.z*13.)*1.3)*.5+sin(vWP.z*21.+vWP.y*9.)*.5;
   float sFront=-.5+uStone*2.9, sH=vWP.y-uBase+wob*.03, sk=(1.-smoothstep(sFront-.05,sFront+.05,sH))*step(-.5,vMat.w);
   float vein=max(0.,1.-abs(sin(vWP.x*6.+vWP.y*9.+vWP.z*5.+2.4*sin(vWP.y*7.+vWP.z*9.)+1.2*sin(vWP.x*19.))));vein*=vein*vein;vein*=vein*vein;
   float lum=dot(diffuseColor.rgb,vec3(.3,.5,.2));
   diffuseColor.rgb=mix(diffuseColor.rgb*grain,mix(vec3(.80,.77,.72),vec3(.42,.43,.48),vein*.55)*(.62+.38*smoothstep(0.,.5,lum))*mix(1.,grain,.55),sk);`)
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(vMat.x,.42,sk);')
  .replace('#include <metalnessmap_fragment>','float metalnessFactor=vMat.y*(1.-sk);')
  .replace('#include <emissivemap_fragment>',`totalEmissiveRadiance+=diffuseColor.rgb*vMat.z*(1.-sk);
   float sD=clamp((sH-sFront)/.045,-6.,6.);totalEmissiveRadiance+=vec3(.25,.9,.8)*exp(-sD*sD)*step(.02,uStone)*step(uStone,.98);`)
  .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
   normal=dot(normal,normal)>.2?normal:normalize(vViewPosition);geometryNormal=normal;`)
  .replace('#include <aomap_fragment>',`#include <aomap_fragment>
   {vec3 vd=geometry.viewDir;float nv=clamp(dot(normal,vd),0.,1.),gz=max(1.-nv,.0001),fz=gz*gz;fz*=fz;
    vec3 rw=inverseTransformDirection(reflect(-vd,normal),viewMatrix);
    float g=1.-roughnessFactor;vec3 sky=mix(vec3(.30,.13,.09),vec3(.62,.72,.95),smoothstep(-.25,.75,rw.y))+vec3(.9,.85,.75)*smoothstep(.86,.97,rw.y)*g;
    vec3 f0=mix(vec3(.05),diffuseColor.rgb,min(1.,vMat.y*2.2)*(1.-sk));
    reflectedLight.indirectSpecular+=sky*(f0+(1.-f0)*fz*.7)*g*g*1.15;
    float fuzz=gz*gz*sqrt(gz)*(1.-g)*(1.-sk),sh=max(vMat.w,0.);
    reflectedLight.indirectSpecular+=(diffuseColor.rgb*(.5+1.6*sh)+vec3(.04,.05,.08))*fuzz+vec3(.55,.68,1.)*fz*.10*(1.-g*.5);
    vec3 lit=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;float dk=1.-smoothstep(.05,.42,dot(lit,vec3(.34,.5,.16))/max(dot(diffuseColor.rgb,vec3(.34,.5,.16)),.03));
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.085,.095,.13)*dk;
    reflectedLight.indirectSpecular+=vec3(.42,.56,.95)*pow(gz,2.6)*(.45+.55*smoothstep(-.3,.6,normal.y))*.34*dk*(.4+.6*sqrt(max(lum,0.)));
    reflectedLight.directDiffuse*=1.-.25*sh*(1.-fuzz);}`)
  .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );',`vec3 oL=outgoingLight; // brighter than 8 is white anyway; written so that "not a number" fails the test
   outgoingLight=oL.r>=0.&&oL.g>=0.&&oL.b>=0.?min(oL,vec3(8.)):mix(vColor,vec3(.70,.67,.62),step(.5,uStone)*step(-.5,vMat.w))*.5;
   gl_FragColor=vec4(outgoingLight,diffuseColor.a);`)};
  m.customProgramCacheKey=()=>'mhActor4';return m};
function mats(){const u={uStone:{value:0},uBase:{value:0}};
  return{u,skin:patch(new T.MeshStandardMaterial({vertexColors:true,skinning:true}),u),cloth:patch(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}),u),
    thin:patch(new T.MeshStandardMaterial({vertexColors:true,skinning:true,side:T.DoubleSide,transparent:true,opacity:.62}),u)}}
/* ---------- small shared bits ---------- */
let _dot,_blobM,_blobG,_glow;
const dotTex=()=>{if(_dot)return _dot;const S=64,d=new Uint8Array(S*S*4).fill(255),P=[[0,1],[.3,.55],[.65,.14],[1,0]]; // a soft round spot
  for(let i=0;i<S*S;i++){const r=min(1,hypot(i%S-31.5,floor(i/S)-31.5)/32),k=r<.3?0:r<.65?1:2,a=P[k],b=P[k+1];d[i*4+3]=Math.round(255*lerp(a[1],b[1],(r-a[0])/(b[0]-a[0])))}return _dot=picture(S,d,1)};
const glowSprite=(c,s,o)=>{const m=new T.Sprite(new T.SpriteMaterial({map:dotTex(),color:c,transparent:true,opacity:o,blending:T.AdditiveBlending,depthWrite:false}));m.scale.set(s,s,1);return m};
function blob(r){_blobG=_blobG||new T.PlaneGeometry(2,2).rotateX(-PI/2);_blobM=_blobM||new T.MeshBasicMaterial({map:dotTex(),color:0x1a0610,transparent:true,opacity:.62,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const m=new T.Mesh(_blobG,_blobM);m.scale.set(r,1,r);m.renderOrder=1;return m}
function setBlob(m,f,x,z,r,k){const y=f(x,z),e=.16;let sx=(f(x+e,z)-f(x-e,z))/(2*e),sz=(f(x,z+e)-f(x,z-e))/(2*e);if(abs(sx)>1.4)sx=0;if(abs(sz)>1.4)sz=0;
  m.position.set(x,y+.022,z);m.rotation.set(atan2(sz,1),0,atan2(sx,1));m.scale.set(r*k,1,r*k)}

/* ---------- what makes each bunny itself ---------- */
const earP=(E,t,u,side)=>[side*E.th*(1-.25*t)*sqrt(max(0,1-u*u))+side*.003,t*E.len,u*E.wd(t)*.98];
const rim=(D,n,fn,k,r,c,o)=>{for(let i=0;i<k;i++){const a=i/k*TAU,b=(i+.5)/k*TAU;D.sew(n,fn(cos(a),sin(a)),fn(cos(b),sin(b)),r,c,o)}};
const hash=n=>{const x=sin(n*91.7+3.1)*43758.5453;return x-floor(x)};
/* a ball of cut yarn: a soft core and lots of loose ends */
const pompom=(D,n,r,c1,c2,k,len=.32,flat=1)=>{D.add(n,def(ball(26,18),v=>{const j=1+.06*sin(v.y*17+v.z*9)*sin(v.x*15+v.z*13);v.multiplyScalar(r*.9*j)}),c2,M.cloth,[0,0,0],[0,0,0],1,{k:{c:20,R:14,s:-1}});
  if(D.lo){D.add(n,ball(18,14),c1,M.cloth,[0,0,0],[0,0,0],[r*1.05,r*(1+len*.5*flat),r*1.05],{k:{c:9,R:7,s:-1}});return}
  for(let i=0;i<k;i++){const y=1-2*(i+.5)/k,a=i*2.39996,q=sqrt(1-y*y),d=[cos(a)*q,y,sin(a)*q],l=1+len*(.4+.6*hash(i)),w=[hash(i+7)-.5,hash(i+13)-.5,hash(i+21)-.5].map(x=>x*.35*r);
    const p=d.map(x=>x*r*.7),e=d.map((x,j)=>x*r*l*(j==1?flat:1)+w[j]);const s=dash(p,e,r*.085);D.add(n,gS(1,5,4),i%3?c1:c2,M.cloth,s[0],s[1],s[2])}};
const DECO={
 dibs(D,C,surf,w){const o={w};
  const heel=(x,y)=>surf(x*.80,.085+y*.135,.0045);D.add('torso',sheet(heel,18,1),CORAL,M.cloth,[0,0,0],[0,0,0],1,{w,k:{c:30,r:.0245}});rim(D,'torso',(x,y)=>surf(x*.74,.085+y*.123,.009),20,.0052,THREAD,o);
  for(let i=0;i<13;i++)D.sew('torso',surf(PI,.10+i*.052,.004),surf(PI,.13+i*.052,.004),.006,CORAL,o);
  for(let i=0;i<11;i++){const a=(i/11-.5)*PI*.92,b=((i+.55)/11-.5)*PI*.92,p=a=>{const r=.158;return[0,.655+cos(a)*(.147+.003),sin(a)*(r+.052)]};D.sew('torso',p(a),p(b),.0055,CORAL,o)}
  // darned patch on the back of the upright ear
  const E=C.ears.R,b=E.names[0],pt=(x,y)=>earP(E,.40+y*.13,x*.62-.05,-1),ow={w:E.wf};D.add(b,sheet((x,y)=>{const p=pt(x,y);p[0]-=.003;return p},10),'#2fa7a0',M.cloth,[0,0,0],[0,0,0],1,{w:E.wf,k:{c:9,r:.0245}});
  for(let i=0;i<5;i++){const u=-1+i*.5;for(let j=0;j<4;j++){const v=-1+j*.52;D.sew(b,sh(pt(u,v)),sh(pt(u,v+.3)),.0042,'#ffd36b',ow).sew(b,sh(pt(v,u)),sh(pt(v+.3,u)),.0042,'#ffd36b',ow)}}
  function sh(p){p[0]-=.007;return p}
  for(const e of[1,-1])for(let i=0;i<3;i++)D.sew(b,sh(pt(e*.85,-.7+i*.6)),sh(pt(e*1.25,-.6+i*.6)),.0045,THREAD,ow);
  pompom(D,'pom',.128,'#33d3c5','#17a89f',260,.16)},
 pudge(D,C,surf,w,cloth){const o={w};
  // crochet bobbles, a frilled hem, a doily tail and one flower
  for(let r=0;r<4;r++){const y=.10+r*.125,n=[15,16,15,13][r];for(let i=0;i<n;i++){const a=(i+(r%2)*.5)/n*TAU;if(cos(a)>.72&&r==3)continue;const p=surf(a,y,.004);D.add('torso',ball(9,7),r%2?'#f7c65a':'#f2b43c',cloth,p,[0,-a,0],[.016,.026,.028],{w,k:{c:5,R:4}})}}
  D.add('torso',def(gT(1,.1,10,96),v=>{const a=atan2(v.y,v.x),u=(hypot(v.x,v.y)-1)*10,z=v.z*10,p=surf(a,.0,.012+.020*sin(a*14)+u*.012);v.set(p[0],-.012+z*.034,p[2])}),'#fff0d2',cloth,[0,0,0],[0,0,0],1,{w,k:{c:70,R:4}});
  const f=surf(1.05,.655,.0),fb=[f[0]-.01,f[1]+.02-C.j[1],f[2]];for(let i=0;i<6;i++){const a=i/6*TAU;D.add('head',ball(12,9),i%2?'#ff8a70':'#ff7a5e',cloth,[fb[0]+.02+cos(a)*.012,fb[1]+.018+sin(a)*.040,fb[2]+.016+cos(a)*.038],[.5,-.7,a],[.016,.030,.026],{k:{c:7,R:5}})}
  D.add('head',ball(12,9),'#fff0d2',cloth,[fb[0]+.034,fb[1]+.022,fb[2]+.030],[0,0,0],.021,{k:{c:6,R:5}});for(const a of[.5,1.0])D.add('head',blade(.075,.02,.026,.008,'b'),'#2fa7a0',cloth,[fb[0]-.005,fb[1]-.004,fb[2]+.005],[0,a*2.2,.35]);
  D.add('head',ball(14,10),'#fff0d2',cloth,[0,.725-C.j[1]+.018,0],[0,0,0],[.036,.034,.036],{k:{c:9,R:6}});
  for(let i=0;i<9;i++){const a=i/9*TAU;D.add('pom',ball(12,9),'#fff0d2',cloth,[-.008,sin(a)*.082,cos(a)*.082],[-a,0,0],[.026,.036,.044],{k:{c:7,R:5}})}
  D.add('pom',ball(16,12),'#ffd9a0',cloth,[-.020,0,0],[0,0,0],[.040,.066,.066],{k:{c:12,R:8}}).add('pom',ball(12,9),'#ff7a5e',cloth,[-.052,0,0],[0,0,0],[.022,.034,.034],{k:{c:8,R:6}})},
 noodle(D,C,surf,w,cloth){
  D.add('eR3',new T.TorusKnotGeometry(.042,.0225,sg_(72,20),sg_(9,4),2,3),'#a5e2ca',cloth,[-.004,-.035,.0],[1.2,.3,0],[1,1.05,1.05],{k:{c:60,R:4,s:-.8}});
  for(const k of'LR'){D.add('sh'+k,ball(16,12),'#ffd0a3',cloth,[.006,0,0],[0,0,0],[.047,.052,.046],{k:{c:10,R:8,s:-.8}});for(let i=0;i<4;i++){const a=i*PI/2+.4;D.sew('sh'+k,[.050,cos(a)*.012,sin(a)*.012],[.044,cos(a)*.03,sin(a)*.03],.0035,CORAL)}
    const E=C.ears[k];for(let i=0;i<5;i++)D.sew(E.names[0],earP(E,.985,-.6+i*.3,-1).map((x,j)=>j?x:0),[-.006,E.len*1.045+.012*(i%2),(-.7+i*.35)*E.w[2]],.0045,'#ff9d6b',{w:E.wf})}
  for(let i=0;i<9;i++)D.sew('torso',surf(PI,.05+i*.075,.003),surf(PI,.095+i*.075,.003),.0045,'#ff9d6b',{w});
  // tassel tail
  D.add('pom',cyl(.010,.010,.09,8),'#ff9d6b',cloth,[-.035,.01,0],[0,0,1.15]).add('pom',ball(14,10),'#ffb185',cloth,[-.085,-.01,0],[0,0,0],[.036,.04,.036],{k:{c:9,R:7}}).add('pom',ring(.026,.009,16),TEAL,M.cloth,[-.092,-.040,0],[PI/2,0,0]);
  if(D.lo)D.add('pom',gC(.022,.060,.14,14),'#ffb185',cloth,[-.099,-.115,0]);
  for(let i=0;i<22;i++){const a=i*2.4,q=sqrt(i/22);D.sew('pom',[-.092+cos(a)*q*.02,-.045,sin(a)*q*.02],[-.105+cos(a)*q*.062,-.175-.02*hash(i),sin(a)*q*.062],.0085,i%3?'#ff9d6b':'#ffc59c')}},
 patches(D,C,surf,w,cloth){const o={w},P=[['#e8786a','#ffe3cf',-1],['#fbe3cf','#5f86c9',-2],['#ffd36b','#e8786a',-1],['#5f86c9','#fdf0df',-1],['#fdf0df','#d9607e',-2],['#8fc9a8','#fdf0df',-1],['#8a5aa8','#e3c4f0',-1],['#ffd9e0','#d9607e',-2]];
  const rows=[-.005,.125,.255,.375,.50,.62,.725],n=8;
  for(let r=0;r<rows.length-1;r++)for(let i=0;i<n;i++){const a0=(i+.5*(r%2)-.25)/n*TAU,da=TAU/n/2,ym=(rows[r]+rows[r+1])/2,h=(rows[r+1]-rows[r])/2,ca=cos(a0);if(r>=3&&ca>.55&&r<5)continue;const q=P[(r*3+i*5+(i>>1))%P.length];
    D.add('torso',sheet((x,y)=>surf(a0+x*da*.975,ym+y*h*.97,.003+.017*pow((1-x*x*x*x)*(1-y*y*y*y),.6)),7),q[0],M.cloth,[0,0,0],[0,0,0],1,{w,c2:q[1],k:{c:q[2]==-1?2.6:5,R:q[2]==-1?2.6:5,n:q[2],s:-1}});
    const p=surf(a0-da,ym,.010);D.sew('torso',[p[0],p[1]-.014,p[2]],[p[0],p[1]+.014,p[2]],.0045,THREAD,o)}
  // safety pin across a seam on the back
  const a=2.28,q=(da,y,o)=>surf(a+da,y,o),B='#e5b04a';const L=(x,y,r)=>D.sew2(x,y,r);D.sew2=(x,y,r)=>{const d=dash(x,y,r);D.add('torso',cyl(1,1,1,7),B,M.brass,d[0],d[1],[r,d[2][1]*2,r],o)};
  L(q(-.16,.335,.030),q(.24,.275,.032),.0055);L(q(-.12,.305,.034),q(.24,.262,.034),.005);D.add('torso',ring(.013,.005,14),B,M.brass,q(.27,.264,.032),[0,-a,0],1,o).add('torso',ball(12,9),B,M.brass,q(-.19,.325,.030),[0,-a,.2],[.012,.026,.022],o);
  const E=C.ears.R,b=E.names[0];for(let i=0;i<11;i++)D.sew(b,earP(E,.1+i*.08,0,-1),earP(E,.14+i*.08,0,-1),.0055,THREAD,{w:E.wf});
  for(let i=0;i<13;i++){const t=i*2.4,q=P[i%P.length],r=.35+.65*(i/13);D.add('pom',blade(.15-.045*(i/13),.022,.036,.006,'b'),q[0],M.cloth,[.0,0,0],[0,cos(t)*r*1.1,sin(t)*r*1.1],1,{c2:q[1],k:{c:2,R:3,n:q[2],s:-1}})}
  D.add('pom',ball(14,10),'#ffd36b',M.cloth,[-.028,0,0],[0,0,0],[.034,.042,.042],{k:{c:9,R:7}});
  C.rib=[{bone:'torso',at:surf(-2.35,.10,.012),n:12,seg:.052,w0:.0055,w1:.005,c:['#d9607e','#d9607e'],drag:.3,flow:.5}]},
 crumb(D,C,surf,w,cloth){const o={w};
  for(let i=0;i<46;i++){const a=(hash(i)-.5)*TAU,y=.40+.23*hash(i+50);if(abs(a)<.35&&y<.56)continue;const p=surf(a,y,.0085);D.add('torso',new T.BoxGeometry(1,1,1),'#fffaf0',M.shine,p,[hash(i)*3,hash(i+9)*3,0],.0075+.005*hash(i+3),o)}
  for(const s of[1,-1])for(let i=0;i<5;i++){const p=surf(s*(.60+.11*(i%3)),.437+.026*(i>>1)+.012*(i%2),.022);D.add('torso',ball(6,5),'#fffaf0',M.shine,p,[0,0,0],.0062,o)}
  for(const k of'LR'){const E=C.ears[k],b=E.names[0];for(let i=0;i<9;i++){const t=.08+i*.105;D.add(b,ball(7,5),'#b5702c',cloth,[0,t*E.len,E.wd(t)*.97],[0,0,0],[.014,.017,.011],{w:E.wf}).add(b,ball(7,5),'#b5702c',cloth,[0,t*E.len,-E.wd(t)*.97],[0,0,0],[.014,.017,.011],{w:E.wf})}}
  // swirl of cream for a tail, one teal sprinkle on top
  let y=0;[[.066,.036],[.052,.033],[.036,.028],[.019,.022]].forEach(([r,t],i)=>{D.add('pom',def(gT(1,.1,12,40),v=>{const a=atan2(v.y,v.x),u=(hypot(v.x,v.y)-1)*10,z=v.z*10,k=1+.10*cos(a*7+i*.8);v.set(-y-z*t*k,sin(a)*(r+u*t)*k,cos(a)*(r+u*t)*k)}),'#fff6e6',[.45,0,.05,0]);y+=t*1.15});
  D.add('pom',ball(16,10),'#fff6e6',[.45,0,.05,0],[.012,0,0],[0,0,0],[.04,.085,.085]).add('pom',tube(-.05,t=>[.018*(1-t*.8),.018*(1-t*.8)],10,8),'#fff6e6',[.45,0,.05,0],[-y+.012,0,0],[0,0,-PI/2]);
  D.add('pom',cyl(.007,.007,.032,7),TEAL,M.shine,[-.07,.052,.02],[.7,.4,.5]).add('pom',cyl(.007,.007,.032,7),CORAL,M.shine,[-.045,-.03,.075],[1.2,.2,-.5]).add('pom',cyl(.007,.007,.032,7),TEAL,M.shine,[-.075,-.045,-.03],[.2,.9,.8])},
 moth(D,C,surf,w,cloth,ez){const J=C.j[1];
  D.bone('fringe','head',.05,C.top-.03-J,0);
  for(let i=0;i<26;i++){const u=(i/25-.5)*2,h=hash(i),l=.17+.055*h-.045*abs(u);D.add('fringe',blade(l,.017,.012,.009,'d',.02),i%3==0?'#c9b4e8':i%3==1?'#8a70b4':'#ab93cf',M.velvet,[.075+.075*sqrt(max(0,1-u*u))+.008*h,-.012-.045*u*u,u*.15],[u*-.55,PI/2-u*.95,0,'YXZ'].slice(0,3),1)}
  for(let i=0;i<14;i++){const a=i/14*TAU;D.add('head',blade(.10+.04*hash(i+4),.016,.008,.008,'d',.01),i%2?'#c9b4e8':'#9a80c4',M.velvet,[cos(a)*.03-.01,C.top-J+.004,sin(a)*.03],[sin(a)*-1.35,0,cos(a)*1.35])}
  for(const k of'LR'){const s=k=='R'?1:-1;D.bone('ant'+k,'head',.155,C.eyes[k][0]+.105-J,s*.06);const P=t=>[.035+.05*t,.135*t-.03*t*t,s*(.02+.115*t)];
    for(let i=0;i<6;i++)D.sew('ant'+k,P(i/6),P((i+1)/6),.0062,'#5b4380');for(let i=1;i<9;i++)for(const e of[1,-1]){const p=P(i/9),l=.030*(1-abs(i/9-.5));D.sew('ant'+k,p,[p[0]+.006,p[1]+e*l*.9,p[2]-e*s*l*.55],.0035,i%2?'#e7daf8':'#c9b4e8')}
    const E=C.ears[k];for(let i=0;i<30;i++){const q=i/29,t=.18+.80*(q<.5?q*2:2-q*2),u=q<.5?-1:1,p=[0,t*E.len,u*E.wd(t)*.93],l=.022+.03*hash(i);D.sew(E.names[0],p,[(hash(i+5)-.5)*.02,p[1]+l*.8*(t-.3),p[2]+u*l*(1.1-t*.5)],.0032,i%2?'#f3eafc':'#c9b4e8',{w:E.wf})}
    for(const[t,u,r]of[[.38,.05,.030],[.62,-.12,.020]])for(const x of[1,-1])D.add(E.names[0],ball(12,8),'#7a5fae',M.velvet,[x*E.th*.92,t*E.len,u*E.w[1]],[0,0,0],[.003,r,r],{w:E.wf})}
  pompom(D,'pom',.110,'#efe4fb','#c4abe6',230,.55,1);
  // folded wings: a cloak when still, sails when it runs
  {const A=col('#fff0c9'),B_=col('#e9b878'),K_=col('#6b4aa0'),q=new T.Color(),W=t=>.050+.150*pow(max(0,sin(PI*pow(t,.85)*.90)),.8)*(1-.18*exp(-(((t-.66)/.06)**2)));
   for(const k of'LR'){const s=k=='R'?1:-1;D.add('wg'+k,def(gS(1,24,30),v=>{const t=(1-v.y)/2,z=(v.z>=0?1:.34)*v.z*W(t)*1.35;v.set(v.x*.011*sqrt(max(0,1-v.y*v.y))-.02*sin(t*PI),-t*.47,s*(z+.05*t))}),'#fff0c9',M.velvet,[0,0,0],[0,0,0],1,{cf:v=>{const t=cl(-v.y/.47),u=(v.z*s-.05*t)/(W(t)*1.35);return q.copy(A).lerp(B_,.75*ss(.30,.62,u)+.5*ss(.7,.95,t)).lerp(K_,max(ss(.74,.86,u),ss(.93,.985,t)))}});
    for(const[y,z,r]of[[.185,.085,.050],[.375,.100,.032]])D.add('wg'+k,ball(18,12),'#4b2a78',M.velvet,[-.020*sin(y/.47*PI),-y,s*z],[0,0,0],[.0135,r,r]).add('wg'+k,ball(16,10),'#ffb347',M.velvet,[-.020*sin(y/.47*PI),-y,s*z],[0,0,0],[.0155,r*.66,r*.66]).add('wg'+k,ball(12,8),'#2a1747',M.velvet,[-.020*sin(y/.47*PI),-y,s*z],[0,0,0],[.0175,r*.34,r*.34])}}
  C.rib=[-1,1].map(s=>({bone:'torso',at:[C.tail[0]-.05,C.tail[1]-.02,s*.05],n:7,seg:.05,w0:.014,w1:.034,c:['#c9b4e8','#efe4fb'],drag:.1,flow:.7,side:s}))},
 mumbles(D,C,surf,w,cloth){const o={w},W=y=>C.rB(y),PI2='#c98f3a';
  // piping round the whole cushion, pinched at the corners
  const P=[];for(let i=0;i<=22;i++)P.push([lerp(-.045,.612,i/22),1]);const loopP=[...P.map(([y])=>new T.Vector3(0,y,W(y)+.004)),...P.slice().reverse().map(([y])=>new T.Vector3(0,y,-W(y)-.004))];
  D.add('torso',new T.TubeGeometry(new T.CatmullRomCurve3(loopP,true),D.lo?40:120,.0125,D.lo?4:7,true),PI2,M.cloth,[0,0,0],[0,0,0],1,{w,k:{c:90,R:3,s:-.8}});
  // two buttons that were never a pair, each pulling a dimple
  const bt=(a,y,r,c,h)=>{const p=surf(a,y,.006);D.add('torso',def(ball(18,10),v=>v.set(v.x*.012,v.y*r,v.z*r)),c,M.shine,p,[0,-a*.6,0],1,o).add('torso',def(ring(1,.14,20),v=>v.set(v.z*.05+.007,v.x*r*.80,v.y*r*.80)),c,M.shine,p,[0,-a*.6,0],1,o);for(let i=0;i<h;i++){const q=i/h*TAU+.6;D.add('torso',ball(6,5),INK,M.felt,[p[0]+.012,p[1]+cos(q)*r*.34,p[2]+sin(q)*r*.34],[0,0,0],[.004,.0058,.0058],o)}
   for(let i=0;i<7;i++){const q=i/7*TAU+.3;D.sew('torso',surf(a+cos(q)*(r+.008)/.2,y+sin(q)*(r+.008),.002),surf(a+cos(q)*(r+.032)/.2,y+sin(q)*(r+.032),.001),.0034,'#4f8589',o)}};
  bt(.16,.215,.036,'#a8324a',4);bt(-.10,.085,.027,'#f0d9a0',2);
  // a seam that gave up, and what was inside
  const F=surf(1.30,.585,-.012);for(let i=0;i<13;i++){const h=hash(i),a=i*2.4;D.add('torso',ball(12,9),i%3?'#fffaf0':'#efe6d6',M.cloth,[F[0]+.012+.020*cos(a)*h,F[1]+.034*sin(a)*h+.012*(i%3),F[2]+.012+.022*h],[h*3,a,0],[.026+.010*h,.022+.008*h,.028],{w,k:{c:7,R:5,s:-1}})}
  for(let i=0;i<4;i++)D.sew('torso',surf(.95,.43+i*.036,.004),surf(1.22,.445+i*.036,.006),.0042,CREAM,o);
  // a darned corner behind and a care label nobody read
  D.add('torso',sheet((x,y)=>surf(PI+.46+x*.17,.245+y*.050,.005),8),'#c27f92',M.cloth,[0,0,0],[0,0,0],1,{w,c2:'#eadcc6',k:{c:3,R:3,n:-1,s:-1}});for(let i=0;i<4;i++)for(const e of[1,-1])D.sew('torso',surf(PI+.46+e*.15,.205+i*.027,.007),surf(PI+.46+e*.20,.210+i*.027,.006),.0038,CREAM,o);
  D.add('torso',blade(.060,.022,.022,.003),'#fffaf0',M.cloth,[-.012,.02,-W(.02)-.006],[1.15,0,0],1,o);
  // tassel for a tail
  D.add('pom',ball(14,10),PI2,M.cloth,[-.014,0,0],[0,0,0],[.030,.030,.030],{k:{c:9,R:7}}).add('pom',ring(.020,.008,14),'#a8324a',M.cloth,[-.040,-.012,0],[0,0,PI/2-.4]);
  if(D.lo)D.add('pom',gC(.014,.038,.115,14),PI2,M.cloth,[-.086,-.036,0],[0,0,-1.09]);
  for(let i=0;i<20;i++){const a=i*2.4,q=sqrt(i/20);D.sew('pom',[-.040,-.012+cos(a)*q*.012,sin(a)*q*.014],[-.128-.015*hash(i),-.060+cos(a)*q*.034,sin(a)*q*.040],.0068,i%3?PI2:'#e8b961')}
  // the small Z
  for(const[a,b]of[[[0,.034,-.030],[0,.034,.030]],[[0,.034,-.030],[0,-.034,.030]],[[0,-.034,.030],[0,-.034,-.030]]])D.sew('zed',a,b,.0085,'#fff6e2')}};

/* ---------- small things to hold, on every bunny's skeleton; hidden until needed ---------- */
const HOLD=['hPh','hBu','hKn','hPd','hBg','ro0','ro1','ro2'];
const props=(D,def_)=>{const Q={k:{c:14,R:9,s:-.8}};
 D.add('hPh',box(.008,.052,.030,.3),'#ff8a70',M.shine,[.006,.018,0]).add('hPh',box(.003,.044,.024,.25),'#b8ecff',[.4,0,1.2,-1],[-.003,.018,0]).add('hPh',ball(8,6),'#17121c',M.eye,[.014,.052,.014],[0,0,0],.008);
 D.add('hBu',ball(16,12),'#e0a052',M.felt,[.018,.028,0],[0,0,0],[.042,.028,.046],Q).add('hBu',ball(14,8),'#7a3f22',M.felt,[.018,.008,0],[0,0,0],[.044,.012,.048]).add('hBu',def(ring(1,.16,20),v=>v.set(v.x*.040,v.z*.05+.012*0,v.y*.044)),'#8fc95a',M.felt,[.018,.016,0]).add('hBu',ball(14,8),'#e0a052',M.felt,[.018,-.004,0],[0,0,0],[.040,.014,.044]);for(let i=0;i<5;i++)D.add('hBu',ball(5,4),'#fff3d8',M.felt,[.018+cos(i*2.4)*.022,.050-.004*(i%2),sin(i*2.4)*.024],[0,0,0],.004);
 D.add('hKn',cyl(.009,.011,.075,10),'#ffd36b',M.felt,[0,-.004,0]).add('hKn',box(.0022,.030,.009,.3),'#eef4ff',M.brass,[0,.058,0]);
 D.add('hPd',box(.006,.066,.052,.2),'#8a5130',M.felt,[.010,.030,0],[0,0,.25]).add('hPd',box(.004,.058,.045,.2),'#fffaf0',M.cloth,[.002,.030,0],[0,0,.25]);for(const[a,b]of[[[-.004,.055,-.02],[-.006,.045,.018]],[[-.006,.044,.018],[-.001,.024,-.022]],[[0,.026,-.024],[.001,.016,.014]]])D.sew('hPd',a,b,.003,'#e2564a');
 D.add('hBg',def(ball(18,12),v=>{const t=(v.y+1)/2,q=.35;v.set(Math.sign(v.x)*pow(abs(v.x),q)*lerp(.034,.042,t),-.060+Math.sign(v.y)*pow(abs(v.y),q)*.062,Math.sign(v.z)*pow(abs(v.z),q)*lerp(.046,.054,t))}),'#fff0d8',M.felt,[0,0,0],[0,0,0],1,{c2:'#e2564a',k:{c:10,R:1,n:0}}).add('hBg',box(.044,.016,.056,.35),'#e2564a',M.felt,[0,-.022,0]).add('hBg',ball(12,8),'#e0a052',M.felt,[.004,.006,.012],[0,0,0],[.026,.022,.030]).add('hBg',ball(8,6),'#ffd36b',M.felt,[.0,.012,-.024],[.3,0,.2],[.008,.030,.008]);
 for(let i=0;i<(def_?3:1);i++){const e=def_?[[.30,0,-.16],[-.26,0,-.05],[.05,0,.16]][i]:[0,0,0],o=def_?[[0,.09,.035],[.015,.07,-.04],[-.035,.08,0]][i]:[0,0,0],l=def_?.40:.34;D.add('ro'+i,cyl(.027,.027,l,14),'#fbeee3',M.felt,o,e).add('ro'+i,cyl(.029,.029,.026,14),['#e2564a','#1fb5a9','#ffd36b'][i],M.cloth,o,e).add('ro'+i,cyl(.017,.017,l+.012,10),'#c9a77e',M.cloth,o,e)}};
/* ---------- what a thief wears to work and carries the swag in: each has its own, so you know them from behind ---------- */
const sackcloth=(D,c,c2,k)=>D.add('sack',def(ball(36,26),bagF(0)),c,M.cloth,[0,0,0],[0,0,0],1,{c2,k}).add('sack',def(ball(24,10),v=>{const a=atan2(v.z,v.x),t=(v.y+1)/2,r=lerp(.035,.088,t)*(1+.14*sin(a*7))*min(1,hypot(v.x,v.z)*2.5);v.set(-.115+cos(a)*r,-.03+t*.09,sin(a)*r)}),c,M.cloth,[0,0,0],[0,0,0],1,{c2,k:{...k,c:k.c*.7,R:k.R?4:0}});
const KIT={
 // the burglar he thinks he is: kerchief, felt mask with flying ends, the classic sack
 dibs(D,C,surf,w,cloth){kerchief(D,C,surf,w,TEAL,CREAM);
  const mh=a=>.034+.030*ss(.2,.9,cos(a)),my=a=>.612+.010*cos(a);D.add('torso',sheet((x,y)=>{const a=x*PI;return surf(a,my(a)+y*mh(a),.010+.004*(1-y*y))},36),CORAL,M.felt,[0,0,0],[0,0,0],1,{w,k:{c:60,R:5,s:-.8}});
  const kn=surf(PI,.602,.022);D.add('head',ball(14,10),CORAL,M.felt,[kn[0],kn[1]-C.j[1],0],[0,0,0],[.024,.028,.032]);for(const s of[1,-1])D.add('head',def(new T.PlaneGeometry(2,2,3,6),v=>{const t=(1-v.y)/2;v.set(-t*.10-.004,-t*.13-.02*t*t,s*(.012+t*.055)+v.x*(.014+.016*t))}),CORAL,M.felt,[kn[0],kn[1]-C.j[1],0],[0,s>0?0:0,0]).add('head',def(new T.PlaneGeometry(2,2,3,6),v=>{const t=(1-v.y)/2;v.set(-t*.10,-t*.13-.02*t*t,s*(.012+t*.055)-v.x*(.014+.016*t))}),'#d95f47',M.felt,[kn[0],kn[1]-C.j[1],0]);
  sackcloth(D,'#e2bd7c','#e2bd7c',{c:34,r:.0103,s:-1});D.add('sack',ring(.052,.014,20),'#8a5130',M.cloth,[-.115,-.018,0],[PI/2,0,0]);
  const a0=PI+.12,wa=.34,t0=.57,wt=.13;D.add('sack',sheet((x,y)=>onBag(a0+x*wa,t0-y*wt,.0045),10),'#2fa7a0',M.cloth,[0,0,0],[0,0,0],1,{k:{c:10,R:10,s:-1}});
  for(let i=0;i<4;i++)for(const e of[1,-1]){const k=(i-1.5)*.5;D.add('sack',ball(6,5),THREAD,M.cloth,onBag(a0+e*wa,t0+k*wt*1.05,.006),[0,0,0],[.006,.004,.012]).add('sack',ball(6,5),THREAD,M.cloth,onBag(a0+k*wa*1.05,t0+e*wt,.006),[0,0,0],[.006,.012,.004])}},
 // granny shawl and a picnic basket
 pudge(D,C,surf,w,cloth){const top=a=>.515-.075*cos(a),hem=a=>.36-.045*cos(a)+.012*cos(a*11);
  D.add('torso',sheet((x,y)=>{const a=x*PI,t=(1-y)/2;return surf(a,lerp(top(a),hem(a),t),.012+.030*t)},44),'#ef7258',cloth,[0,0,0],[0,0,0],1,{w,c2:'#fff0d2',k:{c:64,R:9,n:6}});
  for(let i=0;i<22;i++){const a=(i+.5)/11*PI;D.add('torso',ball(8,6),'#fff0d2',cloth,surf(a,hem(a)-.006,.046),[0,0,0],.017,{w,k:{c:5,R:4}})}
  const b=surf(0,.415,.034);D.add('torso',ball(14,10),'#fff0d2',M.shine,b,[0,0,0],[.012,.026,.026],{w});for(const z of[-.008,.008])D.add('torso',ball(6,5),'#8a5130',M.felt,[b[0]+.011,b[1],z],[0,0,0],.0042,{w});
  D.add('sack',def(ball(30,18),v=>{const t=(v.y+1)/2,k=lerp(.88,1.08,t),q=.42;v.set(-.120+Math.sign(v.x)*pow(abs(v.x),q)*.098*k,-.175+Math.sign(v.y)*pow(abs(v.y),q)*.085,Math.sign(v.z)*pow(abs(v.z),q)*.150*k)}),'#d8a054',M.cloth,[0,0,0],[0,0,0],1,{c2:'#9a6430',k:{c:16,R:9,n:-2,s:-1}})
   .add('sack',def(ring(1,.09,34),v=>v.set(-.120+Math.sign(v.x)*pow(abs(v.x),.45)*.108,-.092+v.z*.10,Math.sign(v.y)*pow(abs(v.y),.45)*.164)),'#9a6430',M.cloth)
   .add('sack',def(ring(1,.075,26,PI),v=>v.set(-.120+v.z*.14,-.095+v.y*.145,v.x*.145)),'#9a6430',M.cloth)
   .add('sack',def(ball(24,14),v=>v.set(-.120+v.x*.094,-.095+max(-.2,v.y)*.050*(1+.25*sin(v.z*7+v.x*5)),v.z*.142)),'#fff0d8',M.cloth,[0,0,0],[0,0,0],1,{c2:'#e2564a',k:{c:9,R:7,n:-2,s:-1}})},
 // a scarf as long as the rest of it, and a pair of poster tubes
 noodle(D,C,surf,w,cloth){const c1='#ff8a54',nY=C.neck;[[.012,.034,0],[.050,.030,.9]].forEach(([dy,r,o])=>D.add('torso',def(gT(1,.1,9,48),v=>{const a=atan2(v.y,v.x),u=(hypot(v.x,v.y)-1)*10,z=v.z*10,p=surf(a,nY+dy-.012*cos(a+o)+z*.024,.016+u*r*.55);v.set(...p)}),c1,cloth,[0,0,0],[0,0,0],1,{w,c2:CREAM,k:{c:26,R:4,s:-.8}}));
  D.add('mid',ball(14,10),c1,cloth,[C.knot[0]+.006,C.knot[1]+.02,0],[0,0,0],[.036,.046,.050],{k:{c:10,R:7,s:-.8}});
  const tb=(z,r,l,rx,c,x)=>{const e=[rx,0,.10];D.add('sack',cyl(r,r,l,20),'#f3dfba',M.felt,[x,-.10,z],e);for(const s of[1,-1])D.add('sack',cyl(r*1.14,r*1.14,.032,20),c,M.felt,[x-sin(.10)*s*l*.5,-.10+cos(rx)*s*l*.5,z+sin(rx)*s*l*.5],e);D.add('sack',cyl(r*1.03,r*1.03,.022,20),c,M.felt,[x,-.10,z],e)};
  tb(.02,.050,.56,.42,'#e2564a',-.085);tb(-.07,.034,.44,.62,'#1fb5a9',-.145);D.add('sack',cyl(.022,.022,.10,12),'#fbeee3',M.cloth,[-.112,.185,.142],[.42,0,.1])},
 // Sunday best: a squashed top hat, a tired tie, and a bundle on a stick
 patches(D,C,surf,w,cloth){const j2=C.j[1],HC='#4a3560',at=[-.005,C.top-j2-.018,C.hdz-.012],ro=[-.20,0,.13],H=(g,c,m,oo)=>D.add('head',g,c,m||M.felt,at,ro,1,oo||{k:{c:16,R:8,s:-.8}});
  H(def(gL([[.001,0],[.125,-.004],[.130,.006],[.122,.013],[.074,.012],[.070,.06],[.076,.13],[.080,.185],[.001,.187]].map(a=>new T.Vector2(...a)),26),v=>{const t=max(0,v.y-.03)/.15;v.x-=.030*t*t;v.z+=.022*sin(t*2.6);v.y-=.014*t*max(0,v.z/.08)}),HC);
  H(def(gT(1,.1,6,26),v=>v.set(v.x*.077,.034+v.z*.17,v.y*.077)),'#ffd36b');H(sheet((x,y)=>[-.081+.003*x*x,.092+y*.026-.02*x*x*0,x*.028],6),'#e8786a',M.cloth,{c2:'#ffe3cf',k:{c:3,R:3,n:-1,s:-1}});
  D.add('head',cyl(.004,.004,.055,6),'#8fc9a8',M.felt,[at[0]+.045,at[1]+.075,at[2]-.062],[.5,0,.2]).add('head',ball(10,8),'#d9607e',M.felt,[at[0]+.040,at[1]+.108,at[2]-.076],[0,0,0],[.018,.016,.018]);
  const nY=C.neck;D.add('torso',def(gT(1,.1,8,44),v=>{const a=atan2(v.y,v.x),u=(hypot(v.x,v.y)-1)*10,z=v.z*10,p=surf(a,nY-.020*cos(a)+z*.018,.020+u*.012);v.set(...p)}),'#fff6e6',M.cloth,[0,0,0],[0,0,0],1,{w});
  const n=surf(.06,nY-.026,.034);D.add('torso',ball(12,9),'#b8324a',M.felt,n,[0,0,.1],[.020,.024,.026],{w}).add('torso',sheet((x,y)=>{const t=(1-y)/2,p=surf(.06+.30*t+x*(.055+.10*t)*(t>.86?(1-t)/.14:1),nY-.045-t*.20,.030-.004*t);return p},12),'#b8324a',M.felt,[0,0,0],[0,0,0],1,{w,c2:'#ffd36b',k:{c:3,R:9,n:3,s:-.8}});
  D.add('sack',cyl(.011,.013,.62,8),'#8a5a34',M.felt,[-.045,.075,.0],[.95,0,.35]).add('sack',ball(8,6),'#a87343',M.felt,[-.075,.12,.09],[0,0,0],.017);
  const O=[-.115,.02,-.13],B=(g,c,m,oo)=>D.add('sack',g,c,m||M.cloth,O,[0,0,0],1,oo);B(def(ball(26,20),v=>{const k=1+.05*sin(atan2(v.z,v.x)*5);v.set(v.x*.125*k,-.095+v.y*.115,v.z*.130*k)}),'#e8786a',0,{c2:'#fff0d8',k:{c:9,R:7,n:-1,s:-1}});
  for(const[a,l]of[[.4,.10],[2.2,.09],[3.7,.11],[5.3,.08]])B(def(ball(10,8),v=>{const t=(v.x+1)/2;v.set(cos(a)*t*l-sin(a)*v.z*.030*(1.3-t),.012+t*.055+v.y*.010,sin(a)*t*l+cos(a)*v.z*.030*(1.3-t))}),'#e8786a',0,{c2:'#fff0d8',k:{c:4,R:3,n:-1,s:-1}})},
 // baker's boy: checked neckerchief, apron with a proper bow, a paper bag with a baguette
 crumb(D,C,surf,w,cloth){kerchief(D,C,surf,w,'#e2564a',CREAM);const ap='#5f9fd6';
  D.add('torso',sheet((x,y)=>{const t=(1-y)/2,a=x*(.62+.42*t);return surf(a,.205-t*(.215-.02*cos(x*9)),.013)},16),ap,M.cloth,[0,0,0],[0,0,0],1,{w,c2:'#fffaf0',k:{c:9,R:6,n:-2,s:-1}}).add('torso',sheet((x,y)=>surf(x*.34,.075+y*.035,.019),8),'#fffaf0',M.cloth,[0,0,0],[0,0,0],1,{w,k:{c:6,R:4,s:-1}});
  D.add('torso',def(gT(1,.1,6,44),v=>{const a=atan2(v.y,v.x),u=(hypot(v.x,v.y)-1)*10,z=v.z*10,p=surf(a,.196+z*.010,.012+u*.004);v.set(...p)}),ap,M.cloth,[0,0,0],[0,0,0],1,{w});
  const b=surf(PI,.190,.022);for(const s of[1,-1])D.add('torso',def(ball(16,12),v=>v.set(v.x*.020,v.y*lerp(.016,.052,(v.z*s+1)/2)+.022*max(0,v.z*s),v.z*.062+s*.064)),ap,M.cloth,b,[0,0,0],1,{k:{c:8,R:6,s:-1}}).add('torso',blade(.135,.016,.034,.007),ap,M.cloth,[b[0]-.006,b[1],b[2]+s*.012],[s*-.42,PI/2,0]);D.add('torso',ball(10,8),ap,M.cloth,b,[0,0,0],[.022,.022,.022]);
  const KP='#d6a872';D.add('sack',def(ball(26,18),v=>{const t=(v.y+1)/2,q=.32,f=1+.03*sin(v.y*9+v.z*4);v.set(-.115+Math.sign(v.x)*pow(abs(v.x),q)*lerp(.062,.082,t)*f,-.155+Math.sign(v.y)*pow(abs(v.y),q)*.135,Math.sign(v.z)*pow(abs(v.z),q)*lerp(.092,.112,t)*f)}),KP,M.felt,[0,0,0],[0,0,0],1,{k:{c:14,R:12,s:-.7}});
  D.add('sack',def(gT(1,.1,5,40),v=>{const a=atan2(v.y,v.x),q=.36,c=cos(a),s=sin(a);v.set(-.115+Math.sign(c)*pow(abs(c),q)*.084+v.z*.0,-.022+v.z*.20+.008*sin(a*20),Math.sign(s)*pow(abs(s),q)*.114)}),'#c08f58',M.felt).add('sack',sheet((x,y)=>{const r=sqrt(max(0,1-x*x*.0));return[-.200,-.150+y*.045,x*.045]},8,1),'#e2564a',M.cloth);
  const bg=(z,l,rx,rz,x)=>{D.add('sack',def(ball(16,18),v=>v.set(v.x*.032*sqrt(max(0,1-v.y*v.y*.25)),v.y*l/2,v.z*.036)),'#d9893c',M.felt,[x,.075,z],[rx,0,rz],1,{k:{c:10,R:14,s:-.8}});for(let i=0;i<4;i++){const u=(.05+i*.12)*l;D.add('sack',ball(8,6),'#ffe2a8',M.felt,[x-sin(rz)*u-.029*cos(rz),.075+cos(rx)*u,z+sin(rx)*u],[rx+.5,0,rz],[.006,.020,.009])}};bg(.045,.40,.20,.16,-.105);bg(-.035,.30,-.24,.10,-.130)},
 // velvet collar with a moon clasp and a round box for hats, or for other things
 moth(D,C,surf,w){const V1='#3d2560',V2='#5b3a8c',nY=C.neck;
  D.add('torso',def(gT(1,.1,10,90),v=>{const a=atan2(v.y,v.x),u=(hypot(v.x,v.y)-1)*10,z=v.z*10,p=surf(a,nY+.008+z*.040+.012*sin(a*13)*z,.014+u*.022+.012*sin(a*13));v.set(...p)}),V2,M.velvet,[0,0,0],[0,0,0],1,{w});
  const b=surf(0,nY-.006,.048);D.add('torso',def(ring(.024,.010,20,PI*1.25),v=>{const x=v.x;v.x=v.z;v.z=x}),'#ffe2a0',[.35,.1,.35,0],b,[.6,0,0],1,{w});
  const x=(r,l,X,c,m,oo)=>D.add('sack',cyl(r,r,l,36),c,m||M.velvet,[X,-.150,0],[0,0,PI/2],1,oo);x(.150,.085,-.095,V1);x(.158,.022,-.062,V2);x(.158,.022,-.134,V2);
  D.add('sack',def(new T.CircleGeometry(1,26),v=>{const X=v.x,Y=v.y;v.set(-.147,-.150+Y*.140,X*.140)}),'#2a1747',M.velvet);
  D.add('sack',cyl(.082,.082,.004,30),'#ffe9b0',[.5,0,.42,0],[-.149,-.150,.012],[0,0,PI/2]).add('sack',cyl(.076,.076,.005,30),'#2a1747',M.velvet,[-.1505,-.138,-.026],[0,0,PI/2]);
  for(const[y,z,r]of[[.055,-.065,.011],[-.02,-.095,.007],[.09,-.01,.007],[-.075,-.055,.009]])D.add('sack',ball(8,6),'#ffe9b0',[.5,0,.5,0],[-.150,-.150+y,z],[0,0,0],[.003,r,r]);D.add('sack',def(ring(1,.09,20,PI),v=>v.set(-.098+v.z*.10,.0+v.y*.055,v.x*.050)),'#ffe2a0',M.brass)},
 // he took the pillow as well
 mumbles(D,C,surf,w,cloth){const PC='#f4ead6',PS='#8fa8c8';D.add('sack',def(ball(34,24),v=>{const q=.45,c=v.z,h=v.y,e=(1-pow(abs(c),4)*.55)*(1-pow(abs(h),4)*.55);v.set(-.105+v.x*.095*e,-.165+Math.sign(h)*pow(abs(h),q)*.145*(1+.09*c*c),Math.sign(c)*pow(abs(c),q)*.175*(1+.09*h*h))}),PC,M.cloth,[0,0,0],[.10,0,0],1,{c2:PS,k:{c:18,r:.026,n:3,s:-1}});
  D.add('sack',def(ring(1,.05,44),v=>{const a=atan2(v.y,v.x),c=cos(a),q=sin(a);v.set(-.105+v.z*.2,-.165+Math.sign(q)*pow(abs(q),.45)*.150*(1+.09*c*c),Math.sign(c)*pow(abs(c),.45)*.180*(1+.09*q*q))}),PS,M.cloth,[0,0,0],[.10,0,0]);
  D.add('sack',def(gT(1,.12,6,24),v=>v.set(-.105+v.x*.108,-.165+v.y*.155,v.z*.28-.02)),'#8a5130',M.cloth)}};
/* ---------- visitors' clothes: one small mesh on the same skeleton. Only looks, never a hint of who is a thief ---------- */
const OUTFIT={hats:['none','bowler','beret','bobble','boater','cap','bow'],necks:['kerchief','scarf','bowtie','none'],bags:['none','satchel','camera','handbag','guide'],colors:['#1fb5a9','#e2705c','#ffd36b','#5f86c9','#8a5aa8','#8fc9a8','#d9607e','#fff0d8']};
const pick=(l,v,h)=>typeof v=='string'&&l.includes(v)?v:l[floor((typeof v=='number'&&isFinite(v)?abs(v)%l.length:h*l.length*.9999))];
function outfit(o){const O=o&&typeof o=='object'?o:{seed:o};let n=0;const q=String(O.seed==null?1:O.seed);for(let i=0;i<q.length;i++)n=(n*31+q.charCodeAt(i))%9973;const h=i=>hash(n*7+i*13+1),C=OUTFIT.colors,c=(v,i)=>/^#[0-9a-f]{6}$/i.test(v)?v:pick(C,v,h(i));
  return{hat:pick(OUTFIT.hats,O.hat,h(1)),neck:pick(OUTFIT.necks,O.neck,h(2)),bag:pick(OUTFIT.bags,O.bag,h(3)),hatColor:c(O.hatColor,4),scarf:c(O.scarf,5),bagColor:c(O.bagColor,6)}}
const kerchief=(D,C,surf,w,c1,c2)=>{const nY=C.neck;D.add('torso',def(gT(1,.1,10,44),v=>{const a=atan2(v.y,v.x),u=(hypot(v.x,v.y)-1)*10,z=v.z*10,y=nY+.012*cos(a)+.006*sin(a*5),p=surf(a,y,.012+u*.02+.003*sin(a*9));v.set(p[0],y+z*.026,p[2])}),c1,M.cloth,[0,0,0],[0,0,0],1,{w,k:{c:60,R:4,s:-.8}});
  const tri=(x,y)=>{const t=(1-y)/2,a=x*.82*(1-t*.98);return surf(a,nY+.012-t*.185,.016+.012*sin(t*PI)+.004*sin(a*16)*t)};
  D.add('torso',sheet(tri,16),c1,M.cloth,[0,0,0],[0,0,0],1,{w,k:{c:30,R:16,s:-.8}});
  for(const[x,y]of[[-.55,.42],[0,.5],[.55,.42],[-.32,-.08],[.34,-.08],[0,-.5]]){const p=tri(x,y);D.add('torso',ball(10,6),c2,M.cloth,[p[0]+.002,p[1],p[2]],[0,-atan2(p[2],p[0]),0],[.004,.0115,.0115],{w})}
  D.add('mid',ball(16,12),c1,M.cloth,C.knot,[0,.4,.2],[.036,.040,.044],{k:{c:12,R:8,s:-.8}})};
const loop=(D,surf,w,yf,r,h,c,m=M.cloth)=>D.add('torso',def(gT(1,.1,8,48),v=>{const a=atan2(v.y,v.x),u=(hypot(v.x,v.y)-1)*10,z=v.z*10,p=surf(a,yf(a)+z*h,r*.5+u*r);v.set(...p)}),c,m,[0,0,0],[0,0,0],1,{w});
const box=(x,y,z,n=.35)=>def(ball(16,12),v=>v.set(Math.sign(v.x)*pow(abs(v.x),n)*x,Math.sign(v.y)*pow(abs(v.y),n)*y,Math.sign(v.z)*pow(abs(v.z),n)*z));
function dress(id,o,lo){const C=SPEC[id],src=C.vis,D=new Def();D.b=src.b;D.ix=src.ix;D.lo=lo?lo[1]:0;const q0=LQ;LQ=lo?lo[0]:FULL;
  const surf=C.surf,w=C.w,j2=C.j[1],dark=o.hatColor==OUTFIT.colors[7]?'#e2705c':'#fff0d8',K={k:{c:16,R:12,s:-.8}};
  // ---- hat, sat between the ears
  if(o.hat!='none'){const r=min(.10,max(.072,abs(C.ears.L.z)*.95));let y=C.top;while(y>C.top-.2&&C.rB(y)<r*.8)y-=.004;
    const at=[.028,y-j2-.004,C.hdz||0],ro=[.10,0,-.14],H=(g,c,m,x=0,yy=0,z=0,oo=K)=>D.add('head',def(g,v=>v.set(v.x*r+x*r,v.y*r+yy*r,v.z*r+z*r)),c,m||M.felt,at,ro,1,oo),L=p=>gL(p.map(a=>new T.Vector2(...a)),26),c=o.hatColor;
    if(o.hat=='bowler'){H(L([[.001,-.05],[1.45,-.02],[1.58,.10],[1.46,.10],[1.02,.06],[1.02,.55],[.88,.86],[.5,1.04],[.001,1.08]]),c);H(def(gT(1,.1,6,26),v=>v.set(v.x*1.03,v.z*1.3+.2,v.y*1.03)),dark)}
    if(o.hat=='beret'){H(def(ball(24,14),v=>v.set(v.x*1.42-.12,v.y*(v.y>0?.42:.26)+.26-.10*v.x,v.z*1.36+.12)),c);H(gC(.05,.07,.26,7),c,0,-.1,.75,.1)}
    if(o.hat=='bobble'){H(def(ball(22,14),v=>v.set(v.x*1.12,max(-.1,v.y)*1.15+.05,v.z*1.12)),c,M.cloth,0,0,0,{k:{c:16,R:9}});H(def(gT(1,.17,8,26),v=>v.set(v.x*1.08,v.z*1.2+.12,v.y*1.08)),dark,M.cloth);H(def(ball(12,9),v=>v.multiplyScalar(.36)),dark,0,0,1.42)}
    if(o.hat=='boater'){H(L([[.001,-.03],[1.72,-.03],[1.74,.05],[1.70,.09],[1.02,.09],[1.0,.66],[.94,.72],[.001,.72]]),'#f2d38b',0,0,0,0,{k:{c:26,R:16,s:-1}});H(def(gT(1,.09,6,26),v=>v.set(v.x*1.02,v.z*1.9+.27,v.y*1.02)),c)}
    if(o.hat=='cap'){H(def(ball(22,12),v=>v.set(v.x*1.18,max(-.08,v.y)*.72+.05,v.z*1.18)),c);H(def(ball(16,8),v=>v.set(v.x*.75+1.0,v.y*.07+.02-(v.x>0?v.x*v.x*.12:0),v.z*.88)),c);H(def(ball(8,6),v=>v.multiplyScalar(.12)),dark,0,0,.76)}
    if(o.hat=='bow'){for(const s of[1,-1])H(def(ball(16,12),v=>v.set(v.x*.24,v.y*lerp(.24,.62,(v.z*s+1)/2)+.38,v.z*.62+s*.66)),c);H(def(ball(12,9),v=>v.multiplyScalar(.27)),dark,0,.06,.38)}}
  // ---- neck
  const nY=C.neck;if(o.neck=='kerchief')kerchief(D,C,surf,w,o.scarf,CREAM);
  if(o.neck=='scarf'){loop(D,surf,w,a=>nY+.018*cos(a)-.004,.030,.044,o.scarf);D.add('mid',ball(14,10),o.scarf,M.cloth,C.knot,[0,.4,.2],[.046,.050,.052],K)}
  if(o.neck=='bowtie'){loop(D,surf,w,()=>nY,.010,.012,o.scarf);const p=surf(0,nY-.012,.040);for(const s of[1,-1])D.add('torso',def(ball(14,10),v=>v.set(v.x*.018,v.y*lerp(.020,.046,(v.z*s+1)/2),v.z*.044+s*.046)),o.scarf,M.cloth,p,[0,0,0],1,{w,...K});D.add('torso',ball(10,8),CREAM,M.cloth,p,[0,0,0],[.022,.020,.018],{w})}
  // ---- bag
  const bc=o.bagColor,al=2*C.arm[1];
  if(o.bag=='satchel'){loop(D,surf,w,a=>nY-.17-.13*sin(a-.35),.007,.016,'#8a5130');const a=1.92,p=surf(a,nY-.31,.045),r=[0,-a,0];D.add('torso',box(.040,.085,.105),bc,M.felt,p,r,1,{w:v=>['torso',1,'mid',0],...K}).add('torso',def(box(.043,.040,.108),v=>{v.x+=.004;v.y+=.050}),'#8a5130',M.felt,p,r).add('torso',def(ball(8,6),v=>v.set(v.x*.012+.048,v.y*.016+.012,v.z*.016)),'#e5b04a',M.brass,p,r)}
  if(o.bag=='camera'){loop(D,surf,w,a=>nY-.075-.085*cos(a),.006,.010,'#3c2430');const p=surf(0,nY-.225,.040);D.add('torso',box(.030,.040,.062),'#3b3550',M.felt,p,[0,0,.1],1,{w}).add('torso',gC(.030,.032,.040,16),bc,M.shine,[p[0]+.038,p[1],p[2]],[0,0,-PI/2+.1],1,{w}).add('torso',ball(12,8),'#9fd8e8',M.eye,[p[0]+.058,p[1]+.004,p[2]],[0,0,0],[.008,.022,.022],{w}).add('torso',box(.014,.014,.018),'#e5b04a',M.brass,[p[0],p[1]+.044,p[2]+.02],[0,0,0],1,{w})}
  if(o.bag=='handbag'){const p=[0,-.128,0];D.add('hang',box(.036,.052,.072,.55),bc,M.felt,p,[0,0,0],1,K).add('hang',def(ring(1,.10,18,PI),v=>v.set(v.z*.05,v.y*.070+.04,v.x*.048)),'#8a5130',M.cloth,p).add('hang',ball(8,6),'#e5b04a',M.brass,[p[0]+.036,p[1]+.030,0],[0,0,0],.013)}
  if(o.bag=='guide'){const p=[.055,-al-.055,.0];D.add('faR',box(.012,.070,.052,.2),bc,M.felt,p,[0,.2,-.1]).add('faR',box(.0135,.058,.046,.2),CREAM,M.felt,[p[0]-.001,p[1],p[2]+.006],[0,.2,-.1]).add('faR',ball(10,7),'#8a5130',M.felt,[p[0]+.013,p[1]+.012,p[2]],[0,.2,-.1],[.003,.020,.020])}
  props(D,0);
  // ---- a big wrapped piece under the arm, only while the state says it is carried
  D.add('giF',box(.024,.125,.155,.2),'#d8b07a',M.cloth,[0,0,0],[0,0,0],1,K).add('giF',box(.027,.128,.007,.3),'#e2705c',M.cloth).add('giF',box(.027,.007,.158,.3),'#e2705c',M.cloth).add('giF',ball(8,6),'#e2705c',M.cloth,[.028,0,0],[0,0,0],[.012,.022,.022]);
  const g=D.build(D.parts,1.7);LQ=q0;return g}
/* far away a visitor is a single small mesh: plain body and clothes in one */
function glue(a,b){const g=new T.BufferGeometry(),n=a.attributes.position.count;for(const k in a.attributes){const p=a.attributes[k].array,q=b.attributes[k].array,r=new p.constructor(p.length+q.length);r.set(p);r.set(q,p.length);g.setAttribute(k,new T.BufferAttribute(r,a.attributes[k].itemSize))}
  const i=a.index.array,j=b.index.array,I=n+b.attributes.position.count>65535?new Uint32Array(i.length+j.length):new Uint16Array(i.length+j.length);I.set(i);for(let k=0;k<j.length;k++)I[i.length+k]=j[k]+n;g.setIndex(new T.BufferAttribute(I,1));g.boundingSphere=b.boundingSphere.clone();return g}
/* clothes and body drawn together as one level (the body last, so its props stay at the end) */
function fuse(clothes,body){const g=glue(clothes,body),n=clothes.index.count,q=body.userData.r[0];g.userData.r=[[0,n+q[1],n+q[2]]];return g}
/* a finer and a coarser level kept side by side */
function stack(a,b){const g=glue(a,b),n=a.index.count;g.userData.r=[...a.userData.r,...b.userData.r.map(q=>[q[0]+n,q[1],q[2]])];return g}
/* two-part elastic leg in root space, knee forward. Cloth legs stretch rather than let a planted foot slide */
const _e=new T.Euler(),_a=new T.Vector3();
function leg2(B,k,hx,hy,hz,tx,ty,tz,fp,fy,la,lb,mx,kneeOut){
  const th=B['th'+k],sh=B['sh'+k],ft=B['ft'+k];let dx=tx-hx,dy=ty-hy,dz=tz-hz,q=hypot(dy,dz),D=hypot(dx,q)||1e-4;
  const st=cl(D/((la+lb)*.995),1,mx),a=la*st,b=lb*st,d=cl(D,.03,(a+b)*.998),t=atan2(dx,dy<0?q:-q),al=Math.acos(cl((a*a+d*d-b*b)/(2*a*d),-1,1)),be=PI-Math.acos(cl((a*a+b*b-d*d)/(2*a*b),-1,1));
  const ph=dy<0?atan2(-dz,-dy):atan2(dz,dy);
  _e.set(ph+(kneeOut||0),0,t+al);th.position.set(hx,hy,hz);th.rotation.copy(_e);th.scale.set(1/sqrt(st),st,1/sqrt(st));
  _a.set(0,-a,0).applyEuler(_e);sh.position.set(hx+_a.x,hy+_a.y,hz+_a.z);
  // aim the shin straight at the ankle, so it always meets the foot
  const ex=tx-sh.position.x,ey=ty-sh.position.y,ez=tz-sh.position.z,q2=hypot(ey,ez),l=hypot(ex,q2)||1e-4;
  sh.rotation.set(ey<0?atan2(-ez,-ey):atan2(ez,ey),0,atan2(ex,ey<0?q2:-q2));sh.scale.set(1/sqrt(st),min(l/lb,mx),1/sqrt(st));
  ft.position.set(tx,ty,tz);ft.rotation.set(0,fy,fp)}
const wing=(b,s,o,f)=>b.rotation.set(-s*(.16+1.45*o+f),s*(.10+.35*o),-.30+.26*o);
const zed=(b,a,t)=>{if(!a){b.scale.setScalar(.0001);return}const q=fr(a*.55);b.scale.setScalar(max(.0001,(.55+.75*q)*win(q,0,.18,.72,1)));b.position.x=b.userData.x+.05*q;b.position.y=b.userData.y+.20*q;b.position.z=b.userData.z+.05*sin(q*7);b.rotation.set(.25*sin(q*6),0,0)};
/* one floppy foot through its cycle: heel, SLAP, roll, kick up behind. t is the toe bend */
const F={x:0,y:0,p:0,t:0};
function flap(ph,duty,tr,lift,toe){
  if(ph<duty){const t=ph/duty;F.x=tr*(.5-t);F.p=(t<.13?lerp(.55,0,t/.13):-ss(.6,1,t)*.85)*toe;F.y=max(0,-F.p)*.085;F.t=F.p<0?-F.p:-F.p*.5}
  else{const s=(ph-duty)/(1-duty),e=s*s*(3-2*s);F.x=tr*(e-.5);F.p=(s<.3?lerp(-.85,-1.15,s/.3):lerp(-1.15,.55,ss(.3,1,s)))*toe;F.y=lift*sin(PI*pow(s,.8))+.07*(1-s)*toe;F.t=(s<.65?-.45:.35)*toe}
  return F}
/* a row of bones that behaves like a floppy ear: springs, pushed by the head's own acceleration */
class Chain{constructor(b,k0,k1,c,g){this.b=b;this.n=b.length;this.k0=k0;this.k1=k1;this.c=c;this.g=g;this.z=b.map(()=>0);this.x=b.map(()=>0);this.vz=b.map(()=>0);this.vx=b.map(()=>0)}
  step(tz,tx,ax,ay,az,dt,stiff=1,snap){const n=this.n,h=max(1,Math.ceil(dt*140)),d=dt/h;
    for(let q=0;q<h;q++){let A=0,X=0;for(let i=0;i<n;i++){const u=n>1?i/(n-1):0,k=lerp(this.k0,this.k1,u)*stiff,c=this.c*sqrt(stiff)*lerp(1.2,.75,u),g=this.g*(.35+.65*u);
        if(snap){this.z[i]=tz[i];this.x[i]=tx[i];continue}
        A+=this.z[i];X+=this.x[i];const cz=cl((ax*cos(A)+ay*sin(A))*g,-90,90),cx=cl((-az*cos(X)+ay*sin(X))*g,-90,90);
        this.vz[i]+=((tz[i]-this.z[i])*k-this.vz[i]*c+cz)*d;this.vx[i]+=((tx[i]-this.x[i])*k-this.vx[i]*c+cx)*d;
        this.z[i]=cl(this.z[i]+this.vz[i]*d,-1.7,1.7);this.x[i]=cl(this.x[i]+this.vx[i]*d,-1.9,1.9)}}
    for(let i=0;i<n;i++)this.b[i].rotation.set(this.x[i],0,this.z[i])}
  kick(z,x){for(let i=0;i<this.n;i++){this.vz[i]+=z*(1-i*.12);this.vx[i]+=x*(1-i*.12)}}}

/* ================= THE CAST ================= */
/* Each entry: proportions, cloth, face, ears (resting curves back = +z, outward = side), motion settings. All heights from the hip. */
const TEAL='#1fb5a9',TEAL2='#0f8f88',CORAL='#ff7a5e',NAVY='#26386e',CREAM='#fff0d8',INK='#1a1730',THREAD='#fff4e2';
/* mv: L stride, duty, bob, lift walk run sneak, roll, pit walk run, yaw, snk drop and pitch, tip toes walk run sneak, wide feet, lean in turns, skid and its pitch skp,
   leap when startled, land dip, lo looseness of springs, look glance pause, range, size */
const SPEC={
 dibs:{name:'Dibs',line:'Calls dibs on everything that is not nailed down.',color:'#33507f',
  hip:.2,la:.085,lb:.085,hz:.1,legR:.05,foot:[.24,.085,.05],footC:CORAL,j:[.18,.40],
  prof:[[.001,-.05],[.13,-.045],[.206,.0],[.240,.09],[.252,.18],[.254,.28],[.228,.375],[.216,.46],[.222,.55],[.206,.66],[.150,.755],[.07,.798],[.001,.802]],belly:[.07,.12,.2],
  c:NAVY,c2:CREAM,k:{c:46,r:.0245,n:10},limb:{c:12,r:.0245,n:6},mitt:CORAL,neck:.385,arm:[.30,.115,.044],
  eyes:{L:[.610,.096,-.086,.030],R:[.628,.070,.084,.024]},muz:[.480,.072,.072,.125,CREAM],cheek:[.478,.7,.055,'#ffc9b0'],
  ears:{L:{z:-.085,x:.02,y:.735,len:.60,w:[.045,.078,.06],th:.026,c:'#2fa7a0',c2:NAVY,k:{c:16,r:.0245,n:4},in:CREAM,rest:[[-.75,-.95,-.75,-.35,-.1],[.35,.12,.05,.05,0]],k0:95,k1:34,g:1.25},
        R:{z:.085,x:-.01,y:.735,len:.52,w:[.042,.066,.044],th:.026,c:CREAM,c2:CORAL,k:{c:16,r:.0245,n:6},in:'#ff9f86',rest:[[.08,-.04,-.03,-.12,-.45],[.10,.0,.02,.25,1.05]],k0:190,k1:60,g:.95}},
  tail:[-.285,.045],sack:.9,tails:['#22bdb0','#149990'],gags:['claim','blow','scratch'],dance:'twist',
  mv:{L:[.50,.21],duty:[.6,.47],bob:.012,lift:[.05,.10,.17],roll:.15,pit:[-.03,.22],yaw:.24,arm:1,sq:.5,stretch:1.9,wide:1.22,snk:[.030,.24],tip:[0,.1,.05],lean:1.1,skid:1,skp:1,spin:.35,leap:.13,land:.045,lo:1,look:[.8,2.0,.8]}},
 pudge:{lidO:.4,name:'Pudge',line:'Came for the art, stayed for the cafe.',color:'#e0a02e',
  hip:.145,la:.055,lb:.055,hz:.12,legR:.045,foot:[.17,.07,.046],footC:'#a8552b',j:[.26,.50],
  prof:[[.001,-.075],[.16,-.065],[.30,.02],[.375,.15],[.392,.28],[.372,.41],[.315,.53],[.245,.62],[.150,.695],[.06,.725],[.001,.728]],belly:[.03,.2,.25],
  c:'#e9a82f',c2:'#d18a1c',k:{c:30,r:.046,n:0},limb:{c:9,r:.036,n:0},mitt:'#e9a82f',neck:.47,arm:[.38,.085,.05],
  eyes:{L:[.575,.036,-.115,.006,'bead'],R:[.575,.036,.115,.006,'bead']},muz:[.525,.05,.045,.075,'#ffdf9a'],cheek:[.535,.68,.05,'#f0784e'],
  ears:{L:{z:-.13,x:.0,y:.645,len:.21,w:[.045,.062,.042],th:.032,c:'#e9a82f',k:{c:9,r:.036},in:'#f7c9a0',rest:[[.1,0,0],[-.45,-.2,-.1]],n:3,k0:260,k1:140,g:.5},
        R:{z:.13,x:.0,y:.645,len:.21,w:[.045,.062,.042],th:.032,c:'#e9a82f',k:{c:9,r:.036},in:'#f7c9a0',rest:[[.1,0,0],[.35,.2,.1]],n:3,k0:260,k1:140,g:.5}},
  tail:[-.40,.07],sack:.9,strap:'#9a6430',gags:['pat','sniff','tip'],dance:'wobble',weeble:[34,3.4,.40],
  mv:{L:[.24,.115],duty:[.58,.52],bob:.003,lift:[.035,.06,.08],roll:.27,pit:[.0,.06],yaw:.26,arm:.8,sq:.6,stretch:2.2,wide:1.1,snk:[-.012,0],tip:[0,0,.75],lean:.6,skid:.5,skp:-.35,spin:.45,leap:.07,land:.03,lo:.85,look:[1.5,3,.5]}},
 noodle:{name:'Noodle',line:'Mostly ears and legs, held together by optimism.',color:'#6fc7a4',
  hip:.50,la:.25,lb:.25,hz:.055,legR:.034,foot:[.25,.055,.036],footC:'#ff9d6b',j:[.2,.44],
  prof:[[.001,-.05],[.08,-.045],[.128,.01],[.138,.10],[.124,.24],[.112,.36],[.108,.43],[.122,.50],[.140,.59],[.138,.68],[.105,.755],[.05,.79],[.001,.795]],belly:[.05,.08,.12],
  c:'#c4f0de',c2:'#7cc9ad',k:{c:26,r:.02,n:-3,s:.0001},limb:{c:9,r:.02,n:-3,s:.0001},mitt:'#ff9d6b',neck:.42,arm:[.34,.19,.028],
  eyes:{L:[.655,.060,-.058,.022],R:[.665,.052,.058,.02]},muz:[.55,.060,.062,.090,'#e4fbef'],cheek:[.560,.86,.032,'#ffb59a'],
  ears:{L:{z:-.05,x:-.02,y:.745,len:.92,w:[.03,.05,.045],th:.018,c:'#c4f0de',c2:'#7cc9ad',k:{c:10,r:.02,n:-3,s:.0001},in:'#ffc4a8',n:7,rest:[[.55,.75,.75,.45,.35,.05,-.1],[.22,.15,.12,-.45,-.05,.12,.1]],k0:120,k1:30,g:1.1},
        R:{z:.05,x:-.02,y:.745,len:.98,w:[.03,.05,.045],th:.018,c:'#c4f0de',c2:'#7cc9ad',k:{c:10,r:.02,n:-3,s:.0001},in:'#ffc4a8',n:7,rest:[[.60,.75,.70,.45,.35,.05,-.1],[-.22,-.15,-.12,.45,.05,-.12,-.1]],k0:120,k1:30,g:1.1}},
  tail:[-.135,.06],sack:.9,tails:'long',strap:'#e2564a',gags:['nod','fold','tangle'],dance:'noodle',
  mv:{L:[.60,.30],duty:[.6,.47],bob:.010,lift:[.13,.26,.34],roll:.09,pit:[.0,.17],yaw:.30,arm:1.5,sq:.4,stretch:1.35,wide:1,knee:.5,sink:[.02,.055],snk:[.150,.36],tip:[.1,.25,.5],lean:1.25,skid:1,skp:-.9,spin:.30,leap:.05,land:.10,lo:.62,look:[1.3,3.2,.55]}},
 patches:{name:'Patches',line:'Falling apart, but in a professional way.',color:'#d9607e',
  hip:.19,la:.08,lb:.08,hz:.1,legR:.046,foot:[.2,.075,.048],footC:'#5f86c9',j:[.2,.40],lean:.13,
  prof:[[.001,-.055],[.15,-.05],[.235,.0],[.268,.10],[.255,.21],[.226,.31],[.213,.39],[.230,.48],[.238,.56],[.215,.65],[.150,.725],[.07,.758],[.001,.762]],belly:[.06,.12,.2],
  c:'#f4d9b8',c2:'#e8b98e',k:{c:10,r:.05,n:0,s:-1},limb:{c:5,r:.03,n:-2,s:-1},limbC:['#e8786a','#fbe3cf'],mitt:'#8a5aa8',neck:.38,arm:[.29,.11,.045],
  eyes:{L:[.585,.082,-.086,.034],R:[.590,.05,.088,.0,'star']},muz:[.478,.062,.062,.11,'#fff1e0'],cheek:[.475,.72,.046,'#ff9d8f'],
  ears:{L:{z:-.10,x:0,y:.695,len:.23,w:[.036,.05,.032],th:.024,c:'#5f86c9',c2:'#fdf0df',k:{c:5,r:.03,n:-1,s:-1},in:'#fdf0df',n:3,rest:[[.0,0,.1],[-.35,-.1,0]],k0:220,k1:120,g:.6},
        R:{z:.085,x:-.01,y:.69,len:.74,w:[.05,.125,.085],th:.032,c:'#e8786a',c2:'#ffe3cf',k:{c:7,r:.045,n:-1,s:-1},in:'#ffd36b',n:5,rest:[[.12,.0,.05,.2,.35],[.30,.16,.18,.30,.35]],k0:130,k1:36,g:.8}},
  tail:[-.285,.05],sack:.82,strap:0,gags:['loose','thread','twitch'],dance:'limp',
  mv:{L:[.46,.20],duty:[.6,.46],limp:1,bob:.010,lift:[.05,.09,.12],roll:.12,pit:[.05,.17],yaw:.2,arm:1,sq:.5,stretch:1.9,wide:1.1,snk:[.030,.26],tip:[0,0,.1],lean:1.2,skid:.9,skp:.5,spin:.25,leap:.11,land:.05,lo:.75,look:[.6,2.6,.75]}},
 crumb:{lidO:.55,name:'Crumb',line:'Freshly baked. Slightly stolen.',color:'#d98f45',
  hip:.12,la:.05,lb:.05,hz:.085,legR:.036,foot:[.13,.05,.034],footC:'#7a3f22',j:[.19,.38],
  prof:[[.001,-.05],[.13,-.04],[.205,.0],[.235,.08],[.228,.17],[.21,.26],[.198,.35],[.21,.43],[.206,.52],[.165,.60],[.08,.65],[.001,.662]],belly:[.05,.1,.2],seg:1,
  c:'#e9a95a',c2:'#c9762e',k:{c:8,r:.03,s:-.7},limb:{c:5,r:.03,s:-.7},limbC:['#f0bd74','#f0bd74'],mitt:'#c9762e',neck:.345,arm:[.265,.085,.036],
  eyes:{L:[.485,.040,-.058,.012,'raisin'],R:[.490,.036,.058,.012,'raisin']},muz:[.415,.05,.045,.07,'#ffe6b8'],cheek:[.418,.66,.036,'#ff9d7a'],
  ears:{L:{z:-.085,x:0,y:.585,len:.34,w:[.022,.075,.07],th:.017,c:'#f2c987',c2:'#c98a45',k:{c:4,r:.042,n:-2,s:-.5},in:'#f7d9a4',wafer:1,n:3,rest:[[.05,-.02,0],[-.30,-.05,-.03]],k0:420,k1:300,g:.45},
        R:{z:.085,x:0,y:.585,len:.31,w:[.022,.075,.07],th:.017,c:'#f2c987',c2:'#c98a45',k:{c:4,r:.042,n:-2,s:-.5},in:'#f7d9a4',wafer:1,n:3,rest:[[.12,-.02,0],[.22,.05,.03]],k0:420,k1:300,g:.45}},
  tail:[-.255,.05],sack:.82,tails:['#e2564a','#b83c36'],gags:['dart','sneeze','nibble'],dance:'shimmy',
  mv:{L:[.20,.095],duty:[.58,.5],bob:.007,lift:[.03,.055,.09],roll:.07,pit:[.12,.10],yaw:.12,arm:.8,sq:.4,stretch:1.9,wide:.8,snk:[-.010,.10],tip:[.35,.3,1],lean:.8,skid:.8,skp:.3,spin:1,leap:.12,land:.02,lo:1.3,look:[.18,.75,1.05],crumbs:1}},
 moth:{name:'Moth',line:'Drawn to anything lit, framed or shiny.',color:'#a58cc4',
  hip:.17,la:.08,lb:.08,hz:.09,legR:.05,foot:[.21,.07,.05],footC:'#6d5590',j:[.19,.40],
  prof:[[.001,-.05],[.17,-.05],[.262,-.01],[.275,.07],[.245,.18],[.21,.29],[.192,.38],[.215,.46],[.240,.55],[.228,.65],[.165,.735],[.08,.775],[.001,.78]],belly:[.04,.1,.2],velvet:1,
  c:'#ab93cf',c2:'#8a70b4',k:{c:10,r:.05,s:-.5},limb:{c:5,r:.05,s:-.5},mitt:'#6d5590',neck:.375,arm:[.29,.115,.042],
  eyes:{L:[.555,.098,-.103,.045,'dark'],R:[.555,.098,.103,.045,'dark']},muz:[.445,.045,.042,.07,'#e6daf4'],cheek:[.44,.62,.036,'#e79ac0'],
  ears:{L:{z:-.095,x:-.02,y:.70,len:.54,w:[.04,.115,.075],th:.013,c:'#d9c6f0',c2:'#b79bdc',k:{c:7,r:.05,n:-1,s:-.6},thin:1,n:5,rest:[[.18,.10,.12,.15,.15],[-.42,-.16,-.16,-.2,-.2]],k0:120,k1:44,g:1},
        R:{z:.095,x:-.02,y:.70,len:.54,w:[.04,.115,.075],th:.013,c:'#d9c6f0',c2:'#b79bdc',k:{c:7,r:.05,n:-1,s:-.6},thin:1,n:5,rest:[[.18,.10,.12,.15,.15],[.42,.16,.16,.2,.2]],k0:120,k1:44,g:1}},
  tail:[-.29,.05],sack:.86,wing:1,strap:'#3d2560',gags:['lamp','preen','puff'],dance:'flutter',
  mv:{L:[.26,.155],duty:[.56,.52],bob:.002,lift:[.035,.05,.10],roll:.035,pit:[.0,.30],yaw:.07,arm:.7,sq:.35,stretch:1.9,wide:.72,snk:[-.022,-.02],tip:[.75,.85,1.1],lean:1.3,skid:.4,skp:.5,spin:0,leap:.09,land:.012,lo:1.15,look:[1.6,2.4,.6],flut:1,earSn:.3}},
 mumbles:{special:true,name:'Mumbles',line:'Has not slept since Tuesday. Stole the bed.',color:'#6a9fa3',box:[.60,.55],lidC:'#b9a3d6',lidO:-1.0,flop:'L',
  hip:.115,la:.05,lb:.05,hz:.13,legR:.046,foot:[.16,.07,.046],footC:'#4c8084',j:[.18,.36],
  prof:[[.001,-.055],[.16,-.052],[.27,-.040],[.305,.02],[.292,.12],[.284,.24],[.276,.36],[.272,.47],[.276,.56],[.262,.605],[.16,.625],[.001,.628]],belly:[.10,.12,.22],
  c:'#74a9ab',c2:'#4f8589',k:{c:26,r:.05,n:-3,s:-.5},limb:{c:7,r:.03,n:-3,s:-.5},mitt:'#4c8084',neck:.33,arm:[.27,.070,.044],
  eyes:{L:[.470,.074,-.098,.034],R:[.462,.066,.092,.030]},muz:[.320,.070,.056,.150,'#86b6b6'],cheek:[.365,1.02,.034,'#c98f9a'],zed:1,
  ears:{L:{z:-.135,x:.0,y:.575,len:.86,w:[.055,.105,.085],th:.030,c:'#eadcc6',c2:'#c27f92',k:{c:5,r:.055,n:-1,s:-.7},in:'#d8b9ae',rest:[[.02,.02,.04,.04,.04],[-.10,-.03,.0,.02,.0]],k0:110,k1:40,g:.8},
        R:{z:.135,x:.0,y:.575,len:.80,w:[.055,.100,.080],th:.030,c:'#dcae42',c2:'#a9771f',k:{c:5,r:.05,n:-2,s:-.7},in:'#f0d596',rest:[[.05,.04,.02,.02,.0],[.14,.04,.02,-.02,-.04]],k0:110,k1:40,g:.8}},
  tail:[-.205,.05],sack:.9,gags:['doze','sigh','doze'],dance:'slump',
  mv:{L:[.26,.12],duty:[.66,.55],bob:.003,lift:[.012,.035,.035],roll:.075,pit:[.07,.16],yaw:.13,arm:.6,sq:.5,stretch:2.1,wide:1.05,snk:[.012,.10],tip:[0,0,0],lean:.5,skid:.7,skp:-.5,spin:.2,leap:.015,land:.035,lo:.9,look:[3,4,.35]}}};
MH.CAST=Object.keys(SPEC).map(id=>({id,name:SPEC[id].name,line:SPEC[id].line,color:SPEC[id].color,...(SPEC[id].special?{special:true}:{})}));

/* ---------- building a bunny from its entry ---------- */
const bagF=o=>v=>{const t=(1-v.y)/2,a=atan2(v.z,v.x),r=hypot(v.x,v.z)*lerp(.62,1.06,ss(0,.6,t)),fold=1+.075*sin(a*9)*pow(1-t,2)*2+.02*sin(a*4+t*6);
  v.set(-.115+cos(a)*(r*.135*fold+o),-t*.31-o*max(0,t-.6),sin(a)*(r*.16*fold+o))};
const onBag=(a,t,o)=>{const y=1-2*t,q=sqrt(1-y*y),v=new T.Vector3(cos(a)*q,y,sin(a)*q);bagF(o)(v);return[v.x,v.y,v.z]};
/* mode: '' the thief, 'vis' a plain visitor without sack, strap and neckerchief, 'lo' the same visitor for far away */
function build(id,mode=''){const C=SPEC[id],key=mode||'def';if(C[key])return C;const q0=LQ,tier=mode=='lo'?LO:mode=='xlo'?XLO:null;LQ=tier?tier[0]:FULL;C.id=id;C.ank=C.foot[2]*.9;
  const crust=v=>pow(abs(cos((v.y-v.x*.35-v.z*.16)*TAU*2.9)),.6);if(C.seg){const a=col('#b5642a'),b=col('#efb465'),c=col('#ffe0a0'),q=new T.Color();C.cf=v=>{const k=crust(v);return q.copy(c).lerp(b,ss(.25,.6,k)).lerp(a,ss(.72,1,k)*(.55+.45*ss(-.1,.25,-v.x+v.y*.3)))}}
  const D=C[key]=new Def(),pts=new T.SplineCurve(C.prof.map(p=>new T.Vector2(...p))).getPoints(C.prof.length*6),top=C.prof[C.prof.length-1][1];C.top=top;D.lo=tier?tier[1]:0;
  const rB=C.rB=y=>{if(y<=pts[0].y)return .02;for(let i=1;i<pts.length;i++)if(y<=pts[i].y){const a=pts[i-1],b=pts[i];return max(.004,lerp(a.x,b.x,(y-a.y)/((b.y-a.y)||1)))}return .004};
  const[bk,by,bw]=C.belly,lean=C.lean||0;
  const bx=C.box,thick=y=>.30+.70*pow(max(0,1-pow(abs((y-.26)/.36),3.2)),.55); // a cushion: full width up to the corners, thin at the seam
  const shape=(x,y,z)=>{const r=hypot(x,z)||1e-6;if(bx){const c=x/r,q=z/r,b=1+bk*max(0,c)*max(0,1-((y-by)/bw)**2);return[Math.sign(c)*pow(abs(c),.92)*r*bx[0]*thick(y)*b,y,Math.sign(q)*pow(abs(q),bx[1])*r]}let k=1+bk*max(0,x/r)*max(0,1-((y-by)/bw)**2);if(C.seg)k*=1+.075*pow(abs(cos((y*1.0-x*.35-z*.16)*TAU*2.9)),.6)-.045;return[x*k,y,z*k+lean*(y-.2)*y]};
  const surf=C.surf=(a,y,o=0)=>{const r=rB(y),p=shape(cos(a)*r,y,sin(a)*r);return[p[0]+cos(a)*o,y,p[2]+sin(a)*o]};
  C.fx=(y,z)=>bx?sqrt(max(0,1-pow(min(1,abs(z)/rB(y)),2/bx[1])))*rB(y)*bx[0]*thick(y):sqrt(max(.0001,rB(y)**2-z*z));C.bk=C.fx(C.neck-.05,0);
  const[j1,j2]=C.j,bw1=v=>{const h=.1;if(v.y<(j1+j2)/2){const f=ss(j1-h,j1+h,v.y);return['torso',1-f,'mid',f]}const f=ss(j2-h,j2+h,v.y);return['mid',1-f,'head',f]};C.w=bw1;
  const cloth=C.velvet?M.velvet:id=='crumb'?M.felt:M.cloth,W={w:bw1},limb=C.limb,LC=C.limbC||[C.c,C.c2];
  const hdz=lean*(top-.2)*top*.7;C.hdz=hdz;
  D.bone('hips',0,0,C.hip,0).bone('torso','hips').bone('mid','torso',0,j1,0).bone('head','mid',0,j2-j1,0);
  const ez=y=>lean*(y-.2)*y;
  for(const k of'LR'){const s=k=='R'?1:-1,E=C.ears[k],n=E.n||5,e=C.eyes[k],x=C.fx(e[0],e[2])-e[3];
    let par='head';E.names=[];E.seg=E.len/n;for(let i=0;i<n;i++){const nm='e'+k+i;i?D.bone(nm,par,0,E.seg,0):D.bone(nm,par,E.x,E.y-j2,E.z+ez(E.y));par=nm;E.names.push(nm)}
    D.bone('eye'+k,'head',x,e[0]-j2,e[2]+ez(e[0])).bone('pup'+k,'eye'+k).bone('lid'+k,'eye'+k);
    const cp=surf(s*C.cheek[1],C.cheek[0],-.02);D.bone('ch'+k,'head',cp[0],cp[1]-j2,cp[2]);
    const ap=surf(s*1.62,C.arm[0],-.012);D.bone('arm'+k,'mid',ap[0],ap[1]-j1,ap[2]).bone('fa'+k,'arm'+k,0,-C.arm[1],0);
    D.bone('th'+k,0,0,C.hip,s*C.hz).bone('sh'+k,0,0,C.hip-C.la,s*C.hz).bone('ft'+k,0,0,C.hip-C.la-C.lb,s*C.hz).bone('toe'+k,'ft'+k,C.foot[0]*.36,0,0)}
  if(C.wing)for(const k of'LR'){const s=k=='R'?1:-1;D.bone('wg'+k,'mid',-C.rB(C.neck-.02)*.80,C.neck-.015-j1,s*.075)}
  if(C.zed)D.bone('zed','head',.10,top-j2+.10,.16);
  D.bone('tong','head',0,C.muz[0]-j2,0).bone('pom','torso',C.tail[0],C.tail[1],0);
  const sx=-C.bk+.035;D.bone('sack','mid',sx,C.neck-.015-j1,.055+ez(C.neck)).bone('peek','sack',-.06,0,0).bone('giF','mid').bone('giV','mid');
  {const al=-C.arm[1]-C.arm[2]*.9,mr=C.arm[2];D.bone('hPh','faR',mr*1.25,al,0).bone('hBu','faR',mr*1.35,al,0).bone('hKn','faR',mr*1.1,al,0).bone('hPd','faL',mr*1.3,al,0).bone('hBg','faL',.0,al-mr,0).bone('hang','faL',.0,al,0);for(let i=0;i<3;i++)D.bone('ro'+i,mode?'mid':'sack',-.115,-.02,0)}
  // ---- body
  D.add('torso',def(C.seg&&!tier?new T.LatheGeometry(pts,50):gL(pts,56),v=>v.set(...shape(v.x,v.y,v.z))),C.c,cloth,[0,0,0],[0,0,0],1,{w:bw1,k:C.k,c2:C.c2,cf:C.cf});
  // ---- limbs
  for(const k of'LR'){const s=k=='R'?1:-1,[aY,aL,aR]=C.arm,LL=C.la+C.lb,lw=v=>{const f=ss(-C.la-.045,-C.la+.045,v.y);return['th'+k,f,'sh'+k,1-f]};
    // the shin bone rests one thigh lower, but weights work in rest space so one tube serves both
    D.add('th'+k,tube(-LL-.012,()=>[C.legR,C.legR],16,20),LC[0],cloth,[0,.01,0],[0,0,0],1,{w:lw,k:limb,c2:LC[1]});
    D.add('arm'+k,tube(-2*aL-.01,t=>[aR*(1.05-.1*t),aR*(1.05-.1*t)],16,20),LC[0],cloth,[0,.02,0],[0,0,0],1,{w:v=>{const f=ss(-aL-.05,-aL+.05,v.y);return['arm'+k,f,'fa'+k,1-f]},k:limb,c2:LC[1]});
    const mr=aR*1.42;D.add('fa'+k,def(ball(20,16),v=>v.set(v.x*mr,-aL-mr*.5+v.y*mr*1.18,v.z*mr*.82)),C.mitt,cloth,[0,0,0],[0,0,0],1,{k:{...limb,n:0}})
     .add('fa'+k,def(ball(12,10),v=>v.set(v.x*mr*.36,v.y*mr*.56,v.z*mr*.36)),C.mitt,cloth,[mr*.78,-aL-mr*.25,0],[0,0,-.75],1,{k:{...limb,n:0}})
     .add('fa'+k,def(gT(1,.2,8,20),v=>v.set(v.x*aR*1.08,-aL+.012+v.z*aR*1.1,v.y*aR*1.08)),C.mitt,cloth);
    const[fl,fw,fh]=C.foot,fg=def(ball(26,18),v=>{const t=(v.x+1)/2,w=lerp(fw*.62,fw,ss(.1,.75,t)),r=sqrt(max(0,1-v.x*v.x)),q=min(1,r*1.45)/(r||1);v.set(lerp(-fl*.3,fl,t),-C.ank+fh*.42+(v.y>0?v.y*q*fh*(1.05-.25*t+.2*t*t):v.y*q*fh*.42),v.z*q*w)});
    D.add('ft'+k,fg,C.footC,cloth,[0,0,0],[0,0,0],1,{k:{c:14,r:.0245,a:'x',s:limb.s==null||limb.s>.5?1:-.8},w:v=>{const f=ss(fl*.18,fl*.55,v.x);return['ft'+k,1-f,'toe'+k,f]}});
    for(const q of[-.34,.34])D.sew('toe'+k,[fl*.40,-C.ank+fh*1.28,q*fw],[fl*.61,-C.ank+fh*.55,q*fw*1.08],.0055,THREAD)}
  // ---- ears
  for(const k of'LR'){const E=C.ears[k],w=along(E.names,E.seg),[w0,w1,w2]=E.w,wd=t=>t<.5?lerp(w0,w1,ss(0,.5,t)):lerp(w1,w2,ss(.5,1,t)),b=E.names[0],mt=E.thin?M.thin:cloth;
    D.add(b,tube(E.len,t=>[E.th*(1-.25*t),wd(t)],20,30),E.c,mt,[0,-.012,0],[0,0,0],1,{w,k:E.k,c2:E.c2,thin:E.thin});
    if(E.in)D.add(b,tube(E.len*.84,t=>[E.th*.5,wd(t)*.62],14,22),E.in,cloth,[E.th*.62,E.len*.07,0],[0,0,0],1,{w,k:E.k&&E.k.n!=-3?{...E.k,n:0}:{c:8,r:.03,s:-.6}});E.wd=wd;E.wf=w}
  // ---- face: muzzle, X nose, crooked zigzag smile, tongue, cheeks
  const[my,mx,mh,mw,mc]=C.muz,mX=C.fx(my,0)-mx*.38,mz=ez(my),onM=(az,el,o=0)=>[mX+cos(el)*cos(az)*(mx+o),my-j2+sin(el)*(mh+o),mz+cos(el)*sin(az)*(mw+o)];
  D.add('head',ball(30,22),mc,cloth,[mX,my-j2,mz],[0,0,0],[mx,mh,mw],{k:{c:18,R:12,s:limb.n==-3?-.6:C.k.s<0?C.k.s:1}});
  const lo=D.lo;if(mode!='xlo')D.lo=0;const nz=mh*.24,np=id=='mumbles'?[C.fx(my+.074,0)+.004,my+.078-j2,mz]:onM(0,.62,.004),nc=id=='crumb'?'#8a3d2a':id=='mumbles'?'#e0a83f':CORAL;D.sew('head',[np[0]-.006,np[1]+nz,mz-nz],[np[0]+.012,np[1]-nz,mz+nz],.0085,nc).sew('head',[np[0]-.006,np[1]+nz,mz+nz],[np[0]+.012,np[1]-nz,mz-nz],.0085,nc);
  // every mouth is its own: line, teeth, lips
  {const IV=[.22,0,.10,0],MO={dibs:[-.95,.95,u=>-.50+.34*u+.26*u*u],pudge:[-.62,.62,u=>-.18-.30*abs(cos(u*4.2))],noodle:[-.98,.98,u=>-.22+.16*u*u+.05*sin(u*9)],patches:[-.95,.95,u=>-.46+.09*sin(u*5.5)-.10*u],crumb:[-.62,.62,u=>-.52+.10*cos(u*13)],moth:[-.75,.75,u=>-.50+.34*u*u],mumbles:[-1.15,1.15,u=>.44-.16*u*u+.11*sin(u*6+.6)]}[id];
   const tooth=(u,w,h,c,up=0,tilt=0,sharp=0)=>{const e=MO[2](u),q=onM(u,e+(up?.5:-.5)*h/mh*.8,.006);D.add('head',def(ball(12,10),v=>{const t=(1-v.y)/2,k=sharp?1-.8*t:1-.12*t;v.set(Math.sign(v.x)*pow(abs(v.x),.6)*.009*k,Math.sign(v.y)*pow(abs(v.y),sharp?1:.55)*h/2,Math.sign(v.z)*pow(abs(v.z),.55)*w/2*k)}),c||'#fff8e8',IV,q,[up?PI+tilt:tilt,-u*.8,0])};
   if(id=='noodle'){D.add('head',sheet((x,y)=>{const u=x*.92,e0=MO[2](u);return onM(u,lerp(e0,e0-.62*sqrt(max(0,1-x*x)),(1-y)/2),.0035)},12),'#5a1f33',M.cloth);[-.62,-.26,.12,.52].forEach((u,i)=>tooth(u,[.017,.021,.018,.015][i],[.020,.026,.018,.024][i],0,0,[-.1,.06,-.05,.14][i]))}
   const n=11;let pr=null;for(let i=0;i<=n;i++){const u=lerp(MO[0],MO[1],i/n),q=onM(u,MO[2](u),.003);if(pr)D.sew('head',pr,q,.0056,INK);pr=q}
   if(id=='dibs'){tooth(-.16,.036,.044,0,0,.05);tooth(.26,.022,.026,'#f0b840',0,-.08)}
   if(id=='pudge'){tooth(-.17,.015,.016);tooth(.17,.015,.016)}
   if(id=='patches'){for(let i=0;i<6;i++){const u=-.80+i*.32,e=MO[2](u);D.sew('head',onM(u,e+.20,.004),onM(u+.05,e-.20,.004),.0042,INK)}tooth(.47,.024,.032,'#f0b840',0,.24)}
   if(id=='crumb'){tooth(-.11,.012,.017);tooth(.10,.012,.017)}
   if(id=='moth'){tooth(-.42,.013,.026,0,0,.06,1);tooth(.42,.013,.026,0,0,-.06,1)}
   if(id=='mumbles'){tooth(.50,.030,.050,'#fff3d0',1,-.14)}}
  D.lo=lo;const tp=onM(id=='noodle'?.05:.30,id=='mumbles'?.1:id=='noodle'?-.72:-.55,-.014);D.b[D.ix.tong].p=[tp[0],tp[1],tp[2]];{const h=D.b[D.ix.head].o;D.b[D.ix.tong].o=[h[0]+tp[0],h[1]+tp[1],h[2]+tp[2]]}
  D.add('tong',def(ball(14,10),v=>{const t=(v.x+1)/2;v.set(t*.055,v.y*.009-t*t*.022,v.z*.021*(.8+.3*t))}),'#ff6f86',M.eye);
  for(const k of'LR')D.add('ch'+k,ball(16,12),C.cheek[3],cloth,[0,0,0],[0,0,0],[C.cheek[2]*.8,C.cheek[2]*.85,C.cheek[2]],{k:{c:10,R:7,s:limb.n==-3?-.6:C.k.s<0?C.k.s:1}});
  // ---- eyes
  for(const k of'LR'){const s=k=='R'?1:-1,[,r,,,kind]=C.eyes[k],e='eye'+k,p='pup'+k,ya=s*-.12,cap=(q,a)=>gS(q,22,8,0,TAU,0,a),AX=[0,ya,-PI/2],lp=(ang,el,q)=>[cos(el)*cos(ang)*q,sin(el)*q,-sin(ang)*cos(el)*q];
    if(kind=='star'){for(let i=0;i<4;i++){const a=i*PI/4,q=r*(i%2?.72:1);D.sew(e,[.012,cos(a)*q,sin(a)*q],[.012,-cos(a)*q,-sin(a)*q],.0085,INK)}
      D.add(p,cap(.001,.1),INK,M.live)}
    else if(kind=='bead'||kind=='raisin'){D.add(e,kind=='raisin'?def(ball(20,14),v=>{const w=1+.07*sin(v.y*11+v.z*7)+.05*sin(v.z*17);v.multiplyScalar(r*w)}):ball(18,14),kind=='raisin'?'#2f1420':'#17121c',M.shine,[0,0,0],[0,0,0],kind=='raisin'?1:r);
      D.add(p,ball(8,6),'#ffffff',M.spark,lp(ya+.35,.5,r*.96),[0,0,0],r*.26).add(p,ball(6,5),'#ffffff',M.spark,lp(ya-.45,-.35,r*.98),[0,0,0],r*.12)}
    else if(kind=='dark'){D.add(e,ball(30,22),'#150d22',M.eye,[0,0,0],[0,0,0],r).add(e,cap(r*1.004,.86),'#4b2a78',M.eye,[0,0,0],AX).add(e,cap(r*1.012,.62),'#120a1e',M.eye,[0,0,0],AX);
      D.add(p,ball(12,9),'#ffffff',M.spark,lp(ya+.42,.48,r*.985),[0,0,0],[r*.2,r*.25,r*.23]).add(p,ball(8,6),'#ffffff',M.spark,lp(ya-.35,-.32,r),[0,0,0],r*.11).add(p,ball(8,6),'#c9a6ff',M.spark,lp(ya-.1,-.55,r),[0,0,0],r*.09)}
    else{D.add(e,ball(30,22),'#ffffff',M.eye,[0,0,0],[0,0,0],r).add(p,cap(r*1.018,.46),'#120f1c',M.live,[0,0,0],AX);
      D.add(e,ball(10,8),'#ffffff',M.glow,lp(ya+.5,.62,r*.99),[0,0,0],r*.15)}
    if(kind!='star')D.add('lid'+k,dome(24),C.lidC||C.c,cloth,[0,0,0],[0,ya,0],r*1.075,{k:{c:14,R:12,s:limb.n==-3?-.6:C.k.s<0?C.k.s:1}})}
  // ---- neckerchief: rolled band, knot behind, point in front with cream dots
  const nY=C.neck,kp=surf(PI,nY+.002,.022);C.knot=[kp[0],kp[1]-j1,kp[2]-.035];
  if(!mode){KIT[id](D,C,surf,bw1,cloth,ez);
  if(C.strap!==0)D.add('torso',def(gT(1,.1,8,56),v=>{const a=atan2(v.y,v.x),u=(hypot(v.x,v.y)-1)*10,w=v.z*10,y=nY-.155+.115*sin(a),p=surf(a,y+w*.017,.006+u*.006);v.set(...p)}),C.strap||'#8a5130',M.cloth,[0,0,0],[0,0,0],1,W);
  props(D,1);
  D.add('peek',new T.BoxGeometry(.018,.13,.1),'#d9a441',M.brass,[-.045,.06,.035],[.35,.2,.1]).add('peek',new T.BoxGeometry(.021,.095,.066),'#e2705c',M.cloth,[-.045,.06,.035],[.35,.2,.1]).add('peek',cyl(.018,.018,.15,10),'#fbeee3',M.cloth,[-.07,.065,-.025],[-.35,0,.2]);
  D.add('giF',new T.BoxGeometry(.03,.2,.25),'#d9a441',M.brass).add('giF',new T.BoxGeometry(.034,.145,.195),'#e2705c',M.cloth).add('giF',new T.BoxGeometry(.037,.05,.195),TEAL2,M.cloth,[0,-.047,0]).add('giF',ball(10,8),'#ffe9a8',M.cloth,[.012,.03,.04],[0,0,0],[.009,.026,.026]);
  D.add('giV',lathe([[.001,-.10],[.045,-.10],[.05,-.085],[.09,.0],[.07,.06],[.035,.085],[.052,.11],[.03,.105],[.001,.02]],20),'#2fa7a0',M.shine).add('giV',def(ring(1,.09,22),v=>v.set(v.x*.088,v.z*.2-.005,v.y*.088)),'#fff0d8',M.shine);
  }
  DECO[id](D,C,surf,bw1,cloth,ez);
  D.bake(1.7);LQ=q0;if(!tier){build(id,'xlo');D.geo=stack(D.geo,C.xlo.geo)}return C}
/* ---------- idle gags and win dances: each sets channels in X for this frame ---------- */
/* X: y hop, pz pitch back(+) / forward(-), rx lean, ry turn, hy/hp/hr head, fR/fL foot target with weight fw, AR/AL arm curve with weight aw, lid, tongue, cheek, look, eye size, earL/earR kicks, bend extra ear curve, fall 0..1 flat on the back, wet tears */
const X={};const clearX=()=>{X.y=X.pz=X.rx=X.ry=X.hy=X.hp=X.hr=X.fwR=X.fwL=X.awL=X.awR=X.tongue=X.cheek=X.sq=X.bendL=X.bendR=X.kL=X.kR=X.mute=X.mb=0;X.lid=null;X.look=null;X.eye=1;X.fR=X.fL=X.AR=X.AL=null;X.puff=null;X.wo=X.zz=X.ear=X.earX=X.fr=X.flut=X.flap=X.fall=X.wet=0};
const win=(t,a,b,c,d)=>ss(a,b,t)*(1-ss(c,d,t));
const GAG={
 blow:{d:2.3,f(t,C,k){const i=win(t,.1,.5,.55,.68),o=win(t,.62,.68,.95,1.1)+win(t,1.5,1.56,1.75,1.9);X.cheek=i*.7+win(t,1.2,1.45,1.48,1.55)*.7-o*.25;X.hp=i*.22-o*.05;X.hr=-.12*win(t,0,.3,1.9,2.2);X.look=[-.25,.35];X.sq=i*.06-o*.05;if(k(.64)||k(1.52))X.kL=17;X.mute=1}},
 scratch:{d:2.1,f(t,C){const w=win(t,0,.28,1.75,2.1),h=sin(t*52);X.fwR=w;X.fR=[.05+.035*h,C.hip+C.arm[0]+.16+.035*sin(t*52+1),C.rB(C.arm[0]+.1)+.06,1.35+.3*h];X.rx=-.20*w;X.hr=.42*w+.03*h*w;X.hp=.10*w;X.lid=lerp(.8,-.1,w);X.awL=w*.8;X.AL=[.1,1.25,0,.1,0];X.sq=.012*h*w;X.bendR=.25*w+.12*h*w;X.tongue=w;X.mute=1}},
 claim:{d:3.2,f(t){const a=win(t,.1,.45,1.25,1.5),b=win(t,1.45,1.7,2.6,3.1);X.awR=max(a,b);X.AR=a>b?[1.55,.05,0,.05,.05]:[.85,.10,0,1.75,.95];X.hy=.30*a;X.ry=-.22*a;X.pz=.12*b;X.hp=.16*b;X.hr=-.10*a+.16*b*sin(t*7);X.look=[.2*a,.1];X.lid=lerp(.8,.25,b);X.mute=1}},
 pat:{d:3.4,f(t){const w=win(t,0,.4,2.6,3.2),h=sin(t*11);X.awL=X.awR=w;X.AR=[.95,.25+.12*max(0,h),0,.55,.75];X.AL=[.95,.25+.12*max(0,-h),0,.55,.75];X.pz=.10*w;X.hp=-.14*w;X.sq=.012*h*w;X.lid=lerp(.8,.2,w);X.cheek=.15*w;X.mute=1}},
 tangle:{d:3.8,f(t,C,k){const w=win(t,.1,.7,2.6,2.8),u=win(t,2.7,2.85,3.2,3.7);X.awL=X.awR=max(w,u);X.AR=u>w?[.3,1.7,0,0,0]:[1.2+.1*sin(t*9),-.12,0,1.3,1.35];X.AL=u>w?[.3,1.7,0,0,0]:[1.05-.1*sin(t*9),-.12,0,1.55,1.35];X.ry=.10*sin(t*13)*w;X.hp=-.30*w+.1*u;X.hr=.2*sin(t*4)*w;X.eye=1+.2*u;X.tongue=w;if(k(2.75)){X.kL=9;X.kR=9}X.mute=1}},
 loose:{d:4,f(t){const f=ss(.3,1.3,t)*(1-ss(2.3,2.55,t)),h=win(t,1.6,2.1,2.7,3.1);X.hr=.80*f-.10*win(t,2.5,2.6,2.7,3);X.hp=-.12*f;X.awL=h;X.AL=[2.5,.35,0,.85,.55];X.rx=-.08*f;X.look=[.3*f,.2];X.eye=1+.12*win(t,2.5,2.6,3,3.6);X.mute=1}},
 twitch:{d:2.4,f(t,C,k){const a=win(t,.5,.55,.62,.8),b=win(t,1.2,1.25,1.3,1.5);X.awR=max(a,b);X.AR=[1.1*a+.2,.9*b+.2,0,.6,0];X.hr=-.25*a+.2*b;X.rx=.06*(a-b);if(k(.52))X.kR=11;if(k(1.22))X.kL=9;X.lid=lerp(.8,1.2,max(a,b));X.mute=1}},
 dart:{d:3.2,f(t){const q=floor(t*2.6),d=[-1,1,.3,-.7,1,-1,0,.6,0][q]||0,w=win(t,0,.15,2.8,3.1);X.hy=.95*d*w;X.eye=1.12;X.look=[.4*d*w,.1];X.sq=-.05*w;X.rx=.012*sin(t*37)*w;X.awL=X.awR=w;X.AL=X.AR=[1.42,.10,0,1.65,.80];X.lid=1.1;X.mute=1}},
 preen:{d:3.4,f(t){const w=win(t,0,.5,2.8,3.3);X.wo=.75*w;X.hy=.95*w;X.hr=.16*w;X.awR=w;X.AR=[-.35,1.05+.12*sin(t*9),0,.2,-.2];X.ry=.14*w;X.look=[.4,-.1];X.lid=lerp(.8,.4,w);X.mute=1}},
 doze:{d:7.4,f(t,C,k){const n=ss(0,2.6,t)*(1-ss(5.2,5.26,t)),j=t>5.2?t-5.2:-1;X.hp=-.42*n-.04*sin(t*1.9)*n;X.pz=-.13*n;X.hr=.20*n;X.lid=t<5.2?lerp(1.0,-.45,ss(.2,2.2,t)):1.75-.9*ss(.9,2,j);X.sq=(-.05+.022*sin(t*1.9))*n;X.zz=n>.9?t:0;X.ear=.6*n;if(j>=0){X.eye=1+.18*(1-ss(.4,1.1,j));X.hp=.10*win(j,0,.05,.3,.6);X.hy=.45*win(j,.3,.45,1.0,1.3)-.45*win(j,1.0,1.25,1.7,2.1)}if(k(5.21)){X.kL=8;X.kR=8}X.mute=1}},
 sigh:{d:3.4,f(t){const i=win(t,.2,1,1.2,1.5),o=win(t,1.3,1.7,2.3,3.1);X.sq=.06*i-.09*o;X.hp=.12*i-.20*o;X.cheek=.35*i;X.lid=lerp(1.0,.55,max(i,o));X.pz=.05*i-.08*o;X.look=[0,.3];X.ear=.4*o;X.mute=1}},
 nod:{d:5.2,f(t,C,k){const n=ss(0,2.6,t)*(1-ss(2.9,2.95,t)),st=floor(t*2.2)/2.2,j=t>2.92?t-2.92:-1;X.hp=-.62*ss(.3,2.7,lerp(st,t,.4))*(t<2.92);X.pz=-.16*n;X.hr=.24*n;X.lid=t<2.92?lerp(.8,-1.35,ss(.2,1.8,t)):1.2;X.sq=-.07*n+.02*sin(t*2.4)*n;X.look=[0,-.3];if(j>=0&&j<.4)X.y=.045*sin(j/.4*PI);if(j>=0){X.eye=1+.35*(1-ss(.5,1.2,j));X.hy=sin(j*9)*.7*win(j,.25,.4,1.3,1.6)}if(k(2.94)){X.kL=16;X.kR=14}X.mute=1}},
 tip:{d:3.2,f(t){const a=ss(.2,1.7,t)*(1-ss(1.72,1.86,t));X.rx=.62*a;X.hr=-.35*a;X.eye=1+.3*win(t,1.1,1.5,2,2.4);X.awL=win(t,.8,1.2,2.4,2.8);X.AL=[0,1.9+sin(t*26)*.4,0,0,0];X.awR=X.awL;X.AR=[0,1.5+cos(t*26)*.4,0,0,0];X.fwL=a;X.fL=[.03,.12+.05*sin(t*20),-.2,.3];X.mute=1}},
 sniff:{d:2.6,f(t){const w=win(t,0,.4,2,2.5);X.hr=.34*w;X.hy=.5*w;X.hp=.12*w;X.cheek=.18*max(0,sin(t*11))*w;X.lid=lerp(.8,.05,w);X.awR=w;X.AR=[1.9,.5,0,.9,.4];X.sq=.02*sin(t*11)*w;X.mute=1}},
 fold:{d:3.4,f(t,C){const a=win(t,.1,.9,1.3,1.5),b=win(t,1.45,1.6,2.3,2.7);X.y=-C.hip*.62*a+.10*b;X.pz=-.18*a+.22*b;X.hp=.12*a+.25*b;X.awL=max(a,b);X.awR=X.awL;X.AL=b>a?[2.7,.4,0,.1,-.2]:[.9,.3,0,1.2,.2];X.AR=X.AL;X.lid=lerp(.8,-.6,b);X.tongue=a;X.sq=.08*b;X.mb=b>.5?sin(t*30)*.02:0}},
 thread:{d:3.6,f(t,C,k){const w=win(t,0,.4,3.0,3.5),tug=win(t,1.2,1.3,1.35,1.6)+win(t,2,2.1,2.15,2.5);X.ry=sin(t*1.7)*.22*w;X.hy=-.95*w;X.hp=-.15*w;X.awL=w;X.AL=[-.75-.35*tug,.7,0,.2,.2];X.rx=-.14*w-.16*tug;X.look=[-.4,-.3];X.eye=1+.12*tug;X.tongue=w;if(k(1.25)||k(2.05))X.kR=9;X.mute=1}},
 sneeze:{d:2.4,f(t,C,k){const a=win(t,.1,1.0,1.05,1.15),b=win(t,1.08,1.14,1.3,1.6);X.hp=.42*a-.6*b;X.pz=.2*a-.32*b;X.lid=lerp(.8,-1.3,max(a*.9,b));X.y=.05*b;X.sq=.10*a-.12*b;X.cheek=a*.5;if(k(1.12)){X.puff='crumbs';X.kL=X.kR=-10}X.awL=X.awR=b;X.AL=X.AR=[-.6,.9,0,0,0];X.mute=1}},
 nibble:{d:3,f(t,C){const w=win(t,0,.35,1.7,1.9),g=win(t,1.9,2,2.6,2.9);X.bendR=-1.0*w;X.hr=.32*w;X.hp=.1*w+.02*sin(t*30)*w;X.awR=w;X.AR=[2.1,.35,0,.8,.4];X.cheek=.3*max(0,sin(t*17))*w;X.look=g>.1?[sin(t*7)>0?.5:-.5,.1]:[.4,.4];X.hy=(sin(t*7)>0?.55:-.55)*g;X.lid=lerp(.8,1.15,g);X.mute=1}},
 lamp:{d:4,f(t){const w=win(t,.1,.8,3,3.7);X.y=.035*w*(1+sin(t*2.6))+.02*w;X.hp=.46*w;X.eye=1+.1*w;X.ry=sin(t*1.3)*.16*w;X.awL=X.awR=w;X.AL=[1.0+.12*sin(t*2),.5,0,.35,0];X.AR=[1.15+.12*sin(t*2+1),.45,0,.35,0];X.rx=sin(t*1.7)*.07*w;X.mute=1}},
 puff:{d:2.2,f(t,C,k){const i=win(t,.1,.5,.55,.68),o=win(t,.62,.68,1.1,1.3);X.cheek=i*.8-o*.2;X.hp=i*.15+o*.05;X.fr=o;X.sq=i*.05-o*.04;X.look=[0,.35];if(k(.64))X.kL=X.kR=5;X.mute=1}}};
const pump=(b,o)=>{const u=abs(sin((b+o)*PI/2));return[2.2*u+.3,.55,0,.9-.6*u,.1]};
const DANCE={
 twist(b,C){const s=sin(b*PI);X.rx=.20*s;X.hr=-.34*s;X.y=.05*abs(sin(b*PI));X.ry=b%8>6?ss(6,7.4,b%8)*TAU:.35*s;X.awL=X.awR=1;X.AL=pump(b,0);X.AR=pump(b,1);X.tongue=1;X.sq=-.06*cos(b*TAU);X.fwL=s>0?s:0;X.fwR=s<0?-s:0;X.fL=[.09,.13,-.17,.7];X.fR=[.09,.13,.17,.7]},
 wobble(b,C){const a=b*PI*.5;X.rx=.42*sin(a);X.pz=.30*cos(a);X.ry=-b*.35;X.hr=-.3*sin(a);X.awL=X.awR=1;X.AL=[.2,1.7+.5*sin(b*TAU),0,0,0];X.AR=[.2,1.7-.5*sin(b*TAU),0,0,0];X.sq=.05*sin(b*TAU);X.y=.02},
 noodle(b,C){const s=sin(b*PI),q=abs(sin(b*PI/2));X.y=-C.hip*.42*(1-q);X.rx=.16*s;X.pz=.12*cos(b*PI);X.hr=-.35*s;X.awL=X.awR=1;X.AL=[1.4+1.2*s,.9,0,.9*(1-s),0];X.AR=[1.4-1.2*s,.9,0,.9*(1+s),0];X.ry=.3*s;X.fwL=b%2<1?1:0;X.fwR=1-X.fwL;const w=abs(s);X.fwL*=w;X.fwR*=w;X.fL=[.22,.30*w+.03,-.2,.5];X.fR=[.22,.30*w+.03,.2,.5]},
 limp(b,C){const s=sin(b*PI),h=b%4;X.rx=-.24*s;X.bendR=.2*cos(b*PI);X.kR=0;X.earX=.7*s;X.y=.07*abs(s);X.awR=1;X.AR=[2.5+.3*sin(b*TAU),.5,0,.2,-.2];X.awL=1;X.AL=[.12,.95,0,-.1,1.25];X.hr=.3*s;X.ry=h>3?(h-3)*TAU:0;X.tongue=1;X.fwL=s>0?s:0;X.fL=[.16,.11,-.13,.6]},
 shimmy(b,C){const q=sin(b*TAU*2);X.ry=.28*q+(b%8>7?(b%8-7)*TAU:0);X.pz=.10*sin(b*PI);X.sq=.05*sin(b*TAU*2);X.y=.02+.02*abs(q);X.awL=X.awR=1;X.AL=[.4,1.7+.5*q,0,0,-.3];X.AR=[.4,1.7-.5*q,0,0,-.3];X.hy=-.25*q;X.lid=.2;if(b%2<.05)X.puff='crumbs'},
 slump(b,C){const q=b%12,z=win(q,7,8,10.6,11);X.rx=.10*sin(b*PI*.5)*(1-z);X.hr=-.16*sin(b*PI*.5)*(1-z)+.2*z;X.awR=1-z;X.awL=0;X.AR=[1.1,.9+.25*sin(b*PI),0,.3,0];X.hp=-.4*z;X.pz=-.14*z;X.lid=lerp(1.1,-.45,z);X.sq=.02*sin(b*PI)*(1-z)-.05*z;X.zz=z>.9?b*.4:0},
 flutter(b,C){const s=sin(b*PI*.5);X.y=.10+.07*sin(b*PI);X.ry=b*.8;X.rx=.18*s;X.pz=.1;X.hp=.28;X.awL=X.awR=1;X.AL=[.2,1.5+.35*sin(b*TAU),0,0,-.2];X.AR=X.AL;X.fwL=X.fwR=.8;X.fL=[-.10,.07,-.07,-.9];X.fR=[-.13,.05,.07,-.9];X.flut=1}};

/* things visitors do, and a Sergeant's tricks for whoever needs them. Arms and feet as in the gags */
const li=(a,b,k)=>a.map((x,i)=>lerp(x,b[i],k));
const ACT={
 /* over a guard's shoulder, belly down: arms and ears dangle, now and then a fit of kicking. LIFT below puts the whole figure up there.
    g: how much the player wriggles, 0 to 1, already smoothed; everything it does grows from nothing, so the pose never jumps */
 carried(t,C,_,g=0){const c=t%4.6,k=win(c,.2,.5,1.5,1.9)*(1-g)+.25+1.05*g,a=lerp(sin(t*15),sin(t*23),g),b=lerp(sin(t*15+2.2),sin(t*23+2.6),g),x=.05+C.la*.25;X.fwL=X.fwR=1;X.fL=[x+.10*a*k,C.ank+.03+.07*max(0,b)*k,-C.hz,-.75];X.fR=[x+.10*b*k,C.ank+.03+.07*max(0,a)*k,C.hz,-.75];X.awL=X.awR=1;X.AL=[1.55+.35*a*k,.18,0,.25,0];X.AR=[1.55+.35*b*k,.18,0,.25,0];X.hp=.30+.22*sin(t*.9);X.hy=.30*sin(t*1.3);X.hr=.10*a*k;X.rx=.07*sin(t*7)*k;X.lid=lerp(.45,1.1,min(1,k));X.look=[.3*sin(t*2.1),.2];X.mute=1;
  if(g){X.hy+=.55*g*sin(t*11.5);X.hr+=.30*g*sin(t*17);X.hp+=.16*g*sin(t*14+1);X.rx+=.13*g*sin(t*20);X.flap=g*(.35+.55*sin(t*21));X.sq=.05*g*sin(t*23);X.eye=1+.22*g;X.tongue=g;X.cheek=.12*g}},
 thrown(t,C){const a=sin(t*24),b=sin(t*24+1.7);X.awL=X.awR=1;X.AL=[2.2+.5*a,.9,0,.2,0];X.AR=[2.2+.5*b,.9,0,.2,0];X.fwL=X.fwR=1;X.fL=[.12+.10*b,C.ank+.10,-C.hz*1.3,.3];X.fR=[.12+.10*a,C.ank+.10,C.hz*1.3,.3];X.hp=.2;X.lid=1.3;X.eye=1.25;X.tongue=1;X.mute=1},
 /* behind bars: on the floor, chin down, a long sigh, a hopeful look at the door */
 jailed(t,C){ACT.sit(t*.25,C);const c=t%11,g=win(c,1,2.2,2.6,3.4),u=win(c,5.5,6,8,8.6);X.hp=-.30+.10*g-.12*win(c,2.6,3.2,4.2,5)+.36*u;X.hy=.12*sin(t*.35)*(1-u);X.hr=.16*(1-u);X.sq=.05*g-.05*win(c,2.6,3,4,5);X.pz=-.06+.04*u;X.lid=lerp(.35,.95,u);X.look=[0,lerp(-.3,.2,u)];X.ear=-1.6*(1-.7*u);X.awL=X.awR=1;X.AL=X.AR=[.85,.06,0,.62,.62];X.cheek=.25*g;X.mute=1},
 gaze(t,C){const c=t%9,w=win(c,1,1.6,6,6.8),n=win(c,6.8,7,7.1,7.5);X.hp=.24+.04*sin(t*.7)-.24*n;X.hr=.20*sin(t*.45);X.hy=.14*sin(t*.31);X.awR=w;X.AR=[1.85,.42,0,.95,.5];X.look=[.2*sin(t*.9),.25];X.pz=.05+.04*sin(t*.4)},
 chat(t,C){const w=ss(-.25,.3,sin(t*.8));X.hp=.05+.07*sin(t*8)*w-.05*sin(t*3)*(1-w);X.hy=.16*sin(t*1.3);X.hr=.12*sin(t*2.1);X.awR=w;X.AR=[1.25+.3*sin(t*6),.6,0,.9+.35*sin(t*6+1),-.1];X.awL=w*.6;X.AL=[1.1-.3*sin(t*5),.55,0,.8,-.1];X.sq=.018*sin(t*8)*w;X.cheek=.08*max(0,sin(t*16))*w},
 sit(t,C){const l=(C.la+C.lb)*1.02,x=max(l,C.rB(.04)+.05);X.y=-C.hip-C.prof[0][1]+.004;X.pz=.06;X.fwL=X.fwR=1;X.fL=[x,C.ank+.02,-C.hz*1.25,.95+.14*sin(t*3)];X.fR=[x,C.ank+.02,C.hz*1.25,.95+.14*sin(t*3+1.3)];X.awL=X.awR=.8;X.AL=X.AR=[.55,.18,0,.45,.45];X.hy=.35*sin(t*.4);X.hp=.05},
 inspect(t,C){X.pz=-.26;X.hp=.12;X.hy=.28*sin(t*1.7);X.awR=1;X.AR=[2.0,.32,0,.95,.45];X.lid=.35;X.look=[.2*sin(t*2.4),0];X.rx=.05*sin(t*1.7)},
 whistle(t,C){X.pz=.16;X.hp=.2;X.awR=1;X.AR=[1.75,.12,0,1.2,.62];X.awL=.7;X.AL=[.2,1.3,0,.2,0];X.cheek=.4;X.sq=.04+.02*sin(t*40);X.y=.03*abs(sin(t*9));X.eye=1.12},
 lean(t,C){X.pz=-.24;X.hp=.10;X.hy=.10*sin(t*1.1);X.hr=.12*sin(t*.8);X.awL=X.awR=1;X.AL=X.AR=[.95+.05*sin(t*5),.22,0,.75,.35];X.lid=.6},
 // holds the belly, head thrown back; then doubles over and slaps the floor of the air
 laugh(t,C){const h=abs(sin(t*9)),d=win(t%3,1.4,1.6,2.55,2.8);X.pz=lerp(.18+.06*h,-.42-.06*h,d);X.hp=lerp(.28,-.06,d)+.09*h;X.y=.045*h*(1-d);X.sq=-.05+.08*h;X.awL=X.awR=1;X.AL=[.7,.15,0,1.1,.75];X.AR=li(X.AL,[.75+.95*h,.30,0,.1,0],d);X.lid=-.6;X.cheek=.14;X.hr=.14*sin(t*4.5);X.flap=.32*h;X.wo=.5*h;X.tongue=d},
 photo(t,C){X.awL=X.awR=1;X.AL=X.AR=[1.75,.16,0,.85,.55];X.pz=-.06;X.hr=.10*sin(t*1.4);X.lid=.5;X.sq=-.03},
 phone(t,C){const n=pow(max(0,sin(t*.7)),16);X.pz=-.16;X.hp=-.34+.3*n;X.hy=.35*n*sin(t*2);X.awR=1;X.AR=[1.25,.06,0,1.20,.62];X.awL=1;X.AL=[1.10+.05*sin(t*9)*(sin(t*1.7)>0?1:0),.05,0,1.15,.85];X.lid=.55;X.look=[0,-.35];X.sq=-.01},
 eat(t,C){const c=(t*.42)%1,u=win(c,.02,.16,.30,.44),ch=win(c,.30,.36,.86,.98);X.awR=1;X.AR=[lerp(1.05,1.85,u),lerp(.18,.02,u),0,lerp(1.0,1.45,u),lerp(.45,.80,u)];X.hp=.02-.10*u;X.cheek=(.30+.12*sin(t*15))*ch;X.sq=.012*sin(t*15)*ch;X.hy=.22*sin(t*.5)*(1-u);X.lid=lerp(.75,.1,max(u,ch*.7));X.look=[0,-.1]},
 cut(t,C){const a=t*1.3,x=cl(1.5*cos(a),-1,1),y=cl(1.5*sin(a),-1,1);X.awR=1;X.AR=[1.72+.34*y,.10-.24*x,0,.18,.15];X.awL=1;X.AL=[1.60,.34,0,.10,.05];X.hp=.10+.12*y;X.hy=.18*x;X.pz=-.08;X.lid=.45;X.tongue=1;X.look=[.15*x,.2*y];X.rx=.03*x},
 sketch(t,C){const q=floor(t*1.1),up=q%4==3?1:0,z=sin(t*17+q)*(1-up);X.awL=1;X.AL=[1.12,.06,0,.95,.55];X.awR=1;X.AR=[1.22+.07*z,.03+.10*sin(t*5.3)*(1-up),0,1.0+.06*z,.75];X.hp=-.24+.44*up;X.hr=.14*sin(t*.9);X.hy=.12*sin(t*2.1);X.pz=-.12;X.lid=.35+.4*up;X.tongue=1-up;X.look=[0,up?.35:-.35]},
 throw(t,C,at){const c=(at||0)%1.15,b=win(c,.0,.34,.42,.54),f=win(c,.44,.56,.70,1.05);X.awL=X.awR=max(b,f);X.AR=b>f?[-.95,.55,0,.75,0]:[2.05,.22,0,.0,.05];X.AL=b>f?[-.75,.70,0,.55,0]:[1.95,.22,0,.0,.05];X.pz=.20*b-.30*f;X.ry=.25*b-.10*f;X.hp=.12*b;X.sq=-.05*b+.05*f;X.fwL=f*.8;X.fL=[-.16,.06,-C.hz*1.15,-.8];X.tongue=b;X.lid=lerp(.8,.2,b)},
 knock(t,C){const c=t%3.4,k=c<1.35?pow(max(0,sin(c*14)),2):0,l=win(c,1.6,2,2.9,3.2);X.awR=1-.6*l;X.AR=[1.62+.16*k,.04,0,.70-.42*k,.10];X.hr=.45*l;X.hy=-.5*l;X.rx=-.10*l;X.pz=-.04-.08*l;X.hp=.06;X.lid=lerp(.8,.4,l)},
 climb(t,C){const s=sin(t*8);X.awL=X.awR=1;X.AL=[2.85+.2*s,.12,0,.2-.2*s,.1];X.AR=[2.85-.2*s,.12,0,.2+.2*s,.1];X.hp=.4;X.rx=.06*s;X.fwL=X.fwR=1;X.fL=[.05,C.ank+.02+.05*max(0,s),-C.hz,-.5];X.fR=[.05,C.ank+.02+.05*max(0,-s),C.hz,-.5]},
 stun(t,C){X.hr=.30*sin(t*4);X.hy=.30*cos(t*4);X.rx=.08*sin(t*4+1);X.look=[.35*sin(t*7),.35*cos(t*7)];X.lid=.4;X.awL=X.awR=.8;X.AL=X.AR=[.1,.25,0,0,0]}};
/* the bum-thumper, a four second loop: wiggle the bottom with elbows out and ears flapping, two silly kicks, a whirl on the spot, a squat and a star jump. Starts and ends in a plain stand */
ACT.dance=(t,C,at)=>{const u=(at||0)%4,h=C.hz,A=win(u,.04,.26,1.42,1.62),w=sin(u*TAU*2.5),kR=win(u,1.62,1.78,1.88,2.08),kL=win(u,2.08,2.24,2.34,2.54),S=win(u,2.50,2.62,2.94,3.08),q=win(u,2.98,3.14,3.18,3.28),J=win(u,3.20,3.36,3.66,3.90),K=max(kR,kL),d=kR-kL;
 X.pz=-.78*A+.16*K+.10*J;X.hp=.62*A+.12*S-.22*q+.25*J;X.rx=.34*w*A-.24*d;X.ry=.50*w*A+TAU*ss(2.50,3.06,u);X.hr=-.22*w*A+.30*d;X.hy=-.25*w*A;
 X.sq=.035*sin(u*TAU*5)*A-.17*q+.12*J-.03*S;X.y=.030*abs(w)*A+.045*K+.05*S+.30*J;
 const B=max(A,S,q,J,K),a=k=>{const s=k*w;return A>.01&&u<1.62?[-.45+.45*s,1.25+.75*s,0,.95,-.35]:K>.01&&u<2.54?(k*d>0?[.5,.55,0,1.5,.7]:[2.75,.35,0,.1,0]):S>.01&&u<3.02?[.25,1.75+.15*sin(u*40+k),0,.05,-.1]:J>=q?[.4,2.9,0,0,-.2]:[1.1,.15,0,1.3,.7]};
 X.awL=X.awR=B;X.AR=a(1);X.AL=a(-1);
 if(u>=1.62&&u<2.54){X.fwR=kR;X.fwL=kL;X.fR=[.26,C.ank+.17,h*1.25,.55];X.fL=[.26,C.ank+.17,-h*1.25,.55]}else if(J>0){X.fwR=X.fwL=J;const y=C.ank-.02+X.y*.9;X.fR=[.02,y,h*2.5,.1];X.fL=[.02,y,-h*2.5,.1]}
 X.flap=.75*sin(u*TAU*5)*A+1.25*S+.55*d+.9*J-.2*q;X.wo=.9*max(S,J)+.5*A*abs(w);X.tongue=max(S,J,K);X.cheek=.28*q;X.eye=1+.14*max(S,J);X.lid=lerp(1,.45,A);X.look=[-.2*w*A,.1];X.mute=1};
/* at the fuse box: both paws busy, tongue out, and now and then it bites */
ACT.fuse=(t,C)=>{const c=t%3.1,z=win(c,2.45,2.48,2.72,2.86),w=1-z;X.awL=X.awR=1;X.AR=[1.62+.12*sin(t*7)*w+.5*z,.08+.10*sin(t*4.3)*w+.9*z,.3*sin(t*9)*w,.42,.22*w];X.AL=[1.48+.12*sin(t*5.7+2)*w+.6*z,.10+.9*z,0,.55,.30*w];X.hp=.06+.05*sin(t*2.3)-.05*z;X.hr=(.16*sin(t*1.3)+.1)*w;X.hy=.10*sin(t*4.3)*w;X.pz=-.10*w+.14*z;X.lid=lerp(.45,1.7,z);X.eye=1+.3*z;X.tongue=w;X.flap=z*(.6+.35*sin(t*70));X.sq=.05*z;X.y=.02*z;X.rx=.03*sin(t*60)*z};
/* the snatch: stoops, a long low reach, a tweak, and back with the paw */
ACT.snatch=(t,C,at)=>{at=at||0;const a=ss(0,.26,at),p=win(at,.30,.38,.42,.52);X.pz=-.34*a+.12*p;X.hp=.20*a;X.awR=a;X.AR=[1.22-.2*p,.02+.05*sin(t*21)*a,.5*p,.04+.55*p,.10];X.awL=a;X.AL=[1.15,.12,0,1.75,.75];X.tongue=a;X.lid=.55;X.look=[.25*sin(t*8),0];X.sq=-.06*a;X.fwR=a;X.fR=[.17,C.ank,C.hz*1.15,0];X.fwL=a;X.fL=[-.13,C.ank+.02,-C.hz*1.2,-.45];X.flap=-.15*a;X.ear=.35*a};
/* what the emote wheel offers, big enough to read from across a hall. Guards use the same ones */
// yoo-hoo: one long arm, the ears wave along, now and then a jump with both
ACT.wave=(t,C)=>{const c=t%3.2,b=win(c,1.9,2.1,2.85,3.1),s=sin(t*9),h=abs(s);X.awL=X.awR=1;X.AR=[.25,2.42+.42*s,0,0,-.2+.40*s];X.AL=li([.10,.95,0,-.1,1.35],[.25,2.42-.42*s,0,0,-.2-.40*s],b);X.rx=-.10*(1-b)+.07*s;X.hr=-.20*s;X.hp=.12;X.y=.02+.13*h*b;X.sq=.05*(h-.5)*b;X.flap=.38*s*(1-b)+.7*h*b;X.wo=.5+.4*s;X.eye=1.12;X.tongue=b;X.cheek=.10;X.mute=1};
// like a seal: in front of the belly, then overhead with hops. The ears clap too
ACT.clap=(t,C)=>{const c=t%3.6,u=win(c,1.7,1.95,3.3,3.55),q=.5+.5*sin(t*19),o=q*q;X.awL=X.awR=1;X.AL=X.AR=li([1.38,.06+.75*o,0,.55,.85-.75*o],[2.75,.10+.75*o,0,.25,.45-.45*o],u);X.y=.015+(.03+.11*u)*(1-o);X.sq=.07*(.5-o);X.pz=.05+.08*u;X.hp=.10+.16*u;X.rx=.12*sin(t*4.75);X.hr=-.16*sin(t*4.75);X.flap=.62*o-.12;X.wo=.2+.7*o;X.lid=lerp(1.05,-.5,(1-o)*(1-u));X.cheek=.12;X.tongue=u;X.mute=1};
// bawls at the ceiling with two fountains, then sobs into both paws, and again
ACT.cry=(t,C)=>{const c=t%2.8,w=win(c,.25,.5,1.75,2.05),s=sin(t*30),r=sin(t*15),k=sin(t*13);if(C.st){X.y=-.03+.02*abs(k)*w;X.pz=.0}else ACT.sit(t,C);X.pz=lerp(-.20,.16,w)+.02*s;X.sq=.025*r+.05*w;X.hp=lerp(-.36,.50,w)+.035*s;X.hy=.10*sin(t*2.2);X.hr=lerp(.14*sin(t*5),.10*s,w);X.awL=X.awR=1;X.AL=li([1.86,.12+.08*r,0,1.45,.62],[.35+.45*k,1.05,0,.55,.2],w);X.AR=li([1.86,.12-.08*r,0,1.45,.62],[.35-.45*k,1.05,0,.55,.2],w);if(!C.st){X.fL[1]+=.09*max(0,k)*w;X.fR[1]+=.09*max(0,-k)*w}X.lid=-1.1;X.tongue=w;X.cheek=.22*w;X.ear=-1.2*(1-w);X.flap=.25*w*s-.1;X.wet=.35+.65*w;X.look=null;X.mute=1};
// paw to the brow, a sway, over like a plank. Later a peek: is anybody looking? And down again
ACT.faint=(t,C,at)=>{const u=at||0,h=C.hz,a=win(u,0,.22,.70,.95),k=ss(.70,1.12,u),v=u-1.12,b=v>0?exp(-v*5.5)*abs(sin(v*12)):0,p=win(u,3.1,3.3,3.85,4.05),d=ss(.85,1.1,u),up=l=>win(u,.95,1.15,l,l+.16),l=(C.la+C.lb)*.95,tw=.05*win(u%1.9,1.2,1.25,1.45,1.6)*sin(u*45)*d;
 X.fall=k*k-.13*b;X.rx=.20*sin(u*9)*a;X.pz=.10*a;X.sq=.05*a-.06*b;X.hr=.30*sin(u*7)*a+.22*d*(1-p);X.hp=.30*a+.10*d-.75*p;X.hy=.55*sin((u-3.3)*11)*p;
 X.awL=X.awR=max(a,d);X.AR=li([1.95,.30,0,1.55,.72],[.10,1.62,0,.05,0],d);X.AL=li([.10,1.15+.3*sin(u*11),0,.1,0],[.10,1.62,0,.05,0],d);
 X.fwL=X.fwR=d;const F=(z,q)=>[lerp(.03,l,q),C.ank+lerp(.02,C.hip*.9,q),z*lerp(1.5,1.15,q),lerp(.15,.5,q)];X.fR=F(h,up(1.55));X.fL=F(-h,up(2.0));X.fR[0]+=tw;X.fR[3]+=tw*3;
 X.lid=lerp(lerp(1,.25,a),lerp(-1.2,1.25,p),d);X.eye=1+.25*p;X.tongue=d*(1-p);X.flap=.55*d*(1-p);X.wo=.8*d;X.look=[.5*sin((u-3.3)*11)*p,0];X.mute=1};
// somebody walks behind with a hold on him: paws up, knees like jelly, a glance back. The legs keep walking
ACT.hostage=(t,C)=>{const c=t%4.4,g=win(c,2.6,2.8,3.5,3.8),q=sin(t*36),r=sin(t*3.1);X.awL=X.awR=1;X.AL=[.30,2.30+.07*q,0,.35,-.10];X.AR=[.30,2.30-.07*q,0,.35,-.10];X.rx=.022*q;X.sq=.014*sin(t*41);X.pz=.07;X.hp=.10;X.hr=.05*q;X.hy=1.05*g*(floor(t/4.4)%2?1:-1)+.15*r*(1-g);X.look=[.45*r*(1-g),.1];X.lid=1.3;X.eye=1.2;X.flap=.07*q;X.wo=.45;X.cheek=.08;X.mute=1};
// rolled up in toilet paper: arms pinned to the sides, hops and wriggles, then a helpless look
ACT.wrapped=(t,C)=>{const c=t%4.4,k=win(c,.5,.75,2.2,2.5),s=sin(t*21),h=abs(sin(t*10.5))*win(c,1.1,1.25,2.2,2.35),y=.09*h;X.awL=X.awR=1;X.AL=X.AR=[.04,.02,0,.05,.10];X.y=y;X.rx=.13*s*k;X.ry=.30*sin(t*7.3)*k;X.sq=.05*(h-.4)*k;X.hy=(1-k)*.6*sin(t*1.8);X.hr=-.20*s*k+(1-k)*.16;X.hp=.10*k+.06;X.fwL=X.fwR=1;X.fL=[.02,C.ank+y-.02,-C.hz*.7,0];X.fR=[.02,C.ank+y-.02,C.hz*.7,0];X.lid=lerp(1.15,-.4,k);X.eye=1.15;X.cheek=.35*k;X.flap=.35*s*k;X.wo=.05;X.look=[.4*sin(t*1.8)*(1-k),.1];X.mute=1};
// the arrest: flat on the belly, paws behind the back, kicks, tugs and glares up; and the Sergeant on one knee beside, a paw on the back, the other busy with the cuffs
ACT.pinned=(t,C)=>{const k=.45+.55*win(t%2.6,.3,.5,1.7,2),a=sin(t*17),b=sin(t*17+2.4),q=sin(t*23);X.fall=-1;X.awL=X.awR=1;X.AL=[-1.0+.13*q*k,.04,0,-.05,1.0];X.AR=[-1.0-.13*q*k,.04,0,-.05,1.0];X.fwL=X.fwR=1;X.fL=[-.05-.15*max(0,a)*k,C.ank+.05*max(0,a)*k,-C.hz*1.3,-.95];X.fR=[-.05-.15*max(0,b)*k,C.ank+.05*max(0,b)*k,C.hz*1.3,-.95];X.rx=.07*q*k;X.sq=.035*a*k;X.hp=.50+.10*b*k;X.hy=.45*sin(t*2.3);X.hr=.12*q*k;X.lid=.35;X.eye=1.12;X.cheek=.18*k;X.tongue=k;X.flap=.30*b*k;X.wo=.3*k;X.mute=1};
ACT.cuffing=(t,C)=>{const c=t%1.5,k=win(c,.95,1.02,1.08,1.25),s=sin(t*15);X.y=-C.hip*.40;X.pz=-.50-.10*k;X.hp=.02+.05*s*(1-k);X.hr=.14*sin(t*2.6);X.rx=.03*s;X.fwL=X.fwR=1;X.fR=[.17,C.ank,C.hz*1.4,0];X.fL=[-.17,C.ank+.03,-C.hz*1.3,-1.0];X.awL=X.awR=1;X.AL=[1.02,.10,0,.05,.05];X.AR=[1.18+.12*s*(1-k)-.22*k,.08,0,.35+.18*sin(t*11)*(1-k)-.3*k,.35];X.lid=.5;X.eye=1;X.tongue=1;X.flap=.12*k;X.look=[0,-.3];X.mute=1};
ACT.stare=ACT.gaze;ACT.snap=ACT.photo;ACT.take=null;
const HAS={phone:'hPh',photo:'hPh',snap:'hPh',eat:'hBu',cut:'hKn',sketch:'hPd'},HSZ={hPh:1.75,hBu:1.3,hKn:2.6,hPd:1.75,hBg:1.1},holdW={},JOB={snap:'photo',sketch:'sketch',cut:'cut',wires:'fuse',fuses:'fuse'},STAND={hz:.10,ank:.05,hip:.42,la:.19,lb:.19,st:1}; // STAND: a Sergeant's measures, st = stays on his feet
const FEEL=/^(dance|wave|laugh|clap|cry|faint|cuffing)$/;Object.setPrototypeOf(ACT,null);

/* ---------- how each of them carries itself ----------
   Y collects body channels (as in X) and both arm curves [swing, spread, twist, elbow, elbow-in]. p: t time, s/c phase waves, wR/wL arm swing,
   i idle, w walk, r run, n sneak, k hands on a prize, z just been seen, b braking, h load on the back, j in the air, v rising 1 .. falling -1, l landing.
   Far and near figures share this, so a bunny is itself at any distance */
const Y={L:[0,0,0,0,0],R:[0,0,0,0,0]};
const YN=['pz','rx','ry','hy','hp','hr','sw','sq','ck','wo','wf'];
const arm=(k,w,a,b,c,d,e)=>{if(w<.002)return;const A=Y[k];A[0]+=(a-A[0])*w;A[1]+=(b-A[1])*w;A[2]+=(c-A[2])*w;A[3]+=(d-A[3])*w;A[4]+=(e-A[4])*w};
const both=(w,a,b,c,d,e)=>{arm('L',w,a,b,c,d,e);arm('R',w,a,b,c,d,e)};
const pose=(w,pz,rx,hy,hp,hr)=>{Y.pz+=pz*w;Y.rx+=rx*w;Y.hy+=hy*w;Y.hp+=hp*w;Y.hr+=hr*w};
const WAY={
 // the swaggerer: chest out, elbows wide, shoulders rolling, sneaks behind an imaginary cape
 dibs(p){const{t,s,c,i,w,r,n,k,z,b,h,j,v,l}=p,o=sin(t*.75);
  arm('L',1,.12,.98,0,-.1,1.38);arm('R',1,.06+.05*o,.44,0,.30,.10);pose(i,.08,.06*o,0,.07,.07*sin(t*.75+.9));Y.sw+=.020*o*i;
  arm('R',w,p.wR*.62,.66,0,.62,.20);arm('L',w,p.wL*.62,.66,0,.62,.20);pose(w,.09,0,0,.07,.13*s);Y.ry+=.13*c*w;Y.sw+=.018*s*w;
  arm('R',r,p.wR*1.15-.05,.42,0,1.15+.3*p.wR,.22);arm('L',r,p.wL*1.15-.05,.42,0,1.15+.3*p.wL,.22);pose(r,0,0,0,.05,.05*s);Y.ry+=.10*c*r;
  arm('R',n,1.72+.05*s,.22,0,1.15,.95);arm('L',n,-.62,.40,0,.20,.75);pose(n,0,.05*s,.10*s,.02,.05);
  arm('L',h*(1-n)*(1-k),1.15,.20,0,2.05,.35);
  both(b,-.35,1.15,0,.35,-.1);both(k,1.35+.10*sin(t*24),.10,0,.25,.32);pose(k,-.05,.05*sin(t*3),0,0,.10*sin(t*5));both(z,.35,2.35+.08*sin(t*30),0,.35,-.35);
  arm('R',j,2.50+.25*v,.25,0,.05,0);arm('L',j,-.55,.55,0,.5,.1);pose(j,-.10*v-.04,0,0,.22,0);both(l,.45,1.0,0,.2,0)},
 // the waddler: rocks from foot to foot with flippers out, holds its breath to creep
 pudge(p){const{t,s,i,w,r,n,k,z,b,h,j,v,l}=p,o=sin(t*.9);
  both(1,.10,.78+.05*o,0,.12,.10);pose(i,.03,.07*o,0,.03,-.05*o);
  arm('R',w,.12,1.05+.42*s,0,.05,-.12);arm('L',w,.12,1.05-.42*s,0,.05,-.12);pose(w,.05,0,.10*s,.03,-.08*s);
  arm('R',r,.10,1.65+.40*s+.10*sin(t*26),0,.05,-.18);arm('L',r,.10,1.65-.40*s+.10*sin(t*26+1),0,.05,-.18);pose(r,.03,0,0,.08,-.05*s);Y.ck+=.18*r;
  both(n,1.45+.05*s,.12,0,.9,.55);pose(n,.06,.05*s,.22*sin(t*1.9),.12,0);Y.sq+=.085*n;Y.ck+=.55*n;
  pose(h*(w+r+i),.10,0,0,-.03,0);both(b,.5,1.5,0,0,-.2);
  both(k,1.62+.05*sin(t*20),.30,0,-.05,.10);pose(k,.12,.04*sin(t*4),0,.06,0);Y.ck+=.30*k;both(z,.2,1.75+.5*sin(t*38),0,0,-.2);Y.sq+=.05*z;
  both(j,.1,1.75+.45*sin(t*34),0,0,-.15);pose(j,.06*v,0,0,.10,0);Y.sq-=.06*j;Y.ck+=.6*j;both(l,.3,1.25,0,.1,0)},
 // the loose-limbed one: everything arrives a little after it does
 noodle(p){const{t,s,c,i,w,r,n,k,z,b,h,j,v,l}=p,o=sin(t*.6),u=sin(t*1.1),e=sin(p.ph*TAU*2+.6);
  arm('L',1,.16+.10*o,.10,0,.14+.08*u,0);arm('R',1,.20-.10*o,.10,0,.14-.08*u,0);pose(i,-.10,.06*o,0,.05,.16*sin(t*.6+.8));Y.sw+=.030*o*i;
  arm('R',w,p.wR*.85,.16,0,.45-.55*s,0);arm('L',w,p.wL*.85,.16,0,.45+.55*s,0);pose(w,.07,0,0,-.02,.10*c);
  arm('R',r,-.75+.30*s,.55+.18*c,0,.45*e,-.15);arm('L',r,-.75-.30*s,.55+.18*c,0,-.45*e,-.15);pose(r,-.02,0,0,.05,.10*c);
  arm('R',n,1.15+.38*c,.24,0,1.55-.5*c,.15);arm('L',n,1.15-.38*c,.24,0,1.55+.5*c,.15);pose(n,0,.05*s,0,.06,.12*s);
  pose(h*(1-n)*(1-k),-.16,0,0,0,0);both(h*(w+i)*.7,.30,.14,0,.10,0);
  both(b,1.55,.35,0,.15,0);arm('R',k,1.95+.05*sin(t*15),.18,0,.55,.10);arm('L',k,1.05+.05*sin(t*15+2),.28,0,.75,.35);pose(k,-.22,0,0,.05,.16*sin(t*2.2));
  both(z,.02,.06,0,-.05,0);pose(z,.08,0,0,0,0);Y.sq+=.10*z;
  both(j,1.85+.75*v,.55,0,.25-.35*v,-.1);pose(j,.06*v,0,0,.12*v,0);both(l,.75,.35,0,.25,0)},
 // held together by optimism: a list to one side, one arm that does nothing, a head that lolls
 patches(p){const{t,s,i,w,r,n,k,z,b,h,j,v,l}=p,o=sin(t*.5),tw=pow(max(0,sin(t*1.35)),24);
  arm('R',1,.04,.14,0,.08,0);arm('L',1,.72,.22,0,1.15,1.15);pose(i,-.02,-.10+.03*o,.12*tw,.02,.20+.10*o-.25*tw);Y.sw-=.022*i;
  arm('L',w,p.wL*.85,.50,0,.40,.05);arm('R',w,.10*p.wR,.13,0,.05,0);pose(w,.02,-.07,0,.03,.16+.07*s);
  arm('L',r,p.wL*1.15,.55,0,.85,.10);arm('R',r,.25+.25*s,1.35+.30*p.c,0,.35*s,.5+.4*s);pose(r,0,-.06,0,.04,.13+.08*s);
  arm('L',n,1.60+.12*s,.18,0,.10,.05);arm('R',n,2.30,.42,0,1.15,.55);pose(n,0,-.10+.05*s,.12*s,0,.18);
  pose(h*(1-n)*(1-k),0,-.09,0,0,.05);
  arm('L',b,1.5,.9,0,.1,0);arm('R',b,-.6,1.2,0,.1,0);pose(b,0,.16*sin(p.bt*16),0,0,.2);
  arm('L',k,1.40+.10*sin(t*21),.08,0,.30,.30);arm('R',k,2.35+.07*sin(t*17),.40,0,1.20,.62);pose(k,-.03,-.07,0,0,.20);
  arm('L',z,.4,2.3,0,.2,-.3);arm('R',z,.9,.8+.4*sin(t*30),0,.4,0);pose(z,0,.12,0,0,-.2);
  arm('L',j,.3,1.95,0,.1,-.1);arm('R',j,.2,1.45,0,.1,.9+.4*sin(t*18));pose(j,.04,.22*v,0,.05,-.25*v);arm('L',l,.9,.9,0,.2,0);arm('R',l,-.3,.9,0,0,0);pose(l,0,-.12,0,0,.2)},
 // the nervous one: wrings its paws, scurries, and runs with both arms in the air
 crumb(p){const{t,s,i,w,r,n,k,z,b,h,j,l}=p,g=sin(t*9.5),d=sin(t*2.4)>0?1:-1;
  arm('R',1,1.18+.07*g,.10,0,1.40,.72);arm('L',1,1.18-.07*g,.10,0,1.40,.72);pose(i,-.07,.018*sin(t*13),0,.03,0);
  both(w,1.12+.05*g,.12,0,1.45,.70);pose(w,-.04,0,0,.02,0);
  arm('R',r,2.62+.30*sin(t*23),.42,0,.35,.08);arm('L',r,2.62+.30*sin(t*23+2),.42,0,.35,.08);pose(r,.05,0,0,.09,.06*s);
  arm('R',n,1.72,.08,0,1.75,.72);arm('L',n,.55,.95+.10*s,0,.10,-.35);pose(n,0,.02*sin(t*19),0,.05,0);
  both(h*(1-n)*(1-k)*(1-r),-.72,.25,0,-.2,.55);pose(h*(w+r),-.10,0,0,0,0);
  both(b,.4,1.4+.7*sin(p.bt*30),0,0,0);both(k,1.30+.12*sin(t*31),.10,0,.40,.38);pose(k,-.03,.015*sin(t*29),.85*d,.03,0);
  both(z,2.55,.18,0,1.15,.72);pose(z,-.14,0,0,-.12,0);Y.sq-=.13*z;
  both(j,2.25,.20,0,1.35,.75);pose(j,-.10,0,0,.02,0);Y.sq-=.05*j;both(l,1.1,.7,0,.6,.1)},
 // the sleepless cushion: shuffles flat-footed, arms hanging, everything a beat late and nothing worth hurrying for
 mumbles(p){const{t,s,c,i,w,r,n,k,z,b,h,j,v,l}=p,o=sin(t*.45);
  both(1,.08,.24,0,.05,0);pose(i,-.05,.035*o,0,-.05,.06*o);Y.sw+=.012*o*i;Y.sq-=.015*i;
  arm('R',w,.10+.16*p.wR,.22,0,.05,0);arm('L',w,.10+.16*p.wL,.22,0,.05,0);pose(w,0,0,0,-.05,.05*s);
  arm('R',r,.65+.45*s,.75,0,.1,0);arm('L',r,.65-.45*s,.75,0,.1,0);pose(r,0,.05*s,.05*s,.05,-.05*s);Y.ry+=.10*c*r;Y.sq+=.012*sin(p.ph*TAU*2)*r;
  both(n,.35,.10,0,.15,.25);pose(n,0,.02*s,0,-.03,0);Y.sq-=.10*n;
  pose(h*(1-n)*(1-k),-.08,.03,0,-.04,0);both(b,1.2,.4,0,0,0);
  arm('R',k,1.55+.04*sin(t*7),.10,0,.1,.1);arm('L',k,.15,.25,0,.05,0);pose(k,-.10,-.08,0,-.08,-.26);
  both(z,.15,.5,0,0,0);pose(z,.03,0,0,.02,.10);
  both(j,.45-1.0*v,.9-.6*v,0,0,0);pose(j,.10*v,0,0,.10*v,0);Y.sq-=.03*j*v;both(l,.5,1.1,0,0,0);Y.sq-=.06*l},
 // the tiptoer: a level body gliding over busy toes, wings doing the talking
 moth(p){const{t,s,c,i,w,r,n,k,z,b,j,v,l}=p,o=sin(t*.8);
  both(1,.62,.16,0,.72,.80);pose(i,.03,.05*o,.10*sin(t*.55),.06,.07*sin(t*.8-.7));Y.sw+=.024*o*i;Y.wo=.08+.05*sin(t*1.4)*i;
  both(w,.02,.72+.03*s,0,.05,-.42);pose(w,.03,.03*s,.05*s,.05,.05*c);Y.wo+=.10*w;
  both(r,-.88,.42,0,.05,-.18);pose(r,-.03,.04*s,0,.03,0);Y.wo+=.50*r;Y.wf+=.13*r;
  arm('R',n,.32,1.22+.16*s,0,.22,-.45);arm('L',n,.32,1.22-.16*s,0,.22,-.45);pose(n,.02,.045*s,.12*s,.03,.05*s);
  Y.wo+=.75*b+.22*k+.95*z;Y.wf+=.10*z;both(b,.25,1.1,0,.05,-.3);
  arm('R',k,1.42+.05*sin(t*8),.10,0,.42,.28);arm('L',k,1.42+.05*sin(t*8+1.6),.10,0,.42,.28);pose(k,-.08,.05*sin(t*1.4),0,.02,.20*sin(t*1.1));
  both(z,1.55,.20,0,1.45,.85);Y.wo+=1.15*j+.6*l;Y.wf+=.24*j;both(j,.12,1.35+.10*v,0,.05,-.35);pose(j,-.05,0,0,.14,0);both(l,.3,.9,0,.05,-.3)}};
const p_={};
const earPose=(SP,i,sd,po,z,x)=>SP.ear?[lerp(z,SP.ear[0][i]||0,po),lerp(x,sd*(SP.ear[1][i]||0),po)]:[lerp(z,i==0?(sd>0?.12:.5):sd>0?.05:.35,po),lerp(x,sd*(i?.05:.14),po)];
const way=(id,p)=>{for(const n of YN)Y[n]=0;WAY[id](p)};
/* statues, each with its own idea of art: L and R arms, h head yaw, pitch, roll, p body pitch, x lean, fR fL feet [x, y, sideways factor, pitch], wo wings */
const STAT={
 dibs:{L:[.10,1.0,0,-.1,1.45],R:[2.35,.36,0,.35,-.05],h:[-.35,.34,0],p:-.24,x:0,fR:[.11,0,1.1,0],fL:[-.05,0,1.1,0]},
 pudge:{L:[.08,1.02,0,-.1,1.5],R:[.25,2.05,0,.05,-.75],h:[0,.12,.10],p:-.04,x:-.13,fR:[.02,0,1.1,0],fL:[.0,0,1.1,0]},
 noodle:{L:[2.55,.72,0,.35,.95],R:[2.55,.72,0,.35,.95],h:[.25,.20,-.12],p:-.05,x:.04,fR:[.02,0,.35,0],fL:[.02,.25,-.35,-1.15]},
 patches:{L:[.02,1.78,0,0,1.60],R:[.02,1.95,0,0,1.35],h:[.12,-.34,.44],p:.03,x:.06,fR:[.03,0,1.2,0],fL:[.0,0,1.2,0]},
 crumb:{L:[.95,.12,0,.95,1.0],R:[1.48,.06,0,1.85,.62],h:[.16,-.10,.06],p:.20,x:0,fR:[.09,0,1,0],fL:[-.03,0,1,0]},
 moth:{L:[1.28,.10,0,1.32,.82],R:[1.28,.10,0,1.32,.82],h:[0,.38,.0],p:-.10,x:0,fR:[-.02,.01,.7,-.35],fL:[-.09,.05,.6,-.9],wo:1.25},
 mumbles:{L:[-.10,.04,0,.05,.35],R:[-.10,.04,0,.05,.35],h:[0,.0,0],p:0,x:0,fR:[-.06,.035,.7,0],fL:[-.06,.035,.7,0],y:-.062,sq:.90,ear:[[1.75,1.18,.18,.02,0],[.10,0,0,0,0]]}};
/* feet in the air: x, y, pitch, sideways factor for the right, then the left */
const AIRF={dibs:[.17,.11,.25,1,-.17,.05,-.95,1],pudge:[.05,.05,.25,1.5,.05,.05,.25,1.5],noodle:[.08,.24,-.55,.9,-.22,.10,-1.2,.9],patches:[.19,.14,.45,1.6,-.10,.02,-.7,1.1],crumb:[.07,.085,.15,.9,.05,.095,.15,.9],moth:[-.05,.06,-1.05,.7,-.12,.03,-1.25,.6],mumbles:[.03,.03,-.35,1,-.03,.025,-.45,1]};

/* ---------- a ribbon of cloth: verlet points in group space ---------- */
class Ribbon{constructor(o,j,sP,sN,sC,sA,sI){this.o=o;this.j=j;this.p=[];const N=o.n;for(let i=0;i<N;i++){this.p.push({x:0,y:0,z:0,px:0,py:0,pz:0});const c=col(i==N-2&&o.band?o.band:o.c[i%o.c.length]);
    for(let e=0;e<2;e++){const k=(j+i)*2+e;sC.push(c.r,c.g,c.b);sA.push(.9,0,0,0)}if(i){const k=(j+i)*2;sI.push(k-2,k-1,k,k-1,k+1,k)}}}
  reset(m,yaw){V.set(...this.o.at).applyMatrix4(m);this.p.forEach((n,i)=>{n.x=n.px=V.x-cos(yaw)*i*.02;n.y=n.py=V.y-i*this.o.seg*.9;n.z=n.pz=V.z-sin(yaw)*i*.02})}
  sim(m,dt,t,yaw,sp,fl,cols){const o=this.o,a=this.p,N=o.n,h=max(1,Math.round(dt*90)),d=dt/h,cx=cos(yaw),sz=sin(yaw),gust=(.35+.5*sp)*(o.flow||1),r=this.j;V.set(...o.at).applyMatrix4(m);const ax=V.x,ay=V.y,az=V.z,dr=pow(o.drag||.12,d);
    for(let n=0;n<h;n++){a[0].x=ax;a[0].y=ay;a[0].z=az;
      for(let i=1;i<N;i++){const p=a[i],w=i/N,ph=t*(5+sp*2.2)-i*.85+r*2,vx=(p.x-p.px)*dr,vy=(p.y-p.py)*dr,vz=(p.z-p.pz)*dr;p.px=p.x;p.py=p.y;p.pz=p.z;
        p.x+=vx+(-cx*(.5+sp*.5)-sz*sin(ph)*gust*w*1.5)*d*d;p.y+=vy+(-7+sin(ph*.8+1)*gust*w*2.2)*d*d;p.z+=vz+(-sz*(.5+sp*.5)+cx*sin(ph)*gust*w*1.5)*d*d}
      for(let j=0;j<4;j++)for(let i=1;i<N;i++){const A=a[i-1],p=a[i],dx=p.x-A.x,dy=p.y-A.y,dz=p.z-A.z,l=hypot(dx,dy,dz)||1e-5,c=(l-o.seg)/l*(i==1?1:.5);p.x-=dx*c;p.y-=dy*c;p.z-=dz*c;if(i>1){A.x+=dx*c;A.y+=dy*c;A.z+=dz*c}}
      for(let i=1;i<N;i++){const p=a[i];for(const c of cols){const dx=p.x-c[0],dy=(p.y-c[1])*c[4],dz=p.z-c[2],l=hypot(dx,dy,dz);if(l<c[3]){const k=c[3]/(l||1e-5);p.x=c[0]+dx*k;p.y=c[1]+dy*k/c[4];p.z=c[2]+dz*k}}if(p.y<fl)p.y=fl}}}
  draw(sP,sN,yaw,t){const o=this.o,a=this.p,N=o.n,rx=-sin(yaw),rz=cos(yaw);for(let i=0;i<N;i++){const p=a[i],A=a[max(0,i-1)],C=a[min(N-1,i+1)],tw=sin(i*.5+t*1.3+this.j)*.3;let tx=C.x-A.x,ty=C.y-A.y,tz=C.z-A.z,l=hypot(tx,ty,tz)||1;tx/=l;ty/=l;tz/=l;
      const q=rx*tx+tw*ty+rz*tz;let wx=rx-tx*q,wy=tw-ty*q,wz=rz-tz*q;l=hypot(wx,wy,wz)||1;wx/=l;wy/=l;wz/=l;const nx=wy*tz-wz*ty,ny=wz*tx-wx*tz,nz=wx*ty-wy*tx,w=lerp(o.w0,o.w1,ss(0,.6,i/(N-1))),j=(this.j+i)*6;
      sP[j]=p.x-wx*w;sP[j+1]=p.y-wy*w;sP[j+2]=p.z-wz*w;sP[j+3]=p.x+wx*w;sP[j+4]=p.y+wy*w;sP[j+5]=p.z+wz*w;for(let e=0;e<2;e++){const s=e?.35:-.35;sN[j+e*3]=nx+wx*s;sN[j+e*3+1]=ny+wy*s;sN[j+e*3+2]=nz+wz*s}}}}

/* small puffs of dust, fluff and crumbs, one instanced mesh per bunny */
function puffs(g,n=26){const m=new T.InstancedMesh(new T.SphereGeometry(1,8,6),new T.MeshStandardMaterial({roughness:.95,transparent:true,opacity:.75,depthWrite:false}),n),a=[],O=new T.Object3D(),C={dust:col('#fff3df'),fluff:col('#33d3c5'),crumb:col('#c9762e'),fluff2:col('#fff0d8'),tear:col('#a4e6ff')};let k=0,live=0;
  for(let i=0;i<n;i++){a.push({l:0});m.setColorAt(i,C.dust)}m.visible=false;m.frustumCulled=false;g.add(m);
  return{mesh:m,add(kind,x,y,z,vx,vy,vz,s,life){const p=a[k];p.kind=kind;p.x=x;p.y=y;p.z=z;p.vx=vx;p.vy=vy;p.vz=vz;p.s=s;p.l=p.m=life;p.f=y;m.setColorAt(k,C[kind]);m.instanceColor.needsUpdate=true;k=(k+1)%n;live=1},
    step(dt,fl){if(!live)return;live=0;for(let i=0;i<n;i++){const p=a[i];let s=0;if(p.l>0){live=1;p.l-=dt;const c=p.kind=='crumb'||p.kind=='tear',d=exp(-(c?1.5:4)*dt);p.vx*=d;p.vz*=d;p.vy=c?p.vy-7*dt:p.vy*d+(p.kind=='dust'?.25:-1.2)*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(p.y<fl+.012){p.y=fl+.012;if(c){p.vy*=-.3;p.vx*=.6;p.vz*=.6}}const u=1-p.l/p.m;s=max(0,p.s*(c?1-ss(.75,1,u):(.5+.8*ss(0,.25,u))*(1-ss(.35,1,u))))}
        O.position.set(p.x||0,p.y||0,p.z||0);O.scale.setScalar(max(s,.0001));O.updateMatrix();m.setMatrixAt(i,O.matrix)}m.visible=!!live;m.instanceMatrix.needsUpdate=true},
    dispose(){m.geometry.dispose();m.material.dispose();m.dispose&&m.dispose()}}}

/* ---------- the player ---------- */
/* over the shoulder of the guard who stands at the same spot: the whole figure turns belly down, feet first, and hangs there. Then the throw: k runs 0..1 from the shoulder to the cell floor */
/* over backwards about the heels, k 0..1 (below 0: onto the belly), so that the middle of the body ends where he stood: H = height, D = how thick the back is */
const topple=(R,yaw,k,H,D)=>{if(!k)return;const a=abs(sin(k*PI/2))*D,m=k*H*.42;R.rotation.z+=k*1.52;R.position.x+=cos(yaw)*m;R.position.z+=sin(yaw)*m;R.position.y+=a};
/* two fountains of tears, k = how hard. They start at the eyes, wherever those are */
const _t1=new T.Vector3(),weep=(s,B,G,pf,k,dt,yaw)=>{s.wt=(s.wt||0)+dt*k*17;while(s.wt>1){s.wt-=1;const e=s.we=!s.we,sd=e?1:-1,b=B['eye'+(e?'R':'L')];b.updateWorldMatrix(true,false);G.worldToLocal(_t1.setFromMatrixPosition(b.matrixWorld));const c=cos(yaw),n=sin(yaw),o=(.45+.35*k)*sd*(.8+.4*Math.random()),f=.35+.25*Math.random();
  pf.add('tear',_t1.x+c*.06-n*sd*.05,_t1.y+.02,_t1.z+n*.06+c*sd*.05,c*f-n*o,1.0+1.25*k,n*f+c*o,.030+.012*Math.random(),.85)}};
const DROOP=[-.95,-.42,-.12,-.05,-.03,0,0],_q1=new T.Quaternion(),_e1=new T.Euler(0,0,0,'YXZ'),_v1=new T.Vector3();
function lift(R,s,P,C,dt,t){const th=P.act=='thrown',k=th?cl(+P.k||0):0,on=P.act=='carried'?1:0;s.cw=th?min(s.cw==null||!s.cw&&k<.2?1:max(s.cw,.001),1-ss(.05,.92,k)):damp(s.cw||0,on,on?11:16,dt);if(!on&&!th&&s.cw<.01)s.cw=0;if(s.th&&!th)s.ld=0;s.th=th;const w=s.cw;if(th)R.position.y+=sin(k*PI)*.42;if(!w)return;
  const gw=s.wg||0,hop=win(t%4.6,.2,.5,1.5,1.9)*(1-gw)*sin(t*15)*.012+.008*sin(t*3)+gw*.030*sin(t*20),r=C.rB(C.hip+.10),pv=C.hip+.10,cy=cos(s.yaw),sy=sin(s.yaw),sd=.13+max(.17,r*.75);_e1.set(gw*.10*sin(t*20+1),-s.yaw+PI+gw*.17*sin(t*13),-PI/2-.22+gw*.11*sin(t*16+.6));_q1.setFromEuler(_e1);
  _v1.set(0,pv*R.scale.y,0).applyQuaternion(_q1);const x=P.x+cy*-.02-sy*sd-_v1.x,z=P.z+sy*-.02+cy*sd-_v1.z,y=s.y+.80+r*.72+hop-_v1.y;
  R.position.set(lerp(R.position.x,x,w),lerp(R.position.y,y,w),lerp(R.position.z,z,w));R.quaternion.slerp(_q1,w)}
/* toilet paper for the visitor who was left in a cubicle: crooked bands round body, arms and brow, a torn end, and the roll still hanging on it. One light mesh on the same bones */
function paper(id){const C=SPEC[id];if(C.tp)return C.tp;const q0=LQ;LQ=.8;const D=new Def(),surf=C.surf,w=C.w,W1='#fffaf0',W2='#e9dfd2';D.b=C.vis.b;D.ix=C.vis.ix;
  const band=(b,dy,y,h,tl,ph,o,side,c,W)=>D.add(b,def(gT(1,.1,8,44),v=>{const a=atan2(v.y,v.x),u=(hypot(v.x,v.y)-1)*10,z=v.z*10,q=sin(a)**4,p=surf(a,y+tl*sin(a+ph)+.007*sin(a*5+ph)+z*h,o+side*q+u*.008);v.set(p[0],p[1]-dy,p[2])}),c,M.felt,[0,0,0],[0,0,0],1,W);
  const y0=.07,y1=C.neck-.045,n=max(4,Math.round((y1-y0)/.085)),ar=C.arm[2]*1.3;for(let i=0;i<n;i++){const y=lerp(y0,y1,i/(n-1));band('torso',0,y,.040,.022+.012*hash(i),i*2.3,.018+.006*(i%2),y<C.arm[0]&&y>C.arm[0]-2.2*C.arm[1]?ar:.0,i%2?W2:W1,{w})}
  const hy=C.top-.075;band('head',C.j[1],hy,.026,.030,1.1,.014,0,W1);band('head',C.j[1],hy-.012,.020,.045,3.6,.020,0,W2);
  const ys=lerp(y0,y1,.45),yf=-C.hip+.10;
  const R0=surf(.42,.06,0),rx=R0[0]+.11;D.add('torso',sheet((x,y)=>{const t=(1-y)/2,p=surf(.42,max(.04,ys-t*.25),.05);return[lerp(p[0],rx+.055,ss(0,1,t))+.03*sin(t*PI),lerp(ys,yf,t),p[2]+x*.05+.02*sin(t*7)*t]},14),W1,M.felt);
  D.add('torso',cyl(.056,.056,.105,20),W1,M.felt,[rx,yf,R0[2]],[PI/2,0,0]).add('torso',cyl(.026,.026,.110,12),'#a8763e',M.felt,[rx,yf,R0[2]],[PI/2,0,0]).add('torso',cyl(.017,.017,.113,10),'#4a2a1c',M.felt,[rx,yf,R0[2]],[PI/2,0,0]);
  D.add('head',sheet((x,y)=>{const t=(1-y)/2,p=surf(2.2,hy-t*.02,.03);return[p[0]-.05*t-.03*sin(t*6),p[1]-C.j[1]-t*.22,p[2]+x*.035+.05*t]},10),W2,M.felt);
  C.tp=D.build(D.parts,1.7);LQ=q0;return C.tp}
let _iron;const LINKS=8,XX=new T.Vector3(1,0,0),_fw=new T.Vector3(),_lk=new T.Object3D(),iron=()=>_iron||(_iron={ring:new T.TorusGeometry(1,.27,8,18).rotateX(PI/2),link:new T.TorusGeometry(.026,.0095,6,12).scale(1.35,1,1),m:new T.MeshStandardMaterial({color:col('#dfe6f2'),roughness:.35,metalness:.15,emissive:col('#6a7488'),emissiveIntensity:.35})});
function makeThief(id,fig){
  if(!SPEC[id])id='dibs';const C=build(id,fig?'vis':''),mv=C.mv,mt=mats(),rig=(fig?C.vis:C.def).make(mt.skin,mt.thin),B=rig.b,g=new T.Group(),R=rig.root;g.add(R);R.rotation.order='YXZ';B.head.rotation.order='YZX';
  for(const k of'LR')B['arm'+k].rotation.order='ZXY';if(B.zed){const z=B.zed;z.userData={x:z.position.x,y:z.position.y,z:z.position.z};z.scale.setScalar(.0001)}
  const bl=blob(.3),pf=puffs(g);g.add(bl);
  // ribbons: two neckerchief tails and whatever the character adds
  let acc=null,loG=null;const nk=fig?fig.out.neck:'',rc=fig?fig.out.scarf:'',lg=nk=='scarf';if(fig){const dx=dress(id,fig.out,XLO);acc=new T.SkinnedMesh(rest(stack(dress(id,fig.out),dx)),mt.skin);acc.castShadow=true;tiered(acc,B);rig.root.add(acc);acc.bind(rig.mesh.skeleton,new T.Matrix4())}
  const ribs=[],sC=[],sA=[],sI=[];let nr=0;const rib=(z,y,n,seg,w0,w1,c)=>({bone:'mid',at:[C.knot[0]-.02,C.knot[1]-y,C.knot[2]+z],n,seg,w0,w1,c,band:CREAM}),tl=C.tails,OR='#ff8a54',ST=[OR,OR,CREAM];
  const ends=fig?(nk=='none'||nk=='bowtie'?[]:lg?[rib(-.02,0,10,.044,.034,.044,[rc]),rib(.02,.01,7,.044,.034,.042,[rc])]:[rib(-.02,0,7,.038,.018,.040,[rc]),rib(.02,.01,6,.036,.018,.036,[rc])]):tl=='long'?[rib(.0,-.02,14,.052,.036,.044,ST),rib(.05,-.02,9,.052,.036,.044,ST)]:tl?[rib(-.02,0,7,.038,.018,.040,[tl[0]]),rib(.02,.01,6,.036,.018,.036,[tl[1]])]:[];
  for(const o of[...ends,...(C.rib||[])]){ribs.push(new Ribbon(o,nr,0,0,sC,sA,sI));nr+=o.n}
  const sg=new T.BufferGeometry(),sP=new Float32Array(nr*6),sN=new Float32Array(nr*6),dyn=(n,a)=>sg.setAttribute(n,new T.BufferAttribute(a,3).setUsage(T.DynamicDrawUsage));dyn('position',sP);dyn('normal',sN);sg.setAttribute('color',new T.Float32BufferAttribute(sC,3));sg.setAttribute('aMat',new T.Float32BufferAttribute(sA,4));sg.setIndex(sI);
  {const z=new Float32Array(nr*2*4);sg.setAttribute('aKnit',new T.BufferAttribute(z,4));sg.setAttribute('aCol2',new T.BufferAttribute(new Float32Array(nr*6),3))}
  const scarf=new T.Mesh(sg,mt.cloth);scarf.castShadow=true;scarf.frustumCulled=false;scarf.visible=nr>0;g.add(scarf);
  const fv=fig?{st:lerp(.92,1.09,hash(fig.sd)),am:lerp(.78,1.22,hash(fig.sd+1)),rx:(hash(fig.sd+2)-.5)*.07,pz:(hash(fig.sd+3)-.5)*.09,hr:(hash(fig.sd+4)-.5)*.16,sz:lerp(.95,1.05,hash(fig.sd+5)),tm:lerp(.86,1.14,hash(fig.sd+6))}:{st:1,am:1,rx:0,pz:0,hr:0,sz:1,tm:1};R.scale.setScalar(fv.sz);
  const mH=new T.Matrix4(),mT=new T.Matrix4(),mM=new T.Matrix4(),mD=new T.Matrix4(),v=new T.Vector3(),cols=[[0,0,0,1,1],[0,0,0,1,1],[0,0,0,1,1]];
  const s={};const fresh=()=>Object.assign(s,{init:0,yaw:0,y:0,sp:0,acc:0,turn:0,ph:0,sn:0,po:0,tk:0,li:0,ch:0,ct:0,car:0,st:9,toss:9,go:9,sk:9,arm:0,fast:0,still:1,hug:9,gT:1.6,g:null,gt:0,gp:0,gn:0,idle:0,gl:1,gy:0,gpp:0,hx:0,hy:0,hz:0,vx:0,vy:0,vz:0,fax:0,ay:0,az:0,hyo:C.hip,fL:0,fR:0,sth:0,lag:0,cn:-1,blink:2,lid:.8,win:0,dust:0,air:0,fly:0,jt:9,ld:9,jw:0,vn:0,oL:[0,0,0,0],oR:[0,0,0,0]});fresh();if(fig)s.ph=Math.random();
  const lo=mv.lo,Z=(k,z,x)=>new Sp(k,2*sqrt(k)*z*(z<.99?lo:1),x); // z: 1 settles without overshoot
  const S={pit:Z(100,.85),pit2:Z(72,.72),roll:Z(110,.8),lean:Z(80,.85),sq:Z(200,.75),bob:Z(480,1),hy:Z(110,.85),hp:Z(110,.85),hr:Z(100,.8),px:Z(170,.55),py:Z(180,.6),pz:Z(170,.55),ps:Z(200,.65),sx:Z(60,.6),sz:Z(60,.6),ss:Z(150,.7),tL:Z(300,.75),tR:Z(300,.75),ey:Z(260,.7,1),ton:Z(200,.75),ck:Z(260,.6),wx:new Sp(...(C.weeble||[60,9])),wz:new Sp(...(C.weeble||[60,9])),ct:Z(70,.5),frz:Z(100,.6),frx:Z(100,.6),wo:Z(120,.6)};
  const EC={},wg={};for(const k of'LR'){const E=C.ears[k];EC[k]=new Chain(E.names.map(n=>B[n]),E.k0,E.k1,2*sqrt(E.k1)*.72*sqrt(lo)+3,E.g*.5);wg[k]=[0,0,0,0,0].map((_,i)=>Z(i>2?100:150,.8))}
  const q=[0,0,0,0,0],mix=(w,a,b,c,d,e)=>{if(w<=.001)return;q[0]=lerp(q[0],a,w);q[1]=lerp(q[1],b,w);q[2]=lerp(q[2],c,w);q[3]=lerp(q[3],d,w);q[4]=lerp(q[4],e,w)},mixA=(w,a)=>a&&mix(w,...a);
  const ey={L:{u:0,v:0,a:0,b:0,m:.42,k:58,c:4.5,g:1},R:{u:0,v:0,a:0,b:0,m:.40,k:36,c:3.2,g:1.35}},ez=[],exx=[];
  function sync(P,dt,t,f,threat){
    const fc=f(P.x,P.z),up=abs(P.y-fc)>.06;dt=cl(dt||0,0,.05);if(fig)t=t*fv.tm+fig.ph;
    const hi=max(0,+P.air||0),drop=s.init&&s.fly&&hi>.012&&abs(P.y-s.py+hi-s.air)<.9?P.y-s.py:0,first=!s.init||hypot(P.x-s.lxx,P.z-s.lzz)>1.5||abs(P.y-s.y-drop)>1.6;if(first){fresh();s.yaw=P.a;s.y=P.y;s.cn=P.carry||0;s.car=s.cn}
    if(!dt&&!first)return;const e=max(dt,1e-3),back=s.snap;s.snap=0;s.lxx=P.x;s.lzz=P.z;
    // ---- in the air? height comes from the state, the rest from how it changes
    const high=hi,flying=high>.012,vup=P.vy==null||P.vy!==P.vy?(high-s.air+drop)/e:P.vy;s.air=high;s.y+=first?0:drop;s.py=P.y;if(flying)s.pk=max(s.fly?s.pk||0:0,high);if(flying&&!s.fly){s.fly=1;s.jt=0;if(C.weeble)S.wz.v-=1.6}else if(!flying&&s.fly){s.fly=0;s.ld=0;s.hit=ss(.6,1.9,s.pk||0);if(C.weeble)S.wz.v+=2.4}
    s.jt+=dt;s.ld+=dt;s.jw=damp(s.jw,flying?1:0,flying?20:15,dt);s.vn=damp(s.vn,flying?cl(vup/4.6,-1,1):0,18,dt);const jw=s.jw*(1-s.po),vn=s.vn,push=flying?win(s.jt,0,.03,.05,.13):0,hit=s.hit||0,lt=s.ld/(1+.7*hit),ldw=lt<.45?win(lt,0,.07,.11,.42):0,lds=ldw*(1+1.2*hit),tuck=ss(.26,.58,high)*jw;
    // ---- smoothed inputs and one-shot moments
    const raw=P.pose?0:P.speed||0,y0=s.yaw;s.yaw+=wrap(P.a-s.yaw)*(1-exp(-15*dt));s.turn=damp(s.turn,cl((s.yaw-y0)/e,-9,9),10,dt);
    const o0=s.sp;s.sp=damp(s.sp,raw,13,dt);s.acc=damp(s.acc,cl((s.sp-o0)/e,-24,24),10,dt);const yy=s.y;s.y=damp(s.y,P.y,15,dt);if(!first&&!flying)for(const r of ribs)for(const n of r.p){n.y+=(s.y-yy)*.8;n.py+=(s.y-yy)*.8}
    if(raw<.25){s.still+=dt;if(s.still>.1)s.arm=1}else s.still=0;if(raw>.7&&s.arm){s.arm=0;if(!P.sneak)s.go=0}
    if(s.sp>2.1)s.fast=1;if(s.fast&&raw<.6){s.fast=0;if(!P.pose&&!P.caught&&!flying)s.sk=0}if(raw>1.2&&s.sk<.6)s.sk=9;
    for(const k of['go','sk','st','toss','hug'])s[k]+=dt;
    const cn=P.carry||0;if(cn>s.cn&&s.cn>=0){s.hug=0;s.gk=P.kind=='f'||P.kind==null?'F':'V'}s.cn=cn;
    const D=(n,on,k)=>s[n]=damp(s[n],on?1:0,k,dt);D('sn',P.sneak&&!P.pose,9);D('po',P.pose,P.pose?11:9);D('li',P.reach,10);D('ch',P.cheer,8);D('ct',P.caught,9);D('tk',P.taking>0&&s.hug>1,12);s.car=damp(s.car,s.hug<.75?max(0,cn-1):cn,6,dt);
    const po=s.po,ct=s.ct,m=ss(.05,.7,s.sp)*(1-po)*(1-ct)*(1-jw),run=ss(1.0,2.9,s.sp)*(1-s.sn*.9),sn=s.sn*(1-po)*(1-ct),hug=s.hug<1.05?win(s.hug,0,.07,.62,.80):0,reach=max(s.tk,s.li)*(1-po),idle=(1-ss(.05,.7,s.sp))*(1-po)*(1-ct)*(1-s.ch)*(1-jw);
    const spin=(1-ss(.17,.40,s.go))*mv.spin*(1-sn)*(1-po)*(1-jw),skid=win(s.sk,0,.06,.26,.55)*mv.skid*(1-po)*(1-ct)*(1-jw);
    const sp=s.st,crouch=win(sp,0,.03,.05,.10),leap=sp>.07&&sp<.62?sin((sp-.07)/.55*PI):0,shock=win(sp,.02,.08,.75,1.15);
    // ---- gags when standing still, dance when the job is done
    clearX();const quiet=idle>.9&&sn<.2&&!reach&&!hug&&shock<.05&&!skid&&!P.listen&&!P.act&&ldw<=0;
    if(!quiet){s.g=null;s.gT=max(s.gT,1.4)}else if(!s.g){s.gT-=dt;if(s.gT<0)gesture()}
    if(s.g){const G=GAG[s.g];s.gp=s.gt;s.gt+=dt;const tt=s.gt;if(tt>=G.d){s.g=null;s.gT=1.8+Math.random()*2.6}else G.f(tt,C,a=>s.gp<a&&tt>=a)}
    if(P.cheer){s.win+=dt;const b=s.win*2.5;DANCE[C.dance](b,C);const w=s.ch;for(const n of['y','rx','pz','hr','hy','hp','sq','awL','awR','fwL','fwR','tongue'])X[n]*=w}else s.win=0;acting(P,dt,t);papers();bind(P,dt);
    // ---- gait
    const off=.5,L=lerp(mv.L[0]+mv.L[1]*s.sp,.36+.20*s.sp*(C.hip>.4?1.3:C.hip<.15?.75:1),sn)*fv.st*fv.sz,shuf=(1-m)*min(1,abs(s.turn)*.35)*(1-po)*(1-ct)*(1-jw);
    s.ph=fr(s.ph+(s.sp/L*(1-jw*.85)+shuf*2.4)*dt);s.sth+=dt*TAU*5.5;
    const lm=mv.limp?1:0,dL=lerp(lerp(mv.duty[0],mv.duty[1],run),.56,sn)-.06*lm*m,dR=dL+.13*lm*m;
    const c1=cos(s.ph*TAU),s1=sin(s.ph*TAU),c2=cos((s.ph-dL/2)*2*TAU),limp=lm*m*max(0,sin((s.ph+.02)*TAU))*(1-.5*run);
    // ---- its own way of doing all this
    const p=p_;p.t=t;p.s=s1*fv.am;p.c=c1*fv.am;p.ph=s.ph;p.wR=c1*fv.am;p.wL=-c1*fv.am;p.i=idle*(1-sn);p.w=m*(1-run)*(1-sn);p.r=m*run*(1-s.sn);p.n=sn;p.k=reach;p.z=shock;p.b=skid;p.bt=s.sk;p.h=fig?0:(1-exp(-s.car/3))*(1-po)*(1-ct)*(1-jw);p.j=jw;p.v=vn;p.l=ldw;way(C.id,p);
    // ---- hips, squash and stretch: small, slow and heavy
    const SP=STAT[C.id],br=sin(t*2.1),jump=leap*mv.leap,sink=mv.sink?mv.sink[0]*p.w+mv.sink[1]*p.r:0;
    let hy=C.hip-sink-c2*mv.bob*m-mv.snk[0]*sn-.012*limp+br*.003*idle+X.y+jump-.035*crouch-.018*skid*min(1,C.hip/.2)+.012*spin+(SP.y||.012)*po-.03*push-mv.land*lds;
    hy=lerp(hy,.045+C.hip*.12,ss(0,1,ct));hy+=hug>0?abs(sin(s.hug*26))*.010*hug:0;
    const vy=cl((hy-s.hyo)/e,-4,4);s.hyo=hy;
    const sq=S.sq.to(cl(vy*.03*mv.sq*(1-ct*.8),-.10,.10)+X.sq+Y.sq-.12*crouch+.16*leap-.05*skid+.04*spin-.02*limp-.10*push+.09*jw*max(0,vn)-1.7*mv.land*lds-.10*(hug>0?win(s.hug,.72,.78,.8,.95):0)+(1-ct)*br*.011*(1-po)*(1-m),dt),dfl=ss(0,1,S.ct.to(ct,dt));
    const sy=max(.25,(1+sq)*lerp(1,.44,dfl)*lerp(1,SP.sq||1,po)),sxz=1/sqrt(sy)*lerp(1,.94,dfl);B.torso.scale.set(sxz,sy,sxz);
    B.hips.position.set(-.04*skid-.02*spin+.02*run*m,first?hy:S.bob.to(hy,dt),s1*.014*m+Y.sw+X.rx*-.05);if(first)S.bob.x=hy;
    const hipYaw=c1*mv.yaw*m*(1-sn*.4)*fv.am,wob=C.weeble;
    // body leads a turn, everything else follows
    const roll=S.roll.to(s1*mv.roll*m*(1-sn*.5)*fv.am+X.rx+Y.rx+limp*.13+SP.x*po+fv.rx*(1-po)*(1-ct),dt),lean=S.lean.to(cl(s.turn*.024*(1+s.sp*.7)*mv.lean,-.32,.32)*(1-po)*(1-.6*jw),dt);
    const pit=mv.pit[1]*p.r+mv.pit[0]*p.w+cl(s.acc*.010,-.15,.15)*(1-po)*(wob?.3:1)+mv.snk[1]*sn+.08*s.tk-.16*hug+SP.p*po-.16*spin-.30*skid*mv.skp-X.pz-Y.pz-fv.pz*(1-po)-.10*shock+.20*dfl+.10*lds+.16*tuck+.04*(1-m)*(1-po)*(1-jw);
    const p1=S.pit.to(pit,dt),p2=S.pit2.to(pit,dt);
    B.hips.rotation.set(roll*(wob?.2:.55),hipYaw,0);B.torso.rotation.set(0,-hipYaw*.8+Y.ry*.4-cl(s.turn*.02,-.2,.2),-p1*.45);B.mid.rotation.set(roll*(wob?.05:.25)-(wob?0:s1*mv.roll*m*.5)+dfl*.25,-hipYaw*.7+Y.ry*.6-cl(s.turn*.035,-.3,.3)+po*.12,-p2*.62-dfl*.22);
    // weebles wobble: the whole body rocks on its round base
    let wx=0,wz=0;if(wob){const G=wob[2]*(1-po)*(1-ct);wx=S.wx.to(roll*.75,dt,s.az*G*.5+s.turn*s.sp*.9);wz=S.wz.to(-pit*.5,dt,s.fax*G);wx=cl(wx,-.8,.8);wz=cl(wz,-.85,.85);if(abs(S.wz.x)>.85)S.wz.v*=.5}
    s.lag=damp(s.lag,spin*.07,spin?30:11,dt);const cy=cos(s.yaw),sn_=sin(s.yaw),shk=X.mb||(shock?sin(t*70)*.006*shock:0);
    R.position.set(P.x-cy*s.lag,s.y+high,P.z-sn_*s.lag+shk);R.rotation.set(lean*.8+wx,-s.yaw-X.ry,wz);topple(R,s.yaw,X.fall,C.hip+C.top,C.rB(C.belly[1])*(X.fall<0?1+C.belly[0]*.8:.92));lift(R,s,P,C,dt,t);if(X.wet>.05)weep(s,B,g,pf,X.wet,dt,s.yaw);
    // ---- feet
    const fs=C.foot[0]/.24,tip=(mv.tip[0]*p.w+mv.tip[1]*p.r+mv.tip[2]*sn+(mv.tip[2]>.7?.5*mv.tip[2]*reach:0))*(1-jw),AF=AIRF[C.id],hold=(1-spin)*(1-skid)*(1-jw)*(1-po)*(1-dfl)*(up?0:1);
    for(const k of'LR'){const sd=k=='R'?1:-1,D=sd>0?dR:dL,ph=fr(s.ph-(sd>0?off:0)),lf=(lerp(mv.lift[0],mv.lift[1],run)*(1-sn)+mv.lift[2]*sn)*m+shuf*.04;flap(ph,D,D*L*m,lf*(lm&&sd>0?.5:1),cl(m+shuf*.4)*(1-sn*.5)*(1-.75*min(1,tip))*(C.hip<.13?.6:.8));
      const swing=ph>D;let fx=F.x+.01,fy=F.y,fp=F.p,ft=F.t,fz=sd*(C.hz*1.15*lerp(1,mv.wide,m)+.012*run*m),yw=-sd*(mv.wide>1.2?.36:.20-.1*run);
      if(tip>.01){fp=lerp(fp,-.55,min(1,tip));ft=lerp(ft,swing?.1:.5,min(1,tip));fy+=C.foot[0]*.15*tip}
      if(spin>0){const a=s.sth+(sd>0?PI:0);fx=lerp(fx,cos(a)*.12*fs+.02,spin);fy=lerp(fy,.06+sin(a)*.06,spin);fp=lerp(fp,-.2-sin(a+.6)*.6,spin);ft=lerp(ft,sin(a)*.5,spin)}
      if(skid>0){fx=lerp(fx,lerp(-.02,.15,ss(0,.25,s.sk))*(C.hip>.4?1.5:1)+(sd>0?.03:0),skid);fy=lerp(fy,.012,skid);fp=lerp(fp,.42*mv.skp,skid);ft=lerp(ft,.25,skid);yw-=sd*.2*skid}
      if(leap){fy+=jump*1.02;fp-=leap*.6;ft-=leap*.4;fz+=sd*.03*leap}
      if(jw>.01){const q=sd>0?0:4,dn=ss(.25,1,-vn)*.75,g=1-ss(.02,.12,high); // legs stretch at take-off, tuck, then reach for the floor
        fx=lerp(fx,lerp(AF[q],.03+sd*.02,dn),jw);fy=lerp(fy,lerp(AF[q+1],-.02,dn),jw);fp=lerp(fp,lerp(AF[q+2],.12,dn),jw);fz=lerp(fz,sd*C.hz*lerp(AF[q+3],1.25,dn),jw);ft=lerp(ft,-.3+.5*dn,jw);if(flying&&s.jt<.2)fy=lerp(fy,-high,g);
        if(tuck>.01){fx=lerp(fx,.13+sd*.03,tuck);fy=lerp(fy,max(.08,C.hip*.62)+sd*.015,tuck);fp=lerp(fp,.35,tuck);fz=lerp(fz,sd*C.hz*1.15,tuck)}}
      if(ldw>0){fz+=sd*.02*ldw;fx+=.03*ldw*(sd>0?1:-.4)}
      if(shuf<.3&&idle>.5&&X.y>0&&!X.fR&&!X.fL)fy+=X.y*.9;if(s.ch>.1&&X.y>0)fy+=max(0,X.y)*.8*s.ch;
      const xw=sd>0?X.fwR:X.fwL,xf=sd>0?X.fR:X.fL;if(xw&&xf){fx=lerp(fx,xf[0],xw);fy=lerp(fy,xf[1]-C.ank+.02,xw);fz=lerp(fz,xf[2],xw);fp=lerp(fp,xf[3],xw)}
      if(po){const q=sd>0?SP.fR:SP.fL;fx=lerp(fx,q[0]*fs,po);fy=lerp(fy,q[1],po);fp=lerp(fp,q[3],po);ft=lerp(ft,q[3]<0?.3:0,po);fz=lerp(fz,sd*(C.hz+.02)*q[2],po)}
      if(dfl>.01){fx=lerp(fx,.13*fs,dfl);fy=lerp(fy,0,dfl);fz=lerp(fz,sd*(C.hz+.12),dfl);fp=lerp(fp,.0,dfl);yw=lerp(yw,-sd*.7,dfl);ft=lerp(ft,0,dfl)}
      // a foot on the floor stays where it was put, whatever the body does; it is let go in the next swing
      {const O=s['o'+k],nx=P.x+fx*cy-fz*sn_,nz=P.z+fx*sn_+fz*cy,mx=.07+.22*(C.la+C.lb);if(first||back||hypot(nx-O[2],nz-O[3])>.4)O[0]=O[1]=0;else if(!swing||m<.05&&shuf<.05){O[0]-=nx-O[2];O[1]-=nz-O[3]}O[2]=nx;O[3]=nz;
        const g=exp(-dt*(swing&&(m>.05||shuf>.05)?16:m>.3?.8:5));O[0]*=g;O[1]*=g;const l=hypot(O[0],O[1]);if(l>mx){O[0]*=mx/l;O[1]*=mx/l}const h=hold*(1-(xw||0));fx+=(O[0]*cy+O[1]*sn_)*h;fz+=(-O[0]*sn_+O[1]*cy)*h;fy+=min(.03,l*.22)*(1-m)*h}
      const wf=up?0:cl(f(P.x+fx*cy-fz*sn_,P.z+fx*sn_+fz*cy)-s.y,-.2,.24);s['f'+k]=first?wf:damp(s['f'+k],wf,24,dt);
      _a.set(0,0,sd*C.hz).applyEuler(B.hips.rotation);const hx=B.hips.position.x+_a.x,hh=B.hips.position.y+_a.y+(dfl?.02:0),hz=B.hips.position.z+_a.z;
      leg2(B,k,hx,hh,hz,fx,fy+C.ank+s['f'+k],fz,fp,yw,C.la,C.lb,mv.stretch,-sd*(mv.knee||.15)*(.3+m*.7+(SP.fL[2]<0&&sd<0?1.6*po:0)));
      const T=S['t'+k];T.to(ft,dt);if(!swing&&T.x<-fp-.05&&m>.2){T.x=-fp-.05;T.v*=-.2}B['toe'+k].rotation.z=cl(T.x,-1.1,1.1);
      // slap
      if(m>.5&&s['w'+k]&&!swing&&run>.4&&!mv.flut){s.dust++;if(mv.crumbs){for(let i=0;i<2;i++)pf.add('crumb',P.x-cy*.18+(Math.random()-.5)*.2,s.y+C.hip+.12,P.z-sn_*.18+(Math.random()-.5)*.2,(Math.random()-.5)*.8,.9,(Math.random()-.5)*.8,.011+.009*Math.random(),1.5)}
        else if(s.dust%3==0)pf.add('dust',P.x+fz*-sn_,s.y+.03,P.z+fz*cy,-cy*.5,.25,-sn_*.5,.035,.4)}s['w'+k]=swing}
    if((spin>.5||skid>.6)&&(s.pt=(s.pt||0)+dt)>.045){s.pt=0;const d=skid>.5?1:-1;pf.add(mv.crumbs?'crumb':'dust',P.x+cy*.14*d+(Math.random()-.5)*.2,s.y+.04,P.z+sn_*.14*d+(Math.random()-.5)*.2,cy*d*1.4+(Math.random()-.5),.5+Math.random()*.5,sn_*d*1.4+(Math.random()-.5),mv.crumbs?.014:.034,.45)}
    if(ldw>0&&!s.pf0)for(let i=0,n=hit>.3?10:6;i<n;i++){const a=i*TAU/n+.5;pf.add(mv.crumbs?'crumb':'dust',P.x+cos(a)*.16,s.y+.03,P.z+sin(a)*.16,cos(a)*.9,mv.crumbs?1.1:.2,sin(a)*.9,mv.crumbs?.014:.034,mv.crumbs?1.1:.4)}s.pf0=ldw>0;
    if(X.puff)for(let i=0;i<9;i++)pf.add('crumb',P.x+cy*.25,s.y+C.hip+C.muz[0],P.z+sn_*.25,cy*(1+Math.random())+(Math.random()-.5)*1.4,.5+Math.random(),sn_*(1+Math.random())+(Math.random()-.5)*1.4,.010+.010*Math.random(),1.2);
    // ---- arms: q is swing, spread, twist, elbow, elbow-in
    const tos=s.toss<.45?sin(s.toss/.45*PI):0;
    for(const k of'LR'){const sd=k=='R'?1:-1,w=wg[k],A0=Y[k];for(let i=0;i<5;i++)q[i]=A0[i];q[1]+=br*.02*idle;
      mix(spin*.8,.5+sin(s.sth*.5+sd)*.8,.9,0,.6,0);
      if(s.li>.01)k=='R'?mix(s.li,1.5+sin(t*9)*.06,.0,0,.1+sin(t*9+1)*.12,.1):mix(s.li,.9,.5,0,1.3,.5);
      mix(hug,1.0,.30,0,1.05,.85);if(s.hug<1.1)mix(win(s.hug,.55,.68,.85,1.05),k=='R'?2.7:.8,.4,0,.9,.1);
      if(P.hold&&k=='L')mix(1-po,.35,.80,0,.75,.75);
      if(P.food&&k=='L')mix((1-po)*(1-jw*.6),.62,.30,0,.95,.20);if(P.rolls&&fig&&k=='L')mix(1-po,.10,.66,0,.2,.35);
      if(fig&&k=='L')mix(cl(s.car)*(1-po)*ss(.5,.9,s.hug),.10,.72,0,.2,.35);mixA(k=='L'?(P.hold?0:X.awL):X.awR,k=='L'?X.AL:X.AR);if(P.wave&&k=='R')mix(P.wave,.6,2.2+sin(t*9)*.15,0,0,-.25+sin(t*9)*.5);
      if(tos&&k=='R')mix(tos,s.toss<.16?-1.4:2.1,.4,0,.4,0);
      mixA(po,SP[k]);
      mix(dfl,.35,.55,0,.15,0);for(let i=0;i<5;i++)w[i].to(q[i],dt);
      const A=B['arm'+k],pull=1/lerp(1,sy,.6);A.scale.y=pull;A.rotation.set(-sd*w[1].x,sd*w[2].x,w[0].x);B['fa'+k].rotation.set(sd*w[4].x,0,w[3].x)}
    if(fig)hang(P,cl(s.fax*-.012,-.3,.3));
    // ---- head
    s.gl-=dt;if(s.gl<0){s.gl=mv.look[0]+Math.random()*mv.look[1];s.gy=(Math.random()*2-1)*(Math.random()<.65?mv.look[2]:.15);s.gpp=(Math.random()*2-1)*.16}
    const free=X.mute?0:1;let gy=s.gy*idle*free*(1-reach),gp=s.gpp*idle*free,gr=0;
    const shifty=sn>.3?(sin(t*2.3)>0?1:-1):0;if(sn>.3)gy=shifty*.42*sn*(1-reach);
    if(threat&&!s.cw&&po<.5&&!reach&&!P.cheer&&!P.caught&&!s.g){const a=wrap(atan2(threat.z-P.z,threat.x-P.x)-s.yaw);gy=lerp(gy,cl(a,-1.1,1.1),run>.5?.3:.7)}
    gy+=cl(s.turn*.11,-.6,.6)+X.hy+Y.hy;gp+=X.hp+Y.hp+.08*skid;gr+=X.hr+Y.hr+fv.hr*idle-s1*mv.roll*.8*m*(1-sn*.6)*fv.am;
    if(s.li>.01){gp=lerp(gp,-.08,s.li);gr=lerp(gr,.45,s.li);gy*=1-.7*s.li}if(hug){gp=lerp(gp,.16,hug);gr=lerp(gr,sin(s.hug*22)*.28,hug)}
    gy=lerp(gy,SP.h[0],po);gp=lerp(gp,SP.h[1],po);gr=lerp(gr,SP.h[2],po);gp=lerp(gp,.1,shock);gp=lerp(gp,-.30,dfl);gr=lerp(gr,.62,dfl);gy=lerp(gy,.2,dfl);
    const HY=S.hy.to(gy,dt),HP=S.hp.to(gp,dt),HR=S.hr.to(gr,dt),lev=(p1*.45+p2*.62)*.82*(1-dfl);
    B.mid.rotation.y-=HY*.3;B.head.rotation.set(HR,-HY*.7,HP+lev+cl(-sq*.3,-.1,.1)-(wob?wz*.6:0));
    // ---- how the head is being thrown about: this drives ears, eyes and tail
    R.updateMatrix();for(const n of['hips','torso','mid','head'])B[n].updateMatrix();mT.multiplyMatrices(R.matrix,B.hips.matrix).multiply(B.torso.matrix);mM.multiplyMatrices(mT,B.mid.matrix);mH.multiplyMatrices(mM,B.head.matrix);
    v.set(0,C.top-C.j[1],0).applyMatrix4(mH);if(first||back){s.hx=v.x;s.hy=v.y;s.hz=v.z;s.vx=s.vy=s.vz=0}
    const nvx=damp(s.vx,(v.x-s.hx)/e,28,dt),nvy=damp(s.vy,(v.y-s.hy)/e,28,dt),nvz=damp(s.vz,(v.z-s.hz)/e,28,dt),wax=cl((nvx-s.vx)/e,-45,45),wup=cl((nvy-s.vy)/e,-45,45)*(1-.55*max(jw,ldw)),waz=cl((nvz-s.vz)/e,-45,45);
    s.vx=nvx;s.vy=nvy;s.vz=nvz;s.hx=v.x;s.hy=v.y;s.hz=v.z;s.fax=wax*cy+waz*sn_;s.az=-wax*sn_+waz*cy;s.ay=wup;const ax=s.fax*(1-po),ay=wup*(1-po),az=s.az*(1-po);
    // ---- ears
    s.fp=damp(s.fp||0,C.flop&&s.still>.12&&!shock&&jw<.1?1:0,2.6,dt);
    const fl=mv.flut?sin(t*(X.flut?34:26))*(run*m*.25+(X.flut||0)+.5*jw)*.4:0,esn=sn*(mv.earSn==null?1:mv.earSn),flo=jw*ss(-.1,-.8,vn);
    for(const k of'LR'){const sd=k=='R'?1:-1,E=C.ears[k],n=E.names.length,rz=E.rest[0],rx=E.rest[1],kk=k=='R'?X.kR:X.kL,bd=k=='R'?X.bendR:X.bendL;
      for(let i=0;i<n;i++){const u=i/(n-1);let z=rz[i]||0,x=rx[i]||0;const blowback=m*run*(1-(E.wafer?.7:0));
        z=lerp(z,z*.35+(i?.10:.30),blowback*.85);x=lerp(x,x*.7+sd*.05,blowback*.6);z-=skid*(i?.16:.45);
        z=lerp(z,i==0?1.15:i==1?.75:.12,esn*(E.wafer?.55:1));x=lerp(x,sd*.10,esn*.8);z=lerp(z,z*.4,flo*.8);x+=sd*(i?.04:.14)*flo;
        z=lerp(z,sin(t*46+i+sd)*.05,shock);x=lerp(x,sd*(i?0:.10),shock);
        if(C.flop==k)z+=s.fp*[.04,.10,.55,.95,.55][i];if(X.ear)z+=X.ear*(P.act?s.aw:1)*(i?.10:.22);if(s.cw){z=lerp(z,DROOP[i]+.05*sin(t*3+i),s.cw);x*=1-.6*s.cw}[z,x]=earPose(SP,i,sd,po,z,x);z=lerp(z,i==0?-1.0:-.42,dfl);x=lerp(x,sd*(i?.15:.7),dfl);
        if(P.listen&&sd>0){z=lerp(z,i?-.12:-.5,s.li)}z+=bd*(i==0?.6:.5);x+=(X.earX&&sd>0?X.earX*(i?.2:.6):0)+X.flap*sd*(i?.22:.62)+(mv.limp&&sd>0?-(roll-Y.rx)*1.3*(i?.2:1):0)+sd*fl*(i==0?1:.35);
        ez[i]=z;exx[i]=x}
      if(kk)EC[k].kick(kk,sd*kk*.12);EC[k].step(ez,exx,ax,ay,az+s.turn*-1.6,dt,1+2.2*shock+3*po+.6*(X.flut||0),first);
      const st=1+.10*leap+.06*shock+cl(sq*.3,-.06,.08);B[E.names[0]].scale.set(1/sqrt(st),st/lerp(1,sy,.75),1/sqrt(st))}
    // ---- eyes: loose pupils that rattle in their sockets
    s.blink-=dt;if(s.blink<(C.lidC?-.55:-.12))s.blink=2+Math.random()*3.5;const lo=(X.lid!=null?X.lid:lerp(1.0,.5,sn)-.25*s.li-.15*s.tk+.25*jw)+(C.lidO||0),_=0;let lidT=s.blink<0&&!s.g&&!shock?-1.4:lerp(lerp(lo,1.25,shock),-.35,dfl);const lazy=C.lidC?1:0;if(lazy)lidT=s.blink<0&&!s.g&&!shock?-1.0:lerp(lerp(lerp(lo-.42*ss(2,9,s.still)*idle,.45,shock),-.35,dfl),-.6,po);s.lid=damp(s.lid,lidT,lazy?(s.blink<0?9:5):s.blink<0?48:20,dt);
    const es=S.ey.to(X.eye+.45*shock-.0*dfl+.06*hug,dt);
    for(const k of'LR'){const sd=k=='R'?1:-1,E=ey[k],kind=C.eyes[k][4],lk=X.look||[0,0],loose=kind?0:1;let tu=lk[0]+cl(gy-HY,-.4,.4)+(sn>.3?shifty*.34*sn:0),tv=lk[1]+(hug?.1:0)-.05;
      if(dfl>.3){tu=sd*.3;tv=-.35}if(shock>.1){tu=sin(t*31+sd)*.12;tv=0}if(po>.5){tu=k=='L'?sin(t*1.25)*.40:0;tv=k=='L'?.04*sin(t*3):0}
      const kq=E.k*lerp(1,.6,m*run*loose),h=dt/2,G=E.g*loose*(1-po)*2.2;for(let i=0;i<2;i++){E.a+=((tu-E.u)*kq-E.a*E.c-az*G)*h;E.b+=((tv-E.v)*kq-E.b*E.c-(ay*.6+4*loose*m)*G)*h;E.u+=E.a*h;E.v+=E.b*h;const r=hypot(E.u,E.v);if(r>E.m){const nx=E.u/r,ny=E.v/r,d=E.a*nx+E.b*ny;E.u=nx*E.m;E.v=ny*E.m;if(d>0){E.a-=1.65*d*nx;E.b-=1.65*d*ny}}}
      const lim=loose?1:.45;B['pup'+k].rotation.set(0,-E.u*lim,E.v*lim);const ps=loose?1-.45*shock:1;if(loose){B['pup'+k].rotation.y+=sd*.12}
      const yo=sq*(sd>0?.5:-.4)*.1;B['eye'+k].scale.set(es,es*(1+yo),es);B['lid'+k].rotation.set(sd*(.10+.18*sn),0,s.lid);if(lazy){s['z'+k]=damp(s['z'+k]==null?s.lid:s['z'+k],s.lid,sd>0?6:14,dt);B['lid'+k].rotation.z=s['z'+k]-(sd<0?.16:0)}}
    if(B.zed)zed(B.zed,X.zz,t)
    if(B.antL)for(const k of'LR'){const sd=k=='R'?1:-1;B['ant'+k].rotation.set(sd*(.25*shock-.25*sn+.1*sin(t*3+sd)),0,EC[k].z[1]*.6+.1*sin(t*4.3+sd)+.35*shock-.4*dfl)}
    if(B.wgL){const o=S.wo.to(lerp(lerp(cl(Y.wo+(X.wo||0)),SP.wo||0,po),.12,dfl)+(X.flut||0)*.8,dt,-ay*.25),fw=(Y.wf*(1-po)+(X.flut||0)*.25)*sin(t*31);for(const k of'LR')wing(B['wg'+k],k=='R'?1:-1,o,fw)}
    if(B.fringe){B.fringe.rotation.set(S.frx.to(0,dt,-az*.8),0,S.frz.to((X.fr||0)*1.0+.25*run*m+shock*.8,dt,ax*.5+ay*.5))}
    // ---- tongue, cheeks
    const tg=S.ton.to(max(sn*.9,reach*.95,X.tongue,spin*.8,dfl,hug*.0),dt);B.tong.scale.set(max(.001,tg*(1+.12*sin(t*13)*(1-dfl))),1,max(.2,min(1,tg+.2)));B.tong.rotation.set(0,-.3,-.1-.5*dfl+.15*sin(t*7)*tg);
    const ck=1+S.ck.to(X.cheek+Y.ck*(1-po)+.12*hug-.1*dfl+cl(-sq*.5,-.08,.1),dt);for(const k of'LR')B['ch'+k].scale.set(ck,ck,ck);
    // ---- tail: a heavy ball on a spring
    const G=.0028,tb=C.tail;B.pom.position.set(tb[0]+cl(S.px.to(0,dt,-ax*G*55),-.07,.05),tb[1]+cl(S.py.to(0,dt,-ay*G*55),-.09,.10),cl(S.pz.to(0,dt,-(az+s.turn*2)*G*55),-.09,.09));const pq=S.ps.to(cl(ay*-.003,-.1,.1),dt)+shock*.35;B.pom.scale.set(1+shock*.3-pq*.4+.0,(1+pq)/lerp(1,sy,.8),(1-pq*.5+shock*.4)/lerp(1,sxz,.5));
    B.pom.rotation.set(sin(t*17)*.25*(s.g||idle<.5||jw>.1?0:.12*max(0,sin(t*.9)))+S.pz.x*3,-S.pz.x*4,S.py.x*4);
    // ---- sack
    const ks=(.80+.36*(1-exp(-s.car/3.2)))*C.sack,land=s.hug<1.05?win(s.hug,.76,.80,.82,.98):0,sb=S.ss.to(cl(-ay*.002,-.06,.06)+land*-.16,dt);
    B.sack.scale.set(ks*(1-sb*.5),ks*(1+sb),ks*(1-sb*.5));B.sack.rotation.set(S.sx.to(cl(s.turn*.05,-.45,.45)-s1*.12*m,dt,-az*.16),0,S.sz.to(p1*.45+p2*.55-.03-(wob?wz:0),dt,ax*.14));B.peek.scale.setScalar(max(.001,cl(s.car)));
    // ---- the piece just taken: hugged, shimmied, tossed over the shoulder
    for(const k of['F','V']){const b=B['gi'+k];if(s.hug<.82&&s.gk==k){const h=s.hug,w=ss(.52,.80,h),r0=C.surf(0,C.j[0]+.08)[0]+.045,y=C.neck-.10-C.j[0];b.scale.setScalar(ss(0,.10,h)*(1-ss(.72,.82,h)*.5));b.position.set(lerp(r0,-.24,w),y+.10*(1-w)*0+sin(w*PI)*.42+w*.04,.06*w+sin(h*24)*.03*(1-w));b.rotation.set(sin(h*24)*.2,0,w*2.5+.12)}else b.scale.setScalar(.0001)}
    if(fig)parcel(P,dt);
    // ---- marble, ribbons, contact shadow
    mt.u.uStone.value=ss(0,1,cl(po*1.06-.02));mt.u.uBase.value=s.y+high+g.matrixWorld.elements[13];mt.thin.opacity=lerp(.62,1,po);
    if(first||po<.75){const c0=cols[0],c1_=cols[1],c2_=cols[2],r1=C.rB(C.j[0]);v.set(0,C.j[0]*.9,0).applyMatrix4(mT);c0[0]=v.x;c0[1]=v.y;c0[2]=v.z;c0[3]=C.surf(PI,C.belly[1])[0]*-sxz+.012;c0[4]=.72;v.set(0,C.top-C.j[1]-.2,0).applyMatrix4(mH);c1_[0]=v.x;c1_[1]=v.y;c1_[2]=v.z;c1_[3]=C.rB(C.top-.2)+.01;c1_[4]=.8;
      v.copy(B.sack.position);v.x-=.115*ks;v.y-=.17*ks;v.applyMatrix4(mM);c2_[0]=v.x;c2_[1]=v.y;c2_[2]=v.z;c2_[3]=.165*ks;c2_[4]=1;const flr=(up?P.y:f(P.x-cy*.3,P.z-sn_*.3))+.015;
      for(const r of ribs){const M_=r.o.bone=='mid'?mM:mT;if(first||back)r.reset(M_,s.yaw);for(let i=first?30:back?6:1;i--;)r.sim(M_,first?1/60:dt,t,s.yaw+X.ry,s.sp,flr,cols)}}
    for(const r of ribs)r.draw(sP,sN,s.yaw+X.ry,t);sg.attributes.position.needsUpdate=sg.attributes.normal.needsUpdate=true;
    setBlob(bl,up?()=>P.y:f,P.x-cy*s.lag,P.z-sn_*s.lag,(C.rB(C.belly[1])+.10)*(1+.25*dfl+.5*abs(X.fall)),1/(1+1.3*(jump+high)+6*(s.cw||0)));
    pf.step(dt,up?P.y:fc);irons();s.init=1}
  let tp=null;const papers=()=>{const on=!!fig&&s.an=='wrapped'&&(s.aw||0)>.25;if(on&&!tp){tp=new T.SkinnedMesh(paper(id),mt.skin);tp.castShadow=true;R.add(tp);tp.bind(rig.mesh.skeleton,new T.Matrix4())}
    if(tp&&tp.visible!=on){tp.visible=on;if(!on)for(let i=0;i<14;i++)pf.add('fluff2',s.lxx+(Math.random()-.5)*.3,s.y+C.hip+.4*Math.random(),s.lzz+(Math.random()-.5)*.3,(Math.random()-.5)*3,1+Math.random()*1.5,(Math.random()-.5)*3,.030,.8)}};
  /* handcuffs: a bracelet on each wrist, a chain between them however the arms are, and the paws kept together */
  let cf=null;const bind=(P,dt)=>{s.cf=damp(s.cf||0,P.cuffs?1:0,P.cuffs?14:20,dt||.02);const k=s.cf;if(k<.02||FEEL.test(P.act))return;const L=X.awL&&X.AL||[.95,0,0,.7,.7],r=X.awR&&X.AR||L,q=[(L[0]+r[0])/2,.03,0,max(L[3],r[3]),max(.75,L[4],r[4])];X.AL=li(L,q,k);X.AR=li(r,q,k);X.awL=max(X.awL,k);X.awR=max(X.awR,k)};
  const irons=()=>{const on=s.cf>.3;if(!on){if(cf&&cf[2].visible)for(const m of cf)m.visible=false;return}
    if(!cf){const K=iron();cf=[new T.Mesh(K.ring,K.m),new T.Mesh(K.ring,K.m),new T.InstancedMesh(K.link,K.m,LINKS)];cf[2].frustumCulled=false;for(const i of[0,1]){const m=cf[i],z=C.arm[2]*1.5;m.scale.set(z,z,z);m.position.y=-C.arm[1]*.86;B[i?'faR':'faL'].add(m)}g.add(cf[2])}
    for(const m of cf)m.visible=true;for(const i of[0,1]){cf[i].updateWorldMatrix(true,false);g.worldToLocal((i?v:_a).setFromMatrixPosition(cf[i].matrixWorld))}
    // the chain goes round the front of the belly, not through it
    _fw.setFromMatrixColumn(B.mid.matrixWorld,0).normalize();const c=g.worldToLocal(_v1.setFromMatrixPosition(B.mid.matrixWorld)),bow=max(.02,C.fx(C.belly[1],0)*(1+C.belly[0])+.045-((_a.x+v.x)/2-c.x)*_fw.x-((_a.y+v.y)/2-c.y)*_fw.y-((_a.z+v.z)/2-c.z)*_fw.z);v.sub(_a);
    const at=(u,o)=>{const b=bow*sqrt(max(0,1-(2*u-1)**2));return o.set(_a.x+v.x*u+_fw.x*b,_a.y+v.y*u+_fw.y*b,_a.z+v.z*u+_fw.z*b)};
    for(let i=0;i<LINKS;i++){const u=.5-.5*cos(PI*(i+.5)/LINKS);at(u,_lk.position);at(min(1,u+.03),_v1).sub(_lk.position).normalize();_lk.quaternion.setFromUnitVectors(XX,_v1);_lk.rotateX(i%2*PI/2);_lk.updateMatrix();cf[2].setMatrixAt(i,_lk.matrix)}cf[2].instanceMatrix.needsUpdate=true};
  /* what visitors do: gaze, sit, chat, inspect, whistle. Fades in and out */
  function acting(P,dt,t){const a=ACT[P.act]?P.act:null;if(!a&&!P.food&&!P.rolls&&(s.aw||0)<.01){if(s.hd!==0){for(const n of HOLD)holdW[n]=0;tools(P);s.hd=0}s.aw=s.wg=0;return}s.hd=1;s.wg=damp(s.wg||0,a=='carried'?cl(+P.wig||0):0,8,dt);if(s.wg<.003)s.wg=0;if(a&&(a!=s.an||s.aw<.05)){s.an=a;s.at=0}if(a||s.an!='dance')s.at+=dt;s.aw=damp(s.aw||0,a?1:0,a?8:10,dt);const w=s.aw;for(const n of HOLD)holdW[n]=0;if(P.food)holdW.hBg=1;if(P.rolls)for(let i=0;i<min(3,P.rolls);i++)holdW['ro'+i]=1;if(w<.01||!s.an){tools(P);return}ACT[s.an](t,C,s.at,s.an=='carried'?s.wg:0);if(!a)X.ry=wrap(X.ry);if(HAS[s.an])holdW[HAS[s.an]]=ss(.35,.8,w);tools(P);for(const n of['y','rx','ry','pz','hr','hy','hp','sq','awL','awR','fwL','fwR','cheek','tongue','flap','wo','fall','wet'])X[n]*=w;if(X.lid!=null)X.lid=lerp(1,X.lid,w)}
  function tools(P){for(const n of HOLD)B[n].scale.setScalar(max(.0001,holdW[n]*(HSZ[n]||1)));B.hPh.rotation.y=PI;B.hKn.rotation.z=PI*.92;if(fig&&P.rolls){const a=-1.72,y=C.arm[0]-.10,q=C.surf(a,y,.04);B.ro0.position.set(q[0],y-C.j[0],q[2]);B.ro0.rotation.set(-1.15,-.25,.1)}}
  // bags hang straight down whatever the arm is doing
  const hq=new T.Quaternion(),hang=(P,tilt)=>{hq.copy(B.armL.quaternion).multiply(B.faL.quaternion);if(hq.invert)hq.invert();else hq.inverse();B.hang.quaternion.copy(hq);B.hang.rotateZ(tilt);B.hBg.quaternion.copy(B.hang.quaternion)};
  function parcel(P,dt){const b=B.giF,on=cl(s.car);B.giV.scale.setScalar(.0001);if(on<.02){b.scale.setScalar(.0001);return}
    const w=ss(.55,.85,s.hug),a=-1.72,y=C.arm[0]-.15,q=C.surf(a,y,.05),r0=C.surf(0,y)[0]+.07;b.scale.setScalar(ss(0,.4,on));b.position.set(lerp(r0,q[0],w),y-C.j[0]+sin(w*PI)*.05,lerp(0,q[2],w));b.rotation.set(0,-a*w,.06)}
  /* the cheap version: the same rig, posed straight from the state. No springs, ribbons, gags or rattling */
  function far(P,dt,t){dt=cl(dt||0,0,.1);t=t*fv.tm+fig.ph;const f=(x,z)=>s.y,hi=max(0,+P.air||0),drop=s.init&&s.fly&&hi>.012&&abs(P.y-s.py+hi-s.air)<.9?P.y-s.py:0;if(!s.init||hypot(P.x-s.lxx,P.z-s.lzz)>1.5||abs(P.y-s.y-drop)>1.6){if(!s.init){fresh();s.ph=Math.random()}s.yaw=P.a;s.y=P.y;s.cn=P.carry||0;s.car=s.cn;s.init=1}
    s.lxx=P.x;s.lzz=P.z;s.yaw+=wrap(P.a-s.yaw)*(1-exp(-12*dt));s.y=damp(s.y+drop,P.y,15,dt);s.py=P.y;s.sp=damp(s.sp,P.pose?0:P.speed||0,11,dt);s.cn=P.carry||0;s.car=damp(s.car,s.cn,6,dt);s.hug=9;
    const high=hi,fly=high>.012;if(fly)s.pk=max(s.fly?s.pk||0:0,high);if(!fly&&s.fly){s.ld=0;s.hit=ss(.6,1.9,s.pk||0)}s.fly=fly;s.ld+=dt;s.jw=damp(s.jw,fly?1:0,fly?20:15,dt);s.vn=damp(s.vn,fly?cl((P.vy==null||P.vy!==P.vy?(high-s.air+drop)/max(dt,1e-3):P.vy)/4.6,-1,1):0,18,dt);s.air=high;
    const D=(n,on,k)=>s[n]=damp(s[n],on?1:0,k,dt);D('sn',P.sneak&&!P.pose,9);D('po',P.pose,11);D('ct',P.caught,8);D('ch',P.cheer,8);D('tk',P.taking>0,10);
    clearX();if(P.cheer){s.win+=dt;DANCE[C.dance](s.win*2.5,C);for(const n of['y','rx','pz','hr','hy','hp','sq','awL','awR','fwL','fwR'])X[n]*=s.ch}else s.win=0;acting(P,dt,t);papers();bind(P,dt);
    const{po,ct}=s,jw=s.jw*(1-po),hit=s.hit||0,lt=s.ld/(1+.7*hit),ldw=lt<.45?win(lt,0,.07,.11,.42):0,lds=ldw*(1+1.2*hit),tuck=ss(.26,.58,high)*jw,m=ss(.05,.7,s.sp)*(1-po)*(1-ct)*(1-jw),run=ss(1,2.9,s.sp)*(1-s.sn*.9),sn=s.sn*(1-po)*(1-ct),L=(mv.L[0]+mv.L[1]*s.sp)*fv.st*fv.sz,du=lerp(mv.duty[0],mv.duty[1],run);s.ph=fr(s.ph+s.sp/L*(1-jw*.85)*dt);
    const c1=cos(s.ph*TAU),s1=sin(s.ph*TAU),c2=cos((s.ph-du/2)*2*TAU),br=sin(t*2.1),wob=C.weeble,SP=STAT[C.id],p=p_;
    p.t=t;p.s=s1*fv.am;p.c=c1*fv.am;p.ph=s.ph;p.wR=c1*fv.am;p.wL=-c1*fv.am;p.i=(1-ss(.05,.7,s.sp))*(1-po)*(1-ct)*(1-s.ch)*(1-jw)*(1-sn);p.w=m*(1-run)*(1-sn);p.r=m*run*(1-s.sn);p.n=sn;p.k=s.tk*(1-po);p.z=p.b=p.bt=p.h=0;p.j=jw;p.v=s.vn;p.l=ldw;way(C.id,p);
    const sy=(1+X.sq+Y.sq-1.4*mv.land*lds)*lerp(1,.44,ct)*lerp(1,SP.sq||1,po),sx=1/sqrt(sy),sink=mv.sink?mv.sink[0]*p.w+mv.sink[1]*p.r:0,tip=(mv.tip[0]*p.w+mv.tip[1]*p.r+mv.tip[2]*sn)*(1-jw);
    B.torso.scale.set(sx,sy,sx);B.hips.position.set(0,lerp(C.hip-sink-c2*mv.bob*m-mv.snk[0]*sn-mv.land*lds+X.y+(SP.y||0)*po+br*.003,.045+C.hip*.12,ct),s1*.014*m+Y.sw);const roll=s1*mv.roll*m*(1-sn*.5)*fv.am+X.rx+Y.rx+SP.x*po+fv.rx*(1-po)*(1-ct),pit=mv.pit[1]*p.r+mv.pit[0]*p.w+mv.snk[1]*sn+SP.p*po-X.pz-Y.pz-fv.pz*(1-po)+.2*ct+.08*s.tk;
    B.hips.rotation.set(roll*(wob?.2:.55),c1*mv.yaw*m*fv.am,0);B.torso.rotation.set(0,-c1*mv.yaw*.8*m*fv.am+Y.ry*.4,-pit*.45);B.mid.rotation.set(roll*.25-(wob?0:s1*mv.roll*m*.5),Y.ry*.6+(SP.sq?0:po*.12),-pit*.6);R.position.set(P.x,s.y+high,P.z);R.rotation.set(wob?roll*.75:0,-s.yaw-X.ry,0);topple(R,s.yaw,X.fall,C.hip+C.top,C.rB(C.belly[1])*(X.fall<0?1+C.belly[0]*.8:.92));lift(R,s,P,C,dt,t);if(X.wet>.05)weep(s,B,g,pf,X.wet,dt,s.yaw);pf.step(dt,P.y);
    for(const k of'LR'){const sd=k=='R'?1:-1,ph=fr(s.ph-(sd>0?.5:0)),q0=sd>0?0:4,AF=AIRF[C.id];flap(ph,du,du*L*m,(lerp(mv.lift[0],mv.lift[1],run)*(1-sn)+sn*mv.lift[2])*m,m*(1-.75*min(1,tip))*(C.hip<.13?.6:.8));let fx=F.x+.01,fy=F.y+C.foot[0]*.15*tip,fp=lerp(F.p,-.55,min(1,tip)),fz=sd*C.hz*1.15*lerp(1,mv.wide,m),yw=-sd*.2;const xw=sd>0?X.fwR:X.fwL,xf=sd>0?X.fR:X.fL;if(s.ch>.1&&X.y>0)fy+=X.y*.8*s.ch;else if(X.y>0)fy+=X.y*.9;
      if(jw>.01){const dn=ss(.25,1,-s.vn)*.75;fx=lerp(fx,lerp(AF[q0],.03,dn),jw);fy=lerp(fy,lerp(AF[q0+1],-.02,dn),jw);fp=lerp(fp,lerp(AF[q0+2],.12,dn),jw);fz=lerp(fz,sd*C.hz*AF[q0+3],jw);if(tuck>.01){fx=lerp(fx,.13+sd*.03,tuck);fy=lerp(fy,max(.08,C.hip*.62),tuck);fp=lerp(fp,.35,tuck)}}
      if(xw&&xf){fx=lerp(fx,xf[0],xw);fy=lerp(fy,xf[1]-C.ank+.02,xw);fz=lerp(fz,xf[2],xw);fp=lerp(fp,xf[3],xw)}if(po){const e=sd>0?SP.fR:SP.fL;fx=lerp(fx,e[0],po);fy=lerp(fy,e[1],po);fp=lerp(fp,e[3],po);fz=lerp(fz,sd*(C.hz+.02)*e[2],po)}if(ct>.01){fx=lerp(fx,.12,ct);fz=lerp(fz,sd*(C.hz+.12),ct);yw=lerp(yw,-sd*.7,ct)}
      _a.set(0,0,sd*C.hz).applyEuler(B.hips.rotation).add(B.hips.position);leg2(B,k,_a.x,_a.y,_a.z,fx,fy+C.ank,fz,fp,yw,C.la,C.lb,mv.stretch,-sd*.15);B['toe'+k].rotation.z=.4*min(1,tip);
      const A0=Y[k];for(let i=0;i<5;i++)q[i]=A0[i];if(sd<0){mix(cl(s.car)*(1-po),.10,.72,0,.2,.35);if(P.food)mix(1-po,.62,.30,0,.95,.20);if(P.rolls)mix(1-po,.10,.66,0,.2,.35)}mixA(sd>0?X.awR:X.awL,sd>0?X.AR:X.AL);mixA(po,SP[k]);mix(ct,.35,.55,0,.15,0);
      for(let i=0;i<5;i++){wg[k][i].x=q[i];wg[k][i].v=0}const A=B['arm'+k];A.scale.y=1;A.rotation.set(-sd*q[1],sd*q[2],q[0]);B['fa'+k].rotation.set(sd*q[4],0,q[3]);
      const E=C.ears[k],n=E.names.length,esn=sn*(mv.earSn==null?1:mv.earSn);B[E.names[0]].scale.set(1,1,1);for(let i=0;i<n;i++){let z=E.rest[0][i]||0,x=E.rest[1][i]||0;z=lerp(z,z*.35+(i?.10:.30),run*m*.85)+(i?.08:.03)*sin((s.ph*2-i*.12)*TAU)*m;z=lerp(z,i==0?1.15:i==1?.75:.12,esn);if(X.ear)z+=X.ear*(s.aw||0)*(i?.10:.22);x+=X.flap*sd*(i?.22:.62);if(s.cw){z=lerp(z,DROOP[i],s.cw);x*=1-.6*s.cw}[z,x]=earPose(SP,i,sd,po,z,x);z=lerp(z,i==0?-1:-.42,ct);EC[k].z[i]=z;EC[k].x[i]=x;EC[k].vz[i]=EC[k].vx[i]=0;B[E.names[i]].rotation.set(x,0,z)}
      B['eye'+k].scale.set(1,1,1);B['lid'+k].rotation.set(0,0,lerp(X.lid!=null&&FEEL.test(s.an)?X.lid:1,-.35,ct)+(C.lidO||0)-(SP.sq?1.2*po:0));B['pup'+k].rotation.set(0,sd*.12,0);B['ch'+k].scale.setScalar(1+Y.ck*.8)}
    hang(P,.12*s1*m);if(B.zed)zed(B.zed,0);
    if(B.wgL)for(const k of'LR')wing(B['wg'+k],k=='R'?1:-1,lerp(lerp(cl(Y.wo+(X.wo||0)),SP.wo||0,po),.12,ct),Y.wf*(1-po)*sin(t*31));
    B.head.rotation.set(lerp(lerp(X.hr+Y.hr+fv.hr*(1-m)-roll*.7,SP.h[2],po),.62,ct),-lerp(X.hy+Y.hy+sin(t*.5)*.25*(1-m),SP.h[0],po),lerp(X.hp+Y.hp,SP.h[1],po)+pit*.85);B.tong.scale.set(.001,1,.2);B.pom.scale.set(1,1,1);B.pom.position.set(C.tail[0],C.tail[1],0);B.pom.rotation.set(0,s1*.12*m,0);
    parcel(P,dt);mt.u.uStone.value=ss(0,1,cl(po*1.06-.02));mt.u.uBase.value=s.y+high+g.matrixWorld.elements[13];setBlob(bl,f,P.x,P.z,(C.rB(C.belly[1])+.10)*(1+.25*ct+.5*abs(X.fall)),1/(1+1.3*high+6*(s.cw||0)));irons()}
  let near=true;function detail(n){if(n==near)return;near=n;if(!n&&!loG){build(id,'lo');loG=rest(stack(fuse(dress(id,fig.out,LO),C.lo.geo),fuse(dress(id,fig.out,XLO),C.xlo.geo)))}
    rig.mesh.geometry=n?C.vis.geo:loG;acc.visible=n;if(rig.thin)rig.thin.visible=n;scarf.visible=n&&nr>0;rig.mesh.userData.k=0;pf.mesh.visible=false;if(n){for(const j in S)S[j].v=0;s.snap=1;s.hug=s.st=s.go=s.sk=s.ld=s.jt=9;s.acc=0;s.oL[0]=s.oL[1]=s.oR[0]=s.oR[1]=0}}
  function gesture(n){s.g=n&&GAG[n]?n:C.gags[s.gn++%C.gags.length];s.gt=s.gp=0}
  return{group:g,b:B,sync,far,detail,mesh:rig.mesh,shade(on){rig.mesh.castShadow=on;if(acc)acc.castShadow=on;if(tp)tp.castShadow=on},gesture,C,startle(){if(s.st>1.2){s.st=0;for(let i=0;i<9;i++)pf.add(i%2?'fluff':'fluff2',s.lxx,s.y+C.hip+.4,s.lzz,(Math.random()-.5)*4,1+Math.random()*2,(Math.random()-.5)*4,.022,.9)}},toss(){s.toss=0},
    dispose(){rig.free();if(acc)acc.geometry.dispose();if(cf)cf[2].dispose();if(loG)loG.dispose();sg.dispose();pf.dispose();mt.skin.dispose();mt.cloth.dispose();mt.thin.dispose()}}}
let guardMat;const gm=()=>guardMat||(guardMat=mats());
const C_PAT=new T.Color('#ffe88a'),C_SUS=new T.Color('#ff8412'),C_CH=new T.Color('#ff1f3d'),C_EYE=new T.Color('#58c4ff'),L_WARM=new T.Color('#ffc861');


/* ================= THE SERGEANTS: elderly hares ================= */
const HH=.42,HA=.19,HB=.19,HK=.05,KA=PI-.62;const hares=[];
const FUR=[['#a98f78','#e9dac4','#fbf6ea'],['#8f949f','#d9dde2','#ffffff'],['#c29a6a','#f0d9b4','#fff6e0']];
function hareDef(n){if(hares[n])return hares[n];const D=hares[n]=hareCut(n,null),a=hareCut(n,LO),b=hareCut(n,XLO);D.geo=stack(D.geo,stack(a.geo,b.geo));return D}
function hareCut(n,tier){const q0=LQ;LQ=tier?tier[0]:FULL;
  const D=new Def(),[F1,F2,WH]=FUR[n],NV='#24407c',NV2='#182c5c',BR='#e5b04a',SL=['#a8324a','#7d4a86','#b8562c'][n],FT={k:{c:9,R:9,s:-1}},CT={k:{c:22,R:20,s:-.75}},WD=[y=>.88,y=>1.06+.30*exp(-(((y-.02)/.20)**2)),y=>1-.08*ss(.1,.4,y)][n],AZ=[.142,.178,.150][n]; // tall and thin, stout, small and bent
  D.lo=tier?tier[1]:0;
  // tall egg of a coat with two tails behind
  const prof=[[.001,-.12],[.19,-.12],[.262,-.10],[.272,-.02],[.276,.07],[.255,.19],[.212,.31],[.158,.41],[.105,.465],[.001,.475]],belly=v=>{if(v.x>0)v.x*=1+.14*max(0,1-abs(v.y-.05)/.22)},pts=new T.SplineCurve(prof.map(p=>new T.Vector2(...p))).getPoints(60);for(const q of pts)q.x*=WD(q.y);
  const rad=y=>{for(let i=12;i<pts.length;i++)if(y<=pts[i].y){const a=pts[i-1],b=pts[i];return lerp(a.x,b.x,cl((y-a.y)/((b.y-a.y)||1)))}return .1},at=(y,a,o=0)=>{const v={x:cos(a)*(rad(y)+o),y,z:sin(a)*(rad(y)+o)};belly(v);return[v.x,v.y,v.z]};
  D.bone('hips',0,0,HH,0).bone('torso','hips').bone('head','torso',.045,.49,0).bone('cap','head',-.01,.265,0).bone('nose','head',.225,.085,0).bone('tail','torso',-.24,-.02,0);
  for(const k of'LR'){const s=k=='R'?1:-1;let p='head';for(let i=0;i<4;i++){i?D.bone('e'+k+i,p,0,.165,0):D.bone('e'+k+i,p,-.025,.225,s*.085);p='e'+k+i}
    D.bone('eye'+k,'head',.112,.176,s*.060).bone('pup'+k,'eye'+k).bone('lid'+k,'eye'+k).bone('brow'+k,'head',.112,.238,s*.026).bone('mou'+k,'head',.205,.055,s*.012)
     .bone('arm'+k,'torso',.0,.375,s*AZ).bone('fa'+k,'arm'+k,0,-.17,0).bone('th'+k,0,0,HH,s*.09).bone('sh'+k,0,0,HH-HA,s*.09).bone('ft'+k,0,0,HK,s*.09).bone('sl'+k,'ft'+k,.13,-.03,0)}
  D.bone('lamp',0,.6,.6,.2).bone('whis','head',.262,.040,0).bone('lens','faL',.03,-.235,0).bone('fone','faL',.050,-.215,0).bone('don','faL',.045,-.235,0).bone('tor',0,.6,.6,.2).bone('ckey','torso',...at(.165,KA,.040));
  D.add('don',def(new T.TorusGeometry(1,.48,7,14,PI*1.5),v=>v.set(v.z*.045,v.y*.042,v.x*.042)),'#d99a55',M.felt).add('don',def(new T.TorusGeometry(1,.44,6,14,PI*1.5),v=>v.set(.010+v.z*.040,v.y*.043,v.x*.043)),'#ff9fbd',M.felt);
  D.add('fone',box(.007,.050,.028,.3),'#1a1730',M.shine,[0,.012,0],[0,0,-.35]).add('fone',box(.003,.043,.023,.25),'#a9e4ff',[.4,0,1.5,-1],[-.0065,.010,0],[0,0,-.35]).add('fone',ball(6,5),'#e2705c',M.shine,[.011,.046,.012],[0,0,0],.006);
  D.add('whis',cyl(.013,.013,.05,8),BR,M.brass,[.02,0,0],[0,0,PI/2]).add('whis',ball(12,9),BR,M.brass,[.052,-.008,0],[0,0,0],[.026,.024,.020]).add('lens',cyl(.010,.012,.10,8),'#8a5130',M.felt,[0,-.03,0]).add('lens',ring(.058,.010,22),BR,M.brass,[0,-.135,0],[0,PI/2,0]).add('lens',ball(16,10),'#cfeaf2',[.05,0,.2,0],[0,-.135,0],[0,0,0],[.006,.052,.052]);
  D.add('torso',def(gL(pts,44),belly),NV,M.felt,[0,0,0],[0,0,0],1,CT);
  D.add('torso',sheet((x,y)=>at(.31+y*.14,x*.55*(.35+.65*(y+1)/2),.006),12,0),F2,M.felt,[0,0,0],[0,0,0],1,FT);
  for(const s of[1,-1]){D.add('torso',sheet((x,y)=>at(.31+y*.145,s*(.56*(.35+.65*(y+1)/2)+.13+x*.13),.014),8),NV2,M.felt,[0,0,0],[0,0,0],1,CT);
    for(let i=0;i<4;i++)D.add('torso',ball(12,8),BR,M.brass,at(.15-i*.078,s*(.30-i*.02),.004),[0,0,0],[.018,.025,.025]);
    D.add('torso',ball(12,8),BR,M.brass,at(.02,PI+s*.28,.006),[0,0,0],[.016,.024,.024]);
    D.add('torso',sheet((x,y)=>{const t=(1-y)/2;return at(max(-.115,.0-t*.115),PI+s*(.30+x*.26),.012+.012*t).map((c,i)=>i==1?-.01-t*.20:c)},8),NV2,M.felt,[0,0,0],[0,0,0],1,CT);
    D.add('torso',ball(14,9),BR,M.brass,[.0,.41,s*(AZ-.012)],[s*.75,0,0],[.062,.018,.052]);for(let i=0;i<5;i++)D.add('torso',ball(6,5),'#f3cf7c',M.brass,[-.04+i*.02,.375,s*(AZ+.044)],[0,0,0],[.008,.026,.008])}
  D.add('torso',def(ring(1,.045,40),v=>{v.set(v.x*.262*WD(-.098),-.098+v.z*.35,v.y*.262*WD(-.098));belly(v)}),BR,M.brass).add('torso',def(ring(1,.2,28),v=>v.set(v.x*.118+.01,.455+v.z*.20,v.y*.115)),NV2,M.felt).add('torso',new T.BoxGeometry(.018,.04,.20),NV2,M.felt,at(.02,PI,.004));
  // three medals, all for punctuality
  for(let i=0;i<3;i++){const p=at(.235,-.62-i*.17,.018);D.add('torso',new T.BoxGeometry(.012,.032,.02),['#e2705c','#2fa7a0','#ffd36b'][i],M.felt,p,[0,.62+i*.17,0]).add('torso',ball(10,7),BR,M.brass,[p[0]+.004,p[1]-.030,p[2]],[0,.62+i*.17,0],[.007,.016,.016])}
  // the key of the cell on his belt, big enough to be seen (and wished for) from behind; and the torch for when the lights are out
  {const lo=D.lo;D.lo=0;const K=(g,c,m,p,r,s)=>D.add('ckey',g,c,m,p,r,s),G1='#ffc52e',bx=(x,y,z)=>new T.BoxGeometry(x,y,z);K(ring(.026,.007,16),'#e8edf2',M.brass,[0,-.012,0],[0,PI/2,0]);for(const a of[0,1,2]){const q=a*TAU/3+PI/2;K(ring(.027,.012,18),G1,M.brass,[0,-.080+sin(q)*.027,cos(q)*.027],[0,PI/2,0])}
   K(cyl(.0125,.0125,.15,10),G1,M.brass,[0,-.185,0]);K(bx(.016,.020,.050),G1,M.brass,[0,-.250,.028]);K(bx(.016,.020,.038),G1,M.brass,[0,-.215,.022]);K(ball(12,9),G1,M.brass,[0,-.118,0],[0,0,0],[.018,.014,.018]);K(bx(.010,.050,.034),'#e2564a',M.felt,[.012,-.050,-.040],[.5,0,0]);D.lo=lo}
  D.add('tor',cyl(.020,.020,.15,14),'#2b2f3a',M.shine,[.015,0,0],[0,0,-PI/2]).add('tor',cyl(.040,.022,.05,16),BR,M.brass,[.110,0,0],[0,0,-PI/2]).add('tor',cyl(.035,.035,.008,16),'#fff6cf',[.4,0,1.8,0],[.137,0,0],[0,0,-PI/2]).add('tor',ball(8,6),'#e2705c',M.shine,[.03,.021,0],[0,0,0],.008);
  D.add('tail',ball(16,12),WH,M.felt,[-.02,0,0],[0,0,0],[.055,.058,.058],FT);for(let i=0;i<16;i++){const a=i*2.4,y=1-2*(i+.5)/16,q=sqrt(1-y*y);D.sew('tail',[-.02-abs(cos(a)*q)*.045,y*.045,sin(a)*q*.045],[-.02-abs(cos(a)*q)*.08,y*.078,sin(a)*q*.078],.009,WH)}
  // long solemn head
  D.add('head',def(ball(30,22),v=>v.set(v.x*.142,.135+v.y*.155,v.z*.128*(1-.12*v.y))),F1,M.felt,[0,0,0],[0,0,0],1,{k:{c:22,R:16,s:-1}}).add('head',ball(24,16),F2,M.felt,[.135,.065,0],[0,0,-.12],[.098,.070,.082],{k:{c:16,R:10,s:-1}}).add('head',ball(16,12),F1,M.felt,[0,.0,0],[0,0,0],[.085,.09,.085],FT);
  for(const s of[1,-1]){D.add('head',ball(18,12),F2,M.felt,[.06,.075,s*.092],[0,0,0],[.062,.066,.050],FT);for(let i=0;i<5;i++)D.add('head',blade(.075,.012,.010,.007),WH,M.felt,[.045-i*.022,.07-i*.004,s*(.128-.006*i)],[s*-.5,0,.25-i*.12])}
  D.add('nose',ball(14,10),'#c4566a',M.shine,[0,0,0],[0,0,0],[.022,.018,.028]).add('nose',cyl(.004,.004,.04,6),'#7a3a48',M.shine,[.004,-.025,0]);
  // half-moon spectacles low on the nose
  if(n==1){D.add('head',def(ring(1,.10,26),v=>v.set(.196+v.z*.05,.172+v.y*.056,.062+v.x*.056)),BR,M.brass).add('head',sheet((x,y)=>[.200,.172+y*.052,.062+x*.052],8,1),'#cfeaf2',[.05,0,.25,0]);for(let i=0;i<9;i++)D.sew('head',[.19-.012*i,.12-.05*sin(i/9*PI)-.004*i,.115+.003*i],[.19-.012*(i+1),.12-.05*sin((i+1)/9*PI)-.004*i,.115+.003*(i+1)],.0032,BR);
   for(const s of[1,-1])D.add('head',ball(18,14),F2,M.felt,[.085,.030,s*.082],[0,0,0],[.075,.070,.062],FT)}else{
  for(const s of[1,-1]){D.add('head',def(new T.TorusGeometry(1,.10,7,20,PI),v=>v.set(.205+v.z*.04-abs(v.x)*.004,.128-v.y*.042,s*.052+v.x*.042)),BR,M.brass).add('head',cyl(.004,.004,.084,7),BR,M.brass,[.205,.128,s*.052],[PI/2,0,0]).add('head',cyl(.0035,.0035,.19,6),BR,M.brass,[.112,.133,s*.110],[0,s*.17,PI/2-.03])
    .add('head',sheet((x,y)=>[.203,.127-(1-y)*.5*.038*sqrt(max(0,1-x*x)),s*.052+x*.038],8),'#cfeaf2',[.05,0,.25,0])}
  D.add('head',ring(.012,.004,10,PI),BR,M.brass,[.207,.128,0],[0,PI/2,0]);}
  if(n==2){for(const s of[1,-1])for(let i=0;i<9;i++){const h=hash(i+40);D.add('head',blade(.085+.03*h,.020,.010,.010),i%3?WH:F2,M.felt,[.055-.012*(i%3),.125-.012*i,s*(.112-.002*i)],[s*-.55,0,-.35+.3*h])}for(let i=0;i<7;i++)D.add('head',blade(.075+.02*hash(i),.014,.006,.010),WH,M.felt,[.165-.004*abs(i-3),.012,(i-3)*.011],[(i-3)*-.07,0,-.15])}
  for(const k of'LR'){const s=k=='R'?1:-1;
    D.add('eye'+k,ball(20,14),'#fffaf0',M.eye,[0,0,0],[0,0,0],.050).add('pup'+k,gS(.0508,16,6,0,TAU,0,.50),'#1c1018',M.shine,[0,0,0],[0,s*-.10,-PI/2]).add('pup'+k,ball(6,5),'#ffffff',M.glow,[.046,.018,-.010],[0,0,0],.0075).add('lid'+k,dome(18),F1,M.felt,[0,0,0],[0,0,0],.0545,FT);
    // eyebrows like two old brushes, moustache like a pair of curtains
    for(let i=0;i<11;i++){const u=i/10,h=hash(i+n*20);D.add('brow'+k,blade(.075+.035*h,.013,.007,.009),i%3?WH:F2,M.felt,[.012*(1-u),.004+.012*sin(u*PI),s*(.006+u*.092)],[s*-(1.25+u*.55+.35*(h-.5)),0,.75-.35*u+.6*(h-.5)])}
    for(let i=0;i<12;i++){const u=i/11,h=hash(i+3+n*20);n==1?D.add('mou'+k,blade(.075+.075*u,.015,.008,.013),i%4==1?F2:WH,M.felt,[.018*(1-u)-.004*(i%2),-.012+.010*u,s*(.004+u*.045)],[s*-(.75+u*1.35),0,.22+.12*(h-.5)]):D.add('mou'+k,blade((n?.165:.125)+.05*u*(1-u)*4-.02*h,.016,.012,.015),i%4==1?F2:WH,M.felt,[.018*(1-u)-.004*(i%2),-.004-.012*u,s*(.004+u*.052)],[s*-((n?.12:.30)+u*(n?.75:1.0)),0,.30-.10*u+.12*(h-.5)])}
    // ears: long, thin, hanging, darker at the tip
    const nm=[0,1,2,3].map(i=>'e'+k+i),w=along(nm,.165),wd=t=>(.030+.036*sin(PI*min(1,t*1.05+.05)))*[.9,1.3,1][n],e1=col(F1),e2=col('#4a3a38'),qc=new T.Color();
    D.add(nm[0],tube(.68,t=>[.018,wd(t)],16,24),F1,M.felt,[0,-.015,0],[0,0,0],1,{w,cf:v=>qc.copy(e1).lerp(e2,ss(.54,.62,v.y)),k:{c:10,R:22,s:-1}}).add(nm[0],tube(.54,t=>[.008,wd(t)*.6],12,18),'#d99a92',M.felt,[.013,.05,0],[0,0,0],1,{w,k:{c:8,R:16,s:-1}});
    // sleeves, cuffs, mitten paws
    D.add('arm'+k,tube(-.36,t=>[.056-.006*t,.054-.006*t],14,18),NV,M.felt,[0,.025,0],[0,0,0],1,{w:v=>{const f=ss(-.22,-.12,v.y);return['arm'+k,f,'fa'+k,1-f]},k:{c:9,R:16,s:-.75}})
     .add('fa'+k,def(new T.TorusGeometry(1,.25,9,22),v=>v.set(v.x*.052,-.148+v.z*.075,v.y*.052)),BR,M.brass).add('fa'+k,def(ball(16,12),v=>v.set(v.x*.046,-.20+v.y*.056,v.z*.040)),F2,M.felt,[0,0,0],[0,0,0],1,FT).add('fa'+k,ball(10,8),F2,M.felt,[.040,-.178,0],[0,0,-.6],[.016,.032,.018],FT);
    // thin shanks, knobbly knees, slippers that only just stay on
    D.add('th'+k,tube(-HA-.02,()=>[.034,.034],12,12),F1,M.felt,[0,.01,0],[0,0,0],1,FT).add('sh'+k,ball(18,14),F2,M.felt,[.010,0,0],[0,0,0],[.055,.052,.052],FT);for(const[y,z]of[[.018,.02],[-.016,-.018],[-.014,.024]])D.add('sh'+k,ball(8,6),F2,M.felt,[.052,y,z],[0,0,0],.014);
    D.add('sh'+k,tube(-HB-.01,t=>[.026,.026],12,12),F1,M.felt,[0,.005,0],[0,0,0],1,FT).add('ft'+k,def(ball(16,12),v=>v.set(.035+v.x*.092,-.020+v.y*.026,v.z*.038)),F2,M.felt,[0,0,0],[0,0,0],1,FT);
    D.add('sl'+k,def(ball(22,10),v=>v.set(-.082+v.x*.142,-.012+v.y*.0085,v.z*(.056+.010*v.x))),'#3c2430',M.felt).add('sl'+k,def(ball(24,16),v=>{const r=1;v.set(-.012+v.x*.076,-.006+max(-.1,v.y)*.056,v.z*.064)}),SL,M.felt,[0,0,0],[0,0,0],1,{k:{c:6,R:6,n:-2,s:-1},c2:WH}).add('sl'+k,def(ring(1,.16,20),v=>v.set(-.072+v.z*.05,.012+v.y*.040,v.x*.054)),WH,M.felt).add('sl'+k,ball(10,8),WH,M.felt,[.022,.050,0],[0,0,0],.019,FT)}
  // headgear: a tiny peaked cap, a nightcap, a detective's hat a size too small
  if(n==0){
  D.add('cap',lathe([[.001,-.02],[.082,-.02],[.086,.0],[.088,.03],[.118,.062],[.120,.078],[.09,.095],[.04,.10],[.001,.10]],28),NV,M.felt,[0,0,0],[0,0,0],1,CT).add('cap',def(ring(1,.05,28),v=>v.set(v.x*.089,.018+v.z*.22,v.y*.089)),BR,M.brass)
   .add('cap',def(ball(20,9),v=>v.set(.068+v.x*.085,-.008+v.y*.009-(v.x>0?v.x*v.x*.028:0),v.z*.088)),'#1c1420',M.shine).add('cap',ball(12,9),BR,M.brass,[.104,.050,0],[0,0,-.3],[.012,.024,.024]).add('cap',ball(8,6),BR,M.brass,[0,.102,0],[0,0,0],[.013,.008,.013]);
  }else if(n==1){const S2={c2:'#fff6e6',k:{c:18,R:9,n:3,s:-.8}};D.add('cap',def(ball(26,22),v=>{const t=(v.y+1)/2,r=lerp(.112,.018,pow(t,1.15))*min(1,sqrt(max(0,1-v.y*v.y))*1.7+.0),q=max(0,t-.45)/.55;v.set(v.x*r/max(.05,sqrt(1-v.y*v.y)+1e-3)*.98-.13*q*q,-.02+t*.24-.17*q*q*q,v.z*r/max(.05,sqrt(1-v.y*v.y)+1e-3)+.15*q*q)}),NV,M.cloth,[0,0,0],[0,0,0],1,S2)
    .add('cap',def(ring(1,.20,30),v=>v.set(v.x*.108,.0+v.z*.16,v.y*.108)),'#fff6e6',M.cloth,[0,0,0],[0,0,0],1,{k:{c:30,R:5}}).add('cap',ball(14,10),'#fff6e6',M.cloth,[-.135,.040,.155],[0,0,0],.036,{k:{c:9,R:7}}).add('cap',ball(12,9),BR,M.brass,[.112,.034,0],[0,0,-.2],[.010,.022,.022])}
  else{const HB_='#8a6a45',H2='#d8b98a',K2={c2:H2,k:{c:8,R:5,n:-2,s:-.8}};D.add('cap',def(ball(24,14),v=>v.set(v.x*.112,max(-.1,v.y)*.095+.004,v.z*.108)),HB_,M.felt,[0,0,0],[0,0,0],1,K2);for(const e of[1,-1])D.add('cap',def(ball(18,8),v=>v.set(e*.095+v.x*.070,.002+v.y*.008-.022*max(0,e*v.x),v.z*.080)),HB_,M.felt,[0,0,0],[0,0,0],1,K2);
    for(const e of[1,-1])D.add('cap',def(ball(12,9),v=>v.set(v.x*.012,.108+v.y*lerp(.010,.026,(v.z*e+1)/2),v.z*.030+e*.030)),'#e2705c',M.felt).add('cap',def(ball(14,10),v=>v.set(v.x*.060,.050+v.y*.042,e*(.100+.012*v.y)+v.z*.010)),H2,M.felt);D.add('cap',ball(8,6),'#e2705c',M.felt,[0,.108,0],[0,0,0],.012).add('cap',ball(12,9),BR,M.brass,[.100,.045,0],[0,0,-.4],[.010,.020,.020]);}
  // lantern, hung by its handle
  D.add('lamp',ring(.05,.008,18,PI),BR,M.brass,[0,-.06,0]).add('lamp',lathe([[.001,-.062],[.03,-.064],[.07,-.09],[.074,-.1],[.001,-.1]],18),BR,M.brass).add('lamp',cyl(.048,.056,.115,16),'#ffe7a0',[.5,0,1.7,0],[0,-.157,0]).add('lamp',cyl(.07,.074,.03,18),BR,M.brass,[0,-.228,0]);
  for(let i=0;i<4;i++)D.add('lamp',cyl(.006,.006,.125,6),BR,M.brass,[cos(i*PI/2+.78)*.062,-.157,sin(i*PI/2+.78)*.062]);
  D.bake(1.7);LQ=q0;return D}

// the beam of a torch: a short soft cone of light in the air, one shape for everybody; the pool on the floor is a vision fan
let _beam,_beamM;const beam=()=>{if(!_beam){_beam=new T.ConeGeometry(.52,1,20,1,true).translate(0,-.5,0).rotateZ(PI/2);_beamM=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,vertexShader:'varying float r;varying vec3 n,v;void main(){r=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);v=-p.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*p;}',fragmentShader:'varying float r;varying vec3 n,v;void main(){float e=abs(dot(n,v))/max(length(n)*length(v),1e-4);gl_FragColor=vec4(vec3(1.,.86,.55)*.30*r*r*smoothstep(0.,.7,e),1.);}'})}const m=new T.Mesh(_beam,_beamM);m.renderOrder=4;m.frustumCulled=false;return m};
const DESK={go:.10,h:.22},LOO={go:-1.16,h:.34};
function makeHare(g,i){
  const rig=hareDef(i%3).make(gm().skin),B=rig.b,G=new T.Group(),R=rig.root;G.add(R);R.rotation.order='YXZ';B.head.rotation.order='YZX';for(const k of'LR')B['arm'+k].rotation.order='ZXY';B.ckey.rotation.order='YXZ';
  const bl=blob(.5),gl=glowSprite(L_WARM.clone(),.8,.55),pf=puffs(G,22);G.add(bl,gl);const VN=i%3,GT=[{L:1.14,roll:.45,pit:.03,lift:.055,pk:.5,sw:.012,sp:.9},{L:.84,roll:1.55,pit:-.03,lift:.022,pk:.3,sw:.050,sp:.8},{L:.72,roll:.7,pit:.25,lift:.010,pk:1.35,sw:.020,sp:1.25}][VN];R.scale.setScalar([1.09,1.0,.95][VN]);let glo=null;const me=rig.mesh;me.userData.hook=()=>{const d=away(R.position.x,R.position.y+.8,R.position.z);me.userData.k=d<(FAR?8:5)?0:d<(FAR?14:9)?1:2;me.castShadow=FAR||d<14};
  const FO={half:.40},s={init:0,yaw:0,y:0,sp:0,acc:0,turn:0,ph:i*.37%1,ch:0,lk:0,sus:0,lid:.3,blink:1+i,scan:0,pop:9,was:'',lx:0,lz:0,fL:0,fR:0,px:0,pz:0,pvx:0,pvz:0,hx:0,hy:0,hz:0,vx:0,vy:0,vz:0,ck:0,peri:0};
  const S={lx:new Sp(60,3.2),lz:new Sp(60,3.2),cap:new Sp(200,20),capr:new Sp(110,13),lean:new Sp(80,12),pit:new Sp(80,9),roll:new Sp(110,10),sq:new Sp(220,22),bob:new Sp(400,38),hy:new Sp(90,13),hp:new Sp(120,11),hr:new Sp(80,10),mL:new Sp(190,13),mR:new Sp(170,12),bL:new Sp(210,15),bR:new Sp(190,14),sL:new Sp(300,18),sR:new Sp(300,18),ta:new Sp(200,13),ck:new Sp(300,12)};
  const E={L:new Chain([0,1,2,3].map(i=>B['eL'+i]),80,34,8.5,.7),R:new Chain([0,1,2,3].map(i=>B['eR'+i]),80,34,8.5,.7)},wg={L:[0,0,0,0,0].map(()=>new Sp(150,15)),R:[0,0,0,0,0].map(()=>new Sp(150,15))},q=[0,0,0,0,0],v=new T.Vector3(),m4=new T.Matrix4(),mh=new T.Matrix4(),tz=[0,0,0,0],tx=[0,0,0,0],HANG=[1.72,.85,.30,.08];
  const mix=(w,...a)=>{if(w>0)for(let i=0;i<5;i++)q[i]=lerp(q[i],a[i],w)};
  function sync(g,dt,t,f,p,soft,wig){dt=cl(dt||0,0,.05);const first=!s.init||hypot(g.x-s.lx,g.z-s.lz)>1.5,high=max(0,+g.air||0),drop=!first&&s.fly&&high>.012&&abs(g.y-s.py+high-s.air)<.9?g.y-s.py:0;
    // in the air and down again
    const fly=high>.012;s.py=g.y;if(fly)s.pk=max(s.fly?s.pk||0:0,high);if(!fly&&s.fly){s.ld=0;s.hit=ss(.6,1.9,s.pk||0)}s.fly=fly;s.air=high;s.ja=damp(s.ja||0,fly?1:0,fly?18:13,dt);s.ld=(s.ld==null?9:s.ld)+dt;const ja=s.ja,lt=s.ld/(1+.7*(s.hit||0)),land=(lt<.45?win(lt,0,.07,.11,.42):0)*(1+1.2*(s.hit||0));
    if(first){s.yaw=g.a;s.y=g.y;s.was=g.st}else if(!dt)return;s.lx=g.x;s.lz=g.z;
    // the seat: at the desk of the security room, or on the toilet of a cubicle (g.seat={x,z} if it is not where LOO says). He slides on and off it, feet first
    const st=g.act=='sit'?DESK:g.act=='stall'?LOO:null,gx=st?st==LOO&&g.seat?g.seat.x:g.x+cos(g.a)*st.go:g.x,gz=st?st==LOO&&g.seat?g.seat.z:g.z+sin(g.a)*st.go:g.z;
    if(first){s.ox=s.oz=0;s.se=st?1:0;s.sh=st?st.h:DESK.h}else if(st!=s.st){s.ox=s.wx-gx;s.oz=s.wz-gz}if(st&&(s.se<.05||first))s.sh=st.h;s.st=st;s.se=damp(s.se,st?1:0,13,dt);if(s.se<.002)s.se=0;s.sh=damp(s.sh,st?st.h:s.sh,13,dt);s.ox=damp(s.ox,0,13,dt);s.oz=damp(s.oz,0,13,dt);const X0=s.wx=gx+s.ox,Z0=s.wz=gz+s.oz,se=s.se,sd0=st==DESK?se:0;
    // what he does there: watches one screen, then the next, has a bite, nods off and wakes with a start
    const sc0=sd0?(t+i*5)%24:0,bite=sd0*win(sc0,8,8.5,11.2,11.8),doze=sd0*win(sc0,15.5,18.5,20.2,20.3);if(sd0>.9&&sc0>20.25&&(s.jo||0)<=20.25&&s.jo>15)s.pop=0;s.jo=sc0;
    const e=max(dt,1e-3),y0=s.yaw;s.yaw+=wrap(g.a-s.yaw)*(1-exp(-14*dt));s.turn=damp(s.turn,cl((s.yaw-y0)/e,-7,7),9,dt);
    const o0=s.sp;s.sp=damp(s.sp,g.speed||0,10,dt);s.acc=damp(s.acc,cl((s.sp-o0)/e,-14,14),8,dt);s.y=damp(s.y+drop,g.y,14,dt);
    // dancing, at the fuse box, torch in hand
    const don=FEEL.test(g.act);if(don&&(g.act!=s.dk||(s.dn||0)<.05)){s.dt=0;s.dk=g.act} // the emotes; the paw with the lantern lets go of it where both are needed
    s.dn=damp(s.dn||0,don?1:0,don?9:11,dt);if(s.dn<.004)s.dn=0;if(don||s.dn&&s.dk!='dance')s.dt=(s.dt||0)+dt;clearX();if(s.dn){ACT[s.dk](t,STAND,s.dt);if(!don)X.ry=wrap(X.ry);if(s.dk=='wave'){const a=X.AL;X.AL=X.AR;X.AR=a;X.rx*=-1}}const dn=s.dn,bare=1-(s.dk=='dance'||s.dk=='wave'?0:dn);s.fz=damp(s.fz||0,g.act=='fuse'?1:0,9,dt);s.to=damp(s.to||0,g.torch?1:0,9,dt);const fz=s.fz<.004?0:s.fz,to=s.to<.01?0:s.to,zap=fz*win(t%3.1,2.45,2.48,2.72,2.86);
    // somebody over his shoulder, and the throw: a step back with the load, then both arms go
    const tw=g.toss||g.act=='throw';if(tw&&!s.tw)s.tt=0;s.tw=tw;s.tt=(s.tt==null?9:s.tt)+dt;s.cr=damp(s.cr||0,g.carry&&!(tw&&s.tt>.16)?1:0,tw?22:9,dt);if(s.cr<.002)s.cr=0;s.wg=damp(s.wg||0,g.carry?cl(+(wig==null?g.wig:wig)||0):0,8,dt);if(s.wg<.003)s.wg=0;const wg_=s.wg*s.cr,w1=wg_&&wg_*sin(t*9+i),w2=wg_&&wg_*sin(t*13.3+i*2); // the load wriggles: hips one way, shoulders the other, knees soft
    const cr=s.cr,back=win(s.tt,0,.10,.12,.20),out=win(s.tt,.12,.26,.42,.80);
    s.wh=damp(s.wh||0,g.act=='whistle'?1:0,13,dt);s.ins=damp(s.ins||0,g.act=='inspect'?1:0,8,dt);s.wn=damp(s.wn||0,g.act=='win'?1:0,8,dt);s.tl=damp(s.tl||0,g.act=='chat'?1:0,8,dt);s.fo=damp(s.fo||0,g.phone||g.act=='phone'?1:0,7,dt);s.kn=damp(s.kn||0,g.knock||g.act=='knock'?1:0,10,dt);s.et=damp(s.et||0,g.act=='eat'?1:0,8,dt);const fo=s.fo,kn=s.kn;const wh=s.wh,ins=s.ins,wn=s.wn;
    s.ch=damp(s.ch,g.st=='chase'?1:0,8,dt);s.lk=damp(s.lk,g.st=='look'?1:0,6,dt);s.sus=damp(s.sus,g.sus||0,8,dt);s.pop+=dt;s.scan+=dt;
    if(g.st!=s.was){if(g.st=='chase')s.pop=0;if(g.st=='look')s.scan=0;s.was=g.st}
    const m=ss(.05,.6,s.sp),ch=s.ch,lk=s.lk,idle=1-m,pop=max(s.pop<.5?sin(s.pop/.5*PI):0,zap*.6),alert=max(lk,ss(.08,.4,s.sus),ins*.9)*(1-ch);
    const L=lerp(.36+.10*s.sp,.55+.17*s.sp,ch)*lerp(GT.L,1,ch*.6),shuf=(1-m)*min(1,abs(s.turn)*.4);s.ph=fr(s.ph+(s.sp/L+shuf*2)*dt);
    const duty=lerp(.68,.46,ch),c1=cos(s.ph*TAU),s1=sin(s.ph*TAU),c2=cos((s.ph-duty/2)*2*TAU),w=max(m,shuf*.6);
    // creaks: a small hitch at the same point of every step
    s.ck=S.ck.to(0,dt,(sin(s.ph*2*TAU)>.92?26:0)*m*(1-ch));const br=sin(t*1.5+i),hop=pop*.06+wh*.015*abs(sin(t*11))+wn*.05*abs(sin(t*7))+X.y*dn+.03*zap;
    const roll=S.roll.to(X.rx*dn+s1*lerp(.13,.10,ch)*GT.roll*w+wn*.16*sin(t*7),dt),hy=HH-.012-c2*lerp(.005,.012,ch)*w+br*.004*idle+hop-.03*ch*m-.02*alert-.085*land,hs=lerp(hy,s.sh/R.scale.y+.112+br*.006+pop*.03,se)-.022*wg_-.016*w2;
    B.hips.position.set(0,first?hs:S.bob.to(hs,dt),s1*(.014+GT.sw)*w);if(first)S.bob.x=hs;B.hips.rotation.set(roll*.6-.17*w1,c1*lerp(.10,.22,ch)*w+.10*w2,0);
    const pit=S.pit.to(.05+GT.pit*(1-ch*.5)+.24*fo-.10*kn+.04*m+.24*ch*m+.06*ch+cl(s.acc*.02,-.2,.2)+.12*alert+.20*ins-.26*wh-.12*wn-.34*pop+s.ck*.15+sd0*(.13+.03*sin(t*.5)+.10*doze)+(se-sd0)*.10+.09*cr+.13*w2-.16*back+.42*out-X.pz*dn+.06*fz-.2*zap+.16*ja+.16*land,dt),sq=S.sq.to(X.sq*dn-.16*land+.05*ja+br*.010+.12*pop-c2*.03*ch*w,dt),lean=S.lean.to(cl(s.turn*.03*(1+s.sp*.4),-.22,.22)-.07*cr,dt);
    B.torso.rotation.set(-roll*.2,-c1*lerp(.12,.28,ch)*w,-pit);B.torso.scale.set(1/sqrt(1+sq),1+sq,1/sqrt(1+sq));
    R.position.set(X0,s.y+high,Z0);R.rotation.set(lean+.11*w1,-s.yaw-X.ry*dn,0);topple(R,s.yaw,X.fall*dn,1.15,.20);if(X.wet*dn>.05)weep(s,B,G,pf,X.wet*dn,dt,s.yaw);const cy=cos(s.yaw),sy=sin(s.yaw);
    for(const k of'LR'){const sd=k=='R'?1:-1,ph=fr(s.ph+(sd>0?.5:0));flap(ph,duty,duty*L*m,lerp(GT.lift,.13,ch)*m+shuf*.03,cl(w)*lerp(.35,.8,ch));const sw=ph>duty,kick=st==LOO?.022*sin(t*2.1+sd*1.3):.008*sin(t*1.3+sd),tk=ss(.05,.5,high)*ja,xw=dn*(sd>0?X.fwR:X.fwL),xf=(sd>0?X.fR:X.fL)||[0,HK,0,0],fx=lerp(lerp(lerp(F.x+.01,.12+sd*.09,tk),xf[0],xw),(st==LOO?.35:.37)+kick,se),fy=lerp(lerp(lerp(F.y+hop*.9,.21+sd*.03,tk),xf[1]-HK,xw),s.sh*.42-.085+abs(kick),se),Fz=lerp(sd*lerp(lerp(.105,.12,ch),.125,se),xf[2],xw),fp=lerp(lerp(lerp(F.p,.25,tk),xf[3],xw),.30+kick*4,se),wf=cl(f(X0+fx*cy-Fz*sy,Z0+fx*sy+Fz*cy)-s.y,-.18,.22);s['f'+k]=first?wf:damp(s['f'+k],wf,22,dt);
      _a.set(0,0,sd*.085).applyEuler(B.hips.rotation).add(B.hips.position);leg2(B,k,_a.x,_a.y,_a.z,fx,fy+HK+s['f'+k],Fz,fp,-sd*.26,HA,HB,1.5,-sd*(.22+.25*ch));
      const o=S['s'+k].to((sw?lerp(.22,.85,ch):0)*m+.5*pop,dt);if(!sw&&o<0){S['s'+k].x=0;S['s'+k].v*=-.35}B['sl'+k].rotation.z=max(0,S['s'+k].x);
      if(s['w'+k]&&!sw&&ch>.5&&m>.5)pf.add('dust',X0-Fz*sy,s.y+.03,Z0+Fz*cy,-cy*.6,.3,-sy*.6,.03,.35);s['w'+k]=sw}
    // ---- head: pecks forward on patrol, squints and scans when suspicious
    const sc=sin(s.scan*1.55),hold=sc*(1.5-.5*sc*sc),near=p?wrap(atan2(p.z-g.z,p.x-g.x)-s.yaw):0;
    let gy=sin(t*.8+i*2)*.20*idle*(1-lk)+hold*.80*lk+c1*.04*w,gr=lk*.26*sin(s.scan*1.05+.6)+sin(t*.5+i)*.05;gy=lerp(gy,cl(near,-.5,.5),max(ch,ss(.15,.6,s.sus)*(1-lk*.6)))+cl(s.turn*.12,-.5,.5);
    if(sd0){const n=floor(t/2.3+i*.4),tg=[-.55,.1,.5,-.2,.35,0][n%6];gy=lerp(gy,tg*(1-doze),sd0)}gy*=1-.85*max(fo,fz);gy+=X.hy*dn+.10*sin(t*4.3)*fz;gr+=X.hr*dn+.16*sin(t*1.3)*fz;gr=lerp(gr,.32*kn,kn)-.16*cr+.24*w2;gy-=.22*cr+.18*w1;const HY=S.hy.to(gy,dt),HR=S.hr.to(gr*(1-ch),dt),HP=S.hp.to(.03+.22*wh+.1*wn-.08*ins+s.tl*.07*sin(t*7)-.42*fo+.10*sin(t*6)*s.et+.12*kn+.10*pop+sd0*(.10-.62*doze+.05*sin(t*1.1)*doze)+bite*.05*sin(t*13)+X.hp*dn+.06*fz-.02*ch+s.ck*-.3,dt);
    B.head.rotation.set(HR-roll*.7-lean*.5,-HY,HP+pit*.85);B.head.position.set(.045+.024*GT.pk*sin(s.ph*2*TAU)*m*(1-ch)+.055*alert+.02*ch+.03*fo,.49+.02*pop,0);
    const nod=max(-.004,S.cap.to(pop*.22+c2*.010*ch*w,dt));B.cap.position.y=.265+nod;B.cap.rotation.set(.12+S.capr.to(-roll*.5+pop*.35,dt),0,.05-nod*2);
    // ---- head acceleration for everything that dangles
    R.updateMatrix();B.hips.updateMatrix();B.torso.updateMatrix();B.head.updateMatrix();m4.multiplyMatrices(B.hips.matrix,B.torso.matrix);mh.multiplyMatrices(R.matrix,m4).multiply(B.head.matrix);v.set(0,.2,0).applyMatrix4(mh);if(first){s.hx=v.x;s.hy=v.y;s.hz=v.z}
    const nx=damp(s.vx,(v.x-s.hx)/e,25,dt),ny=damp(s.vy,(v.y-s.hy)/e,25,dt),nz=damp(s.vz,(v.z-s.hz)/e,25,dt),wx=cl((nx-s.vx)/e,-60,60),ay=cl((ny-s.vy)/e,-60,60),wz=cl((nz-s.vz)/e,-60,60);s.vx=nx;s.vy=ny;s.vz=nz;s.hx=v.x;s.hy=v.y;s.hz=v.z;const ax=wx*cy+wz*sy,az=-wx*sy+wz*cy;
    // ---- ears hang; the right one goes up like a periscope and looks about
    s.peri=damp(s.peri,alert>.25?1:0,alert>.25?7:4,dt);
    for(const k of'LR'){const sd=k=='R'?1:-1,up=(sd>0?s.peri:0)*(1-pop);for(let j=0;j<4;j++){let x=HANG[j]*sd,z=[.05,.05,.02,-.08][j];z=lerp(z,[-.55,-.35,-.1,.1][j]*-1,ch*m);x=lerp(x,sd*[1.05,.55,.15,.05][j],ch*m);x=lerp(x,[.10,0,0,0][j]+(j==2?.35*sin(s.scan*2.2):0),up);z=lerp(z,[.0,.0,-.55,-.85][j],up);x=lerp(x,sd*(j?.05:.25),max(pop,wh));z=lerp(z,wh*.05*sin(t*40+j),max(pop,wh));x+=wn*sd*.3*sin(t*14-j)+sd*(X.flap*dn*(j?.35:.9)+zap*(j?.2:.8)+ja*(j?.1:.35));tx[j]=x;tz[j]=z}
      E[k].step(tz,tx,ax,ay*.6,az,dt,1+1.5*pop+.7*up,first)}
    // ---- brows, moustache, lids, nose
    const huff=max(0,sin(t*1.5+i))**6;s.blink-=dt;if(s.blink<-.15)s.blink=1.8+Math.random()*3;s.lid=damp(s.lid,(s.blink<0||doze>.35)&&!pop?-1.4:lerp(lerp(.42,.12,alert),.70,ch)+pop*.6,s.blink<0?36:16,dt);
    for(const k of'LR'){const sd=k=='R'?1:-1,mo=S['m'+k].to(.05*huff+.35*ch*m,dt,ax*.7+ay*.7+az*sd*.6);B['mou'+k].rotation.set(-sd*(mo*.8+.05*sin(t*22+sd)*huff),0,mo*.6);
      const bw=S['b'+k].to(lerp(.0,.05,alert)+.07*pop-.012*ch,dt,ay*.02);B['brow'+k].position.y=.240+bw+(alert*(sd>0?.022:-.006));B['brow'+k].rotation.set(sd*lerp(.10-.25*alert*(sd>0?1:-.6),.50,ch),0,cl(S['b'+k].v*.05,-.4,.4));
      B['lid'+k].rotation.set(sd*-.42*ch,0,s.lid+(alert>.3&&sd>0?.35:0));if(dn&&s.dk!='dance'&&X.lid!=null)B['lid'+k].rotation.z=lerp(B['lid'+k].rotation.z,X.lid,dn);B['pup'+k].rotation.set(0,-cl(gy-HY,-.35,.35),-.10*(1-ch));const ps=1-.25*pop;B['pup'+k].scale.set(1,ps,ps);B['eye'+k].scale.setScalar(1+.35*pop+.08*ch+.18*wh+(sd<0?.55*ins:0))}B.whis.scale.setScalar(max(.0001,wh));B.lens.scale.setScalar(max(.0001,ins));B.fone.scale.setScalar(max(.0001,ss(.2,.8,fo)*2));B.fone.rotation.y=PI;B.don.scale.setScalar(max(.0001,bite*1.5));B.lamp.scale.setScalar(max(.0001,(1-se)*(1-cr)*(1-out)*(1-fz)*(1-to)*bare));
    B.nose.rotation.x=sin(t*19)*.12*alert;B.nose.position.y=.085+.004*sin(t*21)*alert;B.tail.rotation.set(0,S.ta.to(s1*.3*w,dt),.2*ch+s.ck);
    // ---- arms: one paw behind the back on patrol, both reaching in a chase, one held to the brow when looking
    const fl=sin(t*13+i),fl2=cos(t*17+i);
    for(const k of'LR'){const sd=k=='R'?1:-1,W=wg[k];
      if(sd>0){q[0]=1.02+c1*.05*w;q[1]=.20;q[2]=0;q[3]=.42;q[4]=.10;mix(alert,1.3,.12,0,.35,.1);mix(ch,2.02+fl*.12,.16,0,.05,-.05)}
      else{q[0]=-.62;q[1]=.34;q[2]=0;q[3]=-.12;q[4]=1.15;mix(lk*(1-m*.7),1.75,.62,0,1.15,.55);mix(ch,2.10+fl2*.20,.18+.10*fl,0,.08+.2*max(0,fl),-.05)}
      if(sd>0)mix(to*(1-ch*.5),1.18+c1*.03*w,.16,0,.34,0);if(ja>.01)mix(ja,1.1+.35*sin(t*19+sd),1.35,0,.2,-.1);if(se){mix(sd0*(1-pop),1.20+.02*sin(t*1.5+sd),.16,0,.30,.35);mix(se-sd0,.80,.12,0,.62,.45);if(sd<0)mix(bite,lerp(1.05,1.72,.5+.5*sin(t*2.4)),.02,0,1.15,.62)}if(sd>0){mix(cr,1.78+.03*c1*w,.34,0,1.30,.02)}else mix(cr,1.52+.34*w2,.02+.40*wg_,0,1.02-.4*wg_,.72);mix(back,1.2,.5,0,1.2,0);mix(out,1.95,.20,0,.05,.05);if(sd<0){mix(ins,1.62,.02,0,.75,.30);mix(fo,1.18+.03*sin(t*3),.02,0,1.02,.42);mix(kn,1.75,.10,0,.62+.45*pow(max(0,sin(t*13))*(sin(t*1.9)>-.2?1:0),2),.10);mix(s.et,1.35+.35*sin(t*2),.08,0,1.3,.6);mix(wh,2.02,.10,0,1.20,.58);mix(s.tl,1.2+.3*sin(t*6),.4,0,.8+.3*sin(t*6+1),0);mix(wn,2.6+.3*sin(t*14),.55,0,.15,0)}else{mix(wn,1.9+.3*sin(t*14+1),.7,0,.1,0);mix(fo,.42,.16,0,.25,.05)}if(fz)sd<0||to<.5?mix(fz,1.62+.14*sin(t*(sd>0?7:5.7)+sd),.08+.08*sin(t*4.3),0,.55+.12*sin(t*9+sd),.28):mix(fz,1.35,.34,0,.45,.10);if(dn)mix(dn*(sd>0?X.awR:X.awL),...(sd>0?X.AR:X.AL));mix(pop,1.0,1.4,0,0,-.2);if(sd>0&&pop)q[0]=lerp(q[0],1.1,.8);for(let j=0;j<5;j++)W[j].to(q[j],dt);B['arm'+k].rotation.set(-sd*W[1].x,0,W[0].x);B['fa'+k].rotation.set(sd*W[4].x,0,W[3].x)}
    // ---- lantern pendulum hangs from the paw
    B.armR.updateMatrix();B.faR.updateMatrix();m4.multiply(B.armR.matrix).multiply(B.faR.matrix);v.set(.01,-.215,0).applyMatrix4(m4);const vx=first?0:(v.x-s.px)/e,vz=first?0:(v.z-s.pz)/e;s.px=v.x;s.pz=v.z;
    const bx=cl(s.acc-(s.pvx-vx)*8,-20,20),bz=cl(s.turn*s.sp-(s.pvz-vz)*8,-20,20);s.pvx=vx;s.pvz=vz;B.lamp.position.copy(v);B.lamp.rotation.set(cl(S.lx.to(cl(bz*.06+s.turn*.06,-.7,.7)-lean+roll*.7,dt),-1,1),0,cl(S.lz.to(cl(-bx*.05,-.7,.7)-ch*.25*m+sin(t*1.9+i)*.03,dt),-1,1));
    // ---- the key swings against the belt; the torch points where he looks
    {const has=g.key==null||g.key?1:0;s.kk=first?has:damp(s.kk,has,has?9:26,dt);B.ckey.scale.setScalar(s.kk>.02?s.kk*1.35:.0001);B.ckey.rotation.set(c1*.30*w+cl(s.turn*.08,-.5,.5)+X.rx*dn,-KA,[.24,.50,.24][VN]+.10*abs(s1)*w+.22*ja+.2*dn+max(0,sq)*.5)}
    const tv=to*(1-se)*(1-cr)*(1-out)*bare;B.tor.scale.setScalar(max(.0001,tv));if(tv>.02){B.tor.position.copy(v);B.tor.rotation.order='YXZ';B.tor.rotation.set(0,cl(-HY*.6,-.6,.6)+.10*sin(t*1.3+i)*(1-ch),-.16+.05*sin(t*1.9+i)-roll*.2)}
    B.lamp.updateMatrix();v.set(0,-.157,0).applyMatrix4(B.lamp.matrix).applyMatrix4(R.matrix);
    if(tv>.02){B.tor.updateMatrix();v.set(.16,0,0).applyMatrix4(B.tor.matrix).applyMatrix4(R.matrix);const al=s.yaw-B.tor.rotation.y;if(!s.bm)G.add(s.bm=beam());const D=g.W?min(2.3,rayAt(g.W,v.x,v.z,al,2.3)):2.3;s.bm.visible=true;s.bm.position.copy(v);s.bm.rotation.order='YXZ';s.bm.rotation.set(0,-al,B.tor.rotation.z);s.bm.scale.set(max(.2,D)*tv,1.25*tv,1.25*tv);
      if(g.W){if(!s.fan){s.fan=makeFan();G.add(s.fan.mesh)}FO.x=v.x;FO.z=v.z;FO.y=s.y;FO.a=al;FO.range=g.range||3.4;s.fan.set(g.W,FO,dt,t,0,C_PAT,0,.85*tv)}}else{if(s.bm)s.bm.visible=false;if(s.fan)s.fan.mesh.visible=false}
    gl.position.copy(v);const k=.8+.05*sin(t*11+i)+.03*sin(t*23);gl.scale.setScalar(k*(1+.25*ch));gl.material.opacity=.55*(1-se)*(1-cr)*(1-out)*max(to,1-fz)*bare*(soft==null?1:soft);if(fo>.05&&!glo){glo=glowSprite(new T.Color('#7fd0ff'),.55,.5);G.add(glo)}if(glo){glo.visible=fo>.05;if(glo.visible){B.fone.updateWorldMatrix(true,false);v.set(-.02,.015,0).applyMatrix4(B.fone.matrixWorld);G.worldToLocal(v);glo.position.copy(v);glo.material.opacity=fo*(.42+.08*sin(floor(t*1.4)*7.3));glo.scale.setScalar(.62)}}
    gl.material.color.copy(L_WARM).lerp(C_SUS,.6*lk).lerp(C_CH,ch*.75);
    setBlob(bl,f,X0,Z0,[.46,.56,.48][VN],(1-hop*2)/(1+1.3*high));pf.step(dt,s.y);s.init=1}
  return{group:G,b:B,sync,dispose(){rig.free();pf.dispose();if(s.fan)s.fan.dispose();gl.material.dispose();glo&&glo.material.dispose()}}}

/* ================= CLOCKWORK BEETLE ================= */
let btDef;
function beetleDef(){ if(btDef)return btDef;const D=btDef=new Def(),q0=LQ;LQ=.7;const BR='#e0a53e',BR2='#b87a2a',BR3='#f4cd77',TL='#2fa7a0',DK='#4a2a22';
  D.bone('body',0,0,.2,0).bone('head','body',.25,.0,0).bone('key','body',-.1,.2,0);for(const s of[1,-1]){D.bone('an'+s,'head',.09,.06,s*.05).bone('an2'+s,'an'+s,.13,.09,s*.03);for(let i=0;i<3;i++)D.bone('l'+s+i,'body',.15-i*.16,-.04,s*.15)}
  D.add('body',def(ball(32,20),v=>v.set(v.x*.31,(v.y>0?v.y*.215:v.y*.07),v.z*.225)),BR,M.brass).add('body',def(ring(1,.09,40),v=>v.set(v.x*.302,-.005+v.z*.22,v.y*.22)),BR2,M.brass)
   .add('body',def(ball(30,18),v=>v.set(.135+v.x*.15,.02+v.y*.186,v.z*.222)),BR2,M.brass).add('body',def(new T.TorusGeometry(1,.02,6,40,PI),v=>v.set(-v.x*.31-.0,v.y*.219,v.z*.35)),DK,M.shine).add('body',ball(24,12),TL,[.2,0,.25,0],[0,-.045,0],[0,0,0],[.26,.05,.18]);
  for(const s of[1,-1]){for(const[x,z]of[[-.02,.135],[-.14,.115],[-.21,.07]]){const y=.2*sqrt(max(0,1-(x/.31)**2-(z/.225)**2));D.add('body',ball(8,6),BR3,M.brass,[x,y+.012,s*z],[0,0,0],.014)}
    D.add('body',def(ring(1,.05,24),v=>v.set(-.08+v.x*.052,.2+v.z*.1,s*.0+v.y*.052)),DK,M.shine);
    D.add('head',ball(16,12),'#c9fff4',[.05,0,.9,0],[.085,.035,s*.075],[0,0,0],.042).add('head',ring(.043,.011,18),BR2,M.brass,[.09,.035,s*.082],[0,PI/2-s*.5,0]).add('head',ball(10,8),'#16343a',M.shine,[.116,.037,s*.084],[0,0,0],.021)
     .add('head',def(ball(10,8),v=>{const t=(v.x+1)/2;v.set(.09+t*.09,-.04+v.y*.014,s*(.045-t*t*.03)+v.z*.014*(1-t*.5))}),DK,M.shine);
    D.add('an'+s,cyl(.007,.009,.17,6),DK,M.shine,[.065,.045,s*.015],[s*.2,0,-.96]).add('an2'+s,ball(8,6),TL,M.brass,[.05,.05,0],[0,0,0],.022).add('an2'+s,cyl(.006,.007,.075,6),DK,M.shine,[.025,.022,0],[0,0,-.8]).add('an2'+s,ball(6,5),BR3,M.brass,[0,0,0],[0,0,0],.012);
    for(let i=0;i<3;i++)D.add('l'+s+i,cyl(.017,.013,.14,8),BR2,M.brass,[0,.02,s*.055],[s*1.15,0,0]).add('l'+s+i,ball(8,6),BR3,M.brass,[0,.048,s*.118],[0,0,0],.022).add('l'+s+i,cyl(.013,.008,.185,8),DK,M.shine,[0,-.04,s*.15],[s*-.36,0,0]).add('l'+s+i,ball(8,6),TL,M.brass,[0,-.135,s*.182],[0,0,0],[.022,.016,.022])}
  D.add('head',ball(20,14),BR,M.brass,[.02,0,0],[0,0,0],[.11,.09,.12]);
  D.add('key',cyl(.015,.015,.16,10),BR2,M.brass,[0,.06,0]).add('key',cyl(.032,.036,.03,12),BR3,M.brass,[0,.02,0]);for(const s of[1,-1])D.add('key',ring(.055,.017,20),BR3,M.brass,[s*.062,.175,0]);D.add('key',ball(10,8),BR2,M.brass,[0,.155,0],[0,0,0],.026);
  LQ=q0;return D.bake(.9)}
function ribbonRing(){const n=72,g=new T.BufferGeometry(),P=new Float32Array((n+1)*6),A=new Float32Array((n+1)*4),I=[];for(let i=0;i<=n;i++){A.set([i/n*24,0,i/n*24,1],i*4);if(i){const j=i*2;I.push(j-2,j,j-1,j-1,j,j+1)}}
  g.setAttribute('position',new T.BufferAttribute(P,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.BufferAttribute(A,2));g.setIndex(I);g.boundingSphere=new T.Sphere(new T.Vector3(),1);
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,uniforms:{c:{value:C_EYE.clone()},o:{value:.4},t:{value:0}},blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
   vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 u;uniform vec3 c;uniform float o,t;void main(){float d=smoothstep(.0,.12,abs(fract(u.x-t*.4)-.5)-.1);float a=o*(.35+.65*d)*(1.-(u.y*2.-1.)*(u.y*2.-1.));gl_FragColor=vec4(c*a,a*.55);}'});
  const me=new T.Mesh(g,m);me.renderOrder=2;
  return{mesh:me,m,set(f,x,z,r,w){for(let i=0;i<=n;i++){const a=i/n*TAU,c=cos(a),s=sin(a);for(let e=0;e<2;e++){const q=r+(e?w:-w),j=(i*2+e)*3;P[j]=x+c*q;P[j+2]=z+s*q;P[j+1]=f(P[j],P[j+2])+.04}}g.attributes.position.needsUpdate=true;g.boundingSphere.center.set(x,f(x,z),z);g.boundingSphere.radius=r+1.5},dispose(){g.dispose();m.dispose()}}}
function makeBeetle(g,i){const rig=beetleDef().make(gm().skin),B=rig.b,G=new T.Group(),bl=blob(.4),rr=ribbonRing();G.add(rig.root,bl,rr.mesh);rig.root.scale.setScalar(1.15);
  const s={init:0,yaw:0,y:0,sp:0,ph:0,turn:0,k:0,al:0,lx:0,lz:0,pl:0},A=new Sp(120,5),A2=new Sp(90,4);
  return{group:G,b:B,sync(g,dt,t,f){dt=cl(dt||0,0,.05);if(!s.init||hypot(g.x-s.lx,g.z-s.lz)>1.5){s.yaw=g.a;s.y=g.y}else if(!dt)return;s.init=1;s.lx=g.x;s.lz=g.z;
    const y0=s.yaw;s.yaw+=wrap(g.a-s.yaw)*(1-exp(-10*dt));s.turn=damp(s.turn,(s.yaw-y0)/max(dt,1e-3),9,dt);s.sp=damp(s.sp,g.speed||0,10,dt);s.y=damp(s.y,g.y,14,dt);const al=s.al=damp(s.al,g.st!='patrol'||g.sus>.1?1:0,8,dt),m=ss(.03,.4,s.sp+abs(s.turn)*.15);
    const L=.34+.05*s.sp;s.ph=fr(s.ph+(s.sp/L+min(2,abs(s.turn)*.5))*dt);s.k+=dt*(1.4+s.sp*3+al*4);
    const e=.2,dx=f(g.x+cos(s.yaw)*e,g.z+sin(s.yaw)*e)-f(g.x-cos(s.yaw)*e,g.z-sin(s.yaw)*e),R=rig.root;R.position.set(g.x,s.y,g.z);R.rotation.order='YXZ';s.pl=damp(s.pl,abs(dx)<.7?atan2(dx,2*e):0,10,dt);R.rotation.set(0,-s.yaw,s.pl);
    const wob=sin(s.ph*2*TAU);B.body.position.y=.2+abs(sin(s.ph*TAU))*.014*m+sin(t*30)*.0012+al*.015;B.body.rotation.set(wob*.035*m,0,wob*.02*m+al*.07);
    B.key.rotation.y=s.k;B.key.position.y=.2+sin(t*2)*.002;B.head.rotation.set(0,-sin(t*1.3+i)*.28*(1-al*.5)-cl(s.turn*.15,-.4,.4),al*.16+sin(t*1.9)*.04);
    const an=A.to(sin(t*2.6+i)*.12+al*.42+wob*.06*m,dt),a2=A2.to(an*.8,dt);for(const d of[1,-1]){B['an'+d].rotation.set(0,d*(-.15+sin(t*3.1+d)*.16),an);B['an2'+d].rotation.set(0,0,a2);
      for(let j=0;j<3;j++){const ph=fr(s.ph+((j+(d>0?0:1))%2)*.5),st=.56,sw=ph<st?.5-ph/st:-.5+(ph-st)/(1-st),up=ph<st?0:sin((ph-st)/(1-st)*PI);B['l'+d+j].rotation.set(-d*up*.34*m,-d*(sw*.8*m)+d*(j-1)*.42*1,0)}}
    setBlob(bl,f,g.x,g.z,.46,1);const pu=.5+.5*sin(t*3);rr.m.uniforms.t.value=t;rr.m.uniforms.o.value=.42+al*.35+pu*.08;rr.m.uniforms.c.value.copy(C_EYE).lerp(g.st=='chase'?C_CH:C_SUS,al);rr.set(f,g.x,g.z,g.range||(MH.core&&MH.core.K?MH.core.K.FOOT:2.2),.035+al*.02)},dispose(){rig.free();rr.dispose()}}}

/* ================= MECHANICAL EYE ================= */
let eyDef;
function eyeDef(){ if(eyDef)return eyDef;const D=eyDef=new Def(),q0=LQ;LQ=.55;const BR='#e0a53e',BR2='#a86f28',TL='#2fa7a0';
  D.bone('rod').bone('yoke').bone('ball','yoke').bone('iris','ball',.17,0,0).bone('lidU','ball').bone('lidD','ball');
  D.add('rod',def(new T.CylinderGeometry(.028,.028,1,12),v=>v.y+=.5),BR2,M.brass);
  D.add('yoke',def(new T.TorusGeometry(.235,.022,8,24,PI),v=>{const x=v.x;v.x=v.z;v.z=x}),BR2,M.brass).add('yoke',cyl(.06,.045,.07,16),BR,M.brass,[0,.255,0]);
  for(const s of[1,-1])D.add('yoke',cyl(.042,.042,.045,14),BR,M.brass,[0,0,s*.222],[PI/2,0,0]);
  D.add('ball',ball(30,22),BR,M.brass,[0,0,0],[0,0,0],.19).add('ball',ring(.187,.013,32),BR2,M.brass,[0,0,0],[0,PI/2,0]).add('ball',cyl(.125,.14,.06,28),BR2,M.brass,[.155,0,0],[0,0,-PI/2]).add('ball',ball(26,16),TL,[.06,0,.5,0],[.16,0,0],[0,0,0],[.05,.112,.112]);
  for(let i=0;i<8;i++)D.add('ball',ball(6,5),'#f4cd77',M.brass,[.178,cos(i*PI/4)*.128,sin(i*PI/4)*.128],[0,0,0],.012);
  D.add('ball',ball(16,12),TL,M.brass,[-.17,0,0],[0,0,0],[.05,.08,.08]);
  D.add('iris',ring(.062,.012,24),'#d8fff8',M.glow,[.03,0,0],[0,PI/2,0]).add('iris',ball(16,12),'#08262c',M.shine,[.02,0,0],[0,0,0],[.028,.048,.048]).add('iris',ball(8,6),'#ffffff',M.glow,[.046,.02,-.016],[0,0,0],.011);
  D.add('lidU',gS(.203,26,10,0,TAU,0,PI/2),TL,M.brass).add('lidD',gS(.196,26,10,0,TAU,PI/2,PI/2),BR2,M.brass);
  LQ=q0;return D.bake(2.4)}
function makeEye(c,i){const rig=eyeDef().make(gm().skin),B=rig.b,G=new T.Group(),gl=glowSprite(new T.Color('#3aa6e8'),.6,.6);G.add(rig.root,gl);const s={yaw:c.a,lid:0,sus:0,init:0,ir:1},v=new T.Vector3(),J=new Sp(140,9);B.yoke.rotation.order='YXZ';
  const s0={y:null};
  return{group:G,b:B,sync(c,dt,t,f){dt=cl(dt||0,0,.05);const fl=f(c.x,c.z),top=(MH.WALL||4.6),y=c.y-fl>1.2?c.y:min(fl+2.9,top-.45);s.sus=damp(s.sus,c.sus||0,10,dt);const off=c.cool>0?1:0;s.lid=damp(s.lid,off,9,dt);
    const y0=s.yaw;s.yaw+=wrap(c.a-s.yaw)*(1-exp(-20*dt));const j=J.to((s.yaw-y0)/max(dt,1e-3)*.05,dt);
    rig.root.position.set(c.x,y,c.z);B.rod.position.y=.26;B.rod.scale.y=max(.05,top-y-.26);B.yoke.rotation.set(j*.4,-s.yaw,0);const reach=(c.range||5)*.62;B.ball.rotation.z=-atan2(y-fl,reach)*(1-.0*s.lid)-s.lid*.35+sin(t*1.7+i)*.02;
    B.lidU.rotation.z=lerp(.5,-1.1,s.lid)-s.sus*.0;B.lidD.rotation.z=lerp(-.5,.45,s.lid);s.ir=damp(s.ir,1-.35*s.sus+.05*sin(t*2.3),12,dt);B.iris.scale.set(1,s.ir,s.ir);
    rig.root.updateMatrixWorld(true);v.set(.25,0,0).applyMatrix4(B.ball.matrixWorld);G.worldToLocal(v);gl.position.copy(v);gl.material.color.setRGB(.05,.4,.8).lerp(C_CH,ss(0,.6,s.sus));gl.material.opacity=.6*(1-s.lid);gl.scale.setScalar(.6+.35*s.sus+.03*sin(t*4))},dispose(){rig.free();gl.material.dispose()}}}

/* ================= VISION FANS ================= */
const NA=44,NR=9;
function makeFan(){
  const nv=(NA+1)*(NR+1),g=new T.BufferGeometry(),P=new Float32Array(nv*3),U=new Float32Array(nv*2),I=[];
  for(let i=0;i<=NA;i++)for(let j=0;j<=NR;j++){const k=i*(NR+1)+j;U[k*2]=i/NA*2-1;if(i<NA&&j<NR)I.push(k,k+1,k+NR+1,k+1,k+NR+2,k+NR+1)}
  g.setAttribute('position',new T.BufferAttribute(P,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.BufferAttribute(U,2).setUsage(T.DynamicDrawUsage));g.setIndex(I);g.boundingSphere=new T.Sphere(new T.Vector3(),1);
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,uniforms:{c:{value:C_PAT.clone()},o:{value:1},t:{value:0},k:{value:0}},blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
   vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   // mostly additive light with a little cover, so the colour still reads on bright parquet
   fragmentShader:`varying vec2 u;uniform vec3 c;uniform float o,t,k;void main(){float r=u.y,s=abs(u.x);
    float body=.50*pow(max(1.-r*.86,.01),1.25)*(1.-smoothstep(.93,1.,s)*.35);
    float edge=(smoothstep(.95,.985,s)*(1.-r*.75)+smoothstep(.955,.985,r)*.75)*.42;
    float wave=.09*smoothstep(.75,1.,sin((r*3.-t*(.5+k*1.4))*6.2832))*(1.-r);
    float a=(body+edge+wave*(1.+k))*o*smoothstep(.02,.1,r);
    a*=1.+.25*k;gl_FragColor=vec4(c*a,a*(.42+.5*k));}`});
  const me=new T.Mesh(g,m);me.renderOrder=3;let hue=0;
  return{mesh:me,set(W,o,dt,t,cam,c,hot,vis){me.visible=vis>.01;if(vis<=.01)return;
    const u=m.uniforms;if(!hue){u.c.value.copy(c);hue=1}else u.c.value.lerp(c,1-exp(-9*dt));u.k.value=damp(u.k.value,hot,8,dt);u.t.value=t;u.o.value=vis;
    const h=o.half||.5,R=o.range||5;
    for(let i=0;i<=NA;i++){const a=o.a+(i/NA*2-1)*h,d=min(R,rayAt(W,o.x,o.z,a,R)),ca=cos(a),sa=sin(a);let py=null;
      for(let j=0;j<=NR;j++){const q=d*j/NR,k=i*(NR+1)+j,x=o.x+ca*q,z=o.z+sa*q,b=max(0,q-.06),y=floorAt(W,o.x+ca*b,o.z+sa*b);P[k*3]=x;P[k*3+1]=y+.035;P[k*3+2]=z;U[k*2+1]=q/R}}
    g.attributes.position.needsUpdate=g.attributes.uv.needsUpdate=true;{const e=min(h,PI/2),l=R*.5;g.boundingSphere.center.set(o.x+cos(o.a)*l,o.y||0,o.z+sin(o.a)*l);g.boundingSphere.radius=max(l,hypot(R*cos(e)-l,R*sin(e)))+.8}},dispose(){g.dispose();m.dispose()}}}

/* ================= PUBLIC ================= */
function create(W,who){
  const group=new T.Group(),mag=makeThief(who),f=(x,z)=>floorAt(W,x,z),soft=W.time=='day'?.62:1;group.add(mag.group);
  const A=W.gs.map((g,i)=>{const a=g.kind=='beetle'?makeBeetle(g,i):makeHare(g,i);if(g.kind!='beetle'){a.fan=makeFan();group.add(a.fan.mesh)}a.st=g.st;group.add(a.group);return a});
  const E=(W.cams||[]).map((c,i)=>{const a=makeEye(c,i);a.fan=makeFan();group.add(a.group,a.fan.mesh);return a});
  const Q={};let nt=(W.thrown||[]).length,seen=0;const had=new Set((W.loot||[]).filter(l=>l.got).map(l=>l.id));
  return{group,mag,sync(W,dt,time){
    const p=W.p;let hot=0,near=null,nd=5.5;
    W.gs.forEach((g,i)=>{const a=A[i];if(g.st=='chase'&&a.st!='chase')hot=1;a.st=g.st;const d=hypot(g.x-p.x,g.z-p.z);if(d<nd&&abs(g.y-p.y)<2){nd=d;near=g}
      g.torch=!!(W.elec&&W.elec.on===false);a.sync(g,dt,time,f,p,soft,W.arrest?W.arrest.wig:0);if(a.fan)a.fan.set(W,g,dt,time,0,g.st=='chase'?C_CH:g.st=='look'||g.sus>.15?C_SUS:C_PAT,g.st=='chase'?1:g.st=='look'||g.sus>.15?.85:0,g.st=='chase'?lerp(soft,1,.6):soft*(g.phone?.45:1))});
    (W.cams||[]).forEach((c,i)=>{const a=E[i];if(c.cool>0&&!a.cd&&dt)hot=1;a.cd=c.cool>0;a.vis=damp(a.vis==null?1:a.vis,a.cd?0:1,8,dt);a.sync(c,dt,time,f);a.fan.set(W,c,dt,time,1,c.sus>.05?C_CH:C_EYE,c.sus>.05?1:.75,a.vis*soft)});
    if(hot&&!p.pose)mag.startle();const n=(W.thrown||[]).length;if(n>nt)mag.toss();nt=n;
    if(p.carry!=seen){seen=p.carry;for(const l of W.loot||[])if(l.got&&!had.has(l.id)){had.add(l.id);Q.kind=l.k}}
    Q.x=p.x;Q.z=p.z;Q.y=p.y;Q.a=p.a;Q.speed=p.speed;Q.air=p.air||0;Q.vy=p.vy;Q.sneak=p.sneak;Q.pose=p.pose;const jb=W.job&&JOB[W.job.game],bg=p.bag?p.bag.length:0;if(bg<(Q.bag||0)&&W.status=='play'&&(W.vanN||0)>(Q.van||0))Q.thr=.85;Q.bag=bg;Q.van=W.vanN||0;Q.thr=max(0,(Q.thr||0)-dt);Q.act=W.status!='play'?null:Q.thr>0?'throw':jb||(p.emote||(p.dance?'dance':p.snatch?'snatch':null));Q.rolls=bg;
    if(p.held&&W.status=='play'){Q.act=p.held=='cell'?p.emote||'jailed':p.held;Q.speed=Q.air=0;Q.k=W.arrest?W.arrest.k:0;Q.wig=W.arrest?W.arrest.wig:0;Q.bag=Q.rolls=0}
    Q.taking=p.taking||(W.job&&!jb&&!p.held?.6:0);Q.carry=max(p.carry||0,bg);Q.reach=Q.listen=!!W.crack;Q.cheer=W.status=='won';Q.caught=W.status=='caught';
    mag.sync(Q,dt,time,f,near)},
   dispose(){mag.dispose();for(const a of A){a.dispose();a.fan&&a.fan.dispose()}for(const a of E){a.dispose();a.fan.dispose()}}}}

/* the chosen bunny alone, for the menu, with a small painting under one arm */
function hero(who){
  const mag=makeThief(who),C=mag.C,zero=()=>0,P={x:0,z:0,y:0,a:0,speed:0,sneak:false,pose:false,taking:0,carry:3,hold:true,wave:0};let last=null;
  const pic=new T.Group(),fr1=new T.Mesh(new T.BoxGeometry(.30,.24,.028),new T.MeshStandardMaterial({color:col('#d9a441'),roughness:.35,metalness:.3,emissive:col('#5a3a10'),emissiveIntensity:.35}));fr1.castShadow=true;
  const mt=new T.MeshStandardMaterial({roughness:.8,color:col('#e2705c')});try{if(MH.art&&MH.art.paint){const x=new T.CanvasTexture(MH.art.paint(7,256,196));x.encoding=T.sRGBEncoding;mt.map=x;mt.color.set(0xffffff)}}catch(e){}
  const art=new T.Mesh(new T.PlaneGeometry(.25,.19),mt);art.position.z=-.0155;art.rotation.y=PI;pic.add(fr1,art);const a=-1.05,y=C.arm[0]-.17,r=C.surf(a,y,.055);pic.position.set(...r);pic.rotation.set(-.06,-.62,.08);mag.b.torso.add(pic);
  return{group:mag.group,mag,sync(time){const dt=last==null?0:cl(time-last,0,.05);last=time;const c=time%11;P.wave=ss(1,1.35,c)*(1-ss(3.0,3.4,c));mag.sync(P,dt,time,zero,null)},
    dispose(){mag.dispose();fr1.geometry.dispose();fr1.material.dispose();art.geometry.dispose();mt.map&&mt.map.dispose();mt.dispose()}}}
/* one character for the team mode. kind 'bunny' or 'sergeant'; state={x,z,y,a,speed,sneak,pose,act,carry}.
   opts: outfit (any seed, or {hat,neck,bag,hatColor,scarf,bagColor}; see MH.actors.OUTFIT), floor(x,z) -> height for feet on stairs, detail 'full' | 'far' to force one.
   dance (a loop, for guards too), fuse (busy at the power box, guards too), snatch (the reach for a guard's key). A Sergeant also takes key (0 = gone from the belt; nothing given = he has it) and torch (lights out: a torch instead of
   the lantern; give W in the options so that its light stops at walls). air may be metres: when he falls to a lower floor, y drops and air grows by the same amount in the same step.
   act also takes party.js's lean, laugh, stare, photo, climb and stun; the emotes wave, laugh, clap, cry and faint (guards too); pinned (face down) and a Sergeant's cuffing (on one knee); cuffs:true puts handcuffs on a bunny; hostage (paws up, may walk) and wrapped (in toilet paper); a name it does not know just means standing about.
   Nothing here knows a role: a thief in disguise and a computer visitor with the same state look the same. carry shows a big wrapped parcel (true), a paper bag from the food truck ('food') or a rolled canvas ('canvas'), so pass it only when others may see it.
   own:true marks the viewer's own bunny, which then always gets full detail. air is the height of a jump (vy optional). Also: phone, eat, photo, cut, sketch, throw, knock. A Sergeant takes phone, knock, eat, whistle, inspect, win and chat,
   and two seats: sit (the desk of the security room) and stall (the toilet of a cubicle; phone:true gives him his phone there). Pass the plain floor height and
   his plain spot, W.desk or the middle of the cubicle, with a = the way he looks (out of the door): the figure moves itself onto the seat. seat:{x,z} overrides the toilet's place.
   Jail: a Sergeant with carry = the id of a thief holds him on his shoulder, act 'throw' throws. The bunny: act 'carried' with exactly the guard's x, z, y and a (the figure
   hangs itself over his right shoulder), 'thrown' with k 0..1 while x, z go from the guard into the cell (the arc is in here), 'jailed' sits sadly on the floor. wig 0..1 on both of them (nothing = 0): the bunny squirms, the guard staggers. */
const FIG=[],NEAR=5.5,MANY=2,MID=8,SHADE=10; // metres from the camera: full detail (and how many), plain, plainest; and how far shadows reach
function figure(kind,who,opts){const o=opts||{},flat={y:0},f=typeof o.floor=='function'?o.floor:()=>flat.y;
  if(kind=='sergeant'){let n=typeof who=='number'&&isFinite(who)?abs(who|0):0;if(typeof who=='string')for(const c of who)n+=c.charCodeAt(0);const a=makeHare({},n),g={};
    return{group:a.group,sync(q,dt,t){const v=q.speed||0;flat.y=q.y||0;g.x=q.x;g.z=q.z;g.y=q.y||0;g.a=q.a||0;g.speed=v;g.act=q.act;g.phone=!!q.phone;g.seat=q.seat;g.key=q.key;g.torch=!!q.torch;g.W=o.W;g.carry=typeof q.carry=='number'||!!q.carry;g.wig=q.wig;g.air=+q.air||0;g.sus=0;g.st=v>2.4?'chase':q.act=='inspect'||q.act=='gaze'?'look':'patrol';a.sync(g,dt,t,f,null)},dispose(){a.dispose()}}}
  const out=outfit(o.outfit==null?String(who):o.outfit);let h=0;for(const c of JSON.stringify(out))h=(h*31+c.charCodeAt(0))%997;
  const a=makeThief(who,{out,ph:h*.37,sd:h}),me={d:0,seen:0,near:true},P={kind:'f'};let now=0;FIG.push(me);
  a.mesh.userData.hook=()=>{me.seen=now;a.mesh.userData.k=me.near||me.d<(FAR?14:MID)?0:1};
  return{group:a.group,sync(q,dt,t){now=t;if(me.seen>t)me.seen=t;P.x=q.x;P.z=q.z;P.y=flat.y=q.y||0;P.a=q.a||0;P.speed=q.speed||0;P.air=+q.air||0;P.vy=q.vy;P.sneak=!!q.sneak;P.pose=!!q.pose||q.act=='pose';P.food=q.carry=='food'||q.food?1:0;P.rolls=q.carry=='canvas'||q.roll?1:0;P.carry=q.carry&&!P.food&&!P.rolls?1:0;const act=P.pose?null:q.act||null;P.taking=act=='take'?1:0;P.caught=act=='caught';P.cheer=act=='win';P.act=act;P.k=q.k;P.wig=q.wig;P.cuffs=!!q.cuffs;if(act=='carried'||act=='thrown')P.speed=0;
      me.d=q.own?0:away(P.x,P.y+.6,P.z);const live=FAR||t-me.seen<.6,edge=me.near?.5:0;a.shade(me.d<(FAR?14:live?SHADE:5));let n=0;for(const e of FIG)if(e!=me&&e.near&&e.d<me.d-edge)n++;const near=o.detail?o.detail!='far':me.d<(FAR?8:n?4:NEAR)+(me.near?FAR?2:1:0)&&n<(FAR?4:MANY)&&live;if(near!=me.near){me.near=near;a.detail(near)}
      near?a.sync(P,dt,t,f,null):a.far(P,dt,t)},
    dispose(){const i=FIG.indexOf(me);if(i>=0)FIG.splice(i,1);a.dispose()}}}
MH.actors={create,hero,figure,outfit,OUTFIT,eye};
})();
