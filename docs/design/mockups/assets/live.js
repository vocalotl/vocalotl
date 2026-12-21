// Live round (M4c, 2026-12-21): shared drawing for the general live screen. Needs icons.js, goals-icons.js, practice-icons.js, claims-icons.js, practice.js.
(function(){
const lg=Math.log;let uid=0;
const NAME={masc:'Masc',andro:'Andro',fem:'Fem'},FULL={masc:'Masculine',andro:'Androgynous',fem:'Feminine'};
// Preset ranges (docs/design/live.md): corpus 10th-90th percentiles of the typical range of male / female labelled reference voices; androgynous = the gap between them.
window.LV={FULL,NAME,
 pitch:{key:'pitch',name:'Pitch',icon:'audio-lines',unit:'Hz',log:true,dom:[85,250],presets:{masc:[95,145],andro:[145,170],fem:[170,230]}},
 res:{key:'res',name:'Resonance',icon:'waves',unit:'%',log:false,dom:[80,122],presets:{masc:[87,98],andro:[98,103],fem:[103,115]}},
 weight:{key:'weight',name:'Weight',icon:'scale',own:true},
 breath:{key:'breath',name:'Breathiness',icon:'wind',own:true}};
const COL={masc:{fill:'var(--male-band)',core:'var(--male-band-core)',ln:'var(--male)'},fem:{fill:'var(--female-band)',core:'var(--female-band-core)',ln:'var(--female)'},andro:{fill:'url(#H)',core:'url(#H2)',ln:'var(--text-muted)'}};
function defs(id){return `<defs><pattern id="${id}h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--surface-3)"/><line x1="0" y1="0" x2="0" y2="6" stroke="var(--text-muted)" stroke-opacity=".35" stroke-width="2"/></pattern><pattern id="${id}k" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--surface-3)"/><line x1="0" y1="0" x2="0" y2="6" stroke="var(--text-muted)" stroke-opacity=".7" stroke-width="2.5"/></pattern><pattern id="${id}n" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--text-muted)" stroke-opacity=".45" stroke-width="2"/></pattern></defs>`;}
const fillOf=(k,sel,id)=>k==='andro'?`url(#${id}${sel?'k':'h'})`:(sel?COL[k].core:COL[k].fill);
const scaler=(m,a,b)=>m.log?v=>a+(lg(v)-lg(m.dom[0]))/(lg(m.dom[1])-lg(m.dom[0]))*(b-a):v=>a+(v-m.dom[0])/(m.dom[1]-m.dom[0])*(b-a);
window.statusPill=function(st){if(st==='in')return `<span class="pillx in">${icon('circle-check',16)}In range</span>`;if(st==='above')return `<span class="pillx out">${icon('arrow-up',16)}Above</span>`;if(st==='below')return `<span class="pillx out">${icon('arrow-down',16)}Below</span>`;if(st==='usual')return `<span class="pillx in">${icon('equal',16)}Usual</span>`;if(st==='higher')return `<span class="pillx out">${icon('arrow-up',16)}Higher</span>`;if(st==='lower')return `<span class="pillx out">${icon('arrow-down',16)}Lower</span>`;if(st==='wait')return `<span class="pillx dim">${icon('ear',16)}Waiting</span>`;return `<span class="pillx dim">${icon('volume-x',16)}No reading</span>`;};
window.rangeState=function(v,b){return v<b[0]?'below':v>b[1]?'above':'in';};
// One horizontal strip: the three preset bands (the chosen one solid), your marker, optional trail. o:{aim:'masc'|'andro'|'fem'|'none'|[lo,hi] custom, v, trail:[], w, own:[lo,hi] with v in 0..1}
window.strip=function(el,m,o){const W=o.w||el.clientWidth||320,H=o.h||52,id='s'+(++uid),y0=8,y1=30;let s=defs(id);
 const pos=m.own?(v=>4+v*(W-8)):scaler(m,4,W-4);
 const bands=m.own?[['own',[0,1]]]:Object.entries(m.presets);
 if(m.own){const u=o.own||[.35,.65];
  s+=`<rect x="${pos(0)}" y="${y0}" width="${pos(1)-pos(0)}" height="${y1-y0}" rx="4" fill="var(--surface-2)"/><rect x="${pos(u[0])}" y="${y0}" width="${pos(u[1])-pos(u[0])}" height="${y1-y0}" fill="var(--accent-soft)" stroke="var(--accent-data)" stroke-width="2"/>`;
  if(!o.q)s+=`<text x="${pos(u[0]+(u[1]-u[0])/2)}" y="${y1+16}" text-anchor="middle" class="bl andro">Your usual</text><text x="6" y="${y1+16}">Lower</text><text x="${W-6}" y="${y1+16}" text-anchor="end">Higher</text>`;}
 else{s+=`<rect x="${pos(m.dom[0])}" y="${y0}" width="${pos(m.dom[1])-pos(m.dom[0])}" height="${y1-y0}" rx="4" fill="var(--surface-2)"/>`;for(const [k,[lo,hi]] of bands){const sel=o.aim===k,x=pos(lo),w=pos(hi)-pos(lo);
   s+=`<rect x="${x}" y="${y0}" width="${w}" height="${y1-y0}" fill="${fillOf(k,sel,id)}" ${sel?`stroke="${COL[k].ln}" stroke-width="2"`:''}/>`;
   const lab=w>=46?NAME[k]:k==='andro'?'A':'';if(lab&&!o.q)s+=`<text x="${x+w/2}" y="${y0+(y1-y0)/2+4}" text-anchor="middle" class="bl ${k}">${lab}</text>`;}
  if(Array.isArray(o.aim)){const x=pos(o.aim[0]),w=pos(o.aim[1])-pos(o.aim[0]);s+=`<rect x="${x}" y="${y0-3}" width="${w}" height="${y1-y0+6}" rx="3" fill="var(--accent-soft)" fill-opacity=".7" stroke="var(--accent-data)" stroke-width="2" stroke-dasharray="5 3"/>`;}
  if(Array.isArray(o.aim))for(const e of o.aim)s+=`<circle cx="${pos(e)}" cy="${(y0+y1)/2}" r="12" fill="var(--surface)" stroke="var(--accent)" stroke-width="2.5"/>`;
  const sel=Array.isArray(o.aim)?o.aim:(o.aim&&o.aim!=='none'?m.presets[o.aim]:null);
  if(sel&&!o.q)s+=`<text x="${pos(sel[0])}" y="${y1+16}" text-anchor="middle">${sel[0]}</text><text x="${pos(sel[1])}" y="${y1+16}" text-anchor="middle">${sel[1]}</text>`;}
 for(const [i,t] of (o.trail||[]).entries())s+=`<circle cx="${pos(t)}" cy="${(y0+y1)/2}" r="${2+i*.5}" fill="var(--you)" fill-opacity="${.18+i*.1}"/>`;
 if(o.v!=null){const x=pos(o.v);s+=`<circle cx="${x}" cy="${(y0+y1)/2}" r="14" fill="var(--you-halo)"/><path d="M${x} ${y0-3}l6 ${(y1-y0)/2+3}l-6 ${(y1-y0)/2+3}l-6 -${(y1-y0)/2+3}z" fill="var(--you)" stroke="var(--you-ring)" stroke-width="2" stroke-linejoin="round"/>`;}
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.aria||m.name}">${s}</svg>`;};
// Smoothed 10 s trace with the three preset bands. o:{aim,data:[{t,f}],gap:'silent'|'noise'|null, w,h}
window.sampleSmooth=function(kind){const out=[];const segs=kind==='silent'?[[0,2.6]]:kind==='noise'?[[0,5.4]]:[[0,3.1],[3.8,10]];
 for(let t=0;t<=10.001;t+=0.1){if(!segs.some(s=>t>=s[0]&&t<=s[1]))continue;const u=Math.min(1,t/10),f=160+16*(u*u*(3-2*u))+2.4*Math.sin(t*1.1);out.push({t:+t.toFixed(1),f});}return out;};
window.trace3=function(el,o){const W=o.w||el.clientWidth||340,H=o.h||(W<500?240:280),P={l:34,r:10,t:10,b:26},m=LV.pitch,id='t'+(++uid);
 const x=t=>P.l+t/10*(W-P.l-P.r),y=scaler(m,H-P.b,P.t);let s=defs(id);
 for(const [k,[lo,hi]] of Object.entries(m.presets)){const sel=o.aim===k,yt=y(Math.min(hi,m.dom[1])),yb=y(lo);
  s+=`<rect x="${P.l}" y="${yt}" width="${W-P.l-P.r}" height="${yb-yt}" fill="${fillOf(k,sel,id)}"/>`;
  if(sel)s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${yt}" y2="${yt}" stroke="${COL[k].ln}" stroke-width="2" stroke-dasharray="6 4"/><line x1="${P.l}" x2="${W-P.r}" y1="${yb}" y2="${yb}" stroke="${COL[k].ln}" stroke-width="2" stroke-dasharray="6 4"/>`;
  s+=`<text x="${W-P.r-8}" y="${(yt+yb)/2+4}" text-anchor="end" class="bl ${k}">${NAME[k]}</text>`;}
 for(const v of [95,145,170,230])s+=`<text x="${P.l-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`;
 s+=`<text x="${P.l}" y="${H-6}">10 s ago</text><text x="${W-P.r}" y="${H-6}" text-anchor="end">now</text><line x1="${P.l}" x2="${W-P.r}" y1="${H-P.b}" y2="${H-P.b}" stroke="var(--axis)"/>`;
 const d=o.data||[],last=d[d.length-1];
 if(o.gap&&last){const x0=x(last.t);s+=`<rect x="${x0}" y="${P.t}" width="${W-P.r-x0}" height="${H-P.b-P.t}" fill="url(#${id}n)" fill-opacity="${o.gap==='noise'?1:.5}"/><rect x="${x0+8}" y="${P.t+6}" width="${Math.max(0,W-P.r-x0-16)}" height="28" rx="14" fill="var(--surface)" stroke="var(--border-strong)"/><text x="${(x0+W-P.r)/2}" y="${P.t+25}" text-anchor="middle" style="fill:var(--text);font-weight:600">${o.gap==='noise'?'Noise':'No voice'}</text>`;}
 let path='',seg=[];const flush=()=>{if(seg.length>1){path+=`M${seg[0][0].toFixed(1)} ${seg[0][1].toFixed(1)}`;for(let i=1;i<seg.length-1;i++){const mx=(seg[i][0]+seg[i+1][0])/2,my=(seg[i][1]+seg[i+1][1])/2;path+=`Q${seg[i][0].toFixed(1)} ${seg[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;}path+=`L${seg[seg.length-1][0].toFixed(1)} ${seg[seg.length-1][1].toFixed(1)}`;}seg=[];};
 let pt=null;for(const p of d){if(pt!==null&&p.t-pt>0.3)flush();seg.push([x(p.t),y(p.f)]);pt=p.t;}flush();
 s+=`<path d="${path}" fill="none" stroke="var(--surface)" stroke-opacity=".85" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><path d="${path}" fill="none" stroke="var(--accent-data)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`;
 if(!d.length)s+=`<text x="${(P.l+W-P.r)/2}" y="${H/2}" text-anchor="middle" style="fill:var(--text);font-size:14px">Speak and your pitch appears</text>`;
 if(last&&!o.gap)s+=`<circle cx="${x(last.t)}" cy="${y(last.f)}" r="11" fill="var(--you-halo)"/><circle cx="${x(last.t)}" cy="${y(last.f)}" r="6" fill="var(--accent-data)" stroke="var(--surface)" stroke-width="2.5"/>`;
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.aria||'Pitch, last 10 seconds, smoothed, against the three ranges'}">${s}</svg>`;};
// The target picker: three presets, then Custom and None. aim: masc|andro|fem|custom|none
window.aimPicker=function(aim,opts){opts=opts||{};const b=k=>`<button class="pk" role="radio" aria-checked="${aim===k}" tabindex="${aim===k?0:-1}" aria-label="${FULL[k]}"><span class="sw ${k}"></span><span class="t">${FULL[k]}<span class="ck" aria-hidden="true">${icon('circle-check',18)}</span></span></button>`;
 return `<div class="pick" role="radiogroup" aria-label="Target range">${['masc','andro','fem'].map(b).join('')}</div><div class="pick2"><button class="chip" aria-pressed="${aim==='custom'}">${icon('pencil',16)}Custom</button><button class="chip" aria-pressed="${aim==='none'}">${icon('compass',16)}No target</button></div>`;};
})();
