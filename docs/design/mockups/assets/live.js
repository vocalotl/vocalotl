// Live round 2 (M4c, 2026-12-21): shared drawing for the Live screen and the target sheet.
// Needs icons.js, goals-icons.js, practice-icons.js, claims-icons.js, passages-icons.js, goals.js (CUE, START), practice.js, charts.js.
(function(){
const lg=Math.log;let uid=0;
const NAME={masc:'Masc',andro:'Andro',fem:'Fem'},FULL={masc:'Masculine',andro:'Androgynous',fem:'Feminine'};
// Preset ranges (docs/design/live.md): middle 80% of male / female labelled reference voices; Androgynous is the gap. Pitch rounded outward to 5 Hz, resonance to whole points.
window.LV={FULL,NAME,
 pitch:{key:'pitch',name:'Pitch',icon:'audio-lines',unit:'Hz',log:true,dom:[85,250],presets:{masc:[95,145],andro:[145,170],fem:[170,230]},start:168},
 // Resonance: no preset bands until live vowel labels pass their check. `later` = placeholder zones sized from the (assumed) measured error.
 res:{key:'res',name:'Resonance',icon:'waves',unit:'%',log:false,dom:[80,122],presets:{masc:[87,98],andro:[98,103],fem:[103,115]},later:{masc:[80,97],andro:[97,106],fem:[106,122]},start:96},
 weight:{key:'weight',name:'Weight',icon:'scale',own:true},
 breath:{key:'breath',name:'Breathiness',icon:'wind',own:true}};
// The user's goal, from goals.js. Directions stay directions (no fixed band).
window.goalOf=function(id){const g=START[id];if(!g||!g.obj)return null;const f=g.obj.f0;return {id,name:g.name,dir:f.o==='target'?'range':f.o,f0:f.o==='target'?[f.lo,f.hi]:null,sc:g.obj.sc.o==='target'?[g.obj.sc.lo*100,g.obj.sc.hi*100]:null};};
const COL={masc:{fill:'var(--male-band)',core:'var(--male-band-core)',ln:'var(--male)'},fem:{fill:'var(--female-band)',core:'var(--female-band-core)',ln:'var(--female)'},andro:{ln:'var(--text-muted)'}};
function defs(id){const pat=(n,o,w)=>`<pattern id="${id}${n}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--surface-3)"/><line x1="0" y1="0" x2="0" y2="6" stroke="var(--text-muted)" stroke-opacity="${o}" stroke-width="${w}"/></pattern>`;
 return `<defs>${pat('h',.3,2)}${pat('k',.55,2.5)}<pattern id="${id}n" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--text-muted)" stroke-opacity=".45" stroke-width="2"/></pattern></defs>`;}
const fillOf=(k,sel,id)=>k==='andro'?`url(#${id}${sel?'k':'h'})`:(sel?COL[k].core:COL[k].fill);
const scaler=(m,a,b)=>m.log?v=>a+(lg(v)-lg(m.dom[0]))/(lg(m.dom[1])-lg(m.dom[0]))*(b-a):v=>a+(v-m.dom[0])/(m.dom[1]-m.dom[0])*(b-a);
const PILL=(cls,ic,t)=>`<span class="pillx ${cls}">${icon(ic,16)}${t}</span>`;
// One status pill. Target status uses ok / warn; vs-you measures stay neutral.
window.statusPill=function(st){return {in:PILL('in','circle-check','In range'),above:PILL('out','arrow-up','Above'),below:PILL('out','arrow-down','Below'),
 abovestart:PILL('in','arrow-up','Above start'),belowstart:PILL('out','arrow-down','Below start'),
 higher:PILL('neu','arrow-up','Higher'),lower:PILL('neu','arrow-down','Lower'),usual:PILL('neu','equal','Usual'),wait:PILL('neu','ear','Waiting')}[st]||`<span class="pillx ph" aria-hidden="true"></span>`;};
window.statusText=st=>({in:'In range',above:'Above range',below:'Below range',abovestart:'Above start',belowstart:'Below start',higher:'Higher than usual',lower:'Lower than usual',usual:'Usual',wait:'Waiting'}[st]||'');
// Status of a value against a goal or preset. err: relative error half-width (whisker); status only when the whisker clears an edge.
window.statusOf=function(m,v,aim,goal,err){const lo=err?v*(1-err):v,hi=err?v*(1+err):v;
 let b=null;if(aim==='goal'&&goal){if(goal.dir==='raise')return lo>m.start?'abovestart':hi<m.start?'belowstart':null;if(goal.dir==='lower')return hi<m.start?'belowstart':lo>m.start?'abovestart':null;b=m.key==='pitch'?goal.f0:goal.sc;}
 else if(aim&&aim!=='none'&&aim!=='goal'&&aim!=='custom'&&m.presets)b=(m.later||m.presets)[aim];
 if(!b)return null;return lo>=b[0]&&hi<=b[1]?'in':hi<b[0]?'below':lo>b[1]?'above':null;};
// Horizontal strip. o:{aim,goal,v,err,bands:true,q,own,trail,h}
window.strip=function(el,m,o){const W=o.w||el.clientWidth||320,H=o.h||(o.ticks?52:36),id='s'+(++uid),y0=4,y1=28;let s=defs(id);
 const pos=m.own?(v=>4+v*(W-8)):scaler(m,4,W-4);
 if(m.own){const u=o.own||[.35,.65];
  s+=`<rect x="4" y="${y0}" width="${W-8}" height="${y1-y0}" rx="4" fill="var(--surface-2)"/><rect x="${pos(u[0])}" y="${y0}" width="${pos(u[1])-pos(u[0])}" height="${y1-y0}" fill="var(--accent-soft)" stroke="var(--accent-data)" stroke-width="2"/>`;
  if(!o.q)s+=`<text x="${pos(u[0])+6}" y="${y0+(y1-y0)/2+4}" class="bl">Usual</text>`;}
 else{s+=`<rect x="4" y="${y0}" width="${W-8}" height="${y1-y0}" rx="4" fill="var(--surface-2)"/>`;
  const set=o.bands===false?null:(o.later?m.later:m.presets);
  if(set)for(const [k,[lo,hi]] of Object.entries(set)){const sel=o.aim===k,x=pos(lo),w=pos(Math.min(hi,m.dom[1]))-x;
   s+=`<rect data-band="${k}" data-sel="${sel?1:0}" x="${x}" y="${y0}" width="${w}" height="${y1-y0}" fill="${fillOf(k,sel,id)}" ${sel?`stroke="${COL[k].ln}" stroke-width="2"`:''}/>`;
   const lab=w>=46?NAME[k]:'';if(lab&&!o.q)s+=`<text x="${x+6}" y="${y0+(y1-y0)/2+4}" text-anchor="start" class="bl${k==='andro'?' h':''}">${lab}</text>`;}
  const g=o.goal,st=m.start;
  if(o.aim==='goal'&&g){if(g.dir==='raise'||g.dir==='lower'){const a=g.dir==='raise'?pos(st):4,b=g.dir==='raise'?W-4:pos(st);s+=`<rect x="${a}" y="${y0}" width="${b-a}" height="${y1-y0}" fill="var(--accent-soft)" fill-opacity=".75"/><line x1="${pos(st)}" x2="${pos(st)}" y1="${y0-2}" y2="${y1+2}" stroke="var(--accent-data)" stroke-width="2" stroke-dasharray="4 3"/>`;}
   else{const b=m.key==='pitch'?g.f0:g.sc;if(b)s+=`<rect x="${pos(b[0])}" y="${y0-2}" width="${pos(b[1])-pos(b[0])}" height="${y1-y0+4}" rx="3" fill="var(--accent-soft)" fill-opacity=".7" stroke="var(--accent-data)" stroke-width="2"/>`;}}
  if(Array.isArray(o.aim)){s+=`<rect x="${pos(o.aim[0])}" y="${y0-2}" width="${pos(o.aim[1])-pos(o.aim[0])}" height="${y1-y0+4}" rx="3" fill="var(--accent-soft)" fill-opacity=".7" stroke="var(--accent-data)" stroke-width="2" stroke-dasharray="5 3"/>`;for(const e of o.aim)s+=`<circle cx="${pos(e)}" cy="${(y0+y1)/2}" r="12" fill="var(--surface)" stroke="var(--accent)" stroke-width="2.5"/>`;}}
 for(const [i,t] of (o.trail||[]).entries())s+=`<circle cx="${pos(t)}" cy="${(y0+y1)/2}" r="${2+i*.5}" fill="var(--you)" fill-opacity="${.18+i*.1}"/>`;
 if(o.v!=null){const x=pos(o.v),cy=(y0+y1)/2;
  if(o.err){const a=pos(o.v*(1-o.err)),b=pos(Math.min(m.dom[1],o.v*(1+o.err))),wy=y1-3;s+=`<line x1="${a}" x2="${b}" y1="${wy}" y2="${wy}" stroke="var(--you)" stroke-width="2.5"/><line x1="${a}" x2="${a}" y1="${wy-5}" y2="${wy+5}" stroke="var(--you)" stroke-width="2.5"/><line x1="${b}" x2="${b}" y1="${wy-5}" y2="${wy+5}" stroke="var(--you)" stroke-width="2.5"/>`;}
  s+=`<circle cx="${x}" cy="${cy}" r="13" fill="var(--you-halo)"/><path d="M${x} ${y0-1}l6 ${(y1-y0)/2+1}l-6 ${(y1-y0)/2+1}l-6 -${(y1-y0)/2+1}z" fill="var(--you)" stroke="var(--you-ring)" stroke-width="2" stroke-linejoin="round"/>`;}
 if(o.ticks&&o.ticks.length)for(const t of o.ticks)s+=`<text x="${pos(t)}" y="${y1+16}" text-anchor="middle">${t}</text>`;
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.aria||m.name}">${s}</svg>`;};
// Smoothed 10 s trace. A point with u:1 is uncertain (drawn dotted).
window.sampleSmooth=function(kind){const out=[];const segs=kind==='silent'?[[0,2.6]]:kind==='noise'?[[0,5.4]]:[[0,3.1],[3.8,10]];
 for(let t=0;t<=10.001;t+=0.1){if(!segs.some(s=>t>=s[0]&&t<=s[1]))continue;const u=Math.min(1,t/10),f=160+16*(u*u*(3-2*u))+2.4*Math.sin(t*1.1);out.push({t:+t.toFixed(1),f,u:kind==='live'&&t>=6.3&&t<=7.1?1:0});}return out;};
// o:{aim,goal,data,gap,guide:'glide'|'hold'|null,w,h}
window.trace3=function(el,o){const W=o.w||el.clientWidth||340,H=o.h||(W<500?220:300),P={l:34,r:10,t:10,b:24},m=LV.pitch,id='t'+(++uid);
 const x=t=>P.l+t/10*(W-P.l-P.r),y=scaler(m,H-P.b,P.t);let s=defs(id),lab='';const g=o.goal;
 for(const [k,[lo,hi]] of Object.entries(m.presets)){const sel=o.aim===k,yt=y(Math.min(hi,m.dom[1])),yb=y(lo);
  s+=`<rect data-band="${k}" data-sel="${sel?1:0}" x="${P.l}" y="${yt}" width="${W-P.l-P.r}" height="${yb-yt}" fill="${fillOf(k,sel,id)}" ${sel?'':'fill-opacity=".8"'}/>`;
  if(sel)s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${yt}" y2="${yt}" stroke="${COL[k].ln}" stroke-width="2" stroke-dasharray="6 4"/><line x1="${P.l}" x2="${W-P.r}" y1="${yb}" y2="${yb}" stroke="${COL[k].ln}" stroke-width="2" stroke-dasharray="6 4"/>`;
  lab+=`<text x="${W-P.r-8}" y="${(yt+yb)/2+4}" text-anchor="end" class="bl${k==='andro'?' h':''}">${NAME[k]}</text>`;}
 if(o.aim==='goal'&&g){if(g.dir==='raise'||g.dir==='lower'){const ys=y(m.start),a=g.dir==='raise'?P.t:ys,b=g.dir==='raise'?ys:H-P.b;s+=`<rect x="${P.l}" y="${a}" width="${W-P.l-P.r}" height="${b-a}" fill="var(--accent-soft)" fill-opacity=".55"/><line x1="${P.l}" x2="${W-P.r}" y1="${ys}" y2="${ys}" stroke="var(--accent-data)" stroke-width="2" stroke-dasharray="6 4"/><text x="${P.l+6}" y="${ys+(g.dir==='raise'?-6:16)}" class="bl">Start ${m.start}</text>`;}
  else s+=`<rect x="${P.l}" y="${y(g.f0[1])}" width="${W-P.l-P.r}" height="${y(g.f0[0])-y(g.f0[1])}" fill="var(--accent-soft)" fill-opacity=".6" stroke="var(--accent-data)" stroke-width="2" stroke-dasharray="6 4"/>`;}
 s+=lab;
 for(const v of [95,145,170,230])s+=`<text x="${P.l-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`;
 s+=`<text x="${P.l}" y="${H-6}">10 s ago</text><text x="${W-P.r}" y="${H-6}" text-anchor="end">now</text><line x1="${P.l}" x2="${W-P.r}" y1="${H-P.b}" y2="${H-P.b}" stroke="var(--axis)"/>`;
 if(o.guide){const c=o.aim==='goal'&&g&&g.f0?(g.f0[0]+g.f0[1])/2:(o.aim&&LV.pitch.presets[o.aim]?Math.sqrt(LV.pitch.presets[o.aim][0]*LV.pitch.presets[o.aim][1]):188);
  const gy=o.guide==='glide'?[y(c/1.3),y(c*1.12)]:[y(c),y(c)];s+=`<line x1="${x(3)}" x2="${x(9.5)}" y1="${gy[0]}" y2="${gy[1]}" stroke="var(--text)" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round"/><text x="${x(3)}" y="${gy[0]+(o.guide==='glide'?18:-8)}" class="bl">${o.guide==='glide'?'Glide up':'Hold'}</text>`;}
 const d=o.data||[],last=d[d.length-1];
 if(o.gap&&last){const x0=x(last.t);s+=`<rect x="${x0}" y="${P.t}" width="${W-P.r-x0}" height="${H-P.b-P.t}" fill="url(#${id}n)" fill-opacity="${o.gap==='noise'?1:.5}"/><rect x="${x0+8}" y="${P.t+6}" width="${Math.max(0,W-P.r-x0-16)}" height="28" rx="14" fill="var(--surface)" stroke="var(--border-strong)"/><text x="${(x0+W-P.r)/2}" y="${P.t+25}" text-anchor="middle" style="fill:var(--text);font-weight:600">${o.gap==='noise'?'Noise':'No voice'}</text>`;}
 // smooth path through each run; runs of uncertain points are dotted
 const runs=[];let cur=null,pt=null;for(const p of d){if(!cur||p.t-pt>0.3||cur.u!==!!p.u){cur={u:!!p.u,pts:[]};runs.push(cur);}cur.pts.push([x(p.t),y(p.f)]);pt=p.t;}
 const pathOf=q=>{if(q.length<2)return '';let r=`M${q[0][0].toFixed(1)} ${q[0][1].toFixed(1)}`;for(let i=1;i<q.length-1;i++){const mx=(q[i][0]+q[i+1][0])/2,my=(q[i][1]+q[i+1][1])/2;r+=`Q${q[i][0].toFixed(1)} ${q[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;}return r+`L${q[q.length-1][0].toFixed(1)} ${q[q.length-1][1].toFixed(1)}`;};
 for(const r of runs){const dd=pathOf(r.u&&runs.indexOf(r)>0?[runs[runs.indexOf(r)-1].pts.slice(-1)[0],...r.pts,...(runs[runs.indexOf(r)+1]?[runs[runs.indexOf(r)+1].pts[0]]:[])]:r.pts);if(!dd)continue;
  s+=`<path d="${dd}" fill="none" stroke="var(--surface)" stroke-opacity=".85" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><path data-run="${r.u?'unsure':'ok'}" d="${dd}" fill="none" stroke="var(--accent-data)" stroke-width="${r.u?3:3.5}" ${r.u?'stroke-dasharray="0.1 7"':''} stroke-linejoin="round" stroke-linecap="round"/>`;}
 if(!d.length)s+=`<text x="${(P.l+W-P.r)/2}" y="${H/2}" text-anchor="middle" style="fill:var(--text);font-size:14px">Speak and your pitch appears</text>`;
 if(last&&!o.gap)s+=`<circle cx="${x(last.t)}" cy="${y(last.f)}" r="11" fill="var(--you-halo)"/><circle cx="${x(last.t)}" cy="${y(last.f)}" r="6" fill="var(--accent-data)" stroke="var(--surface)" stroke-width="2.5"/>`;
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.aria||'Pitch, last 10 seconds, smoothed'}">${s}</svg>`;};
})();
