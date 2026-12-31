// BunnyHeist UI: menu, panels, HUD, touch pad, coaching and the 2D overlay (prompts, minimap, dial, alerts).
window.MH=window.MH||{};
(()=>{
const TAU=Math.PI*2,$=s=>document.querySelector(s),body=document.body;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),hyp=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const adiff=(a,b)=>{let d=(b-a)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d};
const fmt=t=>`${t/60|0}:${String(t%60|0).padStart(2,'0')}`;
const INK='#2b0a16',CREAM='#fff6ea',TEAL='#2fd0c4',GOLD='#ffc94d',AMBER='#ffb02e',RED='#f0384f',CORAL='#ff7d6b',MINT='#8fe3c0',SOFT='#6e3b45';
const calm=matchMedia('(prefers-reduced-motion: reduce)');
// Upgrades: key, name, what it does, first price (level 2 costs double), icon
const UP=[['claw','Soft socks','Quieter feet',300,'sneak'],['talon','Quick paws','Easier stealing games',400,'art'],['bag','Bigger bag','Room for one more piece',350,'bag'],['pocket','Deep pocket','One more trinket',250,'trinket']];
const price=(save,k)=>{const u=UP.find(u=>u[0]==k),v=save?.up?.[k]||0;return u&&v<2?u[3]*(v+1):null};

// The bunnies come from actors.js; this list only stands in when it is missing
const CAST=[['dibs','Dibs','Calls dibs on everything that is not nailed down.','#33507f'],['pudge','Pudge','Came for the art, stayed for the cafe.','#e0a02e'],['noodle','Noodle','Mostly ears and legs, held together by optimism.','#6fc7a4'],['patches','Patches','Falling apart, but in a professional way.','#d9607e'],['crumb','Crumb','Freshly baked. Slightly stolen.','#d98f45'],['moth','Moth','Drawn to anything lit, framed or shiny.','#a58cc4'],['mumbles','Mumbles','Wakes up only for art and cake.','#5f9a98',true]].map(([id,name,line,color,special])=>({id,name,line,color,special}));
const cast=()=>MH.CAST?.length?MH.CAST:CAST,who=()=>cast().find(c=>c.id==save.who)||cast()[0];
const tint=c=>{const s=typeof c=='number'?'#'+c.toString(16).padStart(6,'0'):String(c);return /^#[0-9a-f]{3,8}$/i.test(s)?s:TEAL};

// the masked bunny from the logo, in five moods
const mug=(eyes,mouth,extra='')=>`<g stroke="#2b0a16" stroke-width="1.6" stroke-linejoin="round"><path fill="#fff6ea" d="M8.6 9.6C6.4 7 5.8 2.3 7.8 1.5s3.6 3.6 3.3 7.3zM13 8.8c-.2-3 .4-6 2.1-6.5s2.7 3.2 1.7 6.9z"/><path fill="#ff9d8a" d="M15.2 2.3c3-.5 5.3 1.9 5.4 5-1.9.2-3.5-1.4-4-3.4z"/><path fill="#fff6ea" d="M12 8.3c4.8 0 8 2.7 8 6.7s-3.4 7-8 7-8-3-8-7 3.2-6.7 8-6.7z"/></g><path fill="#2b0a16" d="M4.3 13c2-1.1 4.6-1.2 7.7-.2 3.1-1 5.7-.9 7.7.2.4 3-1.2 4.7-3.6 4.7-1.9 0-3-1.1-4.1-2-1.1.9-2.2 2-4.1 2-2.4 0-4-1.7-3.6-4.7z"/><g stroke="none">${eyes}</g><g fill="none" stroke="#2b0a16" stroke-width="1.3">${mouth}</g>${extra}`;
const whites=(r,dx,dy,p=.9)=>`<circle cx="8.5" cy="14.9" r="${r}" fill="#fff"/><circle cx="15.5" cy="14.9" r="${r}" fill="#fff"/><circle cx="${8.5+dx}" cy="${14.9+dy}" r="${p}" fill="#2b0a16"/><circle cx="${15.5+dx}" cy="${14.9+dy}" r="${p}" fill="#2b0a16"/>`,lids='<path d="M7 15.2c1 .9 2 .9 3 0M14 15.2c1 .9 2 .9 3 0" fill="none" stroke="#fff" stroke-width="1.3"/>',sweat='<path fill="#7fd0f5" stroke="#2b0a16" stroke-width="1" d="M21.5 9.5c1.5 2 1.7 3.8 0 3.8s-1.5-1.8 0-3.8z"/>';
const PIC={
 bolt:'<path class="y" d="M13.5 2.8L5.2 13.6h5.3l-1.4 7.6 8.6-11.2h-5.5z"/>',dance:'<path d="M9 17.5V5.2l10-2v12.3"/><circle class="f" cx="6.6" cy="17.6" r="2.7"/><circle class="f" cx="16.6" cy="15.6" r="2.7"/>',
 star:'<path class="f" d="M12 2.6l2.8 6 6.5.8-4.8 4.5 1.3 6.5L12 17.2l-5.8 3.2 1.3-6.5L2.7 9.4l6.5-.8z"/>',
 eye0:mug(lids,'<path d="M10 19.2c1.3 1 2.7 1 4 0"/>'),eye1:mug(whites(1.9,1,0),'<path d="M10.8 19.7h2.4"/>',sweat),eye2:mug(whites(2.2,0,0,.7),'<ellipse cx="12" cy="19.6" rx="1.7" ry="1.5" fill="#ff7d6b"/>',sweat),
 seek:mug(whites(1.9,-1,0),'<path d="M10.5 19.9c1-.8 2-.8 3 0"/>'),statue:`<g style="filter:grayscale(1)">${mug('<circle cx="8.5" cy="14.9" r="1.9" fill="#fff"/><circle cx="15.5" cy="14.9" r="1.9" fill="#fff"/>','<path d="M10.5 19.7h3"/>')}</g>`,ears:mug(whites(1.8,.7,.1),'<path d="M10.5 19.3c1 .7 2 .7 3 0"/>'),
 trinket:'<circle class="y" cx="12" cy="15" r="6"/><path class="f" d="M8.2 6l1.8-3h4l1.8 3L12 10.4z"/>',
 smoke:'<path class="w" d="M6 18.5h10.5a4 4 0 0 0 .6-7.9A5.4 5.4 0 0 0 6.8 9.7 4.5 4.5 0 0 0 6 18.5z"/><path d="M9.5 14.5c1.4-1.6 3.4-1.6 4.8 0"/>',
 sneak:'<path class="r" d="M9 3h6v9l4.5 3.5a3 3 0 0 1-3.5 5L9 16.5z"/><path d="M9 7h6"/>',
 act:'<path class="f" d="M12 12c3.5 0 6 3 6 5.5S16 21 12 21s-6-1-6-3.5S8.5 12 12 12z"/><circle class="f" cx="5" cy="11" r="2"/><circle class="f" cx="9.3" cy="6.5" r="2.2"/><circle class="f" cx="14.7" cy="6.5" r="2.2"/><circle class="f" cx="19" cy="11" r="2"/>',
 pause:'<path stroke-width="3.5" d="M8.5 6v12M15.5 6v12"/>',play:'<path class="f" d="M7 4.5l13 7.5-13 7.5z"/>',
 on:'<path class="f" d="M3 9.5h4L12 5v14l-5-4.5H3z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"/>',off:'<path class="f" d="M3 9.5h4L12 5v14l-5-4.5H3z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
 key:'<circle class="y" cx="7.5" cy="12" r="4"/><path d="M11.5 12H21v4M17 12v3"/>',
 look:'<circle cx="12" cy="12" r="3"/><path d="M6 8l-4 4 4 4M18 8l4 4-4 4"/>',move:'<path d="M12 3v18M3 12h18M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5"/>',
 whistle:'<path class="r" d="M3 9h9l8-3v5l-3.3 1A5.5 5.5 0 1 1 6 13.5V12H3z"/><path d="M13 3l1 2M9 2.5L9.5 5"/>',camera:'<path class="w" d="M4 8h3.5L9 5.5h6L16.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle class="r" cx="12" cy="13" r="3.5"/>',blend:'<circle class="f" cx="8" cy="8" r="3"/><circle class="f" cx="16.5" cy="9" r="2.5"/><path d="M2.5 19c0-3.5 2.5-5.5 5.5-5.5s5.5 2 5.5 5.5M15 14.2c3.5-.7 6.5 1.3 6.5 4.8"/>',run:'<circle class="f" cx="15" cy="4.5" r="2.2"/><path d="M6 10l4-2.5 4 1.5-2.5 5 3.5 2.5V21M11.5 14L9.5 17.5 5 18M14 9l2 3h3.5"/>',
 guard:'<g stroke="#2b0a16" stroke-width="1.6" stroke-linejoin="round"><path fill="#c9b8a8" d="M5 11C1.5 11.500 1.500 20 3.200 22.500 6 22 7 16 7 12zM19 11c3.500.5 3.500 9 1.800 11.500C18 22 17 16 17 12z"/><path fill="#fff6ea" d="M12 9c4 0 6.300 2.500 6.300 6.200S15.800 21.500 12 21.500s-6.300-2.600-6.300-6.300S8 9 12 9z"/><path fill="#3d63b8" d="M4.500 9.500C4 5.500 7 2 12 2s8 3.500 7.500 7.500z"/><path fill="#2b0a16" d="M5 9.500h14l1.500 2.300h-17z"/><circle fill="#ffc94d" cx="12" cy="6" r="1.700"/></g><g fill="#2b0a16" stroke="none"><circle cx="9.500" cy="14.800" r="1.100"/><circle cx="14.500" cy="14.800" r="1.100"/></g><path fill="none" stroke="#2b0a16" stroke-width="1.400" d="M8.500 18.500c1.500-1.500 2.500-1 3.500 0 1-1 2-1.500 3.500 0"/>',
 jump:'<path d="M12 14V3M7.5 7.5L12 3l4.5 4.5"/><path d="M4 20c2.5-3.5 13.5-3.5 16 0"/>',
 sun:'<circle class="y" cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3L19 19M19 5l-1.7 1.7M6.7 17.3L5 19"/>',moon:'<path class="f" d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
 rope:'<path d="M12 2v14M9 6l6 2M9 10l6 2M7 17c0 5 10 5 10 0s-10-4-10 0z"/>',
 art:'<path class="w" d="M3.5 6.5h17v13h-17z"/><path d="M8.5 6.5L12 3l3.5 3.5"/><circle class="r" cx="9" cy="11.5" r="1.6"/><path d="M4 18l5-3.5 3.5 2L17 12l3.5 3"/>',f:'<path class="w" d="M4 4h16v16H4z"/><circle class="r" cx="9.5" cy="9.5" r="1.8"/><path d="M4.5 18l5-4 3 2 4-4.5 3.5 3.5"/>',v:'<path class="r" d="M9 3h6l-1 4c4 2 5 5 4 8-1 3-3 6-6 6s-5-3-6-6c-1-3 0-6 4-8z"/><path d="M6.5 13h11"/>',s:'<path class="w" d="M7 21v-3.5h10V21zM8.5 17.5c0-4-1.5-5 0-8C9.5 7.5 9 4 12 4s2.5 3.5 3.5 5.5c1.5 3 0 4 0 8z"/>',gem:'<path class="y" d="M7 4h10l4 6-9 11L3 10z"/><path d="M3 10h18M9 10l3 10M15 10l-3 10M7 4l2 6 3-6 3 6 2-6"/>',
 bag:'<path class="r" d="M8.5 8h7l3.5 8c1 3-1 5-4 5H9c-3 0-5-2-4-5z"/><path d="M8.5 8c-1.5-1.5-2-3-1-5 1.5 1 3 1 4.5 0 1.5 1 3 1 4.5 0 1 2 .5 3.5-1 5"/>',clock:'<circle class="w" cx="12" cy="12.5" r="8.5"/><path d="M12 7.5v5l3.5 2M9 2h6"/>',
 door:'<path class="r" d="M6 3h12v18H6z"/><circle class="f" cx="14.5" cy="12.5" r="1.5"/><path d="M3 21h18"/>',friend:'<path class="r" d="M12 20C5 15.5 3 12 3 9a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3-2 6.5-9 11z"/>',
 pencil:'<path class="y" d="M4 20l1.2-5L16 4.2a2 2 0 0 1 2.8 0l1 1a2 2 0 0 1 0 2.8L9 18.8z"/><path d="M14 6.5l3.5 3.5M5.2 15L9 18.8"/>',safe:'<path class="w" d="M4 4h16v15H4zM7 19v2M17 19v2"/><circle class="y" cx="12" cy="11.5" r="4"/><path d="M12 8.5v6M9 11.5h6"/>',
 swap:'<path d="M4 9h13M13.5 5L18 9l-4.5 4M20 16H7M10.5 12.5L6 16l4.5 4"/>',van:'<path class="w" d="M2.5 6h12v11h-12zM14.5 9.5h4l3 4V17h-7z"/><circle class="r" cx="7" cy="17.5" r="2.4"/><circle class="r" cx="17.5" cy="17.5" r="2.4"/>',truck:'<path class="r" d="M2.5 7h12v10h-12zM14.5 9.5h4l3 4V17h-7z"/><circle class="w" cx="7" cy="17.5" r="2.4"/><circle class="w" cx="17.5" cy="17.5" r="2.4"/><path d="M5 10.5h7"/>',
 phone:'<path class="w" d="M7 2.5h10v19H7z"/><path d="M10.5 18.5h3"/><circle class="r" cx="12" cy="9.5" r="2.5"/>',tick:'<path d="M5 13l5 5L20 6"/>',cross:'<path d="M6 6l12 12M18 6L6 18"/>',prev:'<path stroke-width="3.5" d="M15 5l-7 7 7 7"/>',next:'<path stroke-width="3.5" d="M9 5l7 7-7 7"/>',up:'<path class="r" stroke-width="2" d="M12 2.5l8 10h-4.8V21H8.8v-8.5H4z"/>',coin:'<circle class="y" cx="12" cy="12" r="9"/><path d="M12 7.5v9M9.5 10l2.5-2.5L14.5 10"/>',how:'<path d="M8 9c0-5.5 8.5-5 8.5-.5 0 3-4.5 3.5-4.5 6.5"/><circle class="f" cx="12" cy="19" r="1.7"/>',friends:'<circle class="r" cx="8" cy="8.5" r="3.5"/><circle class="y" cx="16.5" cy="9.5" r="3"/><path d="M2 20c0-4 2.5-6 6-6s6 2 6 6M15 14.5c4-.8 7 1.5 7 5.5"/>'};
Object.assign(PIC,{ // emotes, hostages, hatches, hosts
 wave:'<path class="f" d="M11 12.5c3.2 0 5.200 2.400 5.200 4.700S14 20.500 11 20.500s-5.200-1-5.200-3.300 2-4.700 5.200-4.700z"/><circle class="f" cx="4.600" cy="12" r="1.800"/><circle class="f" cx="8.200" cy="8.200" r="2"/><circle class="f" cx="13" cy="7.800" r="2"/><circle class="f" cx="16.800" cy="11.300" r="1.800"/><path d="M16.500 3.500c2.300.7 4 2.300 4.700 4.600M2 7c.5-1.900 1.600-3.200 3.300-4"/>',
 clap:'<path class="w" d="M4 14.500L10.500 8c1.300-1.300 3.200.5 2 1.900L9.800 13l5.700-1.300c1.900-.4 2.500 2.200.7 2.700l-1 .3c1.300 1.200.7 2.500-.2 3-1.500 2.700-4.500 4-7.500 3C4.500 19.700 2.800 17 4 14.500z"/><path class="y" d="M13.700 8.800l2.500-2.300c1.400-1.300 3.200.6 1.900 2l-1.300 1.300 2.300-.4c1.800-.3 2.300 2.100.6 2.600"/><path d="M10 4.500L9 2M14 4l.7-2.500M20.500 5l1.700-1.700"/>',
 laugh:mug('<path d="M6.500 15.600l2-1.700 2 1.700M13.500 15.600l2-1.700 2 1.700" fill="none" stroke="#fff" stroke-width="1.400" stroke-linecap="round" stroke-linejoin="round"/>','<path fill="#ff7d6b" d="M8.800 18.300h6.400c0 2-1.400 3.200-3.200 3.200s-3.200-1.200-3.200-3.200z"/>'),
 cry:mug('<path d="M6.500 14.300c1 1.300 2.800 1.300 3.800 0M13.700 14.300c1 1.300 2.800 1.300 3.800 0" fill="none" stroke="#fff" stroke-width="1.400" stroke-linecap="round"/>','<path d="M10 20.300c1.200-1.300 2.800-1.300 4 0"/>','<path fill="#7fd0f5" stroke="#2b0a16" stroke-width="1" d="M5.500 17c1.500 2 1.900 4.300 0 4.300S3.900 19 5.500 17zM18.500 17c1.500 2 1.900 4.300 0 4.300s-1.600-2.300 0-4.300z"/>'),
 faint:mug('<path d="M7 13.500l2.800 2.800M9.800 13.500L7 16.300M14.200 13.500l2.800 2.800M17 13.500l-2.800 2.800" fill="none" stroke="#fff" stroke-width="1.400" stroke-linecap="round"/>','<path d="M9.500 18.800h5"/><path fill="#ff7d6b" d="M11.800 18.800h2.600v1.900a1.300 1.300 0 0 1-2.600 0z"/>','<path fill="#ffc94d" stroke="#2b0a16" stroke-width="1" stroke-linejoin="round" d="M20.800 7.500l.8 1.800 1.900.2-1.400 1.300.4 1.900-1.700-1-1.700 1 .4-1.900-1.400-1.300 1.900-.2z"/>'),
 hostage:'<path class="w" d="M9.700 8.500C8 6 8 2 9.500 2s2 3 1.800 5.500zM14.300 8.500C16 6 16 2 14.500 2s-2 3-1.800 5.500z"/><circle class="w" cx="12" cy="11" r="4.500"/><path class="r" d="M8 22c0-4 1-6.500 4-6.500s4 2.500 4 6.500z"/><path d="M8.500 18C5.500 17 4 14 4 10M15.500 18c3-1 4.500-4 4.500-8"/><circle class="f" cx="10.300" cy="10.800" r=".6"/><circle class="f" cx="13.700" cy="10.800" r=".6"/>',
 bin:'<path class="r" d="M5.500 8.500h13l-1.300 13H6.800z"/><path d="M10 12l.4 6M14 12l-.4 6"/><path class="y" d="M3.500 5h17v3.500h-17z"/><path d="M9.500 5V2.800h5V5"/>',
 crown:'<path class="y" d="M3.500 18.500L2.500 7l5.300 4L12 4l4.200 7 5.300-4-1 11.500z"/><path d="M4 21.300h16"/>',
 watch:'<path class="w" d="M2 12c2.500-4.300 6-6.500 10-6.500s7.500 2.200 10 6.500c-2.500 4.300-6 6.500-10 6.500S4.500 16.300 2 12z"/><circle class="f" cx="12" cy="12" r="3"/>'});
PIC.starO=PIC.star;
const ic=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${PIC[n]||PIC.star}</svg>`;
const stars=n=>`<span class="stars" role="img" aria-label="${n} of 3 stars">${[0,1,2].map(i=>`<span class="${i<n?'':'n'}">${ic('star')}</span>`).join('')}</span>`;
// ears of every bunny: [x, lean, length, width, inside colour, own colour, folded]
const EARS={dibs:[[-9,-8,25,8,CREAM,'#2fa7a0'],[9,10,15,8,'#ff9f86',CREAM,1]],pudge:[[-15,-24,11,8,'#f7c9a0'],[15,24,11,8,'#f7c9a0']],noodle:[[-6,-14,33,5.5,'#ffc4a8','#c4f0de'],[6,14,33,5.5,'#ffc4a8','#c4f0de']],patches:[[-10,-12,13,6.5,CREAM,'#5f86c9'],[9,14,26,9,'#ffd36b','#e8786a']],crumb:[[-9,-10,18,8,'#f7d9a4','#f2c987'],[9,12,16,8,'#f7d9a4','#f2c987']],moth:[[-13,-26,23,12,'#e6daf4','#d9c6f0'],[13,26,23,12,'#e6daf4','#d9c6f0']],mumbles:[[-8,-7,31,8,'#f3b7b0','#f7e7d2'],[8,8,31,8,'#fff3cf','#d9a63a']]};
const FUR={dibs:'#3f6299',noodle:'#bfeeda',patches:'#f4d9b8',moth:'#b7a0da',mumbles:'#6fa7a5'};
function portrait(c){const id=EARS[c.id]?c.id:'crumb',fur=FUR[c.id]||tint(c.color),wide=id=='pudge'?23:id=='noodle'?14:19,ear=([x,a,l,w,inn,own,fold])=>`<g transform="translate(${x} -9) rotate(${a})"><ellipse cy="${-l/2}" rx="${w}" ry="${l/2+5}" fill="${own||fur}"/>${id=='mumbles'?x<0?`<g fill="#e2705c" stroke="none"><circle cx="-2" cy="-26" r="2.4"/><circle cx="3" cy="-17" r="2.4"/><circle cx="-2" cy="-8" r="2.4"/></g>`:`<path stroke="#fff3cf" stroke-width="2" d="M-6-24h12M-7-15h14M-6-6h12M0-33V0"/>`:`<ellipse cy="${-l/2-1}" rx="${w*.45}" ry="${l/2-1}" fill="${inn}" stroke="none"/>`}${fold?`<path fill="${inn}" d="M-4-${l+4}c12-7 22 2 21 15-10 0-15-5-17-11z"/>`:''}</g>`;
  const eye=(x,r,p)=>`<circle cx="${x}" cy="5" r="${r}" fill="${p=='dark'?'#fff':'#fff'}" stroke="none"/><circle cx="${x+1.5}" cy="5.5" r="${p||2.6}" fill="${INK}" stroke="none"/>`,k=wide*.44;
  return`<svg class="mug" viewBox="-32 -46 64 74" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round">${EARS[id].map(ear).join('')}<ellipse cy="7" rx="${wide}" ry="${id=='noodle'?18:16.5}" fill="${fur}"/><ellipse cy="15" rx="${wide*.5}" ry="6.5" fill="${CREAM}" stroke="none"/>${id=='mumbles'?`<g stroke-width="2.5"><circle cx="-8.5" cy="4" r="6.5" fill="#fff"/><circle cx="8.5" cy="4" r="6.5" fill="#fff"/><circle cx="-8" cy="6.5" r="2.2" fill="${INK}" stroke="none"/><circle cx="8" cy="6.5" r="2.2" fill="${INK}" stroke="none"/><path fill="#c3a6dd" d="M-15 4.5a6.5 6.5 0 0 1 13 0zM2 4.5a6.5 6.5 0 0 1 13 0z"/></g>`
    :`<path fill="${INK}" stroke="none" d="M${-wide+1} 2Q${-k} -5 0 1Q${k} -5 ${wide-1} 2Q${wide-1} 12 ${k} 12Q2 12 0 8Q-2 12 ${-k} 12Q${-wide+1} 12 ${-wide+1} 2z"/>${id=='patches'?eye(-k,4.5)+`<path fill="${GOLD}" stroke="none" d="M${k} 0l1.5 3.2 3.5.4-2.6 2.4.7 3.5-3.1-1.8-3.1 1.8.7-3.5L${k-5} 3.6l3.5-.4z"/>`:id=='moth'?eye(-k,5.5,4)+eye(k,5.5,4):eye(-k,4.5)+eye(k,id=='dibs'?3.6:4.5)}`}
<path fill="${CORAL}" stroke-width="2" d="M-2.5 12.5h5L0 15z"/>${id=='mumbles'?'<path fill="none" stroke-width="2" d="M-6 18.5q6 3 12 0"/><path fill="#fff" stroke-width="2" d="M2 19.5l4-1-.5 5.5z"/>':`<path fill="#fff" stroke-width="1.8" d="M-2.5 17h5v4h-5z"/>`}</g></svg>`}
// the two museums, small and silly; day and night are done in CSS
const SKY='<rect class="sk" width="200" height="120"/><path class="hz" d="M0 74q50-16 100-4t100-6v56H0z"/><g class="ni" fill="#fff6ea"><circle cx="22" cy="18" r="2"/><circle cx="58" cy="10" r="1.5"/><circle cx="92" cy="22" r="2"/><circle cx="126" cy="9" r="1.5"/><circle cx="188" cy="44" r="2"/><circle cx="12" cy="46" r="1.5"/></g><circle class="su ln" cx="168" cy="26" r="13" fill="#ffc94d"/><path class="mo ln" fill="#fff6ea" d="M172 12a14 14 0 1 0 10 22 12 12 0 0 1-10-22z"/>';
const PEEK=(x,y,k=1)=>`<g class="ln" transform="translate(${x} ${y}) scale(${k})"><path fill="#fff6ea" d="M-9 0c-5-9-5-21 0-21s7 11 6 21zM3 0c0-9 2-18 7-17s4 11 0 17z"/><path fill="#fff6ea" d="M-14 12c0-10 6-14 14-14s14 4 14 14z"/><path fill="#2b0a16" stroke="none" d="M-13 5q6-4 13 0 7-4 13 0-1 6-7 6T0 8q-1 3-6 3t-7-6z"/><circle cx="-6" cy="7" r="2.2" fill="#fff" stroke="none"/><circle cx="7" cy="7" r="2.2" fill="#fff" stroke="none"/></g>`;
const windows=(xs,y,w=9,ht=14)=>xs.map(x=>`<path class="wi ln" stroke-width="2" d="M${x} ${y+ht}v-${ht-4}a${w/2} ${w/2} 0 0 1 ${w} 0v${ht-4}z"/>`).join('');
const VIEW={grand:SKY+PEEK(142,50,.9)+`<path class="ro ln" d="M72 42a28 24 0 0 1 56 0z"/><path class="wa ln" d="M95 18h10v-8H95z"/><path class="ln" fill="#ff7d6b" d="M100 10V1l12 4-12 4"/><path class="sh ln" d="M22 58h156v48H22z"/><path class="wa ln" d="M46 58L100 38l54 20z"/><path class="wa ln" d="M46 58h108v48H46z"/><circle class="wi ln" cx="100" cy="51" r="4"/>${[54,72,117,135].map(x=>`<path class="wa ln" d="M${x} 62h11v44H${x}z"/>`).join('')}<path class="wi ln" d="M88 106V80a12 12 0 0 1 24 0v26z"/>${windows([28,160],72)}<path class="sh ln" d="M34 106h132v7H34z"/><path class="gr ln" d="M-4 113h208v12H-4z"/>`,
 louvre:SKY.replace(/class="(su|mo)/g,'style="translate:-66px -7px" class="$1')+`<path class="ro ln" d="M8 46l8-16h30l8 16zM146 46l8-16h30l8 16z"/><path class="ro ln" d="M50 52l5-9h90l5 9z"/><path class="wa ln" d="M8 46h46v58H8zM146 46h46v58h-46z"/><path class="sh ln" d="M54 52h92v52H54z"/>${windows([16,36,154,174],54)}${windows([62,78,112,128],60,8,12)}${windows([16,174],78)}`+PEEK(142,84,.85)+`<path class="gl ln" d="M100 44l50 60H50z"/><path class="ln" fill="none" stroke-width="2" d="M100 44v60M83.3 64l33.4 40M116.7 64L83.3 104M66.7 84L83.3 104M133.3 84L116.7 104M83.3 64h33.4M66.7 84h66.6"/><path class="wi ln" d="M92 104V91h16v13z"/><path class="gr ln" d="M-4 104h208v20H-4z"/><path d="M60 112h34M108 115h30" stroke="#fff6ea" stroke-width="3" stroke-linecap="round" opacity=".7"/>`};
const picture=l=>`<svg class="pic" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${VIEW[l.theme]||VIEW.grand}</svg>`;
const kbd=(...k)=>k.map(x=>`<kbd>${x}</kbd>`).join('');

let h={},ui,ov,g,save={cash:0,best:{},up:{}},mode='none',cur=null,touch=false,shownAt=0,refocus='',tab='jobs',chosen=null;
const levels=()=>MH.LEVELS||[];
const NAME={Space:'Jump',E:'Act',F:'Trinket',Q:'Smoke',Shift:'Sneak'},K=k=>touch?NAME[k]:k;
const cap=k=>touch?`<kbd class="b">${NAME[k]}</kbd>`:`<kbd>${k}</kbd>`;
// Reword messages written for the keyboard when the player is on touch
const words=s=>!touch?String(s):String(s).replace(/\s*\(F( or click)?\)/g,'').replace(/\b(Hold|hold) Shift\b/g,(_,a)=>(a=='Hold'?'Tap':'tap')+' Sneak').replace(/\b(Hold|hold|Press|press|Tap|tap) (E|Q|F|Shift)\b/g,(_,a,k)=>`${a} ${NAME[k]}`);

// ---------- panels ----------
function setMode(m){mode=m;$('#load')?.remove();if(m!='play'){placeCard(false);hush();body.classList.remove('wig','shout')}body.classList.toggle('playing',m=='play');if(m!='play')release()}
// ---------- the sound button ----------
// In a round it is #bM. On every other screen the round's buttons are away and there was no way to be quiet, so a second one lives in the corner, and one in the head of every card.
function paintSound(){const m=!!MH.audio?.muted;for(const b of document.querySelectorAll('#bM,.snd')){set(b,ic(m?'off':'on')+(b.id=='bM'?'<kbd>M</kbd>':''),1);b.setAttribute('aria-label','Sound');b.setAttribute('aria-pressed',!m);b.title=m?'Sound is off':'Sound is on'}}
const SND='<button class="snd" data-a="mute"></button>';
function where(k){body.dataset.ui=k;paintSound()} // which screen is up, for the corner
function show(cls,html){setMode('panel');where(cls);ui.className=cls;ui.innerHTML=html;ui.hidden=false;shownAt=performance.now()}
function hide(){where('');ui.hidden=true;ui.innerHTML='';ui.className=''}
const focusMain=()=>(ui.querySelector('.go')||ui.querySelector('button'))?.focus({preventScroll:true});
function dialog(title,html,quiet,same,cls=''){const was=shownAt;show('over',`<div class="card ${cls}${same?' still':''}" role="dialog" aria-modal="true" aria-labelledby="dt"><h2 id="dt">${title}</h2>${html}${SND}</div>`);paintSound();ui.scrollTop=0;if(!quiet)focusMain();if(same)shownAt=was}
const controls=()=>`<dl class="ctl">${(touch?[['<kbd class="b">Stick</kbd>','Walk'],['<kbd class="b">Drag</kbd>','Look around'],[cap('E'),'Steal, open, pose'],[cap('Shift'),'Walk with no sound'],[cap('Space'),'Hop over beams. Landing is loud'],[cap('F'),'Throw something noisy'],[cap('Q'),'Vanish. Once per job']]
 :[['<kbd>Mouse</kbd>','Look around'],[kbd('W','A','S','D'),'Walk'],[kbd('Shift'),'Hold to walk with no sound'],[kbd('E'),'Steal, open, pose'],[kbd('Space'),'Hop over beams. Landing is loud'],[kbd('F'),'Throw something noisy'],[kbd('Q'),'Smoke. Once per job'],[kbd('B'),'Emotes: dance, wave, laugh...'],[kbd('X'),'Back out of a stealing game'],[kbd('P','R','M'),'Pause, restart, sound']]).map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
const daresHTML=W=>W.dares?.length?`<ul class="dares" aria-label="Dares">${W.dares.map(d=>`<li class="${d.done?'d':d.failed?'x':''}"><i>${d.done?ic('tick'):d.failed?ic('cross'):''}</i><span>${esc(d.t)}${d.of>1&&!d.failed&&!d.done?` (${Math.min(d.n|0,d.of)}/${d.of})`:''}</span><small>${d.done?'+':''}${d.coins|0} coins</small></li>`).join('')}</ul>`:'';

const mainMaps=()=>levels().map((l,i)=>l.main?i:-1).filter(i=>i>=0);
function menu(s){
  if(s)save=s;cur=null;const first=ui.className!='menu',y=first?0:ui.scrollTop,LV=levels(),best=save.best||{},open=i=>!i||!!best[i-1],mains=mainMaps(),both=!!MH.team?.canSolo?.(),cop=both&&save.role=='guard',won=(cop?save.guard:best)||{},small=mains.length?[]:LV.map((l,i)=>i),night=save.time!='day';
  if(!mains.includes(chosen))chosen=mains.find(i=>!won[i])??mains[0]??null;
  const nx=chosen??small.find(i=>open(i)&&!best[i])??Math.max(0,LV.length-1),T=[['jobs','art','Maps'],['cast','ears','Bunnies'],['shop','coin','Shop'],['how','how','Help']];
  const me=who(),pane={
   jobs:()=>mains.length?`<div class="maps" role="radiogroup" aria-label="Choose a museum">${mains.map(i=>`<button role="radio" data-p="${i}" aria-checked="${i==chosen}" tabindex="${i==chosen?0:-1}">${picture(LV[i])}<b>${esc(LV[i].n)}</b><small>${esc(LV[i].d||'')}</small>${stars(won[i]?.s||0)}</button>`).join('')}</div>`
    :`<div class="list">${small.map(i=>(l=>`<button data-l="${i}" ${open(i)?'':'disabled'}>${ic(open(i)?'art':'key')}<b>${esc(l.n)}</b><small>${open(i)?esc(l.d):'Finish the job before this one'}</small><span class="r">${open(i)?stars(best[i]?.s||0):''}</span></button>`)(LV[i])).join('')}</div>`,
   cast:()=>`<div class="cast" role="radiogroup" aria-label="Choose your bunny">${cast().map((c,i)=>`<button role="radio" data-c="${i}" class="${c.special?'sp':''}" aria-checked="${c==me}" tabindex="${c==me?0:-1}">${portrait(c)}<b>${esc(c.name)}</b>${c.special?`<em aria-hidden="true">${ic('star')}<span>Special</span></em>`:''}</button>`).join('')}</div><p class="line" aria-live="polite">${esc(me.line)}</p>`,
   shop:()=>`<p class="purse">${ic('coin')}${save.cash|0} coins</p><div class="list">${UP.map(([k,n,d,,p])=>{const v=save.up?.[k]||0,c=price(save,k);return`<button data-u="${k}" ${c==null||save.cash<c?'disabled':''}>${ic(p)}<b>${n}</b><small>${d}</small><span class="r"><span class="cost">${c==null?'All yours':c+' coins'}</span><span class="pips" role="img" aria-label="Level ${v} of 2"><i class="${v>0?'d':''}"></i><i class="${v>1?'d':''}"></i></span></span></button>`}).join('')}</div>`,
   how:()=>cop?`<div class="sheet"><ol class="plan"><li>${ic('art')}Look for fake art</li><li>${ic('phone')}Watch the cameras</li><li>${ic('run')}Spot who runs or jumps</li><li>${ic('whistle')}Whistle at the thief</li><li>${ic('key')}Shut the cuffs</li><li>${ic('key')}Carry them to jail</li></ol><button class="go" data-a="practice">Try the mini-games</button>${MH.team.controls('sergeant')}</div>`:`<div class="sheet"><ol class="plan"><li>${ic('camera')}Photo a big painting</li><li>${ic('pencil')}Sketch it on the toilet</li><li>${ic('swap')}Swap them</li><li>${ic('van')}Throw it in the van or down a chute</li></ol><p>Caught? Then you go to jail. You can break out, but it is really hard. Or a friend snatches a guard’s key and opens the door.</p><button class="go" data-a="practice">Try the mini-games</button>${controls()}</div>`};
  body.dataset.tab=tab;show('menu',`<div class="m" data-time="${night?'night':'day'}"><header class="top"><img class="logo" src="icon-192.png?v=2" alt="" width="76" height="76"><h1 aria-label="BunnyHeist">Bunny<i>Heist</i></h1></header>
<div class="tabs" role="tablist" aria-label="Menu">${T.map(([k,p,n])=>`<button role="tab" id="t-${k}" data-t="${k}" aria-controls="pane" aria-selected="${tab==k}" tabindex="${tab==k?0:-1}">${ic(p)}${n}</button>`).join('')}</div>
<div id="pane" role="tabpanel" aria-labelledby="t-${tab}">${pane[tab]()}</div>
<div class="foot">${mains.length?`<div class="opts">${both?`<div class="dn rl" role="group" aria-label="Alone, play as">${[['thief','ears','Thief'],['guard','guard','Guard']].map(([k,p,n])=>`<button data-r="${k}" aria-pressed="${cop==(k=='guard')}">${ic(p)}<span>${n}</span></button>`).join('')}</div>`:''}<div class="dn" role="group" aria-label="Time of day">${[['day','sun','Day'],['night','moon','Night']].map(([k,p,n])=>`<button data-n="${k}" aria-pressed="${night==(k=='night')}">${ic(p)}<span>${n}</span></button>`).join('')}</div></div>`:''}<button class="go play" data-l="${nx}">Play</button>${MH.team?.ready()?'<button class="fr" data-m="open">With friends</button>':''}${fullBtn()}</div></div>`);
  const f=refocus&&(ui.querySelector(refocus+':enabled')||ui.querySelector('[role=tab][aria-selected=true]'));refocus='';
  if(f)f.focus({preventScroll:true});else focusMain();ui.scrollTop=y}
function setTime(t){h.time?.(t);save.time=t;const m=ui.querySelector('.m');if(!m)return;m.dataset.time=t;for(const b of m.querySelectorAll('[data-n]'))b.setAttribute('aria-pressed',b.dataset.n==t)} // changed in place, so the sun can slide down
function choose(i,focus){chosen=i;for(const b of ui.querySelectorAll('[data-p]')){const on=+b.dataset.p==i;b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1;if(on&&focus)b.focus({preventScroll:true})}const p=ui.querySelector('.play');if(p)p.dataset.l=i}
// ---------- full screen ----------
const fsEl=()=>document.fullscreenElement||document.webkitFullscreenElement,installed=()=>navigator.standalone===true||!fsEl()&&matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches,isFull=()=>!!fsEl()||installed();
const fullLabel=()=>fsEl()?'Leave full screen':'Full screen',fullBtn=()=>touch&&!installed()?`<button data-a="full">${fullLabel()}</button>`:'';
function fullHelp(){const u=navigator.userAgent,inApp=/FBAN|FBAV|FB_IAB|Messenger|Instagram|TikTok|musical_ly|Line\//i.test(u),ios=/iP(hone|ad|od)/.test(u)||/Mac/.test(u)&&navigator.maxTouchPoints>1;
  const steps=inApp?[`Tap the three dots in the corner of this app’s browser.`,`Choose the option to open the page in ${ios?'Safari or Chrome':'Chrome'}.`,'Tap Full screen again there.']:ios?['Tap your browser’s Share button.','Choose Add to Home Screen.','Open BunnyHeist from the new icon. No bars at all.']:['Open your browser’s menu.','Choose Add to Home screen, or Install app.','Open BunnyHeist from the new icon.'];
  dialog('How to lose the bars',`<p>${inApp?'The browser inside this app cannot go full screen.':ios?'iPhone browsers do not let a page hide their bars, but a Home Screen icon does.':'This browser would not go full screen, but a Home screen icon will.'}</p><ol class="steps">${steps.map(s=>`<li>${s}</li>`).join('')}</ol>${ios&&!inApp?'<p>The icon keeps its own save, so your coins and stars start fresh there.</p>':''}<div class="row"><button class="go" data-a="back">Got it</button></div>`)}
function pause(W){const G=goalOf(W);dialog('Holding very still',`<p>${esc(levelName(W))}. <b>${esc(G.t)}.</b></p>${daresHTML(W)}
<div class="row"><button class="go" data-a="resume">Keep going</button><button data-l="${W.i}">Start again</button><button data-a="menu">Leave</button>${fullBtn()}</div><div class="sheet">${controls()}</div>`)}
const TIPS=['The orange fans on the map show what a Sergeant can see.','Throw a trinket. No Sergeant can resist a strange noise.','Pose only when nobody is looking. If he saw you climb up, he knows.','Lost him? Keep moving. He will check the hiding places.','Smoke first, then run. He comes looking afterwards.','Sneak when he is close. Those old ears still work.'];let tipN=0,seedN=0;
const joke=(k,or='')=>{try{return MH.fun?.line?.(k,seedN++)||or}catch{return or}};
function lose(W){const me=who();dialog(`${esc(me.name)} got nabbed!`,`<div class="fail">${portrait(me)}<div><p class="line">${esc(joke('caught','I can explain. Actually, no.'))}</p><p>${TIPS[tipN++%TIPS.length]}</p></div></div><div class="row"><button class="go" data-l="${W.i}">Try again</button><button data-a="menu">Leave</button></div>`,0,0,'lost')}
function win(W,r){const LV=levels(),i=W.i,L=LV[i]||{},best=save.best||{},j=L.main?mainMaps().find(q=>q!=i&&!best[q]):LV[i+1]&&!LV[i+1].main?i+1:null,nx=j!=null?LV[j]:null,rank=r.rank?.title||r.rank||(()=>{try{return MH.fun?.rank?.(r)}catch{}})();
  dialog('Got away with it!',`<div class="tally"><div>${stars(r.stars)}<p class="quip">${esc(joke('won','Best museum trip ever!'))}</p>${rank?`<p class="rank">${esc(rank)}</p>`:''}</div><div><dl class="sum"><dt>Loot, ${r.taken} of ${r.total}</dt><dd>${r.cash}</dd><dt>${r.unseen?'Never seen':'They saw you'}</dt><dd>${r.unseen?150:0}</dd><dt>${fmt(W.t-(W.drawT||0))}, target ${fmt(L.par||0)}</dt><dd>${r.fast?100:0}</dd>${r.jail?`<dt>Broke out of jail</dt><dd>${r.jail}</dd>`:''}${W.dares?.length?`<dt>Dares</dt><dd>${r.dares|0}</dd>`:''}<dt class="t">Coins</dt><dd class="t">${r.sum}</dd></dl>${daresHTML(W)}</div></div>
<div class="row">${nx?`<button class="go" data-l="${j}">Next: ${esc(nx.n)}</button>`:''}<button ${nx?'':'class="go"'} data-l="${i}">Again</button><button data-a="menu">Menu</button></div>`,0,0,'won');MH.audio?.play('stamp')}
const levelName=W=>(W.L?.n||levels()[W.i]?.n||'')+(W.L?.main?W.time=='day'?', daytime':', night':''),prizeOf=W=>W.loot.find(l=>l.prize);

function click(e){const b=e.target.closest('button');if(!b||b.disabled)return;
  if(ui.className=='over'&&performance.now()-shownAt<350)return; // a key still held from play must not press the button
  const d=b.dataset;MH.audio?.unlock();if(d.a=='mute')return h.mute?.();if(d.a=='practice')return MH.practice?.open();if(d.m){refocus='';return MH.team?.click(d.m,b)}
  if(d.t){tab=d.t;refocus='#t-'+tab;MH.audio?.play('pop');h.tab?.(tab);menu();return}
  if(d.p!=null){MH.audio?.play('pop');return choose(+d.p)}
  if(d.c!=null)return pick(+d.c);
  if(d.n){MH.audio?.play('pop');return setTime(d.n)}
  if(d.r){MH.audio?.play(d.r=='guard'?'whistle':'pop');h.role?.(d.r);save.role=d.r;refocus=`[data-r=${d.r}]`;return menu()}
  if(d.u){refocus=`[data-u=${d.u}]`;h.buy?.(d.u);if(refocus)menu();return}
  if(d.l!=null){const i=+d.l;if(mainMaps().includes(i))chosen=i;h.start?.(i)}else if(d.a=='resume'){hide();if(cur)play(cur);h.resume?.()}else if(d.a=='menu')h.menu?.();else if(d.a=='full')h.full?.();else if(d.a=='back')MH.team?.back()||(cur?pause(cur):menu())}
function pick(i){const c=cast()[i];if(!c)return;h.pick?.(c.id);save.who=c.id;const all=[...ui.querySelectorAll('[data-c]')];if(!all.length)return menu(); // changed in place: nothing blinks
  for(const b of all){const on=+b.dataset.c==i;b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1;if(on)b.focus({preventScroll:true})}const l=ui.querySelector('#pane .line');if(l)l.textContent=c.line}
function panelKeys(e){
  const rb=e.target.closest?.('[role=radio]');if(rb){const n={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.code],M=mainMaps(),l=cast().length;if(n){e.preventDefault();return rb.dataset.p!=null?choose(M[(M.indexOf(+rb.dataset.p)+n+M.length)%M.length],1):pick((+rb.dataset.c+n+l)%l)}}
  if((e.code=='Space'||e.code=='Enter')&&e.repeat)return e.preventDefault();
  if(e.target.role=='tab'||e.target.getAttribute?.('role')=='tab'){const t=['jobs','cast','shop','how'],i=t.indexOf(tab),n=e.code=='ArrowRight'?1:e.code=='ArrowLeft'?-1:0;if(n){e.preventDefault();tab=t[(i+n+4)%4];refocus='#t-'+tab;h.tab?.(tab);menu()}}
  if(e.code=='Tab'&&ui.className=='over'){const b=[...ui.querySelectorAll('button')],a=b.indexOf(document.activeElement);if(e.shiftKey?a<=0:a==b.length-1){e.preventDefault();b[e.shiftKey?b.length-1:0].focus()}}}

// ---------- play state and coaching ----------
let C={},done={},okT=0,step=-1,tipT=0,sayT=0,hint=null,hintT=0,seenHint={},unlockT=0,lastYaw=null,lastP=null,cardKey='',stateN=0;
const STEPS=['look','move','sneak','take','escape'];
function play(W){hide();setMode('play');document.activeElement?.blur?.();el.tT.hidden=el.tS.hidden=false;el.tT.classList.remove('dim');set(el.tN,ic('sneak')+'Sneak',1);
  el.tC.hidden=el.cc.hidden=true;if(cur===W)return; // resuming the same job
  const again=cur&&cur.i===W.i;cur=W;map=null;sayT=0;hintT=0;hint=null;okT=0;unlockT=0;lastYaw=lastP=null;cardKey='';
  $('#say').hidden=true;C={yaw:0,walk:0,sneak:0};const green=!Object.keys(save.best||{}).length&&(W.i==0||!!W.L?.main);if(!again&&green)done={};if(green)done.take=done.escape=false;
  coaching=green;tipT=green?0:9;$('#tN').setAttribute('aria-pressed','false');set($('#obj b'),'');was=null;idleT=0;G0=null;dareT=W.dares?.length?9:0;$('#pops').innerHTML=''}
let coaching=false;
const tell={
 look:()=>[touch?ic('look'):'<kbd>Mouse</kbd>',touch?'Drag on the right to look around.':viewLocked?'Move the mouse to look around.':'Drag with the mouse to look around.'],
 move:()=>[touch?ic('move'):kbd('W','A','S','D'),touch?'Push the stick to walk.':'Walk. You go where you look.'],
 sneak:()=>[cap('Shift'),(touch?'Tap Sneak, then walk.':'Hold Shift and walk.')+' No sound at all.'],
 take:W=>MHnear?.type=='loot'||W.p.taking>0?[cap('E'),MH.games?`${touch?'Tap':'Press'} ${K('E')} to steal it.`:`Keep holding ${K('E')} until it comes loose.`]:[ic('eye1'),'Follow the arrow. Stay out of the lantern light.'],
 escape:W=>W.van?[ic('van'),'It is yours! Now carry it outside to the van.']:[ic('rope'),'You have it. Follow the arrow to the rope and climb out.']};
let looked=false,lookToast=false,viewLocked=true,MHnear=null;
function coach(W,view,dt){
  if(lastYaw!=null)C.yaw+=Math.abs(adiff(lastYaw,view.yaw));lastYaw=view.yaw;
  if(lastP)C.walk+=Math.min(.5,hyp(lastP,W.p));lastP={x:W.p.x,z:W.p.z};
  if(W.p.sneak&&W.p.speed>.1)C.sneak+=dt;
  let key='',html='';
  if(hintT>0){hintT-=dt;key='h'+hint;html=hintHTML(hint)}
  else if(coaching){
    if(C.yaw>.9)done.look=true;if(C.walk>2.5&&done.look)done.move=true;if(C.sneak>.9)done.sneak=true;
    if(MHnear?.type=='loot')done.look=done.move=done.sneak=true;
    if(W.van?W.loot.some(l=>l.got):prizeOf(W)?.got)done.look=done.move=done.sneak=done.take=true;if(W.vanN>0)done.escape=true;if(W.photo!=null||W.p.stall)done.look=done.move=done.sneak=true;
    const n=STEPS.findIndex(s=>!done[s]);
    if(n!=step){if(n>step&&step>=0&&cardKey)okT=.7;step=n;if(n==1)C.walk=0}
    if(okT>0){okT-=dt;$('#coach').classList.add('ok');if(okT>0&&!W.crack&&!W.job)return}
    $('#coach').classList.remove('ok');
    if(n>=0){const [k,t]=tell[STEPS[n]](W);key='c'+n+touch+t;html=`<span class="k">${k}</span><div><p>${t}</p><div id="dots" aria-hidden="true">${STEPS.map((_,i)=>`<i class="${i<n?'d':i==n?'c':''}"></i>`).join('')}</div></div>`}
  }else if(tipT>0){tipT-=dt;const t=W.L?.tip||levels()[W.i]?.tip;if(t){key='t'+touch;html=`<p>${esc(words(t))}</p>`}}
  if(W.crack||W.job||W.p.stall||W.p.held)key=html=''; // the dial needs the room, and in a cubicle the label says it all
  if(key!=cardKey){cardKey=key;const c=$('#coach');c.classList.remove('ok');c.innerHTML=html;c.hidden=!html}}
const hintHTML=n=>n=='noticed'?`<span class="k">${ic('eye1')}</span><p>He is noticing you! Get out of the light.</p>`:cur?.smokeN?`<span class="k">${cap('Q')}</span><p>Run! Hide, or use smoke.</p>`:`<span class="k">${ic('eye2')}</span><p>Run! Turn corners and hide.</p>`;
// ---------- the card a stealing game is played on ----------
let card=null;
function placeCard(on,big){
  if(!on){if(card){card=null;body.classList.remove('job','draw')}return}
  if(card&&!!card.big!=!!big)card=null;if(big)return placeBoard();
  const low=(vh<500&&vw>vh),wide=vw>900&&!low,k=low?Math.min((vh-20)/276,(vw*.5)/320,1):touch||!wide?Math.min((vw-20)/320,vh*.44/276,1.35):clamp(Math.min(vw*.3/320,vh*.46/276),1,1.5);
  const w=320*k,ht=276*k,x=low?vw-sa.r-w:wide?Math.min(vw-sa.r-w-24,vw/2+Math.max(150,vw*.12)):(vw-w)/2,y=low?(vh-ht)/2:wide?Math.min(vh-ht-90,Math.max(sa.t+mapR*2+70,(vh-ht)/2)):vh-sa.b-ht;
  if(!card){body.classList.add('job');body.classList.remove('draw');el.lv.removeAttribute('aria-label');const jail=(MH.team?.view?.me||cur?.p)?.held;if(jail)el.lv.setAttribute('aria-label','Give up this try');set(el.lv,`${touch?'':'<kbd>X</kbd>'}${jail?'Give up':'Back out'}`,1)}
  if(!card||card.x!=x||card.y!=y||card.w!=w){card={x,y,w,h:ht};el.lv.style.left=(low?x-el.lv.offsetWidth-10:x)+'px';el.lv.style.top=(low?y+ht-48:y-54)+'px';document.documentElement.style.setProperty('--job',(vh-y)+'px');document.documentElement.style.setProperty('--jobw',(vw-x)+'px')}}
// the drawing board gets nearly the whole screen, in whatever shape that is; Leave stands outside it
function placeBoard(){const low=vh<500&&vw>vh,av={x:sa.l-(low?0:4),y:sa.t-(low?4:0),r:vw-sa.r+(low?0:4),b:vh-sa.b+(low?8:4)};let x,y,w,ht;
  if(low){x=av.x+58;y=av.y;w=Math.min(av.r-x,(av.b-y)*2.3);ht=av.b-y;x+=(av.r-x-w)/2}
  else{const top=av.y+54,room=av.b-top;w=Math.min(av.r-av.x,860);ht=vw>vh?Math.min(room,w*.78,660):Math.min(room,w*1.5);if(ht/w<.6)w=Math.min(w,ht/.6);x=(vw-w)/2;y=vw>vh?top+(room-ht)/2:av.b-ht}
  if(!card){body.classList.add('job','draw');el.lv.setAttribute('aria-label','Leave. Your drawing is kept');el.lv.style.left=el.lv.style.top=''}
  set(el.lv,low?ic('cross'):(touch?ic('cross'):'<kbd>X</kbd>')+'Leave',1);
  if(!card||card.x!=x||card.y!=y||card.w!=w||card.h!=ht){card={x,y,w,h:ht,big:1};el.lv.style.left=(low?av.x:x)+'px';el.lv.style.top=(low?y:y-54)+'px';const r=document.documentElement.style;r.setProperty('--job',(vh-y)+'px');r.setProperty('--jobt',(low?y+6:y-54)+'px');r.setProperty('--jobl',(low?x+8:x+118)+'px');r.setProperty('--jobr',(vw-x-w+(low?8:0))+'px')}}
// ---------- a mistake in a stealing game: "The guard heard that!" ----------
// heard(true) shows the red note, with a sound of its own; heard() is for when the rules already made one. It stands beside the card, never on it.
let desk=null,heardT=0,heardAt=null,slips=0,slipT=0,slipW=null;
function heard(sound){if(mode!='play')return;const e=$('#heard');e.hidden=false;e.classList.remove('in');void e.offsetWidth;e.classList.add('in');heardT=1.8;if(!slips)slips=1;if(sound)MH.audio?.play('alert');jolt();placeHeard(e)}
function hush(){heardT=0;const e=$('#heard');if(e)e.hidden=true}
function placeHeard(e){const low=vh<500&&vw>vh,c=card,L=low&&c?.big?desk:null;let x,y,a=0,b=0; // L: where paper, photo and critic lie on the drawing board. Sideways there is no room round it, so the note goes over the photo's column, a to b
  if(L)if(L.photo.x>L.paper.x+L.paper.w){a=L.paper.x+L.paper.w+4;b=c.x+c.w-4}else if(L.photo.y+L.photo.h<=L.paper.y){a=c.x+4;b=c.x+c.w-4}else{a=c.x-4;b=L.paper.x-3}
  if(!L&&!low&&c?.big&&vw<400){a=(parseFloat(el.lv.style.left)||0)+el.lv.offsetWidth+8;b=vw-10} // a very narrow phone: two short lines beside Leave
  e.style.maxWidth=b>a?b-a+'px':'';e.classList.toggle('two',b>a&&b-a<236);const w=e.offsetWidth,ht=e.offsetHeight;
  if(!c){x=(vw-w)/2;y=vh*(vh>vw?.3:.2)}
  else if(low&&!c.big){x=c.x+(c.w-w)/2;y=c.y-ht-8;if(y<4){x=c.x-w-12;y=c.y+c.h*.3}}
  else if(L){x=(a+b-w)/2;y=L.critic&&!(L.photo.y+L.photo.h<=L.paper.y)?L.critic.y-ht/2:L.photo.y+Math.max(0,(L.photo.h-ht)/2)}
  else if(low){x=c.x+(c.w-w)/2;y=4}
  else{x=b>a?a:(parseFloat(el.lv.style.left)||0)+el.lv.offsetWidth+10;y=c.y-31-ht/2;const s=$('#sys').getBoundingClientRect();if(x+w>vw-8||s.width&&x+w>s.left&&y<s.bottom&&y+ht>s.top){x=c.x;y=c.y-62-ht}}
  e.style.left=Math.round(clamp(x,6,Math.max(6,vw-w-6)))+'px';e.style.top=Math.round(Math.max(4,y))+'px'}
function slip(W,view,dt){ // every frame of a round
  desk=view.game?.big&&view.game.state?.L||null;if(desk&&!(desk.paper&&desk.photo))desk=null;
  if(slipW!==W){slipW=W;slips=0;heardAt=W.alerts?.length?W.alerts[W.alerts.length-1].last:null}
  if(!view.team){const o=W.alerts?.[W.alerts.length-1];if(o&&o.last!==heardAt&&(heardAt===null||W.t-heardAt>=4||!o.told)){heard(!!o.told);o.told=true;heardAt=o.last}} // alone the rules only keep a list. The first one of a circle comes with a sound
  if(heardT>0){if((heardT-=dt)<=0)hush();else placeHeard($('#heard'))}
  if(slips==1){if(view.game||W.p.held)slipT=1.5;else if((slipT-=dt)<=0){slips=2;say('Mistakes show the guard roughly where you are.')}}} // once a round, when the paws are free again
const giveHint=n=>{if(!seenHint[n]){seenHint[n]=1;hint=n;hintT=5}};
function say(t){t=words(t);if(!t||mode!='play'&&!cur)return;const L=cur?.L||levels()[cur?.i];if(L&&t==words(L.tip||''))return; // the job tip has its own card
  lookToast=false;const s=$('#say');s.textContent=t;s.hidden=false;sayT=1.8+t.length*.05}

// ---------- DOM HUD ----------
const memo=new WeakMap(),set=(el,v,html)=>{if(memo.get(el)!==v){memo.set(el,v);if(html)el.innerHTML=v;else el.textContent=v}};
let el={},was=null,idleT=0,dareT=0,G0=null,goalT=0,spin=0;
const PLACE={bolt:'Power',van:'Van',rope:'Rope',door:'Door',camera:'Photo',swap:'Swap',star:'Prize',art:'Art',safe:'Safe',key:'Key',pencil:'Sketch',bin:'Chute',friend:'Friend',bag:'Basket'};
// the one thing to do now: MH.fun decides, this is what we say without it
function goalOf(W){let G=null;try{G=MH.fun?.goal?.(W)}catch{}if(G?.t)return G;
  const pz=prizeOf(W),bag=W.p.bag||[],van=W.van||null;
  if(van&&pz?.van&&!bag.length)return{t:'Drive off!',at:W.ex,icon:'van'};if(van&&bag.includes(pz?.id))return{t:'Take it to the van',at:W.ex,icon:'van'};
  if(!van&&pz?.got)return{t:'Climb the rope',at:W.ex,icon:'rope'};return{t:'Steal the prize',sub:pz?.n,at:pz?{x:pz.x+(pz.nx||0)*.5,z:pz.z+(pz.nz||0)*.5,y:pz.y}:null,icon:'star'}}
// show a goal {t,sub,at,icon} in the label; p and yaw turn the arrow
function goalChip(G,p,yaw,sub){set(el.ob,G.t);set(el.os,sub??G.sub??'');set(el.gi,ic(PIC[G.icon]?G.icon:'star'),1);
  const a=p&&G.at;if(el.way.hidden==!!a)el.way.hidden=!a;if(!a)return;if(!el.way.firstChild)el.way.innerHTML=ic('up')+'<span></span>';
  const d=Math.round(hyp(a,p)),r=Math.round((Math.atan2(a.z-p.z,a.x-p.x)-yaw)*57.3/5)*5;el.way.firstChild.style.transform=d<1?'rotate(180deg)':`rotate(${r}deg)`;set(el.way.lastChild,d+' m')}
const slot=(l)=>`<span class="in${l?.prize?' star':''}">${ic(l?.prize?'star':l?.k=='S'?'gem':PIC[l?.k]?l.k:'art')}</span>`;
function bagHTML(loot,bag,cap,photo,sketch){const find=id=>loot.find(l=>l.id===id)||loot[id],n=Math.max(cap,bag.length);set(el.sl,Array.from({length:n},(_,i)=>i<bag.length?slot(find(bag[i])):'<span></span>').join('')+(photo?`<span class="ph">${ic('camera')}</span>`:'')+(sketch?`<span class="sk">${ic('pencil')}</span>`:''),1);
  if(el.sl.hidden)el.sl.hidden=false;const t=`Bag: ${bag.length} of ${cap}${photo?', a photo':''}${sketch?', a sketch':''}`;if(el.sl.getAttribute('aria-label')!=t)el.sl.setAttribute('aria-label',t)}
// what the thieves need: points in the van, striped what is in your own bag
function need(have,all,bag){const e=$('#need');if(!e)return;if(!all){if(!e.hidden)e.hidden=true;return}
  const go=have>=all,k=have+'/'+all+'/'+bag;if(e.hidden)e.hidden=false;if(e._k===k)return;e._k=k;e.classList.toggle('go',go);if(!e.firstChild.innerHTML)e.firstChild.innerHTML=ic('van');
  e.querySelector('p').innerHTML=go?`<b>${have} of ${all}</b> Enough! Get out`:`<b>${have} of ${all}</b> points to win${bag?`, +${bag} in your bag`:''}`;e.querySelector('s').style.width=Math.min(100,have/all*100)+'%';e.querySelector('u').style.width=Math.max(0,Math.min(100-have/all*100,bag/all*100))+'%'}
const noBag=()=>{if(!el.sl.hidden)el.sl.hidden=true};
function hudDom(W,view,dt){
  const got=W.loot.filter(l=>l.got),clock=fmt(W.t-(W.drawT||0));if((goalT-=dt)<=0||!G0){goalT=.2;G0=goalOf(W)}
  goalChip(G0,W.p,view.yaw,vw<360||vh<300?`${clock}, ${got.length} of ${W.loot.length}`:G0.sub||`${clock}, ${got.length} of ${W.loot.length} pieces`);
  const chase=W.gs.some(o=>o.st=='chase'),near=chase||W.gs.some(o=>o.sus>.06||o.st=='look')||W.cams.some(c=>c.sus>.06),seek=W.gs.some(o=>o.search),bad=W.p.pose&&W.p.cover===false;stateN=chase?2:near||seek||bad?1:0;if(W.p.held)stateN=2;
  if(chase)giveHint('chase');else if(W.gs.some(o=>o.sus>.15))giveHint('noticed');
  const [face,text]=W.status=='caught'?['eye2','Caught!']:W.p.dance?['eye0','Dancing!']:W.p.held?['eye2',W.p.held=='cell'?'In jail':'Caught!']:W.calmT>0?['eye0','Nobody noticed']:chase?['eye2','RUN!']:W.p.stall?['eye0','Busy in here!']:bad?['eye1','He saw you climb up']:seek?['seek','He is looking for you']:near?['eye1',W.p.pose?'Do not blink':'He noticed something']:W.p.pose?['statue','Just a statue']:['eye0','Hidden'];
  if(el.st.dataset.s!=stateN)el.st.dataset.s=stateN;set(el.st,ic(face)+text,1);
  el.vig.classList.toggle('on',chase);
  need(0,0,0);belt(!!W.p.key,'You have his key');if(W.van)bagHTML(W.loot,W.p.bag||[],W.p.cap||W.bagMax||3+(save.up?.bag|0),W.photo!=null,!!W.sketch);else noBag();
  if(W.dares?.length){set(el.da,W.dares.map(d=>`<li class="${d.done?'d':d.failed?'x':''}"><i>${d.done?ic('tick'):d.failed?ic('cross'):''}</i><span>${esc(d.t)}</span></li>`).join(''),1);if(el.da.hidden)el.da.hidden=false;dareT-=dt;el.da.classList.toggle('open',dareT>0&&touch&&vh>700&&vh>vw&&vw>=340)}else if(!el.da.hidden)el.da.hidden=true;
  const cnt=(n,i,k,name)=>`${ic(i)}<span aria-label="${n} ${name}">${n}</span><kbd>${k}</kbd>`;
  if(!touch){el.sc.hidden=el.tc.hidden=false;set(el.tc,cnt(W.throwN,'trinket','F','trinkets'),1);el.tc.classList.toggle('none',!W.throwN);set(el.sc,cnt(W.smokeN,'smoke','Q','smoke puffs'),1);el.sc.classList.toggle('none',!W.smokeN)}
  else{set(el.tT,`${ic('trinket')}Trinket<i>${W.throwN}</i>`,1);set(el.tS,`${ic('smoke')}Smoke<i>${W.smokeN}</i>`,1);el.tT.classList.toggle('dim',!W.throwN);el.tS.classList.toggle('dim',!W.smokeN);el.tA.classList.toggle('hot',!!(MHnear||W.crack||W.p.pose||W.p.stall))}
  if(el.kc.hidden==!!W.key)el.kc.hidden=!W.key;
  cools(W.cd,W.cdMax,'toss','smoke');react(W,chase,got,dt)}

// ---------- cooldowns ----------
// cool(button or chip, seconds left, full length): the shutter, whole seconds when it is a long one, a pop when it is ready again
const cooling=new Map(),once=(e,c,t)=>{e.classList.remove(c);void e.offsetWidth;e.classList.add(c);setTimeout(()=>e.classList.remove(c),t)};
function cool(e,left,max){if(!e)return;left=+left||0;max=+max||left||1;const old=cooling.get(e)||0;if(left<=.02){if(!old)return;cooling.delete(e);e.classList.remove('cd');e.removeAttribute('data-cd');e.style.removeProperty('--cool');if(!e.hidden&&mode=='play'){once(e,'ready',420);if(max>2)MH.audio?.play('pop')}return}
  if(!e.classList.contains('cd'))e.classList.add('cd');cooling.set(e,left);const p=Math.round(clamp(left/max,0,1)*50)*2+'%',n=max>2?String(Math.ceil(left)):null;if(e.style.getPropertyValue('--cool')!=p)e.style.setProperty('--cool',p);if(e.getAttribute('data-cd')!==n)n==null?e.removeAttribute('data-cd'):e.setAttribute('data-cd',n)}
const nope=e=>{if(e&&cooling.has(e))once(e,'nope',300)};
const cools=(cd={},max={},one,two)=>{for(const [k,b,c] of [[one,el.tT,el.tc],[two,el.tS,el.sc],['phone',el.tC,el.cc]]){const v=k?cd?.[k]:0,m=k?max?.[k]:0;cool(b,v,m);cool(c,v,m)}};

// ---------- stickers, stamps and shakes ----------
// pop(kind,big,small): kind '' yellow, 'good' mint, 'bad' red with a shake, 'stamp'
let popN=0;const DOWN=['Straight down the chute!','Mind the banana peels!','Everybody heard that!','It landed on something soft'];
let popAt=-9999; // while a big word is up, the prompt under it waits
function pop(kind,big,small){if(mode!='play')return;const b=$('#pops'),d=document.createElement('div');d.className='pop '+(kind||'');d.innerHTML=`<b>${esc(big)}</b>${small?`<small>${esc(small)}</small>`:''}`;
  while(b.firstChild)b.firstChild.remove();b.append(d);dareT=0;popAt=performance.now();setTimeout(()=>d.remove(),1700);if(kind=='bad')jolt()}
function jolt(){const e=$('#hud');e.classList.remove('jolt');void e.offsetWidth;e.classList.add('jolt');setTimeout(()=>e.classList.remove('jolt'),450)}
const belt=(on,name)=>{const b=$('#belt');if(b.hidden==!!on){b.hidden=!on;b.innerHTML=ic('key');b.setAttribute('aria-label',name||'Key')}}; // the small key picture
const fade=()=>{if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;const d=document.createElement('div');d.className='blink';$('#hud').before(d);setTimeout(()=>d.remove(),700)}; // a quick cut, as in a film
const sketched=(s=1)=>pop('stamp',s>=.8?'Masterpiece!':s>=.45?'Good enough':'What is that?',joke(s>=.45?'sketched':'badsketch')); // a drawing is finished
function react(W,chase,got,dt){ // watch the game and shout about it
  const now={got:got.length,van:W.vanN|0,photo:W.photo??null,chase,dares:(W.dares||[]).filter(d=>d.done).length},p=was;was=now;
  if(W.p.speed>.1||W.job||W.p.pose||chase)idleT=0;else if((idleT+=dt)>22){idleT=-20;if($('#say').hidden)say(joke('idle'))}
  if(!p)return;
  if(now.dares>p.dares){const d=W.dares.filter(d=>d.done).pop();MH.audio?.play('stamp');pop('stamp','Dare done!',`+${d?.coins|0} coins`)}
  else if(now.van>p.van&&W.clang?.t>0)pop('good','CLANG!',DOWN[now.van%DOWN.length]);
  else if(now.van>p.van)pop('good','THUNK!',joke('van','Straight into the van!'));
  else if(now.got>p.got)pop('',['YOINK!','MINE!','GOT IT!'][now.got%3],joke('stolen',got[got.length-1]?.n));
  else if(now.photo!=null&&now.photo!==p.photo)pop('','CLICK!','Now find a toilet');
  else if(chase&&!p.chase)pop('bad','BUSTED!',joke('chased'));else if(!chase&&p.chase&&!W.p.held)pop('good','PHEW!')}

// ---------- touch pad ----------
// Every finger is followed from the window, by its own number. One walks (it started in the stick zone while nobody else held the stick), the newest
// of the others looks around. A finger on a button that slides away looks too, and the button stays down. Fingers whose end the browser
// never told us about are thrown out as soon as a new touch shows that they are gone.
const F=new Map(),SLIDE=10;let stickId=null,lookId=null,acting=false,sneaking=false,bx=0,by=0;
function steer(f){const R=42;let x=(f.x-bx)/R,y=(f.y-by)/R;const m=Math.max(1,Math.hypot(x,y));x/=m;y/=m;$('#nub').style.transform=`translate(${x*R}px,${y*R}px)`;h.stick?.(x,y)}
function walkWith(f){const base=$('#base');stickId=f.id;f.look=false;base.style.transform='';const r=base.getBoundingClientRect(),z=$('#zone').getBoundingClientRect(); // the stick comes to the thumb
  bx=clamp(f.sx,z.left+66,Math.max(z.left+66,z.right-56));by=clamp(f.sy,z.top+60,z.bottom-66);base.style.transform=`translate(${bx-r.left-r.width/2}px,${by-r.top-r.height/2}px)`;steer(f)}
function drop(id){const f=F.get(id);if(!f)return;F.delete(id);
  if(f.btn===el.tA&&acting){acting=false;h.act?.(false)}if(f.btn===el.tJ)h.jump?.(false);
  if(id===stickId){stickId=null;$('#base').style.transform=$('#nub').style.transform='';h.stick?.(0,0)}
  if(id===lookId){lookId=null;for(const q of F.values())if(q.look)lookId=q.id}}
function release(){for(const id of [...F.keys()])drop(id);if(acting){acting=false;h.act?.(false)}if(sneaking){sneaking=false;h.sneak?.(false);$('#tN').setAttribute('aria-pressed','false')}}
// the browser's own list of touches: more fingers here than there means some are ghosts
function sweep(list){if(F.size<=list.length)return;const T=[...list],far=f=>T.length?Math.min(...T.map(t=>Math.hypot(t.clientX-f.x,t.clientY-f.y))):1e9;
  for(const f of [...F.values()].filter(f=>f.touch).sort((a,b)=>far(b)-far(a)).slice(0,F.size-T.length))drop(f.id);
  if(stickId==null)for(const f of [...F.values()].reverse())if(f.zone&&!f.moved){if(lookId===f.id)lookId=null;walkWith(f);break}}
function pad(){
  addEventListener('pointerdown',e=>{const t=e.target;if(mode!='play'||e.button>0||!t.closest)return;
    if(e.isPrimary&&e.pointerType=='touch')for(const id of [...F.keys()])drop(id);drop(e.pointerId); // the first finger on the glass: nobody else can still be there
    const btn=t.closest('#btns button'),zone=!!t.closest('#zone');if(!btn&&!zone&&!t.closest('#look,#pad')&&!(t.id=='gl'&&e.pointerType!='mouse'))return;
    const x=e.clientX,y=e.clientY;if(card&&x>card.x-12&&x<card.x+card.w+12&&y>card.y-12&&y<card.y+card.h+12)return; // it belongs to the mini-game
    MH.audio?.unlock();const f={id:e.pointerId,x,y,sx:x,sy:y,btn,zone,look:!btn,moved:false,touch:e.pointerType=='touch'};F.set(f.id,f);if(btn)return;
    if(zone&&stickId==null)walkWith(f);else lookId=f.id},true);
  addEventListener('pointermove',e=>{const f=F.get(e.pointerId);if(!f)return;const dx=e.clientX-f.x,dy=e.clientY-f.y;f.x=e.clientX;f.y=e.clientY;
    if(!f.moved&&Math.hypot(f.x-f.sx,f.y-f.sy)>SLIDE){f.moved=true;if(f.btn){f.look=true;lookId=f.id;return}}
    if(f.id===stickId)steer(f);else if(f.id===lookId)h.look?.(dx,dy)},true);
  for(const t of ['pointerup','pointercancel'])addEventListener(t,e=>drop(e.pointerId),true);
  for(const t of ['touchstart','touchend','touchcancel'])addEventListener(t,e=>sweep(e.touches),{capture:true,passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release()});
  const A=el.tA,J=el.tJ,tap=(b,f)=>{b.onpointerdown=e=>{e.preventDefault();nope(b);f()};b.onclick=e=>{if(!e.detail)f()}}; // detail 0: pressed by keyboard or a screen reader
  A.onpointerdown=()=>{if(!acting){acting=true;h.act?.(true)}};A.onclick=e=>{if(!e.detail){h.act?.(true);setTimeout(()=>h.act?.(false),1100)}};
  J.onpointerdown=e=>{e.preventDefault();h.jump?.(true)};J.onclick=e=>{if(!e.detail){h.jump?.(true);h.jump?.(false)}}; // hold it to keep hopping
  tap(el.tT,()=>h.toss?.());tap(el.tS,()=>h.smoke?.());tap(el.tC,()=>h.phone?.());tap(el.tN,()=>{sneaking=!sneaking;el.tN.setAttribute('aria-pressed',sneaking);h.sneak?.(sneaking)});
  for(const x of [$('#look'),$('#pad')])x.oncontextmenu=e=>e.preventDefault()}

// ---------- overlay drawing ----------
let map=null,vw=0,vh=0,sa={t:12,r:12,b:14,l:12},mapR=84,last=0,time=0;
const font=(n,w=600)=>{g.font=`${w} ${n}px Figtree,system-ui,sans-serif`};
const box=(x,y,w,ht,r,c)=>{g.fillStyle=c;g.beginPath();if(g.roundRect)g.roundRect(x,y,w,ht,r);else g.rect(x,y,w,ht);g.fill()};
const ring=(w,c=INK)=>{g.lineWidth=w;g.strokeStyle=c;g.stroke()},fun=n=>{g.font=`400 ${n}px "Bagel Fat One",Figtree,system-ui,sans-serif`};
const disc=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,TAU);g.fill()};
function size(w,ht){const d=Math.min(2,devicePixelRatio||1),W=Math.round(w*d),H=Math.round(ht*d);if(ov.width!=W||ov.height!=H||vw!=w||vh!=ht){ov.width=W;ov.height=H;vw=w;vh=ht;const s=getComputedStyle($('#hud'));sa={t:parseFloat(s.paddingTop)||12,r:parseFloat(s.paddingRight)||12,b:parseFloat(s.paddingBottom)||14,l:parseFloat(s.paddingLeft)||12};
    const m=Math.min(w,ht);mapR=ht<280?40:m<330?44:m<440?52:m<760?66:88;document.documentElement.style.setProperty('--map',mapR*2+'px')}g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,ht);g.lineCap=g.lineJoin='round'}

