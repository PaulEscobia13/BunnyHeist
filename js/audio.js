// BunnyHeist audio: everything is synthesised with WebAudio. Fails silently where audio is blocked.
// Muting is one switch for all of it: the way out closes at once, nothing new is made, and then the whole engine sleeps. The choice is kept, and shared with other tabs of the game.
window.MH=window.MH||{};
(()=>{
let ac=null,master,mus,bed,party,fx,wet,trem,noiseB,pluckB,L={},muted=false,hushed=0,sleepT=0,state=null,tempo=100,next=0,beat=0,quiet=0;
const last={},out={},TRIM={jump:3,land:3,spot:2.4,click:4,miss:2.2,clink:2.6,hoo:1.6,puff:2.2,step:4,key:1.8,door:1.6,beam:1.8,win:.9,lose:.8,photo:2.4,pencil:3,flush:2.2,knock:2,van:1.8,phone:2.4,munch:2.6,pop:2.6,stamp:1.8,throw:2.4,clang:1.6,radio:2,thud:1.8,alert:1.6,poweroff:1.6,poweron:1.8,spark:2.2,jingle:2.2,hop:2.6,prison:1.05,tape:2.6,wiggle:2.4,popfree:2},safe=f=>(...a)=>{try{return f(...a)}catch{}};
const KEEP='bunnyheist-sound',kept=()=>{try{return localStorage.getItem(KEEP)==='off'}catch{return false}};muted=kept();
const hz=m=>440*2**((m-69)/12);

function build(){
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  const c=new AC(),G=(v,to)=>{const g=c.createGain();g.gain.value=v;g.connect(to);return g};
  const comp=c.createDynamicsCompressor();comp.threshold.value=-16;comp.ratio.value=4;comp.connect(c.destination);
  master=G(muted?0:.8,comp);bed=G(1,master);party=G(0,master);mus=G(.45,bed);for(const n in S)out[n]=G(.9*(TRIM[n]||1),master);
  // small stone-hall reverb from decaying noise
  const sr=c.sampleRate,n=sr*1.7|0,ir=c.createBuffer(2,n,sr);
  for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);let lp=0;for(let i=0;i<n;i++){lp+=(Math.random()*2-1-lp)*.35;d[i]=lp*(1-i/n)**3}}
  const cv=c.createConvolver();cv.buffer=ir;cv.connect(G(.55,master));wet=G(1,cv);
  noiseB=c.createBuffer(1,sr,sr);{const d=noiseB.getChannelData(0);for(let i=0;i<sr;i++)d[i]=Math.random()*2-1}
  // plucked string (Karplus-Strong) at D2, repitched for each note
  const f=73.416,len=sr*1.5|0,per=Math.round(sr/f);pluckB=c.createBuffer(1,len,sr);{const d=pluckB.getChannelData(0);let s=0;
    for(let i=0;i<per;i++){s+=(Math.random()*2-1-s)*.28;d[i]=s}
    for(let i=per;i<len;i++)d[i]=(d[i-per]*.5+d[i-(per-1)]*.5)*.995;
    let m=0;for(let i=0;i<len;i++)m=Math.max(m,Math.abs(d[i]));for(let i=0;i<len;i++)d[i]=d[i]/m*Math.min(1,(len-i)/2000)}
  for(const k of ['calm','alert','chase'])L[k]=G(0,mus);
  L.base=G(0,mus);
  // slow motor tremolo shared by the vibraphone notes
  trem=G(.8,mus);trem.connect(wet);const lfo=c.createOscillator(),lg=c.createGain();lfo.frequency.value=5.2;lg.gain.value=.2;lfo.connect(lg).connect(trem.gain);lfo.start();
  for(const k of ['calm','alert']){L[k+'V']=G(0,trem)}
  ac=c;next=c.currentTime+.1}