// a speech bubble with keys in it. parts: strings and {k:key}
function bubble(x,y,parts,sub,prog=0,tail=true){if(phoneOn)return;
  font(16,800);const ws=parts.map(p=>p.k?(font(15,800),Math.max(30,g.measureText(p.k).width+18)):(font(16,800),g.measureText(p).width));const sum=ws.reduce((a,b)=>a+b+8,-8);let w=sum+30,sw=0;
  if(sub){font(14);sw=g.measureText(sub).width+30}w=Math.max(w,sw);const ht=sub?66:46,k=Math.min(1,(vw-20)/w),shape=()=>{g.beginPath();if(g.roundRect)g.roundRect(-w/2,-ht-10,w,ht,16);else g.rect(-w/2,-ht-10,w,ht)};
  const low=touch&&!(vh<500&&vw>vh)?(vw<=360?230:260):touch?20:80;x=clamp(x,w*k/2+10,vw-w*k/2-10);y=clamp(y,sa.t+76+ht,vh-sa.b-low);
  for(const b of blocks)if(b.b<vh*.6&&x+w*k/2+6>b.l&&x-w*k/2-6<b.r&&y-(ht+10)*k<b.b+8)y=Math.min(b.b+18+(ht+10)*k,vh-sa.b-low); // never on top of the labels
  g.save();g.translate(x,y);g.scale(k,k);g.save();g.translate(0,4);g.fillStyle=INK;shape();g.fill();ring(6);g.restore();
  if(tail){g.fillStyle=CREAM;g.beginPath();g.moveTo(-10,-12);g.lineTo(10,-12);g.lineTo(0,5);g.closePath();ring(6);g.fill()}
  shape();ring(6);g.fillStyle=CREAM;g.fill();if(tail){g.beginPath();g.moveTo(-8,-13);g.lineTo(8,-13);g.lineTo(0,0);g.fill()}
  if(prog>0){g.save();shape();g.clip();g.fillStyle=MINT;g.fillRect(-w/2,-ht-10,w*Math.min(1,prog),ht);g.restore()}
  let cx=-sum/2,cy=-ht-10+23;g.textBaseline='middle';g.textAlign='center';
  parts.forEach((p,i)=>{const W=ws[i];if(p.k){box(cx,cy-13,W,29,9,INK);box(cx,cy-15,W,28,9,INK);box(cx+2,cy-13,W-4,24,7,GOLD);font(15,800);g.fillStyle=INK;g.fillText(p.k,cx+W/2,cy)}else{font(16,800);g.fillStyle=INK;g.fillText(p,cx+W/2,cy+1)}cx+=W+8});
  if(sub){font(14);g.fillStyle=SOFT;g.fillText(sub,0,cy+26)}g.restore()}

// An eyelid that opens as a warden grows sure of you
function eye(x,y,s,lvl,hot){const c=hot?RED:AMBER,o=.25+.75*lvl;g.save();g.translate(x,y);
  disc(0,0,s*1.5,INK);g.strokeStyle='#8d5460';g.lineWidth=s*.24;g.beginPath();g.arc(0,0,s*1.5,0,TAU);g.stroke();g.strokeStyle=c;g.beginPath();g.arc(0,0,s*1.5,-Math.PI/2,-Math.PI/2+TAU*Math.min(1,hot?1:lvl));g.stroke();
  g.fillStyle=c;g.beginPath();g.moveTo(-s,0);g.quadraticCurveTo(0,-s*1.35*o,s,0);g.quadraticCurveTo(0,s*1.35*o,-s,0);g.fill();disc(0,0,s*.34*Math.min(1,o+.25),INK);g.restore()}
// where a world direction leaves the screen, seen from the camera's heading
// (kept clear of the HUD: extra is how far inside the outer ring to stay)
function edge(rel,extra){const low=(vh<500&&vw>vh),ix=(touch&&low?192:52)+extra,top=(touch&&!low?170:46)+extra,bot=(touch&&!low?276:low?84:96)+extra,dx=Math.sin(rel),dy=-Math.cos(rel),cx=vw/2,cy=(top+vh-bot)/2,k=Math.min((cx-ix)/Math.max(1e-4,Math.abs(dx)),(vh-bot-top)/2/Math.max(1e-4,Math.abs(dy)));return{x:cx+dx*k,y:cy+dy*k,a:Math.atan2(dy,dx)}}
let blocks=[],blockT=0;
function measure(dt){if((blockT-=dt)>0)return;blockT=.4;const m=mapR*2;blocks=[{l:vw-sa.r-m,r:vw,t:0,b:sa.t+m+(touch&&(vh<500&&vw>vh)?0:52)}];for(const n of ['#obj','#state','#got','#kc','#sys']){const r=$(n).getBoundingClientRect();if(r.width)blocks.push({l:r.left,r:r.right,t:r.top,b:r.bottom})}}
const PX=46,PY=44,under=q=>blocks.find(b=>q.x>b.l-PX&&q.x<b.r+PX&&q.y>b.t-PY&&q.y<b.b+PY);
function clearOf(q){for(let i=0;i<3;i++){const b=under(q);if(!b)break;const c=[[b.l-PX-q.x,0],[b.r+PX-q.x,0],[0,b.b+PY-q.y]].filter(([x])=>q.x+x>40&&q.x+x<vw-40).sort((m,n)=>Math.hypot(...m)-Math.hypot(...n))[0];if(!c)break;q={...q,x:q.x+c[0],y:q.y+c[1]}}return q}
const onScreen=(q,m)=>q&&!q.behind&&q.x>m&&q.x<vw-m&&q.y>m&&q.y<vh-m;