// ---- voices ----
function osc(to,f,t,d,v,type='sine',f2,att=.004){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+att);g.gain.exponentialRampToValueAtTime(.0001,t+Math.max(d,att+.02));o.connect(g).connect(to);o.start(t);o.stop(t+d+.05);return g}
function hiss(to,t,d,v,freq,q=1,type='bandpass',att=.003,f2){const s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noiseB;s.loop=true;b.type=type;b.Q.value=q;b.frequency.setValueAtTime(freq,t);if(f2)b.frequency.exponentialRampToValueAtTime(f2,t+d);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+att);g.gain.exponentialRampToValueAtTime(.0001,t+Math.max(d,att+.02));s.connect(b).connect(g).connect(to);s.start(t,Math.random()*.8);s.stop(t+d+.05);return g}
function pluck(to,m,t,v,d=.7,cut=900){const s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain();s.buffer=pluckB;s.playbackRate.value=hz(m)/73.416;b.type='lowpass';b.frequency.setValueAtTime(cut*2.2,t);b.frequency.exponentialRampToValueAtTime(cut*.5,t+d);
  g.gain.setValueAtTime(v,t);g.gain.setValueAtTime(v,t+d*.55);g.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(b).connect(g).connect(to);s.start(t);s.stop(t+d+.02)}
function vibe(to,m,t,v,d=1.3){const f=hz(m);osc(to,f,t,d,v);osc(to,f*3.98,t,d*.28,v*.28);osc(to,f*9.6,t,.05,v*.1)}
const both=(g)=>{g.connect(wet);return g};

// ---- score: eight bars of swung eighths in D minor ----
// chords as [bass root, vibe chord tones]
const CH=[[38,[65,69,72]],[38,[65,69,71]],[34,[65,69,74]],[33,[64,67,70]],[31,[62,65,70]],[29,[60,65,69]],[40,[62,67,70]],[33,[61,67,70]]];
// bass: scale steps above the root, null = rest
const WALK=[[0,null,null,7,null,3,null,null],[0,null,5,null,6,null,null,7],[0,null,null,4,null,7,9,null],[0,null,7,null,null,4,1,null],[0,null,null,7,null,3,null,null],[0,null,4,null,null,7,null,5],[0,null,null,6,null,3,null,null],[0,null,4,null,7,null,3,4]];
// tune: [bar, eighth, note, length]; the second time round it answers itself an octave lower
const TUNE=[[0,3,77,.5],[0,4,76,.4],[0,5,77,.4],[0,7,74,1.4],[1,5,71,.5],[1,6,72,1.4],[2,3,74,.4],[2,4,77,.4],[2,6,81,1.6],[3,3,79,.4],[3,5,76,.4],[3,6,73,1.4],[4,2,74,.4],[4,3,77,.4],[4,5,79,1.6],[5,4,77,.4],[5,5,76,.4],[5,7,72,1.2],[6,3,74,.4],[6,4,70,.4],[6,6,67,1.4],[7,2,69,.4],[7,4,73,.4],[7,6,76,1.5]];
function tick(t,len){const e=beat%8,bar=(beat>>3)%8,pass=(beat>>6)%3,[root,ch]=CH[bar],q=60/tempo;
  const w=WALK[bar][e];if(w!=null)pluck(L.base,root+w,t,e?.62:.8,q*1.25);
  if(e%4==2)hiss(L.base,t,.07,.13,5200,.8);                                  // brush tap
  if(e%2==0)hiss(L.base,t,q*.8,.035,2600,.6,'bandpass',q*.4,4200);           // brush sweep
  if(pass<2)for(const [b,x,m,d] of TUNE)if(b==bar&&x==e)vibe(L.calmV,m-(pass?12:0),t,.15,d*1.5);
  if(pass==2&&(e==1||e==6))ch.forEach((m,i)=>vibe(L.calmV,m,t+i*.012,.07,1.1));
  // alert: ticking high pair, extra tap, low tremble
  if(e%2)vibe(L.alertV,ch[(beat>>1)%3]+12,t,.09,.35);
  hiss(L.alert,t,.035,e%2?.05:.09,8200,1.2);
  if(e==0)[0,1].forEach(i=>osc(L.alert,hz(root+12+i*6),t,q*3.6,.07,'triangle',0,q*1.4));
  // chase: running bass, brushed backbeat, stabs
  pluck(L.chase,root+12+[0,0,3,0,6,0,7,6][e],t,.6,q*.45,1500);
  if(e%4==2){hiss(L.chase,t,.14,.42,1900,.6);osc(L.chase,190,t,.09,.25,'triangle',120)}
  if(e%4==0)osc(L.chase,95,t,.16,.6,'sine',45);
  if((e==3||e==6)&&bar%2==0||(bar%2&&e==1))ch.forEach(m=>osc(L.chase,hz(m),t,.13,.075,'sawtooth'));
}
const MIX={calm:{base:1,calm:1,calmV:1},alert:{base:1,calm:.5,calmV:.35,alert:1,alertV:1},chase:{base:.7,alert:.7,alertV:.45,chase:1}},SPD={calm:98,alert:108,chase:138};
function music(s){if(!ac||muted)return;s=MIX[s]?s:null;const now=ac.currentTime;
  if(s!==state){const m=MIX[s]||{},slow=s=='chase'?.12:s?.7:.35;for(const k in L)L[k].gain.setTargetAtTime(m[k]||0,now,slow);if(s&&!state&&now>quiet){beat=0;next=now+.08;tempo=SPD[s]}state=s;if(!s)quiet=now+1.6}
  if(ac.state!='running'||(!s&&now>quiet))return;
  if(next<now-.25)next=now+.03;
  tempo+=((SPD[s]||tempo)-tempo)*.02;
  while(next<now+.14){const q=30/tempo,sw=beat%2?.84:1.16;tick(next,q);next+=q*sw;beat++}}