function wardens(W,view){const p=W.p,ps=view.project(p.x,p.y+.8,p.z);
  const each=(o,top,on)=>{const hot=o.st=='chase';if(!(hot||o.sus>.06||o.st=='look'||on))return;const lvl=hot?1:Math.max(o.sus||0,o.st=='look'?.3:0),q=view.project(o.x,o.y+top,o.z);
    if(onScreen(q,34)&&!under(q))return eye(q.x,q.y,hot?13:11,lvl,hot);
    const e=clearOf(edge(Math.atan2(o.z-p.z,o.x-p.x)-view.yaw,0)),b=hot&&!calm.matches?1+.12*Math.sin(time*9):1,s=(hot?16:13)*b;
    g.save();g.translate(e.x,e.y);g.rotate(e.a);g.fillStyle=hot?RED:AMBER;g.beginPath();g.moveTo(s*2.8,0);g.lineTo(s*1.1,-s*1.5);g.lineTo(s*1.1,s*1.5);g.closePath();g.lineWidth=4;g.strokeStyle=INK;g.stroke();g.fill();g.restore();eye(e.x,e.y,s,lvl,hot)};
  for(const o of W.gs)each(o,o.kind=='beetle'?1:1.85);for(const c of W.cams)each(c,.6)}

// a fat arrow sticker at a place in the world, or at the edge of the screen when it is out of sight
function marker(W,view,o,name,col,up,icon){if(phoneOn)return;const p=W.p,q=view.project(o.x,(o.y??p.y??0)+up,o.z),m=touch?70:62;let x,y,a=null;
  if(onScreen(q,m)){const c=clearOf(q);x=c.x;y=c.y;if(c!=q)a=Math.atan2(q.y-y,q.x-x);else if(!calm.matches)y+=Math.sin(time*3)*3}else{const e=clearOf(edge(Math.atan2(o.z-p.z,o.x-p.x)-view.yaw,(vh<500&&vw>vh)?26:44));x=e.x;y=e.y;a=e.a}
  g.save();g.translate(x,y);const tip=r=>{g.save();g.rotate(r);g.fillStyle=col;g.beginPath();g.moveTo(35,0);g.lineTo(17,-14);g.lineTo(17,14);g.closePath();ring(6);g.fill();g.restore()};tip(a??Math.PI/2);
  disc(0,0,19.5,INK);disc(0,0,16.5,col);const I=icon&&glyph(icon);if(I){g.save();g.translate(-11,-11);g.scale(22/24,22/24);I();g.restore()}else disc(0,0,5,INK);
  font(14,800);g.textAlign='center';g.textBaseline='middle';const t=name+' '+Math.round(hyp(o,p))+' m',ty=a==null||Math.sin(a)>.5?-33:33,w=g.measureText(t).width+18;box(-w/2,ty-13,w,26,13,INK);box(-w/2+2.5,ty-10.5,w-5,21,10.5,CREAM);g.fillStyle=INK;g.fillText(t,0,ty+1);g.restore()}