// the dance tune: four silly bars (8 seconds, two rounds of the dance), oom-pah, a kazoo and paws clapping
const KAZ=[[0,0,67,1],[0,1,71,1],[0,2,69,.5],[0,3,74,1.6],[0,5,71,.5],[0,6,67,1.5],[1,0,72,.5],[1,1,72,.5],[1,2,76,1],[1,4,73,.5],[1,5,74,2.4],[2,0,79,.5],[2,2,78,.5],[2,3,74,1],[2,4,71,.5],[2,6,69,.5],[2,7,68,.5],[3,0,69,1],[3,2,66,1],[3,4,67,.5],[3,6,55,1]];
const OOM=[[43,[59,62]],[48,[60,64]],[43,[59,62]],[50,[60,66]]];
let dNext=0,dBeat=0,dHeard=-9,dVol=0;
function jig(t){const e=dBeat%8,b=(dBeat>>3)%4,[root,ch]=OOM[b];fx=party;
  if(e%4==0){osc(fx,hz(root-(e?5:0)),t,.2,.5,'triangle',hz(root-(e?5:0))*.94,.012);osc(fx,hz(root-12),t,.14,.35)}
  if(e%2==1&&!(b==3&&e>4))ch.forEach(m=>osc(fx,hz(m),t,.09,.07,'square'));
  if(e==2||e==6||b==3&&e==7){hiss(fx,t,.06,.42,1500,1.1);hiss(fx,t+.012,.05,.25,2300,1)}
  for(const [B,x,m,d] of KAZ)if(B==b&&x==e){const l=d*.25,f=hz(m);osc(fx,f*.94,t,l,.1,'sawtooth',f*1.01,.02);osc(fx,f*2,t,l,.045,'square',f*2.03,.02)}
  if(b==3&&e==7)osc(fx,240,t,.2,.3,'sine',900,.02)} // boing, and again
// call it every frame while somebody near is dancing; v: how loud, 0 to 1. It fades by itself a moment after the last call.
function dance(v=1){if(!ac||muted||ac.state!='running')return;const now=ac.currentTime;v=Math.max(0,Math.min(1,+v||0));if(v<=0)return;
  if(now-dHeard>.6){dBeat=0;dNext=now+.05;dVol=0}dHeard=now;
  if(Math.abs(v-dVol)>.03||!dVol){dVol=v;for(const [p,x] of [[party,v*.7],[bed,1-.85*v]]){p.gain.cancelScheduledValues(now);p.gain.setTargetAtTime(x,now,.08)}clearTimeout(dance.t);watch()}
  if(dNext<now-.2)dNext=now+.02;while(dNext<now+.14){jig(dNext);dNext+=.25;dBeat++}}
function watch(){dance.t=setTimeout(safe(()=>{const now=ac.currentTime;if(now-dHeard<.3)return watch();dVol=0;party.gain.cancelScheduledValues(now);party.gain.setTargetAtTime(0,now,.12);bed.gain.cancelScheduledValues(now);bed.gain.setTargetAtTime(1,now,.4)}),160)}
const duck=(d)=>{const t=ac.currentTime;mus.gain.cancelScheduledValues(t);mus.gain.setTargetAtTime(.12,t,.05);mus.gain.setTargetAtTime(.45,t+d,.5)};