const GL={};function glyph(n){ // the same icons on the canvas
  if(!PIC[n]||PIC[n].includes('<g'))return null;if(!GL[n]){const L=[];for(const m of PIC[n].matchAll(/<(path|circle)([^>]*)>/g)){const at=k=>(m[2].match(new RegExp('(?:^|\\s)'+k+'="([^"]*)"'))||[])[1],P=new Path2D(m[1]=='path'?at('d'):undefined);if(m[1]=='circle')P.arc(+at('cx'),+at('cy'),+at('r'),0,TAU);L.push([P,at('class'),+at('stroke-width')||2.4])}GL[n]=L}
  return()=>{g.lineCap=g.lineJoin='round';for(const [P,c,w] of GL[n]){if(c){g.fillStyle={f:INK,w:CREAM,r:CORAL,y:GOLD}[c];g.fill(P)}if(c!='f'){g.lineWidth=w;g.strokeStyle=INK;g.stroke(P)}}}}
function pin(W,view){const G=G0,o=G?.at;if(o&&touch&&!onScreen(view.project(o.x,(o.y??W.p.y)+2,o.z),70))return; // the label's own arrow says enough on a phone
  if(!o||W.crack||W.job||W.p.stall||W.p.held||hyp(o,W.p)<(MHnear?3:1.4))return;const go=G.icon=='van'||G.icon=='rope'||G.icon=='bin';marker(W,view,o,PLACE[G.icon]||'Go',go?MINT:GOLD,go?1.8:2.1,G.icon)}

const ASK={chute:'Throw it down',slide:'Slide out',power:'Cut the power',snatch:'Snatch his key',photo:'Take a photo',stall:'Shut the door',sketch:'Start sketching',cut:'Swap it',van:'Throw it in',safe:'Crack the safe',paint:'Hang a copy',switch:'Cut the power',pose:'Pose as a statue',loot:'Steal it',out:'Open the door'},UPTO={photo:2.4,cut:2.4,paint:2.5,stall:2.1,sketch:1.9,van:2.3,switch:1.9,pose:1.7,safe:1.7};
function prompts(W,view){if(performance.now()-popAt<1100)return;const p=W.p,n=view.near,at=(o,up)=>{const q=view.project(o.x,(o.y??p.y)+up,o.z);return q&&!q.behind?q:{x:vw/2,y:vh*.45}};
  if(W.crack||W.job)return;
  if(p.held&&W.arrest){const a=W.arrest,cell=p.held=='cell',q=at(p,cell?1.45:2.3);if(!cell)return a.all>.7?bubble(q.x,q.y,[{k:K('E')},'to skip']):0;return a.wait>0?bubble(q.x,q.y,[`Next try in ${Math.ceil(a.wait)}`]):bubble(q.x,q.y,[{k:K('E')},'to break out'],a.tries==1?'Your last try':`${a.tries} tries left`)}
  if(p.pose){const q=at(p,1.9);return bubble(q.x,q.y,['Walk to climb down'])}
  if(n){const press=t=>[{k:K('E')},t],near=(list,o)=>list.reduce((b,x)=>!b||hyp(x,o)<hyp(b,o)?x:b,null);
    const l=['loot','photo','cut'].includes(n.type)?W.loot[n.id]?.id===n.id?W.loot[n.id]:near(W.loot.filter(x=>!x.got),n):null,q=at(n,n.type=='loot'?l?.k=='f'?2.5:2:UPTO[n.type]||1.8);
    return bubble(q.x,q.y,n.type=='loot'&&!MH.games?['Hold',{k:K('E')}]:n.type=='snatch'?['Hold',{k:K('E')},'to snatch his key']:press(n.type=='loot'||!n.label?ASK[n.type]||'Use it':['pose','safe','switch','paint'].includes(n.type)?ASK[n.type]:n.label),l?n.type=='loot'?`${l.n}, ${l.v} coins`:l.n:n.type=='sketch'?'Nobody is looking':'',p.taking||0)}
  if(!W.key)for(const d of W.doors)if(!d.open&&hyp(d,p)<2){const q=at(d,2);return bubble(q.x,q.y,['Locked. Find the key'])}
  if(!prizeOf(W)?.[W.van?'van':'got']&&hyp(W.ex,p)<1.6){const q=at(W.ex,2);return bubble(q.x,q.y,[W.van?'Your van. Looks normal':'Take the prize first'])}}