// ---- effects ----
let foot=0;
const S={
 take(t){[74,78,81,86].forEach((m,i)=>{const g=both(ac.createGain());g.connect(fx);vibe(g,m,t+i*.065,.24,.8)});hiss(fx,t,.16,.12,3000,.7,'bandpass',.05,7000)},
 spot(t){for(const [m,d] of [[62,0],[68,0],[74,.09],[80,.09]])osc(fx,hz(m),t+d,.42,.13,'sawtooth',hz(m+1));osc(fx,110,t,.35,.4,'triangle',55);hiss(both(fx),t,.2,.12,2200,.6)},
 click(t){hiss(fx,t,.025,.5,3400,3);osc(fx,1250,t,.04,.16,'square',800);osc(fx,240,t+.012,.06,.25,'triangle',150)},
 miss(t){osc(fx,150,t,.3,.34,'sawtooth',62);hiss(fx,t,.22,.3,700,1.4);osc(fx,97,t+.05,.25,.25,'square',58)},
 clink(t){[[2350,0],[3520,.004],[2790,.11],[4180,.115],[2350,.19]].forEach(([f,d],i)=>osc(fx,f,t+d,.22-.03*i,.13-.018*i));hiss(fx,t,.02,.2,6500,2)},
 hoo(t){const o=(d,f,to,l)=>{osc(fx,f,t+d,l,.2,'triangle',to,.04);osc(fx,f*2.02,t+d,l*.9,.07,'sawtooth',to*2,.05);hiss(fx,t+d,l,.05,620,2.5,'bandpass',.05)};o(0,150,128,.17);o(.24,138,212,.34)}, // a gruff old "hrm, hm?"
 puff(t){hiss(fx,t,.75,.55,1500,.6,'lowpass',.02,220);osc(fx,170,t,.3,.4,'sine',48);hiss(fx,t+.08,.9,.08,4200,.5,'highpass',.2)},
 win(t){duck(2.6);[[62,0],[66,.13],[69,.26],[74,.39],[73,.56],[74,.69],[78,.82],[81,1]].forEach(([m,d])=>{const g=both(ac.createGain());g.connect(fx);vibe(g,m,t+d,.22,1.4)});[[38,0],[45,.39],[33,.69],[38,1]].forEach(([m,d])=>pluck(fx,m+12,t+d,.6,.6));hiss(fx,t+1,1.1,.09,7000,.5,'highpass',.01)},
 lose(t){duck(2.4);[[65,0],[64,.22],[62,.44],[56,.7]].forEach(([m,d])=>{osc(fx,hz(m),t+d,.4,.12,'sawtooth',hz(m-1));osc(fx,hz(m-12),t+d,.4,.16,'triangle')});pluck(fx,38,t+.7,.8,1);osc(fx,80,t+.7,.5,.4,'sine',38)},
 jump(t){osc(fx,210,t,.12,.12,'sine',390);hiss(fx,t,.06,.08,1500,1)},
 land(t){osc(fx,120,t,.1,.22,'sine',60);hiss(fx,t,.05,.16,700,1)},
 step(t){foot^=1;hiss(fx,t,.045,.11,foot?1250:980,1.2);osc(fx,foot?165:140,t,.06,.1,'sine',80)},
 key(t){[0,.07,.13,.24].forEach((d,i)=>{osc(fx,2900+i*310,t+d,.14,.1);osc(fx,4700+i*190,t+d,.09,.05)});[79,86].forEach((m,i)=>vibe(fx,m,t+.3+i*.09,.18,.8))},
 clang(t){osc(fx,150,t,.12,.6,'triangle',70);[[523,.5],[787,.34],[1290,.2]].forEach(([f,v],i)=>osc(fx,f,t+.01,.9-i*.2,v*.4,'square',f*.985));hiss(fx,t,.05,.4,3200,2);osc(fx,210,t+.2,.1,.25,'triangle',120)}, // the cell door
 door(t){hiss(fx,t,.03,.4,2600,2);osc(fx,200,t+.03,.09,.3,'triangle',110);osc(fx,88,t+.12,.55,.12,'sawtooth',128);hiss(fx,t+.12,.6,.1,520,2,'bandpass',.15,900);osc(fx,70,t+.66,.18,.5,'sine',42)},
 photo(t){hiss(fx,t,.03,.5,5200,2);hiss(fx,t+.07,.05,.4,3000,2);osc(fx,1500,t+.12,.4,.07,'sine',3400,.05)},                          // click, clack, and the flash charging again
 pencil(t){[0,.09,.17,.3,.38].forEach((d,i)=>hiss(fx,t+d,.075,.2,i%2?3600:2700,2.6,'bandpass',.02,i%2?2500:4200))},                   // scribble scribble
 flush(t){hiss(fx,t,.05,.3,1800,2);hiss(fx,t+.06,1.3,.42,1500,.9,'bandpass',.12,300);osc(fx,260,t+.5,.75,.08,'sine',90,.2);[.95,1.12,1.25].forEach((d,i)=>osc(fx,190+i*50,t+d,.1,.16,'sine',420+i*60,.02))}, // whoosh, then blub blub blub
 knock(t){[0,.15,.38].forEach(d=>{osc(fx,210,t+d,.09,.5,'triangle',120);hiss(fx,t+d,.03,.35,900,1.5)})},
 van(t){osc(fx,105,t,.32,.8,'sine',38);osc(fx,190,t,.12,.3,'triangle',80);hiss(fx,t,.12,.35,420,1);[.13,.24,.33].forEach((d,i)=>{osc(fx,520-i*70,t+d,.07,.09/(i+1),'square',400);hiss(fx,t+d,.05,.12/(i+1),1700,2)});osc(fx,300,t+.4,.35,.05,'sawtooth',240,.05)}, // thud, rattle, and a tired spring
 phone(t){osc(fx,1320,t,.07,.14,'square');osc(fx,1760,t+.09,.1,.14,'square')},
 munch(t){[0,.17,.34].forEach((d,i)=>{hiss(fx,t+d,.09,.4,1500-i*200,.9,'bandpass',.004,600);osc(fx,170,t+d+.02,.06,.12,'triangle',110)});osc(fx,150,t+.56,.16,.2,'sine',260,.03)}, // crunch crunch crunch, gulp
 pop(t){osc(fx,330,t,.07,.3,'sine',900,.006);hiss(fx,t,.012,.16,3000,1)},
 stamp(t){osc(fx,150,t,.16,.7,'sine',55);hiss(fx,t,.06,.45,700,1);hiss(fx,t+.09,.05,.1,3200,2)},
 thud(t){S.van(t)},
 radio(t){hiss(fx,t,.09,.3,2400,3);[0,.07,.15,.21,.3].forEach((d,i)=>osc(fx,[620,480,700,430,560][i],t+.1+d,.055,.1,'square'));hiss(fx,t+.48,.07,.3,2600,3)}, // krrk, blah blah, krrk
 throw(t){hiss(fx,t,.28,.2,700,1.6,'bandpass',.1,2600)},
 beam(t){osc(fx,740,t,.6,.16,'sawtooth',60);osc(fx,745,t,.6,.12,'square',58);hiss(fx,t,.12,.25,4800,2,'bandpass',.002,1400);osc(fx,64,t+.5,.3,.4,'sine',36)},
 alert(t){[[72,0],[76,.13],[72,.3]].forEach(([m,d])=>{const g=both(ac.createGain());g.connect(fx);vibe(g,m,t+d,.15,.5)});hiss(fx,t,.05,.05,2400,2)}, // soft: ting-tong-ting, something is up
 poweroff(t){duck(1.6);osc(fx,220,t,1.1,.3,'sawtooth',28,.01);osc(fx,331,t,.9,.14,'square',36,.01);hiss(fx,t,.05,.5,2600,2);osc(fx,70,t+.95,.3,.5,'sine',34);hiss(fx,t+.1,.9,.1,1800,.8,'lowpass',.02,120)}, // wheeeooow, clunk
 poweron(t){hiss(fx,t,.04,.5,1700,2);osc(fx,120,t,.1,.4,'triangle',60);osc(fx,45,t+.1,.8,.28,'sawtooth',220,.2);osc(fx,60,t+.1,.8,.12,'square',440,.3);[74,78,81].forEach((m,i)=>vibe(fx,m,t+.75+i*.08,.2,.8))},
 spark(t){[0,.03,.05,.11,.13,.19].forEach((d,i)=>hiss(fx,t+d,.022,.45-.05*i,[5200,3100,6800,4200,7600,3600][i],1.5));osc(fx,118,t,.2,.12,'sawtooth',124);osc(fx,2400,t+.11,.05,.1,'square',700)},
 jingle(t){[0,.05,.09,.17,.22,.31].forEach((d,i)=>{const f=[3100,3900,3400,4300,3650,3000][i];osc(fx,f,t+d,.16,.1);osc(fx,f*1.52,t+d,.09,.05);hiss(fx,t+d,.012,.12,7000,2)})}, // a bunch of keys on the move
 hop(t){osc(fx,230,t,.16,.2,'sine',620,.012);osc(fx,460,t+.02,.12,.05,'triangle',1240);hiss(fx,t+.05,.16,.1,900,1,'bandpass',.05,2600);osc(fx,900,t+.17,.06,.08,'square',700)}, // over the fence, a tick of the paw on the rail
 prison(t){duck(1.8);osc(fx,92,t,.5,.22,'sawtooth',120,.06);hiss(fx,t,.5,.14,600,2,'bandpass',.15,1100);osc(fx,120,t+.52,.25,.8,'triangle',48);[[311,.5],[466,.34],[739,.22],[1108,.12]].forEach(([f,v],i)=>{const g=both(ac.createGain());g.connect(fx);osc(g,f,t+.53,1.5-i*.3,v*.4,'square',f*.985)});hiss(fx,t+.52,.07,.5,2800,2);[.95,1.1].forEach(d=>{osc(fx,260,t+d,.07,.3,'triangle',130);hiss(fx,t+d,.02,.3,3400,3)})}, // a heavy door, then the lock turns twice
 tape(t){hiss(fx,t,.42,.42,1500,2.2,'bandpass',.03,4600);for(let i=0;i<9;i++)hiss(fx,t+.02+i*.042,.018,.22,2600+i*260,3);hiss(fx,t+.47,.035,.5,3200,2);osc(fx,190,t+.47,.06,.25,'triangle',90)}, // krrrrt, snap
 wiggle(t,x=0){const f=150+190*Math.max(0,Math.min(1,+x||0));foot^=1;osc(fx,f,t,.09,.24,'sine',f*(foot?2.1:1.8),.01);osc(fx,f*1.9,t+.08,.11,.12,'sine',f*1.15,.012);hiss(fx,t,.08,.12,foot?1100:850,1,'bandpass',.015,1900)}, // cloth and a soft boing; x: how full the bar is, 0 to 1, higher and higher
 popfree(t){hiss(fx,t,.16,.35,1200,1.2,'bandpass',.02,4600);osc(fx,260,t+.1,.09,.5,'sine',1150,.005);hiss(fx,t+.11,.02,.3,3000,1);osc(fx,420,t+.2,.34,.16,'sine',1500,.03);[79,84,88].forEach((m,i)=>vibe(fx,m,t+.34+i*.07,.17,.6))}, // rip, pop, wheee
};
// what is still ringing is cut off within a hundredth of a second; coming back takes a little longer, so that it does not click
function shut(){if(!ac)return;const t=ac.currentTime,p=master.gain;p.cancelScheduledValues(t);p.setValueAtTime(p.value,t);p.linearRampToValueAtTime(muted?0:.8,t+(muted?.012:.06));clearTimeout(sleepT);
  if(muted)sleepT=setTimeout(safe(()=>{if(muted)ac.suspend()}),2600);else wake()} // by then every sound that had begun is over, so nothing old comes back later
const wake=()=>{if(ac&&!muted&&ac.state!='running')ac.resume?.()?.catch?.(()=>{})};
function setMuted(b,told){b=!!b;const was=muted;muted=b;if(!told)try{localStorage.setItem(KEEP,b?'off':'on')}catch{}
  if(was!==b){if(!b){if(!ac)build();if(ac)next=ac.currentTime+.05}shut()}try{A.onmute?.(b)}catch{}}
addEventListener('storage',safe(e=>{if(e.key===KEEP||e.key===null)setMuted(kept(),1)})); // muted in another tab: here too
const A=MH.audio={
 unlock:safe(()=>{if(muted)return;if(!ac)build();wake()}),
 play:safe((n,x)=>{if(!ac||muted||hushed||ac.state!='running'||!Object.hasOwn(S,n))return;const t=ac.currentTime;if(t-(last[n]??-1)<.04)return;last[n]=t;fx=out[n];S[n](t+.005,x)}),
 music:safe(music),dance:safe(dance),
 setMuted:safe(b=>setMuted(b)),onmute:null, // onmute(muted): the page draws its buttons again
 quietly(f){hushed++;try{return f()}finally{hushed--}}, // whatever f does makes no sound
 get muted(){return muted},names:Object.keys(S),get context(){return ac}
};
})();