function dial(W){const c=W.crack,lw=vh<500&&vw>vh,R=lw?clamp((vh-97)/2-24,38,62):touch?74:84,x=vw/2+(vw>900&&!lw?250:0),y=lw?R+34:vw>900?vh/2:vh*.42,hit=Math.abs(adiff(c.a,c.n))<c.w;
  disc(x,y+6,R+20,INK);disc(x,y,R+20,INK);disc(x,y,R+15,CORAL);disc(x,y,R+4,INK);disc(x,y,R,CREAM);
  g.strokeStyle=INK;g.lineWidth=2.5;g.beginPath();for(let i=0;i<48;i++){const a=i*TAU/48,k=i%4?7:13;g.moveTo(x+Math.cos(a)*(R-3),y+Math.sin(a)*(R-3));g.lineTo(x+Math.cos(a)*(R-k),y+Math.sin(a)*(R-k))}g.stroke();
  g.lineCap='butt';g.strokeStyle=hit?'#0fae78':'#138f87';g.lineWidth=hit?24:20;g.beginPath();g.arc(x,y,R-13,c.n-c.w,c.n+c.w);g.stroke();g.lineCap='round';
  g.save();g.translate(x,y);g.rotate(c.a);g.fillStyle='#c9203a';g.beginPath();g.moveTo(R-2,0);g.lineTo(R*.3,-8);g.lineTo(R*.3,8);g.fill();g.restore();
  disc(x,y,R*.42,INK);for(let i=0;i<3;i++){const px=x+(i-1)*R*.25;g.lineWidth=2;g.strokeStyle='#c98a86';disc(px,y,R*.09,i<c.i?TEAL:'#4a1226');g.beginPath();g.arc(px,y,R*.09,0,TAU);g.stroke()}
  bubble(x,lw?vh:y+R+84,[{k:K('E')},'on the green'],'',0,false)}

const WALLS='#fVT',ch=(W,x,z)=>W.R[z]?.[x]??'#';
function bake(W){const s=W.w>30?12:16,c=document.createElement('canvas');c.width=W.w*s;c.height=W.h*s;const b=c.getContext('2d',{willReadFrequently:true});b.scale(s,s);const FL=['#ffe9c4','#ffd894','#f7c06a'],PAPER='#a9d99a',open=(W.L?.open||W.open||[]);
  const lvl=(x,z)=>{const y=MH.core?.floorY?.(W,x+.5,z+.5)??0;return clamp(Math.round(y/1.2),0,2)};
  for(let z=0;z<W.h;z++)for(let x=0;x<W.w;x++){const k=ch(W,x,z);
    if(WALLS.includes(k)){let side=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++)if(!WALLS.includes(W.R[z+j]?.[x+i]??'#'))side=1;if(side){b.fillStyle=INK;b.fillRect(x,z,1.02,1.02)}continue}
    b.fillStyle=Array.isArray(open)&&open.some(r=>x>=r[0]&&z>=r[1]&&x<=r[2]&&z<=r[3])?PAPER:FL[lvl(x,z)];b.fillRect(x,z,1.02,1.02);
    if(k=='G'){b.fillStyle='#8fe0ff';b.fillRect(x,z,1.02,1.02)}
    if(k=='C'){b.fillStyle=INK;b.beginPath();b.arc(x+.5,z+.5,.36,0,TAU);b.fill()}
    if(k=='o'){b.strokeStyle='#b98a5a';b.lineWidth=.12;b.beginPath();b.arc(x+.5,z+.5,.28,0,TAU);b.stroke()}
    const st=W.S?.[z]?.[x];if(st){b.strokeStyle='#2b0a1688';b.lineWidth=.1;b.beginPath();for(let i=1;i<4;i++)if('lr'.includes(st.dir)){b.moveTo(x+i/4,z+.1);b.lineTo(x+i/4,z+.9)}else{b.moveTo(x+.1,z+i/4);b.lineTo(x+.9,z+i/4)}b.stroke()}
    b.strokeStyle='#2b0a16';b.lineWidth=.14;for(const [dx,dz] of [[1,0],[0,1]])if(MH.core?.edgeBlocked?.(W,x,z,dx,dz)){b.beginPath();if(dx){b.moveTo(x+1,z);b.lineTo(x+1,z+1)}else{b.moveTo(x,z+1);b.lineTo(x+1,z+1)}b.stroke()}}
  return c}
function sight(W,x,z,a,max){if(MH.core?.ray)return MH.core.ray(W,x,z,a,max);let d=.2;const cx=Math.cos(a),cz=Math.sin(a);while(d<max&&!'#fC'.includes(ch(W,Math.floor(x+cx*d),Math.floor(z+cz*d))))d+=.2;return Math.min(d,max)}
function minimap(W,view){if(phoneOn||card?.big)return;const R=mapR,cx=vw-sa.r-R,cy=sa.t+R,p=W.p,span=(R<60?7:8.5)+(W.w>30?1.5:0),s=R/span,rot=-view.yaw-Math.PI/2,pz=prizeOf(W);if(!map||map.W!==W)map={W,c:bake(W)};
  g.save();disc(cx,cy+4,R,INK);disc(cx,cy,R,'#8a5560');g.save();g.beginPath();g.arc(cx,cy,R-2,0,TAU);g.clip();g.translate(cx,cy);g.rotate(rot);g.scale(s,s);g.translate(-p.x,-p.z);g.drawImage(map.c,0,0,W.w,W.h);
  const near=o=>hyp(o,p)<span+(o.range||0)+1;
  for(const d of W.doors)if(!d.open){g.strokeStyle='#d9a441';g.lineWidth=.35;g.beginPath();if(d.axis=='x'){g.moveTo(d.x-.5,d.z);g.lineTo(d.x+.5,d.z)}else{g.moveTo(d.x,d.z-.5);g.lineTo(d.x,d.z+.5)}g.stroke()}
  for(const l of W.las)if(l.on){g.strokeStyle=RED;g.lineWidth=.2;g.beginPath();g.moveTo(l.x1,l.z1);g.lineTo(l.x2,l.z2);g.stroke()}
  const stalls=W.stalls||[];for(const t of stalls){const w=t.w||1,d=t.d||1,a=t.dx?d:w,b=t.dx?w:d;g.fillStyle=t.shut?CORAL:'#7fd0f5';g.fillRect(t.x-a/2+.08,t.z-b/2+.08,a-.16,b-.16)}
  (W.chutes||[]).forEach((c,i)=>{if(!near(c))return;const hot=W.clang&&W.clang.id===i&&W.clang.t>0;g.save();g.translate(c.x,c.z);g.rotate(-rot);const k=Math.max(2.1,13/s)/24;g.scale(k,k);g.fillStyle=hot?RED:MINT;g.beginPath();g.arc(0,0,15,0,TAU);g.fill();ring(3);g.translate(-12,-12);glyph('bin')();g.restore()}); // a small bin at every hatch, red when it has just clanged
  if(W.truck&&near(W.truck)){g.fillStyle=CORAL;g.strokeStyle=INK;g.lineWidth=.16;g.beginPath();g.arc(W.truck.x,W.truck.z,.8,0,TAU);g.fill();g.stroke()}
  const seen=view.team?.view?.watched;(W.cctv||[]).forEach((c,i)=>{if(!near(c))return;const live=c.live||seen?.includes(i);g.fillStyle=live?RED:'#7d6570';if(live&&!calm.matches&&time%.8<.4){g.globalAlpha=.35;g.beginPath();g.arc(c.x,c.z,1.3,0,TAU);g.fill();g.globalAlpha=1}g.beginPath();g.arc(c.x,c.z,live?.42:.28,0,TAU);g.fill()});
  const fan=(o,c)=>{if(!o.range||!near(o))return;g.fillStyle=c;g.beginPath();g.moveTo(o.x,o.z);for(let i=0;i<=8;i++){const a=o.a+o.half*(i/4-1),d=sight(W,o.x,o.z,a,o.range);g.lineTo(o.x+Math.cos(a)*d,o.z+Math.sin(a)*d)}g.fill()};
  for(const a of (view.team?view.team.view?.alerts:W.alerts)||[]){const f=calm.matches?.5:.5+.5*Math.sin(time*6),q=clamp((10-(a.t||0))/2,0,1);g.globalAlpha=q*(.22+.2*f);g.fillStyle=RED;g.beginPath();g.arc(a.x,a.z,a.r,0,TAU);g.fill();g.globalAlpha=q;g.strokeStyle=RED;g.lineWidth=.3+.25*f;g.stroke();g.globalAlpha=1}
  for(const o of W.gs)if(o.kind!='beetle')fan(o,o.st=='chase'?'#f0384fcc':o.st=='look'||o.sus>.06?'#ff7a1ecc':'#ff9a3d99');for(const c of W.cams)fan(c,c.sus>.06?'#f0384fcc':'#4aa8ff80');
  const dia=(o,r,c)=>{g.fillStyle=c;g.strokeStyle=INK;g.lineWidth=.12;g.beginPath();g.moveTo(o.x,o.z-r);g.lineTo(o.x+r,o.z);g.lineTo(o.x,o.z+r);g.lineTo(o.x-r,o.z);g.closePath();g.fill();g.stroke()};
  if(W.marks){for(const l of W.marks.dots)dia(l,.42,l.c);for(const o of W.marks.people){g.fillStyle=o.c;g.strokeStyle=INK;g.lineWidth=.14;g.beginPath();g.arc(o.x,o.z,.45,0,TAU);g.fill();g.stroke()}}
  else for(const l of W.loot)if(!l.got&&!l.prize)dia(l,l.master?.55:.42,l.master?CORAL:CREAM);
  if(W.keyAt&&!W.key){const k=W.keyAt;g.strokeStyle=GOLD;g.lineWidth=.2;g.beginPath();g.arc(k.x-.2,k.z,.25,0,TAU);g.moveTo(k.x+.05,k.z);g.lineTo(k.x+.6,k.z);g.lineTo(k.x+.6,k.z+.25);g.stroke()}
  if(W.sw&&W.power){g.fillStyle=RED;g.fillRect(W.sw.x-.3,W.sw.z-.3,.6,.6)}
  for(const o of W.gs){if(!near(o))continue;const c=o.st=='chase'?RED:o.st=='look'||o.sus>.06?AMBER:o.kind=='beetle'?'#d9a441':'#ff9a3d';g.fillStyle=c;g.strokeStyle=INK;g.lineWidth=.14;g.beginPath();if(o.kind=='beetle')g.ellipse(o.x,o.z,.5,.32,o.a,0,TAU);else g.arc(o.x,o.z,.42,0,TAU);g.fill();g.stroke()}
  g.restore();
  // prize and rope stay on the rim when they are out of range
  const mark=(o,c,rope)=>{if(!o)return;const dx=o.x-p.x,dz=o.z-p.z,a=Math.atan2(dz,dx)+rot,r=Math.min(R-9,Math.hypot(dx,dz)*s),x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;g.fillStyle=c;g.strokeStyle=INK;g.lineWidth=2;g.beginPath();if(rope)g.arc(x,y,6,0,TAU);else{g.moveTo(x,y-8);g.lineTo(x+7,y);g.lineTo(x,y+8);g.lineTo(x-7,y)}g.closePath();g.fill();g.stroke();if(rope)disc(x,y,2,INK);if(o.sign==3){g.fillStyle=INK;g.beginPath();g.moveTo(x+1,y-5);g.lineTo(x-3,y+1);g.lineTo(x,y+1);g.lineTo(x-1,y+5);g.lineTo(x+3,y-1);g.lineTo(x,y-1);g.fill()}else if(o.sign==2){g.fillStyle=INK;for(const u of [-3,0,3])g.fillRect(x+u-.8,y-3.5,1.6,7)}else if(o.sign){g.fillStyle=INK;g.fillRect(x-3.5,y-2.5,7,5)}};
  if(W.marks){for(const o of W.marks.rim)if(!o.hide||hyp(o,p)<span-.6)mark(o,o.c,o.rope)}else{mark(W.ex,G0?.icon=='van'||G0?.icon=='rope'?MINT:CREAM,1);if(pz&&!pz.got)mark(pz,GOLD);if(G0?.at&&G0.icon!='van'&&G0.icon!='rope'&&!(pz&&hyp(G0.at,pz)<1.5))mark(G0.at,CORAL)}
  g.save();g.translate(cx,cy);g.rotate(p.a+rot);g.fillStyle=TEAL;g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(9,0);g.lineTo(-6,-6.5);g.lineTo(-3,0);g.lineTo(-6,6.5);g.closePath();g.fill();g.stroke();g.restore();
  g.beginPath();g.arc(cx,cy,R-4,0,TAU);ring(8);g.beginPath();g.arc(cx,cy,R-4,0,TAU);ring(3.5,[CREAM,AMBER,RED][stateN]);g.restore()}

function frame(W,view){const now=performance.now(),dt=clamp((now-last)/1000,0,.1);last=now;time+=dt;
  const t=view?.touch??touch;if(t!==touch){touch=!!t;body.classList.toggle('touch',touch);vw=0;if(mode=='panel'&&ui.className=='menu')menu()}
  size(view?.w||innerWidth,view?.h||innerHeight);if(view?.practice&&mode=='practice')placeCard(!!view.game,view.game?.big);if(mode!='play'||!W)return;
  {const c=W.p.held=='carried'&&!!MH.wiggle?.on;if(body.classList.contains('wig')!=c)body.classList.toggle('wig',c);body.classList.toggle('shout',c&&!!view.team)}slip(W,view,dt);
  if(view.team){if(sayT>0&&(sayT-=dt)<=0)$('#say').hidden=true;$('#talk').hidden=false;teamHud(W,view,dt);return}
  if(cur!==W)play(W);
  viewLocked=view.locked!==false;MHnear=view.near||null;hudDom(W,view,dt);if(W.status&&W.status!='play'){placeCard(false);$('#talk').hidden=true;el.vig.classList.remove('on');return}$('#talk').hidden=false;
  coach(W,view,dt);if(sayT>0&&(sayT-=dt)<=0)$('#say').hidden=true;
  placeCard(!!view.game,view.game?.big);body.classList.toggle('crack',!!W.crack);if(card?.big)return;
  measure(dt);pin(W,view);prompts(W,view);wardens(W,view);minimap(W,view);if(W.crack)dial(W);
  if(C.yaw>.6&&!looked){looked=true;if(lookToast){lookToast=false;sayT=0;$('#say').hidden=true}}
  if(!looked&&!viewLocked&&!touch&&!coaching&&sayT<=0&&!lookToast&&unlockT<1&&(unlockT+=dt)>.8){say('Drag to look around, or use the arrow keys');sayT=8;unlockT=1;lookToast=true}}

// team.js fills in the words; the bag, the icon and the Cameras button are the same in every round
let goalSet=false;
function teamHud(W,view,dt){goalSet=false;const v=view.team.view,m=v?.me,sg=m?.role=='sergeant',cams=!!(sg&&(W.cctv||[]).length);
  if(el.tC.hidden==cams)el.tC.hidden=!cams;if(el.cc.hidden==(cams&&!touch))el.cc.hidden=!cams||touch;if(!el.da.hidden)el.da.hidden=true;
  view.team.hud(W,view,dt);if(!goalSet){set(el.gi,ic(sg?'whistle':'bag'),1);if(!el.way.hidden)el.way.hidden=true}
  cools(m?.cd,m?.cdMax,sg?'whistle':null,null);
  const loot=v?.loot,bag=Array.isArray(m?.bag)?m.bag:m?.carry!=null?[m.carry]:[];if(m&&!sg&&loot)bagHTML(loot,bag,m.cap||(Array.isArray(m.bag)?3:1),m.photo!=null,!!m.sketch);else noBag()}

// ---------- the cameras ----------
let phoneOn=false;function phone(on){phoneOn=!!on;body.classList.toggle('phone',phoneOn);el.ph.hidden=!phoneOn;if(!on)MH.cctv?.shut()} // cctv.js draws everything in there
function phoneAt(r){const s=document.documentElement.style;s.setProperty('--phl',r.x+14+'px');s.setProperty('--phr',vw-r.x-r.w+14+'px');s.setProperty('--phb',vh-r.y-r.h+14+'px')} // where a line of text may stand
// how much of the screen the menu covers: {x} from the left on wide screens, {y} from the bottom on upright ones. empty: no bunny in front (the online room)
function room(){const m=mode=='panel'&&(ui.className=='menu'||ui.className=='stage')&&ui.querySelector('.m,.rm');if(!m)return{x:0,y:0};if(m.className=='rm')return{x:0,y:0,empty:true};const r=m.getBoundingClientRect();return r.width>vw*.9?{x:0,y:vh<500&&vw>vh?0:clamp(1-(r.top+ui.scrollTop)/vh,0,1)}:{x:r.right/vw,y:0}}

function init(handlers){h=handlers||{};ui=$('#ui');ov=$('#ov');g=ov.getContext('2d');
  el={ob:$('#obj b'),os:$('#obj small'),st:$('#state'),vig:$('#vig'),tc:$('#tc'),sc:$('#sc'),kc:$('#kc'),bP:$('#bP'),bM:$('#bM'),tT:$('#tT'),tS:$('#tS'),tN:$('#tN'),tJ:$('#tJ'),tA:$('#tA'),tC:$('#tC'),cc:$('#cc'),lv:$('#leave'),gi:$('#gi'),way:$('#way'),sl:$('#slots'),da:$('#dares'),ph:$('#phone')};
  el.lv.onpointerdown=e=>{e.preventDefault();if(!card?.big)h.leave?.()};el.lv.onclick=e=>{el.lv.blur();if(!e.detail||card?.big)h.leave?.()}; // on the drawing board a hand may brush past it, so it wants a real tap
  el.bP.innerHTML=ic('pause');el.kc.innerHTML=ic('key')+'<span>Key</span>';el.tT.innerHTML=ic('trinket')+'Trinket';el.tS.innerHTML=ic('smoke')+'Smoke';el.tN.innerHTML=ic('sneak')+'Sneak';el.tA.innerHTML=ic('act')+'Act';set(el.tJ,ic('jump')+'Jump',1);el.tC.innerHTML=ic('phone')+'Cams';el.tC.setAttribute('aria-label','Cams: watch the security cameras');el.cc.innerHTML=ic('phone')+'<kbd>C</kbd>';$('#dc').innerHTML=ic('dance')+'<kbd>B</kbd>';const tD=$('#tD');tD.innerHTML=ic('dance')+'<span>Emotes</span><kbd>B</kbd>';tD.setAttribute('aria-label','Emotes');tD.onclick=()=>{tD.blur();h.emote?.()};for(const b of document.querySelectorAll('#spy button'))b.onclick=()=>{b.blur();h.watch?.(+b.dataset.w)};$('#nub').innerHTML=ic('ears');
  touch=matchMedia('(pointer:coarse)').matches;body.classList.toggle('touch',touch);
  addEventListener('pointerdown',e=>{if(e.pointerType=='touch')body.classList.add('touch');else if(e.pointerType=='mouse')body.classList.remove('touch')},true);
  for(const t of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(t,()=>{const b=ui.querySelector('[data-a=full]');if(b)b.textContent=fullLabel()});
  // some phone browsers draw their bars over the page: keep the controls inside the part that can be seen
  const below=()=>{if(document.fullscreenElement||!matchMedia('(pointer:fine)').matches)return 0;const d=(screenY+outerHeight-(screen.availTop||0)-screen.availHeight)*innerWidth/(outerWidth||innerWidth);return d>12&&d<140?Math.round(d):0}; // a window that reaches below the screen: keep the buttons in sight
  const vv=window.visualViewport,clip=()=>{const z=vv.scale>1.02,s=document.documentElement.style;s.setProperty('--cr',(z?0:Math.max(0,Math.round(innerWidth-vv.offsetLeft-vv.width)))+'px');s.setProperty('--cb',(z?0:Math.max(below(),Math.round(innerHeight-vv.offsetTop-vv.height)))+'px');vw=0};
  if(vv){vv.addEventListener('resize',clip);vv.addEventListener('scroll',clip);clip()}addEventListener('orientationchange',()=>setTimeout(()=>{vw=0},300));
  addEventListener('keydown',e=>{if(mode!='play'||e.repeat)return;const b={KeyF:el.tc,KeyQ:el.sc,KeyC:el.cc,KeyB:$('#dc')}[e.code];if(b)nope(b)});
  ui.addEventListener('click',click);ui.addEventListener('keydown',panelKeys);
  el.bP.onclick=()=>{el.bP.blur();h.pause?.()};
  const css=document.createElement('style');css.id='ui-css';css.textContent=CSS;document.head.append(css);
  const co=document.createElement('div');co.id='corner';co.innerHTML=`<button data-a="practice">${ic('play')}<span><i>Try the </i>mini-games</span></button>${SND}`;body.append(co);
  for(const b of [el.bM,...co.children])b.onclick=()=>{b.blur();MH.audio?.unlock();if(b.dataset.a=='practice')MH.practice?.open();else h.mute?.()};
  if(!MH.practice?.open)co.firstChild.remove();if(MH.audio)MH.audio.onmute=paintSound;paintSound();pad()}
const CSS=`#corner{position:fixed;top:var(--st);right:var(--sr);z-index:6;display:flex;gap:8px}.snd{padding:0;width:46px;display:grid;place-items:center}.snd .ic,#bM .ic{pointer-events:none}
#corner [data-a]:not(.snd){display:flex;align-items:center;gap:8px;padding:4px 14px 4px 10px;background:var(--mint)}body:not([data-ui=menu]) #corner [data-a=practice]{display:none}
#corner i{font-style:normal}#corner span::first-letter{text-transform:uppercase}@media(max-width:760px){#corner i{display:none}#corner span{display:inline-block}}@media(max-width:760px) and (orientation:portrait){body[data-ui=menu] #corner{left:var(--sl);justify-content:space-between}#corner [data-a=practice]{padding:2px 12px 2px 8px;font-size:15px}}@media(max-width:680px) and (max-height:499px) and (orientation:landscape){.tabs{margin-right:58px}body:not([data-tab=jobs]) #corner [data-a=practice]{display:none}} /* the menu is as wide as the screen here: never over its tabs */
body.playing #corner,body[data-ui=over] #corner{display:none}body[data-ui=practice] #corner{z-index:8}body.film>#corner#corner#corner,body.film>#corner#corner#corner *{visibility:visible!important;pointer-events:auto!important}body.film>#corner#corner{display:flex;z-index:8;top:calc(max(10px,env(safe-area-inset-top)) + 58px)}
.card>.snd{position:absolute;right:12px;top:10px}.card>h2:has(~.snd){padding-right:70px!important}
#sys #bM{width:auto;min-width:46px;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 8px}.touch #bM kbd{display:none}`;

// ---------- what team.js draws with ----------
function tag(q,text,col,arrow){if(phoneOn||!onScreen(q,20)||under(q))return;font(14,800);g.textAlign='center';g.textBaseline='middle';const w=g.measureText(text).width+18;box(q.x-w/2,q.y-25,w,26,13,INK);box(q.x-w/2+2.5,q.y-22.5,w-5,21,10.5,col);g.fillStyle=INK;g.fillText(text,q.x,q.y-11);if(arrow){g.fillStyle=col;g.beginPath();g.moveTo(q.x-9,q.y+4);g.lineTo(q.x+9,q.y+4);g.lineTo(q.x,q.y+15);g.closePath();ring(5);g.fill()}}
const stage=html=>{show('stage',html);ui.scrollTop=0;return ui}; // the online room, over the museum
const kit={ic,esc,set,dialog,stage,fullBtn,bubble,minimap,measure,pin:marker,tag,pop,belt,need,shake:jolt,joke,cool,nope,stars,fmt,say,face:id=>portrait(cast().find(c=>c.id==id)||cast()[0]),goal(G,p,yaw,sub){goalSet=true;goalChip(G,p,yaw,sub)},card:placeCard,get el(){return el},get touch(){return touch},level:n=>{stateN=n},
  show(){cur=null;map=null;hide();setMode('play');document.activeElement?.blur?.();$('#say').hidden=true;sayT=0;cardKey='';$('#coach').innerHTML='';$('#coach').classList.remove('ok');$('#tN').setAttribute('aria-pressed','false');body.classList.remove('crack');$('#pops').innerHTML='';was=null},
  coach(html,key){key=html?'t'+key:'';if(key==cardKey)return;cardKey=key;const c=$('#coach');c.innerHTML=html;c.hidden=!html},
  mute(){},SND,paintSound};

// The round is over: everything that belongs to it goes away at once, open menus too. The film and the results come on an empty stage.
function curtain(){placeCard(false);phone(false);hide();setMode('done');sayT=0;cardKey='';was=null;body.classList.remove('crack','phone','job','draw');$('#say').hidden=$('#coach').hidden=true;hush();$('#pops').innerHTML='';el.vig.classList.remove('on');for(const q of document.querySelectorAll('.blink'))q.remove();$('#last').hidden=true;g.clearRect(0,0,vw,vh)}
MH.ui={practice(){hide();setMode('practice');where('practice')},init,kit,curtain,heard,pop,fade,sketched,phone,phoneAt,room,menu,play,pause,win,lose,frame,say,hide,isFull,fullHelp,UP,price,card:()=>card,get ctx(){return g},get mode(){return mode}};
})();
